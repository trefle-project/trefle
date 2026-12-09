import { APIError } from "payload";

import { listTextBlocks, patchTextBlocks, type Exported } from "./gjs-export";
import { formBlocks, fromInline, isFormPath, parseRef, patchForm, refOf, type PageBlock } from "./page-texts";

/**
 * 026-mcp-draft-writes (T044, T046, T047) — a stored page's text blocks, and
 * the page data once some of them change. Shared by the assistant's tools
 * (tools/page-texts.ts) and the member's « Apply » (pending.ts).
 */

type Json = Record<string, unknown>;
type FormLike = Parameters<typeof formBlocks>[0];
export type PageDoc = Json & {
  id: number | string;
  builder?: { projectData?: Json | null; html?: string | null; css?: string | null } | null;
  form?: FormLike;
};

export const NOT_EXPORTABLE = "This page must be saved once in the editor before its texts can be changed.";
export const STALE = "The page changed since you read it. Read it again with trefle_get_page_texts.";

/** The page can't be re-exported as it is served: its texts are not changed (research R8). */
export class PageNotExportable extends APIError {
  constructor(public readonly difference: string) {
    super(NOT_EXPORTABLE, 409, { difference });
  }
}

const projectDataOf = (page: PageDoc): Json | null => {
  const pd = page.builder?.projectData;
  return pd && typeof pd === "object" && Object.keys(pd).length ? pd : null;
};
const storedOf = (page: PageDoc): Exported => ({ html: page.builder?.html ?? "", css: page.builder?.css ?? "" });

/**
 * The page's blocks (builder texts, then the form's labels) and the
 * fidelity gate's answer: `difference` is null when the page re-exports as
 * it is served. A page without builder content has only its form's labels.
 */
export async function readBlocks(page: PageDoc): Promise<{ blocks: PageBlock[]; difference: string | null }> {
  const projectData = projectDataOf(page);
  const found = projectData ? await listTextBlocks(projectData, storedOf(page)) : { blocks: [], difference: null };
  const blocks: PageBlock[] = found.blocks.map((b) => ({ ref: refOf(b.path, b.text), ...b }));
  return { blocks: [...blocks, ...formBlocks(page.form)], difference: found.difference };
}

export type TextChange = { block: PageBlock; text: string };

/**
 * The blocks these references name. The whole call is refused (`error`)
 * when one is unknown or stale, or names a read-only block; a block named
 * twice keeps its last text.
 */
export function resolveRefs(blocks: PageBlock[], changes: { ref: string; text: string }[]): { changes: TextChange[] } | { error: string } {
  const byPath = new Map(blocks.map((b) => [b.path, b]));
  const out = new Map<string, TextChange>();
  for (const { ref, text } of changes) {
    const parsed = parseRef(ref);
    const block = parsed ? byPath.get(parsed.path) : undefined;
    if (!parsed || !block || block.ref !== ref) return { error: `${STALE} (${ref})` };
    if (block.readOnly) return { error: `${ref}: this block has ${block.readOnly}; change it in the editor.` };
    out.set(block.path, { block, text });
  }
  return { changes: [...out.values()] };
}

/**
 * The page data to save once these blocks hold these texts: `builder`
 * (projectData, html, css, re-exported) when a builder text changes, `form`
 * when a label does. Builder texts on a page that does not re-export as it
 * is served are refused (PageNotExportable). `missing`: builder paths no
 * longer on the page (skipped).
 */
export async function pageDataWith(page: PageDoc, changes: { path: string; kind: PageBlock["kind"]; text: string }[]): Promise<{ data: Json; missing: string[] }> {
  const data: Json = {};
  const form = patchForm(page.form, changes);
  if (form) data.form = form;
  const builderChanges = changes.filter((c) => !isFormPath(c.path));
  let missing: string[] = [];
  if (builderChanges.length) {
    const projectData = projectDataOf(page);
    if (!projectData) return { data, missing: builderChanges.map((c) => c.path) };
    const patched = await patchTextBlocks(
      projectData,
      storedOf(page),
      // A link or button block holds no links of its own.
      builderChanges.map((c) => ({ path: c.path, components: fromInline(c.text, c.kind !== "button") })),
    );
    if (patched.difference !== null) throw new PageNotExportable(patched.difference);
    missing = patched.missing;
    data.builder = { projectData: patched.projectData, html: patched.html, css: patched.css };
  }
  return { data, missing };
}
