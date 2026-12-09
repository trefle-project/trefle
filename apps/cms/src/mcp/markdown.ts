import { randomBytes } from "node:crypto";

import { convertMarkdownToLexical, editorConfigFactory } from "@payloadcms/richtext-lexical";
import type { RichTextField, SanitizedConfig } from "payload";

/**
 * 026-mcp-draft-writes (research R7, FR-010, FR-011) — Markdown from an
 * assistant into an article's body, in the notation lot 1 gives back
 * (`articleMarkdown` in `./text.ts`), so read → change → write round-trips:
 *
 * - `#` and `##` → h2, `###` → h3, `####` and deeper → h4 (the editor's sizes);
 * - bold, italic, strikethrough, links, lists, quotes: Payload's own converter
 *   with the article editor's config, as an edit in the admin would store them;
 * - a line `![alt](url)` whose `url` is a media library file → that media;
 *   any other image → a link with the alt text (never downloaded); an image
 *   inside a paragraph → a link;
 * - a line `[media: 12]` → media 12 (what lot 1 prints when it has no URL);
 * - a line `[embed: url] caption` → the « embedded video or sound » block;
 * - tables, raw HTML, code blocks, horizontal rules and anything else the
 *   editor cannot hold → plain text, their kinds listed in `dropped`;
 *   `<script>` and `<style>` with their content are removed.
 */

export const MARKDOWN_MAX = 200_000;

export type MediaFinder = (urls: string[], ids: number[]) => Promise<{ byUrl: Map<string, number>; ids: Set<number> }>;

type LexNode = Record<string, unknown> & { type?: string; tag?: string; text?: string; children?: LexNode[] };
export type ArticleBody = { root: LexNode & { children: LexNode[] } };

type Segment =
  | { kind: "md"; text: string }
  | { kind: "embed"; url: string; caption: string }
  | { kind: "image"; alt: string; url: string }
  | { kind: "media"; id: number };

const IMAGE_LINE = /^\s*!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)\s*$/;
const INLINE_IMAGE = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const EMBED_LINE = /^\s*\[embed:\s*([^\]\s]+)\s*\]\s*(.*)$/;
const MEDIA_LINE = /^\s*\[media:\s*(\d+)\s*\]\s*$/;
const FENCE = /^\s*(```|~~~)/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_RULE = /^\s*\|?(\s*:?-{3,}:?\s*\|)+\s*:?-{0,}:?\s*\|?\s*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const HEADING = /^(#{1,6})\s+/;
const LIST_ITEM = /^( *)([-*+]|\d+[.)])\s/;
const SCRIPT = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const TAG = /<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^<>]*)?\/?>/g;
const COMMENT = /<!--[\s\S]*?-->/g;
/** Non-global twins for `.test()` (a global regex keeps its position between calls). */
const once = (re: RegExp) => new RegExp(re.source, re.flags.replace("g", ""));
const HAS_SCRIPT = once(SCRIPT);
const HAS_COMMENT = once(COMMENT);
const HAS_TAG = once(TAG);

const isWebUrl = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

/** The pre-pass: Markdown the converter can take, and the lines it cannot. */
export function splitMarkdown(markdown: string): { segments: Segment[]; dropped: string[] } {
  const dropped = new Set<string>();
  let text = markdown.replace(/\r\n?/g, "\n");
  if (HAS_SCRIPT.test(text) || HAS_COMMENT.test(text)) dropped.add("html");
  text = text.replace(SCRIPT, "").replace(COMMENT, "");

  const segments: Segment[] = [];
  let buffer: string[] = [];
  const flush = () => {
    if (buffer.some((l) => l.trim())) segments.push({ kind: "md", text: buffer.join("\n") });
    buffer = [];
  };
  let inFence = false;
  // Nesting of the current list: each deeper indentation is one level, as
  // many spaces as the writer used (lot 1 writes 2); the converter wants 4.
  let listIndents: number[] = [];

  for (const raw of text.split("\n")) {
    if (FENCE.test(raw)) {
      dropped.add("code");
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      // Code stays as text, one paragraph per line.
      buffer.push(raw.trim() ? `${escapeMarkdown(raw.trim())}\n` : "");
      continue;
    }
    let line = raw;
    if (HAS_TAG.test(line)) {
      dropped.add("html");
      line = line.replace(TAG, "");
    }
    if (TABLE_ROW.test(line)) {
      dropped.add("table");
      if (TABLE_RULE.test(line)) continue;
      const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()).filter(Boolean);
      buffer.push(cells.join(" | "), "");
      continue;
    }
    if (RULE.test(line)) {
      dropped.add("horizontal-rule");
      buffer.push("");
      continue;
    }
    const embed = EMBED_LINE.exec(line);
    if (embed && isWebUrl(embed[1]!)) {
      flush();
      segments.push({ kind: "embed", url: embed[1]!, caption: embed[2]!.trim() });
      continue;
    }
    const media = MEDIA_LINE.exec(line);
    if (media) {
      flush();
      segments.push({ kind: "media", id: Number(media[1]) });
      continue;
    }
    const image = IMAGE_LINE.exec(line);
    if (image) {
      flush();
      segments.push({ kind: "image", alt: image[1]!.trim(), url: image[2]! });
      continue;
    }
    const item = LIST_ITEM.exec(line);
    if (item) {
      const spaces = item[1]!.length;
      while (listIndents.length && listIndents[listIndents.length - 1]! > spaces) listIndents.pop();
      if (!listIndents.length || listIndents[listIndents.length - 1]! < spaces) listIndents.push(spaces);
      line = `${" ".repeat(4 * (listIndents.length - 1))}${line.slice(spaces)}`;
    } else if (!line.trim() || !/^\s/.test(line)) listIndents = [];
    const heading = HEADING.exec(line);
    if (heading) {
      const level = Math.min(Math.max(heading[1]!.length, 2), 4);
      line = `${"#".repeat(level)} ${line.slice(heading[0].length)}`;
    }
    buffer.push(line.replace(INLINE_IMAGE, (_m, alt: string, url: string) => `[${alt.trim() || url}](${url})`));
  }
  flush();
  return { segments, dropped: [...dropped].sort() };
}

const escapeMarkdown = (s: string) => s.replace(/([\\`*_[\]#>~|!-])/g, "\\$1");

const nodeId = () => randomBytes(12).toString("hex");

const uploadNode = (id: number): LexNode => ({ id: nodeId(), type: "upload", value: id, fields: null, format: "", version: 3, relationTo: "media" });

const embedNode = (url: string, caption: string): LexNode => ({
  type: "block",
  format: "",
  version: 2,
  fields: { id: nodeId(), url, ...(caption ? { caption } : {}), blockName: "", blockType: "embed" },
});

/** Node types the article editor holds; any other becomes a paragraph of its text. */
const KNOWN = new Set(["paragraph", "heading", "text", "link", "autolink", "list", "listitem", "quote", "linebreak", "tab", "upload", "block"]);
const BLOCK_LEVEL = new Set(["paragraph", "heading", "list", "quote", "upload", "block"]);

const textOf = (n: LexNode): string => (typeof n.text === "string" ? n.text : (n.children ?? []).map(textOf).join(""));

const paragraph = (text: string): LexNode => ({
  type: "paragraph",
  format: "",
  indent: 0,
  version: 1,
  direction: null,
  textFormat: 0,
  textStyle: "",
  children: text ? [{ type: "text", text, format: 0, style: "", mode: "normal", detail: 0, version: 1 }] : [],
});

/** Unknown nodes → paragraphs (top level) or their text (inline); heading sizes clamped to h2–h4. */
function tidy(nodes: LexNode[], topLevel: boolean, dropped: Set<string>): LexNode[] {
  const out: LexNode[] = [];
  for (const n of nodes) {
    if (!n.type || !KNOWN.has(n.type) || (topLevel && !BLOCK_LEVEL.has(n.type))) {
      dropped.add(n.type ?? "unknown");
      const text = textOf(n);
      if (topLevel) {
        if (text.trim()) out.push(paragraph(text));
      } else if (text) out.push({ type: "text", text, format: 0, style: "", mode: "normal", detail: 0, version: 1 });
      continue;
    }
    if (n.type === "heading") {
      const level = Math.min(Math.max(Number(String(n.tag ?? "h2").slice(1)) || 2, 2), 4);
      n.tag = `h${level}`;
    }
    if (n.children) n.children = tidy(n.children, false, dropped);
    out.push(n);
  }
  return out;
}

/** The article body editor's config, from the built `articles.body` field. */
function articleEditorConfig(config: SanitizedConfig) {
  const articles = config.collections.find((c) => c.slug === "articles");
  const field = articles?.fields.find((f) => "name" in f && f.name === "body") as RichTextField | undefined;
  if (!field) throw new Error("articles.body not found in the config");
  return editorConfigFactory.fromField({ field });
}

/**
 * The Lexical body for `markdown`, and the kinds of content that could not
 * be kept as such. `findMedia` resolves image URLs and `[media: id]` lines
 * with the caller's rights.
 */
export async function markdownToArticleBody(config: SanitizedConfig, markdown: string, findMedia: MediaFinder): Promise<{ body: ArticleBody; dropped: string[] }> {
  if (markdown.length > MARKDOWN_MAX) throw new Error(`The Markdown is longer than ${MARKDOWN_MAX} characters.`);
  const editorConfig = articleEditorConfig(config);
  const { segments, dropped: pre } = splitMarkdown(markdown);
  const dropped = new Set(pre);

  const urls = segments.flatMap((s) => (s.kind === "image" ? [s.url] : []));
  const ids = segments.flatMap((s) => (s.kind === "media" ? [s.id] : []));
  const media = urls.length || ids.length ? await findMedia(urls, ids) : { byUrl: new Map<string, number>(), ids: new Set<number>() };

  const convert = (md: string) => (convertMarkdownToLexical({ editorConfig, markdown: md }) as unknown as ArticleBody).root.children;

  const children: LexNode[] = [];
  for (const s of segments) {
    if (s.kind === "md") children.push(...convert(s.text));
    else if (s.kind === "embed") children.push(embedNode(s.url, s.caption));
    else if (s.kind === "media") {
      if (media.ids.has(s.id)) children.push(uploadNode(s.id));
      else children.push(paragraph(`[media: ${s.id}]`));
    } else {
      const id = media.byUrl.get(s.url);
      children.push(...(id != null ? [uploadNode(id)] : convert(`[${escapeMarkdown(s.alt || s.url)}](${s.url})`)));
    }
  }

  const root = { type: "root", format: "", indent: 0, version: 1, direction: null, children: tidy(children, true, dropped) };
  return { body: { root } as ArticleBody, dropped: [...dropped].sort() };
}
