import type { PayloadRequest } from "payload";
import { z } from "zod";

import { articleMarkdown, capText } from "../text";
import { NOT_FOUND, and, asCaller, dayStart, json, paginated, rel, type McpTool } from "./common";

/**
 * 025-mcp-read-access (T025, contracts/mcp-tools.md, data-model.md) — blog
 * articles as an assistant reads them. Never `bodyHtml` (the body is given
 * as Markdown) and never the archived comments, which hold names from the
 * old site: only how many there are.
 */

const HOSTNAME = z.string().min(1).max(253).describe("Hostname of a domain, e.g. www.example.com");
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

const SUMMARY_SELECT = {
  title: true,
  domain: true,
  path: true,
  status: true,
  category: true,
  language: true,
  excerpt: true,
  publishedAt: true,
  updatedAt: true,
} as const;

/** `archivedComments` with its row ids only: enough to count, nothing personal. */
const DETAIL_SELECT = {
  ...SUMMARY_SELECT,
  body: true,
  seo: true,
  featuredImage: true,
  authorName: true,
  archivedComments: { id: true },
} as const;

type ArticleDoc = Record<string, unknown> & { id: number | string };

export function articleSummary(doc: ArticleDoc) {
  const category = doc.category && typeof doc.category === "object" ? { name: rel<string>(doc.category, "name"), slug: rel<string>(doc.category, "slug") } : null;
  return {
    id: doc.id,
    title: doc.title ?? null,
    domain: rel<string>(doc.domain, "hostname"),
    path: doc.path ?? null,
    status: doc.status ?? null,
    category,
    language: rel<string>(doc.language, "code"),
    excerpt: doc.excerpt ?? null,
    publishedAt: doc.publishedAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

export function articleDetail(doc: ArticleDoc) {
  const seo = (doc.seo ?? {}) as Record<string, unknown>;
  const { text, truncated } = capText(articleMarkdown(doc.body));
  return {
    ...articleSummary(doc),
    body: text,
    truncated,
    seo: { metaTitle: seo.metaTitle ?? null, metaDescription: seo.metaDescription ?? null },
    featuredImage: rel<string>(doc.featuredImage, "url"),
    authorName: doc.authorName ?? null,
    archivedCommentsCount: Array.isArray(doc.archivedComments) ? doc.archivedComments.length : 0,
  };
}

const listArticlesArgs = {
  domain: HOSTNAME.optional(),
  category: z.string().min(1).max(200).optional().describe("Category slug or name"),
  status: z.enum(["draft", "published"]).optional(),
  language: z.string().min(2).max(10).optional().describe("Language code, e.g. fr"),
  publishedFrom: DAY.optional().describe("Published on or after this day (YYYY-MM-DD, UTC)"),
  publishedTo: DAY.optional().describe("Published on or before this day (YYYY-MM-DD, UTC)"),
  q: z.string().min(1).max(200).optional().describe("Text in the title"),
  limit: z.number().int().min(1).max(100).default(25),
  page: z.number().int().min(1).default(1),
};

/** The end of a UTC day, for `less_than_equal`. */
const dayEnd = (day: string) => new Date(`${day}T23:59:59.999Z`).toISOString();

export async function listArticles(raw: Record<string, unknown>, req: PayloadRequest) {
  const a = z.object(listArticlesArgs).parse(raw);
  const result = await req.payload.find({
    collection: "articles",
    ...asCaller(req),
    depth: 1,
    limit: a.limit,
    page: a.page,
    sort: "-publishedAt",
    select: SUMMARY_SELECT,
    where: and([
      a.domain ? { "domain.hostname": { equals: a.domain.toLowerCase() } } : null,
      a.category ? { or: [{ "category.slug": { equals: a.category } }, { "category.name": { equals: a.category } }] } : null,
      a.status ? { status: { equals: a.status } } : null,
      a.language ? { "language.code": { equals: a.language } } : null,
      a.publishedFrom ? { publishedAt: { greater_than_equal: dayStart(a.publishedFrom) } } : null,
      a.publishedTo ? { publishedAt: { less_than_equal: dayEnd(a.publishedTo) } } : null,
      a.q ? { title: { like: a.q } } : null,
    ]),
  });
  return paginated(result as unknown as { docs: ArticleDoc[]; page?: number; totalPages: number; totalDocs: number }, articleSummary);
}

const getArticleArgs = {
  id: z.number().int().positive().optional().describe("The article id"),
  domain: HOSTNAME.optional().describe("With path: the article's domain"),
  path: z.string().startsWith("/").max(500).optional().describe("With domain: the article's path"),
};

export async function getArticle(raw: Record<string, unknown>, req: PayloadRequest) {
  const a = z
    .object(getArticleArgs)
    .refine((v) => v.id != null || (v.domain && v.path), { message: "Give id, or domain and path" })
    .parse(raw);
  const result = await req.payload.find({
    collection: "articles",
    ...asCaller(req),
    depth: 1,
    limit: 1,
    pagination: false,
    select: DETAIL_SELECT,
    where:
      a.id != null
        ? { id: { equals: a.id } }
        : and([{ "domain.hostname": { equals: a.domain!.toLowerCase() } }, { path: { equals: a.path } }]),
  });
  const doc = result.docs[0] as unknown as ArticleDoc | undefined;
  return doc ? articleDetail(doc) : NOT_FOUND;
}

export const articleTools: McpTool[] = [
  {
    name: "trefle_list_articles",
    description:
      "Lists the workspace's blog articles the key's member can see: title, domain, path, status, category, language, excerpt, dates. " +
      "Filters: domain, category (slug or name), status, language, publishedFrom, publishedTo, q. Paginated, newest first.",
    parameters: listArticlesArgs,
    handler: async (args, req) => json(await listArticles(args, req)),
  },
  {
    name: "trefle_get_article",
    description:
      "One blog article by id, or by domain and path: its summary, its body as Markdown (at most 40 000 characters, `truncated` when cut), " +
      "SEO, featured image URL, author name and how many archived comments it has (never the comments). " +
      "Answers {\"error\":\"not-found\"} when the article does not exist or is not visible to the member.",
    parameters: getArticleArgs,
    handler: async (args, req) => json(await getArticle(args, req)),
  },
];
