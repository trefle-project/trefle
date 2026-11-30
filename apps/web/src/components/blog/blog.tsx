import { fontFaceCss, type FontFile } from "@trefle/shared";

import { listPageHref } from "../../lib/blog-routes";
import { rewriteAssetLinks, rewriteBackgroundUrls, rewriteImageTags, type MediaAliases } from "../../lib/imgproxy";
import type { LegalLinks } from "../../lib/legal";
import type { BlogArticle, BlogCategory, BlogMedia } from "../../lib/payload-client/blog";
import { sanitizeHtml } from "../../lib/render";
import { fill, type VisitorCopy } from "../../lib/visitor-copy";
import { EmbedLoader } from "./embed-loader";

/**
 * 024-blog (US1, contracts/public-routes.md « Article page content ») — the
 * blog's built-in frame, list and article. Iteration 1 has no editor-made
 * layout (spec, Scope): a plain frame with the blog's title, tagline and
 * category menu, the domain's fonts, and the legal footer every page has.
 * A domain restyles it with its blog logo and blog CSS (stored once on the
 * domain, emitted on every blog page); the `tf-blog-*` classes are the
 * contract that CSS relies on (docs/blog.md « Blog style »).
 * Server components; the only client code is the embed loader.
 */

export type BlogContext = {
  title: string;
  tagline?: string | null;
  timeZone: string;
  categories: BlogCategory[];
  copy: VisitorCopy["blog"];
  lang: string;
  fonts?: FontFile[];
  /** Shown instead of the title text (the title becomes its alt). */
  logo?: BlogMedia | null;
  /** The domain's blog CSS, emitted after the base style. */
  css?: string;
  legal?: LegalLinks;
  mediaAliases: MediaAliases;
};

const categoryOf = (a: BlogArticle): BlogCategory | null => (a.category && typeof a.category === "object" ? a.category : null);

/** `tf-blog-cat-<slug>`, so a domain's CSS can style each category (e.g. video cards). */
export function categoryClass(cat: BlogCategory | null): string {
  const slug = (cat?.slug ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  return slug ? ` tf-blog-cat-${slug}` : "";
}

/**
 * The domain's blog CSS, ready for a <style> element: background images
 * through ImgProxy like page CSS, and `</style` neutralised (same rule as
 * page CSS, 014 research R7b) so the text can't close the element.
 */
export function blogCss(css: string | null | undefined, aliases: MediaAliases): string {
  if (!css?.trim()) return "";
  return rewriteBackgroundUrls(css, undefined, aliases).replace(/<\/style/gi, "<\\/style");
}
const mediaOf = (m: BlogArticle["featuredImage"]): BlogMedia | null => (m && typeof m === "object" ? m : null);

export function formatDate(iso: string, lang: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "long", timeZone }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/** Text of the first `max` characters of some HTML, cut on a word. */
export function plainExcerpt(html: string, max = 200): string {
  const text = html
    .replace(/<figure class="trefle-embed"[\s\S]*?<\/figure>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : max)}…`;
}

/** A description shorter than this gets the generated sentence added. */
const SHORT_DESCRIPTION = 70;

/**
 * 024-blog (SEO) — an article's meta description: its own SEO text, else its
 * excerpt or the start of its text; when that is missing, only repeats the
 * title, or is very short (photo, video and link posts), a sentence made from
 * the title, category, date and blog name is used or added, then the tagline
 * if it still fits. 160 characters at most.
 */
export function articleDescription(article: BlogArticle, ctx: Pick<BlogContext, "title" | "tagline" | "copy" | "lang" | "timeZone">, max = 160): string {
  if (article.seo?.metaDescription?.trim()) return article.seo.metaDescription.trim();
  const own = plainExcerpt(article.excerpt || article.bodyHtml || "", max);
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  // The import's placeholder for a video without a new address (cms wxr-map UNAVAILABLE_VIDEO_TEXT) says nothing about the article.
  const text = norm(own) === norm(article.title) || norm(own) === norm("Vidéo indisponible.") ? "" : own;
  if (text.length >= SHORT_DESCRIPTION) return text;
  const cat = categoryOf(article);
  const vars = { title: article.title, category: cat?.name ?? "", date: formatDate(article.publishedAt, ctx.lang, ctx.timeZone), blog: ctx.title };
  let out = [text, fill(cat ? ctx.copy.describeIn : ctx.copy.describe, vars)].filter(Boolean).join(" — ");
  const tagline = ctx.tagline?.trim();
  if (tagline && out.length + 1 + tagline.length <= max) out = `${out} ${tagline}`;
  return out.length <= max ? out : plainExcerpt(out, max - 1);
}

/** Article HTML for visitors: sanitised like pages, images through ImgProxy, old file keys mapped. */
export function articleHtml(html: string, aliases: MediaAliases, width = 960): string {
  return rewriteAssetLinks(rewriteImageTags(sanitizeHtml(html), width, aliases), aliases);
}

function imageHtml(media: BlogMedia, alt: string, aliases: MediaAliases, width: number, lazy = true): string {
  if (!media.url) return "";
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const size = media.width && media.height ? ` width="${media.width}" height="${media.height}"` : "";
  return rewriteImageTags(`<img src="${esc(media.url)}" alt="${esc(alt)}"${size}${lazy ? ' loading="lazy"' : ""} data-w="${width}">`, width, aliases);
}

/**
 * `titleHeading`: the blog's title (or logo) is the page's `<h1>` — on the
 * home and its next pages, which have no heading of their own. Elsewhere it
 * stays a paragraph, so an article or category keeps a single `<h1>`.
 */
export function BlogFrame({ ctx, titleHeading = false, children }: { ctx: BlogContext; titleHeading?: boolean; children: React.ReactNode }) {
  const Title = titleHeading ? "h1" : "p";
  const fontCss = fontFaceCss(ctx.fonts ?? []);
  const css = blogCss(ctx.css, ctx.mediaAliases);
  // The domain's first font is the blog's text font (a blog CSS can still override it).
  const family = ctx.fonts?.[0]?.family;
  return (
    <>
      {fontCss ? <style data-trefle="domain-fonts" dangerouslySetInnerHTML={{ __html: fontCss }} /> : null}
      {css ? <style data-trefle="blog-css" dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div className="tf-blog" lang={ctx.lang} style={family ? { fontFamily: `"${family}", system-ui, sans-serif` } : undefined}>
        <header className="tf-blog-header">
          <Title className="tf-blog-title">
            {/* Plain links on purpose, as on pages: `<Link>` prefetches RSC payloads, which the edge Worker passes to the origin uncached (020). */}
            {/* eslint-disable @next/next/no-html-link-for-pages */}
            {ctx.logo?.url ? (
              <a href="/" className="tf-blog-logo" dangerouslySetInnerHTML={{ __html: imageHtml(ctx.logo, ctx.title, ctx.mediaAliases, 600, false) }} />
            ) : (
              <a href="/">{ctx.title}</a>
            )}
            {/* eslint-enable @next/next/no-html-link-for-pages */}
          </Title>
          {ctx.tagline ? <p className="tf-blog-tagline">{ctx.tagline}</p> : null}
          {ctx.categories.length ? (
            <nav aria-label={ctx.copy.categories} className="tf-blog-nav">
              <ul>
                {ctx.categories.map((c) => (
                  <li key={c.id}>
                    <a href={`/category/${c.slug}`}>{c.name}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
        </header>
        <main className="tf-blog-main">{children}</main>
        {ctx.legal ? (
          <footer className="trefle-legal-footer" lang={ctx.legal.language}>
            <a href={ctx.legal.noticeHref}>{ctx.legal.noticeLabel}</a>
            <span aria-hidden="true"> · </span>
            <a href={ctx.legal.policyHref}>{ctx.legal.policyLabel}</a>
          </footer>
        ) : null}
      </div>
    </>
  );
}

export function ArticleList({
  ctx,
  articles,
  heading,
  base,
  page,
  totalPages,
  oldestFirst = false,
}: {
  ctx: BlogContext;
  articles: BlogArticle[];
  heading?: string;
  base: string;
  page: number;
  totalPages: number;
  oldestFirst?: boolean;
}) {
  return (
    <>
      {heading ? <h1 className="tf-blog-list-heading">{heading}</h1> : null}
      {articles.length === 0 ? (
        <p className="tf-blog-empty">{ctx.copy.empty}</p>
      ) : (
        <ol className="tf-blog-list">
          {articles.map((a) => {
            const cat = categoryOf(a);
            const image = mediaOf(a.featuredImage);
            const raw = a.excerpt || plainExcerpt(a.bodyHtml ?? "");
            // « link » posts often hold only their title as text: no need to say it twice.
            const excerpt = raw.trim().toLowerCase() === a.title.trim().toLowerCase() ? "" : raw;
            return (
              <li key={a.id} className={`tf-blog-item${categoryClass(cat)}`}>
                <article>
                  <h2>
                    <a href={a.path}>{a.title}</a>
                  </h2>
                  <p className="tf-blog-meta">
                    <time dateTime={a.publishedAt}>{formatDate(a.publishedAt, ctx.lang, ctx.timeZone)}</time>
                    {cat ? (
                      <>
                        {" · "}
                        <a href={`/category/${cat.slug}`}>{cat.name}</a>
                      </>
                    ) : null}
                  </p>
                  {image ? <a href={a.path} tabIndex={-1} aria-hidden="true" className="tf-blog-thumb" dangerouslySetInnerHTML={{ __html: imageHtml(image, "", ctx.mediaAliases, 640) }} /> : null}
                  {excerpt ? <p className="tf-blog-excerpt">{excerpt}</p> : null}
                </article>
              </li>
            );
          })}
        </ol>
      )}
      <Pagination ctx={ctx} base={base} page={page} totalPages={totalPages} oldestFirst={oldestFirst} />
    </>
  );
}

export function Pagination({ ctx, base, page, totalPages, oldestFirst = false }: { ctx: BlogContext; base: string; page: number; totalPages: number; oldestFirst?: boolean }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label={ctx.copy.pagination} className="tf-blog-pagination">
      {page > 1 ? (
        <a href={listPageHref(base, page - 1)} rel="prev">
          {oldestFirst ? ctx.copy.previousPageOldest : ctx.copy.previousPage}
        </a>
      ) : (
        <span />
      )}
      <span>{fill(ctx.copy.pageOf, { n: page, count: totalPages })}</span>
      {page < totalPages ? (
        <a href={listPageHref(base, page + 1)} rel="next">
          {oldestFirst ? ctx.copy.nextPageOldest : ctx.copy.nextPage}
        </a>
      ) : (
        <span />
      )}
    </nav>
  );
}

export function ArticleView({
  ctx,
  article,
  adjacent,
  jsonLd,
  nonce,
}: {
  ctx: BlogContext;
  article: BlogArticle;
  adjacent: { previous: Pick<BlogArticle, "title" | "path"> | null; next: Pick<BlogArticle, "title" | "path"> | null };
  /** schema.org BlogPosting (`blogPostingJsonLd`), already escaped for a script element. */
  jsonLd?: string;
  nonce?: string;
}) {
  const cat = categoryOf(article);
  const image = mediaOf(article.featuredImage);
  const body = articleHtml(article.bodyHtml ?? "", ctx.mediaAliases);
  // The featured image is shown on top unless the body already starts with it.
  // Looked up in the stored HTML: once through ImgProxy, the file name is no longer in the address.
  const showImage = image?.url && !(article.bodyHtml ?? "").slice(0, 600).includes(String(image.url).split("/").pop() ?? "\u0000");
  const comments = article.archivedComments ?? [];
  return (
    <article className={`tf-blog-article${categoryClass(cat)}`}>
      {jsonLd ? <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLd }} /> : null}
      <header>
        <h1>{article.title}</h1>
        <p className="tf-blog-meta">
          <time dateTime={article.publishedAt}>{formatDate(article.publishedAt, ctx.lang, ctx.timeZone)}</time>
          {cat ? (
            <>
              {" · "}
              <a href={`/category/${cat.slug}`}>{cat.name}</a>
            </>
          ) : null}
          {article.authorName ? <> · {fill(ctx.copy.by, { name: article.authorName })}</> : null}
        </p>
      </header>
      {showImage && image ? <div className="tf-blog-featured" dangerouslySetInnerHTML={{ __html: imageHtml(image, article.title, ctx.mediaAliases, 960) }} /> : null}
      <div className="tf-blog-body" dangerouslySetInnerHTML={{ __html: body }} />
      {body.includes("trefle-embed") ? <EmbedLoader play={ctx.copy.play} note={ctx.copy.playNote} /> : null}
      {comments.length ? (
        <section className="tf-blog-comments" aria-labelledby="tf-comments">
          <h2 id="tf-comments">{ctx.copy.comments}</h2>
          <ol>
            {comments.map((c, i) => (
              <li key={c.id ?? i}>
                <p className="tf-blog-meta">
                  <strong>{c.authorName}</strong> · <time dateTime={c.date}>{formatDate(c.date, ctx.lang, ctx.timeZone)}</time>
                </p>
                <p className="tf-blog-comment-text">{c.text}</p>
              </li>
            ))}
          </ol>
          <p className="tf-blog-meta">{ctx.copy.commentsNote}</p>
        </section>
      ) : null}
      {adjacent.previous || adjacent.next ? (
        <nav className="tf-blog-adjacent" aria-label={ctx.copy.pagination}>
          {adjacent.previous ? (
            <p>
              <span className="tf-blog-adjacent-label">{ctx.copy.previousArticle}</span>{" "}
              <a href={adjacent.previous.path} rel="prev">
                {adjacent.previous.title}
              </a>
            </p>
          ) : null}
          {adjacent.next ? (
            <p>
              <span className="tf-blog-adjacent-label">{ctx.copy.nextArticle}</span>{" "}
              <a href={adjacent.next.path} rel="next">
                {adjacent.next.title}
              </a>
            </p>
          ) : null}
        </nav>
      ) : null}
    </article>
  );
}
