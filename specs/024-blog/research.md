# Research: Blog (dated articles per domain, WordPress import)

**Feature**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md) | **Date**: 2026-11-27

Findings from reading the codebase on `main` (94f4f80) and the live
chtiguevara.org / chti-guevara.org setup on 2026-11-27.

## R1 — Where articles live: three new collections, blog settings on the domain

**Decision**: new Payload collections `articles`, `categories` and
`redirects`; the blog's settings are a `blog` group on `domains` (on/off,
page size, time zone, title, tagline, list layout, article layout). Archived
comments are an array field on the article (6 in the first import; no query
needs them on their own).

**Rationale**: Payload collections give the admin list, access rules, hooks and
migrations for free (Principle II). A domain has at most one blog, so a group
on `domains` is the simplest place for its settings — no "one blog per domain"
uniqueness rule to enforce.

**Alternatives considered**:
- *Articles as `pages` with a new page type*: reuses the editor, but every
  page carries GrapesJS project data, lead-form and A/B fields that make no
  sense for a text article, and the list/date/category queries would filter
  the whole pages table. Rejected.
- *A `blogs` collection*: a second level for a 1:1 relation. Rejected (YAGNI).
- *A `comments` collection*: only needed for new comments, which are out of
  scope (Q2). Rejected.

## R2 — The article body: Lexical, HTML rendered once at save

**Decision**: `body` is a Lexical rich-text field (already the configured
editor, `@payloadcms/richtext-lexical` 3.92.1) limited to headings (h2–h4),
paragraphs, bold/italic/underline/strikethrough, links, ordered/unordered
lists, quotes, uploads (images from `media`) and one custom **Embed** block
(`url`, optional caption). A `beforeChange` hook converts it with
`convertLexicalToHTML` into a stored `bodyHtml` field; the renderer only reads
`bodyHtml` and passes it through the existing sanitiser (`SANITIZE_CONFIG`,
FR-008). The Embed block's converter outputs the placeholder markup of R8.

**Rationale**: the renderer stays free of Lexical (no new dependency there, no
conversion per request), and the HTML reaching visitors goes through the same
sanitiser as pages. Pages already work this way (`builder.html` stored, then
sanitised).

**Alternatives considered**: converting in the renderer (adds Lexical to the
web app and work per render); Markdown (worse for non-technical editors, and
WordPress content is HTML). Rejected.

## R3 — Dates, time zone and the stored path

**Decision**: `publishedAt` is a timestamp (UTC instant). Its calendar date is
taken in the domain's blog time zone (`blog.timeZone`, default
`Europe/Paris`), and a `beforeChange` hook stores the derived
`path = /YYYY/MM/DD/<slug>` on the article. `(domain, path)` is unique. The
hook also refuses a path that a page of the same domain uses (and the page
path validator refuses article paths and the reserved blog prefixes when the
blog is on — spec edge case). Same slug on the same day gets `-2`, `-3`…

When `path` changes on a published article, the hook writes a redirect from
the old path (R6).

**Rationale**: one indexed equality lookup per article request, the same shape
as `pages(domain, path)`. Computing the date in a fixed zone keeps
« 23:30 on 21 August Paris time » on the 21st whatever the server's zone. WXR
carries both `wp:post_date` (local) and `wp:post_date_gmt`; the importer uses
the GMT value and the blog's time zone, which gives back WordPress's own date
(R9).

## R4 — Public routing: inside the catch-all, after pages

**Decision**: the renderer's `[[...slug]]` route keeps its order and adds two
steps:

1. published **page** at the exact path → render it (unchanged);
2. if the domain's blog is on, `matchBlogRoute(path)` (pure function) →
   `home` (`/`), `home-page` (`/page/<n>`), `category` (`/category/<slug>`,
   `/category/<slug>/page/<n>`), `year` (`/YYYY`), `month` (`/YYYY/MM`, with
   `/page/<n>`), `article` (`/YYYY/MM/DD/<slug>`) → render inside the blog's
   layout (R5);
3. **redirect** stored for `(domain, path)` → permanent redirect (R6);
4. `notFoundPagePath` fallback, then 404 (unchanged).

Feeds and the sitemap are route handlers (`app/feed/route.ts`,
`app/category/[slug]/feed/route.ts`, `app/sitemap.xml/route.ts`) plus
`app/robots.txt/route.ts` pointing at the sitemap. Every fetch is tagged
`domain:<id>`, so the existing article → revalidate → edge purge path covers
them.

Trailing slash: the app keeps Next's default (no trailing slash; canonical
URLs without it). WordPress's `/2012/08/21/slug/` gets Next's single permanent
308 to `/2012/08/21/slug` — one redirect, within SC-002.

Only published articles with `publishedAt <= now` are ever returned to the
renderer (query filter, FR-005).

**Rationale**: a page at a colliding path wins without any special case, and
no Next route segment has to be created for paths that only exist on some
domains.

## R5 — The blog's look: two layout page types with one slot block

**Decision**: `pages.pageType` gains two values, **Blog list layout** and
**Blog article layout**. These pages are edited in GrapesJS like any page but
are never served at their own path (the renderer's page lookup excludes them,
and their `path` is optional). A new GrapesJS block **Blog content** (one per
layout, required to publish — pattern of `pages-lead-guard`) marks where the
renderer injects the article or the list. The domain's `blog` group points at
one layout of each type. A starter template is seeded for each type
(`pages-starter-template` pattern, `type: "text"` set explicitly for editable
texts — memory « everything editable »). With no layout chosen, the renderer
uses a plain built-in frame, so a blog is readable before anyone designs it.

The list and the article markup themselves (title, date, category link,
excerpt, featured image, archived comments, pagination) are React server
components, styled by classes the layout's CSS can override.

**Rationale**: reuses the editor, publishing, preview and fonts of pages; the
slot rule reuses an existing guard pattern.

## R6 — Redirects: one table, three writers, two readers

**Decision**: collection `redirects` (`domain`, `from`, `to`, `source`:
article / category / import, unique `(domain, from)`). Writers: the article
path hook (R3), the category slug hook, and the importer (R9). Readers:

- the catch-all, on a miss (R4 step 3);
- WordPress query-string links (`/?p=<n>`, `/?page_id=<n>`,
  `/?cat=<n>`, `/?attachment_id=<n>`) — the middleware rewrites any request
  carrying one of these parameters to an internal route handler that looks up
  `from = "/?p=<n>"` and answers 301 (or 404). `?replytocom=` is stripped with
  a 301 to the same path. Chains are never created: when a redirect's target
  itself moves, the hook rewrites existing redirects pointing at it.

**Edge**: the Worker fetches cached pages without their query string, so
`/?p=123` would get the cached home page. `classify()` passes requests carrying
those parameters to the origin, along with `/feed`, `/category/*/feed`,
`/sitemap.xml` and `/robots.txt` (XML/text, low traffic, ISR-cached at the
origin).

## R7 — Scheduled articles go live by themselves

**Decision**: the read filter `publishedAt <= now` makes a scheduled article
invisible. To make it *appear* (caches), a Payload task `blogSchedule` runs
every minute (on the existing `* * * * *` autoRun) and revalidates
`domain:<id>` for every published article whose `publishedAt` has passed and
whose `liveAnnounced` flag is false, then sets the flag. Changing the date to
the future resets the flag.

**Rationale**: reuses the jobs runner already in prod; worst case ≈ 1 minute +
purge, inside SC-004 (5 minutes).

## R8 — Embedded video and audio: click to load

**Decision**: the Embed block renders a server-side placeholder: provider name,
title/caption, a « Play — loads content from <provider> » button and a plain
link to the original. A small script (< 2 KB) swaps it for the provider's
iframe on click. YouTube uses `youtube-nocookie.com`. Supported providers:
YouTube, Vimeo, Dailymotion, SoundCloud; any other URL renders as a link
card. Without JavaScript the link still works (Principle V). CSP already allows
`frame-src https:`.

**Rationale**: no third-party request before the visitor asks for it, so no
consent-banner change is needed; the click is the visitor's choice for that
one player.

## R9 — The WordPress import: a job like the site import

**Decision**: collection `blog-imports` (domain, uploaded WXR file, status,
report) and a Payload task `blogImport` on the `imports` queue, following the
`siteImports` pattern (start endpoint, cancel, report JSON, admin view).

- **Parsing**: the WXR file is XML; parsed with `jsdom` in XML mode. `jsdom`
  is already in the lockfile (dev dependency of the cms and of
  `grapesjs-page-import`) and is also what Payload's `convertHTMLToLexical`
  needs → moved to the cms's runtime dependencies (Complexity Tracking).
- **Items**: `post` → article; `page` → Trefle page (type Free, path = its
  WordPress path, body wrapped in a starter frame); `attachment` → only used to
  map attachment pages to their parent post (redirect). Drafts, private posts
  and trashed items are skipped and counted.
- **Content normalisation** before Lexical: WordPress stores unformatted text
  (paragraphs are blank lines — `wpautop`), so the importer applies the same
  paragraph rule; shortcodes `[caption]`, `[youtube]`, `[vimeo]`,
  `[soundcloud]`, `[audio]`, `[gallery]`, `[embed]` and bare provider URLs on
  their own line become Embed blocks or images; unknown shortcodes stay as
  text and are reported.
- **Images**: every `<img>` source on the blog's own media host
  (`*.files.wordpress.com`, `*.wp.com`, the site itself) is fetched through the
  existing `guardedFetch` + `lib/import/images.ts` pipeline (same limits, same
  WebP normalisation, dedup by content), stored as Media, and the content
  points at it. Other hosts' images are kept as outside links and reported.
  The media-archive upload of the spec is left out of v1: the files are online
  as long as the WordPress site is, and the import runs before it is closed.
- **Identity**: an article stores `origin = { system: "wordpress", id, url }`;
  re-import skips any `(domain, origin.externalId)` already present (FR-019).
- **Redirects created**: `/?p=<id>` → article, `/?page_id=<id>` → page,
  `<post path>/attachment/<slug>` → article, `/?cat=<id>` → category.
- **Comments**: approved ones only, author display name, date, text (HTML
  sanitised, links kept as text); e-mail, IP and URL fields are dropped at
  parse time (FR-014).
- **Dates**: `wp:post_date_gmt` → `publishedAt`; posts with an empty GMT date
  (WordPress drafts) are skipped.

## R11 — The blog's own videos: VideoPress → YouTube

**Finding** (export of 2026-11-27): 19 posts embed `[wpvideo <GUID>]` —
videos hosted by WordPress.com's VideoPress, which disappear with the site.
The media archive holds their 1080p originals (≈ 350 MB each, 7 GB in all,
1–2 min clips). The owner's YouTube channel @ChtiGuevaraChannel already
carries 4 of them. The blog also embeds 25 YouTube videos from other channels
(`[youtube <url>]`), 6 of which no longer exist. 4 posts carry MP3 files
(2 MB in all).

**Decision** (user, 2026-11-27): the owner uploads the 15 missing clips to the
channel; Trefle does not host video. The importer lists the VideoPress GUIDs
with their post title and date and takes one replacement URL per GUID
(`blogImports.videoReplacements`), then emits Embed blocks with those URLs.
YouTube embeds are checked through YouTube's public oEmbed endpoint (via the
URL guard) and the dead ones reported. MP3s become Media items (`audio/mpeg`
added to the library) rendered as `<audio controls preload="none">`.

**Alternatives considered**: hosting the clips in Trefle (Garage, 720p
re-encode, ≈ 300 MB) — no ads or tracking, but no audience and video served by
the VPS; Cloudflare Stream — adaptive and ad-free but a new paid service. The
user chose YouTube for its reach and zero cost.

## R10 — Hostnames: www.chtiguevara.org served, the rest redirected by Cloudflare

**Finding**: Trefle serves client domains on their `www.` host through
Cloudflare for SaaS; apex hosts cannot be proxied that way (017, R2), and the
plan there was registrar forwarding for the root. Tested 2026-11-27: GoDaddy's
forwarding on chti-guevara.org **drops the path** (`/2012/08/21/…` → 404), so
it cannot keep old links.

**Decision**: Trefle serves **`www.chtiguevara.org`** (one Trefle domain).
`chtiguevara.org`, `chti-guevara.org` and `www.chti-guevara.org` move to
Cloudflare as free zones on the operator's account, each with one redirect
rule (path and query kept) to `https://www.chtiguevara.org`. A script
`infra/cloudflare/redirect-zone.sh <zone> <target>` creates that rule (edge
config as code). FR-023 is therefore met at the edge with no Trefle code; no
« alias domain » field is added.

**Consequence**: the blog's canonical address becomes `www.chtiguevara.org`;
every old `chtiguevara.org/…` link works through one 301. The zones must
keep the existing **Google mail records** of chtiguevara.org (MX
`aspmx.l.google.com` …) and GoDaddy's mail records of chti-guevara.org.

**Alternatives considered**: an alias field on domains handled by the
renderer — the apex requests would still never reach the origin. Proxying the
apex through a full zone pointed at the origin — needs our origin certificate
setup per zone. Rejected for now.
