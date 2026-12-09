import type { PayloadRequest } from "payload";
import { z } from "zod";

import { listLine } from "../../lib/ab-verdict-copy";
import type { Analysis } from "../../lib/ab-verdict";
import { memberLanguage } from "./figures";
import { asCaller, json, rel, relId, type McpTool } from "./common";

/**
 * 025-mcp-read-access (T027, research R9, FR-016) — A/B tests as the admin's
 * list shows them: the stored analysis and its one-line verdict in the
 * member's admin language. Raw exposures and conversions are never read.
 */

const listArgs = {
  status: z.enum(["draft", "running", "concluded"]).optional(),
  pageId: z.number().int().positive().optional().describe("Control page id"),
  limit: z.number().int().min(1).max(50).default(20),
};

type ExperimentDoc = Record<string, unknown> & { id: number | string; analysis?: Analysis | null };
type PageRef = { id: number | string; title?: string; path?: string };

export async function listExperiments(raw: Record<string, unknown>, req: PayloadRequest) {
  const a = z.object(listArgs).parse(raw);
  const lang = await memberLanguage(req);
  const result = await req.payload.find({
    collection: "experiments",
    ...asCaller(req),
    depth: 1,
    limit: a.limit,
    sort: "-updatedAt",
    select: { name: true, controlPage: true, status: true, startedAt: true, endedAt: true, winner: true, analysis: true, analysisRefreshedAt: true },
    where: {
      and: [...(a.status ? [{ status: { equals: a.status } }] : []), ...(a.pageId ? [{ controlPage: { equals: a.pageId } }] : [])],
    },
  });
  const docs = result.docs as unknown as ExperimentDoc[];

  // Variant pages: the pages that are a variant of each control page, as the member can see them.
  const controls = [...new Set(docs.map((d) => relId(d.controlPage)).filter((id) => id != null))];
  const variants = controls.length
    ? ((
        await req.payload.find({
          collection: "pages",
          ...asCaller(req),
          depth: 0,
          pagination: false,
          select: { title: true, path: true, experimentOf: true },
          where: { experimentOf: { in: controls } },
        })
      ).docs as unknown as (PageRef & { experimentOf?: unknown })[])
    : [];

  const page = (value: unknown) => (value == null ? null : { id: relId(value), title: rel<string>(value, "title"), path: rel<string>(value, "path") });

  return {
    docs: docs.map((d) => {
      const analysis = d.analysis ?? null;
      const control = relId(d.controlPage);
      const chance = new Map((analysis?.challengers ?? []).map((c) => [c.pageId, c]));
      return {
        id: d.id,
        name: d.name ?? null,
        status: d.status ?? null,
        controlPage: page(d.controlPage),
        variantPages: variants.filter((v) => relId(v.experimentOf) === control).map((v) => ({ id: v.id, title: v.title ?? null, path: v.path ?? null })),
        startedAt: d.startedAt ?? null,
        endedAt: d.endedAt ?? null,
        winner: page(d.winner),
        verdict: listLine(analysis, lang),
        arms: (analysis?.arms ?? []).map((arm) => ({
          pageId: arm.pageId,
          control: arm.pageId === control,
          visitors: arm.users,
          leads: arm.conversions,
          chanceToBeatControl: chance.get(arm.pageId)?.chanceToBeatControl ?? null,
          verdict: chance.get(arm.pageId)?.verdict ?? null,
        })),
        splitWarning: analysis?.splitWarning ?? false,
        analysisRefreshedAt: d.analysisRefreshedAt ?? null,
      };
    }),
    totalDocs: result.totalDocs,
    language: lang,
  };
}

export const experimentTools: McpTool[] = [
  {
    name: "trefle_list_experiments",
    description:
      "The workspace's A/B tests as the admin's list shows them: name, control and variant pages, status, dates, winner, " +
      "the one-line verdict (in the member's admin language) and, per arm, visitors, leads and chance to beat the control. " +
      "Filters: status, pageId (control page).",
    parameters: listArgs,
    handler: async (args, req) => json(await listExperiments(args, req)),
  },
];
