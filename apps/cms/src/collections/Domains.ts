import type { CollectionConfig } from "payload";

import { isAdmin, isStaffOrService } from "../access";
import { domainFontUsageEndpoint } from "../endpoints/domainFontUsage";
import { domainFontsBeforeChange } from "../hooks/domains-fonts";
import { normalizeGtmContainerId, validateGtmContainerId } from "../hooks/domains-gtm-validate";
import { FONT_WEIGHTS } from "../lib/fonts";
import { revalidateTags } from "../hooks/revalidate";
import { sameInBoth } from "../i18n";
import { DEFAULT_ZONE, isValidZone } from "../lib/admin-time";

const HOSTNAME_RE = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?:\.(?!-)[a-z0-9-]{1,63})*$/;

/**
 * A host the renderer serves pages for (FR-006a). One shared workspace —
 * a domain is routing/presentation only, NOT a tenant boundary.
 * Register/edit: Administrator. Assign a page to a domain: any member.
 */
export const Domains: CollectionConfig = {
  slug: "domains",
  labels: { singular: { fr: "Domaine", en: "Domain" }, plural: { fr: "Domaines", en: "Domains" } },
  admin: {
    group: { fr: "Contenus", en: "Contents" },
    useAsTitle: "hostname",
    listSearchableFields: ["hostname", "label"],
    defaultColumns: ["hostname", "isActive", "label", "legalStatus"],
    components: {
      edit: {
        // 015-penpot-site-import — « Importer un site Penpot » for this (saved, active) domain.
        beforeDocumentControls: [{ path: "@/components/SiteImportButton#default", clientProps: { forDomain: true } }],
      },
    },
  },
  access: {
    read: isStaffOrService,
    create: isAdmin,
    update: isAdmin,
    delete: isAdmin,
  },
  endpoints: [domainFontUsageEndpoint],
  hooks: {
    beforeChange: [domainFontsBeforeChange],
    afterChange: [
      ({ doc }) => {
        void revalidateTags({
          reason: "domain-changed",
          tags: [`domain:${doc.id}`, `domain:host:${String(doc.hostname).toLowerCase()}`, "page-list"],
        });
      },
    ],
    afterDelete: [
      ({ doc }) => {
        void revalidateTags({
          reason: "domain-deleted",
          tags: [`domain:${doc.id}`, `domain:host:${String(doc.hostname).toLowerCase()}`, "page-list"],
        });
      },
    ],
  },
  fields: [
    {
      name: "hostname",
      type: "text",
      label: { fr: "Nom d'hôte", en: "Hostname" },
      required: true,
      unique: true,
      index: true,
      hooks: { beforeValidate: [({ value }) => (typeof value === "string" ? value.trim().toLowerCase() : value)] },
      validate: (value: unknown) =>
        typeof value === "string" && HOSTNAME_RE.test(value)
          ? true
          : "Enter a bare hostname, lowercase, no scheme or path (e.g. promo.example.com or site.localhost).",
    },
    { name: "isActive", type: "checkbox", label: { fr: "Actif", en: "Is Active" }, defaultValue: true, admin: { description: { fr: "Inactif ⇒ le site répond « page introuvable » pour ce nom d'hôte.", en: "Inactive ⇒ the renderer returns not-found for this host." } } },
    { name: "label", type: "text", label: { fr: "Libellé", en: "Label" }, admin: { description: { fr: "Nom affiché dans l'admin.", en: "Admin-facing name." } } },
    {
      // 005-content-language-tagging, FR-006 — optional; pre-fills a new
      // page's `language` in the creation wizard when this domain is
      // chosen there. No effect on pages that already exist.
      name: "defaultLanguage",
      type: "relationship",
      label: { fr: "Langue par défaut", en: "Default Language" },
      relationTo: "languages",
      filterOptions: { isActive: { equals: true } },
      admin: { description: { fr: "Langue proposée par défaut pour une nouvelle page de ce domaine.", en: "Pre-fills the language of a new page created under this domain." } },
    },
    {
      // 006-double-optin-email, FR-006/FR-007 — optional; used as the
      // `From` for the opt-in confirmation email sent for pages on this
      // domain. Unset ⇒ leadIntakeEndpoint falls back to the platform's
      // default sender (SMTP_FROM) — no error, no admin action required.
      name: "senderName",
      type: "text",
      label: { fr: "Nom de l'expéditeur", en: "Sender Name" },
      admin: { description: { fr: "Nom d'expéditeur affiché, ex. « Trefle ». Facultatif.", en: "Outgoing email display name, e.g. \"Trefle\". Optional." } },
    },
    {
      name: "senderEmail",
      type: "email",
      label: { fr: "E-mail de l'expéditeur", en: "Sender Email" },
      admin: { description: { fr: "Adresse d'envoi des e-mails de confirmation (opt-in) de ce domaine. Facultatif — sinon l'adresse par défaut de la plateforme.", en: "Outgoing email address for this domain's opt-in confirmation emails. Optional — falls back to the platform default." } },
    },
    {
      name: "branding",
      type: "group",
      label: { fr: "Identité visuelle", en: "Branding" },
      fields: [
        { name: "faviconUrl", type: "text", label: { fr: "URL du favicon", en: "Favicon URL" } },
        { name: "defaultOgImage", type: "relationship", label: { fr: "Image de partage par défaut", en: "Default OG Image" }, relationTo: "media" },
        { name: "themeTokens", type: "json", label: { fr: "Jetons de thème", en: "Theme Tokens" } },
      ],
    },
    { name: "notFoundPagePath", type: "text", label: { fr: "Chemin de la page introuvable (404)", en: "Not Found Page Path" }, admin: { description: { fr: "Facultatif : chemin de la page affichée quand une adresse de ce domaine n'existe pas.", en: "Optional path to serve for unmatched paths on this host." } } },
    {
      // 007-gtm-tagging, FR-001/FR-002/FR-012 — per-domain, optional. Empty
      // ⇒ the renderer loads no GTM snippet for this domain, no error.
      name: "gtmContainerId",
      type: "text",
      label: { fr: "Identifiant du conteneur GTM", en: "GTM Container Id" },
      admin: { description: { fr: "Identifiant du conteneur Google Tag Manager (ex. GTM-ABC1234). Vide ⇒ pas de GTM sur les pages de ce domaine.", en: "Google Tag Manager container id (e.g. GTM-ABC1234). Empty ⇒ no GTM snippet on this domain's pages." } },
      hooks: { beforeValidate: [({ value }) => normalizeGtmContainerId(value)] },
      validate: (value: unknown) => validateGtmContainerId(value),
    },
    {
      // 007-gtm-tagging, FR-005 — independent of gtmContainerId: an operator
      // can run a container with the banner off, or show the banner with no
      // container configured yet. Defaults to the safer (shown) state.
      name: "consentBannerEnabled",
      type: "checkbox",
      label: { fr: "Bandeau de consentement", en: "Consent Banner Enabled" },
      defaultValue: true,
      admin: { description: { fr: "Afficher le bandeau de consentement aux cookies sur ce domaine. Indépendant de l'identifiant GTM ci-dessus.", en: "Show the cookie-consent banner on this domain. Independent of the GTM container id above." } },
    },
    {
      // 015-penpot-site-import, User Story 4 (FR-024–FR-028) — Google Fonts
      // families every page of this domain can use. Saved files live in the
      // `fonts` collection; the renderer writes their @font-face rules and
      // the editor offers the families. Admin-only like the rest of the
      // domain; a Penpot import may add rows (never removes or changes one).
      name: "fonts",
      label: { fr: "Polices du domaine", en: "Domain fonts" },
      type: "array",
      labels: { singular: { fr: "Police", en: "Font" }, plural: { fr: "Polices", en: "Fonts" } },
      admin: {
        description:
          { fr: "Polices Google Fonts utilisables sur toutes les pages de ce domaine. Trefle les télécharge une fois et les sert lui-même (aucune requête vers Google depuis les pages).", en: "Google Fonts usable on every page of this domain. Trefle downloads them once and serves them itself (no request to Google from the pages)." },
        components: { RowLabel: "@/components/DomainFontRow.client#default" },
      },
      fields: [
        { name: "family", label: { fr: "Famille", en: "Family" }, type: "text", required: true, admin: { description: { fr: "Nom exact sur Google Fonts, ex. « Inter Tight », « EB Garamond ».", en: "Exact name on Google Fonts, e.g. “Inter Tight”, “EB Garamond”." } } },
        {
          name: "weights",
          label: { fr: "Graisses", en: "Weights" },
          type: "select",
          hasMany: true,
          required: true,
          defaultValue: ["400", "700"],
          options: FONT_WEIGHTS.map((w) => ({ label: sameInBoth(String(w)), value: String(w) })),
        },
        { name: "italic", label: { fr: "Aussi en italique", en: "Also in italic" }, type: "checkbox", defaultValue: false },
        { name: "files", type: "relationship", relationTo: "fonts", hasMany: true, admin: { hidden: true, readOnly: true } },
      ],
    },
    // 021-legal-pages (US4) — completeness of the domain's legal pages: banner
    // on the edit view, « Pages légales » column in the list.
    {
      name: "legalStatus",
      label: { fr: "Pages légales", en: "Legal pages" },
      type: "ui",
      admin: {
        components: {
          Field: "@/components/LegalCompleteness#DomainLegalStatus",
          Cell: "@/components/LegalCompleteness#DomainLegalStatusCell",
        },
      },
    },
    // 021-legal-pages (data-model.md) — the domain's owner: controller of its
    // leads and publisher of the site, named in its legal pages.
    {
      name: "owner",
      label: { fr: "Propriétaire du domaine", en: "Domain owner" },
      type: "group",
      admin: { description: { fr: "Responsable du traitement des leads et éditeur du site. Apparaît dans la politique de confidentialité et les mentions légales du domaine.", en: "Controller of the leads' data and publisher of the site. Appears in the domain's privacy policy and legal notice." } },
      fields: [
        { name: "name", label: { fr: "Raison sociale ou nom", en: "Company or person name" }, type: "text" },
        { name: "legalForm", label: { fr: "Forme juridique et capital", en: "Legal form and share capital" }, type: "text" },
        { name: "registration", label: { fr: "Immatriculation (RCS, SIREN…)", en: "Registration (RCS, SIREN…)" }, type: "text" },
        { name: "address", label: { fr: "Adresse", en: "Address" }, type: "textarea" },
        { name: "email", label: { fr: "E-mail pour les demandes sur les données personnelles", en: "Email for personal data requests" }, type: "email" },
        { name: "director", label: { fr: "Directeur de la publication", en: "Publication director" }, type: "text" },
      ],
    },
    {
      name: "ownPrivacyPolicyUrl",
      label: { fr: "Politique de confidentialité propre (adresse)", en: "Own privacy policy (address)" },
      type: "text",
      admin: { description: { fr: "Si le propriétaire publie sa propre politique ailleurs : les liens y mènent et /privacy y redirige.", en: "If the owner publishes their own policy elsewhere: links lead there and /privacy redirects to it." } },
    },
    {
      name: "ownLegalNoticeUrl",
      label: { fr: "Mentions légales propres (adresse)", en: "Own legal notice (address)" },
      type: "text",
      admin: { description: { fr: "Si le propriétaire publie ses propres mentions légales ailleurs : les liens y mènent et /legal-notice y redirige.", en: "If the owner publishes their own legal notice elsewhere: links lead there and /legal-notice redirects to it." } },
    },
    {
      name: "legalExtras",
      label: { fr: "Paragraphes propres au domaine", en: "Domain-specific paragraphs" },
      type: "array",
      admin: { description: { fr: "Un paragraphe par langue ajouté à la place de {{extra}} dans la politique et dans les mentions légales (par exemple un autre prestataire du propriétaire).", en: "One paragraph per language, added in place of {{extra}} in the policy and in the legal notice (for example another provider of the owner)." } },
      fields: [
        { name: "language", type: "relationship", label: { fr: "Langue", en: "Language" }, relationTo: "languages", required: true, filterOptions: { isActive: { equals: true } } },
        { name: "privacyParagraph", label: { fr: "Politique de confidentialité", en: "Privacy policy" }, type: "richText" },
        { name: "noticeParagraph", label: { fr: "Mentions légales", en: "Legal notice" }, type: "richText" },
      ],
    },
    {
      // 024-blog (data-model.md) — one blog per domain, off by default: with
      // `enabled` off none of the blog's public addresses exist.
      name: "blog",
      label: sameInBoth("Blog"),
      type: "group",
      admin: {
        description: {
          fr: "Articles datés, listés du plus récent au plus ancien, avec catégories et flux RSS.",
          en: "Dated articles, listed newest first, with categories and an RSS feed.",
        },
      },
      fields: [
        {
          name: "enabled",
          label: { fr: "Blog activé", en: "Blog enabled" },
          type: "checkbox",
          defaultValue: false,
          admin: {
            description: {
              fr: "Désactivé : les adresses du blog n'existent plus, aucun article n'est supprimé.",
              en: "Off: the blog's addresses no longer exist; no article is deleted.",
            },
          },
        },
        {
          // Pages whose path a blog address would use: the page wins (spec, Edge Cases).
          name: "pathConflicts",
          type: "ui",
          admin: { components: { Field: "@/components/BlogPathConflicts#default" } },
        },
        {
          name: "title",
          label: { fr: "Titre du blog", en: "Blog title" },
          type: "text",
          admin: { description: { fr: "Affiché en tête du blog et dans le flux. Par défaut : le nom du domaine.", en: "Shown at the top of the blog and in the feed. Default: the domain's label." } },
        },
        {
          name: "tagline",
          label: { fr: "Sous-titre", en: "Tagline" },
          type: "text",
        },
        {
          name: "pageSize",
          label: { fr: "Articles par page", en: "Articles per page" },
          type: "number",
          min: 1,
          max: 50,
          defaultValue: 10,
        },
        {
          name: "timeZone",
          label: { fr: "Fuseau horaire des dates", en: "Time zone of dates" },
          type: "text",
          defaultValue: DEFAULT_ZONE,
          validate: (value: unknown) => (value == null || value === "" || isValidZone(value) ? true : "Fuseau horaire inconnu."),
          admin: {
            description: {
              fr: "Le jour d'un article (et donc son adresse /AAAA/MM/JJ/…) est pris dans ce fuseau.",
              en: "An article's day (and so its /YYYY/MM/DD/… address) is taken in this time zone.",
            },
            components: { Field: "@/components/TimezoneSelect.client#default" },
          },
        },
        {
          // 024-blog, style — iteration 1 has no editor-made layout; the logo
          // and a CSS stored once here restyle the built-in frame on every
          // blog page (docs/blog.md « Blog style »).
          name: "logo",
          label: { fr: "Logo du blog", en: "Blog logo" },
          type: "upload",
          relationTo: "media",
          filterOptions: { mimeType: { contains: "image" } },
          admin: {
            description: {
              fr: "Affiché en tête du blog à la place du titre (le titre reste le texte alternatif).",
              en: "Shown at the top of the blog instead of the title (the title stays its alternative text).",
            },
          },
        },
        {
          name: "css",
          label: { fr: "CSS du blog", en: "Blog CSS" },
          type: "code",
          admin: {
            language: "css",
            description: {
              fr: "Ajouté à chaque page du blog, après le style de base. Classes disponibles : voir le guide du blog. Pour une image de fond, collez l'adresse d'une image de la médiathèque.",
              en: "Added to every blog page, after the base style. Available classes: see the blog guide. For a background image, paste the address of a media library image.",
            },
          },
        },
      ],
    },
  ],
};
