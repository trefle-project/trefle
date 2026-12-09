---

description: "Task list for 024-blog, iteration 1 (necessary and sufficient for chtiguevara.org)"
---

# Tasks: Blog (dated articles per domain, WordPress import)

**Input**: Design documents from `specs/024-blog/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md) (see « Scope of this iteration »), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)

**Tests**: included — the constitution (Principle IV) requires tests for domain logic, data transformations, access rules, hooks, endpoints and cache invalidation, and a smoke check per new published template.

**Organization**: one phase per delivery slice of the plan; each slice is one PR stacked on `024-blog`. Order follows the plan (import before the renderer, decided 2026-11-27).

**Conventions** (apply to every task):
- Admin labels and messages in both languages: inline `{ fr, en }` labels, other strings in `apps/cms/src/i18n/fr.ts` + `en.ts` (023 rule; `admin-labels-config.test.ts` must stay green).
- Visitor texts in `apps/web/src/lib/visitor-copy.ts` (fr + en).
- Content fed to GrapesJS (imported pages) goes through the existing load-time text normalisation.
- Compose commands always with both files: `-f docker-compose.yml -f docker-compose.override.yml`.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1, US2, US3, US5 (spec user stories)

---

## Phase 1: Setup

- [x] T001 Move `jsdom` from `devDependencies` to `dependencies` in `apps/cms/package.json` (same version `^30.1.3`), run `npm install` at the repo root, confirm the cms Docker build still succeeds; Principle II justification goes in the PR body (plan, Complexity Tracking)
- [x] T002 [P] Create `packages/shared/src/blog.ts` and export it from `packages/shared/src/index.ts`: `BLOG_RESERVED_PREFIXES` (`/feed`, `/page/`, `/category/`, `/comments/feed`, `/sitemap.xml`, `/robots.txt`), `WP_LEGACY_QUERY_PARAMS` (`p`, `page_id`, `cat`, `attachment_id`), the embed provider list (YouTube → `youtube-nocookie.com`, Vimeo, Dailymotion, SoundCloud) with `embedFromUrl(url) → { provider, iframeSrc } | null`, and the shared `BlogArticle`/`BlogCategory` DTO types — *done without the DTO types: added with the renderer (PR 3), where they are first used*
- [x] T003 [P] Unit tests for `embedFromUrl` (watch, short `youtu.be`, `embed/`, Vimeo, Dailymotion, SoundCloud, unknown host → null) in `packages/shared/tests/blog.test.ts`

---

## Phase 2: Foundational — Slice 1, model + admin (PR 1)

**Purpose**: every collection and hook the import and the renderer need. The blog stays off everywhere: no visible change.

- [x] T004 Add the `blog` group to `apps/cms/src/collections/Domains.ts`: `enabled` checkbox default false; `title` text; `tagline` text; `pageSize` number « 1–50, default 10 »; `timeZone` select of IANA zones default `Europe/Paris`. (No `listLayout`/`articleLayout` in this iteration.) On save with `enabled` turned on, warn (not block) when a page of the domain sits under a reserved prefix (`BLOG_RESERVED_PREFIXES`) or at a `/YYYY/MM/DD/…` path — *done: the warning is a ui field (`BlogPathConflicts`) under « Blog activé », not a save hook*
- [x] T005 [P] Create `apps/cms/src/collections/Categories.ts`: `domain` (required), `name` (required), `slug` (required, « unique per domain », `a-z0-9-`, generated from the name when empty), `description`, `origin { system, externalId }`; compound unique index `(domain, slug)`; `beforeDelete` refuses when articles reference it, with the count in the message; access = same rules as pages
- [x] T006 [P] Create `apps/cms/src/collections/Redirects.ts`: `domain` (required), `from` (required, path or `/?p=<n>` form, « unique per domain »), `to` (required, path on the same domain), `source` select article / category / import / manual; compound unique `(domain, from)`; admin list shows a flag when `from` is now a live page/article path
- [x] T007 Create `apps/cms/src/fields/article-body.ts`: Lexical editor limited to headings h2–h4, paragraph, bold/italic/underline/strikethrough, link, ordered/unordered list, quote, upload (relation `media`), and a `BlocksFeature` block `embed { url (required), caption }`; plus `articleBodyToHtml(body)` using `convertLexicalToHTML` with a converter for `embed` that outputs the R8 placeholder markup (`<figure class="trefle-embed" data-provider data-src>` + `<a href=url>` fallback) and for uploads an `<img>` with the media URL and alt
- [x] T008 Create `apps/cms/src/collections/Articles.ts` per data-model.md: `domain` (required), `title` (required), `slug` (required, `a-z0-9-`, from title when empty), `body` (T007), `bodyHtml` (hidden), `excerpt`, `featuredImage` (upload → media), `category` (required, « same domain »), `authorName`, `language` (default the domain's), `status` draft/published default draft, `publishedAt` (date+time, « required when published; may be past or future »), `path` (read-only), `format` select standard/link/image/video/audio, `origin { system, externalId, url }`, `archivedComments[] { authorName, date, text }` (read-only except row delete), `seo { metaTitle, metaDescription }`; indexes `(domain, path)` unique, `(domain, status, publishedAt)`, `(domain, category, status, publishedAt)`, `(domain, origin.externalId)` unique when set; access = same rules as pages; register Articles, Categories, Redirects in `apps/cms/src/payload.config.ts`
- [x] T009 [P] Allow MP3 in the media library: add `audio/mpeg` to `mimeTypes` in `apps/cms/src/collections/Media.ts` (« ≤ 20 MB » for audio, images unchanged); in `apps/cms/src/fields/article-body.ts` the upload converter outputs `<audio controls preload="none" src>` + a download link for audio media; make sure `audio`/`source` and their `controls`/`preload`/`src` attributes pass `SANITIZE_CONFIG` in `packages/shared/src/html-allowlist.ts` (test in `packages/shared/tests/`)
- [x] T010 Create `apps/cms/src/lib/blog/path.ts`: `articlePath(publishedAt, slug, timeZone)` → `/YYYY/MM/DD/<slug>` (calendar date in `timeZone`), `slugify(title)`, `nextFreeSlug(slug, taken)` → `slug-2`, `slug-3`…
- [x] T011 Create `apps/cms/src/hooks/articles-path.ts` (`beforeChange`): derive `path` with T010 from the domain's `blog.timeZone`; suffix the slug on a same-day clash with another article; refuse (plain message) a path used by a page of the same domain; when the stored `path` changes on a published article, upsert a `redirects` row old → new (`source: article`) and rewrite redirects whose `to` was the old path (no chains) — *done in one file `apps/cms/src/hooks/articles.ts` with T012–T013*
- [x] T012 [P] Create `apps/cms/src/hooks/articles-body-html.ts` (`beforeChange`): `bodyHtml = articleBodyToHtml(body)`
- [x] T013 [P] Create `apps/cms/src/hooks/articles-revalidate.ts` (`afterChange`/`afterDelete`, pattern of `pages-revalidate.ts`): revalidate `domain:<id>` (old and new domain) when the published state or published content changes; categories `afterChange` and domains' `blog` group changes revalidate `domain:<id>` too
- [x] T014 Generate the migration `apps/cms/src/migrations/<timestamp>_024_blog.ts` (+ `.json`) with `payload migrate:create`; check it is expand-only (new tables, new nullable columns) and has a working `down`; add it to `apps/cms/src/migrations/index.ts`
- [x] T015 [P] Tests in `apps/cms/tests/blog-path.test.ts`: `articlePath` at 23:30 and 00:30 Paris time, across the DST change, in another zone; `slugify` with accents (« Trou de la sécu » → `trou-de-la-secu`); `nextFreeSlug`
- [x] T016 [P] Tests in `apps/cms/tests/db/blog-hooks.test.ts`: path derivation on create; same-day slug suffix; page-path conflict refused; date change on a published article creates a redirect and rewrites an existing redirect pointing at the old path; category delete refused with articles; `bodyHtml` produced with embed placeholder and image — *done as `apps/cms/tests/blog-hooks.test.ts` with an in-memory local API (the db tests use scratch tables, not Payload)*
- [x] T017 [P] Tests in `apps/cms/tests/access-blog.test.ts`: articles, categories, redirects follow the pages access rules (anonymous read only through the renderer's API key path, editors write, etc. — same matrix as `access-editor.test.ts`)
- [x] T018 Lint, typecheck, tests, `docker compose … up` smoke (admin opens Articles/Categories/Redirects, an article saves with a path); open PR 1 on `024-blog` — *admin login 200 and the three collections answer (anonymous refused) on the rebuilt cms image; editing through the admin left to the review*

**Checkpoint**: content can be created in the admin; nothing public changes.

---

## Phase 3: User Story 2 — Import a WordPress blog (Priority: P1) — Slice 2 (PR 2)

**Goal**: the chtiguevara.org export becomes 88 draft articles, 2 draft pages, 4 categories, 6 archived comments and Media images, with the report.

**Independent Test**: quickstart V3 — import into `blog.localhost`: counts 88 / 2 / 4 / 6, dates and paths equal WordPress's, re-import creates nothing, a non-WXR file is refused.

- [x] T019 [US2] Build the test fixture `apps/cms/tests/fixtures/wxr/chtiguevara-sample.xml` from the real export (needs the user's file in `~/Claude_projects/chtiguevara-export/`): ~8 posts covering each format (link, image, video, audio), two `[wpvideo]` posts, a `[youtube]` post, an MP3 post, a `[caption]`, a bare YouTube URL line, an unknown shortcode, a post with 2 categories, a post with approved + unapproved comments, one page, one attachment, one draft; strip commenters' e-mails/IPs from the fixture — *done as `apps/cms/tests/fixtures/wxr/blog-sample.xml` (8 published posts incl. a draft, 2 pages, attachments; every e-mail, name, IP and the postal address replaced)*
- [x] T020 [P] [US2] Create `apps/cms/src/lib/blog/wxr-parse.ts`: parse with jsdom in XML mode; `assertWxr(xml)` (root `<rss>`, namespace `http://wordpress.org/export/1.x/`, ≥ 1 `<item>`) throwing a plain-language error; `parseWxr(xml)` → `{ site { title, description, link }, categories[], items[] }` with, per item, the fields of contracts/wordpress-import.md « Mapping »; comment e-mail/IP/URL never read into the result
- [x] T021 [P] [US2] Create `apps/cms/src/lib/blog/wxr-normalise.ts`: `wpautop` (blank-line paragraphs, single newlines → `<br>`, block elements left alone); shortcodes `[caption]` → figure, `[youtube]`/`[vimeo]`/`[soundcloud]`/`[audio]`/`[embed]` and bare provider URLs on their own line → embed markers, `[gallery]` → images; unknown shortcodes kept as text and returned in `unknownShortcodes`; returns `{ html, embeds, images, unknownShortcodes, simplified }`
- [x] T022 [US2] Create `apps/cms/src/lib/blog/wxr-map.ts`: normalised HTML → Lexical with `convertHTMLToLexical` (jsdom) and the article-body editor config, embed markers → `embed` blocks; image sources on the blog's own hosts (`*.files.wordpress.com`, `*.wp.com`, the site's host) → Media through `apps/cms/src/lib/import/images.ts` (dedup, WebP, limits) with failures collected; other hosts kept as links and reported — *done; images linked to another site keep their link only in the report (`image-links`)*
- [x] T023 [US2] VideoPress and audio (research R11, FR-017a/b): in `apps/cms/src/lib/blog/wxr-normalise.ts` turn `[wpvideo <GUID>]` into a `videopress` marker and `[audio]`/`.mp3` links into audio markers; in `apps/cms/src/lib/blog/wxr-map.ts` a `videopress` marker becomes an Embed block with `videoReplacements[guid].url`, or, with no URL, a paragraph « Vidéo indisponible » + a `missingVideos` report line; MP3 sources on the blog's own hosts → Media through `guardedFetch` (stored as is, ≤ 20 MB)
- [x] T024 [US2] Embed availability: for each YouTube embed in the import, query `https://www.youtube.com/oembed?url=<url>&format=json` through `guardedFetch` (5 s timeout, at most 4 in parallel); a 401/404 answer adds an `unavailableEmbeds` report line, the embed is kept; network errors are not reported as unavailable
- [x] T025 [P] [US2] Tests in `apps/cms/tests/blog-wxr.test.ts` on the fixture: `assertWxr` accepts it and refuses a random XML and a truncated file; `parseWxr` counts and fields (GMT date, nicename, first category + extra terms, format, comments approved only, no e-mail anywhere in the output); `wpautop` cases; each shortcode case; unknown shortcode reported
- [x] T026 [US2] Create `apps/cms/src/collections/BlogImports.ts`: `domain` (required, « blog must be enabled »), `file` (upload `.xml`, « ≤ 50 MB »), `status` queued/running/done/failed/cancelled, `report` json, `startedBy`, `startedAt`, `finishedAt`; validate the file with `assertWxr` on create (nothing created when it fails, US2 scenario 4); add to the T014 migration (or a follow-up migration) and to `payload.config.ts` — *done; the export is kept in a `source` field no API caller can read (no temp file), max 20 MB*
- [x] T027 [US2] Analysis step on `blog-imports` create (after `assertWxr`): fill `videoReplacements[] { guid, postTitle, postDate, url }` with every VideoPress GUID found (url empty); the admin edits the urls (each must satisfy `embedFromUrl`, plain message otherwise) before **Start import**; shown as a table in `BlogImportView.tsx` — *done in `apps/cms/src/endpoints/blogImports.ts` (analyse)*
- [x] T028 [US2] Create `apps/cms/src/jobs/blogImport.ts` (task on the `imports` queue, pattern of `jobs/siteImport.ts`): for each category create-or-reuse by `(domain, slug)`; for each published post skip if `(domain, origin.externalId)` exists (→ `alreadyImported`), else create a **draft** article (`publishedAt` from `post_date_gmt`, `path` must equal the WordPress path — otherwise report under `simplified`), archived comments, featured image; for each published page create a draft Free page at its WordPress path through the normal page creation (starter frame + text normalisation); conflicts → `conflicts`; then create the redirects of the contract (`/?p=`, `/?page_id=`, `/?cat=`, `…/attachment/<slug>`, `/?attachment_id=`); check for cancellation between items; write the report (contract « Report »); register the task in `payload.config.ts`
- [x] T029 [P] [US2] Create `apps/cms/src/endpoints/blogImportStart.ts`, `blogImportCancel.ts`, `blogImportPublishAll.ts` (publish every still-draft article/page of that import, then one `domain:<id>` revalidation); admin-only access; register in `payload.config.ts` — *done in one file `apps/cms/src/endpoints/blogImports.ts`*
- [x] T030 [US2] Create `apps/cms/src/components/BlogImportView.tsx` (+ client part): start/cancel/publish-all buttons, progress, the report as readable lines each naming the post with a link to its draft; explicit loading, empty and error states; bilingual strings — *done as `BlogImportPanel.client.tsx`; not yet clicked through in the admin (2FA login), to do at review*
- [x] T031 [US2] Tests in `apps/cms/tests/db/blog-import.test.ts`: run the job on the fixture against the test DB with image fetches stubbed: counts, drafts only, dates/paths, comments without e-mail, redirects created, second run creates nothing, a missing image still imports the post and is reported, a page-path conflict is skipped and reported; a VideoPress video with a replacement becomes an embed and one without it gives the note + `missingVideos`; an MP3 becomes an audio Media item; a stubbed oEmbed 404 gives `unavailableEmbeds`; publish-all publishes and revalidates once — *done as `apps/cms/tests/blog-import.test.ts` with the in-memory local API; the real-DB run is T033*
- [x] T032 [US2] Fill the 19 `videoReplacements` for chtiguevara.org: once the user has uploaded the 15 missing clips to @ChtiGuevaraChannel (list in research R11 / the 2026-11-27 conversation), match GUIDs to channel videos by title via the channel's public page, have the user confirm the table, and paste it into the import — *done 2026-11-29: 19/19 links recorded in `~/Claude_projects/chtiguevara-export/videos-youtube.tsv` (outside the repo), each checked public and embeddable (oEmbed 200, `playableInEmbed`); pasted at the production import (runbook step 2)*
- [x] T033 [US2] Run the import of the **full** real export on the dev stack (quickstart V3), record counts and any report lines in the PR body; open PR 2 — *done: 88 articles, 2 pages, 4 categories, 6 comments, 43 images, 4 sounds, 238 redirects, 0 address differences, 27 s; second run creates nothing (90 already imported)*

**Checkpoint**: the whole blog exists as drafts in the dev admin.

---

## Phase 4: User Story 1 — Articles on the public site (Priority: P1) — Slice 3 (PR 3)

**Goal**: a domain with the blog on shows its home, pagination, articles and category lists in the built-in frame.

**Independent Test**: quickstart V2 (without the scheduled step) and V5 category part.

- [x] T034 [P] [US1] Create `apps/web/src/lib/blog-routes.ts`: pure `matchBlogRoute(path)` → `home` (`/`), `home-page` (`/page/<n>`, n ≥ 2; `/page/1` → redirect `/`), `category` (`/category/<slug>`, `/category/<slug>/page/<n>`), `article` (`/YYYY/MM/DD/<slug>`), or `null`
- [x] T035 [P] [US1] Tests in `apps/web/tests/blog-routes.test.ts`: every route form, `/page/0`, `/page/abc`, `/2012/13/01/x`, `/2012/08/21` (no slug) → null, unicode slug
- [x] T036 [US1] Create `apps/web/src/lib/payload-client/blog.ts`: `getArticleByPath(domainId, path)`, `listArticles(domainId, { categoryId?, page, pageSize })` → `{ docs, totalPages }`, `getCategoryBySlug`, `listCategories`, `getAdjacentArticles` — every query filters `status = published AND publishedAt <= now`, every fetch tagged `domain:<id>`
- [x] T037 [P] [US1] Create the server components in `apps/web/src/components/blog/`: `BlogFrame.tsx` (header with blog title + tagline + category menu, footer with the legal links, domain fonts/branding), `ArticleList.tsx` (title, date `<time>`, category, excerpt or first 200 characters, featured image via ImgProxy; empty state « aucun article »), `Pagination.tsx` (accessible names), `ArticleView.tsx` (h1, date in the article language and blog time zone, category link, author, featured image, sanitised `bodyHtml`, previous/next), `ArchivedComments.tsx` (« Commentaires (archive) »), with minimal CSS usable from 360px — *done in one file `apps/web/src/components/blog/blog.tsx`; plain `<a>` links as on pages (no RSC prefetch past the edge)*
- [x] T038 [P] [US1] Create `apps/web/src/components/blog/embed-loader.ts` (+ inclusion only on pages that contain an embed): on click on `.trefle-embed` button, replace the placeholder with the provider iframe from `embedFromUrl` (title attribute set); < 2 KB; no request to the provider before the click; without JS the link remains — *done as a client component `embed-loader.tsx` (adds the « Play » button; the stored HTML keeps a plain link for visitors without JS)*
- [x] T039 [US1] Wire the blog into `apps/web/src/app/[[...slug]]/page.tsx`: after the page lookup and before the `notFoundPagePath` fallback, if `domain.blog.enabled` and `matchBlogRoute` matches → render the list/article in `BlogFrame`; `generateMetadata` gives title/description for blog routes; visitor texts added to `apps/web/src/lib/visitor-copy.ts` (fr, en) — *done, the view is loaded by `apps/web/src/lib/blog.ts`*
- [x] T040 [US1] Make the renderer's page lookup (`getPublishedPage` in `apps/web/src/lib/payload-client/index.ts`) unchanged for pages and confirm a page at `/` still wins over the blog home (test) — *covered by `blog-render.test.tsx` « lets a page at the same path win »*
- [x] T041 [P] [US1] Tests in `apps/web/tests/blog-render.test.ts`: visibility filter (draft, future, published), pagination bounds, empty home state, blog off ⇒ 404, page at the same path wins; smoke render of list and article templates without error (Principle IV)
- [x] T042 [US1] e2e `apps/web/tests/e2e/blog.spec.ts`: publish 3 articles via the API on a test domain, check home order, article page, `/page/2` with page size 2, category page; axe on home, article, category (no serious/critical); an embed makes no third-party request before click — *done against an imported blog instead of articles created by the test (gated by `E2E_BLOG_URL`); 4/4 pass on the dev stack*
- [x] T043 [US1] Lint, typecheck, tests, compose smoke with the imported dev data (« publish all »), screenshots at 360px and desktop in the PR body; open PR 3 — *imported + published on `chtiguevara.localhost` in the rebuilt stack; every address checked; screenshots taken*

**Checkpoint**: the imported blog is readable on the dev host.

---

## Phase 5: User Story 3 — Old addresses keep working (Priority: P1) — Slice 4 (PR 4)

**Goal**: every chtiguevara.org address answers with content or one permanent redirect.

**Independent Test**: quickstart V4 (`check-old-urls.mjs`) — zero 404 — and V7 through the edge.

- [x] T044 [P] [US3] Add `getRedirect(domainId, from)` to `apps/web/src/lib/payload-client/blog.ts` (tagged `domain:<id>`)
- [x] T045 [US3] In `apps/web/src/app/[[...slug]]/page.tsx`, after the blog step: a stored redirect for the path → `permanentRedirect(to)` (ignored when `to` is no longer live); feed variants `/feed/rss`, `/feed/rss2`, `/feed/atom`, `/comments/feed` → 301 `/feed` — *done; a redirect to a target that is no longer live is not filtered (the hooks keep targets up to date; an unpublished article's old links then 404)*
- [x] T046 [US3] Create `apps/web/src/app/wp-legacy/route.ts` (internal): reads `p`/`page_id`/`cat`/`attachment_id`, looks up `from = "/?<param>=<n>"`, answers 301 to the target or the domain's 404 — *replaced: the lookup is done in the middleware itself, which already resolves the domain; with no stored redirect the request goes on unchanged (no internal route)*
- [x] T047 [US3] In `apps/web/src/middleware.ts`: a request carrying a `WP_LEGACY_QUERY_PARAMS` parameter is rewritten to `/wp-legacy`; a `replytocom` parameter → 301 to the same URL without it — *done; redirects are absolute (Next refuses a relative Location: « Invalid URL » 500) on the forwarded scheme and host*
- [x] T048 [P] [US3] In `apps/edge/src/classify.ts`: `pass` for `/feed`, `/feed/*`, `/category/*/feed`, `/comments/feed`, `/sitemap.xml`, `/robots.txt`, and any request with `p`, `page_id`, `cat`, `attachment_id` or `replytocom` in its query; tests in `apps/edge/tests/classify.test.ts`
- [x] T049 [P] [US3] Tests in `apps/web/tests/blog-redirects.test.ts`: stored redirect hit, redirect to a dead target ignored, `/?p=` → article, `/?p=` unknown → 404, `replytocom` stripped, trailing-slash article URL → one 308 then 200
- [x] T050 [US3] Create `specs/024-blog/scripts/check-old-urls.mjs`: read the live WordPress sitemap(s) of the given origin, add the FR-021 variants for each post (`?p=`, trailing slash, `/attachment/…` when known, feeds), request each against the test host without following more than one redirect, print status per URL and a summary; exit non-zero on any 404
- [x] T051 [US3] Run V4 against the dev host with the imported, published blog; paste the summary into the PR body; open PR 4 — *dev host: 285 addresses, 281 OK (190 through one redirect); the 4 feed addresses wait for `/feed` (PR 5)*

**Checkpoint**: MVP for chtiguevara.org complete (slices 1–4).

---

## Phase 6: User Story 5 — Feed, sitemap, SEO essentials (Priority: P2) — Slice 5 (PR 5)

**Goal**: the old feed address keeps serving subscribers; search engines get a sitemap and proper article metadata.

**Independent Test**: quickstart V5 (feed validator, sitemap, view-source of an article).

- [x] T052 [P] [US5] Create `apps/web/src/app/feed/route.ts`: RSS 2.0 of the 20 newest visible articles (title, link, guid = canonical URL, `pubDate` RFC 822 from `publishedAt`, category, description = excerpt), channel from `blog.title`/`tagline`; `application/rss+xml; charset=utf-8`; 404 when the blog is off; tagged `domain:<id>`
- [x] T053 [P] [US5] Create `apps/web/src/app/sitemap.xml/route.ts` (every domain): published pages except layout types + visible articles + category pages, with `lastmod`; and `apps/web/src/app/robots.txt/route.ts` (`User-agent: *`, `Allow: /`, `Sitemap: https://<host>/sitemap.xml`) — *done; robots.txt also keeps /api/, /preview/, /confirm, /unsubscribe, /form-retry out; both apply to every domain*
- [x] T054 [US5] Article head in `generateMetadata` / page: canonical `https://<host><path>`, Open Graph `og:type=article`, `og:image`, `article:published_time`, `article:modified_time`, JSON-LD `BlogPosting` (headline, datePublished, dateModified, image, author name; nonce like other inline scripts), `link rel=alternate type=application/rss+xml` to `/feed` on blog pages
- [x] T055 [P] [US5] Tests in `apps/web/tests/blog-feed.test.ts`: feed XML well-formed and escaped, 20 items, no draft/future item, dates; sitemap lists each published article once and no draft; robots content; JSON-LD fields
- [x] T056 [US5] Validate `/feed` with the W3C validator (paste), record result in the PR body; open PR 5 — *W3C: « This is a valid RSS feed » (only note: self link vs pasted input); old-URL check now 285/285*

---

## Phase 7: Polish & infra — Slice 6 (PR 6)

- [x] T057 [P] Create `infra/cloudflare/redirect-zone.sh <zone> <https-target>`: on an existing zone of the operator's account, create or update one Single Redirect rule « all requests → target + same path + query, 301 », and print the DNS records the zone must contain (proxied placeholder A/AAAA for apex and `www`); idempotent; usage in `infra/cloudflare/README.md` (research R10, mail records kept) — *done; the target host is never redirected (www.chtiguevara.org lives in the chtiguevara.org zone); token `CLOUDFLARE_REDIRECT_TOKEN`*
- [x] T058 [P] Document the blog in `docs/features.md` (new « Blog » section) and a guide `docs/blog.md` + `docs/blog.fr.md` (turn on, write, import from WordPress, old addresses, what is deferred)
- [x] T059 Run the full quickstart V1–V7 on the dev stack (V7 with `test:e2e:docker:edge`), fix findings, record verification in the PR body; open PR 6 — *V1–V6 run along PRs 1–5 on the rebuilt dev stack (import, pages, e2e, axe, old-URL check 285/285, W3C feed). V7 (`test:e2e:docker:edge`) NOT run: edge behaviour covered by the classify unit tests only — to run before release*
- [x] T060 Write the production switch runbook (quickstart V8) as copy-paste blocks for the user — run by the user after release: import on prod into `www.chtiguevara.org`, publish all, V4 against the Trefle host, `add-client-domain.sh www.chtiguevara.org`, move both domains' DNS to Cloudflare keeping mail records, `redirect-zone.sh` ×2, V4 against `https://chtiguevara.org`, then close WordPress.com — *done as `specs/024-blog/bascule-chtiguevara.fr.md`; the checker can read the saved WordPress sitemap (snapshot in ~/Claude_projects/chtiguevara-export/wordpress-sitemap.xml)*

---

## Dependencies & Execution Order

- **Phase 1** → **Phase 2** (blocks everything).
- **Phase 3 (US2 import)** needs Phase 2 and the user's export file (T019).
- **Phase 4 (US1)** needs Phase 2 only; it can be built in parallel with Phase 3, but its checkpoint (T043) uses the imported data.
- **Phase 5 (US3)** needs Phase 3 (redirect rows from the import) and Phase 4 (catch-all wiring).
- **Phase 6 (US5)** needs Phase 4.
- **Phase 7** needs all of the above.

PRs are stacked in this order: PR 1 → PR 2 → PR 3 → PR 4 → PR 5 → PR 6, each pushed and opened without waiting for the previous one's merge.


## Phase 8: Blog style (added 2026-11-28, PR 7)

Iteration 1 keeps the built-in frame; a domain restyles it without shared blocks or GrapesJS layouts (user's call 2026-11-28: style stored once per domain, emitted in every blog page).

- [x] T061 Domains → Blog: `logo` (upload, images) and `css` (code, CSS) fields; migration `20261128_115613_024_blog_style` (expand-only, idempotent down)
- [x] T062 Renderer: logo instead of the title text (title = alt, not lazy), blog CSS in `<style data-trefle="blog-css">` (background URLs through ImgProxy, `</style` neutralised), `tf-blog-cat-<slug>` on list items and the article, the domain's first font as the text font; tests in `apps/web/tests/blog-render.test.tsx`
- [x] T063 Document the style fields and class list in `docs/blog.md` + `docs/blog.fr.md`; chtiguevara.org CSS and theme images in `~/Claude_projects/chtiguevara-export/` (`blog-chtiguevara.css`, `images-du-theme/`), step « 2 bis » in the switch runbook

## Phase 9: Basic SEO (added 2026-11-28, PR 8)

From a technical SEO audit of the dev blog (user validated items 1–5 on 2026-11-28). No migration.

- [x] T064 Article meta description fallback: own SEO text, else excerpt/text; when missing, equal to the title, the import's « Vidéo indisponible. » placeholder or under 70 characters, a sentence from title, category, date and blog name (+ tagline if it fits), 160 characters max
- [x] T065 Share image: featured image, else the YouTube thumbnail of the first video, else the domain's default Open Graph image, else the blog logo (lists too)
- [x] T066 `BlogPosting` gains `description` and a nested `VideoObject` (name, thumbnail, upload date, embed URL) for YouTube articles
- [x] T067 Real last change: `dateModified`, `og:modifiedTime` and sitemap `lastmod` ignore the import / « Publish all » saves (`articleLastModified`); the home's `lastmod` = its newest article's
- [x] T068 The blog title (or logo) is the `<h1>` of the home and its next pages only; tests in `blog-feed.test.ts` and `blog-render.test.tsx`
- [x] T069 Deleting a published article sends its address and every redirect that led to it to the blog home, 301 (`articleRedirectsOnDelete`, user's call 2026-11-28: no 404); `check-old-urls.mjs` accepts « drop trailing slash, then stored redirect »; test in `apps/cms/tests/blog-hooks.test.ts`
- [x] T070 chtiguevara « Liens »: 59 links checked (YouTube/Dailymotion APIs, DNS, HTTP, repurposed domains) on 2026-11-28; 20 dead articles + « Not' bassin minier » and « Hacking ! » (user's call 2026-11-30) = 22 to delete after the prod import (runbook step « 2 quater », V4 still expects 285 OK); checker `~/Claude_projects/chtiguevara-export/verifier-liens.py`

## Phase 10: Category order (added 2026-11-29, PR 9)

- [x] T071 Category **Article order** (`articleOrder`: `newest` default, `oldest`), migration `024_category_order` (nullable, empty = newest, existing categories untouched); the category list sorts by it and flips its page links (« ← Articles plus anciens » / « Articles plus récents → »); home, feed and adjacent links unchanged; chtiguevara Video = oldest (runbook « 2 ter »); tests in `blog-render.test.tsx`



- Phase 1: T002 ‖ T003 (after T002's file exists).
- Phase 2: T005 ‖ T006 ‖ T007; then T012 ‖ T013; tests T015 ‖ T016 ‖ T017.
- Phase 3: T020 ‖ T021; T025 alongside; T029 ‖ T030 after T028.
- Phase 4: T034 ‖ T035 ‖ T037 ‖ T038; T041 alongside T039.
- Phase 5: T044 ‖ T048 ‖ T049.
- Phase 6: T052 ‖ T053 ‖ T055.

## Implementation Strategy

1. **MVP = Phases 1–5** (PRs 1–4): chtiguevara.org can go live on Trefle with every old link working.
2. Phase 6 before the DNS switch (feed subscribers, sitemap for Search Console).
3. Phase 7, release (version/tag on the user's call), then the user runs the switch (T060).
4. Iteration 2 backlog (spec « Scope »): scheduled publishing, date archives, per-category feeds, category rename redirects, GrapesJS blog layouts.

## Phase 11: Video thumbnails stored with us (added 2026-12-01)

- [x] T072 YouTube thumbnails: the embed block gains **Vignette** (`poster`, upload → media); at article save `ensureEmbedPosters` (`lib/blog/video-posters.ts`) fetches `maxresdefault.jpg` (else `hqdefault.jpg`) once, stores it as `youtube-<id>-<hash8>.webp` (reused by any later article with the same video; a chosen poster is never replaced; a failed fetch keeps the plain button); `bodyHtml` carries `<img class="trefle-embed-poster" alt="">`; the loader puts « Lire » on it (`trefle-embed-cover`), a click on the image plays too; share image and `VideoObject.thumbnailUrl` use our copy. Existing articles: task `video-posters` queued once by migration `024_video_posters_queue` (re-saves the articles still without one, one revalidation). Each media upload gets its own `context` and no `req` (PR #138). Tests: `video-posters.test.ts`, `blog-hooks.test.ts`, `blog-feed.test.ts`
