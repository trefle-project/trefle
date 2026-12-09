import type { PayloadRequest } from "payload";
import { z } from "zod";

import { DISPLAY_ONLY, idOf, redirectOf, type PendingRow } from "../pending";
import { MCP_PENDING_SLUG } from "../pending-constants";
import { mcpWindowMaxWrites } from "../switch";
import { adminUrl, findOpenWindow, WINDOWS_ADMIN_PATH } from "../window";
import { json, type McpTool } from "./common";

/**
 * 026-mcp-draft-writes (contracts/mcp-write-tools.md, FR-007) — whether the
 * key has an open write window, and where the member opens one. Read-only:
 * no tool can open, extend or reopen a window.
 */
export async function writeStatus(req: PayloadRequest) {
  const window = await findOpenWindow(req);
  return {
    window: window ? { endsAt: window.endsAt, writes: window.writes, cap: mcpWindowMaxWrites() } : null,
    adminUrl: adminUrl(WINDOWS_ADMIN_PATH),
  };
}

const listPendingArgs = {
  state: z.enum(["pending", "applied", "discarded"]).default("pending"),
  limit: z.number().int().min(1).max(100).default(25),
  page: z.number().int().min(1).default(1),
};

/**
 * The key's own pending changes (T036, FR-016e/f): read on the server for
 * that key only — an MCP caller cannot read the collection itself. Never
 * applies or discards.
 */
export async function listPendingChanges(raw: Record<string, unknown>, req: PayloadRequest) {
  const a = z.object(listPendingArgs).parse(raw);
  const keyId = Number((req.user as { mcpKeyId?: unknown } | null)?.mcpKeyId);
  if (!Number.isFinite(keyId)) return { docs: [], page: 1, totalPages: 0, totalDocs: 0 };
  const result = await req.payload.find({
    collection: MCP_PENDING_SLUG,
    where: { and: [{ key: { equals: keyId } }, { state: { equals: a.state } }] },
    sort: "-updatedAt",
    depth: 0,
    limit: a.limit,
    page: a.page,
    overrideAccess: true,
  });
  const rows = result.docs as unknown as (PendingRow & { decidedAt?: string | null; updatedAt?: string })[];
  const titles = new Map<string, string | null>();
  for (const collection of ["pages", "articles"] as const) {
    const ids = rows.filter((r) => r.target?.relationTo === collection).map((r) => idOf(r.target!.value)!);
    if (!ids.length) continue;
    const found = await req.payload.find({ collection, where: { id: { in: ids } }, select: { title: true }, depth: 0, limit: ids.length, overrideAccess: true });
    for (const d of found.docs as unknown as { id: number; title?: string }[]) titles.set(`${collection}:${d.id}`, d.title ?? null);
  }
  return {
    docs: rows.map((r) => {
      const target = r.target ? { type: r.target.relationTo === "pages" ? "page" : "article", id: idOf(r.target.value), title: titles.get(`${r.target.relationTo}:${idOf(r.target.value)}`) ?? null } : null;
      return {
        id: r.id,
        kind: r.kind,
        target,
        ...(r.kind === "create-redirect" ? { redirect: redirectOf(r) } : {}),
        fields: Object.keys(r.fields).filter((p) => !DISPLAY_ONLY.has(p)),
        state: r.state,
        updatedAt: r.updatedAt ?? null,
        decidedAt: r.decidedAt ?? null,
        reviewUrl: adminUrl(`/admin/collections/${MCP_PENDING_SLUG}/${r.id}`),
      };
    }),
    page: result.page ?? 1,
    totalPages: result.totalPages,
    totalDocs: result.totalDocs,
  };
}

export const statusTools: McpTool[] = [
  {
    name: "trefle_write_status",
    description:
      "Whether this key may write now: the open write window (end time, writes used, limit) or null, and the admin page where " +
      "the member opens one with their second-factor code. Call it before writing. Reading never needs a window.",
    parameters: {},
    handler: async (_args, req) => json(await writeStatus(req)),
  },
  {
    name: "trefle_list_pending_changes",
    description:
      "Lists the changes this key proposed that wait for a member's review (or, with `state`, those applied or discarded): kind, " +
      "page or article, field names, review URL. A member applies or discards them in the admin; this tool cannot.",
    parameters: listPendingArgs,
    handler: async (args, req) => json(await listPendingChanges(args, req)),
  },
];
