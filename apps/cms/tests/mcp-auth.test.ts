import { APIError, UnauthorizedError } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { totpAccess } from "payload-totp";

import { isAdminOrEditor } from "../src/access";
import { isMcpCaller } from "../src/access/mcp";
import { FAILURE_WINDOW_MS, LAST_USED_EVERY_MS, MAX_FAILURES, clientAddress, createOverrideAuth } from "../src/mcp/auth";
import { MCP_KEYS_SLUG } from "../src/mcp/keys";

/**
 * 025-mcp-read-access (T014, T018, research R3, R6) — what happens to a key on
 * each call: one 401 for every refusal, 429 after 10 refusals from one
 * address, the member marked read-only MCP caller, lastUsedAt every 5 min.
 */
const NOW = new Date("2026-12-05T12:00:00Z").getTime();
let clock = NOW;
const DAY = 24 * 60 * 60 * 1000;

const member = (over: object = {}) => ({ id: 5, role: "editor", isActive: true, email: "jeanne@example.org", ...over });
const keyDoc = (over: object = {}) => ({
  id: 42,
  label: "Laptop",
  enableAPIKey: true,
  expiresAt: new Date(NOW + 10 * DAY).toISOString(),
  lastUsedAt: null as string | null,
  user: member(),
  ...over,
});

const update = vi.fn(async () => ({}));
const warn = vi.fn();
const request = (headers: Record<string, string> = {}) =>
  ({ headers: new Headers({ authorization: "Bearer k", "x-real-ip": "203.0.113.7", ...headers }), payload: { update, logger: { warn } } }) as never;

/** The plugin's resolver: finds the key or throws UnauthorizedError, and puts its own mark on the member. */
const resolver = (doc: ReturnType<typeof keyDoc> | null) => async () => {
  if (!doc) throw new UnauthorizedError();
  (doc.user as Record<string, unknown>)._strategy = "mcp-api-key";
  (doc.user as Record<string, unknown>).collection = "users";
  return doc as never;
};

let auth: ReturnType<typeof createOverrideAuth>;
beforeEach(() => {
  clock = NOW;
  auth = createOverrideAuth({ now: () => clock });
  update.mockClear();
  warn.mockClear();
});

const refused = async (p: unknown) => {
  const err = await Promise.resolve(p).then(() => null, (e: unknown) => e);
  return err instanceof UnauthorizedError ? 401 : err instanceof APIError ? err.status : err;
};

describe("a valid key", () => {
  it("gives the member, marked as a read-only MCP caller", async () => {
    const settings = (await auth(request(), resolver(keyDoc()))) as unknown as ReturnType<typeof keyDoc>;
    const user = settings.user as Record<string, unknown>;
    expect(user).toMatchObject({ id: 5, _strategy: "api-key", mcpKeyId: 42 });
    expect(isMcpCaller(user)).toBe(true);
  });

  it("passes payload-totp's wrapper and Trefle's helpers (reads without the code)", async () => {
    const settings = (await auth(request(), resolver(keyDoc({ user: member({ hasTotp: true }) })))) as unknown as { user: unknown };
    const args = { req: { user: { ...(settings.user as object), collection: "users" }, payload: { config: { custom: { totp: { pluginOptions: { disabled: false } } } } } } };
    expect(await totpAccess(isAdminOrEditor)(args as never)).toBe(true);
  });
});

describe("refusals: always the same 401, never the key in the log", () => {
  it.each([
    ["no Authorization header", request({ authorization: "" }), keyDoc(), "no-key"],
    ["unknown key", request(), null, "unknown"],
    ["disabled key", request(), keyDoc({ enableAPIKey: false }), "disabled"],
    ["expired key", request(), keyDoc({ expiresAt: new Date(NOW - 1).toISOString() }), "expired"],
    ["key without expiry", request(), keyDoc({ expiresAt: null }), "expired"],
    ["inactive member", request(), keyDoc({ user: member({ isActive: false }) }), "inactive"],
    ["service account", request(), keyDoc({ user: member({ isService: true, role: undefined }) }), "inactive"],
  ])("%s", async (_name, req, doc, reason) => {
    expect(await refused(auth(req, resolver(doc)))).toBe(401);
    expect(warn).toHaveBeenCalledWith(`[mcp] refused call from 203.0.113.7: ${reason}`);
    expect(JSON.stringify(warn.mock.calls)).not.toContain("Bearer");
    expect(update).not.toHaveBeenCalled();
  });

  it("other errors are not turned into 401", async () => {
    const boom = async () => {
      throw new Error("database down");
    };
    expect(await refused(auth(request(), boom))).toEqual(new Error("database down"));
  });
});

describe("throttling per address", () => {
  const failOnce = (ip = "203.0.113.7") => refused(auth(request({ "x-real-ip": ip }), resolver(null)));

  it("10 refusals → the 11th call gets 429, even with a valid key; other addresses unaffected", async () => {
    for (let i = 0; i < MAX_FAILURES; i++) expect(await failOnce()).toBe(401);
    expect(await refused(auth(request(), resolver(keyDoc())))).toBe(429);
    expect(await failOnce()).toBe(429);
    expect(await refused(auth(request({ "x-real-ip": "198.51.100.1" }), resolver(keyDoc())))).toBeNull();
  });

  it("the window ends 15 minutes after the first refusal", async () => {
    for (let i = 0; i < MAX_FAILURES; i++) await failOnce();
    clock = NOW + FAILURE_WINDOW_MS - 1;
    expect(await refused(auth(request(), resolver(keyDoc())))).toBe(429);
    clock = NOW + FAILURE_WINDOW_MS;
    expect(await refused(auth(request(), resolver(keyDoc({ expiresAt: new Date(clock + DAY).toISOString() }))))).toBeNull();
  });

  it("successes do not reset the count", async () => {
    for (let i = 0; i < MAX_FAILURES - 1; i++) await failOnce();
    await auth(request(), resolver(keyDoc()));
    expect(await failOnce()).toBe(401);
    expect(await failOnce()).toBe(429);
  });
});

describe("client address", () => {
  it("X-Real-IP, else the LAST X-Forwarded-For hop, never the first", () => {
    expect(clientAddress(new Headers({ "x-real-ip": " 203.0.113.7 ", "x-forwarded-for": "1.1.1.1" }))).toBe("203.0.113.7");
    expect(clientAddress(new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }))).toBe("203.0.113.9");
    expect(clientAddress(new Headers())).toBe("unknown");
  });
});

describe("lastUsedAt", () => {
  it("written when older than 5 minutes, as nobody (overrideAccess, no user)", async () => {
    await auth(request(), resolver(keyDoc()));
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      collection: MCP_KEYS_SLUG,
      id: 42,
      data: { lastUsedAt: new Date(NOW).toISOString() },
      overrideAccess: true,
      depth: 0,
    });
  });

  it("not written again within 5 minutes, written after", async () => {
    await auth(request(), resolver(keyDoc({ lastUsedAt: new Date(NOW - LAST_USED_EVERY_MS + 1000).toISOString() })));
    expect(update).not.toHaveBeenCalled();
    await auth(request(), resolver(keyDoc({ lastUsedAt: new Date(NOW - LAST_USED_EVERY_MS).toISOString() })));
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("a failed write is logged and does not fail the call", async () => {
    update.mockRejectedValueOnce(new Error("locked"));
    expect(await refused(auth(request(), resolver(keyDoc())))).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(warn).toHaveBeenCalledWith("[mcp] lastUsedAt not written for key 42: Error: locked");
  });
});
