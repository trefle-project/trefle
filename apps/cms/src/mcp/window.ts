import { sql } from "@payloadcms/db-postgres/drizzle";
import type { Payload, PayloadRequest, Where } from "payload";

import { MCP_WINDOWS_SLUG, type CloseReason } from "./window-constants";
import { writeActivity } from "../lib/activity";
import { drizzleOf } from "../lib/page-stats";
import { mcpWindowMaxWrites } from "./switch";

/**
 * 026-mcp-draft-writes (research R4, R5, R10) — the write window of the key
 * an MCP call comes with: is one open, count a write against its cap, close
 * windows (by hand, on expiry, on the cap, when the key or member changes).
 *
 * A window is open while `closedAt` is null and `endsAt` is in the future.
 * Expired windows are closed lazily — by the next lookup for their key, or
 * by the nightly sweep — so the closing is in the activity log either way.
 *
 * Every write here runs with `overrideAccess: true` and without the caller's
 * `req`: the collection refuses writes through the API, and the MCP guard
 * must not see these bookkeeping updates as the assistant's.
 */

export type OpenWindow = { id: number; key: number; member: number | null; endsAt: string; writes: number };

/** Where a member opens a window (the « Assistant access » screen). */
export const WINDOWS_ADMIN_PATH = `/admin/collections/${MCP_WINDOWS_SLUG}`;

/** An absolute admin address, from the public server URL (as payload.config.ts). */
export function adminUrl(path: string): string {
  const base = (process.env.PAYLOAD_PUBLIC_SERVER_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}${path}`;
}

/** Refusal when no window is open (contracts/mcp-write-tools.md). */
export function noWindowMessage(lastCap?: number): string {
  const open = `Open one in the admin: ${adminUrl(WINDOWS_ADMIN_PATH)} (valid for up to 8 hours).`;
  return lastCap
    ? `This window has reached its limit of ${lastCap} writes. ${open}`
    : `Writing needs a write window. ${open}`;
}

type Ctx = { mcpWindow?: OpenWindow | null };
type McpUser = { mcpKeyId?: unknown } | null | undefined;

const idOf = (v: unknown): number | null => {
  if (v == null) return null;
  if (typeof v === "object") return idOf((v as { id?: unknown }).id);
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

type WindowDoc = { id: number | string; key?: unknown; member?: unknown; endsAt: string; writes?: number | null; closedAt?: string | null };

const toOpen = (d: WindowDoc): OpenWindow => ({
  id: Number(d.id),
  key: idOf(d.key) ?? 0,
  member: idOf(d.member),
  endsAt: d.endsAt,
  writes: Number(d.writes ?? 0),
});

async function keyLabelOf(payload: Payload, keyId: number | null): Promise<string | null> {
  if (keyId == null) return null;
  try {
    const key = (await payload.findByID({ collection: "payload-mcp-api-keys", id: keyId, depth: 0, overrideAccess: true })) as { label?: string | null };
    return key.label ?? null;
  } catch {
    return null;
  }
}

/**
 * Closes the open windows matching `where` (added to « not closed »), and
 * logs each closing. `closedAt` defaults to now; expiry closings use the
 * window's own end. Returns how many were closed.
 */
export async function closeWindows(
  payload: Payload,
  where: Where,
  reason: CloseReason,
  opts: { closedBy?: number | string | null; keyLabel?: string | null; now?: Date } = {},
): Promise<number> {
  const now = opts.now ?? new Date();
  const found = await payload.find({
    collection: MCP_WINDOWS_SLUG,
    where: { and: [{ closedAt: { exists: false } }, where] },
    depth: 0,
    limit: 100,
    pagination: false,
    overrideAccess: true,
  });
  let closed = 0;
  for (const doc of found.docs as unknown as WindowDoc[]) {
    const closedAt = reason === "expiry" ? doc.endsAt : now.toISOString();
    await payload.update({
      collection: MCP_WINDOWS_SLUG,
      id: doc.id,
      data: { closedAt, closeReason: reason, closedBy: opts.closedBy == null ? null : Number(opts.closedBy) },
      depth: 0,
      overrideAccess: true,
    });
    const key = idOf(doc.key);
    await writeActivity(payload, {
      type: "mcp-window-closed",
      actor: opts.closedBy ?? null,
      targetType: "mcp-key",
      targetId: key == null ? undefined : String(key),
      meta: { keyLabel: opts.keyLabel ?? (await keyLabelOf(payload, key)), reason, writes: Number(doc.writes ?? 0) },
    });
    closed++;
  }
  return closed;
}

/** Closes windows past their end (for one key, or all), reason `expiry`. */
export async function closeExpired(payload: Payload, keyId?: number, now = new Date()): Promise<number> {
  const where: Where = { endsAt: { less_than_equal: now.toISOString() } };
  return closeWindows(payload, keyId == null ? where : { and: [where, { key: { equals: keyId } }] }, "expiry", { now });
}

/**
 * The open window of the MCP caller's key, or null. Looked up once per
 * request (cached on `req.context`); closes that key's expired windows first.
 */
export async function findOpenWindow(req: PayloadRequest, now = new Date()): Promise<OpenWindow | null> {
  const ctx = req.context as Ctx;
  if (ctx.mcpWindow !== undefined) return ctx.mcpWindow;
  const keyId = idOf((req.user as McpUser)?.mcpKeyId);
  if (keyId == null) return (ctx.mcpWindow = null);
  await closeExpired(req.payload, keyId, now);
  const found = await req.payload.find({
    collection: MCP_WINDOWS_SLUG,
    where: { and: [{ key: { equals: keyId } }, { closedAt: { exists: false } }, { endsAt: { greater_than: now.toISOString() } }] },
    sort: "-openedAt",
    depth: 0,
    limit: 1,
    overrideAccess: true,
  });
  const doc = found.docs[0] as unknown as WindowDoc | undefined;
  return (ctx.mcpWindow = doc ? toOpen(doc) : null);
}

/** True when the key's most recent window was closed by the write cap (for the refusal text). */
export async function lastClosedOnCap(payload: Payload, keyId: number): Promise<boolean> {
  const found = await payload.find({
    collection: MCP_WINDOWS_SLUG,
    where: { key: { equals: keyId } },
    sort: "-openedAt",
    depth: 0,
    limit: 1,
    overrideAccess: true,
  });
  return (found.docs[0] as { closeReason?: string | null } | undefined)?.closeReason === "cap";
}

/**
 * Counts one write against an open window, atomically (research R5): the
 * window's new write count and the cap, or null when the window is closed.
 * Parallel calls each get a distinct count, so at most `cap` are accepted.
 */
export async function countWrite(payload: Payload, windowId: number): Promise<{ writes: number; cap: number } | null> {
  const result = (await drizzleOf(payload).execute(sql`
    UPDATE mcp_write_windows SET writes = writes + 1, updated_at = now()
    WHERE id = ${windowId} AND closed_at IS NULL
    RETURNING writes
  `)) as unknown as { rows: { writes: string | number }[] };
  const row = result.rows[0];
  return row ? { writes: Number(row.writes), cap: mcpWindowMaxWrites() } : null;
}
