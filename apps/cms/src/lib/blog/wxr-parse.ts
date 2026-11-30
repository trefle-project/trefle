import { JSDOM } from "jsdom";

/**
 * 024-blog (research R9, contracts/wordpress-import.md) — reads a WordPress
 * export (WXR) into plain data. Commenters' e-mail, IP and site address are
 * never read (FR-014).
 */

export const WXR_NS = "http://wordpress.org/export/";

export class WxrError extends Error {
  constructor(readonly code: "not-xml" | "not-wxr" | "empty") {
    super(code);
  }
}

export type WxrComment = { authorName: string; dateGmt: string; text: string; approved: boolean; type: string };

export type WxrItem = {
  id: string;
  type: string;
  status: string;
  title: string;
  link: string;
  slug: string;
  /** ISO instant from `wp:post_date_gmt`, or null when WordPress left it empty (drafts). */
  dateGmt: string | null;
  authorLogin: string;
  content: string;
  excerpt: string;
  categories: { nicename: string; name: string }[];
  tags: string[];
  /** `standard`, `link`, `image`, `video`, `audio`, `gallery`… */
  format: string;
  parentId: string;
  attachmentUrl: string;
  thumbnailId: string | null;
  comments: WxrComment[];
};

export type WxrCategory = { termId: string; nicename: string; name: string };

export type Wxr = {
  site: { title: string; description: string; link: string };
  authors: Map<string, string>;
  categories: WxrCategory[];
  items: WxrItem[];
};

const text = (el: Element | null | undefined) => el?.textContent ?? "";

/** Direct children by qualified name (`wp:post_id`), namespace-prefix agnostic. */
function child(el: Element, name: string): Element | undefined {
  for (const c of Array.from(el.children)) if (c.nodeName === name) return c;
  return undefined;
}
function children(el: Element, name: string): Element[] {
  return Array.from(el.children).filter((c) => c.nodeName === name);
}
const val = (el: Element, name: string) => text(child(el, name)).trim();

/** `2012-05-07 07:25:52` (UTC) → ISO; WordPress's `0000-00-00 00:00:00` → null. */
export function gmtToIso(raw: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(raw.trim());
  if (!m || m[1] === "0000") return null;
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}.000Z`;
}

function parseDocument(xml: string): Document {
  let doc: Document;
  try {
    doc = new JSDOM(xml, { contentType: "text/xml" }).window.document;
  } catch {
    // jsdom throws on malformed XML (a truncated file, HTML, plain text).
    throw new WxrError("not-xml");
  }
  if (doc.getElementsByTagName("parsererror").length) throw new WxrError("not-xml");
  return doc;
}

function checkWxr(doc: Document): Element {
  const root = doc.documentElement;
  if (root?.nodeName !== "rss") throw new WxrError("not-wxr");
  const ns = root.getAttribute("xmlns:wp") ?? "";
  if (!ns.startsWith(WXR_NS)) throw new WxrError("not-wxr");
  const channel = child(root, "channel");
  if (!channel) throw new WxrError("not-wxr");
  if (!children(channel, "item").length) throw new WxrError("empty");
  return channel;
}

/** Throws a `WxrError` unless `xml` is a WordPress export with at least one item. */
export function assertWxr(xml: string): void {
  checkWxr(parseDocument(xml));
}

function decodeSlug(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function parseWxr(xml: string): Wxr {
  const channel = checkWxr(parseDocument(xml));

  const authors = new Map<string, string>();
  for (const a of children(channel, "wp:author")) {
    const login = val(a, "wp:author_login");
    if (login) authors.set(login, val(a, "wp:author_display_name") || login);
  }

  const categories = children(channel, "wp:category").map((c) => ({
    termId: val(c, "wp:term_id"),
    nicename: decodeSlug(val(c, "wp:category_nicename")),
    name: val(c, "wp:cat_name"),
  }));

  const items = children(channel, "item").map((it): WxrItem => {
    const cats = children(it, "category");
    const format = cats.find((c) => c.getAttribute("domain") === "post_format")?.getAttribute("nicename")?.replace(/^post-format-/, "") ?? "standard";
    const meta = new Map(children(it, "wp:postmeta").map((m) => [val(m, "wp:meta_key"), val(m, "wp:meta_value")]));
    return {
      id: val(it, "wp:post_id"),
      type: val(it, "wp:post_type"),
      status: val(it, "wp:status"),
      title: text(child(it, "title")).trim(),
      link: val(it, "link"),
      slug: decodeSlug(val(it, "wp:post_name")),
      dateGmt: gmtToIso(val(it, "wp:post_date_gmt")),
      authorLogin: val(it, "dc:creator"),
      content: text(child(it, "content:encoded")),
      excerpt: text(child(it, "excerpt:encoded")).trim(),
      categories: cats
        .filter((c) => c.getAttribute("domain") === "category")
        .map((c) => ({ nicename: decodeSlug(c.getAttribute("nicename") ?? ""), name: text(c).trim() })),
      tags: cats.filter((c) => c.getAttribute("domain") === "post_tag").map((c) => text(c).trim()),
      format,
      parentId: val(it, "wp:post_parent"),
      attachmentUrl: val(it, "wp:attachment_url"),
      thumbnailId: meta.get("_thumbnail_id") || null,
      comments: children(it, "wp:comment").map((c) => ({
        authorName: val(c, "wp:comment_author"),
        dateGmt: gmtToIso(val(c, "wp:comment_date_gmt")) ?? "",
        text: text(child(c, "wp:comment_content")).trim(),
        approved: val(c, "wp:comment_approved") === "1",
        type: val(c, "wp:comment_type"),
      })),
    };
  });

  return {
    site: { title: val(channel, "title"), description: val(channel, "description"), link: val(channel, "link") },
    authors,
    categories,
    items,
  };
}

/** The VideoPress ids (`[wpvideo <GUID>]`) of the published posts, with the post they appear in. */
export function videoPressVideos(wxr: Wxr): { guid: string; postTitle: string; postDate: string | null }[] {
  const out: { guid: string; postTitle: string; postDate: string | null }[] = [];
  const seen = new Set<string>();
  for (const item of wxr.items) {
    if (item.type !== "post" || item.status !== "publish") continue;
    for (const m of item.content.matchAll(/\[wpvideo\s+([A-Za-z0-9]+)[^\]]*\]/g)) {
      const guid = m[1]!;
      if (seen.has(guid)) continue;
      seen.add(guid);
      out.push({ guid, postTitle: item.title, postDate: item.dateGmt });
    }
  }
  return out;
}
