import { embedFromUrl } from "@trefle/shared";

/**
 * 024-blog (research R9, R11) — a WordPress post's raw content → an ordered
 * list of chunks the importer turns into the article body: HTML paragraphs,
 * images, sounds, embedded players, VideoPress videos.
 *
 * WordPress stores posts unformatted: paragraphs are blank lines and line
 * breaks are newlines (`wpautop` adds the tags at display time), media are
 * shortcodes, and for « image » and « audio » posts the theme showed the
 * files attached to the post even when the text does not mention them. The
 * same is done here.
 */

export type Chunk =
  | { kind: "html"; html: string }
  | { kind: "image"; src: string; alt: string; caption?: string; href?: string }
  | { kind: "audio"; src: string; title: string }
  | { kind: "embed"; url: string; caption?: string }
  | { kind: "videopress"; guid: string };

export type NormaliseInput = {
  content: string;
  format: string;
  title: string;
  /** URLs of the attachments whose parent is this post. */
  attachments: string[];
  /** Every attachment of the export, by id (for `[gallery ids=…]`). */
  attachmentsById: Map<string, string>;
};

export type NormaliseResult = { chunks: Chunk[]; unknownShortcodes: string[]; simplified: string[] };

const BLOCK_TAG = /^<(h[1-6]|p|ul|ol|li|blockquote|div|table|pre|figure|hr|dl|section|address)\b/i;
// eslint-disable-next-line no-control-regex -- U+0001 marks the chunk placeholders this module inserts itself.
const TOKEN = /\u0001(\d+)\u0001/g;
const AUDIO_EXT = /\.(mp3|m4a|ogg|wav)(\?|$)/i;

const decodeEntities = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#0?38;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&#8217;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return m ? decodeEntities(m[2] ?? m[3] ?? m[4] ?? "") : undefined;
};

/** `http://www.youtube.com/watch?v=ID?rel=0&w=250` (as WordPress shortcodes carry it) → `https://www.youtube.com/watch?v=ID`. */
export function cleanEmbedUrl(raw: string): string {
  const url = decodeEntities(raw.trim());
  const yt = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url);
  if (yt) return `https://www.youtube.com/watch?v=${yt[1]}`;
  return url.replace(/^\/\//, "https://");
}

/** File stem without WordPress's size suffix (`photo-300x200.jpg` → `photo`). */
export function fileStem(url: string): string {
  const last = url.split("?")[0]!.split("/").pop() ?? "";
  return last.replace(/\.[a-z0-9]+$/i, "").replace(/-\d+x\d+$/, "").toLowerCase();
}

/** Full-size address of a WordPress upload (drops `?w=300` and `-300x200`). */
export function fullSizeUrl(src: string): string {
  const [path] = src.split("?");
  return path!.replace(/-\d+x\d+(\.[a-z0-9]+)$/i, "$1");
}

export function normaliseWpContent(input: NormaliseInput): NormaliseResult {
  const tokens: Chunk[] = [];
  const unknown = new Set<string>();
  const simplified: string[] = [];
  const put = (c: Chunk) => `\n\n\u0001${tokens.push(c) - 1}\u0001\n\n`;
  let s = input.content.replace(/\r\n?/g, "\n");

  // Contact forms: Trefle has its own form block (spec, Assumptions).
  if (/\[contact-form/i.test(s)) {
    s = s.replace(/\[contact-form[^\]]*\][\s\S]*?\[\/contact-form\]/gi, "").replace(/\[contact-(form|field)[^\]]*\]/gi, "");
    simplified.push("contact-form");
  }

  const imageChunk = (imgTag: string, href?: string, caption?: string): Chunk | null => {
    const src = attr(imgTag, "src");
    if (!src) return null;
    const alt = attr(imgTag, "alt") || caption || attr(imgTag, "title") || "";
    return { kind: "image", src, alt, ...(caption ? { caption } : {}), ...(href ? { href } : {}) };
  };

  // [caption]<a><img></a> Text[/caption]
  s = s.replace(/\[caption[^\]]*\]([\s\S]*?)\[\/caption\]/gi, (all, inner: string) => {
    const link = /<a\b[^>]*>\s*(<img\b[^>]*>)\s*<\/a>/i.exec(inner);
    const img = link?.[1] ?? /<img\b[^>]*>/i.exec(inner)?.[0];
    if (!img) return all;
    const href = link ? attr(link[0], "href") : undefined;
    const caption = decodeEntities(inner.replace(/<a\b[^>]*>\s*<img\b[^>]*>\s*<\/a>|<img\b[^>]*>/gi, "").replace(/<[^>]+>/g, "").trim());
    const chunk = imageChunk(img, href, caption || undefined);
    return chunk ? put(chunk) : all;
  });

  // <a href><img></a> and bare <img>
  s = s.replace(/<a\b[^>]*>\s*(<img\b[^>]*>)\s*<\/a>/gi, (all, img: string) => {
    const chunk = imageChunk(img, attr(all, "href"));
    return chunk ? put(chunk) : all;
  });
  s = s.replace(/<img\b[^>]*>/gi, (img) => {
    const chunk = imageChunk(img);
    return chunk ? put(chunk) : "";
  });

  // Media shortcodes.
  s = s.replace(/\[wpvideo\s+([A-Za-z0-9]+)[^\]]*\]/gi, (_a, guid: string) => put({ kind: "videopress", guid }));
  s = s.replace(/\[(youtube|vimeo|dailymotion|soundcloud)\s+([^\]\s]+)[^\]]*\]/gi, (all, _name: string, url: string) => {
    const clean = cleanEmbedUrl(url.replace(/^url=/i, ""));
    return embedFromUrl(clean) ? put({ kind: "embed", url: clean }) : all;
  });
  s = s.replace(/\[embed[^\]]*\]([\s\S]*?)\[\/embed\]/gi, (all, url: string) => {
    const clean = cleanEmbedUrl(url);
    return embedFromUrl(clean) ? put({ kind: "embed", url: clean }) : all;
  });
  s = s.replace(/\[audio([^\]]*)\](?:([\s\S]*?)\[\/audio\])?/gi, (all, attrs: string, inner?: string) => {
    const src = attr(attrs, "src") ?? attr(attrs, "mp3") ?? /https?:\/\/\S+?\.(?:mp3|m4a|ogg|wav)/i.exec(`${attrs} ${inner ?? ""}`)?.[0];
    return src ? put({ kind: "audio", src: decodeEntities(src), title: input.title }) : all;
  });
  s = s.replace(/\[gallery([^\]]*)\]/gi, (_a, attrs: string) => {
    const ids = (attr(attrs, "ids") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
    const urls = ids.length ? ids.map((id) => input.attachmentsById.get(id)).filter((u): u is string => Boolean(u)) : input.attachments;
    return urls.filter((u) => !AUDIO_EXT.test(u) && !/\.mp4(\?|$)/i.test(u)).map((src) => put({ kind: "image", src, alt: "" })).join("");
  });

  // A provider address alone on its line (WordPress auto-embeds those).
  s = s.replace(/^[ \t]*(https?:\/\/\S+)[ \t]*$/gim, (all, url: string) => {
    const clean = cleanEmbedUrl(url);
    return embedFromUrl(clean) ? put({ kind: "embed", url: clean }) : all;
  });

  for (const m of s.matchAll(/\[\/?([a-z][a-z0-9_-]*)(?:\s[^\]]*)?\]/gi)) unknown.add(m[1]!.toLowerCase());

  // « image » / « audio » posts: the attached files the text does not show.
  if (input.format === "image" || input.format === "audio" || input.format === "gallery") {
    const shown = new Set(tokens.flatMap((t) => ("src" in t ? [fileStem(t.src)] : [])));
    const extra: Chunk[] = [];
    for (const url of input.attachments) {
      if (shown.has(fileStem(url))) continue;
      if (AUDIO_EXT.test(url)) extra.push({ kind: "audio", src: url, title: input.title });
      else if (!/\.mp4(\?|$)/i.test(url)) extra.push({ kind: "image", src: url, alt: input.title });
    }
    // The theme showed the media first, then the text.
    if (extra.length) s = extra.map((c) => put(c)).join("") + s;
  }

  // wpautop: blank lines are paragraphs, single newlines are line breaks.
  const chunks: Chunk[] = [];
  const pushHtml = (html: string) => {
    const last = chunks[chunks.length - 1];
    if (last?.kind === "html") last.html += html;
    else chunks.push({ kind: "html", html });
  };
  for (const block of s.split(/\n\s*\n/)) {
    const parts = block.split(TOKEN);
    // split() with a capture group: even indexes are text, odd are token numbers.
    parts.forEach((part, i) => {
      if (i % 2 === 1) {
        chunks.push(tokens[Number(part)]!);
        return;
      }
      const text = part.trim();
      if (!text) return;
      pushHtml(BLOCK_TAG.test(text) ? text : `<p>${text.replace(/\n/g, "<br>")}</p>`);
    });
  }

  return { chunks, unknownShortcodes: [...unknown], simplified };
}
