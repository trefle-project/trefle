import { APIError, ValidationError, type PayloadRequest } from "payload";
import { ZodError } from "zod";

import { writeActivity } from "../../lib/activity";
import type { LastChange } from "../last-change";
import { mcpWindowMaxWrites } from "../switch";
import { adminUrl, closeWindows, countWrite, findOpenWindow, lastClosedOnCap, noWindowMessage } from "../window";
import { json, type ToolResult } from "./common";

/**
 * 026-mcp-draft-writes (T023, contracts/mcp-write-tools.md « Common rules »)
 * — what every write tool does around its own write:
 *
 * 1. the caller key's open window, else the « open a window » refusal (with
 *    the cap wording when the last window closed on its cap);
 * 2. the write counted against the cap, atomically (research R5); the call
 *    that reaches the cap runs, then closes the window (reason `cap`);
 * 3. the request marked for the guard (`req.context.mcpWrite`) and for the
 *    item's « last change by the assistant » (`req.context.mcpLastChange`);
 * 4. the write itself, with the member's rights;
 * 5. one `mcp-write` activity entry (field paths only, never text) and the
 *    common answer: what was saved, where to see it, what is left.
 *
 * Refusals come back as MCP tool errors (`isError`) holding one sentence.
 */

export type WriteOutcome = {
  saved: "draft" | "pending";
  type: "article" | "page" | "redirect";
  /** The item written (draft) or targeted (pending); absent for a new redirect. */
  id?: number | string | null;
  /** Admin path of the item, e.g. `/admin/collections/articles/12`. */
  adminPath?: string | null;
  pendingId?: number | string | null;
  /** Field paths written, for the activity log. */
  fields: string[];
  warnings?: string[];
  /** Tool-specific additions to the answer (`dropped`…). */
  extra?: Record<string, unknown>;
};

export const REVIEW_LIST_PATH = "/admin/collections/mcp-pending-changes";

type Ctx = { mcpWrite?: { tool: string }; mcpLastChange?: LastChange; mcpKeyLabel?: string | null };
type McpUser = { id?: number | string; mcpKeyId?: unknown } | null | undefined;

/** An MCP tool error (`isError`, part of the MCP result; the plugin's type omits it but passes it on). */
export const toolError = (text: string): ToolResult => {
  const result = { content: [{ type: "text" as const, text }], isError: true };
  return result;
};

/** The key's label, cached on the request (window and activity entries name it). */
export async function keyLabel(req: PayloadRequest): Promise<string | null> {
  const ctx = req.context as Ctx;
  if (ctx.mcpKeyLabel !== undefined) return ctx.mcpKeyLabel;
  const keyId = (req.user as McpUser)?.mcpKeyId;
  if (keyId == null) return (ctx.mcpKeyLabel = null);
  try {
    const key = (await req.payload.findByID({ collection: "payload-mcp-api-keys", id: keyId as number, depth: 0, overrideAccess: true })) as { label?: string | null };
    return (ctx.mcpKeyLabel = key.label ?? null);
  } catch {
    return (ctx.mcpKeyLabel = null);
  }
}

/** One sentence for a refused write: Payload's validation (field named), access, or our own guard. */
export function refusalText(err: unknown): string {
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    return issue ? `${issue.path.join(".") || "input"}: ${issue.message}` : "Invalid input.";
  }
  if (err instanceof ValidationError) {
    const errors = (err.data as { errors?: { path?: string; message?: string }[] } | undefined)?.errors ?? [];
    const first = errors[0];
    if (first) return `${first.path ?? "field"}: ${first.message ?? "invalid value"}`;
    return err.message;
  }
  if (err instanceof APIError) return err.message;
  if (err instanceof Error && /not allowed|forbidden/i.test(err.message)) return "You are not allowed to perform this action.";
  if (err instanceof Error && err.name === "NotFound") return "Not found, or not visible to the key's member.";
  if (err instanceof Error && err.message) return err.message;
  return "The write was refused.";
}

/**
 * Runs one write tool call: window, cap, marks, the write, activity, answer.
 * `write` runs with the request marked and returns what it saved.
 */
export async function runWrite(req: PayloadRequest, tool: string, write: () => Promise<WriteOutcome>, now = new Date()): Promise<ToolResult> {
  const window = await findOpenWindow(req, now);
  const keyId = Number((req.user as McpUser)?.mcpKeyId);
  if (!window) {
    const capped = Number.isFinite(keyId) && (await lastClosedOnCap(req.payload, keyId));
    return toolError(noWindowMessage(capped ? mcpWindowMaxWrites() : undefined));
  }
  const counted = await countWrite(req.payload, window.id);
  if (!counted) return toolError(noWindowMessage());
  const label = await keyLabel(req);
  if (counted.writes > counted.cap) {
    // A parallel call reached the cap first; this one is over it.
    await closeWindows(req.payload, { id: { equals: window.id } }, "cap", { keyLabel: label, now });
    return toolError(noWindowMessage(counted.cap));
  }

  const ctx = req.context as Ctx;
  ctx.mcpWrite = { tool };
  ctx.mcpLastChange = { keyLabel: label ?? "", at: now.toISOString() };

  let outcome: WriteOutcome;
  try {
    outcome = await write();
  } catch (err) {
    return toolError(refusalText(err));
  } finally {
    delete ctx.mcpWrite;
  }

  const lastWrite = counted.writes >= counted.cap;
  if (lastWrite) await closeWindows(req.payload, { id: { equals: window.id } }, "cap", { keyLabel: label, now });

  const member = (req.user as McpUser)?.id ?? null;
  await writeActivity(req.payload, {
    type: "mcp-write",
    actor: member,
    targetType: outcome.type,
    targetId: outcome.id == null ? undefined : String(outcome.id),
    meta: { keyLabel: label, tool, fields: outcome.fields, pending: outcome.saved === "pending", ...(outcome.pendingId != null ? { pendingId: outcome.pendingId } : {}) },
  });

  return json({
    ok: true,
    saved: outcome.saved,
    type: outcome.type,
    ...(outcome.id != null ? { id: outcome.id } : {}),
    ...(outcome.adminPath ? { adminUrl: adminUrl(outcome.adminPath) } : {}),
    ...(outcome.saved === "pending"
      ? { pendingId: outcome.pendingId ?? null, reviewUrl: adminUrl(outcome.pendingId != null ? `${REVIEW_LIST_PATH}/${outcome.pendingId}` : REVIEW_LIST_PATH), reviewListUrl: adminUrl(REVIEW_LIST_PATH) }
      : {}),
    ...(outcome.extra ?? {}),
    window: lastWrite ? null : { endsAt: window.endsAt, writesLeft: counted.cap - counted.writes },
    ...(lastWrite ? { notice: `This was the window's last write (limit ${counted.cap}). The member must open a new window to write again.` } : {}),
    warnings: outcome.warnings ?? [],
  });
}
