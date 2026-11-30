import { matchBlogRoute, type BlogRoute } from "./blog-routes";
import { legalLinks } from "./legal";
import { domainFontFiles, getMediaAliases, type Domain } from "./payload-client";
import {
  getAdjacentArticles,
  getArticleByPath,
  getCategoryBySlug,
  listArticles,
  listCategories,
  type BlogArticle,
  type BlogCategory,
} from "./payload-client/blog";
import { visitorCopy } from "./visitor-copy";
import type { BlogContext } from "../components/blog/blog";

/**
 * 024-blog (research R4) — what the catch-all route shows for a blog address,
 * once no page answered at that path: a list, an article, a redirect, or
 * nothing (then the route goes on to redirects and « not found »).
 */
export type BlogView =
  | { kind: "list"; ctx: BlogContext; articles: BlogArticle[]; page: number; totalPages: number; base: string; category?: BlogCategory }
  | { kind: "article"; ctx: BlogContext; article: BlogArticle; adjacent: Awaited<ReturnType<typeof getAdjacentArticles>> }
  | { kind: "redirect"; to: string };

export const blogEnabled = (domain: Domain | null | undefined) => Boolean(domain?.blog?.enabled);

async function context(domain: Domain): Promise<BlogContext> {
  const { lang, copy } = visitorCopy(domain.defaultLanguage?.code);
  const [categories, mediaAliases, legal] = await Promise.all([listCategories(domain.id), getMediaAliases(), legalLinks(domain, domain.defaultLanguage?.code)]);
  return {
    title: domain.blog?.title || domain.label || domain.hostname,
    tagline: domain.blog?.tagline,
    timeZone: domain.blog?.timeZone || "Europe/Paris",
    categories,
    copy: copy.blog,
    lang,
    fonts: domainFontFiles(domain),
    logo: domain.blog?.logo && typeof domain.blog.logo === "object" ? domain.blog.logo : null,
    css: domain.blog?.css ?? "",
    legal,
    mediaAliases,
  };
}

const pageSizeOf = (domain: Domain) => Math.min(50, Math.max(1, Number(domain.blog?.pageSize) || 10));

export async function loadBlogView(domain: Domain, path: string, route: BlogRoute | null = matchBlogRoute(path)): Promise<BlogView | null> {
  if (!blogEnabled(domain) || !route) return null;
  if (route.kind === "redirect") return route;

  if (route.kind === "article") {
    const article = await getArticleByPath(domain.id, route.path);
    if (!article) return null;
    const [ctx, adjacent] = await Promise.all([context(domain), getAdjacentArticles(domain.id, article)]);
    return { kind: "article", ctx, article, adjacent };
  }

  const pageSize = pageSizeOf(domain);
  if (route.kind === "category") {
    const category = await getCategoryBySlug(domain.id, route.slug);
    if (!category) return null;
    const list = await listArticles(domain.id, { categoryId: category.id, page: route.page, pageSize, order: category.articleOrder });
    // An empty or past-the-end category page does not exist.
    if (list.docs.length === 0) return null;
    return { kind: "list", ctx: await context(domain), articles: list.docs, page: route.page, totalPages: list.totalPages, base: `/category/${category.slug}`, category };
  }

  const list = await listArticles(domain.id, { page: route.page, pageSize });
  // The home always exists (empty state); its page 2+ only when it has articles.
  if (route.page > 1 && list.docs.length === 0) return null;
  return { kind: "list", ctx: await context(domain), articles: list.docs, page: route.page, totalPages: list.totalPages, base: "/" };
}
