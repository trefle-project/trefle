/**
 * 026-mcp-draft-writes (research R8) — the page's HTML and CSS, exported by
 * GrapesJS itself, on the server.
 *
 * The public page serves `builder.html` and `builder.css`, which the editor
 * exports in the browser on every change. When the assistant changes a
 * page's texts, the server patches `projectData` and must produce the HTML
 * the editor would have saved: only GrapesJS's own export does that. It runs
 * here, headless, in a worker thread with its own jsdom globals, so the CMS
 * process never gets a `window` or a `document`.
 *
 * Loaded through tsx (`gjs-export.ts` starts it with `--import tsx`): it
 * imports the editor's own TypeScript modules, so the types registered here
 * are the ones the editor registers before it loads a page.
 */
import { parentPort } from "node:worker_threads";

import type { Component, Editor } from "grapesjs";
import { JSDOM } from "jsdom";

import type { ComponentJson, InlineNode, PageBlock } from "./page-texts";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", {
  pretendToBeVisual: true,
  url: "http://localhost/",
});
// GrapesJS reads these as globals. Node has its own `navigator`: replaced too.
const g = globalThis as Record<string, unknown>;
const win = dom.window as unknown as Record<string, unknown>;
g.window = win;
for (const key of ["document", "navigator", "location", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"]) {
  Object.defineProperty(g, key, { value: win[key], configurable: true, writable: true });
}
for (const key of Object.getOwnPropertyNames(win)) {
  if (/^(HTML|SVG|Node|Element|Event|Document|DOM|Text|Comment|CSS|Mutation|Range|Selection|Keyboard|Mouse|Custom)/.test(key) && !(key in g)) {
    g[key] = win[key];
  }
}

const [{ default: grapesjs }, { trefleLayoutPlugin }, { leadFormType }, { registerCustomCode, CUSTOM_CODE_BLOCK_ID }, { exportHtml }, { promoteEditableTexts }, texts] =
  await Promise.all([
    import("grapesjs"),
    import("@trefle/grapesjs-page-import/plugin"),
    import("../fields/grapesjs/leadFormType"),
    import("../fields/grapesjs/customCodeBlock"),
    import("../fields/grapesjs/exportHtml"),
    import("../fields/grapesjs/editableTexts"),
    import("./page-texts"),
  ]);

// Labels only name components in the editor's panels: they never reach the export.
const noHooks = { current: { isAdmin: false, getRow: () => undefined, onCreate: () => {}, onSave: () => {} } };
const words = { t: ((key: string) => key) as never, lang: "en" };

type ProjectData = Record<string, unknown>;
type Stored = { html: string; css: string };

/** A text block as the worker finds it (the host adds its reference). */
export type FoundBlock = { path: string; kind: PageBlock["kind"]; text: string; readOnly?: string };

/**
 * - `export`: the page's html/css (and, with `stored`, how they differ from it);
 * - `list`: its text blocks (and the same comparison);
 * - `patch`: the blocks at `changes[].path` get these components; the new
 *   projectData, html and css, the paths not found, and the comparison of
 *   the page *before* the change with `stored`.
 */
export type ExportRequest = { id: number; projectData: ProjectData; stored?: Stored } & (
  | { op: "export" }
  | { op: "list" }
  | { op: "patch"; changes: { path: string; components: ComponentJson[] }[] }
);
export type ExportResponse =
  | ({ id: number; difference?: string | null } & (
      | { op: "export"; html: string; css: string }
      | { op: "list"; blocks: FoundBlock[] }
      | { op: "patch"; html: string; css: string; projectData: ProjectData; missing: string[] }
    ))
  | { id: number; error: string };

/**
 * When is the export « the page as stored »? When they differ only in ways
 * that change nothing on the public page:
 *
 * - attribute order, and declaration order inside a CSS rule: `projectData`
 *   lives in a Postgres `jsonb` column, which keeps an object's keys in its
 *   own order (by length), so they come back in another order than the one
 *   they were created in — the editor, reopening the page, exports that
 *   order too;
 * - a bare `<div>` around the whole page (the editor's wrapper, which
 *   imports and starter templates do not write): the renderer peels it off
 *   (`extractWrapper`, apps/web/src/lib/render.ts);
 * - GrapesJS's base CSS (`protectedCss`) at the head of the CSS: the
 *   renderer's own reset is the same (apps/web/src/app/globals.css).
 */
const PROTECTED_CSS = "* { box-sizing: border-box; } body {margin: 0;}";

function canonicalHtml(html: string): string {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const top = tpl.content.childNodes;
  if (top.length === 1 && top[0] instanceof HTMLElement && top[0].tagName === "DIV" && top[0].attributes.length === 0) {
    tpl.innerHTML = top[0].innerHTML;
  }
  for (const el of Array.from(tpl.content.querySelectorAll("*"))) {
    const attrs = Array.from(el.attributes)
      .map((a) => [a.name, a.value] as const)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (const [name] of attrs) el.removeAttribute(name);
    for (const [name, value] of attrs) el.setAttribute(name, value);
  }
  return tpl.innerHTML;
}

function canonicalCss(css: string): string {
  return (css.startsWith(PROTECTED_CSS) ? css.slice(PROTECTED_CSS.length) : css).replace(/\{([^{}]*)\}/g, (_m, body: string) => {
    const decls = body
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .sort();
    return `{${decls.join(";")}}`;
  });
}

function firstDifference(label: string, a: string, b: string): string | undefined {
  if (a === b) return undefined;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return `${label} at ${i}: export «${a.slice(Math.max(0, i - 40), i + 80)}» stored «${b.slice(Math.max(0, i - 40), i + 80)}»`;
}

/** `undefined` when the export is the page as stored, else where they first differ (after the equivalences above). */
export function exportDifference(exported: { html: string; css: string }, stored: { html: string; css: string }): string | undefined {
  if (exported.html === stored.html && exported.css === stored.css) return undefined;
  return (
    firstDifference("html", canonicalHtml(exported.html), canonicalHtml(stored.html)) ??
    firstDifference("css", canonicalCss(exported.css), canonicalCss(stored.css))
  );
}

function open(projectData: ProjectData): { editor: Editor; close: () => void } {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const editor = grapesjs.init({
    headless: true,
    container,
    storageManager: false,
    plugins: [trefleLayoutPlugin, leadFormType, (ed) => registerCustomCode(ed, noHooks, words)],
    // Same load-time normalisation as the editor (editableTexts.ts).
    projectData: promoteEditableTexts(projectData),
  });
  return {
    editor,
    close: () => {
      editor.destroy();
      container.remove();
    },
  };
}

const exported = (editor: Editor): Stored => ({ html: exportHtml(editor.getHtml()), css: editor.getCss() ?? "" });

// ------------------------------------------------------------ text blocks

const TEXT_TYPES = new Set(["text", "link"]);

function inlineOf(cmp: Component): InlineNode {
  if (cmp.get("type") === "textnode") return { text: String(cmp.get("content") ?? "") };
  const attrs = { ...cmp.getAttributes() } as Record<string, string>;
  return { tag: String(cmp.get("tagName") ?? "div"), attrs, children: cmp.components().map(inlineOf) };
}

/** Every text block with its path (`p<page>.<i>.<j>…`): outermost text/link components, never inside custom code. */
function textBlocks(editor: Editor): { path: string; cmp: Component }[] {
  const found: { path: string; cmp: Component }[] = [];
  const walk = (cmp: Component, path: string) => {
    if (cmp.get("type") === CUSTOM_CODE_BLOCK_ID || cmp.getAttributes()["data-block"] === CUSTOM_CODE_BLOCK_ID) return;
    if (TEXT_TYPES.has(String(cmp.get("type")))) {
      found.push({ path, cmp });
      return;
    }
    cmp.components().forEach((child: Component, i: number) => walk(child, `${path}.${i}`));
  };
  editor.Pages.getAll().forEach((page, p) => {
    const root = page.getMainComponent();
    root.components().forEach((child: Component, i: number) => walk(child, `p${p}.${i}`));
  });
  return found;
}

function listBlocks(editor: Editor): FoundBlock[] {
  return textBlocks(editor).map(({ path, cmp }) => {
    const kind = texts.kindOf(String(cmp.get("tagName") ?? "div"));
    const { text, readOnly } = texts.toInline(cmp.components().map(inlineOf), cmp.get("type") === "link");
    return readOnly ? { path, kind, text, readOnly } : { path, kind, text };
  });
}

function handle(msg: ExportRequest): ExportResponse {
  const { editor, close } = open(msg.projectData);
  try {
    const before = exported(editor);
    const difference = msg.stored ? (exportDifference(before, msg.stored) ?? null) : undefined;
    if (msg.op === "export") return { id: msg.id, op: "export", ...before, difference };
    if (msg.op === "list") return { id: msg.id, op: "list", blocks: listBlocks(editor), difference };
    const byPath = new Map(textBlocks(editor).map((b) => [b.path, b.cmp]));
    const missing: string[] = [];
    for (const change of msg.changes) {
      const cmp = byPath.get(change.path);
      if (!cmp) missing.push(change.path);
      else cmp.components(change.components);
    }
    return {
      id: msg.id,
      op: "patch",
      ...exported(editor),
      projectData: editor.getProjectData() as ProjectData,
      missing,
      difference,
    };
  } finally {
    close();
  }
}

parentPort!.on("message", (msg: ExportRequest) => {
  try {
    parentPort!.postMessage(handle(msg) satisfies ExportResponse);
  } catch (err) {
    parentPort!.postMessage({ id: msg.id, error: err instanceof Error ? err.message : String(err) } satisfies ExportResponse);
  }
});
parentPort!.postMessage({ ready: true });
