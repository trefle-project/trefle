import type { CollectionBeforeDeleteHook } from "payload";

import { MCP_KEYS_SLUG } from "../access/mcp";

/**
 * 025-mcp-read-access (T016) — removing a member revokes their AI access
 * keys first, in the same transaction. The key table's `user_id` is NOT NULL
 * with `ON DELETE set null` (the plugin's schema; Payload has no option to
 * cascade), so without this the member's deletion would fail. Each key goes
 * through the normal delete, so `mcp-key-revoked` is logged.
 */
export const revokeMemberKeys: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({
    collection: MCP_KEYS_SLUG,
    where: { user: { equals: id } },
    overrideAccess: true,
    req,
  });
};
