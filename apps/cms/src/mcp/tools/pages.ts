import type { PayloadRequest } from "payload";
import { z } from "zod";

import { capText, pageOutline, type PageForm } from "../text";
import { NOT_FOUND, and, asCaller, dayStart, json, paginated, rel, relId, type McpTool } from "./common";

/**
 * 025-mcp-read-access (T024, contracts/mcp-tools.md, data-model.md) — landing
 * pages as an assistant reads them: a summary per page, and one page with
 * its visible text. Never `builder.projectData`, `builder.css`, the raw HTML
 * nor page scripts (`customCode`): they are not even selected.
 */

const HOSTNAME = z.string().min(1).max(253).describe("Hostname of a domain, e.g. www.example.com");
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

/** Only what the summary and the detail need (keeps `builder.projectData` and `customCode` out). */
const SUMMARY_SELECT = {
  title: true,
  domain: true,
  path: true,
  status: true,
  pageType: true,
  language: true,
  experimentOf: true,
  publishedAt: true,
  updatedAt: true,
} as const;

const DETAIL_SELECT = {
  ...SUMMARY_SELECT,
  seo: true,
  confirmationPage: true,
  optInEmail: true,
  form: true,
  builder: { html: true },
} as const;

type PageDoc = Record<string, unknown> & { id: number | string };

const publicUrl = (host: string | null, path: unknown) => (host && typeof path === "string" ? `https://${host}${path}` : null);

export function pageSummary(doc: PageDoc) {
  const host = rel<string>(doc.domain, "hostname");
  return {
    id: doc.id,
    title: doc.title ?? null,
    domain: host,
    path: doc.path ?? null,
    publicUrl: publicUrl(host, doc.path),
    status: doc.status ?? null,
    pageType: doc.pageType ?? null,
    language: rel<string>(doc.language, "code"),
    variantOf: relId(doc.experimentOf),
    publishedAt: doc.publishedAt ?? null,
    updatedAt: doc.updatedAt ?? null,
  };
}

export function pageDetail(doc: PageDoc) {
  const seo = (doc.seo ?? {}) as Record<string, unknown>;
  const builder = (doc.builder ?? {}) as { html?: string | null };
  const { text, truncated } = capText(pageOutline(builder.html ?? "", (doc.form ?? null) as PageForm));
  return {
    ...pageSummary(doc),
    text,
    truncated,
    seo: {
      metaTitle: seo.metaTitle ?? null,
      metaDescription: seo.metaDescription ?? null,
      ogImage: rel<string>(seo.ogImage, "url"),
    },
    confirmationPage: doc.confirmationPage ? { id: relId(doc.confirmationPage), path: rel<string>(doc.confirmationPage, "path") } : null,
    optInEmail: doc.optInEmail ? { id: relId(doc.optInEmail), subject: rel<string>(doc.optInEmail, "subject") } : null,
  };
}

const listPagesArgs = {
  domain: HOSTNAME.optional(),
  status: z.enum(["draft", "published"]).optional(),
  pageType: z.enum(["subscription", "free", "confirmation"]).optional(),
  language: z.string().min(2).max(10).optional().describe("Language code, e.g. fr"),
  updatedSince: DAY.optional().describe("Pages changed on or after this day (YYYY-MM-DD, UTC)"),
  includeVariants: z.boolean().default(true).describe("Include A/B test variant pages"),
  q: z.string().min(1).max(200).optional().describe("Text in the title or the path"),
  limit: z.number().int().min(1).max(100).default(25),
  page: z.number().int().min(1).default(1),
};

export async function listPages(raw: Record<string, unknown>, req: PayloadRequest) {
  const a = z.object(listPagesArgs).parse(raw);
  const result = await req.payload.find({
    collection: "pages",
    ...asCaller(req),
    depth: 1,
    limit: a.limit,
    page: a.page,
    sort: "-updatedAt",
    select: SUMMARY_SELECT,
    where: and([
      a.domain ? { "domain.hostname": { equals: a.domain.toLowerCase() } } : null,
      a.status ? { status: { equals: a.status } } : null,
      a.pageType ? { pageType: { equals: a.pageType } } : null,
      a.language ? { "language.code": { equals: a.language } } : null,
      a.updatedSince ? { updatedAt: { greater_than_equal: dayStart(a.updatedSince) } } : null,
      a.includeVariants ? null : { experimentOf: { exists: false } },
      a.q ? { or: [{ title: { like: a.q } }, { path: { like: a.q } }] } : null,
    ]),
  });
  return paginated(result as unknown as { docs: PageDoc[]; page?: number; totalPages: number; totalDocs: number }, pageSummary);
}

const getPageArgs = {
  id: z.number().int().positive().optional().describe("The page id"),
  domain: HOSTNAME.optional().describe("With path: the page's domain"),
  path: z.string().startsWith("/").max(500).optional().describe("With domain: the page's path, / for the home page"),
};

export async function getPage(raw: Record<string, unknown>, req: PayloadRequest) {
  const a = z
    .object(getPageArgs)
    .refine((v) => v.id != null || (v.domain && v.path), { message: "Give id, or domain and path" })
    .parse(raw);
  const result = await req.payload.find({
    collection: "pages",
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
  const doc = result.docs[0] as unknown as PageDoc | undefined;
  return doc ? pageDetail(doc) : NOT_FOUND;
}

export const pageTools: McpTool[] = [
  {
    name: "trefle_list_pages",
    description:
      "Lists the workspace's landing pages the key's member can see: title, domain, path, public URL, status, type, language, " +
      "A/B variant of, dates. Filters: domain, status, pageType, language, updatedSince, includeVariants, q. Paginated, newest change first.",
    parameters: listPagesArgs,
    handler: async (args, req) => json(await listPages(args, req)),
  },
  {
    name: "trefle_get_page",
    description:
      "One landing page by id, or by domain and path: its summary, its visible text as a Markdown outline (form fields included, " +
      "at most 40 000 characters, `truncated` when cut), SEO, confirmation page and opt-in e-mail. " +
      "Answers {\"error\":\"not-found\"} when the page does not exist or is not visible to the member.",
    parameters: getPageArgs,
    handler: async (args, req) => json(await getPage(args, req)),
  },
];
