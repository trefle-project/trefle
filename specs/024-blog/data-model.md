# Data Model: Blog

**Feature**: [spec.md](spec.md) | **Research**: [research.md](research.md)

All changes go through Payload migrations, expand-only (Principle III): new
tables, new nullable columns, two new select values. Nothing is dropped.

## `domains` — new `blog` group

| Field | Type | Rules |
|---|---|---|
| `blog.enabled` | checkbox | default false. Off ⇒ every blog route answers as if it did not exist (FR-001) |
| `blog.title` | text | feed title; falls back to the domain label |
| `blog.tagline` | text | feed description |
| `blog.pageSize` | number | 1–50, default 10 |
| `blog.timeZone` | select (IANA) | default `Europe/Paris`; used for article dates and paths (R3) |
| `blog.listLayout` | relationship → pages | must be a page of this domain with type Blog list layout |
| `blog.articleLayout` | relationship → pages | must be a page of this domain with type Blog article layout |

Turning `enabled` on checks for pages at reserved paths (`/feed`, `/page/…`,
`/category/…`, `/YYYY…`) and warns (spec edge case); it does not block.

## `pages` — two new `pageType` values

`blog-list-layout`, `blog-article-layout`. For these types `path` is optional
and ignored; the renderer's page lookup excludes them. Publishing requires
exactly one **Blog content** block (guard, like the lead-form guard).

## `articles` (new)

| Field | Type | Rules |
|---|---|---|
| `domain` | relationship → domains | required |
| `title` | text | required |
| `slug` | text | required; lowercase, `a-z0-9-`; generated from the title when empty |
| `body` | richText (Lexical, restricted features + Embed block) | |
| `bodyHtml` | textarea, hidden | written by hook from `body` (R2) |
| `excerpt` | textarea | optional; list and feed fall back to the first 200 characters of the text |
| `featuredImage` | upload → media | optional |
| `category` | relationship → categories | required; same domain |
| `authorName` | text | optional |
| `language` | relationship → languages | defaults to the domain's |
| `status` | select draft / published | default draft |
| `publishedAt` | date (date and time) | required when published; may be past or future |
| `path` | text, read-only | `/YYYY/MM/DD/<slug>` in `domain.blog.timeZone`; unique per domain (R3) |
| `liveAnnounced` | checkbox, hidden | R7 |
| `format` | select standard / link / image / video / audio | informational; from WordPress `post_format` |
| `origin` | group `{ system, externalId, url }` | set by the importer; `(domain, origin.externalId)` unique |
| `archivedComments` | array `{ authorName, date, text }` | read-only in the admin except delete row (FR-014) |
| `seo` | group `{ metaTitle, metaDescription }` | same as pages |

Indexes: `(domain, path)` unique; `(domain, status, publishedAt desc)`;
`(domain, category, status, publishedAt desc)`.

Visibility rule (renderer queries, feed, sitemap): `status = published AND
publishedAt <= now`.

State transitions: draft → published (needs `publishedAt`, category); published
→ draft (leaves lists, address 404, no redirect); any path change while
published → redirect old → new.

## `categories` (new)

| Field | Type | Rules |
|---|---|---|
| `domain` | relationship → domains | required |
| `name` | text | required |
| `slug` | text | required, unique per domain |
| `description` | textarea | optional |
| `origin` | group `{ system, externalId }` | importer |

Slug change ⇒ redirect `/category/<old>` → `/category/<new>` (and its feed).
Delete with articles ⇒ refused with the article count; the admin offers to move
them to another category first (US4 scenario 2).

## `redirects` (new)

| Field | Type | Rules |
|---|---|---|
| `domain` | relationship → domains | required |
| `from` | text | path, or `/?p=<n>` style for WordPress query links; unique per domain |
| `to` | text | path on the same domain |
| `source` | select article / category / import / manual | |

No chains: when a target moves, redirects pointing at it are rewritten to the
new target in the same hook. A redirect whose `from` becomes a live page or
article path is ignored at read time (the content wins) and listed in the
admin.

## `blog-imports` (new)

| Field | Type | Rules |
|---|---|---|
| `domain` | relationship → domains | required; blog must be enabled |
| `file` | upload (WXR `.xml`, ≤ 50 MB) | |
| `status` | queued / running / done / failed / cancelled | |
| `videoReplacements` | array `{ guid, postTitle, postDate, url }` | filled by the analysis step (guid, title, date) and by the admin (url, must be a supported embed URL); read by the job (R11) |
| `report` | json | counts, conflicts, missing images, missing videos, unavailable embeds, unknown shortcodes, simplified posts |
| `startedBy`, `startedAt`, `finishedAt` | | |

## `media`

`mimeTypes` gains `audio/mpeg` (MP3, ≤ 20 MB). Imported images are ordinary
Media items (012 pipeline); imported MP3s are stored as they are.
