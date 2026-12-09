import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidateTags = vi.fn(async () => {});
vi.mock("../src/hooks/revalidate", () => ({ revalidateTags }));
// T072 — thumbnails have their own tests (video-posters.test.ts); no network here.
vi.mock("../src/lib/blog/video-posters", () => ({ ensureEmbedPosters: async (body: unknown) => body }));

const { runBlogImport, wpPath } = await import("../src/jobs/blogImport");
const { articleBeforeChange } = await import("../src/hooks/articles");
const { publishAllImported } = await import("../src/endpoints/blogImports");
const { fakePayload } = await import("./helpers/fake-payload");

/**
 * 024-blog (US2, contracts/wordpress-import.md) — the import job on the
 * trimmed export: drafts only, dates and addresses kept, comments without
 * personal data, redirects, media stored once, a second run creates nothing.
 */
const XML = readFileSync(join(__dirname, "fixtures/wxr/blog-sample.xml"), "utf8");
const YT = "https://www.youtube.com/watch?v=S393_d-On-0";

let payload: ReturnType<typeof fakePayload>;
const downloads: string[] = [];
const deps = {
  htmlToNodes: (html: string) => [{ type: "paragraph", html }],
  download: vi.fn(async (url: string, accept: string) => {
    downloads.push(url);
    if (url.includes("montage-chti-1998")) throw new Error("unreachable");
    return Buffer.from(`${accept}${url.replace(/-\d+x\d+/, "")}`);
  }),
  normalise: vi.fn(async (b: Buffer) => b),
  checkEmbed: vi.fn(async (url: string) => (url.includes("D9swLfQk7UQ") ? ("gone" as const) : ("ok" as const))),
};

beforeEach(() => {
  downloads.length = 0;
  vi.clearAllMocks();
  payload = fakePayload(
    {
      domains: [{ id: 3, hostname: "www.blog.test", defaultLanguage: 1, blog: { enabled: true, timeZone: "Europe/Paris" } }],
      languages: [{ id: 1, code: "fr", isActive: true }],
      pages: [],
      articles: [],
      categories: [],
      redirects: [],
      media: [],
      "blog-imports": [{ id: 50, domain: 3, status: "queued", source: XML, videoReplacements: [{ guid: "pYFGtoI9", url: YT }, { guid: "jrGZsUuM", url: "" }] }],
    },
    {
      // The real article hook: path from the date, page clash refused.
      articles: { beforeChange: ({ data }) => articleBeforeChange({ data, req: { payload, i18n: { language: "fr" } } } as never) as Promise<Record<string, unknown>> },
    },
  );
});

const run = () => runBlogImport(payload as never, 50, deps);
const imp = () => payload.db["blog-imports"]![0]!;
const report = () => imp().report as Record<string, unknown[]> & { counts: Record<string, unknown> };

describe("runBlogImport", () => {
  it("imports published posts and pages as drafts with their dates and addresses", async () => {
    await run();
    expect(imp().status).toBe("done");
    expect(imp().source).toBeNull();
    const articles = payload.db.articles!;
    expect(articles).toHaveLength(6);
    expect(articles.every((a) => a.status === "draft" && a.blogImport === 50)).toBe(true);
    const lensois = articles.find((a) => a.title === "Lensois en 1998")!;
    expect(lensois).toMatchObject({ publishedAt: "2012-05-07T07:25:52.000Z", path: "/2012/05/07/lensois-en-1998", format: "image", authorName: "Chti Guevara", language: 1 });
    expect((report().simplified ?? []).filter((l) => (l as { what: string }).what === "path-differs")).toEqual([]);
    expect(payload.db.pages!.map((p) => [p.path, p.status, p.pageType])).toEqual([
      ["/partenaires", "draft", "free"],
      ["/contact", "draft", "free"],
    ]);
    expect(report().counts).toMatchObject({ articles: 6, pages: 2, comments: 1, skipped: { draft: 1 } });
  });

  it("keeps the first category, reports the others, creates categories once", async () => {
    await run();
    expect(payload.db.categories!.map((c) => c.slug).sort()).toEqual(["audio", "liens", "photo", "video"]);
    expect(report().extraTerms).toEqual([{ wpId: "318", title: "Lensois en 1998", terms: ["Liens", "foot"] }]);
  });

  it("keeps approved comments without personal data", async () => {
    await run();
    const virginie = payload.db.articles!.find((a) => a.title === "Virginie, 5 ans.")!;
    expect(virginie.archivedComments).toEqual([{ authorName: "Visiteur", date: "2012-05-04T16:33:14.000Z", text: "Bon anniversaire !\nCh'est bin." }]);
    expect(JSON.stringify(payload.db.articles)).not.toMatch(/example\.test|192\.0\.2/);
  });

  it("swaps VideoPress videos for their new address, notes the missing ones", async () => {
    await run();
    const bodyOf = (title: string) => JSON.stringify(payload.db.articles!.find((a) => a.title === title)!.body);
    expect(bodyOf("Chtiguevara, ch'est mi !")).toContain(YT);
    expect(bodyOf("Luxe ?")).toContain("Vidéo indisponible.");
    expect(report().missingVideos).toEqual([{ wpId: expect.any(String), title: "Luxe ?", guid: "jrGZsUuM" }]);
    expect(report().unavailableEmbeds).toEqual([{ wpId: expect.any(String), title: "Ch'tarmania", url: "https://www.youtube.com/watch?v=D9swLfQk7UQ" }]);
  });

  it("stores images and sounds in the media library, once each, and reports failures", async () => {
    await run();
    const media = payload.db.media!;
    expect(media.some((m) => m.mimeType === "audio/mpeg")).toBe(true);
    expect(media.every((m) => m.mimeType === "audio/mpeg" || m.mimeType === "image/webp")).toBe(true);
    expect(new Set(downloads).size).toBe(downloads.length);
    expect(report().missingImages).toEqual([{ wpId: "318", title: "Lensois en 1998", src: expect.stringContaining("montage-chti-1998.jpg"), reason: "unreachable" }]);
  });

  it("gives every call its own context (the storage plugin keeps per-upload state in it)", async () => {
    // 2026-11-30: one shared context object made parallel media uploads skip each other.
    const contexts: unknown[] = [];
    for (const op of ["create", "update", "find", "findByID"] as const) {
      const target = payload as unknown as Record<string, (args: { context?: unknown }) => unknown>;
      const original = target[op]!;
      target[op] = (args) => {
        // Calls without a context come from the hooks under test, not from the job.
        if (args.context !== undefined) contexts.push(args.context);
        return original(args);
      };
    }
    await run();
    expect(payload.db.media!.length).toBeGreaterThan(1);
    expect(contexts.length).toBeGreaterThan(1);
    expect(new Set(contexts).size).toBe(contexts.length);
    expect(contexts.every((c) => (c as { skipRevalidate?: boolean }).skipRevalidate === true)).toBe(true);
  });

  it("creates the WordPress redirects", async () => {
    await run();
    const r = new Map(payload.db.redirects!.map((x) => [String(x.from), String(x.to)]));
    expect(r.get("/?p=318")).toBe("/2012/05/07/lensois-en-1998");
    expect(r.get("/?cat=994")).toBe("/category/photo");
    expect([...r.keys()].some((k) => k.startsWith("/?page_id="))).toBe(true);
    expect([...r.keys()].some((k) => k.startsWith("/?attachment_id="))).toBe(true);
  });

  it("creates nothing on a second run", async () => {
    await run();
    const counts = { a: payload.db.articles!.length, p: payload.db.pages!.length, c: payload.db.categories!.length, r: payload.db.redirects!.length };
    Object.assign(imp(), { status: "queued", source: XML });
    await run();
    expect({ a: payload.db.articles!.length, p: payload.db.pages!.length, c: payload.db.categories!.length, r: payload.db.redirects!.length }).toEqual(counts);
    expect(report().alreadyImported).toHaveLength(8);
    expect(report().counts).toMatchObject({ articles: 0, pages: 0 });
  });

  it("skips an article whose address a page already uses", async () => {
    payload.db.pages!.push({ id: 9, domain: 3, path: "/2012/05/07/lensois-en-1998", status: "published" });
    await run();
    expect(payload.db.articles!.some((a) => a.title === "Lensois en 1998")).toBe(false);
    expect(report().conflicts).toEqual([expect.objectContaining({ wpId: "318", title: "Lensois en 1998", path: "/2012/05/07/lensois-en-1998" })]);
  });

  it("stops at the next item when cancelled, keeping what exists", async () => {
    let seen = 0;
    const findByID = payload.findByID;
    payload.findByID = vi.fn(async (args: { collection: string; id: unknown }) => {
      const doc = await findByID(args);
      if (args.collection === "blog-imports" && ++seen === 4) return { ...doc, cancelRequested: true };
      return doc;
    }) as never;
    await run();
    expect(imp().status).toBe("cancelled");
    expect(payload.db.articles!.length).toBeGreaterThan(0);
    expect(payload.db.articles!.length).toBeLessThan(6);
  });

  it("revalidates nothing while importing (all drafts)", async () => {
    await run();
    expect(payload.create.mock.calls.every(([args]) => (args as { context?: { skipRevalidate?: boolean } }).context?.skipRevalidate === true)).toBe(true);
  });

  it("fails cleanly when the export is gone", async () => {
    imp().source = null;
    await run();
    expect(imp().status).toBe("failed");
    expect(report().error).toMatch(/upload it again/);
  });
});

describe("publishAllImported", () => {
  it("publishes the import's drafts with one revalidation", async () => {
    await run();
    revalidateTags.mockClear();
    const req = { payload } as never;
    expect(await publishAllImported(req, 50, 3)).toEqual({ articles: 6, pages: 2 });
    expect(payload.db.articles!.every((a) => a.status === "published")).toBe(true);
    expect(revalidateTags).toHaveBeenCalledTimes(1);
  });
});

describe("wpPath", () => {
  it("reads the path of a WordPress link", () => {
    expect(wpPath("https://chtiguevara.org/2012/05/07/x/")).toBe("/2012/05/07/x");
    expect(wpPath("https://chtiguevara.org/")).toBe("/");
    expect(wpPath("https://chtiguevara.org/?p=378")).toBeNull();
  });
});
