import type { CollectionBeforeChangeHook, CollectionConfig } from "payload";

import { isAdminOrEditor } from "../access";
import { isMcpCaller } from "../access/mcp";
import { MCP_PENDING_SLUG } from "../mcp/pending-constants";
import { applyPendingEndpoint, discardPendingEndpoint } from "../mcp/pending-endpoints";
import { isMcpEnabled } from "../mcp/switch";
import { sameInBoth } from "../i18n";

/**
 * 026-mcp-draft-writes (data-model.md, research R6; FR-016) — a change an AI
 * assistant proposed for something visitors can already see: a published
 * page or article (`kind: update`), or a new redirect (`kind:
 * create-redirect`). Nothing here is live: a member applies it (it then goes
 * through the normal update, as that member) or discards it, in the admin.
 *
 * `fields` holds, per field path, `{ proposed, base }` — `base` is the value
 * stored when the field first entered this change, so « changed since »
 * (FR-016d) can be shown at review. Page text blocks sit under `blocks`, a
 * redirect's `from` and `to` as
 * fields of their own (`{ proposed, base: null }`, the domain in `domain`).
 *
 * One pending change per item (FR-016a): `pendingKey` (`page:12`,
 * `article:7`, `redirect:<domain>:<from>`) is unique and set only while the
 * row is pending; Postgres lets any number of rows have it null.
 */
export { MCP_PENDING_SLUG };

export const PENDING_STATES = ["pending", "applied", "discarded"] as const;
export type PendingState = (typeof PENDING_STATES)[number];

/** Longest `fields` document, serialised (data-model). */
export const PENDING_FIELDS_MAX = 2_000_000;

type Row = {
  kind?: string | null;
  state?: string | null;
  target?: { relationTo?: string; value?: unknown } | null;
  domain?: unknown;
  fields?: { from?: unknown } | null;
};

const idOf = (v: unknown): string | null => {
  if (v == null) return null;
  if (typeof v === "object") return idOf((v as { id?: unknown }).id);
  return String(v);
};

/** The row's uniqueness key while pending, null otherwise. */
export function pendingKeyOf(row: Row): string | null {
  if ((row.state ?? "pending") !== "pending") return null;
  if (row.kind === "create-redirect") {
    const domain = idOf(row.domain);
    const raw = row.fields?.from;
    const from = typeof raw === "object" && raw !== null ? (raw as { proposed?: unknown }).proposed : raw;
    return domain && typeof from === "string" ? `redirect:${domain}:${from}` : null;
  }
  const relation = row.target?.relationTo;
  const id = idOf(row.target?.value);
  if (relation === "pages" && id) return `page:${id}`;
  if (relation === "articles" && id) return `article:${id}`;
  return null;
}

/** The list was opened with a filter of the member's own (`?where[...]`). */
function hasOwnFilter(req: { searchParams?: URLSearchParams } | undefined): boolean {
  const params = req?.searchParams;
  if (!params) return false;
  for (const key of params.keys()) if (key.startsWith("where")) return true;
  return false;
}

const setPendingKey: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  const merged = { ...(originalDoc as Row | undefined), ...(data as Row) };
  (data as { pendingKey?: string | null }).pendingKey = pendingKeyOf(merged);
  return data;
};

export const McpPendingChanges: CollectionConfig = {
  slug: MCP_PENDING_SLUG,
  labels: {
    singular: { fr: "Modification de l'assistant", en: "Assistant change" },
    plural: { fr: "Modifications de l'assistant", en: "Assistant changes" },
  },
  admin: {
    group: sameInBoth("Contents"),
    defaultColumns: ["target", "kind", "changedFields", "member", "key", "state", "updatedAt"],
    // Pending ones by default; any filter of the member's own replaces it (history stays reachable).
    baseFilter: ({ req }) => (hasOwnFilter(req) ? null : { state: { equals: "pending" } }),
    description: {
      fr: "Ce que l'assistant IA propose de changer sur des pages ou articles publiés, et les redirections qu'il propose. Rien n'est en ligne avant qu'un membre l'applique.",
      en: "What the AI assistant proposes to change on published pages or articles, and the redirects it proposes. Nothing is live until a member applies it.",
    },
    hidden: () => !isMcpEnabled(),
  },
  access: {
    read: isAdminOrEditor,
    // Humans act only through /apply and /discard (overrideAccess, after
    // their own checks). An MCP caller reaches these only once the guard
    // (src/access/mcp.ts) has let a write tool through: open window, marked
    // request.
    create: ({ req }) => isMcpCaller(req.user),
    update: ({ req }) => isMcpCaller(req.user),
    delete: () => false,
  },
  defaultSort: "-updatedAt",
  hooks: { beforeChange: [setPendingKey] },
  endpoints: [applyPendingEndpoint, discardPendingEndpoint],
  fields: [
    // The review: current and proposed values, « Modifié depuis », Appliquer / Rejeter.
    { name: "review", type: "ui", admin: { components: { Field: "@/components/PendingChangeReview#default" } } },
    {
      name: "changedFields",
      label: { fr: "Champs", en: "Fields" },
      type: "ui",
      admin: { components: { Cell: "@/components/PendingChangeReview#ChangedFieldsCell", Field: false } },
    },
    {
      name: "kind",
      label: { fr: "Type", en: "Kind" },
      type: "select",
      required: true,
      options: [
        { value: "update", label: { fr: "Modification", en: "Change" } },
        { value: "create-redirect", label: { fr: "Nouvelle redirection", en: "New redirect" } },
      ],
    },
    {
      name: "target",
      label: { fr: "Élément", en: "Item" },
      type: "relationship",
      relationTo: ["pages", "articles"],
      validate: (value: unknown, { siblingData }: { siblingData: Row }) =>
        siblingData?.kind === "update" && !value ? "Required for a change of a page or article." : true,
    },
    { name: "domain", label: { fr: "Domaine", en: "Domain" }, type: "relationship", relationTo: "domains", index: true },
    {
      name: "fields",
      label: { fr: "Champs", en: "Fields" },
      type: "json",
      required: true,
      validate: (value: unknown) =>
        JSON.stringify(value ?? null).length <= PENDING_FIELDS_MAX ? true : `Too large (over ${PENDING_FIELDS_MAX} characters).`,
    },
    { name: "key", label: { fr: "Clé", en: "Key" }, type: "relationship", relationTo: "payload-mcp-api-keys" },
    { name: "member", label: { fr: "Membre", en: "Member" }, type: "relationship", relationTo: "users" },
    {
      name: "state",
      label: { fr: "État", en: "State" },
      type: "select",
      required: true,
      defaultValue: "pending",
      index: true,
      options: [
        { value: "pending", label: { fr: "En attente", en: "Pending" } },
        { value: "applied", label: { fr: "Appliquée", en: "Applied" } },
        { value: "discarded", label: { fr: "Rejetée", en: "Discarded" } },
      ],
    },
    { name: "decidedBy", label: { fr: "Décidée par", en: "Decided by" }, type: "relationship", relationTo: "users" },
    { name: "decidedAt", label: { fr: "Décidée le", en: "Decided" }, type: "date", admin: { date: { pickerAppearance: "dayAndTime" } } },
    {
      name: "discardReason",
      label: { fr: "Raison du rejet", en: "Discard reason" },
      type: "select",
      options: [
        { value: "member", label: { fr: "Rejetée par un membre", en: "Discarded by a member" } },
        { value: "target-unpublished", label: { fr: "Élément dépublié", en: "Item unpublished" } },
        { value: "target-deleted", label: { fr: "Élément supprimé", en: "Item deleted" } },
      ],
    },
    // One pending change per item (see above); hidden, set by the hook.
    { name: "pendingKey", type: "text", unique: true, admin: { hidden: true } },
  ],
};

// The edit view is the review (above): the raw fields go to the sidebar,
// read-only, and the `fields` document is shown only through the review.
const SIDEBAR = new Set(["kind", "target", "domain", "key", "member", "state", "decidedBy", "decidedAt", "discardReason"]);
for (const field of McpPendingChanges.fields) {
  if (!("name" in field)) continue;
  if (SIDEBAR.has(field.name)) field.admin = { ...field.admin, position: "sidebar", readOnly: true } as typeof field.admin;
  if (field.name === "fields") field.admin = { ...field.admin, hidden: true };
}
