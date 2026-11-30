# Quickstart: validate 024-blog

Prerequisites: the dev stack up with both compose files, a seeded admin, a
test domain `blog.localhost` with the blog **on**, and the chtiguevara.org WXR
export at `~/Claude_projects/chtiguevara-export/` (file name as exported).

Contracts: [public-routes.md](contracts/public-routes.md),
[wordpress-import.md](contracts/wordpress-import.md). Model:
[data-model.md](data-model.md).

## V1 — Automated checks

```bash
cd /path/to/trefle
npm run lint && npm run typecheck && npm test
```

Expected unit coverage (Principle IV): `matchBlogRoute`, path/date derivation
across time zones and DST, slug suffixing, redirect rewrite (no chains),
visibility filter, WXR parse + mapping (fixture trimmed from the real export),
`wpautop` + shortcode normalisation, comment field stripping, feed XML,
sitemap, `classify()` pass rules, access rules on the new collections.

## V2 — Articles (US1)

- Publish three articles dated 2026-11-01, -02, -03 in category « Test »:
  `http://blog.localhost/` lists them newest first; each opens at
  `/2026/11/0X/<slug>`.
- Set page size 2: the oldest is on `/page/2`; `/page/1` → 301 `/`.
- Publish an article dated in 3 minutes: absent from `/`, `/feed` and
  `/sitemap.xml`; present within 5 minutes after its time, with no action.
- Change a published article's date: old address → one 301 → new one.
- Unpublish it: address → 404, gone from lists and feed.

## V3 — Import (US2)

- Blog imports → New → domain `blog.localhost`, upload the WXR → Start.
- Expected report: 88 articles, 2 pages, 4 categories, 6 comments, 0
  conflicts; images counted with any missing listed by post.
- Compare dates: every article's date and path equal the WordPress post's
  (script in the PR body lists any difference — expected: none).
- Run the same import again: 0 created, 88 « already imported ».
- Upload a random `.xml` file: refused with the plain-language message, nothing
  created.

## V4 — Old addresses (US3, SC-002)

After « Publish all imported », request every URL of the WordPress sitemap
plus the variants of FR-021, against the test host:

```bash
cd /path/to/trefle
node specs/024-blog/scripts/check-old-urls.mjs https://chtiguevara.org http://blog.localhost
```

Expected: every line `200` or a single `301/308` to a `200`; zero `404`.
(The script is written with the tasks; it reads the live WordPress sitemap and
rewrites its host.)

## V5 — Categories, archives, feed, SEO (US4, US5)

- `/category/photo` lists only Photo articles; `/2012/08` only August 2012;
  `/2012/01` → 404.
- Rename a category: old address → 301.
- `/feed` passes the W3C feed validator (paste the XML); 20 items, original
  dates; `/feed/rss` → 301 `/feed`.
- An article page has canonical, Open Graph and `BlogPosting` JSON-LD (view
  source).

## V6 — Layouts (US6) and quality

- Edit the article layout (change heading colour), publish: every article
  shows it; article texts unchanged. Remove the Blog content block: publish
  refused.
- axe: home, an article, a category page — no serious/critical violation;
  360px wide usable; client JS within budget (embed script < 2 KB).
- A video article: no request to the provider before clicking « Play »
  (DevTools network); without JS the link opens the video.

## V7 — Edge (test host with the Worker on)

- Publish an article: it appears on `/` through the edge within the usual delay.
- `/?p=<id>` through the edge → 301 to the article (not the cached home).

## V8 — Production switch (after release, done by the user)

Not part of the feature. Step-by-step version, with the exact records and
commands: [bascule-chtiguevara.fr.md](bascule-chtiguevara.fr.md). Summary:

1. Import on prod into the domain `www.chtiguevara.org`, publish all, run V4
   against the Trefle host before touching DNS.
2. `infra/cloudflare/add-client-domain.sh www.chtiguevara.org`.
3. Move `chtiguevara.org` and `chti-guevara.org` DNS to Cloudflare zones,
   keeping their mail records (Google MX for chtiguevara.org), then
   `infra/cloudflare/redirect-zone.sh` for each (research R10).
4. Run V4 again against `https://chtiguevara.org`; then close the WordPress.com
   site.
