import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 024-blog (US1) — the blog in the catch-all route: visibility (draft,
 * future), pagination bounds, empty home, blog off, a page at the same path
 * wins; and a smoke render of the list and article templates (Principle IV).
 * Payload's REST API is faked from in-memory rows, `where[and][i][field][op]`
 * queries included, so the real query strings are exercised.
 */
type Row = Record<string, unknown> & { id: number };
const db: Record<string, Row[]> = {};

function fakeGet(path: string, query: Record<string, string>) {
  const collection = path.replace(/^\//, "");
  let rows = [...(db[collection] ?? [])];
  for (const [k, v] of Object.entries(query)) {
    const m = /^where(?:\[and\]\[\d+\])?\[([^\]]+)\]\[([a-z_]+)\]$/.exec(k);
    if (!m) continue;
    const [, field, op] = m;
    rows = rows.filter((r) => {
      const raw = r[field!];
      const val = raw && typeof raw === "object" ? (raw as { id: unknown }).id : raw;
      if (op === "equals") return String(val) === v;
      if (op === "less_than_equal") return String(val) <= v;
      if (op === "less_than") return String(val) < v;
      if (op === "greater_than") return String(val) > v;
      throw new Error(op);
    });
  }
  if (query.sort) {
    const desc = query.sort.startsWith("-");
    const key = query.sort.replace(/^-/, "");
    rows.sort((a, b) => (String(a[key]) < String(b[key]) ? -1 : 1) * (desc ? -1 : 1));
  }
  const limit = Number(query.limit ?? 10);
  const page = Number(query.page ?? 1);
  return { docs: rows.slice((page - 1) * limit, page * limit), totalDocs: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / limit)) };
}

const resolveDomain = vi.fn();
vi.mock("../src/lib/domains", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/domains")>("../src/lib/domains");
  return { ...actual, resolveDomain };
});
const getPublishedPage = vi.fn();
class PayloadUnavailableError extends Error {}
vi.mock("../src/lib/payload-client", () => ({
  get: vi.fn(async (path: string, query: Record<string, string>) => fakeGet(path, query)),
  getPublishedPage,
  pingPageView: vi.fn(),
  getSettings: vi.fn().mockResolvedValue({ cookieBannerTranslations: [] }),
  PayloadUnavailableError,
  domainFontFiles: () => [],
  getMediaAliases: async () => ({}),
}));
vi.mock("../src/lib/legal", () => ({
  legalLinks: async () => ({ policyHref: "/privacy", noticeHref: "/legal-notice", policyLabel: "Confidentialité", noticeLabel: "Mentions légales", language: "fr" }),
}));
vi.mock("../src/lib/tokens", () => ({ signFormToken: () => "t" }));
vi.mock("../src/lib/code-context", () => ({ codeContext: async () => ({ nonce: "n" }) }));
vi.mock("../src/lib/edge-mode", () => ({ isEdgeRender: async () => false }));
// The visitor's origin comes from the request headers (outside a request here).
vi.mock("../src/lib/blog-feed", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/blog-feed")>("../src/lib/blog-feed");
  return { ...actual, requestOrigin: async () => "https://blog.test" };
});
// Tagging (GTM, consent banner) is an async server component, tested on its own.
vi.mock("../src/components/tagging", () => ({ Tagging: () => null }));

const { default: LandingPage, generateMetadata } = await import("../src/app/[[...slug]]/page");

const domain = { id: "3", hostname: "blog.test", isActive: true, defaultLanguage: { code: "fr" }, blog: { enabled: true, title: "chtiguevara", tagline: "Viv' Eul' Revolution !", pageSize: 2, timeZone: "Europe/Paris" } };
const photo = { id: 7, name: "Photo", slug: "photo", domain: 3 };
const art = (id: number, day: string, over: Partial<Row> = {}): Row => ({
  id,
  domain: 3,
  title: `Article ${id}`,
  slug: `a${id}`,
  path: `/2012/05/${day}/a${id}`,
  status: "published",
  publishedAt: `2012-05-${day}T10:00:00.000Z`,
  updatedAt: "2012-06-01T00:00:00.000Z",
  category: photo,
  bodyHtml: `<p>Texte ${id}</p>`,
  ...over,
});

const render = async (slug?: string[]) => renderToStaticMarkup(await LandingPage({ params: Promise.resolve({ slug }) }));
const notFound = (p: Promise<unknown>) => expect(p).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);

beforeEach(() => {
  vi.clearAllMocks();
  resolveDomain.mockResolvedValue(domain);
  getPublishedPage.mockResolvedValue(null);
  db.categories = [photo];
  db.articles = [
    art(1, "01"),
    art(2, "02", { archivedComments: [{ authorName: "Visiteur", date: "2012-05-02T12:00:00.000Z", text: "Bravo\nles gars" }] }),
    art(3, "03", { bodyHtml: '<figure class="trefle-embed" data-provider="youtube" data-src="https://www.youtube-nocookie.com/embed/wdyC0Oad460"><a href="https://www.youtube.com/watch?v=wdyC0Oad460">YouTube</a></figure>' }),
    art(4, "04", { status: "draft" }),
    art(5, "05", { publishedAt: "2999-01-01T00:00:00.000Z" }),
  ];
});

describe("blog home and pagination", () => {
  it("lists visible articles newest first, page size from the domain", async () => {
    const html = await render();
    expect(html.indexOf("Article 3")).toBeLessThan(html.indexOf("Article 2"));
    expect(html).not.toContain("Article 1");
    expect(html).not.toContain("Article 4"); // draft
    expect(html).not.toContain("Article 5"); // future
    expect(html).toContain('href="/page/2"');
    expect(html).toContain("chtiguevara");
    expect(html).toContain('href="/category/photo"');
    expect(html).toContain('<time dateTime="2012-05-03T10:00:00.000Z">3 mai 2012</time>');
  });

  it("serves page 2 and refuses a page past the end", async () => {
    expect(await render(["page", "2"])).toContain("Article 1");
    await notFound(render(["page", "3"]));
  });

  it("redirects /page/1 to the home", async () => {
    await expect(render(["page", "1"])).rejects.toThrow(/NEXT_REDIRECT/);
  });

  it("shows an empty state, not an error, on a blog without articles", async () => {
    db.articles = [];
    expect(await render()).toContain("Aucun article pour l&#x27;instant.");
  });

  it("does not exist when the blog is off", async () => {
    resolveDomain.mockResolvedValue({ ...domain, blog: { enabled: false } });
    await notFound(render());
  });

  it("lets a page at the same path win", async () => {
    getPublishedPage.mockResolvedValue({ id: "9", title: "Home page", path: "/", builder: { html: "<p>a page</p>", css: "" }, form: {} });
    const html = await render();
    expect(html).toContain("a page");
    expect(html).not.toContain("tf-blog");
  });
});

describe("article page", () => {
  it("renders title, date, category, body and archived comments", async () => {
    const html = await render(["2012", "05", "02", "a2"]);
    expect(html).toContain("<h1>Article 2</h1>");
    expect(html).toContain("2 mai 2012");
    expect(html).toContain("<p>Texte 2</p>");
    expect(html).toContain("Commentaires (archive)");
    expect(html).toContain("Bravo\nles gars");
    expect(html).toContain('href="/2012/05/01/a1" rel="prev"');
    expect(html).toContain('href="/2012/05/03/a3" rel="next"');
  });

  it("keeps embeds as a link placeholder (no iframe in the HTML)", async () => {
    const html = await render(["2012", "05", "03", "a3"]);
    expect(html).toContain('data-src="https://www.youtube-nocookie.com/embed/wdyC0Oad460"');
    expect(html).not.toContain("<iframe");
  });

  it("is not found while draft or before its date", async () => {
    await notFound(render(["2012", "05", "04", "a4"]));
    await notFound(render(["2012", "05", "05", "a5"]));
  });

  it("has a title and a description", async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ slug: ["2012", "05", "02", "a2"] }) });
    expect(meta).toMatchObject({
      title: "Article 2 – chtiguevara",
      description: "Texte 2 — « Article 2 » — Photo du 2 mai 2012 sur chtiguevara. Viv' Eul' Revolution !",
      alternates: { canonical: "https://blog.test/2012/05/02/a2", types: { "application/rss+xml": [{ url: "https://blog.test/feed", title: "chtiguevara" }] } },
      openGraph: { type: "article", url: "https://blog.test/2012/05/02/a2", publishedTime: "2012-05-02T10:00:00.000Z", modifiedTime: "2012-06-01T00:00:00.000Z" },
    });
  });

  it("carries BlogPosting structured data", async () => {
    const html = await render(["2012", "05", "02", "a2"]);
    expect(html).toContain('<script type="application/ld+json" nonce="n">');
    expect(html).toContain('"@type":"BlogPosting"');
  });
});

describe("stored redirects", () => {
  it("send an old address to its new one after pages and blog", async () => {
    db.redirects = [{ id: 1, domain: 3, from: "/2012/05/07/lensois-en-1998/montage-chti-1998", to: "/2012/05/07/lensois-en-1998" }];
    await expect(render(["2012", "05", "07", "lensois-en-1998", "montage-chti-1998"])).rejects.toThrow(/NEXT_REDIRECT/);
    await notFound(render(["nothing-here"]));
  });

  it("send WordPress feed variants to /feed", async () => {
    await expect(render(["feed", "rss"])).rejects.toThrow(/NEXT_REDIRECT/);
  });
});

describe("category page", () => {
  it("lists the category's articles and 404s for an unknown one", async () => {
    const html = await render(["category", "photo"]);
    expect(html).toContain("Dans « Photo »");
    expect(html).toContain("Article 3");
    await notFound(render(["category", "nope"]));
  });

  it("lists newest first by default, with « older » on the next page", async () => {
    const html = await render(["category", "photo"]);
    expect(html.indexOf("Article 3")).toBeLessThan(html.indexOf("Article 2"));
    expect(html).not.toContain("Article 1");
    expect(html).toContain("Articles plus anciens →");
  });

  it("lists oldest first when the category says so, labels flipped", async () => {
    db.categories = [{ ...photo, articleOrder: "oldest" }];
    const first = await render(["category", "photo"]);
    expect(first.indexOf("Article 1")).toBeLessThan(first.indexOf("Article 2"));
    expect(first).not.toContain("Article 3");
    expect(first).toContain("Articles plus récents →");
    const second = await render(["category", "photo", "page", "2"]);
    expect(second).toContain("Article 3");
    expect(second).toContain("← Articles plus anciens");
    // The blog home is unaffected.
    const home = await render();
    expect(home.indexOf("Article 3")).toBeLessThan(home.indexOf("Article 2"));
  });
});

describe("blog style (logo, CSS, category classes)", () => {
  it("emits the domain's blog CSS and shows the logo with the title as its alt", async () => {
    resolveDomain.mockResolvedValue({
      ...domain,
      blog: { ...domain.blog, css: "body { background: #476047 }", logo: { id: 1, url: "https://assets.test/logo.png", width: 276, height: 300 } },
    });
    const html = await render();
    expect(html).toContain('<style data-trefle="blog-css">body { background: #476047 }</style>');
    expect(html).toContain('<a href="/" class="tf-blog-logo"><img src="https://assets.test/logo.png" alt="chtiguevara" width="276" height="300" data-w="600"></a>');
  });

  it("cannot close its style element", async () => {
    resolveDomain.mockResolvedValue({ ...domain, blog: { ...domain.blog, css: "a{}</style><script>alert(1)</script>" } });
    const html = await render();
    expect(html).not.toContain("</style><script>");
    expect(html).toContain("a{}<\\/style><script>");
  });

  it("adds nothing without CSS or logo", async () => {
    const html = await render();
    expect(html).not.toContain("blog-css");
    expect(html).not.toContain("tf-blog-logo");
  });

  it("marks list items and the article with their category", async () => {
    expect(await render()).toContain('<li class="tf-blog-item tf-blog-cat-photo">');
    expect(await render(["2012", "05", "02", "a2"])).toContain('<article class="tf-blog-article tf-blog-cat-photo">');
  });
});

describe("blog SEO (descriptions, headings, share images)", () => {
  const meta = async (slug?: string[]) => generateMetadata({ params: Promise.resolve({ slug }) });

  it("generates a description for an article whose text is only its title", async () => {
    db.articles = [art(1, "16", { title: "Eul' Maroilles", bodyHtml: "<p>Eul&#39; Maroilles</p>" })];
    const m = await meta(["2012", "05", "16", "a1"]);
    expect(m.description).toBe("« Eul' Maroilles » — Photo du 16 mai 2012 sur chtiguevara. Viv' Eul' Revolution !");
  });

  it("adds the generated sentence to a short text and keeps a long one as it is", async () => {
    const long = "Un long texte qui raconte toute l'histoire du maroilles, depuis l'abbaye jusqu'aux tables de tout le Nord.";
    db.articles = [art(1, "16", { bodyHtml: "<p>Court.</p>" }), art(2, "17", { bodyHtml: `<p>${long}</p>` })];
    expect((await meta(["2012", "05", "16", "a1"])).description).toBe("Court. — « Article 1 » — Photo du 16 mai 2012 sur chtiguevara. Viv' Eul' Revolution !");
    expect((await meta(["2012", "05", "17", "a2"])).description).toBe(long);
  });

  it("ignores the import's « Vidéo indisponible. » placeholder", async () => {
    db.articles = [art(1, "16", { bodyHtml: "<p>Vidéo indisponible.</p>" })];
    expect((await meta(["2012", "05", "16", "a1"])).description).toBe("« Article 1 » — Photo du 16 mai 2012 sur chtiguevara. Viv' Eul' Revolution !");
  });

  it("keeps the article's own SEO description", async () => {
    db.articles = [art(1, "16", { seo: { metaDescription: "Choisie à la main." } })];
    expect((await meta(["2012", "05", "16", "a1"])).description).toBe("Choisie à la main.");
  });

  it("shares the YouTube thumbnail of a video article, else the blog logo", async () => {
    resolveDomain.mockResolvedValue({ ...domain, blog: { ...domain.blog, logo: { id: 1, url: "https://assets.test/logo.png" } } });
    expect((await meta(["2012", "05", "03", "a3"])).openGraph).toMatchObject({ images: ["https://i.ytimg.com/vi/wdyC0Oad460/hqdefault.jpg"] });
    expect((await meta(["2012", "05", "01", "a1"])).openGraph).toMatchObject({ images: ["https://assets.test/logo.png"] });
    expect((await meta()).openGraph).toMatchObject({ images: ["https://assets.test/logo.png"] });
  });

  it("makes the blog title the <h1> of the home only", async () => {
    expect(await render()).toContain('<h1 class="tf-blog-title">');
    expect(await render(["page", "2"])).toContain('<h1 class="tf-blog-title">');
    const article = await render(["2012", "05", "02", "a2"]);
    expect(article).toContain('<p class="tf-blog-title">');
    expect(article.match(/<h1/g)).toHaveLength(1);
    const category = await render(["category", "photo"]);
    expect(category).toContain('<p class="tf-blog-title">');
    expect(category.match(/<h1/g)).toHaveLength(1);
  });

  it("puts a VideoObject in a video article's structured data", async () => {
    const html = await render(["2012", "05", "03", "a3"]);
    expect(html).toContain('"@type":"VideoObject"');
  });
});

describe("featured image", () => {
  const img = { id: 9, url: "https://assets.test/montage-19106e79.webp", width: 390, height: 390 };
  const imgCount = (html: string) => (html.match(/<img /g) ?? []).length;

  it("is not shown twice when the text starts with it, with images through ImgProxy", async () => {
    vi.stubEnv("IMGPROXY_KEY", "0123456789abcdef");
    vi.stubEnv("IMGPROXY_SALT", "fedcba9876543210");
    vi.stubEnv("ASSET_ORIGIN", "https://assets.test");
    try {
      db.articles = [art(1, "14", { featuredImage: img, bodyHtml: `<img src="${img.url}" alt="x" width="390" height="390">` })];
      const html = await render(["2012", "05", "14", "a1"]);
      expect(html).not.toContain("tf-blog-featured");
      expect(imgCount(html)).toBe(1);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("is shown on top when the text does not hold it", async () => {
    db.articles = [art(1, "14", { featuredImage: img, bodyHtml: "<p>Texte</p>" })];
    expect(await render(["2012", "05", "14", "a1"])).toContain('<div class="tf-blog-featured">');
  });
});

describe("previous / next links", () => {
  it("have short labels in their own element, before the link", async () => {
    const html = await render(["2012", "05", "02", "a2"]);
    expect(html).toContain('<span class="tf-blog-adjacent-label">Précédent :</span> <a href="/2012/05/01/a1" rel="prev">Article 1</a>');
    expect(html).toContain('<span class="tf-blog-adjacent-label">Suivant :</span> <a href="/2012/05/03/a3" rel="next">Article 3</a>');
  });
});
