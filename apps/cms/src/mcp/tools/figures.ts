import type { PayloadRequest } from "payload";
import { z } from "zod";

import { isAdminOrEditor } from "../../access";
import { callerZone, defaultPeriod } from "../../endpoints/pageStatsReport";
import { adminText } from "../../i18n";
import { effectiveLanguage } from "../../lib/admin-locale";
import { HourRangeError, drizzleOf, pageStatsSeries, pageStatsTotals } from "../../lib/page-stats";
import { NOT_FOUND, asCaller, json, type McpTool } from "./common";

/**
 * 025-mcp-read-access (T026, research R8) — the Pages Stats figures, from the
 * same functions and in the same time zone as the screen (FR-015, SC-003).
 * Those functions query SQL directly, outside Payload's access rules: the
 * tool first requires an active administrator or editor, like the screen.
 */

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
export const MAX_SPAN_DAYS = 366;

export const NOT_ALLOWED = { error: "not-allowed" } as const;
export const HOUR_RANGE = { error: "hour-range" } as const;
export const BAD_PERIOD = { error: "bad-period", message: `from must be on or before to, at most ${MAX_SPAN_DAYS} days apart` } as const;

/** The member's admin language: their choice, else the installation's, else English. */
export async function memberLanguage(req: PayloadRequest) {
  const settings = (await req.payload.findGlobal({ slug: "settings", depth: 0, overrideAccess: true })) as { adminLanguage?: string | null };
  return effectiveLanguage(req.user as { adminLanguage?: string | null } | null, settings);
}

const allowed = (req: PayloadRequest) => isAdminOrEditor({ req } as never) === true;

async function periodOf(req: PayloadRequest, from?: string, to?: string) {
  const tz = await callerZone(req);
  const fallback = defaultPeriod(tz);
  const p = { from: from ?? fallback.from, to: to ?? fallback.to };
  const span = (Date.parse(`${p.to}T00:00:00Z`) - Date.parse(`${p.from}T00:00:00Z`)) / 86_400_000 + 1;
  return { tz, period: p.from <= p.to && span <= MAX_SPAN_DAYS ? p : null };
}

const figuresArgs = {
  from: DAY.optional().describe("First day, inclusive (YYYY-MM-DD, the member's time zone). Default: 30 days ago"),
  to: DAY.optional().describe("Last day, inclusive. Default: today"),
  domain: z.string().min(1).max(253).optional().describe("Hostname of a domain"),
  status: z.enum(["draft", "published"]).optional(),
  q: z.string().min(1).max(200).optional().describe("Text in the page title"),
  withViews: z.boolean().default(false).describe("Only pages with at least one view"),
  sort: z.enum(["views", "submissions", "rate", "title", "domain", "-views", "-submissions", "-rate", "-title", "-domain"]).default("-views"),
  limit: z.number().int().min(1).max(200).default(50),
};

export async function pageFigures(raw: Record<string, unknown>, req: PayloadRequest) {
  const a = z.object(figuresArgs).parse(raw);
  if (!allowed(req)) return NOT_ALLOWED;
  const { tz, period } = await periodOf(req, a.from, a.to);
  if (!period) return BAD_PERIOD;
  const lang = await memberLanguage(req);
  const totals = await pageStatsTotals(drizzleOf(req.payload), {
    ...period,
    tz,
    sort: a.sort,
    filters: { q: a.q, domain: a.domain, status: a.status, withViews: a.withViews },
    deletedTitle: adminText(lang)("pageStats.deletedPages"),
  });
  const row = (r: (typeof totals.rows)[number]) => ({
    pageId: r.id,
    title: r.title,
    domain: r.domain,
    status: r.status ?? null,
    views: r.views,
    submissions: r.submissions,
    conversionRate: r.rate,
  });
  return {
    period,
    timeZone: tz,
    dayBasis: totals.dayBasis,
    totalRows: totals.rows.length,
    rows: totals.rows.slice(0, a.limit).map(row),
    deletedPages: totals.deleted ? row(totals.deleted) : null,
  };
}

const seriesArgs = {
  pageId: z.number().int().positive().nullable().describe("The page id, or null for the deleted pages together"),
  from: DAY.optional().describe("First day, inclusive (member's time zone). Default: 30 days ago"),
  to: DAY.optional().describe("Last day, inclusive. Default: today"),
  step: z.enum(["day", "hour"]).default("day").describe("hour: at most 7 days, within the last 90 days"),
};

export async function pageFiguresSeries(raw: Record<string, unknown>, req: PayloadRequest) {
  const a = z.object(seriesArgs).parse(raw);
  if (!allowed(req)) return NOT_ALLOWED;
  const { tz, period } = await periodOf(req, a.from, a.to);
  if (!period) return BAD_PERIOD;
  if (a.pageId !== null) {
    // Same rule as the screen: a deleted page's figures are only in « deleted pages ».
    const found = await req.payload.find({ collection: "pages", ...asCaller(req), where: { id: { equals: a.pageId } }, limit: 1, depth: 0, select: { title: true } });
    if (found.docs.length === 0) return NOT_FOUND;
  }
  try {
    const series = await pageStatsSeries(drizzleOf(req.payload), { page: a.pageId, ...period, step: a.step, tz });
    return { pageId: a.pageId, step: series.step, timeZone: series.tz, dayBasis: series.dayBasis, points: series.points };
  } catch (err) {
    if (err instanceof HourRangeError) return HOUR_RANGE;
    throw err;
  }
}

export const figureTools: McpTool[] = [
  {
    name: "trefle_page_figures",
    description:
      "Views, form submissions and conversion rate per page over a period, exactly as the admin's Pages Stats screen " +
      "(same totals, days in the member's time zone). Deleted pages are summed in `deletedPages`. Administrators and editors only.",
    parameters: figuresArgs,
    handler: async (args, req) => json(await pageFigures(args, req)),
  },
  {
    name: "trefle_page_figures_series",
    description:
      "One page's views and submissions per day (or per hour, at most 7 days within the last 90), in the member's time zone. " +
      "pageId null = the deleted pages together. Administrators and editors only.",
    parameters: seriesArgs,
    handler: async (args, req) => json(await pageFiguresSeries(args, req)),
  },
];
