import type { CollectionConfig } from "payload";

import { adminOrOwn } from "../access";
import { isMcpEnabled } from "../mcp/switch";
import { closeWindowEndpoint, openWindowEndpoint } from "../mcp/window-endpoints";
import { MCP_WINDOWS_SLUG } from "../mcp/window-constants";
import { sameInBoth } from "../i18n";

/**
 * 026-mcp-draft-writes (data-model.md, research R3–R5, R9) — a period during
 * which one MCP access key may write. A member opens it in the admin with a
 * fresh second-factor code (`POST /api/mcp-write-windows/open`); it ends at
 * `endsAt`, when its member or an administrator closes it, when it reaches
 * the write cap, or when its key or member changes. Never extended, never
 * deleted through the API: rows are the record of who could write when, and
 * the retention sweep removes old ones.
 *
 * Open ⇔ `closedAt` is null and `endsAt` is in the future.
 */
export { CLOSE_REASONS, MCP_WINDOWS_SLUG, WINDOW_HOURS, type CloseReason } from "../mcp/window-constants";

export const McpWriteWindows: CollectionConfig = {
  slug: MCP_WINDOWS_SLUG,
  labels: {
    singular: { fr: "Fenêtre d'écriture", en: "Write window" },
    plural: { fr: "Accès assistant", en: "Assistant access" },
  },
  admin: {
    group: sameInBoth("Settings"),
    useAsTitle: "openedAt",
    defaultColumns: ["key", "member", "openedAt", "endsAt", "writes", "closedAt"],
    description: {
      fr: "Une fenêtre d'écriture laisse l'assistant IA d'un membre préparer des brouillons pendant quelques heures. Elle s'ouvre avec le code de double authentification.",
      en: "A write window lets a member's AI assistant prepare drafts for a few hours. It opens with the second-factor code.",
    },
    hidden: () => !isMcpEnabled(),
    // « Assistant access »: my keys and their window, not a raw list of rows.
    components: { views: { list: { Component: "@/components/McpWindowsView#default" } } },
  },
  access: {
    read: adminOrOwn("member"),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  defaultSort: "-openedAt",
  endpoints: [openWindowEndpoint, closeWindowEndpoint],
  indexes: [{ fields: ["key", "closedAt", "endsAt"] }],
  fields: [
    {
      name: "key",
      label: { fr: "Clé", en: "Key" },
      type: "relationship",
      relationTo: "payload-mcp-api-keys",
      // Always set by the server; not `required`, so the column can be
      // emptied when the key is deleted (revoked) — the row stays as history.
      index: true,
    },
    { name: "member", label: { fr: "Membre", en: "Member" }, type: "relationship", relationTo: "users", index: true },
    { name: "openedAt", label: { fr: "Ouverte le", en: "Opened" }, type: "date", required: true, admin: { date: { pickerAppearance: "dayAndTime" } } },
    { name: "endsAt", label: { fr: "Fin", en: "Ends" }, type: "date", required: true, admin: { date: { pickerAppearance: "dayAndTime" } } },
    // TOTP time step of the opening code: a code is never accepted twice (research R3).
    { name: "totpStep", type: "number", admin: { hidden: true } },
    { name: "writes", label: { fr: "Écritures", en: "Writes" }, type: "number", required: true, defaultValue: 0 },
    { name: "closedAt", label: { fr: "Fermée le", en: "Closed" }, type: "date", admin: { date: { pickerAppearance: "dayAndTime" } } },
    { name: "closedBy", label: { fr: "Fermée par", en: "Closed by" }, type: "relationship", relationTo: "users" },
    {
      name: "closeReason",
      label: { fr: "Raison", en: "Reason" },
      type: "select",
      options: [
        { value: "member", label: { fr: "Fermée par le membre", en: "Closed by the member" } },
        { value: "admin", label: { fr: "Fermée par un administrateur", en: "Closed by an administrator" } },
        { value: "expiry", label: { fr: "Durée écoulée", en: "Time ran out" } },
        { value: "cap", label: { fr: "Limite d'écritures atteinte", en: "Write limit reached" } },
        { value: "key", label: { fr: "Clé révoquée ou expirée", en: "Key revoked or expired" } },
        { value: "member-change", label: { fr: "Membre désactivé, supprimé ou rôle changé", en: "Member deactivated, deleted or role changed" } },
        { value: "totp-reset", label: { fr: "Double authentification réinitialisée", en: "Second factor reset" } },
      ],
    },
  ],
};
