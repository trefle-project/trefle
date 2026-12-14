import type { CollectionConfig } from "payload";
import { APIError } from "payload";

import { isAdminOrEditor, isStaffOrService } from "../access";
import { revalidateTags } from "../hooks/revalidate";
import { SLUG_RE, slugify } from "../lib/blog/path";

const idOf = (v: unknown): string | undefined =>
  v == null ? undefined : typeof v === "object" ? String((v as { id?: unknown }).id) : String(v);

/**
 * 024-blog (data-model.md) — a group of articles within one domain's blog;
 * its list is at `/category/<slug>`. A category that still has articles
 * cannot be deleted (move them first).
 */
export const Categories: CollectionConfig = {
  slug: "categories",
  labels: { singular: { fr: "Catégorie", en: "Category" }, plural: { fr: "Catégories", en: "Categories" } },
  admin: {
    group: { fr: "Blog", en: "Blog" },
    useAsTitle: "name",
    defaultColumns: ["name", "slug", "domain"],
    listSearchableFields: ["name", "slug"],
  },
  access: {
    read: isStaffOrService,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
  },
  indexes: [{ fields: ["domain", "slug"], unique: true }],
  hooks: {
    beforeValidate: [
      ({ data }) => {
        if (data && (!data.slug || String(data.slug).trim() === "") && typeof data.name === "string") data.slug = slugify(data.name);
        return data;
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const { totalDocs } = await req.payload.count({ collection: "articles", where: { category: { equals: id } }, overrideAccess: true, req });
        if (totalDocs > 0) {
          const fr = req.i18n?.language === "fr";
          throw new APIError(
            fr
              ? `Cette catégorie contient ${totalDocs} article(s) : changez-leur de catégorie avant de la supprimer.`
              : `This category has ${totalDocs} article(s): move them to another category before deleting it.`,
            400,
            undefined,
            true,
          );
        }
      },
    ],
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
    { name: "domain", type: "relationship", label: { fr: "Domaine", en: "Domain" }, relationTo: "domains", required: true, index: true, admin: { position: "sidebar" } },
    { name: "name", label: { fr: "Nom", en: "Name" }, type: "text", required: true },
    {
      name: "slug",
      label: { fr: "Adresse", en: "Slug" },
      type: "text",
      required: true,
      admin: {
        position: "sidebar",
        description: { fr: "Lettres minuscules, chiffres et tirets ; la liste est à /category/<adresse>. Vide : tirée du nom.", en: "Lowercase letters, digits and dashes; the list is at /category/<slug>. Empty: taken from the name." },
      },
      validate: (value: unknown) =>
        typeof value === "string" && SLUG_RE.test(value) ? true : "Lettres minuscules, chiffres et tirets uniquement (ex. : photo, liens-utiles).",
    },
    { name: "description", type: "textarea", label: { fr: "Description", en: "Description" } },
    {
      // The order of this category's list (/category/<slug>); the blog home stays newest first.
      name: "articleOrder",
      label: { fr: "Ordre des articles", en: "Article order" },
      type: "select",
      // Not required: an empty value (categories created before this field) means newest first.
      defaultValue: "newest",
      options: [
        { value: "newest", label: { fr: "Du plus récent au plus ancien", en: "Newest first" } },
        { value: "oldest", label: { fr: "Du plus ancien au plus récent", en: "Oldest first" } },
      ],
      admin: {
        position: "sidebar",
        description: { fr: "Ordre de la liste de cette catégorie. L'accueil du blog reste du plus récent au plus ancien.", en: "Order of this category's list. The blog home stays newest first." },
      },
    },
    {
      // Set by the WordPress import (contracts/wordpress-import.md).
      name: "origin",
      type: "group",
      label: { fr: "Origine", en: "Origin" },
      admin: { condition: (data) => Boolean(data?.origin?.externalId), readOnly: true },
      fields: [
        { name: "system", type: "text", label: { fr: "Système", en: "System" } },
        { name: "externalId", type: "text", label: { fr: "Identifiant externe", en: "External Id" } },
      ],
    },
  ],
};
