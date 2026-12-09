import { createHash } from "node:crypto";

import { convertHTMLToLexical, editorConfigFactory } from "@payloadcms/richtext-lexical";
import { JSDOM } from "jsdom";
import type { Payload, TaskConfig } from "payload";

import { articleBodyEditor } from "../fields/article-body";
import { slugify } from "../lib/blog/path";
import { chunksToLexical, type MapResult } from "../lib/blog/wxr-map";
import { fullSizeUrl, normaliseWpContent, type Chunk } from "../lib/blog/wxr-normalise";
import { parseWxr, type WxrItem } from "../lib/blog/wxr-parse";
import { escapeHtml } from "../lib/blog/escape";
import { baseName, downloadMedia, isMediaFailure, normalise } from "../lib/import/images";
import { guardedFetch, IMPORT_UA_TOKEN } from "../lib/import/url-guard";
import { log } from "../lib/log";

/**
 * 024-blog (research R9, R11, contracts/wordpress-import.md) — the WordPress
 * import job: one `blog-imports` document from `queued` to `done`, `failed`
 * or `cancelled`.
 *
 * - Everything is created as a **draft**; « Publish all imported » publishes.
 * - An item already imported into the domain (same WordPress id) is skipped:
 *   running the same export again creates nothing.
 * - Images and sounds on the blog's own hosts are copied into the media
 *   library (same download guard and WebP normalisation as page imports);
 *   the same file is stored once.
 * - Cancel stops between items; what was created stays, as drafts.
 * - The export text is cleared from the document when the import ends.
 */

export type BlogImportDeps = {
  htmlToNodes?: (html: string) => Record<string, unknown>[];
  download: (url: string, accept: "image/" | "audio/") => Promise<Buffer>;
  normalise: (input: Buffer, displayWidth: number) => Promise<Buffer>;
  /** "gone" when the provider says the video no longer exists. */
  checkEmbed: (url: string) => Promise<"ok" | "gone" | "unknown">;
};

/** YouTube's public oEmbed: 401/403/404 for a removed or private video. */
export async function checkYouTubeEmbed(url: string): Promise<"ok" | "gone" | "unknown"> {
  if (!/youtube\.com|youtu\.be/.test(url)) return "unknown";
  try {
    const res = await guardedFetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(5_000),
      headers: { "user-agent": `Mozilla/5.0 (compatible; ${IMPORT_UA_TOKEN})` },
    });
    await res.body?.cancel().catch(() => undefined);
    if (res.ok) return "ok";
    return res.status === 401 || res.status === 403 || res.status === 404 ? "gone" : "unknown";
  } catch {
    return "unknown";
  }
}

const defaultDeps: BlogImportDeps = { download: (url, accept) => downloadMedia(url, accept), normalise, checkEmbed: checkYouTubeEmbed };

type Line = { wpId: string; title: string; [k: string]: unknown };
export type BlogImportReport = {
  counts: { articles: number; pages: number; categories: number; comments: number; images: number; sounds: number; redirects: number; skipped: Record<string, number> };
  alreadyImported: Line[];
  conflicts: Line[];
  missingImages: Line[];
  missingVideos: Line[];
  unavailableEmbeds: Line[];
  outsideImages: Line[];
  unknownShortcodes: Line[];
  simplified: Line[];
  extraTerms: Line[];
  error?: string;
};

const emptyReport = (): BlogImportReport => ({
  counts: { articles: 0, pages: 0, categories: 0, comments: 0, images: 0, sounds: 0, redirects: 0, skipped: {} },
  alreadyImported: [],
  conflicts: [],
  missingImages: [],
  missingVideos: [],
  unavailableEmbeds: [],
  outsideImages: [],
  unknownShortcodes: [],
  simplified: [],
  extraTerms: [],
});

type Ref = number | { id: number } | null | undefined;
const idOf = (v: Ref) => (v && typeof v === "object" ? v.id : (v ?? undefined));

/** `https://chtiguevara.org/2012/05/07/x/` → `/2012/05/07/x`. */
export function wpPath(link: string): string | null {
  try {
    const u = new URL(link);
    if (u.search) return null;
    const p = u.pathname.replace(/\/+$/, "");
    return p || "/";
  } catch {
    return null;
  }
}

const decodeTitle = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#0?39;|&#8217;/g, "’").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();

class Cancelled extends Error {}

export async function runBlogImport(payload: Payload, importId: number, deps: BlogImportDeps = defaultDeps): Promise<void> {
  // Everything created here is a draft or only matters once published: « Publish all » revalidates.
  // `context` is a getter: every call spreading `common` gets its OWN object. Payload uses
  // the given context as `req.context` by reference, and the cloud-storage plugin keeps
  // per-upload state in it (`_payloadCloudStorage`, `skipCloudStorage` while it saves the
  // document again). One shared object let the media created in parallel see another
  // upload's flag and skip their own: 46 of 47 files never reached the bucket (prod, 2026-11-30).
  const common = {
    overrideAccess: true as const,
    depth: 0,
    get context() {
      return { skipRevalidate: true };
    },
  };
  const doc = (await payload.findByID({ collection: "blog-imports", id: importId, ...common })) as unknown as {
    id: number;
    domain: Ref;
    source?: string | null;
    videoReplacements?: { guid: string; url?: string | null }[] | null;
  };
  const report = emptyReport();
  const save = (data: Record<string, unknown>) => payload.update({ collection: "blog-imports", id: importId, data, ...common });
  await save({ status: "running" });

  try {
    if (!doc.source) throw new Error("the export is no longer stored: upload it again");
    const wxr = parseWxr(doc.source);
    const domainId = idOf(doc.domain)!;
    const domain = (await payload.findByID({ collection: "domains", id: domainId, ...common })) as unknown as {
      hostname: string;
      defaultLanguage?: Ref;
    };
    const languageId =
      idOf(domain.defaultLanguage) ??
      ((await payload.find({ collection: "languages", where: { isActive: { equals: true } }, limit: 1, ...common })).docs[0]?.id as number | undefined);
    const videos = new Map((doc.videoReplacements ?? []).map((v) => [v.guid, v.url ?? ""]));

    const checkpoint = async () => {
      const now = (await payload.findByID({ collection: "blog-imports", id: importId, ...common })) as { cancelRequested?: boolean | null };
      if (now.cancelRequested) throw new Cancelled();
    };

    // --- Text → Lexical -------------------------------------------------------
    let htmlToNodes = deps.htmlToNodes;
    if (!htmlToNodes) {
      const editorConfig = await editorConfigFactory.fromEditor({ config: payload.config, editor: articleBodyEditor });
      htmlToNodes = (html) =>
        (convertHTMLToLexical({ editorConfig, html, JSDOM: JSDOM as never }) as unknown as { root: { children: Record<string, unknown>[] } }).root.children;
    }

    // --- Media (stored once per address and per content) ---------------------
    const siteHost = (() => {
      try {
        return new URL(wxr.site.link).hostname;
      } catch {
        return "";
      }
    })();
    const isOwnFile = (src: string) => {
      try {
        const h = new URL(src.replace(/^\/\//, "https://")).hostname;
        return h === siteHost || h === `www.${siteHost}` || h.endsWith(".wordpress.com") || h.endsWith(".wp.com");
      } catch {
        return false;
      }
    };
    const byUrl = new Map<string, Promise<{ id: number; url: string } | { failure: string }>>();
    const byHash = new Map<string, Promise<{ id: number; url: string }>>();
    const store = (src: string, alt: string, kind: "image" | "audio") => {
      const url = src.replace(/^\/\//, "https://").replace(/^http:\/\//, "https://");
      let pending = byUrl.get(url);
      if (!pending) {
        pending = (async () => {
          try {
            const raw = await deps.download(url, kind === "image" ? "image/" : "audio/");
            const hash = createHash("sha256").update(raw).digest("hex");
            let created = byHash.get(hash);
            if (!created) {
              created = (async () => {
                const data = kind === "image" ? await deps.normalise(raw, 1200) : raw;
                const name = `${baseName(url)}-${hash.slice(0, 8)}.${kind === "image" ? "webp" : "mp3"}`;
                const media = await payload.create({
                  collection: "media",
                  data: { alt: alt.trim(), altPending: alt.trim() === "" },
                  file: { data, name, mimetype: kind === "image" ? "image/webp" : "audio/mpeg", size: data.length },
                  ...common,
                });
                if (kind === "image") report.counts.images++;
                else report.counts.sounds++;
                return { id: media.id as number, url: (media.url as string | null) ?? "" };
              })();
              byHash.set(hash, created);
            }
            return await created;
          } catch (e) {
            if (isMediaFailure(e)) return { failure: e.message };
            throw e;
          }
        })();
        byUrl.set(url, pending);
      }
      return pending;
    };
    const mapDeps = {
      htmlToNodes,
      isOwnFile,
      storeImage: (src: string, alt: string) => store(src, alt, "image"),
      storeAudio: (src: string, title: string) => store(src, title, "audio"),
      videoUrl: (guid: string) => videos.get(guid) || undefined,
    };

    // --- Attachments ---------------------------------------------------------
    const attachments = wxr.items.filter((i) => i.type === "attachment");
    const attachmentsById = new Map(attachments.map((a) => [a.id, a.attachmentUrl]));
    const byParent = new Map<string, WxrItem[]>();
    for (const a of attachments) byParent.set(a.parentId, [...(byParent.get(a.parentId) ?? []), a]);

    // --- Redirects (never overwrite one that exists) -------------------------
    const redirect = async (from: string, to: string) => {
      if (from === to) return;
      const exists = await payload.find({ collection: "redirects", where: { and: [{ domain: { equals: domainId } }, { from: { equals: from } }] }, limit: 1, ...common });
      if (exists.docs.length) return;
      await payload.create({ collection: "redirects", data: { domain: domainId, from, to, source: "import" }, ...common });
      report.counts.redirects++;
    };

    // --- Categories ------------------------------------------------------------
    const published = wxr.items.filter((i) => i.status === "publish" && (i.type === "post" || i.type === "page"));
    for (const i of wxr.items) {
      if ((i.type === "post" || i.type === "page") && i.status !== "publish") report.counts.skipped[i.status || "other"] = (report.counts.skipped[i.status || "other"] ?? 0) + 1;
    }
    const posts = published.filter((i) => i.type === "post");
    const categoryIds = new Map<string, number>();
    const categoryFor = async (nicename: string, name: string): Promise<number> => {
      const known = categoryIds.get(nicename);
      if (known) return known;
      const slug = slugify(nicename) || "non-classe";
      const found = await payload.find({ collection: "categories", where: { and: [{ domain: { equals: domainId } }, { slug: { equals: slug } }] }, limit: 1, ...common });
      let id = found.docs[0]?.id as number | undefined;
      if (!id) {
        const term = wxr.categories.find((c) => c.nicename === nicename);
        const created = await payload.create({
          collection: "categories",
          data: { domain: domainId, name: name || term?.name || nicename, slug, origin: { system: "wordpress", externalId: term?.termId ?? "" } },
          ...common,
        });
        id = created.id as number;
        report.counts.categories++;
        if (term?.termId) await redirect(`/?cat=${term.termId}`, `/category/${slug}`);
      }
      categoryIds.set(nicename, id);
      return id;
    };

    const youtubeChecks: { url: string; line: Line }[] = [];
    const lineOf = (item: WxrItem, extra: Record<string, unknown> = {}): Line => ({ wpId: item.id, title: decodeTitle(item.title), ...extra });
    const collect = (item: WxrItem, mapped: MapResult, unknownShortcodes: string[], simplified: string[]) => {
      for (const m of mapped.missingImages) report.missingImages.push(lineOf(item, m));
      for (const src of mapped.outsideImages) report.outsideImages.push(lineOf(item, { src }));
      for (const guid of mapped.missingVideos) report.missingVideos.push(lineOf(item, { guid }));
      for (const s of unknownShortcodes) report.unknownShortcodes.push(lineOf(item, { shortcode: s }));
      for (const what of [...simplified, ...mapped.simplified]) report.simplified.push(lineOf(item, { what }));
      for (const url of mapped.embedUrls) if (/youtube\.com|youtu\.be/.test(url)) youtubeChecks.push({ url, line: lineOf(item, { url }) });
    };
    const convert = async (item: WxrItem) => {
      const norm = normaliseWpContent({
        content: item.content,
        format: item.format,
        title: decodeTitle(item.title),
        attachments: (byParent.get(item.id) ?? []).map((a) => a.attachmentUrl),
        attachmentsById,
      });
      return { norm, mapped: await chunksToLexical(norm.chunks, mapDeps) };
    };

    // --- Articles --------------------------------------------------------------
    for (const item of posts) {
      await checkpoint();
      const existing = await payload.find({ collection: "articles", where: { and: [{ domain: { equals: domainId } }, { "origin.externalId": { equals: item.id } }] }, limit: 1, ...common });
      if (existing.docs.length) {
        report.alreadyImported.push(lineOf(item));
        continue;
      }
      if (!item.dateGmt) {
        report.counts.skipped.undated = (report.counts.skipped.undated ?? 0) + 1;
        continue;
      }
      const { norm, mapped } = await convert(item);
      const [first, ...others] = item.categories;
      if (others.length || item.tags.length) report.extraTerms.push(lineOf(item, { terms: [...others.map((c) => c.name), ...item.tags] }));
      const category = await categoryFor(first?.nicename ?? "non-classe", first?.name ?? "Non classé");
      let featuredImage: number | null = null;
      const thumb = item.thumbnailId ? attachmentsById.get(item.thumbnailId) : undefined;
      if (thumb) {
        const stored = await store(fullSizeUrl(thumb), decodeTitle(item.title), "image");
        if ("id" in stored) featuredImage = stored.id;
      } else if (item.format === "image") featuredImage = mapped.firstImageId;
      const comments = item.comments
        .filter((c) => c.approved && !c.type && c.text)
        .map((c) => ({ authorName: c.authorName || "Anonyme", date: c.dateGmt || item.dateGmt!, text: c.text.replace(/<[^>]+>/g, "") }));

      const slug = slugify(item.slug) || slugify(item.title) || `article-${item.id}`;
      let created: { id: number; path?: string | null };
      try {
        created = (await payload.create({
          collection: "articles",
          data: {
            domain: domainId,
            title: decodeTitle(item.title) || slug,
            slug,
            status: "draft",
            publishedAt: item.dateGmt,
            category,
            authorName: wxr.authors.get(item.authorLogin) ?? item.authorLogin,
            format: (["link", "image", "video", "audio"].includes(item.format) ? item.format : "standard") as "standard",
            excerpt: item.excerpt || undefined,
            featuredImage,
            body: mapped.body as never,
            archivedComments: comments,
            origin: { system: "wordpress", externalId: item.id, url: item.link },
            language: languageId,
            blogImport: importId,
          },
          ...common,
        })) as unknown as { id: number; path?: string | null };
      } catch (e) {
        report.conflicts.push(lineOf(item, { path: wpPath(item.link), with: "page", message: e instanceof Error ? e.message : String(e) }));
        continue;
      }
      report.counts.articles++;
      report.counts.comments += comments.length;
      collect(item, mapped, norm.unknownShortcodes, norm.simplified);
      const path = created.path ?? null;
      const old = wpPath(item.link);
      if (path && old && old !== path) {
        report.simplified.push(lineOf(item, { what: "path-differs", from: old, to: path }));
        await redirect(old, path);
      }
      if (path) {
        await redirect(`/?p=${item.id}`, path);
        for (const a of byParent.get(item.id) ?? []) {
          const ap = wpPath(a.link);
          if (ap) await redirect(ap, path);
          await redirect(`/?attachment_id=${a.id}`, path);
        }
      }
    }

    // --- Pages -----------------------------------------------------------------
    for (const item of published.filter((i) => i.type === "page")) {
      await checkpoint();
      const path = wpPath(item.link) ?? `/${slugify(item.slug || item.title)}`;
      const clash = await payload.find({ collection: "pages", where: { and: [{ domain: { equals: domainId } }, { path: { equals: path } }] }, limit: 1, ...common });
      if (clash.docs.length) {
        const mine = idOf((clash.docs[0] as { blogImport?: Ref }).blogImport);
        if (mine) report.alreadyImported.push(lineOf(item));
        else report.conflicts.push(lineOf(item, { path, with: "page" }));
        continue;
      }
      const { norm } = await convert(item);
      const html = await chunksToHtml(norm.chunks, (src, alt) => store(fullSizeUrl(src), alt, "image"), isOwnFile);
      const section = `<section class="trefle-imported">${html}</section>`;
      try {
        await payload.create({
          collection: "pages",
          data: {
            domain: domainId,
            title: decodeTitle(item.title) || path,
            path,
            status: "draft",
            pageType: "free",
            language: languageId!,
            builder: { projectData: { pages: [{ frames: [{ component: { type: "wrapper", components: section } }] }] }, html: section, css: "" },
            seo: { metaTitle: decodeTitle(item.title) },
            blogImport: importId,
          },
          ...common,
        });
      } catch (e) {
        report.conflicts.push(lineOf(item, { path, with: "page", message: e instanceof Error ? e.message : String(e) }));
        continue;
      }
      report.counts.pages++;
      for (const s of norm.unknownShortcodes) report.unknownShortcodes.push(lineOf(item, { shortcode: s }));
      for (const what of norm.simplified) report.simplified.push(lineOf(item, { what }));
      await redirect(`/?page_id=${item.id}`, path);
    }

    // --- Embedded videos that no longer exist ----------------------------------
    const queue = [...youtubeChecks];
    await Promise.all(
      Array.from({ length: Math.min(4, queue.length) }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          if ((await deps.checkEmbed(next.url)) === "gone") report.unavailableEmbeds.push(next.line);
        }
      }),
    );

    await save({ status: "done", report, source: null, finishedAt: new Date().toISOString() });
  } catch (e) {
    if (e instanceof Cancelled) {
      await save({ status: "cancelled", report, source: null, finishedAt: new Date().toISOString() });
      return;
    }
    log.error("blog import failed", { importId, error: e instanceof Error ? e.message : String(e) });
    report.error = e instanceof Error ? e.message : String(e);
    await save({ status: "failed", report, finishedAt: new Date().toISOString() });
  }
}

/** Page bodies stay HTML (the page editor parses it): images through the media library, players as links. */
async function chunksToHtml(
  chunks: Chunk[],
  storeImage: (src: string, alt: string) => Promise<{ id: number; url: string } | { failure: string }>,
  isOwnFile: (src: string) => boolean,
): Promise<string> {
  const parts: string[] = [];
  for (const c of chunks) {
    if (c.kind === "html") parts.push(c.html);
    else if (c.kind === "image") {
      const stored = isOwnFile(c.src) ? await storeImage(c.src, c.alt) : null;
      const img = stored && "url" in stored ? `<img src="${escapeHtml(stored.url)}" alt="${escapeHtml(c.alt)}">` : "";
      if (img) parts.push(c.href ? `<p><a href="${escapeHtml(c.href)}">${img}</a></p>` : `<p>${img}</p>`);
    } else if (c.kind === "embed") parts.push(`<p><a href="${escapeHtml(c.url)}">${escapeHtml(c.url)}</a></p>`);
  }
  return parts.join("");
}

export const blogImportTask: TaskConfig<"blog-import"> = {
  slug: "blog-import",
  label: "Import WordPress",
  inputSchema: [{ name: "blogImportId", type: "number", required: true }],
  retries: 0,
  handler: async ({ input, req }) => {
    await runBlogImport(req.payload, input.blogImportId);
    return { output: {} };
  },
};
