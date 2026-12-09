import type { MCPPluginConfig } from "@payloadcms/plugin-mcp";
import type { PayloadRequest, Where } from "payload";

/**
 * 025-mcp-read-access (contracts/mcp-tools.md « Custom tools ») — what every
 * Trefle tool shares: one text content holding pretty-printed JSON, lists
 * paginated, a hidden or unknown document answered as « not-found », queries
 * always made with the caller's rights.
 */

export type McpTool = NonNullable<NonNullable<MCPPluginConfig["mcp"]>["tools"]>[number];
export type ToolResult = Awaited<ReturnType<McpTool["handler"]>>;

export const json = (value: unknown): ToolResult => ({ content: [{ type: "text", text: JSON.stringify(value, null, 2) }] });

export const NOT_FOUND = { error: "not-found" } as const;

/**
 * The caller's rights for a local-API query: never `overrideAccess`, always
 * the key's member (marked read-only by `src/mcp/auth.ts`).
 */
export const asCaller = (req: PayloadRequest) => ({ overrideAccess: false as const, user: req.user, req });

/** `{ docs, page, totalPages, totalDocs }` from a Payload result. */
export const paginated = <T, D>(result: { docs: D[]; page?: number; totalPages: number; totalDocs: number }, map: (doc: D) => T) => ({
  docs: result.docs.map(map),
  page: result.page ?? 1,
  totalPages: result.totalPages,
  totalDocs: result.totalDocs,
});

/** A related document's field when populated, else null. */
export const rel = <T = unknown>(value: unknown, field: string): T | null =>
  value && typeof value === "object" && field in value ? ((value as Record<string, unknown>)[field] as T) : null;

/** A related document's id, populated or not. */
export const relId = (value: unknown): number | string | null =>
  value == null ? null : typeof value === "object" ? ((value as { id?: number | string }).id ?? null) : (value as number | string);

/** `YYYY-MM-DD` → the start of that UTC day, for `greater_than_equal`. */
export const dayStart = (day: string) => new Date(`${day}T00:00:00.000Z`).toISOString();

export const and = (clauses: (Where | null | undefined | false)[]): Where => {
  const list = clauses.filter(Boolean) as Where[];
  return list.length ? { and: list } : {};
};
