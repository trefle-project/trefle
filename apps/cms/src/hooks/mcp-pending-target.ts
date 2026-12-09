import type { CollectionAfterChangeHook, CollectionBeforeDeleteHook, PayloadRequest } from "payload";

import { discardPending, findPending, type TargetCollection } from "../mcp/pending";

/**
 * 026-mcp-draft-writes (T031, research R6) — a pending change only makes
 * sense while its page or article is published: when a member unpublishes
 * it, or deletes it, its pending change is discarded (reason
 * `target-unpublished` / `target-deleted`, logged). A draft is changed
 * directly by the assistant, so it never has one.
 *
 * Deleting discards before the delete: afterwards the row's `target` is
 * already empty and the row would no longer validate.
 *
 * (« Last change by the assistant » is cleared by a member's save in its
 * own field hook, `src/mcp/last-change.ts`.)
 */

type Doc = { id: number | string; status?: string | null };
type Member = { id?: number | string } | null | undefined;

/** Inside the item's own transaction (`req`): the pending row references the item, a separate one would wait for it. */
async function discardFor(req: PayloadRequest, collection: TargetCollection, id: number | string, reason: "target-unpublished" | "target-deleted") {
  const row = await findPending(req.payload, collection, id, req);
  if (row) await discardPending(req.payload, row.id, reason, (req.user as Member)?.id ?? null, new Date(), req);
}

export const discardPendingOnUnpublish =
  (collection: TargetCollection): CollectionAfterChangeHook =>
  async ({ doc, previousDoc, operation, req }) => {
    if (operation === "update" && (previousDoc as Doc | undefined)?.status === "published" && (doc as Doc).status !== "published") {
      await discardFor(req, collection, (doc as Doc).id, "target-unpublished");
    }
    return doc;
  };

export const discardPendingOnDelete =
  (collection: TargetCollection): CollectionBeforeDeleteHook =>
  async ({ id, req }) => {
    await discardFor(req, collection, id, "target-deleted");
  };
