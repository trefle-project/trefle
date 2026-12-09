import type { Field, FieldAccess, FieldHook } from "payload";

import { isAdminOrEditor } from "../access";

/**
 * 026-mcp-draft-writes (data-model.md, FR-022) — on pages and articles: the
 * last change made by an AI assistant (directly on a draft, or applied from a
 * pending change), with the key's name. Set only by the MCP write tools and
 * by « apply »; cleared by a later human save. Read by members only, never
 * by the renderer's service account (the key's name is internal).
 *
 * The value is never taken from the request body: the hook below computes it
 * from `req.context.mcpLastChange` (set by the write tools and by apply),
 * clears it on any other save by a member, and keeps it on system saves
 * (jobs, the renderer's service account).
 */
export type LastChange = { keyLabel: string; at: string };

type Ctx = { mcpLastChange?: LastChange };
type Caller = { isService?: boolean; role?: string } | null | undefined;

const computeLastChange: FieldHook = ({ req, originalDoc }) => {
  const set = (req.context as Ctx | undefined)?.mcpLastChange;
  if (set) return set;
  const caller = req.user as Caller;
  const isMember = Boolean(caller) && !caller?.isService && (caller?.role === "admin" || caller?.role === "editor");
  if (isMember) return { keyLabel: null, at: null };
  return (originalDoc as { mcpLastChange?: unknown } | undefined)?.mcpLastChange ?? { keyLabel: null, at: null };
};
const membersOnly: FieldAccess = (args) => isAdminOrEditor(args as never) === true;

export const mcpLastChangeField: Field = {
  name: "mcpLastChange",
  label: { fr: "Dernière modification par l'assistant", en: "Last change by the assistant" },
  type: "group",
  access: { read: membersOnly },
  hooks: { beforeChange: [computeLastChange] },
  // Shown by `mcpNoticeField` (one line with the key and date), not as a group.
  admin: { hidden: true, readOnly: true },
  fields: [
    { name: "keyLabel", label: { fr: "Clé", en: "Key" }, type: "text", admin: { readOnly: true } },
    { name: "at", label: { fr: "Le", en: "At" }, type: "date", admin: { readOnly: true, date: { pickerAppearance: "dayAndTime" } } },
  ],
};

/** The sidebar notice: pending assistant change, last change by the assistant (T035). */
export const mcpNoticeField: Field = {
  name: "mcpNotice",
  type: "ui",
  admin: { position: "sidebar", components: { Field: "@/components/McpNotice#default" } },
};
