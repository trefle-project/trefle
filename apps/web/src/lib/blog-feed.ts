import { headers } from "next/headers";

import { requestHostname } from "./domains";
import type { BlogArticle, BlogCategory } from "./payload-client/blog";

/**
 * 024-blog (US5, contracts/public-routes.md) — the blog's feed, the domain's
 * sitemap and robots.txt, and an article's structured data. The builders are
 * pure; `requestOrigin()` reads the visitor's scheme and host.
 */

export const xmlEscape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** `https://www.example.org` — the visitor's scheme (forwarded by the proxy, https by default) and host. */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() === "http" ? "http" : "https";
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0]!.trim() || (await requestHostname());
  return `${proto}://${host}`;
}

/** Characters XML 1.0 does not allow (some WordPress posts carry them). */
const stripInvalid = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

export type FeedInput = {
  origin: string;
  title: string;
  description: string;
  language: string;
  articles: (Pick<BlogArticle, "title" | "path" | "publishedAt" | "excerpt"> & { category?: BlogCategory | number | null; summary: string })[];
};

/** RSS 2.0, newest first, with an atom:self link. */
export function buildRss(input: FeedInput): string {
  const items = input.articles
    .map((a) => {
      const url = `${input.origin}${a.path}`;
      const cat = a.category && typeof a.category === "object" ? `<category>${xmlEscape(a.category.name)}</category>` : "";
      return (
        `<item><title>${xmlEscape(stripInvalid(a.title))}</title><link>${xmlEscape(url)}</link>` +
        `<guid isPermaLink="true">${xmlEscape(url)}</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>${cat}` +
        `<description>${xmlEscape(stripInvalid(a.summary))}</description></item>`
      );
    })
    .join("");
  const last = input.articles[0]?.publishedAt;
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>` +
    `<title>${xmlEscape(input.title)}</title><link>${xmlEscape(`${input.origin}/`)}</link>` +
    `<atom:link href="${xmlEscape(`${input.origin}/feed`)}" rel="self" type="application/rss+xml"/>` +
    `<description>${xmlEscape(input.description || input.title)}</description><language>${xmlEscape(input.language)}</language>` +
    (last ? `<lastBuildDate>${new Date(last).toUTCString()}</lastBuildDate>` : "") +
    `${items}</channel></rss>\n`
  );
}

export type SitemapEntry = { path: string; lastmod?: string | null };

export function buildSitemap(origin: string, entries: SitemapEntry[]): string {
  const seen = new Set<string>();
  const urls = entries
    .filter((e) => (seen.has(e.path) ? false : (seen.add(e.path), true)))
    .map((e) => `<url><loc>${xmlEscape(`${origin}${e.path}`)}</loc>${e.lastmod ? `<lastmod>${new Date(e.lastmod).toISOString()}</lastmod>` : ""}</url>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`;
}

/** Everything may be crawled except Trefle's own working addresses. */
export function buildRobots(origin: string): string {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /preview/",
    "Disallow: /confirm",
    "Disallow: /unsubscribe",
    "Disallow: /form-retry",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

const DAY = 24 * 60 * 60 * 1000;

/**
 * 024-blog (SEO) — when an article really last changed. An imported article
 * is created long after its publication date, and the import (then « Publish
 * all ») touch it the same day: those saves are not edits, so until it is
 * saved again a day or more after its creation, it counts as unchanged since
 * publication. Otherwise the later of publication and last save.
 */
export function articleLastModified(a: { publishedAt: string; updatedAt: string; createdAt?: string | null }): string {
  const published = Date.parse(a.publishedAt);
  const updated = Date.parse(a.updatedAt);
  const created = a.createdAt ? Date.parse(a.createdAt) : NaN;
  if (Number.isNaN(updated)) return a.publishedAt;
  const backdated = !Number.isNaN(created) && created - published > DAY;
  if (backdated && updated - created < DAY) return a.publishedAt;
  return updated > published ? a.updatedAt : a.publishedAt;
}

/**
 * The first YouTube video of an article body (its click-to-load placeholder),
 * with its thumbnail: our stored copy when the article has one (T072), else YouTube's.
 */
export function articleYouTube(html: string): { id: string; embedUrl: string; watchUrl: string; thumbnailUrl: string } | null {
  const m = html.match(/<figure class="trefle-embed" data-provider="youtube" data-src="https:\/\/www\.youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})">(?:<img class="trefle-embed-poster" src="([^"]+)")?/);
  if (!m) return null;
  const id = m[1]!;
  const poster = m[2]?.replace(/&amp;/g, "&");
  return {
    id,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
    watchUrl: `https://www.youtube.com/watch?v=${id}`,
    thumbnailUrl: poster || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  };
}

/** The share image of an article: its featured image, else its YouTube thumbnail, else the domain's default. */
export function articleShareImage(article: BlogArticle, fallback?: string | null): string | undefined {
  const featured = article.featuredImage && typeof article.featuredImage === "object" ? article.featuredImage.url : undefined;
  return featured || articleYouTube(article.bodyHtml ?? "")?.thumbnailUrl || fallback || undefined;
}

/**
 * schema.org BlogPosting for an article page, with a VideoObject when it
 * holds a YouTube video. `<` escaped so the JSON can't close its script element.
 */
export function blogPostingJsonLd(origin: string, article: BlogArticle, blogTitle: string, opts: { image?: string; description?: string } = {}): string {
  const url = `${origin}${article.path}`;
  const video = articleYouTube(article.bodyHtml ?? "");
  const data = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: article.title,
    ...(opts.description ? { description: opts.description } : {}),
    datePublished: article.publishedAt,
    dateModified: articleLastModified(article),
    mainEntityOfPage: url,
    url,
    ...(opts.image ? { image: opts.image } : {}),
    ...(article.authorName ? { author: { "@type": "Person", name: article.authorName } } : {}),
    publisher: { "@type": "Organization", name: blogTitle },
    ...(video
      ? {
          video: {
            "@type": "VideoObject",
            name: article.title,
            description: opts.description || article.title,
            thumbnailUrl: video.thumbnailUrl,
            uploadDate: article.publishedAt,
            embedUrl: video.embedUrl,
            url: video.watchUrl,
          },
        }
      : {}),
  };
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
