# Contract: Blog public routes

Applies to a domain whose `blog.enabled` is true. With the blog off, none of
these routes exist (404, or whatever page is at the path). A published page at
the exact path always wins (research R4).

"Visible article" = `status = published AND publishedAt <= now`.

| Path | Answer | Notes |
|---|---|---|
| `/` | blog home: visible articles, newest first, page 1 | empty state when none |
| `/page/<n>` | home page n (n ≥ 2) | `/page/1` → 301 `/`; n past the end → 404 |
| `/YYYY/MM/DD/<slug>` | the article inside the article layout | draft, future or unknown → step 3–4 of R4 |
| `/category/<slug>` (`/page/<n>`) | category list | unknown or empty → 404 |
| `/YYYY` , `/YYYY/MM` (`/page/<n>`) | date archives | empty → 404 |
| `/feed` | RSS 2.0, 20 newest visible articles | `application/rss+xml; charset=utf-8` |
| `/category/<slug>/feed` | RSS 2.0 for one category | |
| `/feed/rss`, `/feed/atom`, `/feed/rss2`, `/comments/feed` | 301 → `/feed` | WordPress variants |
| `/sitemap.xml` | every published page (not layouts) + every visible article, with `lastmod` | exists for every domain, blog on or off |
| `/robots.txt` | `User-agent: *`, `Allow: /`, `Sitemap: https://<host>/sitemap.xml` | |
| any path with a trailing `/` | Next's 308 to the path without it | so `/feed/rss/` and `…/?replytocom=` with a trailing slash take two hops (Next's trailing-slash handling is kept site-wide) |
| `/?p=<n>`, `/?page_id=<n>`, `/?cat=<n>`, `/?attachment_id=<n>` | 301 → stored redirect target; without one the request goes on unchanged | looked up in the middleware (no internal route); edge passes these (R6) |
| `<path>?replytocom=<n>` | 301 → `<path>` | |
| any other path with a stored redirect | 301 → target | after page and blog lookups |

## Article page content

`<h1>` title · `<time datetime="ISO">` date formatted in the article's language
and the blog time zone · category link · author name if any · featured image
(through ImgProxy) · body (sanitised `bodyHtml`) · archived comments
(« Commentaires (archive) », name, date, text) · previous / next article links.

Head: `<title>`, `meta description` (SEO field → excerpt), `link rel=canonical`
(`https://<host><path>`), Open Graph `og:type=article`, `og:image`,
`article:published_time`, `article:modified_time`, JSON-LD `BlogPosting`
(headline, datePublished, dateModified, image, author name), and
`link rel=alternate type=application/rss+xml` to `/feed`.

## Cache and purge

All blog fetches carry `domain:<id>`. Article, category, blog-settings and
layout changes revalidate `domain:<id>` (which purges the domain's edge copies,
020). Scheduled articles: research R7.

## Edge Worker `classify()` additions (pass to origin)

`/feed`, `/feed/*`, `/category/*/feed`, `/comments/feed`, `/sitemap.xml`,
`/robots.txt`, and any request whose query has `p`, `page_id`, `cat`,
`attachment_id` or `replytocom`.
