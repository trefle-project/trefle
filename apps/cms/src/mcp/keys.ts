import type { CollectionConfig, Field, Validate, Where } from "payload";

import { adminFieldOnly, isAdmin } from "../access";
import { sameInBoth } from "../i18n";
import { closeWindowsOnKeyDelete, closeWindowsOnKeyOff } from "../hooks/mcp-window-close";
import { keyCreatedActivity, keyRevokedActivity } from "./key-activity";
import { isMcpEnabled } from "./switch";

export { MCP_KEYS_SLUG } from "../access/mcp";

type Text = { fr: string; en: string };

/** Default and longest validity of a key, in days (FR-004). */
export const KEY_DEFAULT_DAYS = 30;
export const KEY_MAX_DAYS = 90;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Names shown in the key's capability checkboxes, by the group name the plugin
 * gives each collection (its slug in camelCase). A collection missing here
 * keeps its English slug in both languages (see `translate` below).
 */
const CAPABILITY_NAMES: Record<string, Text> = {
  domains: { fr: "Domaines", en: "Domains" },
  redirects: { fr: "Redirections", en: "Redirects" },
  languages: { fr: "Langues", en: "Languages" },
  categories: { fr: "Catégories", en: "Categories" },
  fonts: { fr: "Polices", en: "Fonts" },
  optInEmails: { fr: "E-mails de conf.", en: "Conf. emails" },
  media: { fr: "Médias", en: "Media" },
};

const FIELD_TEXTS: Record<string, { label: Text; description?: Text }> = {
  user: {
    label: { fr: "Membre", en: "Member" },
    description: {
      fr: "L'assistant lit (et, pendant une fenêtre, écrit) avec les droits de ce membre. Ne peut plus être changé après la création.",
      en: "The assistant reads (and, during a window, writes) with this member's rights. Cannot be changed after creation.",
    },
  },
  label: {
    label: { fr: "Nom", en: "Label" },
    description: { fr: "Pour reconnaître la clé, par ex. « Claude Code — MacBook ».", en: "To recognise the key, e.g. « Claude Code — MacBook »." },
  },
  description: {
    label: { fr: "Usage", en: "Purpose" },
    description: { fr: "Facultatif : à quoi sert cette clé.", en: "Optional: what this key is for." },
  },
};

/** Labels of the custom tools' checkboxes (the plugin names them in camelCase). */
const TOOL_LABELS: Record<string, Text> = {
  trefleListPages: { fr: "Lister les pages", en: "List pages" },
  trefleGetPage: { fr: "Lire une page", en: "Read a page" },
  trefleListArticles: { fr: "Lister les articles", en: "List articles" },
  trefleGetArticle: { fr: "Lire un article", en: "Read an article" },
  treflePageFigures: { fr: "Statistiques des pages", en: "Page figures" },
  treflePageFiguresSeries: { fr: "Statistiques d'une page dans le temps", en: "One page's figures over time" },
  trefleListExperiments: { fr: "Tests A/B", en: "A/B tests" },
  // 026-mcp-draft-writes
  trefleWriteStatus: { fr: "État de la fenêtre d'écriture", en: "Write window status" },
  trefleListPendingChanges: { fr: "Modifications en attente", en: "Pending changes" },
  trefleCreateArticle: { fr: "Créer un article (brouillon)", en: "Create an article (draft)" },
  trefleUpdateArticle: { fr: "Modifier un article", en: "Update an article" },
  trefleSetSeo: { fr: "Modifier le SEO (titre, description)", en: "Set SEO fields" },
  trefleAddRedirect: { fr: "Proposer une redirection", en: "Propose a redirect" },
  trefleGetPageTexts: { fr: "Lire les textes d'une page", en: "Read a page's texts" },
  trefleSetPageTexts: { fr: "Modifier les textes d'une page", en: "Change a page's texts" },
};

const OPERATION_LABELS: Record<string, Text> = {
  find: { fr: "Lire", en: "Read" },
  create: { fr: "Créer", en: "Create" },
  update: { fr: "Modifier", en: "Update" },
  delete: { fr: "Supprimer", en: "Delete" },
};

const SECTION_TEXTS: Record<string, { label: Text; description: Text }> = {
  "payload-mcp-tool": {
    label: { fr: "Outils", en: "Tools" },
    description: { fr: "Les outils que l'assistant peut utiliser avec cette clé.", en: "The tools the assistant may use with this key." },
  },
  "payload-mcp-resource": {
    label: { fr: "Ressources", en: "Resources" },
    description: { fr: "Les ressources que l'assistant peut lire avec cette clé.", en: "The resources the assistant may read with this key." },
  },
  "payload-mcp-prompt": {
    label: { fr: "Consignes", en: "Prompts" },
    description: { fr: "Les consignes que l'assistant peut utiliser avec cette clé.", en: "The prompts the assistant may use with this key." },
  },
};

const asText = (value: unknown): Text | undefined => (typeof value === "string" ? sameInBoth(value) : undefined);

/** A field node, loosely typed: the plugin's fields are rewritten by shape. */
type Node = Record<string, unknown> & { name?: string; type?: string; admin?: Record<string, unknown>; fields?: Node[] };

/**
 * Every text the plugin gives as a plain English string becomes `{ fr, en }`
 * (023, `tests/admin-labels-config.test.ts`): known ones translated, the rest
 * the same in both languages. Capability checkboxes default to on: a new key
 * can use every tool Trefle enables, and an administrator may narrow one key.
 */
function translate(field: Node, parent?: Node): Node {
  const out: Node = { ...field };
  const admin = { ...(field.admin ?? {}) };

  if (typeof field.label === "string") out.label = asText(field.label);
  if (typeof admin.description === "string") admin.description = asText(admin.description);

  // The plugin's capability sections: a collapsible holding one group.
  const group = field.type === "collapsible" ? field.fields?.find((f) => f.type === "group") : undefined;
  if (group?.name) {
    const section = SECTION_TEXTS[group.name];
    const name = CAPABILITY_NAMES[group.name];
    if (section) {
      out.label = section.label;
      admin.description = section.description;
    } else if (name) {
      out.label = name;
    }
  }
  if (field.type === "group" && parent?.type === "collapsible") out.label = false;

  if (field.type === "checkbox" && parent?.type === "group" && field.name) {
    out.defaultValue = true;
    const tool = parent.name === "payload-mcp-tool" ? TOOL_LABELS[field.name] : undefined;
    if (tool) {
      out.label = tool;
      // The plugin puts the tool's description for the assistant here; the admin gets the label only.
      delete admin.description;
    }
    const operation = OPERATION_LABELS[field.name];
    const what = parent.name ? CAPABILITY_NAMES[parent.name] : undefined;
    if (operation) out.label = operation;
    if (operation && what) {
      admin.description = {
        fr: `L'assistant peut ${operation.fr.toLowerCase()} : ${what.fr.toLowerCase()}.`,
        en: `The assistant may ${operation.en.toLowerCase()}: ${what.en.toLowerCase()}.`,
      };
    }
  }

  if (field.fields) out.fields = field.fields.map((f) => translate(f, field));
  if (field.admin || Object.keys(admin).length) out.admin = admin;
  return out;
}

/** UTC calendar day of a date: the picker gives a day, the limit counts days. */
const dayIndex = (d: Date) => Math.floor(d.getTime() / DAY_MS);

/**
 * `expiresAt` (FR-004): after now, and at most 90 days after the key's
 * creation. An unchanged value is not checked against now, so an expired
 * key's label can still be edited before it is deleted.
 */
export const validateExpiresAt: Validate<Date | string> = (value, { data, previousValue }) => {
  if (!value) return "Required / Obligatoire";
  const expires = new Date(value);
  if (Number.isNaN(expires.getTime())) return "Invalid date / Date invalide";
  const unchanged = previousValue != null && new Date(previousValue).getTime() === expires.getTime();
  if (!unchanged && expires.getTime() <= Date.now()) {
    return "The expiry must be in the future. / L'expiration doit être dans le futur.";
  }
  const createdAt = (data as { createdAt?: string | Date } | undefined)?.createdAt;
  const created = createdAt ? new Date(createdAt) : new Date();
  if (dayIndex(expires) - dayIndex(created) > KEY_MAX_DAYS) {
    return `At most ${KEY_MAX_DAYS} days after the key's creation. / Au plus ${KEY_MAX_DAYS} jours après la création de la clé.`;
  }
  return true;
};

/** Members a key may act for: active humans, never the renderer's service account. */
const ACTIVE_MEMBERS: Where = { and: [{ isActive: { equals: true } }, { isService: { not_equals: true } }] };

const TREFLE_FIELDS: Field[] = [
  {
    name: "expiresAt",
    type: "date",
    required: true,
    label: { fr: "Expire le", en: "Expires" },
    defaultValue: () => new Date(Date.now() + KEY_DEFAULT_DAYS * DAY_MS).toISOString(),
    validate: validateExpiresAt,
    admin: {
      position: "sidebar",
      date: { pickerAppearance: "dayOnly" },
      description: {
        fr: `Au plus ${KEY_MAX_DAYS} jours après la création. Une clé expirée est refusée ; supprimez-la pour la révoquer avant.`,
        en: `At most ${KEY_MAX_DAYS} days after creation. An expired key is refused; delete it to revoke it sooner.`,
      },
    },
  },
  {
    name: "lastUsedAt",
    type: "date",
    label: { fr: "Dernière utilisation", en: "Last used" },
    access: { create: () => false, update: () => false },
    admin: {
      position: "sidebar",
      readOnly: true,
      date: { pickerAppearance: "dayAndTime" },
      description: { fr: "Mise à jour au plus toutes les 5 minutes.", en: "Updated at most every 5 minutes." },
    },
  },
];

/**
 * 025-mcp-read-access (research R5, contracts/access-keys.md) — Trefle's
 * version of the plugin's access-key collection: « AI access keys » under
 * Settings, managed by active, verified administrators only (`isAdmin` also
 * requires the second factor), shown only when the feature is on.
 */
export function mcpKeysCollection(collection: CollectionConfig): CollectionConfig {
  const fields = (collection.fields as unknown as Node[]).map((f) => {
    const texts = f.name ? FIELD_TEXTS[f.name] : undefined;
    const field = translate(f);
    if (texts) {
      field.label = texts.label;
      field.admin = { ...(field.admin ?? {}), description: texts.description };
    }
    if (f.name === "label") field.required = true;
    if (f.name === "user") {
      // The plugin blocks setting it; an administrator picks the member at
      // creation, nobody may change it afterwards (no re-binding).
      field.access = { create: adminFieldOnly, update: () => false };
      field.filterOptions = ACTIVE_MEMBERS;
    }
    return field;
  }) as unknown as Field[];

  return {
    ...collection,
    labels: {
      singular: { fr: "Clé d'accès IA", en: "AI access key" },
      plural: { fr: "Clés d'accès IA", en: "AI access keys" },
    },
    access: {
      ...collection.access,
      create: isAdmin,
      read: isAdmin,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
    },
    admin: {
      ...collection.admin,
      group: { fr: "Réglages", en: "Settings" },
      useAsTitle: "label",
      defaultColumns: ["label", "user", "expiresAt", "lastUsedAt", "createdAt"],
      description: {
        fr: "Une clé laisse l'assistant IA d'un membre (Claude Code…) lire le contenu, avec les droits de ce membre. Il ne prépare des brouillons que pendant une fenêtre d'écriture que ce membre ouvre avec son code (« Accès assistant ») ; il ne publie ni ne supprime jamais. Copiez la clé dès qu'elle est générée : elle ne sera plus affichée.",
        en: "A key lets a member's AI assistant (Claude Code…) read the content with that member's rights. It prepares drafts only during a write window that member opens with their code (« Assistant access »); it never publishes or deletes. Copy the key as soon as it is generated: it will not be shown again.",
      },
      // Navigation only; access above is what protects the keys.
      hidden: ({ user }) => !isMcpEnabled() || !(user?.role === "admin" && user?.isActive !== false),
    },
    defaultSort: "expiresAt",
    hooks: {
      ...collection.hooks,
      afterChange: [...(collection.hooks?.afterChange ?? []), keyCreatedActivity, closeWindowsOnKeyOff],
      // 026: close the key's write windows while key_id is still set.
      beforeDelete: [...(collection.hooks?.beforeDelete ?? []), closeWindowsOnKeyDelete],
      afterDelete: [...(collection.hooks?.afterDelete ?? []), keyRevokedActivity],
    },
    fields: [...fields, ...TREFLE_FIELDS],
  };
}
