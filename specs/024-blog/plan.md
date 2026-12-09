# Implementation Plan: Blog (dated articles per domain, WordPress import)

**Branch**: `024-blog` | **Date**: 2026-11-27 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/024-blog/spec.md`

## Summary

Give any Trefle domain a blog — dated articles with a category, a paginated
home, category and date archives, an RSS feed and a sitemap — and an importer
that moves a WordPress blog in with its dates, addresses and archived comments.
First user: chtiguevara.org (88 posts, 2012).

Approach (research.md): three new collections (`articles`, `categories`,
`redirects`) plus `blog-imports`, and a `blog` settings group on `domains`
(R1). Article bodies are Lexical rich text rendered to HTML once at save and
sanitised like pages (R2). An article's path `/YYYY/MM/DD/slug` is derived in
the blog's time zone and stored (R3). The renderer's catch-all adds two steps
after the page lookup — blog routes, then stored redirects — and new route
handlers serve the feed, sitemap and robots.txt (R4). The blog's look comes
from two new page types edited in GrapesJS with one « Blog content » slot
block (R5). Scheduled articles appear through a one-minute task (R7); embeds
are click-to-load (R8). The WXR importer is a Payload task on the `imports`
queue, reusing the site-import pattern and the image pipeline (R9). Hosts:
`www.chtiguevara.org` is served; the apex and `chti-guevara.org` redirect at
Cloudflare (R10).

## Technical Context

**Language/Version**: TypeScript (strict), Node.js 24

**Primary Dependencies**: Payload 3.92.1 (`@payloadcms/richtext-lexical`
already configured), Next 16.4.6, GrapesJS 0.22.16. `jsdom` 30.1.3 moves from
the cms's dev dependencies to its runtime dependencies (WXR parsing and
Payload's HTML → Lexical conversion need a DOM). Nothing else new.

**Storage**: PostgreSQL — 4 new tables (articles, categories, redirects,
blog_imports), `domains.blog_*` columns, 2 new `pages.page_type` enum values.
Expand-only migrations.

**Testing**: Vitest (cms, web, edge, shared); Playwright e2e for the blog
routes and one import of a trimmed WXR fixture; axe on the blog templates.

**Target Platform**: the existing Docker Compose stack on the VPS behind
Cloudflare (edge Worker on).

**Project Type**: web — monorepo (`apps/cms`, `apps/web`, `apps/edge`,
`packages/shared`).

**Performance Goals**: blog pages served from the edge cache like pages;
uncached render of a list ≤ the current page render time (one indexed query
per list). Embed script < 2 KB.

**Constraints**: client JS per page ≤ ~150 KB gzipped; no third-party request
before a visitor clicks an embed; old WordPress URLs answer with ≤ 1 redirect.

**Scale/Scope**: first blog 88 articles; design target a few thousand
articles per domain (pagination and indexes, no full scans).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Simplicity | One blog per domain as a group on `domains` (no `blogs` table); comments as an array field; redirects table shared by three writers; no alias-domain feature in code (edge rule instead, R10); media-archive upload left out (R9). | ✅ |
| II. Stack-native | Payload collections/hooks/tasks, Lexical (already the configured editor), GrapesJS page types and block, Next route handlers. One dependency *moved* (`jsdom`, already in the lockfile) — justified below. | ✅ (justified) |
| III. Small, reversible | Expand-only migrations; blog off by default per domain (the flag hides everything); import creates drafts only; each user story ships as its own PR. | ✅ |
| IV. Tests where it matters | Unit tests for route matching, path/date derivation, redirects, visibility, WXR mapping, normalisation, feed/sitemap, `classify()`, access rules; one smoke/e2e per new published template (list, article). | ✅ |
| V. Quality felt | Empty/loading/error states for lists and the import view; axe on list/article; embeds work without JS (link); report lines name the post. | ✅ |
| Architecture — edge | `classify()` gains pass rules for feeds, sitemap, robots and WordPress query links (R6); redirect zones created by a script in `infra/cloudflare/`. | ✅ |

Post-design re-check (after data-model and contracts): no change — still ✅.

## Project Structure

### Documentation (this feature)

```text
specs/024-blog/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R10
├── data-model.md
├── quickstart.md        # V1–V8
├── contracts/
│   ├── public-routes.md
│   └── wordpress-import.md
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
apps/cms/src/
├── collections/
│   ├── Articles.ts                 # new
│   ├── Categories.ts               # new
│   ├── Redirects.ts                # new
│   ├── BlogImports.ts              # new
│   ├── Domains.ts                  # + blog group
├── fields/article-body.ts          # Lexical features + Embed block + HTML converters
├── hooks/
│   ├── articles-path.ts            # date/slug → path, conflicts, redirect on change
│   ├── articles-body-html.ts       # Lexical → bodyHtml
│   ├── articles-revalidate.ts      # domain:<id>
│   ├── redirects-no-chain.ts
├── jobs/blogImport.ts              # R9
├── lib/blog/                       # path.ts, wxr-parse.ts, wxr-normalise.ts, wxr-map.ts
├── endpoints/blogImportStart.ts, blogImportCancel.ts, blogImportPublishAll.ts
├── components/BlogImportView.tsx
└── migrations/2026xxxx_024_blog.ts

apps/web/src/
├── app/[[...slug]]/page.tsx        # + blog routes, + redirect lookup
├── app/feed/route.ts               # + feed/[variant] redirects
├── app/category/[slug]/feed/route.ts
├── app/sitemap.xml/route.ts
├── app/robots.txt/route.ts
├── app/wp-legacy/route.ts          # internal: ?p= / ?page_id= / ?cat= lookups
├── components/blog/                # list, article, pagination, comments, embed, frame
├── lib/blog-routes.ts              # matchBlogRoute (pure)
├── lib/payload-client/blog.ts      # articles/categories/redirects fetches
└── middleware.ts                   # rewrite WordPress query links, strip replytocom

apps/edge/src/classify.ts           # pass rules (R6)
packages/shared/src/blog.ts         # reserved paths, embed providers, shared types
infra/cloudflare/redirect-zone.sh   # R10
```

**Structure Decision**: the existing monorepo layout; blog code sits next to
the matching page code in each app (collections, hooks, jobs, components).

## Delivery slices (one PR each, stacked on `024-blog`)

Iteration 1 — « necessary and sufficient for chtiguevara.org » (spec, Scope):

1. **Model + admin** — collections, domain `blog` group, migration, hooks
   (path, bodyHtml, redirect on path change, revalidate), Lexical body with
   Embed block. Blog off everywhere ⇒ no visible change.
2. **US2 import** — WXR parse/normalise/map, job, admin view, report,
   publish-all. Tested on the real export as soon as it lands.
3. **US1 renderer** — home, pagination, article page and category lists in the
   built-in frame, visibility filter, embed placeholder, archived comments.
4. **US3 old addresses** — redirect lookup, WordPress query links, middleware,
   edge pass rules, `check-old-urls.mjs`.
5. **US5 essentials** — `/feed` (+ variants), sitemap, robots, SEO head.
6. **Infra** — `redirect-zone.sh`, docs.

Iteration 2 (later, backlog): scheduled publishing task (R7), date archives,
per-category feeds, category rename redirects and move dialog, GrapesJS
layouts (R5).

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|---|---|---|
| `jsdom` moved to cms runtime dependencies | WXR is XML and Payload's `convertHTMLToLexical` takes a JSDOM instance; already in the lockfile (dev dep of cms and grapesjs-page-import), actively maintained, server-only. | `sax` (transitive only, would become a new direct dep and still leave HTML → Lexical without a DOM); hand-rolled XML parsing (fragile). |
| Two Cloudflare redirect zones (operator account) | Apex hosts can't be proxied through Cloudflare for SaaS, and GoDaddy forwarding drops the path (tested 2026-11-27). | Registrar forwarding (breaks every old link); an alias-domain feature in the renderer (the apex request would never reach it). |
