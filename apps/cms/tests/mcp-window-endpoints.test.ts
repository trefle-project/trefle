import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 026-mcp-draft-writes (T016, contracts/admin-windows-and-review.md) — the
 * two window endpoints: who may call them, the status of each refusal, and
 * what opening and closing write.
 */
const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  close: vi.fn(async () => 1),
}));
vi.mock("../src/mcp/window-code", () => ({ checkWindowCode: mocks.check }));
vi.mock("../src/mcp/window", () => ({ closeWindows: mocks.close }));

import { closeWindowEndpoint, openWindowEndpoint } from "../src/mcp/window-endpoints";

const FUTURE = "2099-01-01T00:00:00.000Z";
const keys: Record<string, object> = {
  "7": { id: 7, user: 1, label: "Claude Code — MacBook", enableAPIKey: true, expiresAt: FUTURE },
  "8": { id: 8, user: 2, label: "other", enableAPIKey: true, expiresAt: FUTURE },
  "9": { id: 9, user: 1, label: "old", enableAPIKey: true, expiresAt: "2000-01-01T00:00:00.000Z" },
};
const windows: Record<string, object> = { "40": { id: 40, member: 1 }, "41": { id: 41, member: 2 } };

let created: { collection: string; data: Record<string, unknown> }[];

const member = (over: object = {}) => ({ id: 1, role: "editor", isActive: true, collection: "users", _strategy: "totp", ...over });
const request = (user: unknown, body: unknown = {}, routeParams: object = {}) =>
  ({
    user,
    routeParams,
    json: async () => body,
    i18n: { language: "en" },
    payload: {
      config: { custom: { totp: { pluginOptions: {} } } },
      logger: { warn: () => {} },
      findByID: async ({ collection, id }: { collection: string; id: string }) => {
        const doc = (collection === "mcp-write-windows" ? windows : keys)[String(id)];
        if (!doc) throw new Error("not found");
        return doc;
      },
      create: async (args: { collection: string; data: Record<string, unknown> }) => {
        created.push(args);
        return { id: 99, ...args.data };
      },
    },
  }) as never;

const open = (user: unknown, body: unknown) => openWindowEndpoint.handler(request(user, body)) as Promise<Response>;
const close = (user: unknown, id: string) => closeWindowEndpoint.handler(request(user, {}, { id })) as Promise<Response>;
const good = { key: 7, code: "123456", hours: 8 };

beforeEach(() => {
  vi.stubEnv("MCP_ENABLED", "1");
  created = [];
  mocks.check.mockReset().mockResolvedValue({ ok: true, step: 100 });
  mocks.close.mockClear();
});

describe("POST /api/mcp-write-windows/open", () => {
  it("opens a window for the member's own key: 201, replaces the open one, logs it", async () => {
    const res = await open(member(), good);
    expect(res.status).toBe(201);
    const window = created.find((c) => c.collection === "mcp-write-windows")!; // test data: asserted just below
    expect(window.data).toMatchObject({ key: 7, member: 1, totpStep: 100, writes: 0 });
    expect(new Date(String(window.data.endsAt)).getTime() - new Date(String(window.data.openedAt)).getTime()).toBe(8 * 3_600_000);
    expect(mocks.close).toHaveBeenCalledWith(expect.anything(), { key: { equals: 7 } }, "member", expect.objectContaining({ closedBy: 1 }));
    expect(created.find((c) => c.collection === "activity-log")?.data).toMatchObject({ type: "mcp-window-opened", targetId: "7" });
  });

  it("404 when MCP is off", async () => {
    vi.stubEnv("MCP_ENABLED", "");
    expect((await open(member(), good)).status).toBe(404);
  });

  it("403 for an MCP caller, a session without the second factor, an inactive member, nobody", async () => {
    expect((await open(member({ _strategy: "api-key", mcpKeyId: 7 }), good)).status).toBe(403);
    expect((await open(member({ _strategy: "local" }), good)).status).toBe(403);
    expect((await open(member({ isActive: false }), good)).status).toBe(403);
    expect((await open(null, good)).status).toBe(403);
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("400 for a bad duration, code or missing key", async () => {
    for (const body of [{ ...good, hours: 2 }, { ...good, code: "12345" }, { ...good, code: "abcdef" }, { ...good, key: null }]) {
      expect((await open(member(), body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it("403 for another member's key, an expired key or an unknown key — before any code check", async () => {
    for (const key of [8, 9, 404]) expect((await open(member(), { ...good, key })).status, String(key)).toBe(403);
    expect(mocks.check).not.toHaveBeenCalled();
  });

  it("maps code refusals: wrong/used 401, locked 423, second factor off 403; nothing opened", async () => {
    for (const [reason, status] of [["wrong", 401], ["used", 401], ["locked", 423], ["totp-off", 403], ["no-totp", 403]] as const) {
      mocks.check.mockResolvedValueOnce({ ok: false, reason });
      expect((await open(member(), good)).status, reason).toBe(status);
    }
    expect(created).toEqual([]);
  });
});

describe("POST /api/mcp-write-windows/:id/close", () => {
  it("the window's member closes it (reason member)", async () => {
    expect((await close(member(), "40")).status).toBe(200);
    expect(mocks.close).toHaveBeenCalledWith(expect.anything(), { id: { equals: 40 } }, "member", { closedBy: 1 });
  });

  it("an editor cannot close another member's window; an administrator can (reason admin)", async () => {
    expect((await close(member(), "41")).status).toBe(403);
    expect((await close(member({ role: "admin" }), "41")).status).toBe(200);
    expect(mocks.close).toHaveBeenLastCalledWith(expect.anything(), { id: { equals: 41 } }, "admin", { closedBy: 1 });
  });

  it("403 for an MCP caller, 404 for an unknown window", async () => {
    expect((await close(member({ _strategy: "api-key", mcpKeyId: 7 }), "40")).status).toBe(403);
    expect((await close(member(), "12345")).status).toBe(404);
  });
});
