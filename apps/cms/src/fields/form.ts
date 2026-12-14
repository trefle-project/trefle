import type { Field } from "payload";
import { sameInBoth } from "../i18n";

/**
 * The `form` group on `pages` (T030, FR-007/008).
 * Exactly one `email` field is required; the consent control is implicit
 * (always rendered by the renderer, never a normal field, never pre-ticked).
 * Defaults for the consent/privacy text come from the `settings` global at
 * create time (T072) — editing `settings` afterwards never rewrites existing
 * pages (FR-018 / US4-3).
 */
const fromSettings =
  (key: "defaultConsentPurposeText" | "defaultPrivacyNoticeUrl" | "defaultPrivacyNoticeVersion") =>
  async ({ req }: { req: { payload: { findGlobal: (a: unknown) => Promise<Record<string, unknown>> } } }) => {
    try {
      const s = await req.payload.findGlobal({ slug: "settings", overrideAccess: true });
      return (s?.[key] as string | undefined) ?? undefined;
    } catch {
      return undefined;
    }
  };
export const formField: Field = {
  name: "form",
  type: "group",
  label: { fr: "Formulaire", en: "Form" },
  fields: [
    {
      name: "fields",
      type: "array",
      label: { fr: "Champs", en: "Fields" },
      labels: { singular: sameInBoth("Field"), plural: { fr: "Champs", en: "Fields" } },
      admin: { description: { fr: "Incluez exactement un champ de type E-mail.", en: "Include exactly one field of type Email." } },
      fields: [
        { name: "name", type: "text", label: { fr: "Nom", en: "Name" }, required: true, admin: { description: { fr: "Nom technique, ex. firstName.", en: "Machine name, e.g. firstName." } } },
        { name: "label", type: "text", label: { fr: "Libellé", en: "Label" }, required: true },
        {
          name: "type",
          type: "select",
          label: { fr: "Type", en: "Type" },
          required: true,
          defaultValue: "text",
          options: ["email", "text", "textarea", "select", "checkbox", "tel", "radio", "number", "date"],
        },
        { name: "required", type: "checkbox", label: { fr: "Obligatoire", en: "Required" }, defaultValue: false },
        {
          name: "options",
          type: "array",
          label: { fr: "Options", en: "Options" },
          admin: { condition: (_, sibling) => sibling?.type === "select" || sibling?.type === "radio" },
          fields: [
            { name: "label", type: "text", label: { fr: "Libellé", en: "Label" }, required: true },
            { name: "value", type: "text", label: { fr: "Valeur", en: "Value" }, required: true },
          ],
        },
      ],
    },
    // 023-admin-i18n (US6) — no default of its own any more: an empty label
    // is « Envoyer » or "Send" in the page's language (apps/web visitor-copy).
    // Pages saved before keep the « Envoyer » they stored.
    {
      name: "submitLabel",
      type: "text",
      label: { fr: "Texte du bouton", en: "Submit Label" },
      admin: { description: { fr: "Laisser vide : « Envoyer », ou “Send” sur une page qui n'est pas en français.", en: "Leave empty: “Send”, or « Envoyer » on a French page." } },
    },
    { name: "successMessage", type: "textarea", label: { fr: "Message de succès", en: "Success Message" } },
    {
      name: "consentPurposeText",
      type: "textarea",
      label: { fr: "Finalité du consentement", en: "Consent Purpose Text" },
      defaultValue: fromSettings("defaultConsentPurposeText"),
      admin: { description: { fr: "Affiché à côté de la case de consentement. Par défaut : celui des Réglages.", en: "Shown next to the consent checkbox. Defaults from Settings." } },
    },
    // 021-legal-pages (research R6) — empty = the domain's privacy policy
    // (/privacy); set only to point this form elsewhere on purpose.
    {
      name: "privacyNoticeUrl",
      type: "text",
      label: { fr: "URL de la politique de confidentialité", en: "Privacy Notice URL" },
      admin: { description: { fr: "Laisser vide : le lien mène à la politique de confidentialité du domaine.", en: "Leave empty: the link leads to the domain's privacy policy." } },
    },
    { name: "privacyNoticeVersion", type: "text", label: { fr: "Version de la politique de confidentialité", en: "Privacy Notice Version" }, admin: { description: { fr: "Seulement avec une adresse propre ci-dessus.", en: "Only with an own address above." } } },
  ],
};
