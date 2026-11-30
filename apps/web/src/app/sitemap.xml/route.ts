import { blogEnabled } from "../../lib/blog";
import { articleLastModified, buildSitemap, requestOrigin, type SitemapEntry } from "../../lib/blog-feed";
import { resolveDomain } from "../../lib/domains";
import { listArticlePaths, listCategories, listPublishedPagePaths } from "../../lib/payload-client/blog";

/**
 * GET /sitemap.xml (024-blog, US5) — every domain: its published pages
 * (confirmation pages excepted) and, when its blog is on, the blog home,
 * the categories that have articles and every visible article.
 */
export async function GET(): Promise<Response> {
  const domain = await resolveDomain();
  if (!domain) return new Response("Not found", { status: 404 });
  const origin = await requestOrigin();
  const entries: SitemapEntry[] = (await listPublishedPagePaths(domain.id)).map((p) => ({ path: p.path, lastmod: p.updatedAt }));
  if (blogEnabled(domain)) {
    const [articles, categories] = await Promise.all([listArticlePaths(domain.id), listCategories(domain.id)]);
    // The home changes when its newest article does (articles come newest first).
    const lastmods = articles.map(articleLastModified);
    entries.push({ path: "/", lastmod: lastmods.reduce<string | undefined>((max, d) => (!max || d > max ? d : max), undefined) });
    const used = new Set(articles.map((a) => String(a.category)));
    for (const c of categories) if (used.has(String(c.id))) entries.push({ path: `/category/${c.slug}` });
    articles.forEach((a, i) => entries.push({ path: a.path, lastmod: lastmods[i] }));
  }
  return new Response(buildSitemap(origin, entries), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
