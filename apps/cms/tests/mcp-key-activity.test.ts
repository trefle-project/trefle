import { beforeEach, describe, expect, it, vi } from "vitest";

const writeActivity = vi.fn();
vi.mock("../src/lib/activity", () => ({ writeActivity: (...a: unknown[]) => writeActivity(...a) }));

import { keyCreatedActivity, keyRevokedActivity } from "../src/mcp/key-activity";
import { MCP_KEYS_SLUG, mcpKeysCollection } from "../src/mcp/keys";

/**
 * 025-mcp-read-access (T013, FR-009) — creating and revoking an AI access key
 * are logged with ids, the member's role and the expiry; never the label.
 */
const LABEL = "Claude Code — MacBook de Jeanne";
const members: Record<number, { id: number; role: string }> = { 5: { id: 5, role: "editor" } };
const findByID = vi.fn(async ({ id }: { id: number }) => {
  const m = members[id];
  if (!m) throw new Error("Not Found");
  return { ...m, email: "jeanne@example.org" };
});
const req = { user: { id: 1, role: "admin" }, payload: { findByID } };
const key = (user: unknown) => ({ id: 42, user, label: LABEL, description: "Jeanne's laptop", expiresAt: "2027-01-04T12:00:00.000Z" });

const create = (doc: object, operation: "create" | "update" = "create") =>
  keyCreatedActivity({ doc, operation, req, previousDoc: {}, data: doc, collection: {}, context: {} } as never);
const remove = (doc: object) => keyRevokedActivity({ doc, req, id: 42, collection: {}, context: {} } as never);

beforeEach(() => {
  writeActivity.mockReset();
  findByID.mockClear();
});

describe("key activity", () => {
  it("logs mcp-key-created with the admin, the key id, the member's id and role, the expiry", async () => {
    await create(key(5));
    expect(writeActivity).toHaveBeenCalledTimes(1);
    expect(writeActivity.mock.calls[0]![1]).toEqual({
      type: "mcp-key-created",
      actor: 1,
      targetType: MCP_KEYS_SLUG,
      targetId: "42",
      meta: { memberId: 5, role: "editor", expiresAt: "2027-01-04T12:00:00.000Z" },
      req,
    });
  });

  it("uses a populated member without a lookup", async () => {
    await create(key({ id: 5, role: "admin", email: "jeanne@example.org" }));
    expect(findByID).not.toHaveBeenCalled();
    expect(writeActivity.mock.calls[0]![1].meta).toEqual({ memberId: 5, role: "admin", expiresAt: "2027-01-04T12:00:00.000Z" });
  });

  it("logs nothing on update", async () => {
    await create(key(5), "update");
    expect(writeActivity).not.toHaveBeenCalled();
  });

  it("logs mcp-key-revoked on delete, even when the member is already gone", async () => {
    await remove(key(5));
    await remove(key(99));
    expect(writeActivity.mock.calls.map((c) => c[1])).toEqual([
      { type: "mcp-key-revoked", actor: 1, targetType: MCP_KEYS_SLUG, targetId: "42", meta: { memberId: 5, role: "editor" }, req },
      { type: "mcp-key-revoked", actor: 1, targetType: MCP_KEYS_SLUG, targetId: "42", meta: { memberId: 99, role: null }, req },
    ]);
  });

  it("never copies the label, description, nor the member's e-mail", async () => {
    await create(key({ id: 5, role: "editor", email: "jeanne@example.org" }));
    await remove(key(5));
    const logged = JSON.stringify(writeActivity.mock.calls.map((c) => ({ ...c[1], req: undefined })));
    for (const text of [LABEL, "Jeanne", "jeanne@example.org", "laptop"]) expect(logged).not.toContain(text);
  });

  it("the key collection runs both hooks", () => {
    const keys = mcpKeysCollection({ slug: MCP_KEYS_SLUG, fields: [] });
    expect(keys.hooks?.afterChange).toContain(keyCreatedActivity);
    expect(keys.hooks?.afterDelete).toContain(keyRevokedActivity);
  });
});
