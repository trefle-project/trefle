import { describe, expect, it, vi } from "vitest";

import { Users } from "../src/collections/Users";
import { closeWindowsOnMemberDelete } from "../src/hooks/mcp-window-close";
import { lastAdminGuardBeforeDelete } from "../src/hooks/users-last-admin";
import { revokeMemberKeys } from "../src/hooks/users-mcp-keys";
import { MCP_KEYS_SLUG } from "../src/mcp/keys";

/**
 * 025-mcp-read-access (T016) — deleting a member deletes their AI access keys
 * first, in the same request (transaction), after the last-admin guard.
 */
describe("removing a member revokes their keys", () => {
  it("deletes every key of the member through the normal delete, in the same transaction", async () => {
    const del = vi.fn(async () => ({ docs: [], errors: [] }));
    const req = { user: { id: 1 }, payload: { delete: del } };
    await revokeMemberKeys({ id: 5, req, collection: {}, context: {} } as never);
    expect(del).toHaveBeenCalledWith({ collection: MCP_KEYS_SLUG, where: { user: { equals: 5 } }, overrideAccess: true, req });
  });

  it("runs after the last-admin guard (026: the member's write windows close in between)", () => {
    expect(Users.hooks?.beforeDelete).toEqual([lastAdminGuardBeforeDelete, closeWindowsOnMemberDelete, revokeMemberKeys]);
  });
});
