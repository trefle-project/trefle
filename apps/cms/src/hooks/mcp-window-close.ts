import type { CollectionAfterChangeHook, CollectionBeforeDeleteHook } from "payload";

import { closeWindows } from "../mcp/window";

/**
 * 026-mcp-draft-writes (research R10, FR-005) — a write window closes at
 * once when its key is turned off or revoked, or its member is deactivated,
 * deleted or changes role. `overrideAuth` already refuses such keys on their
 * next call (025); these hooks record the closing (`mcp-window-closed` with
 * its reason). Revoking a key deletes it, and Postgres then empties
 * `key_id` on its windows: the closing must happen before the delete.
 */

type KeyDoc = { id: number | string; label?: string | null; enableAPIKey?: boolean | null };
type Member = { id: number | string; isActive?: boolean | null; role?: string | null };

const actor = (req: { user?: unknown }) => (req.user as { id?: number | string } | null | undefined)?.id ?? null;

/** Key turned off (« Enable API key » unticked). */
export const closeWindowsOnKeyOff: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  const key = doc as KeyDoc;
  if (operation === "update" && key.enableAPIKey === false && (previousDoc as KeyDoc | undefined)?.enableAPIKey !== false) {
    await closeWindows(req.payload, { key: { equals: Number(key.id) } }, "key", { closedBy: actor(req), keyLabel: key.label ?? null });
  }
  return doc;
};

/** Key revoked (deleted). */
export const closeWindowsOnKeyDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await closeWindows(req.payload, { key: { equals: Number(id) } }, "key", { closedBy: actor(req) });
};

/** Member deactivated or role changed. */
export const closeWindowsOnMemberChange: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  if (operation !== "update" || !previousDoc) return doc;
  const now = doc as Member;
  const before = previousDoc as Member;
  const deactivated = now.isActive === false && before.isActive !== false;
  const roleChanged = (now.role ?? null) !== (before.role ?? null);
  if (deactivated || roleChanged) {
    await closeWindows(req.payload, { member: { equals: Number(now.id) } }, "member-change", { closedBy: actor(req) });
  }
  return doc;
};

/** Member deleted: before their keys are revoked (025 `revokeMemberKeys`). */
export const closeWindowsOnMemberDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await closeWindows(req.payload, { member: { equals: Number(id) } }, "member-change", { closedBy: actor(req) });
};
