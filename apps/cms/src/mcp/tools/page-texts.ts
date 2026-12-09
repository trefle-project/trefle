import type { PayloadRequest } from "payload";
import { z } from "zod";

import { mergePending } from "../pending";
import { NOT_EXPORTABLE, PageNotExportable, pageDataWith, readBlocks, resolveRefs, type PageDoc } from "../page-text-blocks";
import { TEXT_FIELD, isFormPath } from "../page-texts";
import { NOT_FOUND, asCaller, json, type McpTool } from "./common";
import { runWrite, toolError, type WriteOutcome } from "./write-common";

/**
 * 026-mcp-draft-writes (T046, contracts/mcp-write-tools.md, US5) — a page's
 * texts: read them as blocks with references, rewrite some. Layout, styles,
 * images, form fields and custom code are never touched: only the blocks'
 * contents change, and the page is re-exported by GrapesJS (research R8).
 */

const ID = z.number().int().positive();
export const MAX_TEXT = 5000;

const PAGE_SELECT = { title: true, path: true, status: true, updatedAt: true, domain: true, builder: true, form: true } as const;

async function findPage(req: PayloadRequest, id: number): Promise<PageDoc | null> {
  const found = await req.payload.find({ collection: "pages", ...asCaller(req), where: { id: { equals: id } }, depth: 0, limit: 1, select: PAGE_SELECT });
  return (found.docs[0] as unknown as PageDoc | undefined) ?? null;
}

const getArgs = { id: ID.describe("The page (trefle_list_pages)") };

export async function getPageTexts(raw: Record<string, unknown>, req: PayloadRequest) {
  const { id } = z.object(getArgs).strict().parse(raw);
  const page = await findPage(req, id);
  if (!page) return NOT_FOUND;
  const { blocks, difference } = await readBlocks(page);
  return {
    page: { id: page.id, title: page.title ?? null, path: page.path ?? null, status: page.status ?? null, updatedAt: page.updatedAt ?? null },
    blocks: blocks.map(({ ref, kind, text, readOnly, path }) => ({
      ref,
      kind,
      text,
      ...(readOnly ? { readOnly } : difference !== null && !isFormPath(path) ? { readOnly: "the page must be saved once in the editor" } : {}),
    })),
    ...(difference !== null ? { notice: `${NOT_EXPORTABLE} Its form labels can still be changed.` } : {}),
  };
}

const setArgs = {
  id: ID.describe("The page (trefle_list_pages)"),
  changes: z
    .array(
      z
        .object({
          ref: z.string().min(1).max(200).describe("A block's ref, from trefle_get_page_texts"),
          text: z.string().max(MAX_TEXT).describe("The new text: plain text with **bold**, *italic*, [label](url); a new line is a line break"),
        })
        .strict(),
    )
    .min(1)
    .max(100),
};

export async function setPageTexts(raw: Record<string, unknown>, req: PayloadRequest) {
  const parsed = z.object(setArgs).strict().safeParse(raw);
  if (!parsed.success) return toolError(`${parsed.error.issues[0]?.path.join(".") || "input"}: ${parsed.error.issues[0]?.message}`);
  const { id, changes: asked } = parsed.data;

  return runWrite(req, "trefle_set_page_texts", async (): Promise<WriteOutcome> => {
    const page = await findPage(req, id);
    if (!page) throw new Error(`Page ${id} not found, or not visible to the key's member.`);
    const { blocks, difference } = await readBlocks(page);
    const resolved = resolveRefs(blocks, asked);
    if ("error" in resolved) throw new Error(resolved.error);
    const changes = resolved.changes.filter((c) => c.text !== c.block.text);
    if (!changes.length) throw new Error("Nothing to change: every text given is the block's current text.");
    if (difference !== null && changes.some((c) => !isFormPath(c.block.path))) throw new PageNotExportable(difference);

    const adminPath = `/admin/collections/pages/${id}`;
    const fields = changes.map((c) => `${TEXT_FIELD}${c.block.path}`);
    const warnings = changes.filter((c) => !c.text.trim()).map((c) => `${c.block.ref}: the text is empty.`);

    if (page.status === "draft") {
      const { data } = await pageDataWith(
        page,
        changes.map((c) => ({ path: c.block.path, kind: c.block.kind, text: c.text })),
      );
      await req.payload.update({ collection: "pages", id, ...asCaller(req), depth: 0, data: data as never });
      return { saved: "draft", type: "page", id, adminPath, fields, warnings };
    }
    const proposed = Object.fromEntries(changes.map((c) => [`${TEXT_FIELD}${c.block.path}`, c.text]));
    const bases = Object.fromEntries(changes.map((c) => [`${TEXT_FIELD}${c.block.path}`, c.block.text]));
    const pendingId = await mergePending(req, { collection: "pages", id, domain: page.domain, current: page }, proposed, bases);
    return { saved: "pending", type: "page", id, adminPath, pendingId, fields, warnings };
  });
}

export const pageTextTools: McpTool[] = [
  {
    name: "trefle_get_page_texts",
    description:
      "A landing page's texts as blocks (headings, paragraphs, buttons, list items, form labels), each with a `ref` to give to " +
      "trefle_set_page_texts. Texts use **bold**, *italic* and [label](url); a block marked readOnly can only be changed in the editor. " +
      "Answers {\"error\":\"not-found\"} when the page does not exist or is not visible to the member.",
    parameters: getArgs,
    handler: async (args, req) => json(await getPageTexts(args, req)),
  },
  {
    name: "trefle_set_page_texts",
    description:
      "Rewrites some text blocks of a landing page (1 to 100), by the refs trefle_get_page_texts gave. Only those texts change: layout, " +
      "styles, images, form fields and custom code stay as they are. Text: plain, with **bold**, *italic*, [label](url) (http, https, " +
      "mailto, tel, a /path or a #anchor); anything else is shown as typed. If the page changed since it was read, the whole call is " +
      "refused: read it again. A draft is saved at once; on a PUBLISHED page the change waits for a member's review. Needs an open " +
      "write window (trefle_write_status).",
    parameters: setArgs,
    handler: async (args, req) => setPageTexts(args, req),
  },
];
