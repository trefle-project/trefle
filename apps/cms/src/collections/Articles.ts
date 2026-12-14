import type { CollectionConfig } from "payload";

import { isAdminOrEditor, publishedOnly } from "../access";
import { articleBodyEditor } from "../fields/article-body";
import { articleBeforeChange, articleRedirectOnMove, articleRedirectsOnDelete, articleRevalidate, articleRevalidateOnDelete } from "../hooks/articles";
import { discardPendingOnDelete, discardPendingOnUnpublish } from "../hooks/mcp-pending-target";
import { SLUG_RE } from "../lib/blog/path";
import { mcpLastChangeField, mcpNoticeField } from "../mcp/last-change";

/**
 * 024-blog (data-model.md) — a dated article of one domain's blog, public at
 * `/YYYY/MM/DD/<slug>` once published and its date has come. Visitors only
 * ever see `status = published AND publishedAt <= now` (the renderer's
 * queries); the service account reads published ones only.
 */
export const Articles: CollectionConfig = {
  slug: "articles",
  labels: { singular: { fr: "Article", en: "Article" }, plural: { fr: "Articles", en: "Articles" } },
  lockDocuments: { duration: 300 },
  admin: {
    group: { fr: "Blog", en: "Blog" },
    useAsTitle: "title",
    defaultColumns: ["title", "domain", "category", "status", "publishedAt"],
    listSearchableFields: ["title", "path"],
  },
  access: {
    read: publishedOnly,
    create: isAdminOrEditor,
    update: isAdminOrEditor,
    delete: isAdminOrEditor,
  },
  indexes: [
    { fields: ["domain", "path"], unique: true },
    { fields: ["domain", "status", "publishedAt"] },
    { fields: ["domain", "category", "status", "publishedAt"] },
  ],
  hooks: {
    beforeChange: [articleBeforeChange],
    afterChange: [articleRedirectOnMove, articleRevalidate, discardPendingOnUnpublish("articles")],
    beforeDelete: [discardPendingOnDelete("articles")],
    afterDelete: [articleRedirectsOnDelete, articleRevalidateOnDelete],
  },
  fields: [
    { name: "title", label: { fr: "Titre", en: "Title" }, type: "text", required: true },
    { name: "body", label: { fr: "Texte", en: "Text" }, type: "richText", editor: articleBodyEditor },
    // Payload's default text limit (40 000 characters) is too small for a long article.
    { name: "bodyHtml", type: "textarea", maxLength: 2_000_000, admin: { hidden: true } },
    {
      name: "excerpt",
      label: { fr: "Résumé", en: "Excerpt" },
      type: "textarea",
      admin: { description: { fr: "Affiché dans les listes et le flux. Vide : le début du texte.", en: "Shown in lists and in the feed. Empty: the start of the text." } },
    },
    { name: "featuredImage", label: { fr: "Image à la une", en: "Featured image" }, type: "upload", relationTo: "media" },
    {
      name: "archivedComments",
      label: { fr: "Commentaires (archive)", en: "Comments (archive)" },
      type: "array",
      admin: {
        description: {
          fr: "Commentaires repris de l'ancien site, affichés en lecture seule. Supprimez une ligne pour retirer un commentaire.",
          en: "Comments taken over from the old site, shown read-only. Delete a row to remove a comment.",
        },
        condition: (data) => Array.isArray(data?.archivedComments) && data.archivedComments.length > 0,
      },
      fields: [
        { name: "authorName", label: { fr: "Auteur", en: "Author" }, type: "text", required: true, admin: { readOnly: true } },
        { name: "date", type: "date", label: { fr: "Date", en: "Date" }, required: true, admin: { readOnly: true } },
        { name: "text", label: { fr: "Texte", en: "Text" }, type: "textarea", required: true, admin: { readOnly: true } },
      ],
    },
    {
      name: "seo",
      type: "group",
      label: { fr: "SEO", en: "SEO" },
      fields: [
        { name: "metaTitle", type: "text", label: { fr: "Titre SEO", en: "Meta Title" } },
        { name: "metaDescription", type: "textarea", label: { fr: "Description SEO", en: "Meta Description" } },
      ],
    },
    // --- Sidebar -------------------------------------------------------------
    { name: "domain", type: "relationship", label: { fr: "Domaine", en: "Domain" }, relationTo: "domains", required: true, index: true, admin: { position: "sidebar" } },
    {
      name: "status",
      type: "select",
      label: { fr: "Statut", en: "Status" },
      required: true,
      defaultValue: "draft",
      options: [
        { label: { fr: "Brouillon", en: "Draft" }, value: "draft" },
        { label: { fr: "Publié", en: "Published" }, value: "published" },
      ],
      admin: { position: "sidebar" },
    },
    {
      name: "publishedAt",
      label: { fr: "Date de publication", en: "Publication date" },
      type: "date",
      admin: {
        position: "sidebar",
        date: { pickerAppearance: "dayAndTime" },
        description: { fr: "Peut être passée. Vide à la publication : maintenant.", en: "May be in the past. Empty when publishing: now." },
      },
    },
    {
      name: "category",
      label: { fr: "Catégorie", en: "Category" },
      type: "relationship",
      relationTo: "categories",
      required: true,
      filterOptions: ({ siblingData }) => {
        const d = (siblingData as { domain?: unknown })?.domain;
        const id = d && typeof d === "object" ? (d as { id?: unknown }).id : d;
        return id ? { domain: { equals: id } } : true;
      },
      admin: { position: "sidebar" },
    },
    {
      name: "slug",
      label: { fr: "Adresse", en: "Slug" },
      type: "text",
      admin: {
        position: "sidebar",
        description: { fr: "Vide : tirée du titre. L'article est publié à /AAAA/MM/JJ/<adresse>.", en: "Empty: taken from the title. The article is published at /YYYY/MM/DD/<slug>." },
      },
      validate: (value: unknown) => (value == null || value === "" || (typeof value === "string" && SLUG_RE.test(value)) ? true : "Lettres minuscules, chiffres et tirets uniquement."),
    },
    {
      name: "path",
      label: { fr: "Adresse publique", en: "Public address" },
      type: "text",
      index: true,
      admin: { position: "sidebar", readOnly: true },
    },
    { name: "authorName", label: { fr: "Auteur", en: "Author" }, type: "text", admin: { position: "sidebar" } },
    { name: "language", type: "relationship", label: { fr: "Langue", en: "Language" }, relationTo: "languages", filterOptions: { isActive: { equals: true } }, admin: { position: "sidebar" } },
    {
      name: "format",
      type: "select",
      label: { fr: "Format", en: "Format" },
      defaultValue: "standard",
      options: [
        { label: { fr: "Standard", en: "Standard" }, value: "standard" },
        { label: { fr: "Lien", en: "Link" }, value: "link" },
        { label: { fr: "Image", en: "Image" }, value: "image" },
        { label: { fr: "Vidéo", en: "Video" }, value: "video" },
        { label: { fr: "Son", en: "Audio" }, value: "audio" },
      ],
      admin: { position: "sidebar" },
    },
    {
      name: "blogImport",
      label: { fr: "Import", en: "Import" },
      type: "relationship",
      relationTo: "blog-imports",
      admin: { position: "sidebar", readOnly: true, condition: (data) => Boolean(data?.blogImport) },
    },
    {
      // Set by the WordPress import; `(domain, origin.externalId)` identifies an
      // item on re-import. (Not `id`: Payload reserves it, a query on `origin.id` fails.)
      name: "origin",
      type: "group",
      label: { fr: "Origine", en: "Origin" },
      admin: { position: "sidebar", readOnly: true, condition: (data) => Boolean(data?.origin?.externalId) },
      fields: [
        { name: "system", type: "text", label: { fr: "Système", en: "System" } },
        { name: "externalId", type: "text", label: { fr: "Identifiant externe", en: "External Id" }, index: true },
        { name: "url", type: "text", label: { fr: "URL", en: "URL" } },
      ],
    },
    // 026-mcp-draft-writes (FR-022)
    mcpLastChangeField,
    mcpNoticeField,
  ],
};
