import { get, type Paginated } from "./index";

/**
 * 024-blog (research R4) — the renderer's blog queries. Visitors only ever
 * see visible articles: `status = published AND publishedAt <= now`. Every
 * fetch carries `domain:<id>`, so an article, category or redirect change
 * revalidates them with the domain's pages (and purges the edge copies).
 *
 * « now » is rounded down to the minute: the URL (and so the fetch cache
 * key) stays the same for a minute instead of changing on every request.
 */

export type BlogMedia = { id: number; url?: string | null; alt?: string | null; width?: number | null; height?: number | null; mimeType?: string | null };
export type BlogCategory = { id: number; name: string; slug: string; description?: string | null; articleOrder?: "newest" | "oldest" | null };
export type BlogArticle = {
  id: number;
  title: string;
  slug: string;
  path: string;
  publishedAt: string;
  updatedAt: string;
  createdAt?: string;
  excerpt?: string | null;
  bodyHtml?: string | null;
  authorName?: string | null;
  format?: string | null;
  category?: BlogCategory | number | null;
  featuredImage?: BlogMedia | number | null;
  language?: { code?: string } | number | null;
  archivedComments?: { id?: string; authorName: string; date: string; text: string }[] | null;
  seo?: { metaTitle?: string | null; metaDescription?: string | null } | null;
};

export const minuteNow = (now = Date.now()) => new Date(Math.floor(now / 60_000) * 60_000).toISOString();

/** Query-string `where` for visible articles of a domain (plus extra conditions). */
export function visibleWhere(domainId: string, now: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    "where[and][0][domain][equals]": domainId,
    "where[and][1][status][equals]": "published",
    "where[and][2][publishedAt][less_than_equal]": now,
    ...extra,
  };
}

const tags = (domainId: string) => ({ tags: [`domain:${domainId}`] });

export async function getArticleByPath(domainId: string, path: string, now = minuteNow()): Promise<BlogArticle | null> {
  const data = await get<Paginated<BlogArticle>>(
    "/articles",
    { ...visibleWhere(domainId, now, { "where[and][3][path][equals]": path }), limit: "1", depth: "1" },
    tags(domainId),
  );
  return data.docs[0] ?? null;
}

export async function listArticles(
  domainId: string,
  opts: { categoryId?: number; page: number; pageSize: number; order?: "newest" | "oldest" | null },
  now = minuteNow(),
): Promise<{ docs: BlogArticle[]; totalPages: number; totalDocs: number }> {
  const extra: Record<string, string> = opts.categoryId ? { "where[and][3][category][equals]": String(opts.categoryId) } : {};
  const data = await get<Paginated<BlogArticle>>(
    "/articles",
    {
      ...visibleWhere(domainId, now, extra),
      sort: opts.order === "oldest" ? "publishedAt" : "-publishedAt",
      limit: String(opts.pageSize),
      page: String(opts.page),
      depth: "1",
      // Lists don't need the bodies or the comments.
      "select[title]": "true",
      "select[path]": "true",
      "select[publishedAt]": "true",
      "select[excerpt]": "true",
      "select[bodyHtml]": "true",
      "select[category]": "true",
      "select[featuredImage]": "true",
      "select[format]": "true",
      "select[language]": "true",
    },
    tags(domainId),
  );
  return { docs: data.docs, totalPages: data.totalPages ?? 1, totalDocs: data.totalDocs };
}

export async function getCategoryBySlug(domainId: string, slug: string): Promise<BlogCategory | null> {
  const data = await get<Paginated<BlogCategory>>(
    "/categories",
    { "where[and][0][domain][equals]": domainId, "where[and][1][slug][equals]": slug, limit: "1", depth: "0" },
    tags(domainId),
  );
  return data.docs[0] ?? null;
}

/** Categories that have at least one visible article, by name (the blog's menu). */
export async function listCategories(domainId: string): Promise<BlogCategory[]> {
  const data = await get<Paginated<BlogCategory>>("/categories", { "where[domain][equals]": domainId, sort: "name", limit: "100", depth: "0" }, tags(domainId));
  return data.docs;
}

/** The visible articles just before and after this one (by date). */
export async function getAdjacentArticles(domainId: string, article: Pick<BlogArticle, "publishedAt">, now = minuteNow()) {
  const one = async (op: "less_than" | "greater_than", sort: string) => {
    const data = await get<Paginated<Pick<BlogArticle, "title" | "path">>>(
      "/articles",
      {
        ...visibleWhere(domainId, now, { [`where[and][3][publishedAt][${op}]`]: article.publishedAt }),
        sort,
        limit: "1",
        depth: "0",
        "select[title]": "true",
        "select[path]": "true",
      },
      tags(domainId),
    );
    return data.docs[0] ?? null;
  };
  const [previous, next] = await Promise.all([one("less_than", "-publishedAt"), one("greater_than", "publishedAt")]);
  return { previous, next };
}

/** 024-blog (research R6) — where an old address of the domain now leads, if anywhere. */
export async function getRedirect(domainId: string, from: string): Promise<string | null> {
  const data = await get<Paginated<{ to: string }>>(
    "/redirects",
    { "where[and][0][domain][equals]": domainId, "where[and][1][from][equals]": from, limit: "1", depth: "0", "select[to]": "true" },
    tags(domainId),
  );
  return data.docs[0]?.to ?? null;
}

/** 024-blog (sitemap) — the domain's published pages, without their content. Confirmation pages are left out (shown after a form, not entry points). */
export async function listPublishedPagePaths(domainId: string): Promise<{ path: string; updatedAt?: string; pageType?: string }[]> {
  const data = await get<Paginated<{ path: string; updatedAt?: string; pageType?: string }>>(
    "/pages",
    {
      "where[and][0][domain][equals]": domainId,
      "where[and][1][status][equals]": "published",
      limit: "1000",
      depth: "0",
      "select[path]": "true",
      "select[updatedAt]": "true",
      "select[pageType]": "true",
    },
    { tags: [`domain:${domainId}`, "page-list"] },
  );
  return data.docs.filter((p) => typeof p.path === "string" && p.pageType !== "confirmation");
}

/** Every visible article's address and last change, newest first (sitemap). */
export type ArticlePath = { path: string; publishedAt: string; updatedAt: string; createdAt?: string; category?: number | null };

export async function listArticlePaths(domainId: string, now = minuteNow()): Promise<ArticlePath[]> {
  const data = await get<Paginated<ArticlePath>>(
    "/articles",
    {
      ...visibleWhere(domainId, now),
      sort: "-publishedAt",
      limit: "5000",
      depth: "0",
      "select[path]": "true",
      "select[publishedAt]": "true",
      "select[updatedAt]": "true",
      "select[createdAt]": "true",
      "select[category]": "true",
    },
    tags(domainId),
  );
  return data.docs;
}
