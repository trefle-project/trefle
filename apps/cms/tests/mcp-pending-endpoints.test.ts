import { APIError, Forbidden } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 026-mcp-draft-writes (T034, T031, T036) — applying and discarding an
 * assistant's change (who may, statuses), the hooks that discard it when its
 * item is unpublished or deleted, and the key's own list of changes.
 */
const p = vi.hoisted(() => ({
  apply: vi.fn(),
  discard: vi.fn(async () => {}),
  find: vi.fn(),
}));
vi.mock("../src/mcp/pending", async (orig) => ({ ...(await orig<Record<string, unknown>>()), applyPending: p.apply, discardPending: p.discard, findPending: p.find }));

import { discardPendingOnDelete, discardPendingOnUnpublish } from "../src/hooks/mcp-pending-target";
import { PendingConflict, RedirectExists } from "../src/mcp/pending";
import { applyPendingEndpoint, discardPendingEndpoint } from "../src/mcp/pending-endpoints";
import { listPendingChanges } from "../src/mcp/tools/status";

const member = (over: object = {}) => ({ id: 2, role: "editor", isActive: true, collection: "users", _strategy: "totp", ...over });
const request = (user: unknown, body: unknown = {}) =>
  ({ user, routeParams: { id: "50" }, json: async () => body, i18n: { language: "en" }, context: {}, payload: { config: { custom: { totp: { pluginOptions: {} } } }, logger: { warn: () => {} } } }) as never;
const apply = (user: unknown, body: unknown = {}) => applyPendingEndpoint.handler(request(user, body)) as Promise<Response>;
const discard = (user: unknown) => discardPendingEndpoint.handler(request(user)) as Promise<Response>;

beforeEach(() => {
  vi.stubEnv("MCP_ENABLED", "1");
  p.apply.mockReset().mockResolvedValue({ collection: "articles", id: 12 });
  p.discard.mockClear();
  p.find.mockReset().mockResolvedValue(null);
});

describe("POST /api/mcp-pending-changes/:id/apply", () => {
  it("an editor or an admin past the second factor applies, with the ticked conflicts", async () => {
    const res = await apply(member(), { confirm: ["title", 3] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, target: { collection: "articles", id: 12 } });
    expect(p.apply).toHaveBeenCalledWith(expect.anything(), "50", ["title"]);
    expect((await apply(member({ role: "admin" }))).status).toBe(200);
  });

  it("403 for an MCP caller, a session without the second factor, nobody — nothing applied", async () => {
    expect((await apply(member({ _strategy: "api-key", mcpKeyId: 7 }))).status).toBe(403);
    expect((await apply(member({ _strategy: "local" }))).status).toBe(403);
    expect((await apply(null)).status).toBe(403);
    expect(p.apply).not.toHaveBeenCalled();
  });

  it("409 with the unconfirmed conflicts; 409 when already decided; 403 when the member may not edit the item; 404 unknown", async () => {
    p.apply.mockRejectedValueOnce(new PendingConflict(["title", "body"]));
    const conflict = await apply(member());
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ conflicts: ["title", "body"] });

    p.apply.mockRejectedValueOnce(new APIError("decided", 409));
    expect((await apply(member())).status).toBe(409);
    p.apply.mockRejectedValueOnce(new Forbidden());
    expect((await apply(member())).status).toBe(403);
    p.apply.mockRejectedValueOnce(new APIError("Not found.", 404));
    expect((await apply(member())).status).toBe(404);
    // A redirect a member made since: 409 naming it (not « already decided »).
    p.apply.mockRejectedValueOnce(new RedirectExists("/ancien", "/ailleurs"));
    const exists = await apply(member());
    expect(exists.status).toBe(409);
    expect((await exists.json()).error).toMatch(/\/ancien .*\/ailleurs/);
  });

  it("404 when MCP is off", async () => {
    vi.stubEnv("MCP_ENABLED", "");
    expect((await apply(member())).status).toBe(404);
  });
});

describe("POST /api/mcp-pending-changes/:id/discard", () => {
  it("a member discards (reason member, by them); never an MCP caller", async () => {
    expect((await discard(member())).status).toBe(200);
    expect(p.discard).toHaveBeenCalledWith(expect.anything(), "50", "member", 2);
    expect((await discard(member({ _strategy: "api-key", mcpKeyId: 7 }))).status).toBe(403);
    expect(p.discard).toHaveBeenCalledTimes(1);
  });
});

describe("item unpublished or deleted → its pending change is discarded", () => {
  const payload = {};
  const req = { payload, user: { id: 2 } } as never;

  it("on unpublish (published → draft) only", async () => {
    p.find.mockResolvedValue({ id: 50 });
    const hook = discardPendingOnUnpublish("articles");
    await hook({ doc: { id: 12, status: "draft" }, previousDoc: { id: 12, status: "published" }, operation: "update", req } as never);
    expect(p.discard).toHaveBeenCalledWith(payload, 50, "target-unpublished", 2, expect.any(Date), req);
    p.discard.mockClear();
    await hook({ doc: { id: 12, status: "published" }, previousDoc: { id: 12, status: "published" }, operation: "update", req } as never);
    await hook({ doc: { id: 12, status: "draft" }, previousDoc: { id: 12, status: "draft" }, operation: "update", req } as never);
    expect(p.discard).not.toHaveBeenCalled();
  });

  it("before a delete", async () => {
    p.find.mockResolvedValue({ id: 51 });
    await discardPendingOnDelete("pages")({ id: 8, req } as never);
    expect(p.find).toHaveBeenCalledWith(payload, "pages", 8, req);
    expect(p.discard).toHaveBeenCalledWith(payload, 51, "target-deleted", 2, expect.any(Date), req);
  });

  it("nothing when there is no pending change", async () => {
    await discardPendingOnDelete("articles")({ id: 8, req } as never);
    expect(p.discard).not.toHaveBeenCalled();
  });
});

describe("trefle_list_pending_changes", () => {
  it("lists only the caller key's changes, with titles and review URLs, never the text", async () => {
    const find = vi.fn(async ({ collection, where }: { collection: string; where: unknown }) => {
      if (collection === "mcp-pending-changes") {
        return {
          docs: [{ id: 50, kind: "update", state: "pending", target: { relationTo: "articles", value: 12 }, fields: { title: { proposed: "Secret draft", base: "x" }, bodyMarkdown: { proposed: "y", base: "z" } }, updatedAt: "2026-12-08T10:00:00.000Z" }],
          page: 1,
          totalPages: 1,
          totalDocs: 1,
          where,
        };
      }
      return { docs: [{ id: 12, title: "En ligne" }] };
    });
    const out = await listPendingChanges({}, { user: { id: 2, mcpKeyId: 7 }, payload: { find } } as never);
    expect(find.mock.calls[0]![0]).toMatchObject({ where: { and: [{ key: { equals: 7 } }, { state: { equals: "pending" } }] }, overrideAccess: true });
    expect(out.docs[0]).toMatchObject({ id: 50, kind: "update", target: { type: "article", id: 12, title: "En ligne" }, fields: ["title"], state: "pending" });
    expect(out.docs[0]!.reviewUrl).toMatch(/\/admin\/collections\/mcp-pending-changes\/50$/);
    expect(JSON.stringify(out)).not.toContain("Secret draft");
  });

  it("a pending redirect comes with its addresses", async () => {
    const find = vi.fn(async () => ({
      docs: [{ id: 60, kind: "create-redirect", state: "pending", domain: 1, fields: { from: { proposed: "/a", base: null }, to: { proposed: "/b", base: null } } }],
      page: 1,
      totalPages: 1,
      totalDocs: 1,
    }));
    const out = await listPendingChanges({}, { user: { id: 2, mcpKeyId: 7 }, payload: { find } } as never);
    expect(out.docs[0]).toMatchObject({ id: 60, kind: "create-redirect", target: null, redirect: { from: "/a", to: "/b" }, fields: ["from", "to"] });
  });
});
