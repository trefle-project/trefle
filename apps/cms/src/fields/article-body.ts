import type { Block, Payload, PayloadRequest } from "payload";
import {
  BlockquoteFeature,
  BlocksFeature,
  BoldFeature,
  FixedToolbarFeature,
  HeadingFeature,
  InlineToolbarFeature,
  ItalicFeature,
  LinkFeature,
  OrderedListFeature,
  ParagraphFeature,
  StrikethroughFeature,
  UnderlineFeature,
  UnorderedListFeature,
  UploadFeature,
  lexicalEditor,
} from "@payloadcms/richtext-lexical";
import { convertLexicalToHTML, defaultHTMLConverters, type HTMLConverters } from "@payloadcms/richtext-lexical/html";
import type { SerializedEditorState } from "lexical";
import { embedFromUrl } from "@trefle/shared";

import { escapeHtml } from "../lib/blog/escape";

/**
 * 024-blog (research R2) — an article's body: a plain text editor with
 * headings, emphasis, links, lists, quotes, images and sounds from the media
 * library, and one « embedded video or sound » block (a URL). Its HTML is
 * produced once at save (`articleBodyToHtml`, stored as `bodyHtml`) and goes
 * through the same sanitiser as pages on the public site.
 */

export const embedBlock: Block = {
  slug: "embed",
  labels: { singular: { fr: "Vidéo ou son intégré", en: "Embedded video or sound" }, plural: { fr: "Vidéos ou sons intégrés", en: "Embedded videos or sounds" } },
  fields: [
    {
      name: "url",
      label: { fr: "Adresse de la vidéo ou du son", en: "Video or sound address" },
      type: "text",
      required: true,
      admin: { description: { fr: "YouTube, Vimeo, Dailymotion ou SoundCloud. Une autre adresse s'affiche comme un lien.", en: "YouTube, Vimeo, Dailymotion or SoundCloud. Any other address shows as a link." } },
      validate: (value: unknown) => {
        if (typeof value !== "string" || !value.trim()) return "Adresse requise.";
        try {
          const u = new URL(value.trim());
          return u.protocol === "https:" || u.protocol === "http:" ? true : "Adresse web (https://…) attendue.";
        } catch {
          return "Adresse web (https://…) attendue.";
        }
      },
    },
    { name: "caption", label: { fr: "Légende", en: "Caption" }, type: "text" },
  ],
};

export const articleBodyEditor = lexicalEditor({
  features: () => [
    ParagraphFeature(),
    HeadingFeature({ enabledHeadingSizes: ["h2", "h3", "h4"] }),
    BoldFeature(),
    ItalicFeature(),
    UnderlineFeature(),
    StrikethroughFeature(),
    LinkFeature(),
    OrderedListFeature(),
    UnorderedListFeature(),
    BlockquoteFeature(),
    UploadFeature({ collections: { media: { fields: [] } } }),
    BlocksFeature({ blocks: [embedBlock] }),
    FixedToolbarFeature(),
    InlineToolbarFeature(),
  ],
});

/** The click-to-load placeholder of an embed (research R8); the renderer's script swaps it for the player. */
export function embedHtml(url: string, caption?: string | null): string {
  const embed = embedFromUrl(url);
  const safeUrl = escapeHtml(url);
  const cap = caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : "";
  if (!embed) return `<p class="trefle-embed-link"><a href="${safeUrl}" rel="noopener noreferrer">${escapeHtml(caption || url)}</a></p>`;
  return (
    `<figure class="trefle-embed" data-provider="${embed.provider}" data-src="${escapeHtml(embed.iframeSrc)}">` +
    `<a class="trefle-embed-fallback" href="${safeUrl}" rel="noopener noreferrer">${escapeHtml(caption ? `${embed.providerName} — ${caption}` : embed.providerName)}</a>` +
    cap +
    `</figure>`
  );
}

type MediaDoc = { id: number | string; url?: string | null; alt?: string | null; mimeType?: string | null; filename?: string | null; width?: number | null; height?: number | null };

const converters: HTMLConverters = {
  ...defaultHTMLConverters,
  upload: ({ node }) => {
    const doc = (node as { value?: unknown }).value as MediaDoc | undefined;
    if (!doc || typeof doc !== "object" || !doc.url) return "";
    const url = escapeHtml(doc.url);
    if (doc.mimeType?.startsWith("audio/")) {
      return `<figure class="trefle-audio"><audio controls preload="none" src="${url}"></audio><a href="${url}" download>${escapeHtml(doc.alt || doc.filename || "")}</a></figure>`;
    }
    if (!doc.mimeType?.startsWith("image/")) return `<a href="${url}" rel="noopener noreferrer">${escapeHtml(doc.filename ?? "")}</a>`;
    const size = doc.width && doc.height ? ` width="${doc.width}" height="${doc.height}"` : "";
    return `<img src="${url}" alt="${escapeHtml(doc.alt ?? "")}"${size} loading="lazy">`;
  },
  blocks: {
    embed: ({ node }) => {
      const fields = (node as { fields?: { url?: string; caption?: string | null } }).fields ?? {};
      return fields.url ? embedHtml(fields.url, fields.caption) : "";
    },
  },
};

type Node = { type?: string; value?: unknown; relationTo?: string; children?: Node[] };

function uploadNodes(node: Node | undefined, out: Node[] = []): Node[] {
  if (!node) return out;
  if (node.type === "upload") out.push(node);
  for (const c of node.children ?? []) uploadNodes(c, out);
  return out;
}

/**
 * The body's HTML. Upload nodes carry a media id at save time: they are
 * resolved here (one query) so the HTML holds the media's current URL —
 * the renderer maps older keys through the media aliases, as for pages.
 */
export async function articleBodyToHtml(body: unknown, payload: Payload, req?: PayloadRequest): Promise<string> {
  const state = body as SerializedEditorState | null | undefined;
  if (!state?.root) return "";
  const data = structuredClone(state) as unknown as { root: Node };
  const uploads = uploadNodes(data.root);
  const ids = [...new Set(uploads.map((n) => (typeof n.value === "object" && n.value ? (n.value as MediaDoc).id : n.value)).filter((v) => v != null))];
  if (ids.length) {
    const found = await payload.find({ collection: "media", where: { id: { in: ids } }, limit: ids.length, depth: 0, overrideAccess: true, req });
    const byId = new Map(found.docs.map((d) => [String(d.id), d as unknown as MediaDoc]));
    for (const n of uploads) {
      const id = typeof n.value === "object" && n.value ? (n.value as MediaDoc).id : n.value;
      n.value = byId.get(String(id));
    }
  }
  return convertLexicalToHTML({ data: data as unknown as SerializedEditorState, converters, disableContainer: true });
}
