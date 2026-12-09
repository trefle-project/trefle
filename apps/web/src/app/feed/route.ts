import { blogEnabled } from "../../lib/blog";
import { plainExcerpt } from "../../components/blog/blog";
import { buildRss, requestOrigin } from "../../lib/blog-feed";
import { resolveDomain } from "../../lib/domains";
import { listArticles } from "../../lib/payload-client/blog";

/**
 * GET /feed (024-blog, US5) — RSS 2.0 of the blog's 20 newest visible
 * articles. Not found when the domain has no blog. Reads the Host header,
 * so it renders per request; its Payload reads are cached under
 * `domain:<id>` like the blog pages (the edge passes it to the origin).
 */
export async function GET(): Promise<Response> {
  const domain = await resolveDomain();
  if (!domain || !blogEnabled(domain)) return new Response("Not found", { status: 404 });
  const origin = await requestOrigin();
  const { docs } = await listArticles(domain.id, { page: 1, pageSize: 20 });
  const xml = buildRss({
    origin,
    title: domain.blog?.title || domain.label || domain.hostname,
    description: domain.blog?.tagline ?? "",
    language: domain.defaultLanguage?.code ?? "fr",
    articles: docs.map((a) => ({ ...a, summary: a.excerpt || plainExcerpt(a.bodyHtml ?? "", 400) })),
  });
  return new Response(xml, { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=300" } });
}
