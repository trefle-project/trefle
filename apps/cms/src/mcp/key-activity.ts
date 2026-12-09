import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, PayloadRequest } from "payload";

import { writeActivity } from "../lib/activity";
import { MCP_KEYS_SLUG } from "../access/mcp";

/**
 * 025-mcp-read-access (FR-009, data-model.md « Activity log ») — creating and
 * deleting (= revoking) an AI access key go to the activity log. Ids, the
 * member's role and the expiry only: the key's label is free text and may
 * hold a name, so it is never copied (the log holds no personal data).
 */

type KeyDoc = { id?: string | number; user?: unknown; expiresAt?: string | null };
type Member = { id: string | number; role?: string };

/** The key's member: populated, or looked up by id (it may already be gone). */
async function memberOf(doc: KeyDoc, req: PayloadRequest): Promise<Member | null> {
  const ref = doc.user;
  if (ref && typeof ref === "object" && "id" in ref) return ref as Member;
  if (typeof ref !== "string" && typeof ref !== "number") return null;
  try {
    const user = (await req.payload.findByID({ collection: "users", id: ref, depth: 0, overrideAccess: true, req })) as Member;
    return { id: user.id, role: user.role };
  } catch {
    return { id: ref };
  }
}

export const keyCreatedActivity: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  if (operation !== "create") return doc;
  const member = await memberOf(doc as KeyDoc, req);
  await writeActivity(req.payload, {
    type: "mcp-key-created",
    actor: req.user?.id ?? null,
    targetType: MCP_KEYS_SLUG,
    targetId: String(doc.id),
    meta: { memberId: member?.id ?? null, role: member?.role ?? null, expiresAt: (doc as KeyDoc).expiresAt ?? null },
    req,
  });
  return doc;
};

export const keyRevokedActivity: CollectionAfterDeleteHook = async ({ doc, req }) => {
  const member = await memberOf(doc as KeyDoc, req);
  await writeActivity(req.payload, {
    type: "mcp-key-revoked",
    actor: req.user?.id ?? null,
    targetType: MCP_KEYS_SLUG,
    targetId: String(doc?.id ?? ""),
    meta: { memberId: member?.id ?? null, role: member?.role ?? null },
    req,
  });
  return doc;
};
