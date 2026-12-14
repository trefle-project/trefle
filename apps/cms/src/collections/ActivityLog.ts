import type { CollectionConfig } from "payload";

import { isAdmin, isAdminOrEditor } from "../access";

/**
 * Append-only audit trail (T014) — FR-034b. Never holds personal data.
 * Entries are written by hooks/endpoints (T036, T054, T063, T073, T074, T082);
 * no one edits or deletes them through the API.
 */
export const ActivityLog: CollectionConfig = {
  slug: "activity-log",
  labels: { singular: { fr: "Entrée du journal", en: "Activity entry" }, plural: { fr: "Journal d'activité", en: "Activity log" } },
  admin: {
    group: { fr: "Réglages", en: "Settings" },
    defaultColumns: ["type", "actor", "targetType", "targetId", "at"],
    listSearchableFields: ["type", "targetType"],
    useAsTitle: "type",
    components: {
      // 010-date-range-filters — graphical period filter on `at`.
      beforeListTable: [
        {
          path: "@/components/CollectionDateRangeFilter.client#default",
          clientProps: { fields: [{ name: "at", label: { fr: "Date", en: "Date" } }] },
        },
      ],
    },
  },
  access: {
    read: isAdminOrEditor,
    create: () => false, // written server-side only, via payload.create with overrideAccess
    update: () => false,
    delete: isAdmin, // allowed only for data-retention housekeeping of the log itself
  },
  fields: [
    {
      name: "type",
      type: "select",
      label: { fr: "Type", en: "Type" },
      required: true,
      options: [
        "page-published",
        "page-unpublished",
        "page-content-changed",
        "page-code-changed",
        "member-invited",
        "member-role-changed",
        "member-removed",
        "settings-changed",
        "leads-exported",
        "dsr-completed",
        "retention-deletion",
        // 019-admin-access
        "totp-enrolled",
        "totp-reset",
        "totp-locked",
        "edge-synced",
        // 025-mcp-read-access
        "mcp-key-created",
        "mcp-key-revoked",
        // 026-mcp-draft-writes
        "mcp-window-opened",
        "mcp-window-closed",
        "mcp-write",
        "mcp-change-applied",
        "mcp-change-discarded",
      ],
    },
    {
      name: "actor",
      type: "relationship",
      label: { fr: "Auteur", en: "Actor" },
      relationTo: "users",
      admin: {
        description: { fr: "Vide pour les actions du système (ex. purge de conservation).", en: "Null for system actions (e.g. retention sweep)." },
        // 022-ux-improvement (US5) — the member's avatar before their e-mail.
        components: { Cell: "@/components/Avatar.client#ActorCell" },
      },
    },
    { name: "targetType", type: "text", label: { fr: "Type de cible", en: "Target Type" } },
    { name: "targetId", type: "text", label: { fr: "Identifiant de la cible", en: "Target Id" }, admin: { description: { fr: "Identifiant ou libellé court — jamais de donnée personnelle.", en: "Id or short label — never PII." } } },
    { name: "at", type: "date", label: { fr: "Date", en: "At" }, required: true, defaultValue: () => new Date().toISOString() },
    { name: "meta", type: "json", label: { fr: "Détails", en: "Meta" }, admin: { description: { fr: "Détails non personnels uniquement (nombres, chemins, noms de rôles).", en: "Non-personal detail only (counts, paths, role names)." } } },
  ],
};
