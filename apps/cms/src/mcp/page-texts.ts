import { createHash } from "node:crypto";

/**
 * 026-mcp-draft-writes (T044, research R8, contracts/mcp-write-tools.md) —
 * a page's texts as the assistant reads and writes them.
 *
 * A **block** is a text the editor lets a member edit in place: a component
 * of type `text` or `link` (after the editor's own load-time rules), not
 * inside another one, never inside custom code; plus the form's field labels
 * and submit label. Its **reference** is `<path>~<hash>`: where it sits
 * (`p0.3.1` in the page's components, `form.fields.2.label`,
 * `form.submitLabel`) and the first 8 hex of the SHA-256 of its text, so a
 * write naming a block that moved or changed is refused (FR-015).
 *
 * Texts use a small inline notation: `**bold**`, `*italic*`,
 * `[label](url)`, a line break as a new line; `\` escapes `\ * [ ]`. A block
 * whose content uses anything else (a span, an underline, a styled link…)
 * is listed read-only: rewriting it would lose that formatting.
 *
 * The GrapesJS side (walking and patching the components) runs in the export
 * worker (gjs-export.worker.ts); this module is pure.
 */

export type BlockKind = "heading" | "paragraph" | "button" | "list-item" | "form-label" | "text";

export type PageBlock = { ref: string; path: string; kind: BlockKind; text: string; readOnly?: string };

/** A block's inline content, as the worker reads it from the components. */
export type InlineNode = { text: string } | { tag: string; attrs: Record<string, string>; children: InlineNode[] };

/** GrapesJS component JSON, as the worker puts it back. */
export type ComponentJson = { type?: string; tagName?: string; content?: string; attributes?: Record<string, string>; components?: ComponentJson[] };

/** Prefix of a page text's path in a pending change's fields (`text:p0.3.1`, `text:form.submitLabel`). */
export const TEXT_FIELD = "text:";

export const hashText = (text: string) => createHash("sha256").update(text, "utf8").digest("hex").slice(0, 8);
export const refOf = (path: string, text: string) => `${path}~${hashText(text)}`;

export function parseRef(ref: string): { path: string; hash: string } | null {
  const m = /^(.+)~([0-9a-f]{8})$/.exec(ref);
  return m ? { path: m[1]!, hash: m[2]! } : null;
}

export function kindOf(tagName: string): BlockKind {
  const tag = tagName.toLowerCase();
  if (/^h[1-6]$/.test(tag)) return "heading";
  if (tag === "p") return "paragraph";
  if (tag === "li") return "list-item";
  if (tag === "a" || tag === "button") return "button";
  return "text";
}

// ------------------------------------------------------------------ links

/**
 * Link targets the notation keeps: web and mail addresses, phone numbers, a
 * path on the site, an anchor in the page (`#form`), and the confirmation
 * page's unsubscribe placeholder. No spaces or `)` (they would end the link).
 */
export function isAllowedHref(href: string): boolean {
  if (!href || /[\s()]/.test(href)) return false;
  return /^(https?:\/\/[^/]|mailto:|tel:)/i.test(href) || /^\/(?!\/)/.test(href) || /^#[\w-]+$/.test(href) || href === "{{unsubscribeUrl}}";
}

// --------------------------------------------------------------- reading

const escapeText = (s: string) => s.replace(/[\\*[\]]/g, (c) => `\\${c}`);
const SIMPLE = { b: "**", strong: "**", i: "*", em: "*" } as const;

/**
 * A block's text in the notation, or why it can't be written back
 * (`readOnly`). Runs of white space count as one space, as on the page.
 */
export function toInline(children: InlineNode[], inLink = false): { text: string; readOnly?: string } {
  let readOnly: string | undefined;
  const walk = (nodes: InlineNode[], linked: boolean): string =>
    nodes
      .map((n) => {
        if ("text" in n) return escapeText(n.text.replace(/\s+/g, " "));
        const tag = n.tag.toLowerCase();
        const attrNames = Object.keys(n.attrs);
        if (tag === "br" && !attrNames.length) return "\n";
        if (tag in SIMPLE && !attrNames.length) {
          const mark = SIMPLE[tag as keyof typeof SIMPLE];
          return `${mark}${walk(n.children, linked)}${mark}`;
        }
        if (tag === "a" && !linked && attrNames.length === 1 && isAllowedHref(n.attrs.href ?? "")) {
          return `[${walk(n.children, true)}](${n.attrs.href})`;
        }
        readOnly ??= tag === "a" ? "a link with other settings than its address" : `formatting the assistant cannot keep (<${tag}>)`;
        return walk(n.children, linked);
      })
      .join("");
  const text = walk(children, inLink)
    .replace(/ *\n */g, "\n")
    .trim();
  return readOnly ? { text, readOnly } : { text };
}

// --------------------------------------------------------------- writing

const textNode = (content: string): ComponentJson => ({ type: "textnode", content });

/** Index of the next unescaped `marker` from `i`; for `*`, a `**` is skipped over. */
function findClosing(s: string, i: number, marker: "**" | "*"): number {
  for (let j = i; j < s.length; j++) {
    if (s[j] === "\\") {
      j++;
      continue;
    }
    // `***`: an italic ends just before the bold does (`**a *b***`).
    if (marker === "**" && s.startsWith("***", j)) return j + 1;
    if (marker === "**" && s.startsWith("**", j)) return j;
    if (marker === "*" && s[j] === "*") {
      if (s[j + 1] === "*") {
        j++;
        continue;
      }
      return j;
    }
  }
  return -1;
}

/**
 * The components for a text in the notation. Anything that is not the
 * notation stays literal text (GrapesJS escapes it on export): `<script>` is
 * shown as typed. Links are not nested (`links: false` inside a link or a
 * button block); a link with any other address stays literal.
 */
export function fromInline(input: string, links = true): ComponentJson[] {
  const s = input.replace(/\r\n?/g, "\n");
  const out: ComponentJson[] = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push(textNode(buf));
    buf = "";
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === "\\" && i + 1 < s.length && "\\*[]".includes(s[i + 1]!)) {
      buf += s[++i];
      continue;
    }
    if (c === "\n") {
      flush();
      out.push({ tagName: "br" });
      continue;
    }
    if (c === "*") {
      const marker = s.startsWith("**", i) ? "**" : "*";
      const end = findClosing(s, i + marker.length, marker);
      if (end > i + marker.length) {
        flush();
        out.push({ tagName: marker === "**" ? "b" : "i", components: fromInline(s.slice(i + marker.length, end), links) });
        i = end + marker.length - 1;
        continue;
      }
      buf += marker;
      i += marker.length - 1;
      continue;
    }
    if (c === "[" && links) {
      const m = /^\[((?:\\.|[^\]\\])+)\]\(([^()\s]+)\)/.exec(s.slice(i));
      if (m && isAllowedHref(m[2]!)) {
        flush();
        out.push({ type: "link", attributes: { href: m[2]! }, components: fromInline(m[1]!, false) });
        i += m[0].length - 1;
        continue;
      }
    }
    buf += c;
  }
  flush();
  return out;
}

// ------------------------------------------------------------- the form

type FormLike = { fields?: { label?: string | null }[] | null; submitLabel?: string | null } | null | undefined;

/** The form's labels as blocks: plain texts (no notation), never read-only. */
export function formBlocks(form: FormLike): PageBlock[] {
  const blocks: PageBlock[] = (form?.fields ?? []).map((f, i) => {
    const path = `form.fields.${i}.label`;
    const text = f?.label ?? "";
    return { ref: refOf(path, text), path, kind: "form-label" as const, text };
  });
  const submit = form?.submitLabel ?? "";
  blocks.push({ ref: refOf("form.submitLabel", submit), path: "form.submitLabel", kind: "form-label", text: submit });
  return blocks;
}

export const isFormPath = (path: string) => path.startsWith("form.");

/**
 * The form's labels with these changed (`path` → plain text), as update data:
 * `fields` and `submitLabel` only (the MCP guard allows nothing else; Payload
 * keeps the group's other fields). `null` when none is a form path.
 */
export function patchForm(form: FormLike, changes: { path: string; text: string }[]): { fields: NonNullable<NonNullable<FormLike>["fields"]>; submitLabel: string | null } | null {
  const mine = changes.filter((c) => isFormPath(c.path));
  if (!mine.length) return null;
  const fields = [...(form?.fields ?? [])].map((f) => ({ ...f }));
  let submitLabel = form?.submitLabel ?? null;
  for (const { path, text } of mine) {
    const m = /^form\.fields\.(\d+)\.label$/.exec(path);
    if (m && fields[Number(m[1])]) fields[Number(m[1])]!.label = text;
    else if (path === "form.submitLabel") submitLabel = text || null;
  }
  return { fields, submitLabel };
}
