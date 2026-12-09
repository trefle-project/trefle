import { randomBytes } from "node:crypto";

import type { Chunk } from "./wxr-normalise";
import { fullSizeUrl } from "./wxr-normalise";

/**
 * 024-blog (research R9, R11) — the chunks of a WordPress post → the Lexical
 * state of the article body. Text goes through Payload's HTML → Lexical
 * conversion (`htmlToNodes`); images and sounds become media-library items
 * (`storeImage`, `storeAudio`); players become Embed blocks; a VideoPress
 * video becomes an Embed block at the address the administrator gave, or a
 * visible « video unavailable » note.
 */

type LexicalNode = Record<string, unknown>;

export type MapDeps = {
  htmlToNodes: (html: string) => LexicalNode[];
  /** A Media id for that image, or a failure reason. */
  storeImage: (src: string, alt: string) => Promise<{ id: number } | { failure: string }>;
  storeAudio: (src: string, title: string) => Promise<{ id: number } | { failure: string }>;
  /** Hosts whose files are the blog's own (copied into Trefle); others stay links. */
  isOwnFile: (src: string) => boolean;
  videoUrl: (guid: string) => string | undefined;
};

export type MapResult = {
  body: { root: LexicalNode };
  missingImages: { src: string; reason: string }[];
  outsideImages: string[];
  missingVideos: string[];
  embedUrls: string[];
  simplified: string[];
  /** The first image stored, for the featured image of image posts. */
  firstImageId: number | null;
};

const text = (t: string): LexicalNode => ({ type: "text", version: 1, text: t, format: 0, detail: 0, mode: "normal", style: "" });
const link = (url: string, label: string): LexicalNode => ({
  type: "link",
  version: 3,
  direction: null,
  format: "",
  indent: 0,
  fields: { url, newTab: false, linkType: "custom" },
  id: randomBytes(12).toString("hex"),
  children: [text(label)],
});
const paragraph = (children: LexicalNode[]): LexicalNode => ({ type: "paragraph", version: 1, direction: null, format: "", indent: 0, textFormat: 0, textStyle: "", children });
const upload = (id: number): LexicalNode => ({ type: "upload", version: 3, format: "", id: randomBytes(12).toString("hex"), fields: null, relationTo: "media", value: id });
const embedBlock = (url: string, caption?: string): LexicalNode => ({
  type: "block",
  version: 2,
  format: "",
  fields: { id: randomBytes(12).toString("hex"), blockName: "", blockType: "embed", url, ...(caption ? { caption } : {}) },
});

export const UNAVAILABLE_VIDEO_TEXT = "Vidéo indisponible.";

export async function chunksToLexical(chunks: Chunk[], deps: MapDeps): Promise<MapResult> {
  const out: LexicalNode[] = [];
  const result: Omit<MapResult, "body"> = { missingImages: [], outsideImages: [], missingVideos: [], embedUrls: [], simplified: [], firstImageId: null };
  let imageLinks = 0;

  for (const chunk of chunks) {
    switch (chunk.kind) {
      case "html":
        out.push(...deps.htmlToNodes(chunk.html));
        break;
      case "image": {
        const src = fullSizeUrl(chunk.src);
        if (!deps.isOwnFile(src)) {
          result.outsideImages.push(chunk.src);
          out.push(paragraph([link(chunk.src, chunk.alt || chunk.src)]));
          break;
        }
        const stored = await deps.storeImage(src, chunk.alt);
        if ("failure" in stored) {
          result.missingImages.push({ src, reason: stored.failure });
          break;
        }
        result.firstImageId ??= stored.id;
        out.push(upload(stored.id));
        if (chunk.caption) out.push(paragraph([text(chunk.caption)]));
        if (chunk.href) imageLinks++;
        break;
      }
      case "audio": {
        const stored = deps.isOwnFile(chunk.src) ? await deps.storeAudio(chunk.src, chunk.title) : { failure: "outside" };
        if ("failure" in stored) {
          result.missingImages.push({ src: chunk.src, reason: stored.failure });
          out.push(paragraph([link(chunk.src, chunk.title || chunk.src)]));
          break;
        }
        out.push(upload(stored.id));
        break;
      }
      case "embed":
        result.embedUrls.push(chunk.url);
        out.push(embedBlock(chunk.url, chunk.caption));
        break;
      case "videopress": {
        const url = deps.videoUrl(chunk.guid)?.trim();
        if (url) {
          result.embedUrls.push(url);
          out.push(embedBlock(url));
        } else {
          result.missingVideos.push(chunk.guid);
          out.push(paragraph([text(UNAVAILABLE_VIDEO_TEXT)]));
        }
        break;
      }
    }
  }
  if (imageLinks) result.simplified.push("image-links");
  return { body: { root: { type: "root", version: 1, direction: null, format: "", indent: 0, children: out } }, ...result };
}
