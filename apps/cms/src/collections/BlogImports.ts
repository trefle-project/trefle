import type { CollectionConfig } from "payload";
import { embedFromUrl } from "@trefle/shared";

import { isAdmin } from "../access";
import { blogImportAnalyseEndpoint, blogImportCancelEndpoint, blogImportPublishAllEndpoint, blogImportStartEndpoint } from "../endpoints/blogImports";

/**
 * 024-blog (data-model.md, contracts/wordpress-import.md) — one import of a
 * WordPress export into a domain's blog. Flow: create (domain) → upload the
 * export (analysis fills `videoReplacements`) → give the VideoPress videos
 * their new address → start → read the report → publish all.
 *
 * The export itself is kept in `source` until the import ends; no API caller
 * can read it (it holds commenters' e-mails), only the job.
 */
export const BlogImports: CollectionConfig = {
  slug: "blog-imports",
  labels: { singular: { fr: "Import WordPress", en: "WordPress import" }, plural: { fr: "Imports WordPress", en: "WordPress imports" } },
  admin: {
    group: { fr: "Blog", en: "Blog" },
    useAsTitle: "fileName",
    defaultColumns: ["fileName", "domain", "status", "createdAt"],
  },
  access: { read: isAdmin, create: isAdmin, update: isAdmin, delete: isAdmin },
  endpoints: [blogImportAnalyseEndpoint, blogImportStartEndpoint, blogImportCancelEndpoint, blogImportPublishAllEndpoint],
  fields: [
    {
      name: "panel",
      type: "ui",
      admin: { components: { Field: "@/components/BlogImportPanel.client#default" } },
    },
    {
      name: "domain",
      type: "relationship",
      label: { fr: "Domaine", en: "Domain" },
      relationTo: "domains",
      required: true,
      admin: {
        description: { fr: "Le blog de ce domaine doit être activé (Domaines → Blog).", en: "This domain's blog must be enabled (Domains → Blog)." },
        readOnly: false,
      },
    },
    {
      name: "status",
      type: "select",
      label: { fr: "Statut", en: "Status" },
      required: true,
      defaultValue: "new",
      options: [
        { label: { fr: "En attente du fichier", en: "Waiting for the file" }, value: "new" },
        { label: { fr: "Fichier analysé", en: "File analysed" }, value: "analysed" },
        { label: { fr: "En file d'attente", en: "Queued" }, value: "queued" },
        { label: { fr: "En cours", en: "Running" }, value: "running" },
        { label: { fr: "Terminé", en: "Done" }, value: "done" },
        { label: { fr: "Échec", en: "Failed" }, value: "failed" },
        { label: { fr: "Annulé", en: "Cancelled" }, value: "cancelled" },
      ],
      access: { update: () => false },
      admin: { position: "sidebar", readOnly: true },
    },
    { name: "fileName", label: { fr: "Fichier", en: "File" }, type: "text", access: { update: () => false }, admin: { position: "sidebar", readOnly: true } },
    {
      name: "summary",
      type: "json",
      access: { update: () => false },
      admin: { hidden: true },
    },
    {
      name: "videoReplacements",
      label: { fr: "Vidéos VideoPress", en: "VideoPress videos" },
      type: "array",
      admin: {
        description: {
          fr: "Vidéos hébergées par WordPress.com : elles disparaissent avec le site. Collez pour chacune sa nouvelle adresse (YouTube, Vimeo, Dailymotion) ; vide : l'article indiquera « Vidéo indisponible ».",
          en: "Videos hosted by WordPress.com: they disappear with the site. Paste each one's new address (YouTube, Vimeo, Dailymotion); empty: the article will say « Video unavailable ».",
        },
        condition: (data) => Array.isArray(data?.videoReplacements) && data.videoReplacements.length > 0,
      },
      fields: [
        { name: "guid", type: "text", label: { fr: "GUID", en: "GUID" }, required: true, admin: { readOnly: true, width: "15%" } },
        { name: "postTitle", label: { fr: "Article", en: "Article" }, type: "text", admin: { readOnly: true, width: "35%" } },
        { name: "postDate", label: { fr: "Date", en: "Date" }, type: "date", admin: { readOnly: true, width: "15%" } },
        {
          name: "url",
          label: { fr: "Nouvelle adresse", en: "New address" },
          type: "text",
          admin: { width: "35%" },
          validate: (value: unknown) =>
            value == null || value === "" || (typeof value === "string" && embedFromUrl(value)) ? true : "Adresse YouTube, Vimeo ou Dailymotion attendue.",
        },
      ],
    },
    {
      name: "cancelRequested",
      type: "checkbox",
      defaultValue: false,
      access: { update: () => false },
      admin: { hidden: true },
    },
    { name: "report", type: "json", access: { update: () => false }, admin: { hidden: true } },
    { name: "startedAt", type: "date", label: { fr: "Démarré le", en: "Started At" }, access: { update: () => false }, admin: { position: "sidebar", readOnly: true } },
    { name: "finishedAt", type: "date", label: { fr: "Terminé le", en: "Finished At" }, access: { update: () => false }, admin: { position: "sidebar", readOnly: true } },
    {
      // The WXR text, from upload to the end of the import. Never readable or
      // writable through the API (commenters' e-mails are in it): the analyse
      // endpoint and the job use the local API with overrideAccess.
      name: "source",
      type: "textarea",
      // Payload's default text limit is 40 000 characters; an export is up to 20 MB.
      maxLength: 20 * 1024 * 1024,
      access: { read: () => false, create: () => false, update: () => false },
      admin: { hidden: true },
    },
  ],
};
