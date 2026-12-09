import type { Endpoint, PayloadRequest } from "payload";

import { isAdmin, isAdminOrEditor } from "../access";
import { MCP_KEYS_SLUG, isMcpCaller } from "../access/mcp";
import { MCP_WINDOWS_SLUG, WINDOW_HOURS } from "./window-constants";
import { adminText } from "../i18n";
import { writeActivity } from "../lib/activity";
import { isMcpEnabled } from "./switch";
import { checkWindowCode } from "./window-code";
import { closeWindows } from "./window";

/**
 * 026-mcp-draft-writes (contracts/admin-windows-and-review.md, research R3,
 * R9; FR-002 to FR-004, FR-008) — opening and closing write windows, from
 * the « Assistant access » screen only.
 *
 * Custom endpoints are not wrapped by `payload-totp`, so each checks the
 * session itself: an active member whose session passed the second factor
 * (`isAdminOrEditor` requires it), never an MCP caller — a key can neither
 * open nor close a window.
 */

type Body = { key?: unknown; code?: unknown; hours?: unknown };
type KeyDoc = { id: number | string; user?: unknown; label?: string | null; enableAPIKey?: boolean | null; expiresAt?: string | null };

const idOf = (v: unknown): string | null => {
  if (v == null) return null;
  if (typeof v === "object") return idOf((v as { id?: unknown }).id);
  return String(v);
};

const humanSession = (req: PayloadRequest): boolean => Boolean(req.user) && !isMcpCaller(req.user) && isAdminOrEditor({ req } as never) === true;

const t = (req: PayloadRequest) => adminText(req.i18n?.language);

const fail = (req: PayloadRequest, status: number, key: Parameters<ReturnType<typeof adminText>>[0]) => Response.json({ error: t(req)(key) }, { status });

async function readBody(req: PayloadRequest): Promise<Body> {
  try {
    return ((await req.json?.()) ?? {}) as Body;
  } catch {
    return {};
  }
}

/** POST /api/mcp-write-windows/open — `{ key, code, hours }`. */
export const openWindowEndpoint: Endpoint = {
  path: "/open",
  method: "post",
  handler: async (req) => {
    if (!isMcpEnabled()) return new Response(null, { status: 404 });
    if (!humanSession(req)) return fail(req, 403, "assistant.errors.notAllowed");
    const user = req.user as { id: number | string };
    const body = await readBody(req);
    const hours = Number(body.hours);
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const keyId = idOf(body.key);
    if (!keyId || !(WINDOW_HOURS as readonly number[]).includes(hours) || !/^\d{6}$/.test(code)) return fail(req, 400, "assistant.errors.badInput");

    const key = (await req.payload.findByID({ collection: MCP_KEYS_SLUG, id: keyId, depth: 0, overrideAccess: true }).catch(() => null)) as KeyDoc | null;
    const now = Date.now();
    const usable = key && idOf(key.user) === String(user.id) && key.enableAPIKey !== false && key.expiresAt && new Date(key.expiresAt).getTime() > now;
    if (!usable) return fail(req, 403, "assistant.errors.notOwnKey");

    const check = await checkWindowCode(req.payload, user, code, now);
    if (!check.ok) {
      req.payload.logger.warn(`[mcp] window not opened for member ${user.id}: ${check.reason}`);
      if (check.reason === "wrong") return fail(req, 401, "assistant.errors.wrongCode");
      if (check.reason === "used") return fail(req, 401, "assistant.errors.usedCode");
      if (check.reason === "locked") return fail(req, 423, "assistant.errors.locked");
      return fail(req, 403, "assistant.errors.needTotp");
    }

    // A new window replaces the key's open one (never an extension: a new code each time).
    await closeWindows(req.payload, { key: { equals: Number(key.id) } }, "member", { closedBy: user.id, keyLabel: key.label ?? null });
    const openedAt = new Date(now);
    const endsAt = new Date(now + hours * 3_600_000);
    const window = await req.payload.create({
      collection: MCP_WINDOWS_SLUG,
      data: { key: Number(key.id), member: Number(user.id), openedAt: openedAt.toISOString(), endsAt: endsAt.toISOString(), totpStep: check.step, writes: 0 },
      depth: 0,
      overrideAccess: true,
    });
    await writeActivity(req.payload, {
      type: "mcp-window-opened",
      actor: user.id,
      targetType: "mcp-key",
      targetId: String(key.id),
      meta: { keyLabel: key.label ?? null, hours, endsAt: endsAt.toISOString() },
    });
    return Response.json({ id: window.id, endsAt: endsAt.toISOString() }, { status: 201 });
  },
};

/** POST /api/mcp-write-windows/:id/close — the window's member, or an administrator. */
export const closeWindowEndpoint: Endpoint = {
  path: "/:id/close",
  method: "post",
  handler: async (req) => {
    if (!isMcpEnabled()) return new Response(null, { status: 404 });
    if (!humanSession(req)) return fail(req, 403, "assistant.errors.notAllowed");
    const user = req.user as { id: number | string };
    const id = Number(req.routeParams?.id);
    if (!Number.isInteger(id)) return fail(req, 404, "assistant.errors.notFound");
    const window = (await req.payload.findByID({ collection: MCP_WINDOWS_SLUG, id, depth: 0, overrideAccess: true }).catch(() => null)) as {
      member?: unknown;
    } | null;
    if (!window) return fail(req, 404, "assistant.errors.notFound");
    const own = idOf(window.member) === String(user.id);
    const admin = isAdmin({ req } as never) === true;
    if (!own && !admin) return fail(req, 403, "assistant.errors.notAllowed");
    await closeWindows(req.payload, { id: { equals: id } }, own ? "member" : "admin", { closedBy: user.id });
    return Response.json({ ok: true });
  },
};
