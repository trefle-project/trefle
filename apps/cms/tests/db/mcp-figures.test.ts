import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { pageStatsTotals } from "../../src/lib/page-stats";
import { pageFigures, pageFiguresSeries } from "../../src/mcp/tools/figures";
import { scratchSchema } from "./scratch-schema";

/**
 * 025-mcp-read-access (T030, research R8, FR-015, SC-003) — the MCP figures
 * are the Pages Stats figures: same rows, totals, deleted pages and day
 * basis, in the member's zone, on real Postgres (scratch schema, the same
 * data as page-stats-report.test.ts).
 */
let db: Awaited<ReturnType<typeof scratchSchema>>;
const sqlDb = () => (db.payload as unknown as { db: { drizzle: Parameters<typeof pageStatsTotals>[0] } }).db.drizzle;

beforeAll(async () => {
  db = await scratchSchema(async (schema, query) => {
    await query(`CREATE TABLE ${schema}.domains (id integer PRIMARY KEY, hostname text)`);
    await query(`CREATE TABLE ${schema}.pages (id integer PRIMARY KEY, title text, status text, domain_id integer)`);
  });
  await db.query("INSERT INTO domains VALUES (1, 'a.example'), (2, 'b.example')");
  await db.query("INSERT INTO pages VALUES (10, 'Accueil', 'published', 1), (11, 'Offre', 'published', 2), (12, 'Brouillon', 'draft', 1), (13, 'Vide', 'published', 1)");
});
afterAll(async () => db?.drop());
beforeEach(async () => {
  for (const t of ["page_stats", "page_stats_hourly"]) await db.query(`DELETE FROM ${t}`);
});

const day = (page: number | null, date: string, views: number, submissions = 0) =>
  db.query("INSERT INTO page_stats (page_id, date, views, submissions, updated_at, created_at) VALUES ($1, $2, $3, $4, now(), now())", [page, `${date}T00:00:00.000Z`, views, submissions]);
const hour = (page: number | null, at: string, views: number, submissions = 0) =>
  db.query("INSERT INTO page_stats_hourly (page_id, hour, views, submissions, updated_at, created_at) VALUES ($1, $2, $3, $4, now(), now())", [page, at, views, submissions]);

/** The key's member, marked as an MCP caller (src/mcp/auth.ts). */
const member = (over: object = {}) => ({ id: 1, role: "editor", isActive: true, collection: "users", _strategy: "api-key", mcpKeyId: 7, displayTimezone: null, adminLanguage: "fr", ...over });
const request = (user: unknown, existingPages: number[] = [10, 11, 12, 13]) =>
  ({
    user,
    payload: {
      ...(db.payload as object),
      findGlobal: async () => ({ adminTimezone: "Europe/Paris", adminLanguage: "en" }),
      find: async ({ where }: { where: { id: { equals: number } } }) => ({ docs: existingPages.includes(where.id.equals) ? [{ id: where.id.equals }] : [] }),
    },
  }) as never;

describe("trefle_page_figures = Pages Stats", () => {
  it("same rows, totals, deleted pages and UTC day basis as the screen's function", async () => {
    await day(10, "2026-09-01", 100, 5);
    await day(10, "2026-09-02", 50, 0);
    await day(11, "2026-09-01", 10, 1);
    await day(12, "2026-09-02", 7, 0);
    await day(null, "2026-09-01", 30, 2);
    await day(10, "2026-08-31", 999, 9); // outside the period
    const screen = await pageStatsTotals(sqlDb(), { deletedTitle: "Pages supprimées", from: "2026-09-01", to: "2026-09-02", tz: "Europe/Paris" });
    const mcp = (await pageFigures({ from: "2026-09-01", to: "2026-09-02", limit: 200 }, request(member()))) as {
      timeZone: string;
      dayBasis: string;
      totalRows: number;
      rows: { pageId: number; title: string; domain: string; views: number; submissions: number; conversionRate: number | null }[];
      deletedPages: { title: string; views: number; submissions: number } | null;
    };
    expect(mcp.timeZone).toBe("Europe/Paris");
    expect(mcp.dayBasis).toBe(screen.dayBasis);
    expect(mcp.dayBasis).toBe("utc");
    expect(mcp.totalRows).toBe(screen.rows.length);
    expect(mcp.rows.map((r) => [r.pageId, r.title, r.domain, r.views, r.submissions, r.conversionRate])).toEqual(
      screen.rows.map((r) => [r.id, r.title, r.domain, r.views, r.submissions, r.rate]),
    );
    expect(mcp.rows.map((r) => [r.pageId, r.views, r.submissions])).toEqual([
      [10, 150, 5],
      [11, 10, 1],
      [12, 7, 0],
      [13, 0, 0],
    ]);
    expect(mcp.deletedPages).toMatchObject({ title: "Pages supprimées", views: 30, submissions: 2 });
  });

  it("days in the member's own zone when the hourly data covers the period", async () => {
    await hour(10, "2026-10-14T03:00:00.000Z", 1); // first hourly data
    await hour(10, "2026-10-15T03:00:00.000Z", 100); // still 14 Oct in New York
    await hour(10, "2026-10-15T04:00:00.000Z", 7, 1);
    await hour(10, "2026-10-16T03:00:00.000Z", 3);
    const out = (await pageFigures({ from: "2026-10-15", to: "2026-10-15" }, request(member({ displayTimezone: "America/New_York" })))) as {
      timeZone: string;
      dayBasis: string;
      rows: { pageId: number; views: number; submissions: number }[];
    };
    expect(out.timeZone).toBe("America/New_York");
    expect(out.dayBasis).toBe("zone");
    expect(out.rows.find((r) => r.pageId === 10)).toMatchObject({ views: 10, submissions: 1 });
  });

  it("refused to an inactive member and to the renderer's account", async () => {
    await day(10, "2026-09-01", 100, 5);
    expect(await pageFigures({ from: "2026-09-01", to: "2026-09-01" }, request(member({ isActive: false })))).toEqual({ error: "not-allowed" });
    expect(await pageFigures({}, request({ id: 3, isService: true, collection: "users", _strategy: "api-key" }))).toEqual({ error: "not-allowed" });
  });
});

describe("trefle_page_figures_series", () => {
  it("one page per day, gaps at 0; deleted pages together", async () => {
    await day(10, "2026-09-02", 4, 1);
    await day(null, "2026-09-01", 9);
    const s = (await pageFiguresSeries({ pageId: 10, from: "2026-09-01", to: "2026-09-03" }, request(member()))) as { points: unknown[]; dayBasis: string };
    expect(s.dayBasis).toBe("utc");
    expect(s.points).toEqual([
      { t: "2026-09-01", views: 0, submissions: 0 },
      { t: "2026-09-02", views: 4, submissions: 1 },
      { t: "2026-09-03", views: 0, submissions: 0 },
    ]);
    const gone = (await pageFiguresSeries({ pageId: null, from: "2026-09-01", to: "2026-09-01" }, request(member()))) as { points: { views: number }[] };
    expect(gone.points[0]).toMatchObject({ views: 9 });
  });

  it("hour range error; a page that no longer exists is not found", async () => {
    expect(await pageFiguresSeries({ pageId: 10, step: "hour", from: "2026-01-01", to: "2026-01-02" }, request(member()))).toEqual({ error: "hour-range" });
    expect(await pageFiguresSeries({ pageId: 10, step: "hour", from: "2026-09-01", to: "2026-09-20" }, request(member()))).toEqual({ error: "hour-range" });
    expect(await pageFiguresSeries({ pageId: 99 }, request(member()))).toEqual({ error: "not-found" });
  });
});
