import { CUSTOM_CODE_MARKER } from "@trefle/shared";
import { JSDOM } from "jsdom";

/**
 * 025-mcp-read-access (research R7, FR-013) — pages and articles as text an
 * assistant can read: what visitors see, without markup, styles, scripts or
 * the page builder's data.
 */

/** Longest text a tool returns (research R7). */
export const TEXT_LIMIT = 40_000;

/** A text cut to `limit` characters, at a line end when one is close. */
export function capText(text: string, limit = TEXT_LIMIT): { text: string; truncated: boolean } {
  if (text.length <= limit) return { text, truncated: false };
  const cut = text.slice(0, limit);
  const lineEnd = cut.lastIndexOf("\n");
  return { text: lineEnd > limit * 0.9 ? cut.slice(0, lineEnd) : cut, truncated: true };
}

// ---------------------------------------------------------------- pages

/** A page's lead form, as the page document holds it (`form` field). */
export type PageForm = {
  fields?: { name?: string | null; label?: string | null; type?: string | null; required?: boolean | null }[] | null;
  submitLabel?: string | null;
} | null;

const SKIPPED = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "SVG", "HEAD", "META", "LINK"]);
const BLOCKS = new Set([
  "ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "DETAILS", "DIV", "DL", "DD", "DT", "FIELDSET", "FIGCAPTION", "FIGURE",
  "FOOTER", "FORM", "H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "HR", "LI", "MAIN", "NAV", "OL", "P", "PRE", "SECTION",
  "TABLE", "TBODY", "THEAD", "TFOOT", "TR", "TD", "TH", "UL", "BODY", "SUMMARY", "IFRAME", "VIDEO", "AUDIO",
]);

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

function isHidden(el: Element): boolean {
  if (SKIPPED.has(el.tagName)) return true;
  if (el.hasAttribute("hidden") || el.getAttribute("aria-hidden") === "true") return true;
  if (el.tagName === "INPUT" && el.getAttribute("type") === "hidden") return true;
  if (el.getAttribute("data-block") === CUSTOM_CODE_MARKER) return true;
  const style = el.getAttribute("style") ?? "";
  return /display\s*:\s*none|visibility\s*:\s*hidden/i.test(style);
}

const isButton = (el: Element) =>
  el.tagName === "BUTTON" ||
  (el.tagName === "INPUT" && ["submit", "button"].includes(el.getAttribute("type") ?? "")) ||
  el.getAttribute("role") === "button";

function fieldLine(el: Element): string {
  const doc = el.ownerDocument;
  const id = el.getAttribute("id");
  const label =
    (id ? squash(Array.from(doc.querySelectorAll("label")).find((l) => l.getAttribute("for") === id)?.textContent ?? "") : "") ||
    squash(el.closest("label")?.textContent ?? "") ||
    el.getAttribute("aria-label") ||
    el.getAttribute("placeholder") ||
    el.getAttribute("name") ||
    "?";
  const type = el.tagName === "INPUT" ? (el.getAttribute("type") ?? "text") : el.tagName.toLowerCase();
  return `[field: ${squash(label)} (${type}${el.hasAttribute("required") ? ", required" : ""})]`;
}

function formLines(form: PageForm): string[] {
  const lines = (form?.fields ?? []).map(
    (f) => `[field: ${squash(f.label || f.name || "?")} (${f.type ?? "text"}${f.required ? ", required" : ""})]`,
  );
  return [...lines, `[button: ${squash(form?.submitLabel || "Submit")}]`];
}

/** Inline content of an element: text, links, images; nested blocks are left to `blocks`. */
function inline(node: Node): string {
  let out = "";
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) out += child.textContent ?? "";
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    if (isHidden(el) || BLOCKS.has(el.tagName) || el.getAttribute("data-block") === "lead-form") continue;
    if (el.tagName === "LABEL") {
      // A field's label is already in its `[field: …]` line.
      const fields = Array.from(el.querySelectorAll("input, select, textarea")).filter((f) => !isHidden(f) && !isButton(f));
      if (fields.length) out += fields.map((f) => ` ${fieldLine(f)} `).join("");
      else if (!el.getAttribute("for") || !el.ownerDocument.getElementById(el.getAttribute("for") ?? "")) out += inline(el);
    } else if (el.tagName === "BR") out += "\n";
    else if (el.tagName === "IMG") out += ` ![${squash(el.getAttribute("alt") ?? "")}] `;
    else if (["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) && !isButton(el)) out += ` ${fieldLine(el)} `;
    else if (isButton(el)) {
      const href = el.tagName === "A" ? el.getAttribute("href") : null;
      out += ` [button: ${squash(el.textContent || el.getAttribute("value") || "")}]${href ? `(${href})` : ""} `;
    }
    else if (el.tagName === "A") {
      const text = squash(inline(el));
      const href = el.getAttribute("href");
      out += href && text ? ` [${text}](${href}) ` : ` ${text} `;
    } else out += inline(el);
  }
  return out;
}

const inlineText = (node: Node) =>
  inline(node)
    .split("\n")
    .map(squash)
    .filter(Boolean)
    .join("\n");

function blocks(node: Node, form: PageForm, out: string[], depth = 0): void {
  let pending = "";
  const flush = () => {
    const text = pending
      .split("\n")
      .map(squash)
      .filter(Boolean)
      .join("\n");
    if (text) out.push(text);
    pending = "";
  };

  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3) {
      pending += child.textContent ?? "";
      continue;
    }
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    if (isHidden(el)) continue;
    if (el.getAttribute("data-block") === "lead-form") {
      flush();
      out.push(...formLines(form));
      continue;
    }
    if (!BLOCKS.has(el.tagName)) {
      // Inline element among blocks: part of the current paragraph.
      pending += inline({ childNodes: [el] } as unknown as Node);
      continue;
    }
    flush();
    const tag = el.tagName;
    if (/^H[1-6]$/.test(tag)) {
      const text = squash(inlineText(el));
      if (text) out.push(`${"#".repeat(Number(tag[1]))} ${text}`);
    } else if (tag === "UL" || tag === "OL") {
      let n = 0;
      for (const li of Array.from(el.children)) {
        if (li.tagName !== "LI" || isHidden(li)) continue;
        n += 1;
        const bullet = `${"  ".repeat(depth)}${tag === "OL" ? `${n}.` : "-"} `;
        const text = inlineText(li).replace(/\n/g, " ");
        if (text) out.push(bullet + text);
        for (const nested of Array.from(li.children)) if (nested.tagName === "UL" || nested.tagName === "OL") blocks({ childNodes: [nested] } as unknown as Node, form, out, depth + 1);
      }
    } else if (tag === "BLOCKQUOTE") {
      const inner: string[] = [];
      blocks(el, form, inner);
      if (!inner.length) {
        const text = inlineText(el);
        if (text) inner.push(text);
      }
      out.push(...inner.map((l) => `> ${l}`));
    } else if (tag === "IFRAME" || tag === "VIDEO" || tag === "AUDIO") {
      const src = el.getAttribute("src") ?? el.querySelector("source")?.getAttribute("src");
      if (src) out.push(`[embed: ${src}]`);
    } else if (tag === "HR") {
      out.push("---");
    } else if (tag === "TR") {
      const cells = Array.from(el.children).map((c) => squash(inlineText(c))).filter(Boolean);
      if (cells.length) out.push(cells.join(" | "));
    } else if (tag === "P" || tag === "FIGCAPTION" || tag === "DT" || tag === "DD" || tag === "SUMMARY" || tag === "PRE" || tag === "TD" || tag === "TH") {
      const text = inlineText(el);
      if (text) out.push(text);
    } else {
      blocks(el, form, out, depth);
    }
  }
  flush();
}

/**
 * A page's `builder.html` (what visitors get) as a short Markdown outline:
 * headings `#`, paragraphs, list items, links `[text](href)`, images
 * `![alt]`, buttons, form fields `[field: label (type, required)]`. The lead
 * form placeholder becomes the page's form fields. Scripts, styles,
 * custom-code blocks and hidden elements are left out.
 */
export function pageOutline(html: string, form: PageForm = null): string {
  const { document } = new JSDOM(`<!DOCTYPE html><body>${html}</body>`).window;
  const out: string[] = [];
  blocks(document.body, form, out);
  return out.join("\n");
}

// ---------------------------------------------------------------- articles

type LexicalNode = {
  type?: string;
  text?: string;
  format?: number | string;
  tag?: string;
  listType?: string;
  url?: string;
  fields?: Record<string, unknown> & { url?: string; caption?: string; blockType?: string; doc?: unknown };
  value?: unknown;
  children?: LexicalNode[];
};

const BOLD = 1;
const ITALIC = 2;
const STRIKE = 4;

function lexInline(nodes: LexicalNode[] = []): string {
  return nodes
    .map((n) => {
      if (n.type === "text") {
        let t = n.text ?? "";
        const f = typeof n.format === "number" ? n.format : 0;
        if (!t.trim()) return t;
        if (f & STRIKE) t = `~~${t}~~`;
        if (f & ITALIC) t = `*${t}*`;
        if (f & BOLD) t = `**${t}**`;
        return t;
      }
      if (n.type === "linebreak") return "\n";
      if (n.type === "tab") return " ";
      if (n.type === "link" || n.type === "autolink") {
        const href = n.fields?.url ?? n.url;
        const text = lexInline(n.children);
        return href ? `[${text}](${href})` : text;
      }
      return lexInline(n.children);
    })
    .join("");
}

function uploadLine(n: LexicalNode): string {
  const doc = n.value && typeof n.value === "object" ? (n.value as { alt?: string; url?: string; id?: unknown }) : null;
  if (doc?.url) return `![${doc.alt ?? ""}](${doc.url})`;
  return `[media: ${String(doc?.id ?? n.value ?? "?")}]`;
}

function lexList(list: LexicalNode, out: string[], depth: number): void {
  let i = 0;
  for (const item of list.children ?? []) {
    const nested = (item.children ?? []).filter((c) => c.type === "list");
    const own = (item.children ?? []).filter((c) => c.type !== "list");
    const text = squash(lexInline(own));
    if (text) {
      i += 1;
      out.push(`${"  ".repeat(depth)}${list.listType === "number" ? `${i}.` : "-"} ${text}`);
    }
    for (const sub of nested) lexList(sub, out, depth + 1);
  }
}

function lexBlocks(nodes: LexicalNode[] = [], out: string[], depth = 0): void {
  for (const n of nodes) {
    switch (n.type) {
      case "heading": {
        const level = Number((n.tag ?? "h2").slice(1)) || 2;
        const text = squash(lexInline(n.children));
        if (text) out.push(`${"#".repeat(level)} ${text}`);
        break;
      }
      case "paragraph": {
        const text = lexInline(n.children).trim();
        if (text) out.push(text);
        break;
      }
      case "quote": {
        const text = lexInline(n.children).trim();
        if (text) out.push(text.split("\n").map((l) => `> ${l}`).join("\n"));
        break;
      }
      case "list": {
        // One entry per list, so its items stay on consecutive lines.
        const items: string[] = [];
        lexList(n, items, depth);
        if (items.length) out.push(items.join("\n"));
        break;
      }
      case "upload":
        out.push(uploadLine(n));
        break;
      case "block": {
        const f = n.fields ?? {};
        if (f.blockType === "embed" && f.url) out.push(`[embed: ${f.url}]${f.caption ? ` ${squash(String(f.caption))}` : ""}`);
        break;
      }
      case "horizontalrule":
        out.push("---");
        break;
      default:
        if (n.children) lexBlocks(n.children, out, depth);
    }
  }
}

/**
 * An article's Lexical body as Markdown: headings, paragraphs with bold,
 * italic, strikethrough and links, lists, quotes, images (`![alt](url)` when
 * the media is populated, else `[media: id]`) and embeds (`[embed: url]`).
 *
 * Written for the nodes of `fields/article-body.ts` rather than with
 * `convertLexicalToMarkdown` (research R7): that one needs the sanitised
 * Payload config and has no output for the embed block or media uploads.
 */
export function articleMarkdown(body: unknown): string {
  const root = (body as { root?: LexicalNode } | null)?.root;
  if (!root) return "";
  const out: string[] = [];
  lexBlocks(root.children, out);
  return out.join("\n\n");
}
