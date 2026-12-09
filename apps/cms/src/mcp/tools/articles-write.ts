import type { PayloadRequest, Where } from "payload";
import { z } from "zod";

import { MARKDOWN_MAX, markdownToArticleBody, type MediaFinder } from "../markdown";
import { mergePending } from "../pending";
import { asCaller, relId, type McpTool } from "./common";
import { runWrite, toolError, type WriteOutcome } from "./write-common";

/**
 * 026-mcp-draft-writes (T029, contracts/mcp-write-tools.md, FR-010 to
 * FR-012) — blog articles written by an assistant, from Markdown.
 *
 * `trefle_create_article` always creates a draft. `trefle_update_article`
 * saves a draft directly and turns a change of a published article into its
 * pending change (body included), applied or discarded by a member. Neither
 * takes a status: publishing stays human. Everything runs with the key's
 * member's rights, through the guard of `src/access/mcp.ts`.
 */

const ID = z.number().int().positive();

/** Search engines cut longer titles and descriptions (warnings, not refusals). */
export const SEO_TITLE_SOFT = 60;
export const SEO_DESCRIPTION_SOFT = 160;
export const SEO_TITLE_MAX = 200;
export const SEO_DESCRIPTION_MAX = 500;

const SEO = z
  .object({
    metaTitle: z.string().max(SEO_TITLE_MAX).optional(),
    metaDescription: z.string().max(SEO_DESCRIPTION_MAX).optional(),
  })
  .strict();

const articleFields = {
  category: ID.optional().describe("Category id (trefle_list_articles or findCategories), of the article's domain"),
  title: z.string().trim().min(1).max(300).optional(),
  markdown: z
    .string()
    .max(MARKDOWN_MAX)
    .optional()
    .describe(
      "The whole body in Markdown, as trefle_get_article returns it: ## headings (h2–h4), **bold**, *italic*, ~~strike~~, links, lists, > quotes, " +
        "a line ![alt](url) for an image of the media library, a line [embed: url] caption for a video or sound. Tables and HTML are kept as text.",
    ),
  excerpt: z.string().max(1_000).optional(),
  publishedAt: z.iso.datetime({ offset: true }).optional().describe("Planned publication date (ISO). Does not publish."),
  authorName: z.string().max(200).optional(),
  language: z.union([ID, z.string().min(2).max(10)]).optional().describe("Language id or code, e.g. fr"),
  featuredImage: ID.nullable().optional().describe("Media id, or null to remove it"),
  slug: z.string().max(200).optional().describe("Lowercase letters, digits and hyphens; empty = from the title"),
  seo: SEO.optional(),
};

const createArgs = {
  domain: ID.describe("Domain id (findDomains)"),
  ...articleFields,
  category: ID.describe("Category id, of that domain"),
  title: z.string().trim().min(1).max(300),
  markdown: articleFields.markdown.unwrap(),
};

const updateArgs = { id: ID.describe("The article id"), ...articleFields };

type Doc = Record<string, unknown> & { id: number | string };

/** Media of the library by public URL or id, with the member's rights. */
export const mediaFinder =
  (req: PayloadRequest): MediaFinder =>
  async (urls, ids) => {
    const names = [...new Set(urls.map((u) => decodeURIComponent(u.split(/[?#]/)[0]!.split("/").pop() ?? "")).filter(Boolean))];
    const or: Where[] = [...(names.length ? [{ filename: { in: names } }] : []), ...(ids.length ? [{ id: { in: ids } }] : [])];
    if (!or.length) return { byUrl: new Map(), ids: new Set() };
    const found = await req.payload.find({ collection: "media", ...asCaller(req), where: { or }, depth: 0, limit: 200, select: { url: true, filename: true } });
    const docs = found.docs as unknown as { id: number; url?: string | null }[];
    const byUrl = new Map<string, number>();
    for (const u of urls) {
      const doc = docs.find((d) => d.url && (d.url === u || u.endsWith(d.url)));
      if (doc) byUrl.set(u, doc.id);
    }
    return { byUrl, ids: new Set(docs.map((d) => d.id).filter((id) => ids.includes(id))) };
  };

async function languageId(req: PayloadRequest, value: number | string | undefined): Promise<number | undefined> {
  if (value === undefined || typeof value === "number") return value;
  const found = await req.payload.find({ collection: "languages", ...asCaller(req), where: { code: { equals: value.toLowerCase() } }, depth: 0, limit: 1 });
  const id = found.docs[0]?.id;
  if (id == null) throw new Error(`language: no language with code « ${value} ».`);
  return Number(id);
}

async function checkCategory(req: PayloadRequest, category: number | undefined, domain: unknown): Promise<void> {
  if (category === undefined) return;
  const found = await req.payload.find({ collection: "categories", ...asCaller(req), where: { id: { equals: category } }, depth: 0, limit: 1 });
  const doc = found.docs[0] as Doc | undefined;
  if (!doc) throw new Error(`category: no category ${category}.`);
  if (String(relId(doc.domain)) !== String(relId(domain))) throw new Error(`category: category ${category} belongs to another domain.`);
}

export function seoWarnings(seo: { metaTitle?: string; metaDescription?: string } | undefined): string[] {
  const out: string[] = [];
  if (seo?.metaTitle && seo.metaTitle.length > SEO_TITLE_SOFT) out.push(`The SEO title has ${seo.metaTitle.length} characters; search engines show about ${SEO_TITLE_SOFT}.`);
  if (seo?.metaDescription && seo.metaDescription.length > SEO_DESCRIPTION_SOFT) {
    out.push(`The SEO description has ${seo.metaDescription.length} characters; search engines show about ${SEO_DESCRIPTION_SOFT}.`);
  }
  return out;
}

/** Flat `{ path: value }` of the given fields (body as Lexical), and what the Markdown could not keep. */
async function articleChanges(req: PayloadRequest, a: z.infer<z.ZodObject<typeof articleFields>>) {
  const flat: Record<string, unknown> = {};
  let dropped: string[] = [];
  if (a.markdown !== undefined) {
    const converted = await markdownToArticleBody(req.payload.config, a.markdown, mediaFinder(req));
    flat.body = converted.body;
    dropped = converted.dropped;
  }
  for (const name of ["title", "excerpt", "publishedAt", "authorName", "featuredImage", "slug", "category"] as const) {
    if (a[name] !== undefined) flat[name] = a[name];
  }
  if (a.language !== undefined) flat.language = await languageId(req, a.language);
  if (a.seo?.metaTitle !== undefined) flat["seo.metaTitle"] = a.seo.metaTitle;
  if (a.seo?.metaDescription !== undefined) flat["seo.metaDescription"] = a.seo.metaDescription;
  return { flat, dropped };
}

/** `{ path: value }` → nested data (`seo.metaTitle` → `{ seo: { metaTitle } }`). */
function nested(flat: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [path, value] of Object.entries(flat)) {
    const [head, tail] = path.split(".");
    if (tail) out[head!] = { ...(out[head!] as object | undefined), [tail]: value };
    else out[path] = value;
  }
  return out;
}

const adminPath = (id: number | string) => `/admin/collections/articles/${id}`;

export async function createArticle(raw: Record<string, unknown>, req: PayloadRequest) {
  const parsed = z.object(createArgs).strict().safeParse(raw);
  if (!parsed.success) return toolError(`${parsed.error.issues[0]?.path.join(".") || "input"}: ${parsed.error.issues[0]?.message}`);
  const a = parsed.data;
  return runWrite(req, "trefle_create_article", async (): Promise<WriteOutcome> => {
    await checkCategory(req, a.category, a.domain);
    const { flat, dropped } = await articleChanges(req, a);
    const doc = (await req.payload.create({
      collection: "articles",
      ...asCaller(req),
      depth: 0,
      data: { ...nested(flat), domain: a.domain, status: "draft" } as never,
    })) as unknown as Doc;
    return {
      saved: "draft",
      type: "article",
      id: doc.id,
      adminPath: adminPath(doc.id),
      fields: ["domain", ...Object.keys(flat)],
      warnings: seoWarnings(a.seo),
      extra: { dropped, path: doc.path ?? null },
    };
  });
}

export async function updateArticle(raw: Record<string, unknown>, req: PayloadRequest) {
  const parsed = z.object(updateArgs).strict().safeParse(raw);
  if (!parsed.success) return toolError(`${parsed.error.issues[0]?.path.join(".") || "input"}: ${parsed.error.issues[0]?.message}`);
  const { id, ...a } = parsed.data;
  if (!Object.values(a).some((v) => v !== undefined)) return toolError("Nothing to change: give at least one field.");
  return runWrite(req, "trefle_update_article", async (): Promise<WriteOutcome> => {
    const found = await req.payload.find({ collection: "articles", ...asCaller(req), where: { id: { equals: id } }, depth: 0, limit: 1 });
    const current = found.docs[0] as unknown as Doc | undefined;
    if (!current) throw new Error(`Article ${id} not found, or not visible to the key's member.`);
    await checkCategory(req, a.category, current.domain);
    const { flat, dropped } = await articleChanges(req, a);
    const warnings = seoWarnings(a.seo);

    if (current.status === "draft") {
      await req.payload.update({ collection: "articles", id, ...asCaller(req), depth: 0, data: nested(flat) as never });
      return { saved: "draft", type: "article", id, adminPath: adminPath(id), fields: Object.keys(flat), warnings, extra: { dropped } };
    }

    // Published: the change waits for a member (FR-016), the body with its Markdown for the review.
    const changes = a.markdown !== undefined ? { ...flat, bodyMarkdown: a.markdown } : flat;
    const pendingId = await mergePending(req, { collection: "articles", id, domain: current.domain, current }, changes);
    return { saved: "pending", type: "article", id, adminPath: adminPath(id), pendingId, fields: Object.keys(flat), warnings, extra: { dropped } };
  });
}

export const articleWriteTools: McpTool[] = [
  {
    name: "trefle_create_article",
    description:
      "Writes a new blog article as a DRAFT (never published: a member publishes it in the admin). Needs an open write window " +
      "(trefle_write_status). Body in Markdown, as trefle_get_article returns it. Answers the article id, its admin URL, and `dropped`: " +
      "kinds of content that were kept as plain text (tables, HTML…).",
    parameters: createArgs,
    handler: async (args, req) => createArticle(args, req),
  },
  {
    name: "trefle_update_article",
    description:
      "Changes a blog article: any field of trefle_create_article except the domain (give only what changes; `markdown` replaces the whole body). " +
      "A draft is saved at once. A PUBLISHED article is not changed: the change waits as a pending change that a member reviews, then applies " +
      "or discards in the admin (the answer gives its review URL). Never publishes, unpublishes or deletes. Needs an open write window.",
    parameters: updateArgs,
    handler: async (args, req) => updateArticle(args, req),
  },
];

