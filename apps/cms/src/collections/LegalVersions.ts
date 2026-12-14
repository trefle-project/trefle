import type { CollectionConfig } from "payload";

import { isAdminOrEditor } from "../access";

/**
 * 021-legal-pages (data-model.md, research R5) — every version of a domain's
 * privacy policy or legal notice, as published: written by the legal page
 * builder the first time it produces a version, then never changed. Read-only
 * proof of what a visitor was given (a consent record's version leads here);
 * never served online, never purged.
 */
export const LegalVersions: CollectionConfig = {
  slug: "legal-versions",
  labels: { singular: { fr: "Page légale", en: "Legal Page" }, plural: { fr: "Pages légales", en: "Legal Pages" } },
  admin: {
    group: { fr: "Contenus", en: "Contents" },
    useAsTitle: "version",
    listSearchableFields: ["hostname", "version"],
    defaultColumns: ["hostname", "kind", "language", "version", "createdAt"],
    description: { fr: "Archive en lecture seule : chaque version de la politique de confidentialité et des mentions légales, telle que publiée.", en: "Read-only archive: every version of the privacy policy and the legal notice, as published." },
  },
  access: {
    read: isAdminOrEditor,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  indexes: [{ fields: ["domain", "kind", "language", "version"], unique: true }],
  fields: [
    // Not required: the archive outlives a deleted domain (its host name stays).
    { name: "domain", type: "relationship", label: { fr: "Domaine", en: "Domain" }, relationTo: "domains" },
    { name: "hostname", type: "text", label: { fr: "Nom d'hôte", en: "Hostname" }, required: true },
    {
      name: "kind",
      type: "select",
      label: { fr: "Type", en: "Kind" },
      required: true,
      options: [
        { label: { fr: "Politique de confidentialité", en: "Privacy policy" }, value: "privacy" },
        { label: { fr: "Mentions légales", en: "Legal notice" }, value: "notice" },
      ],
    },
    { name: "language", type: "text", label: { fr: "Langue", en: "Language" }, required: true },
    { name: "version", type: "text", label: { fr: "Version", en: "Version" }, required: true, index: true },
    { name: "html", label: { fr: "Texte publié (HTML)", en: "Published text (HTML)" }, type: "textarea", required: true },
  ],
};
