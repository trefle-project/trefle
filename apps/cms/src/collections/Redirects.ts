import type { CollectionConfig } from "payload";

import { isAdminOrEditor, isStaffOrService } from "../access";
import { revalidateTags } from "../hooks/revalidate";

const idOf = (v: unknown): string | undefined =>
  v == null ? undefined : typeof v === "object" ? String((v as { id?: unknown }).id) : String(v);

/** A path (`/a/b`) or a WordPress query link (`/?p=123`). */
export const FROM_RE = /^\/(?:[^\s?#]*|\?(?:p|page_id|cat|attachment_id)=\d+)$/;
export const TO_RE = /^\/[^\s#]*$/;

/**
 * 024-blog (research R6, data-model.md) — an old address on a domain and the
 * address it now leads to (permanent redirect). Written when an article's
 * address changes and by the WordPress import; editable by hand. The renderer
 * reads it only when no page or article answers at `from`.
 */
export const Redirects: CollectionConfig = {
  slug: "redirects",
  labels: { singular: { fr: "Redirection", en: "Redirect" }, plural: { fr: "Redirections", en: "Redirects" } },
  admin: {
    group: { fr: "Blog", en: "Blog" },
    useAsTitle: "from",
    defaultColumns: ["from", "to", "source", "domain"],
    listSearchableFields: ["from", "to"],
  },
  access: {
    read: isStaffOrService,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
  },
  indexes: [{ fields: ["domain", "from"], unique: true }],
  hooks: {
    afterChange: [
      ({ doc, previousDoc, context }) => {
        // The WordPress import creates drafts only; « Publish all » revalidates once.
        if (context?.skipRevalidate) return doc;
        const tags = new Set<string>();
        for (const d of [idOf(doc.domain), idOf(previousDoc?.domain)]) if (d) tags.add(`domain:${d}`);
        if (tags.size) void revalidateTags({ reason: "blog-changed", tags: [...tags] });
        return doc;
      },
    ],
    afterDelete: [
      ({ doc }) => {
        const d = idOf(doc.domain);
        if (d) void revalidateTags({ reason: "blog-changed", tags: [`domain:${d}`] });
        return doc;
      },
    ],
  },
  fields: [
    { name: "domain", type: "relationship", label: { fr: "Domaine", en: "Domain" }, relationTo: "domains", required: true, index: true },
    {
      name: "from",
      label: { fr: "Ancienne adresse", en: "Old address" },
      type: "text",
      required: true,
      admin: { description: { fr: "Chemin commençant par /, ou lien WordPress /?p=123.", en: "Path starting with /, or a WordPress link /?p=123." } },
      validate: (value: unknown) => (typeof value === "string" && FROM_RE.test(value) ? true : "Chemin commençant par / (ou /?p=123)."),
    },
    {
      name: "to",
      label: { fr: "Nouvelle adresse", en: "New address" },
      type: "text",
      required: true,
      validate: (value: unknown) => (typeof value === "string" && TO_RE.test(value) ? true : "Chemin commençant par /."),
    },
    {
      name: "source",
      type: "select",
      label: { fr: "Source", en: "Source" },
      required: true,
      defaultValue: "manual",
      options: [
        { label: { fr: "Article déplacé", en: "Article moved" }, value: "article" },
        { label: { fr: "Catégorie", en: "Category" }, value: "category" },
        { label: { fr: "Import", en: "Import" }, value: "import" },
        { label: { fr: "Manuelle", en: "Manual" }, value: "manual" },
      ],
      admin: { position: "sidebar" },
    },
  ],
};
