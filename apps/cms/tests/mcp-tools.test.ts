import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as PageStats from "../src/lib/page-stats";

const totals = vi.fn();
const series = vi.fn();
vi.mock("../src/lib/page-stats", async (orig) => ({
  ...(await orig<typeof PageStats>()),
  drizzleOf: () => ({}),
  pageStatsTotals: (...a: unknown[]) => totals(...a),
  pageStatsSeries: (...a: unknown[]) => series(...a),
}));
vi.mock("../src/endpoints/pageStatsReport", () => ({
  callerZone: async () => "Europe/Paris",
  defaultPeriod: () => ({ from: "2026-11-06", to: "2026-12-05" }),
}));

import { HourRangeError } from "../src/lib/page-stats";
import { getArticle, listArticles } from "../src/mcp/tools/articles";
import { listExperiments } from "../src/mcp/tools/experiments";
import { pageFigures, pageFiguresSeries } from "../src/mcp/tools/figures";
import { getPage, listPages } from "../src/mcp/tools/pages";
import { MCP_TOOLS } from "../src/mcp/plugin";
import { writeStatus } from "../src/mcp/tools/status";

/**
 * 025-mcp-read-access (T029) — the seven read tools: argument checks, the
 * queries they send (always as the key's member, only the fields they need),
 * and what they return (never the builder's data, page scripts, article HTML
 * or comments).
 */

const member = (role: "admin" | "editor", over: object = {}) => ({ id: 1, role, isActive: true, collection: "users", _strategy: "api-key", mcpKeyId: 7, ...over });

type FindArgs = { collection: string; where?: unknown; select?: Record<string, unknown>; overrideAccess?: boolean; user?: unknown; limit?: number; page?: number; sort?: string };
let find: ReturnType<typeof vi.fn>;
let settings: { adminLanguage?: string | null };

const request = (user: unknown = member("editor")) => ({ user, payload: { find, findGlobal: async () => settings } }) as never;
const page = (docs: unknown[], extra: object = {}) => ({ docs, page: 1, totalPages: 1, totalDocs: docs.length, ...extra });
const calls = () => find.mock.calls.map((c) => c[0] as FindArgs);

beforeEach(() => {
  find = vi.fn(async () => page([]));
  settings = { adminLanguage: "fr" };
  totals.mockReset();
  series.mockReset();
});

/** Every query a tool sends runs with the caller's rights. */
const expectAsCaller = (req: { user: unknown }) => {
  for (const c of calls()) {
    expect(c.overrideAccess, c.collection).toBe(false);
    expect(c.user, c.collection).toBe(req.user);
  }
};

describe("argument validation", () => {
  it.each([
    ["limit 0", () => listPages({ limit: 0 }, request())],
    ["limit 101", () => listPages({ limit: 101 }, request())],
    ["bad date", () => listPages({ updatedSince: "05/12/2026" }, request())],
    ["unknown status", () => listPages({ status: "archived" }, request())],
    ["unknown page type", () => listPages({ pageType: "popup" }, request())],
    ["get page without id nor path", () => getPage({ domain: "a.fr" }, request())],
    ["path without a slash", () => getPage({ domain: "a.fr", path: "x" }, request())],
    ["article dates", () => listArticles({ publishedFrom: "2026-13" }, request())],
    ["figures limit 201", () => pageFigures({ limit: 201 }, request())],
    ["figures sort", () => pageFigures({ sort: "leads" }, request())],
    ["series without pageId", () => pageFiguresSeries({}, request())],
    ["series step", () => pageFiguresSeries({ pageId: 1, step: "week" }, request())],
    ["experiments limit 51", () => listExperiments({ limit: 51 }, request())],
  ])("%s is refused before any query", async (_name, call) => {
    await expect(call()).rejects.toThrow();
    expect(find).not.toHaveBeenCalled();
  });

  it("every tool's parameters are declared for the MCP client (026: trefle_write_status takes none)", () => {
    const noInput = new Set(["trefle_write_status"]);
    for (const t of MCP_TOOLS) {
      if (noInput.has(t.name)) expect(Object.keys(t.parameters), t.name).toEqual([]);
      else expect(Object.keys(t.parameters).length, t.name).toBeGreaterThan(0);
    }
  });
});

describe("trefle_list_pages", () => {
  const doc = { id: 4, title: "Accueil", domain: { id: 1, hostname: "www.exemple.fr" }, path: "/", status: "published", pageType: "free", language: { id: 1, code: "fr" }, experimentOf: null, publishedAt: "2026-12-01", updatedAt: "2026-12-02" };

  it("defaults: 25 per page, newest change first, summary fields only, as the member", async () => {
    find.mockResolvedValueOnce(page([doc], { totalDocs: 30, totalPages: 2 }));
    const req = request();
    const out = await listPages({}, req);
    const c = calls()[0]!;
    expect(c).toMatchObject({ collection: "pages", limit: 25, page: 1, sort: "-updatedAt", where: {} });
    expect(Object.keys(c.select!)).not.toContain("builder");
    expect(Object.keys(c.select!)).not.toContain("customCode");
    expectAsCaller(req);
    expect(out).toEqual({
      docs: [{ id: 4, title: "Accueil", domain: "www.exemple.fr", path: "/", publicUrl: "https://www.exemple.fr/", status: "published", pageType: "free", language: "fr", variantOf: null, publishedAt: "2026-12-01", updatedAt: "2026-12-02" }],
      page: 1,
      totalPages: 2,
      totalDocs: 30,
    });
  });

  it("filters", async () => {
    await listPages({ domain: "WWW.Exemple.fr", status: "draft", pageType: "subscription", language: "en", updatedSince: "2026-11-01", includeVariants: false, q: "offre", limit: 5, page: 3 }, request());
    expect(calls()[0]).toMatchObject({
      limit: 5,
      page: 3,
      where: {
        and: [
          { "domain.hostname": { equals: "www.exemple.fr" } },
          { status: { equals: "draft" } },
          { pageType: { equals: "subscription" } },
          { "language.code": { equals: "en" } },
          { updatedAt: { greater_than_equal: "2026-11-01T00:00:00.000Z" } },
          { experimentOf: { exists: false } },
          { or: [{ title: { like: "offre" } }, { path: { like: "offre" } }] },
        ],
      },
    });
  });
});

describe("trefle_get_page", () => {
  const doc = {
    id: 4,
    title: "Offre",
    domain: { hostname: "www.exemple.fr" },
    path: "/offre",
    status: "published",
    builder: { html: '<h1>Offre</h1><div data-block="lead-form"></div><div data-block="custom-code" data-code-id="x"></div>', projectData: { secret: 1 } },
    form: { fields: [{ name: "email", label: "E-mail", type: "email", required: true }], submitLabel: "OK" },
    customCode: { head: { code: "<script>track()</script>" } },
    seo: { metaTitle: "T", metaDescription: "D", ogImage: { id: 2, url: "https://img/og.webp" } },
    confirmationPage: { id: 5, path: "/merci" },
    optInEmail: { id: 6, subject: "Confirmez" },
  };

  it("by id: summary, text, SEO, confirmation page, opt-in e-mail; never the builder nor page scripts", async () => {
    find.mockResolvedValueOnce(page([doc]));
    const req = request();
    const out = (await getPage({ id: 4 }, req)) as Record<string, unknown>;
    expect(calls()[0]).toMatchObject({ collection: "pages", where: { id: { equals: 4 } }, select: { builder: { html: true }, form: true } });
    expect(calls()[0]!.select).not.toHaveProperty("customCode");
    expectAsCaller(req);
    expect(out.text).toBe("# Offre\n[field: E-mail (email, required)]\n[button: OK]");
    expect(out).toMatchObject({ truncated: false, seo: { metaTitle: "T", metaDescription: "D", ogImage: "https://img/og.webp" }, confirmationPage: { id: 5, path: "/merci" }, optInEmail: { id: 6, subject: "Confirmez" } });
    for (const key of ["builder", "customCode", "form"]) expect(out, key).not.toHaveProperty(key);
    expect(JSON.stringify(out)).not.toMatch(/projectData|track\(\)|data-block/);
  });

  it("by domain and path", async () => {
    await getPage({ domain: "WWW.exemple.fr", path: "/offre" }, request());
    expect(calls()[0]!.where).toEqual({ and: [{ "domain.hostname": { equals: "www.exemple.fr" } }, { path: { equals: "/offre" } }] });
  });

  it("not found, or not visible to the member: the same answer", async () => {
    expect(await getPage({ id: 404 }, request())).toEqual({ error: "not-found" });
  });
});

describe("articles", () => {
  const doc = {
    id: 9,
    title: "Histoire",
    domain: { hostname: "blog.exemple.fr" },
    path: "/2012/histoire",
    status: "published",
    category: { name: "Vidéo", slug: "video" },
    language: { code: "fr" },
    excerpt: "Résumé",
    body: { root: { children: [{ type: "paragraph", children: [{ type: "text", text: "Bonjour" }] }] } },
    bodyHtml: "<p>Bonjour</p>",
    authorName: "Chti",
    featuredImage: { url: "https://img/a.webp" },
    archivedComments: [{ id: "a", authorName: "Jeanne Dupont", text: "Super !" }, { id: "b" }],
  };

  it("list: filters on category slug or name and publication days", async () => {
    await listArticles({ domain: "blog.exemple.fr", category: "video", publishedFrom: "2012-01-01", publishedTo: "2012-12-31", q: "his" }, request());
    expect(calls()[0]).toMatchObject({
      collection: "articles",
      sort: "-publishedAt",
      where: {
        and: [
          { "domain.hostname": { equals: "blog.exemple.fr" } },
          { or: [{ "category.slug": { equals: "video" } }, { "category.name": { equals: "video" } }] },
          { publishedAt: { greater_than_equal: "2012-01-01T00:00:00.000Z" } },
          { publishedAt: { less_than_equal: "2012-12-31T23:59:59.999Z" } },
          { title: { like: "his" } },
        ],
      },
    });
  });

  it("one article: Markdown body and the comment count; never bodyHtml nor the comments", async () => {
    find.mockResolvedValueOnce(page([doc]));
    const req = request();
    const out = (await getArticle({ id: 9 }, req)) as Record<string, unknown>;
    const select = calls()[0]!.select!;
    expect(select.archivedComments).toEqual({ id: true });
    expect(select).not.toHaveProperty("bodyHtml");
    expectAsCaller(req);
    expect(out).toMatchObject({ body: "Bonjour", category: { name: "Vidéo", slug: "video" }, featuredImage: "https://img/a.webp", authorName: "Chti", archivedCommentsCount: 2 });
    for (const key of ["bodyHtml", "archivedComments"]) expect(out, key).not.toHaveProperty(key);
    expect(JSON.stringify(out)).not.toMatch(/Jeanne|Super !|<p>/);
  });

  it("not found", async () => {
    expect(await getArticle({ domain: "blog.exemple.fr", path: "/x" }, request())).toEqual({ error: "not-found" });
  });
});

describe("figures", () => {
  const row = { id: 4, title: "Offre", domain: "www.exemple.fr", status: "published", views: 100, submissions: 5, rate: 0.05 };

  it("as the Pages Stats screen: zone, default period, deleted pages titled in the member's language", async () => {
    totals.mockResolvedValue({ rows: [row, { ...row, id: 5 }], deleted: { ...row, id: null, title: "x", domain: null }, dayBasis: "zone" });
    const out = await pageFigures({ q: "off", limit: 1 }, request());
    expect(totals.mock.calls[0]![1]).toMatchObject({
      from: "2026-11-06",
      to: "2026-12-05",
      tz: "Europe/Paris",
      sort: "-views",
      filters: { q: "off", withViews: false },
      deletedTitle: "Pages supprimées",
    });
    expect(out).toMatchObject({ period: { from: "2026-11-06", to: "2026-12-05" }, timeZone: "Europe/Paris", dayBasis: "zone", totalRows: 2 });
    expect((out as { rows: unknown[] }).rows).toEqual([{ pageId: 4, title: "Offre", domain: "www.exemple.fr", status: "published", views: 100, submissions: 5, conversionRate: 0.05 }]);
    settings = { adminLanguage: "en" };
    await pageFigures({}, request());
    expect(totals.mock.calls[1]![1]).toMatchObject({ deletedTitle: "Deleted pages" });
  });

  it("the member's own language wins over the installation's", async () => {
    totals.mockResolvedValue({ rows: [], deleted: null, dayBasis: "utc" });
    await pageFigures({}, request(member("editor", { adminLanguage: "en" })));
    expect(totals.mock.calls[0]![1]).toMatchObject({ deletedTitle: "Deleted pages" });
  });

  it("refused before any query to a caller who is not an active member, and for a period over 366 days", async () => {
    expect(await pageFigures({}, request({ id: 3, isService: true, collection: "users", _strategy: "api-key" }))).toEqual({ error: "not-allowed" });
    expect(await pageFigures({}, request(member("editor", { isActive: false })))).toEqual({ error: "not-allowed" });
    expect(await pageFigures({ from: "2025-01-01", to: "2026-01-02" }, request())).toMatchObject({ error: "bad-period" });
    expect(await pageFigures({ from: "2026-02-01", to: "2026-01-01" }, request())).toMatchObject({ error: "bad-period" });
    expect(totals).not.toHaveBeenCalled();
    totals.mockResolvedValue({ rows: [], deleted: null, dayBasis: "zone" });
    expect(await pageFigures({ from: "2025-01-01", to: "2026-01-01" }, request())).not.toHaveProperty("error"); // 366 days
  });

  it("series: one page or the deleted pages; hour range; a page the member cannot see", async () => {
    series.mockResolvedValue({ step: "day", tz: "Europe/Paris", dayBasis: "zone", points: [{ t: "2026-12-05", views: 3, submissions: 0 }] });
    find.mockResolvedValueOnce(page([{ id: 4 }]));
    const req = request();
    expect(await pageFiguresSeries({ pageId: 4 }, req)).toEqual({ pageId: 4, step: "day", timeZone: "Europe/Paris", dayBasis: "zone", points: [{ t: "2026-12-05", views: 3, submissions: 0 }] });
    expectAsCaller(req);
    expect(series.mock.calls[0]![1]).toMatchObject({ page: 4, step: "day", tz: "Europe/Paris" });
    await pageFiguresSeries({ pageId: null }, req);
    expect(series.mock.calls[1]![1]).toMatchObject({ page: null });
    expect(find).toHaveBeenCalledTimes(1); // no page lookup for the deleted pages
    series.mockRejectedValueOnce(new HourRangeError());
    find.mockResolvedValueOnce(page([{ id: 4 }]));
    expect(await pageFiguresSeries({ pageId: 4, step: "hour" }, req)).toEqual({ error: "hour-range" });
    expect(await pageFiguresSeries({ pageId: 404 }, req)).toEqual({ error: "not-found" });
  });
});

describe("trefle_list_experiments", () => {
  const analysis = {
    totalUsers: 4001,
    srmPValue: 0.9,
    splitWarning: false,
    arms: [
      { pageId: 10, users: 2001, conversions: 60, confirmed: 60 },
      { pageId: 11, users: 2000, conversions: 90, confirmed: 90 },
    ],
    challengers: [{ pageId: 11, chanceToBeatControl: 0.98, ciLow: 0.1, ciHigh: 0.8, verdict: "better" }],
  };
  const experiment = { id: 1, name: "Titre", status: "running", controlPage: { id: 10, title: "A", path: "/a" }, startedAt: "2026-10-05", endedAt: null, winner: null, analysis, analysisRefreshedAt: "2026-10-20" };

  const run = async (req = request()) => {
    find.mockImplementation(async (args: FindArgs) =>
      args.collection === "experiments" ? page([experiment]) : page([{ id: 11, title: "B", path: "/a-b", experimentOf: 10 }, { id: 12, title: "Other", path: "/z", experimentOf: 99 }]),
    );
    return listExperiments({}, req);
  };

  it("control and variant pages, arms, verdict in French; only experiments and pages are read, as the member", async () => {
    const req = request();
    const out = await run(req);
    expect(calls().map((c) => c.collection)).toEqual(["experiments", "pages"]);
    expectAsCaller(req);
    expect(calls()[1]!.where).toEqual({ experimentOf: { in: [10] } });
    expect(out.docs[0]).toMatchObject({
      controlPage: { id: 10, title: "A", path: "/a" },
      variantPages: [{ id: 11, title: "B", path: "/a-b" }],
      verdict: "Une variante est probablement meilleure (98 %)",
      arms: [
        { pageId: 10, control: true, visitors: 2001, leads: 60, chanceToBeatControl: null },
        { pageId: 11, control: false, visitors: 2000, leads: 90, chanceToBeatControl: 0.98, verdict: "better" },
      ],
    });
    expect(out.language).toBe("fr");
  });

  it("verdict in English for an English-speaking member", async () => {
    const out = await run(request(member("admin", { adminLanguage: "en" })));
    expect(out.docs[0]!.verdict).toBe("A variant is probably better (98%)");
  });

  it("no analysis yet: a dash, no arms", async () => {
    find.mockImplementation(async (args: FindArgs) => (args.collection === "experiments" ? page([{ ...experiment, analysis: null }]) : page([])));
    const out = await listExperiments({ status: "draft", pageId: 10 }, request());
    expect(calls()[0]!.where).toEqual({ and: [{ status: { equals: "draft" } }, { controlPage: { equals: 10 } }] });
    expect(out.docs[0]).toMatchObject({ verdict: "—", arms: [], splitWarning: false });
  });
});

// 026-mcp-draft-writes (T021, FR-007)
describe("trefle_write_status", () => {
  it("no open window: null, and where to open one", async () => {
    const req = { user: member("editor"), context: {}, payload: { find: vi.fn(async () => page([])) } } as never;
    const status = await writeStatus(req);
    expect(status.window).toBeNull();
    expect(status.adminUrl).toMatch(/\/admin\/collections\/mcp-write-windows$/);
  });

  it("an open window: its end, writes and the cap, looked up for the caller's key only", async () => {
    vi.stubEnv("MCP_WINDOW_MAX_WRITES", "50");
    const finder = vi.fn(async (args: FindArgs) =>
      args.where && JSON.stringify(args.where).includes("greater_than") && !JSON.stringify(args.where).includes("less_than")
        ? page([{ id: 3, key: 7, member: 1, endsAt: "2099-01-01T00:00:00.000Z", writes: 4 }])
        : page([]),
    );
    const req = { user: member("editor"), context: {}, payload: { find: finder } } as never;
    expect((await writeStatus(req)).window).toEqual({ endsAt: "2099-01-01T00:00:00.000Z", writes: 4, cap: 50 });
    for (const c of finder.mock.calls) expect(JSON.stringify((c[0] as FindArgs).where)).toContain('"key":{"equals":7}');
    vi.unstubAllEnvs();
  });
});
