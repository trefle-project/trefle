import type { PayloadRequest } from "payload";
import { z } from "zod";

import { mergePending } from "../pending";
import { SEO_DESCRIPTION_MAX, SEO_TITLE_MAX, seoWarnings } from "./articles-write";
import { asCaller, type McpTool } from "./common";
import { runWrite, toolError, type WriteOutcome } from "./write-common";

/**
 * 026-mcp-draft-writes (T037, contracts/mcp-write-tools.md, FR-013) — the
 * SEO fields of a page or an article: title, description, and a page's
 * share image. A draft is saved at once; on a published item the change
 * waits as its pending change (merged with any other change of that item).
 */

const ID = z.number().int().positive();

const seoArgs = {
  target: z
    .object({ type: z.enum(["page", "article"]), id: ID })
    .strict()
    .describe("The page or article (trefle_list_pages, trefle_list_articles)"),
  metaTitle: z.string().max(SEO_TITLE_MAX).optional().describe("SEO title; about 60 characters are shown by search engines"),
  metaDescription: z.string().max(SEO_DESCRIPTION_MAX).optional().describe("SEO description; about 160 characters are shown"),
  ogImage: ID.nullable().optional().describe("Pages only: share image, a media id (findMedia), or null to remove it"),
};

type Doc = Record<string, unknown> & { id: number | string };

const COLLECTION = { page: "pages", article: "articles" } as const;

export async function setSeo(raw: Record<string, unknown>, req: PayloadRequest) {
  const parsed = z.object(seoArgs).strict().safeParse(raw);
  if (!parsed.success) return toolError(`${parsed.error.issues[0]?.path.join(".") || "input"}: ${parsed.error.issues[0]?.message}`);
  const { target, ...a } = parsed.data;
  if (a.ogImage !== undefined && target.type === "article") return toolError("ogImage: articles have no share image of their own; use featuredImage with trefle_update_article.");
  const flat: Record<string, unknown> = {};
  for (const name of ["metaTitle", "metaDescription", "ogImage"] as const) if (a[name] !== undefined) flat[`seo.${name}`] = a[name];
  if (!Object.keys(flat).length) return toolError("Nothing to change: give metaTitle, metaDescription or ogImage.");

  const collection = COLLECTION[target.type];
  return runWrite(req, "trefle_set_seo", async (): Promise<WriteOutcome> => {
    const found = await req.payload.find({ collection, ...asCaller(req), where: { id: { equals: target.id } }, depth: 0, limit: 1 });
    const current = found.docs[0] as unknown as Doc | undefined;
    if (!current) throw new Error(`${target.type === "page" ? "Page" : "Article"} ${target.id} not found, or not visible to the key's member.`);
    if (a.ogImage != null) {
      const media = await req.payload.find({ collection: "media", ...asCaller(req), where: { id: { equals: a.ogImage } }, depth: 0, limit: 1 });
      if (!media.docs.length) throw new Error(`ogImage: no media ${a.ogImage}.`);
    }
    const adminPath = `/admin/collections/${collection}/${target.id}`;
    const warnings = seoWarnings(a);
    const fields = Object.keys(flat);
    const seo = Object.fromEntries(fields.map((path) => [path.slice(4), flat[path]]));

    if (current.status === "draft") {
      await req.payload.update({ collection, id: target.id, ...asCaller(req), depth: 0, data: { seo } as never });
      return { saved: "draft", type: target.type, id: target.id, adminPath, fields, warnings };
    }
    const pendingId = await mergePending(req, { collection, id: target.id, domain: current.domain, current }, flat);
    return { saved: "pending", type: target.type, id: target.id, adminPath, pendingId, fields, warnings };
  });
}

export const seoTools: McpTool[] = [
  {
    name: "trefle_set_seo",
    description:
      "Sets the SEO title, SEO description (and, for a page, its share image) of a page or an article. Limits: title 200, description 500 " +
      "characters; a warning above 60 / 160 (search engines cut them). A draft is saved at once; on a PUBLISHED item the change waits for a " +
      "member's review (the answer gives its review URL). Needs an open write window (trefle_write_status).",
    parameters: seoArgs,
    handler: async (args, req) => setSeo(args, req),
  },
];
