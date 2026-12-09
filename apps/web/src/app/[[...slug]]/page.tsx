import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { formTokenPlaceholder } from "@trefle/shared";

import { PageShell } from "../../components/page-shell";
import { codeContext } from "../../lib/code-context";
import { Tagging } from "../../components/tagging";
import { pathFromSlug, resolveDomain } from "../../lib/domains";
import { legalLinks } from "../../lib/legal";
import { PayloadUnavailableError, domainFontFiles, getMediaAliases, getPublishedPage, pingPageView } from "../../lib/payload-client";
import { hasLeadForm, sanitizeHtml } from "../../lib/render";
import { signFormToken } from "../../lib/tokens";
import { isEdgeRender } from "../../lib/edge-mode";
import { resolveBannerLanguage } from "../../lib/tagging-language";
import { ArticleList, ArticleView, BlogFrame, articleDescription } from "../../components/blog/blog";
import { loadBlogView, type BlogView } from "../../lib/blog";
import { getRedirect } from "../../lib/payload-client/blog";
import { articleLastModified, articleShareImage, blogPostingJsonLd, requestOrigin } from "../../lib/blog-feed";
import { fill } from "../../lib/visitor-copy";

// SSR + ISR: a warm page is served from cache; publish events invalidate by tag.
export const revalidate = 3600;
export const dynamicParams = true;

type Props = { params: Promise<{ slug?: string[] }> };

type Loaded = { domain: NonNullable<Awaited<ReturnType<typeof resolveDomain>>>; page: Awaited<ReturnType<typeof getPublishedPage>> & object; blog?: undefined } | { domain: NonNullable<Awaited<ReturnType<typeof resolveDomain>>>; page?: undefined; blog: Exclude<BlogView, { kind: "redirect" }> };

async function load(slug: string[] | undefined): Promise<Loaded> {
  const domain = await resolveDomain();
  if (!domain) notFound();
  const path = pathFromSlug(slug);
  try {
    const page = await getPublishedPage(domain.id, path);
    if (page) return { domain, page };
    // 024-blog (research R4) — a page at the exact path always wins; then the
    // domain's blog, when it is on.
    const blog = await loadBlogView(domain, path);
    if (blog?.kind === "redirect") permanentRedirect(blog.to);
    if (blog) return { domain, blog };
    // 024-blog (research R6) — an old address with a stored redirect (a moved
    // article, a WordPress attachment page…), after pages and blog.
    const to = await getRedirect(domain.id, path);
    if (to && to !== path) permanentRedirect(to);
    // 003-post-launch-improvements, FR-014/FR-015 — no page at this exact
    // path: fall back to the domain's default landing experience if one is
    // configured. A real page at the requested path always wins (this branch
    // only runs on a miss); an unregistered/inactive host never reaches here
    // at all (resolveDomain() already returned null for those, FR-017).
    if (domain.notFoundPagePath && domain.notFoundPagePath !== path) {
      const fallback = await getPublishedPage(domain.id, domain.notFoundPagePath);
      if (fallback) return { domain, page: fallback };
    }
    notFound();
  } catch (err) {
    if (err instanceof PayloadUnavailableError) {
      // Let ISR serve the last good render; a hard failure here would blank the page.
      notFound();
    }
    throw err;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { domain, page, blog } = await load(slug);
    if (blog) return await blogMetadata(blog, defaultShareImage(domain, blog.ctx));
    return {
      title: page.seo?.metaTitle || page.title,
      description: page.seo?.metaDescription,
    };
  } catch {
    return { title: "Introuvable" };
  }
}

type Domain = Loaded["domain"];

/** The share image of blog pages without one of their own: the domain's default Open Graph image, else the blog logo. */
function defaultShareImage(domain: Domain, ctx: { logo?: { url?: string | null } | null }): string | undefined {
  const og = domain.branding?.defaultOgImage as { url?: string | null } | number | null | undefined;
  return (og && typeof og === "object" ? og.url : undefined) || ctx.logo?.url || undefined;
}

/** 024-blog (US5) — title, description, canonical address, Open Graph and the feed link. */
async function blogMetadata(blog: Exclude<BlogView, { kind: "redirect" }>, fallbackImage?: string): Promise<Metadata> {
  const origin = await requestOrigin();
  const feed = { types: { "application/rss+xml": [{ url: `${origin}/feed`, title: blog.ctx.title }] } };
  if (blog.kind === "article") {
    const a = blog.article;
    const title = a.seo?.metaTitle || `${a.title} – ${blog.ctx.title}`;
    const description = articleDescription(a, blog.ctx) || undefined;
    const image = articleShareImage(a, fallbackImage);
    return {
      title,
      description,
      alternates: { canonical: `${origin}${a.path}`, ...feed },
      openGraph: {
        type: "article",
        url: `${origin}${a.path}`,
        title: a.title,
        description,
        siteName: blog.ctx.title,
        publishedTime: a.publishedAt,
        modifiedTime: articleLastModified(a),
        ...(image ? { images: [image] } : {}),
      },
    };
  }
  const base = blog.category ? `${blog.category.name} – ${blog.ctx.title}` : blog.ctx.title;
  const path = blog.page > 1 ? (blog.base === "/" ? `/page/${blog.page}` : `${blog.base}/page/${blog.page}`) : blog.base;
  const description = blog.category?.description || blog.ctx.tagline || undefined;
  return {
    title: blog.page > 1 ? `${base} – ${fill(blog.ctx.copy.pageOf, { n: blog.page, count: blog.totalPages })}` : base,
    description,
    alternates: { canonical: `${origin}${path}`, ...feed },
    openGraph: { type: "website", url: `${origin}${path}`, title: base, description, siteName: blog.ctx.title, ...(fallbackImage ? { images: [fallbackImage] } : {}) },
  };
}

export default async function LandingPage({ params }: Props) {
  const { slug } = await params;
  const loaded = await load(slug);
  if (loaded.blog) {
    const { domain, blog } = loaded;
    return (
      <>
        <Tagging domain={domain} language={blog.ctx.lang} path={blog.kind === "article" ? blog.article.path : blog.base} />
        <BlogFrame ctx={blog.ctx} titleHeading={blog.kind === "list" && !blog.category}>
          {blog.kind === "article" ? (
            <ArticleView
              ctx={blog.ctx}
              article={blog.article}
              adjacent={blog.adjacent}
              jsonLd={blogPostingJsonLd(await requestOrigin(), blog.article, blog.ctx.title, {
                image: articleShareImage(blog.article, defaultShareImage(domain, blog.ctx)),
                description: articleDescription(blog.article, blog.ctx),
              })}
              nonce={(await codeContext()).nonce}
            />
          ) : (
            <ArticleList ctx={blog.ctx} articles={blog.articles} heading={blog.category ? fill(blog.ctx.copy.inCategory, { name: blog.category.name }) : undefined} base={blog.base} page={blog.page} totalPages={blog.totalPages} oldestFirst={blog.category?.articleOrder === "oldest"} />
          )}
        </BlogFrame>
      </>
    );
  }
  const { domain, page } = loaded;

  // 020 — in edge mode the Worker counts the view and signs the token per
  // visit; the cached copy carries a placeholder instead.
  const edge = await isEdgeRender();
  // fire-and-forget view counter (not awaited into the response)
  if (!edge) void pingPageView(page.id);

  const formToken = edge ? formTokenPlaceholder(String(page.id)) : signFormToken(String(page.id));
  const language = resolveBannerLanguage({
    pageLanguage: page.language?.code,
    domainDefaultLanguage: domain.defaultLanguage?.code,
  });
  // 007-gtm-tagging, contracts/datalayer-events.md — lead_form_view only
  // fires for a page that actually renders the lead-form block, the same
  // detection PageShell itself uses (not just "has a form config").
  const hasForm = hasLeadForm(sanitizeHtml(page.builder?.html ?? ""));
  return (
    <>
      <Tagging domain={domain} language={language} path={page.path} formPageId={hasForm ? String(page.id) : undefined} />
      <PageShell page={page} formToken={formToken} code={await codeContext()} fonts={domainFontFiles(domain)} mediaAliases={await getMediaAliases()} legal={await legalLinks(domain, page.language?.code)} />
    </>
  );
}
