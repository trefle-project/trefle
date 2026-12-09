import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidateTags = vi.fn(async () => {});
vi.mock("../src/hooks/revalidate", () => ({ revalidateTags }));
// T072 — the YouTube thumbnail download, without the network.
const downloadMedia = vi.fn(async (url: string) => Buffer.from(`jpeg:${url}`));
vi.mock("../src/lib/import/images", () => ({ downloadMedia, normalise: async (b: Buffer) => b }));
vi.mock("sharp", () => ({ default: () => ({ metadata: async () => ({ width: 1280 }) }) }));

const { articleBeforeChange, articleRedirectOnMove, articleRedirectsOnDelete, articleRevalidate } = await import("../src/hooks/articles");
const { Categories } = await import("../src/collections/Categories");
const { articleBodyToHtml, embedHtml } = await import("../src/fields/article-body");
const { fakePayload } = await import("./helpers/fake-payload");

/**
 * 024-blog (research R2, R3, R6) — the article hooks against a tiny
 * in-memory stand-in for Payload's local API.
 */

const seed = () => ({
  domains: [{ id: 3, blog: { enabled: true, timeZone: "Europe/Paris" } }],
  pages: [{ id: 1, domain: 3, path: "/2012/08/21/a-page" }],
  articles: [{ id: 10, domain: 3, slug: "luxe", path: "/2012/07/11/luxe", status: "published" }],
  redirects: [{ id: 20, domain: 3, from: "/?p=42", to: "/2012/07/11/luxe", source: "import" }],
  media: [
    { id: 5, url: "/media/maroilles.webp", alt: "Un maroilles", mimeType: "image/webp", width: 800, height: 600 },
    { id: 6, url: "/media/tchao.mp3", alt: "Tchao Bébert", mimeType: "audio/mpeg", filename: "tchao.mp3" },
  ],
});

let payload: ReturnType<typeof fakePayload>;
const req = () => ({ payload, i18n: { language: "fr" } }) as never;
const before = (data: Record<string, unknown>, originalDoc?: Record<string, unknown>) =>
  articleBeforeChange({ data: { ...data }, originalDoc, req: req(), operation: originalDoc ? "update" : "create" } as never) as Promise<Record<string, unknown>>;

beforeEach(() => {
  payload = fakePayload(seed());
  revalidateTags.mockClear();
});

describe("articleBeforeChange", () => {
  it("derives slug and path from title and date in the blog's zone", async () => {
    const out = await before({ domain: 3, title: "Le Pastis du Nord", status: "draft", publishedAt: "2012-07-23T08:00:00Z" });
    expect(out.slug).toBe("le-pastis-du-nord");
    expect(out.path).toBe("/2012/07/23/le-pastis-du-nord");
  });

  it("dates a published article without a date now", async () => {
    const out = await before({ domain: 3, title: "Nouveau", status: "published" });
    expect(typeof out.publishedAt).toBe("string");
    expect(out.path).toMatch(/^\/\d{4}\/\d{2}\/\d{2}\/nouveau$/);
  });

  it("suffixes a slug already used the same day", async () => {
    const out = await before({ domain: 3, title: "Luxe", slug: "luxe", publishedAt: "2012-07-11T10:00:00Z" });
    expect(out.slug).toBe("luxe-2");
    expect(out.path).toBe("/2012/07/11/luxe-2");
  });

  it("keeps its own slug when the article is saved again", async () => {
    const out = await before({ title: "Luxe ?" }, { id: 10, domain: 3, slug: "luxe", publishedAt: "2012-07-11T10:00:00Z", status: "published" });
    expect(out.path).toBe("/2012/07/11/luxe");
  });

  it("refuses a path a page of the domain uses", async () => {
    await expect(before({ domain: 3, title: "A page", slug: "a-page", publishedAt: "2012-08-21T10:00:00Z" })).rejects.toThrow();
  });

  it("has no path without a date", async () => {
    expect((await before({ domain: 3, title: "Brouillon", status: "draft" })).path).toBeNull();
  });

  it("renders the body with images, sounds and embeds", async () => {
    const body = {
      root: {
        type: "root",
        children: [
          { type: "paragraph", version: 1, children: [{ type: "text", text: "Eul' Maroilles", version: 1, format: 0 }] },
          { type: "upload", relationTo: "media", value: 5, version: 3 },
          { type: "upload", relationTo: "media", value: 6, version: 3 },
          { type: "block", version: 2, fields: { blockType: "embed", url: "https://www.youtube.com/watch?v=wdyC0Oad460", caption: "Mi chui ch'ti" } },
        ],
      },
    };
    const out = await before({ domain: 3, title: "Maroilles", body });
    const html = String(out.bodyHtml);
    expect(html).toContain("<p>Eul&#39; Maroilles</p>");
    expect(html).toContain('<img src="/media/maroilles.webp" alt="Un maroilles" width="800" height="600" loading="lazy">');
    expect(html).toContain('<audio controls preload="none" src="/media/tchao.mp3">');
    expect(html).toContain('data-src="https://www.youtube-nocookie.com/embed/wdyC0Oad460"');
    expect(html).not.toContain("<iframe");
    // T072 — its thumbnail, stored with us and kept in the block.
    const poster = payload.db.media!.find((m) => String(m.filename).startsWith("youtube-wdyC0Oad460-"))!;
    expect(downloadMedia).toHaveBeenCalledWith("https://i.ytimg.com/vi/wdyC0Oad460/maxresdefault.jpg", "image/");
    expect(html).toContain(`<img class="trefle-embed-poster" src="/media/${poster.filename}" alt="" loading="lazy">`);
    const block = (out.body as { root: { children: { fields?: { poster?: unknown } }[] } }).root.children[3]!;
    expect(block.fields!.poster).toBe(poster.id);
  });
});

describe("embedHtml", () => {
  it("turns an unknown provider into a link and escapes", () => {
    expect(embedHtml('https://example.com/v?a="1"', "<b>")).toBe('<p class="trefle-embed-link"><a href="https://example.com/v?a=&quot;1&quot;" rel="noopener noreferrer">&lt;b&gt;</a></p>');
  });

  it("is empty for an empty body", async () => {
    expect(await articleBodyToHtml(null, payload as never)).toBe("");
  });
});

describe("articleRedirectOnMove", () => {
  const move = (prev: Record<string, unknown>, doc: Record<string, unknown>) =>
    articleRedirectOnMove({ doc: { id: 10, domain: 3, ...doc }, previousDoc: { id: 10, domain: 3, ...prev }, req: req() } as never);

  it("leaves a redirect and moves redirects pointing at the old path", async () => {
    await move({ status: "published", path: "/2012/07/11/luxe" }, { status: "published", path: "/2012/07/12/luxe" });
    const r = payload.db.redirects!;
    expect(r.find((x) => x.from === "/2012/07/11/luxe")?.to).toBe("/2012/07/12/luxe");
    expect(r.find((x) => x.from === "/?p=42")?.to).toBe("/2012/07/12/luxe");
  });

  it("drops a redirect whose old address is now live", async () => {
    payload.db.redirects!.push({ id: 21, domain: 3, from: "/2012/07/12/luxe", to: "/elsewhere", source: "manual" });
    await move({ status: "published", path: "/2012/07/11/luxe" }, { status: "published", path: "/2012/07/12/luxe" });
    expect(payload.db.redirects!.some((x) => x.from === "/2012/07/12/luxe")).toBe(false);
  });

  it("does nothing for a draft or an unchanged path", async () => {
    await move({ status: "draft", path: "/2012/07/11/luxe" }, { status: "published", path: "/2012/07/12/luxe" });
    await move({ status: "published", path: "/2012/07/11/luxe" }, { status: "published", path: "/2012/07/11/luxe" });
    expect(payload.create).not.toHaveBeenCalled();
  });
});

describe("articleRedirectsOnDelete", () => {
  const del = (doc: Record<string, unknown>) => articleRedirectsOnDelete({ doc: { id: 10, domain: 3, path: "/2012/07/11/luxe", ...doc }, req: req() } as never);

  it("sends the deleted article's address and the redirects that led to it to the home", async () => {
    payload.db.redirects!.push({ id: 21, domain: 3, from: "/?attachment_id=7", to: "/2012/07/11/luxe", source: "import" });
    payload.db.redirects!.push({ id: 22, domain: 3, from: "/?p=43", to: "/2012/07/12/other", source: "import" });
    payload.db.redirects!.push({ id: 23, domain: 4, from: "/?p=42", to: "/2012/07/11/luxe", source: "import" });
    await del({ status: "published" });
    const r = payload.db.redirects!;
    expect(r.find((x) => x.id === 20)?.to).toBe("/");
    expect(r.find((x) => x.id === 21)?.to).toBe("/");
    expect(r.find((x) => x.id === 22)?.to).toBe("/2012/07/12/other");
    expect(r.find((x) => x.id === 23)?.to).toBe("/2012/07/11/luxe");
    expect(r.find((x) => x.domain === 3 && x.from === "/2012/07/11/luxe")?.to).toBe("/");
  });

  it("adds no redirect from the address of a draft that was never public", async () => {
    await del({ status: "draft" });
    expect(payload.db.redirects!.some((x) => x.from === "/2012/07/11/luxe")).toBe(false);
    expect(payload.db.redirects!.find((x) => x.id === 20)?.to).toBe("/");
  });
});

describe("articleRevalidate", () => {
  it("revalidates the domain when published content changes, not for drafts", () => {
    articleRevalidate({ doc: { domain: 3, status: "draft" }, previousDoc: { domain: 3, status: "draft" } } as never);
    expect(revalidateTags).not.toHaveBeenCalled();
    articleRevalidate({ doc: { domain: { id: 4 }, status: "published" }, previousDoc: { domain: 3, status: "published" } } as never);
    expect(revalidateTags).toHaveBeenCalledWith({ reason: "blog-changed", tags: ["domain:4", "domain:3"] });
  });
});

describe("categories", () => {
  it("refuses deleting a category that still has articles", async () => {
    payload.db.articles!.push({ id: 11, domain: 3, category: 7 });
    const hook = Categories.hooks!.beforeDelete![0]!;
    await expect(hook({ id: 7, req: req() } as never)).rejects.toThrow(/1 article/);
    await expect(hook({ id: 8, req: req() } as never)).resolves.toBeUndefined();
  });

  it("takes the slug from the name when empty", () => {
    const hook = Categories.hooks!.beforeValidate![0]!;
    expect(hook({ data: { name: "Vidéo", slug: "" } } as never)).toEqual({ name: "Vidéo", slug: "video" });
  });
});
