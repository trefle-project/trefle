import { addDataAndFileToRequest, type Endpoint, type PayloadRequest, type Where } from "payload";
import { embedFromUrl } from "@trefle/shared";

import { isAdmin } from "../access";
import { revalidateTags } from "../hooks/revalidate";
import { adminText } from "../i18n";
import { WxrError, parseWxr, videoPressVideos, type Wxr } from "../lib/blog/wxr-parse";

/**
 * 024-blog (contracts/wordpress-import.md) — the WordPress import's actions,
 * Administrators only:
 *   POST /api/blog-imports/:id/analyse      multipart `file` (the .xml export)
 *   POST /api/blog-imports/:id/start
 *   POST /api/blog-imports/:id/cancel
 *   POST /api/blog-imports/:id/publish-all
 */

export const MAX_WXR_BYTES = 20 * 1024 * 1024;
const MULTIPART_SLACK = 64 * 1024;

type Doc = {
  id: number;
  status: string;
  domain: number | { id: number };
  cancelRequested?: boolean | null;
  videoReplacements?: { guid: string; postTitle?: string | null; postDate?: string | null; url?: string | null }[] | null;
};

const fail = (status: number, message: string) => Response.json({ errors: [{ message }] }, { status });
const idOf = (v: number | { id: number }) => (typeof v === "object" ? v.id : v);

async function load(req: PayloadRequest): Promise<Doc | Response> {
  if (!isAdmin({ req } as never) || !req.user) return new Response(null, { status: 403 });
  const id = Number(req.routeParams?.id);
  if (!Number.isInteger(id)) return new Response(null, { status: 404 });
  const doc = await req.payload.findByID({ collection: "blog-imports", id, depth: 0, overrideAccess: true }).catch(() => null);
  return doc ? (doc as unknown as Doc) : new Response(null, { status: 404 });
}

/** Counts shown before the import runs. */
export function summarise(wxr: Wxr) {
  const published = wxr.items.filter((i) => i.status === "publish");
  const posts = published.filter((i) => i.type === "post");
  return {
    siteTitle: wxr.site.title,
    siteLink: wxr.site.link,
    articles: posts.length,
    pages: published.filter((i) => i.type === "page").length,
    comments: posts.reduce((n, p) => n + p.comments.filter((c) => c.approved && !c.type).length, 0),
    categories: new Set(posts.flatMap((p) => p.categories.map((c) => c.nicename))).size,
    skipped: wxr.items.filter((i) => (i.type === "post" || i.type === "page") && i.status !== "publish").length,
  };
}

export const blogImportAnalyseEndpoint: Endpoint = {
  path: "/:id/analyse",
  method: "post",
  handler: async (req) => {
    const doc = await load(req);
    if (doc instanceof Response) return doc;
    const t = adminText(req.i18n?.language);
    if (doc.status !== "new" && doc.status !== "analysed") return fail(409, t("blog.importAlreadyStarted"));

    const domain = await req.payload.findByID({ collection: "domains", id: idOf(doc.domain), depth: 0, overrideAccess: true }).catch(() => null);
    if (!domain?.blog?.enabled) return fail(400, t("blog.importBlogOff"));

    if (Number(req.headers.get("content-length") ?? 0) > MAX_WXR_BYTES + MULTIPART_SLACK) return fail(413, t("blog.importTooLarge"));
    await addDataAndFileToRequest(req);
    const file = req.file;
    if (!file?.data?.length) return fail(400, t("blog.importChooseFile"));
    if (file.data.length > MAX_WXR_BYTES) return fail(413, t("blog.importTooLarge"));

    const xml = Buffer.from(file.data).toString("utf8");
    let wxr: Wxr;
    try {
      wxr = parseWxr(xml);
    } catch (e) {
      if (e instanceof WxrError) return fail(400, t("blog.importNotWxr"));
      throw e;
    }

    // Keep addresses already typed for a video (re-analysing the same export).
    const known = new Map((doc.videoReplacements ?? []).map((v) => [v.guid, v.url ?? ""]));
    const videoReplacements = videoPressVideos(wxr).map((v) => ({ ...v, url: known.get(v.guid) ?? "" }));
    const summary = summarise(wxr);
    await req.payload.update({
      collection: "blog-imports",
      id: doc.id,
      overrideAccess: true,
      depth: 0,
      data: { status: "analysed", source: xml, fileName: (file.name ?? "export.xml").replace(/[\\/]/g, "").replace(/\p{Cc}/gu, "").slice(0, 200), summary, videoReplacements },
    });
    return Response.json({ id: doc.id, status: "analysed", summary, videos: videoReplacements.length });
  },
};

export const blogImportStartEndpoint: Endpoint = {
  path: "/:id/start",
  method: "post",
  handler: async (req) => {
    const doc = await load(req);
    if (doc instanceof Response) return doc;
    const t = adminText(req.i18n?.language);
    if (doc.status !== "analysed") return fail(409, t("blog.importNotAnalysed"));
    const bad = (doc.videoReplacements ?? []).find((v) => v.url && !embedFromUrl(v.url));
    if (bad) return fail(400, t("blog.importBadVideoUrl", { title: bad.postTitle ?? bad.guid }));

    await req.payload.update({ collection: "blog-imports", id: doc.id, overrideAccess: true, depth: 0, data: { status: "queued", startedAt: new Date().toISOString(), cancelRequested: false } });
    const job = await req.payload.jobs.queue({ task: "blog-import", input: { blogImportId: doc.id }, queue: "imports" });
    void req.payload.jobs.runByID({ id: job.id }).catch(() => undefined);
    return Response.json({ id: doc.id, status: "queued" }, { status: 202 });
  },
};

export const blogImportCancelEndpoint: Endpoint = {
  path: "/:id/cancel",
  method: "post",
  handler: async (req) => {
    const doc = await load(req);
    if (doc instanceof Response) return doc;
    if (doc.status !== "queued" && doc.status !== "running") return fail(409, adminText(req.i18n?.language)("blog.importNotRunning"));
    await req.payload.update({ collection: "blog-imports", id: doc.id, overrideAccess: true, depth: 0, data: { cancelRequested: true } });
    return Response.json({ id: doc.id, cancelRequested: true }, { status: 202 });
  },
};

/** Publishes every article and page of a finished import that is still a draft; one revalidation. */
export async function publishAllImported(req: PayloadRequest, importId: number, domainId: number): Promise<{ articles: number; pages: number }> {
  const where: Where = { and: [{ blogImport: { equals: importId } }, { status: { equals: "draft" } }] };
  const common = { overrideAccess: true, depth: 0, req, context: { skipRevalidate: true } } as const;
  const a = await req.payload.update({ collection: "articles", where, data: { status: "published" }, ...common });
  const p = await req.payload.update({ collection: "pages", where, data: { status: "published" }, ...common });
  void revalidateTags({ reason: "blog-changed", tags: [`domain:${domainId}`, "page-list"] });
  return { articles: a.docs.length, pages: p.docs.length };
}

export const blogImportPublishAllEndpoint: Endpoint = {
  path: "/:id/publish-all",
  method: "post",
  handler: async (req) => {
    const doc = await load(req);
    if (doc instanceof Response) return doc;
    if (doc.status !== "done") return fail(409, adminText(req.i18n?.language)("blog.importNotDone"));
    const published = await publishAllImported(req, doc.id, idOf(doc.domain));
    return Response.json({ id: doc.id, published });
  },
};
