import type { MCPPluginConfig } from "@payloadcms/plugin-mcp";
import { APIError, UnauthorizedError, type PayloadRequest } from "payload";

import { MCP_KEYS_SLUG } from "../access/mcp";

/**
 * 025-mcp-read-access (research R3, R6; FR-006, FR-010) — what the plugin
 * does with a key, made Trefle's:
 *
 * - every refusal is the same `401` (unknown, disabled or expired key,
 *   inactive member), so a caller learns nothing about which keys exist;
 * - 10 refusals from one address within 15 minutes → `429` for that address
 *   until the window ends; each refusal is logged at `warn` with the address
 *   and a reason code, never the key. In memory: one CMS container, a restart
 *   resets it (accepted, R6);
 * - on success the member is marked `_strategy: "api-key"` and `mcpKeyId`:
 *   `payload-totp` lets `api-key` through (reads need no code, owner's
 *   decision 2026-12-05), and `src/access/mcp.ts` makes the caller read-only;
 * - `lastUsedAt` is written at most once every 5 minutes per key.
 */

type OverrideAuth = NonNullable<MCPPluginConfig["overrideAuth"]>;
type AccessSettings = Awaited<ReturnType<OverrideAuth>>;

export const MAX_FAILURES = 10;
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;
export const LAST_USED_EVERY_MS = 5 * 60 * 1000;

export type RefusalReason = "no-key" | "unknown" | "disabled" | "expired" | "inactive";

class Refused extends Error {
  constructor(readonly reason: RefusalReason) {
    super(reason);
  }
}

/**
 * The caller's address. Caddy overwrites `X-Real-IP` with the real client
 * address; without it (dev, no Caddy), the LAST hop of `X-Forwarded-For`,
 * never the first, which the client controls (same rule as the renderer's
 * lead route, 003 FR-001).
 */
export function clientAddress(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const hops = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return hops.pop() ?? "unknown";
}

type Member = { id: string | number; isActive?: boolean; isService?: boolean; role?: string; _strategy?: string; mcpKeyId?: string | number };
type KeyDoc = { id: string | number; user?: unknown; enableAPIKey?: boolean | null; expiresAt?: string | null; lastUsedAt?: string | null };

export function createOverrideAuth(options: { now?: () => number } = {}): OverrideAuth & { reset: () => void } {
  const now = options.now ?? Date.now;
  const failures = new Map<string, { count: number; until: number }>();

  const prune = () => {
    if (failures.size < 1000) return;
    const t = now();
    for (const [address, entry] of failures) if (entry.until <= t) failures.delete(address);
  };

  const fail = (req: PayloadRequest, address: string, reason: RefusalReason): never => {
    prune();
    const t = now();
    const entry = failures.get(address);
    if (entry && entry.until > t) entry.count += 1;
    else failures.set(address, { count: 1, until: t + FAILURE_WINDOW_MS });
    req.payload.logger.warn(`[mcp] refused call from ${address}: ${reason}`);
    throw new UnauthorizedError();
  };

  const touch = (req: PayloadRequest, key: KeyDoc) => {
    const last = key.lastUsedAt ? new Date(key.lastUsedAt).getTime() : 0;
    if (now() - last < LAST_USED_EVERY_MS) return;
    // Not as the caller (`user`/`req` left out): the read-only guard would
    // refuse it, and the field is closed to everyone else.
    void req.payload
      .update({ collection: MCP_KEYS_SLUG, id: key.id, data: { lastUsedAt: new Date(now()).toISOString() }, overrideAccess: true, depth: 0 })
      .catch((err: unknown) => req.payload.logger.warn(`[mcp] lastUsedAt not written for key ${key.id}: ${String(err)}`));
  };

  const overrideAuth = (async (req, getDefaultMcpAccessSettings) => {
    const address = clientAddress(req.headers);
    const entry = failures.get(address);
    if (entry && entry.until > now() && entry.count >= MAX_FAILURES) {
      req.payload.logger.warn(`[mcp] throttled call from ${address}`);
      throw new APIError("Too many failed attempts. Try again later.", 429);
    }

    let settings: AccessSettings;
    try {
      if (!req.headers.get("authorization")?.startsWith("Bearer ")) throw new Refused("no-key");
      settings = await getDefaultMcpAccessSettings();
      const key = settings as unknown as KeyDoc;
      const member = key.user as Member | undefined;
      if (key.enableAPIKey === false) throw new Refused("disabled");
      if (!key.expiresAt || new Date(key.expiresAt).getTime() <= now()) throw new Refused("expired");
      if (!member || member.isActive === false || member.isService === true || (member.role !== "admin" && member.role !== "editor")) {
        throw new Refused("inactive");
      }
      member._strategy = "api-key";
      member.mcpKeyId = key.id;
      touch(req, key);
    } catch (err) {
      if (err instanceof Refused) return fail(req, address, err.reason);
      if (err instanceof UnauthorizedError) return fail(req, address, "unknown");
      throw err;
    }
    return settings;
  }) as OverrideAuth & { reset: () => void };
  overrideAuth.reset = () => failures.clear();
  return overrideAuth;
}

/** The instance the plugin uses (T015). */
export const overrideAuth = createOverrideAuth();
