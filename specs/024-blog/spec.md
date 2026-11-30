# Feature Specification: Blog (dated articles per domain, WordPress import)

**Feature Branch**: `024-blog`

**Created**: 2026-11-27

**Status**: Clarified

**Input**: User description: « J'aimerais reprendre le site web chti-guevara.org … le reprendre sous Trefle en gardant malgré tout les dates de publication, etc. … l'ajout d'une nouvelle fonctionnalité Blog dans Trefle ne serait pas si difficile. »

## Clarifications

### Session 2026-11-27

- Q: How is an article's body written? → A: A simple text editor; the layout around it is designed once per domain in the visual editor.
- Q: What happens to comments? → A: Imported and shown read-only; no new comments.
- Q: Which is the main address? → A: `chtiguevara.org`; `chti-guevara.org` becomes an alias that redirects.
- Q: Where do the blog's own videos go (19 VideoPress clips hosted by WordPress.com)? → A: on the owner's YouTube channel (@ChtiGuevaraChannel, 4 already there, 15 to upload); the import swaps each VideoPress video for its YouTube address. The 4 MP3 sounds go into Trefle's media library.

## Scope of this iteration (decided 2026-11-27)

« Le nécessaire et suffisant pour chtiguevara.org. » This iteration ships:

- **US1** without scheduled publishing: the visibility rule `publishedAt <= now`
  holds, but nothing brings a future article live on time (FR-005's « without
  manual action » and SC-004's scheduled part are deferred).
- **US2** in full (posts, pages, categories, archived comments, images), with
  the import moved right after the data model.
- **US3** in full.
- **US4** category lists only — no date archives (`/YYYY/`, `/YYYY/MM/`), no
  category rename redirect, no move-before-delete dialog (deleting a category
  with articles is simply refused).
- **US5** the blog feed `/feed` (+ WordPress feed variants), the sitemap,
  `robots.txt` and the article SEO head — no per-category feeds.
- **US6** deferred: the blog renders in a built-in frame (blog title, tagline,
  category menu, domain fonts and branding), not in GrapesJS layouts.

Deferred items stay in this spec as the next iteration's backlog.

## Context

Trefle serves **pages**: each one has a domain, a path, a type, a status and a
publication date, and is composed in the visual editor. It has no notion of a
dated **article**: nothing lists articles newest first, groups them by
category, paginates them, or publishes a feed. A site whose content is a
stream of dated posts can only be rebuilt today as a pile of unrelated pages
with hand-maintained index pages.

The first site to need this is the blog **chtiguevara.org** (inventory
2026-11-27):

- Hosted on WordPress.com, title « chtiguevara », tagline « Viv' Eul'
  Revolution ! ». `chti-guevara.org` (another registrar) only redirects to it.
- **88 posts**, published 2012-05-01 → 2012-10-02, nothing since. Mostly short:
  43 « link », 22 « image », 19 « video », 4 « audio » posts, filed in the
  categories Liens, Photo, Video, Audio.
- 2 pages (Contact, Partenaires), **6 comments** in total.
- URLs follow the WordPress pattern `/2012/08/21/pirate-de-la-deule/`, plus
  `/category/<name>/`, `/page/<n>/` and `/feed/`.
- The owner has full access to the WordPress.com account and the domains, so
  a complete export (posts, pages, comments, media) is available.

This feature gives Trefle a blog for any domain — articles with a date,
categories, a paginated list and a feed — and an importer that moves a
WordPress blog in **without changing its dates or its public addresses**.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Publish dated articles on a domain's blog (Priority: P1)

An editor turns on the blog for a domain, writes an article (title, body,
category, publication date), and publishes it. The article gets its own
address containing its date, and appears at the top of the blog's home list.
Older articles move down; past a set number per page, the list continues on
numbered pages.

**Why this priority**: this is the blog itself. Without it there is nothing to
import into, and on its own it lets any Trefle domain run a blog.

**Independent Test**: on a test domain with the blog on, publish three
articles dated on three different days: the blog home lists them newest
first, each links to an address of the form `/YYYY/MM/DD/slug/`, and each
article page shows its title, date, category and body. With the page size set
to 2, the third article is on `/page/2/`.

**Acceptance Scenarios**:

1. **Given** a domain with the blog on and no article, **When** a visitor opens
   the blog home, **Then** they see a clear « no article yet » state, not an
   error.
2. **Given** a draft article, **When** a visitor opens its address, **Then** it
   is not found; **When** the editor previews it, **Then** they see it exactly as
   it will be published.
3. **Given** an article whose publication date is set in the future, **When** it
   is published, **Then** it stays invisible to visitors until that date and time
   (domain time zone), then appears without any further action.
4. **Given** a published article, **When** the editor changes its body, **Then**
   the article page and every list it appears in show the change within the
   usual publishing delay.
5. **Given** a published article, **When** the editor changes its publication
   date, **Then** its address changes and the old address permanently redirects
   to the new one.

---

### User Story 2 - Import a WordPress blog with its dates and addresses (Priority: P1)

An administrator uploads a WordPress export file (and the media archive) for a
domain. Trefle creates one article per post, keeping its title, slug, author
name, original publication date and time, category, format and body, and one
page per WordPress page. Images move into Trefle's media library; embedded
videos, sounds and links are kept. Approved comments are
kept read-only (FR-014). A report lists what was imported, what was simplified and what needs a
decision.

**Why this priority**: it is the reason for the feature; re-typing 88 posts by
hand would lose their dates' trustworthiness and take days.

**Independent Test**: import the chtiguevara.org export into a test domain:
88 articles and 2 pages exist as drafts, each article's date matches the
WordPress one to the minute, each article's address matches its WordPress
address, images display from Trefle's own storage, and the report counts 88 /
2 / 6 comments.

**Acceptance Scenarios**:

1. **Given** an export file, **When** the import runs, **Then** everything is
   created as **draft**, and nothing appears publicly until the administrator
   publishes it (one by one or all at once).
2. **Given** an import already done for a domain, **When** the same file is
   imported again, **Then** no duplicate is created: existing articles are
   reported as « already imported » and left untouched.
3. **Given** a post whose image or embedded media can no longer be fetched,
   **When** the import runs, **Then** the post is still imported, and the report
   names the post and the missing file.
4. **Given** a file that is not a WordPress export, or is truncated, **When**
   the administrator uploads it, **Then** nothing is created and the message says
   so in plain words.
5. **Given** a WordPress slug or address that is already used by a page on the
   domain, **When** the import runs, **Then** that item is skipped and listed in
   the report as a conflict to resolve.

---

### User Story 3 - Old addresses keep working (Priority: P1)

Every public address the WordPress blog had keeps answering after the switch:
article addresses unchanged, and WordPress-specific addresses (short links by
post number, pagination, category and feed variants, attachment pages)
permanently redirect to their Trefle equivalent. A second domain registered as
an alias (here `chti-guevara.org`) permanently redirects to the main one, path
included.

**Why this priority**: the blog has 14 years of links from elsewhere and search
engine entries; losing them is the main risk of a migration.

**Independent Test**: after import and publication on a test host, request
every address from the WordPress sitemap and from a list of WordPress URL
variants: each one answers with the page or a single permanent redirect to
it, none with « not found ».

**Acceptance Scenarios**:

1. **Given** an imported article, **When** a visitor opens its WordPress address
   with or without the trailing slash, **Then** they reach the article (at most
   one redirect).
2. **Given** a WordPress short link by post number (`/?p=123`), **When** it is
   opened, **Then** it permanently redirects to that article.
3. **Given** the alias domain, **When** any path on it is opened, **Then** it
   permanently redirects to the same path on the main domain.
4. **Given** an address that never existed, **When** it is opened, **Then** the
   domain's normal « not found » page is shown.

---

### User Story 4 - Categories and date archives (Priority: P2)

Each category has its own paginated list (`/category/<slug>/`), and the blog
can list articles by year (`/YYYY/`) and month (`/YYYY/MM/`). Article pages
link to their category. Editors create, rename and delete categories; a
category with articles cannot be deleted without moving them.

**Why this priority**: the old blog's navigation was by category; useful and
expected, but the blog works without it.

**Independent Test**: with articles in two categories over two months, each
category page lists only its articles, newest first; `/2012/08/` lists only
August 2012; an empty month answers « not found ».

**Acceptance Scenarios**:

1. **Given** a category is renamed, **When** a visitor opens its old address,
   **Then** they are permanently redirected to the new one.
2. **Given** a category with articles, **When** an editor tries to delete it,
   **Then** they are asked where to move its articles, and nothing is deleted
   until they choose.

---

### User Story 5 - Feed and search engines (Priority: P2)

The blog publishes an RSS feed of its latest articles at `/feed/` (and one per
category), and its articles are in the domain's sitemap. Each article page
carries its title, description, publication and modification dates and
image in the form search engines and social networks read.

**Why this priority**: feed readers and search engines are how a blog's
readers find new posts; the old feed address must keep serving subscribers.

**Independent Test**: the feed validates with a standard feed validator,
lists the 20 newest published articles with their original dates, and
contains no draft or future article; the sitemap lists every published
article once.

**Acceptance Scenarios**:

1. **Given** an article scheduled in the future, **When** the feed or sitemap is
   read before its date, **Then** it is absent.
2. **Given** the old address `/feed/rss/` or `/comments/feed/`, **When** it is
   requested, **Then** it redirects to the blog feed.

---

### User Story 6 - The blog's look is designed in the editor (Priority: P2)

For each domain, the editor designs the blog's two layouts in the visual
editor, like any page: the **list** layout (blog home, category and date
archives) and the **article** layout. Each layout has a marked area where
Trefle places the list of articles or the article itself. A starter design is
provided, so a blog looks correct before anyone touches it.

**Why this priority**: the blog has to look like its site, and Trefle's rule is
that everything visible is editable; but the starter design makes it optional
for the first release.

**Independent Test**: change the heading and colours in the article layout and
publish: every article page shows the change, the articles' own content is
unchanged.

**Acceptance Scenarios**:

1. **Given** a layout with its marked area removed, **When** the editor tries to
   publish it, **Then** publication is refused with an explanation.

---

### Edge Cases

- Two articles with the same slug on the same day: the second gets a numbered
  suffix (`slug-2`), and the editor is told.
- An article is unpublished: its address answers « not found » (not a redirect),
  it leaves every list, the feed and the sitemap.
- WordPress dates are stored with their time zone; an article published at
  23:30 on 21 August Paris time stays dated 21 August whatever the server's
  time zone.
- Imported posts with WordPress shortcodes or blocks Trefle does not know are
  kept as readable text or a link, and listed in the report — never silently
  dropped.
- Embedded third-party players (YouTube, Dailymotion, SoundCloud…) set cookies;
  they are shown behind a click-to-load placeholder until the visitor
  accepts, consistent with the consent banner.
- A domain with the blog on and a page whose path collides with a blog address
  (`/category/…`, `/feed/`, `/page/…`, a date path): the page wins and the
  editor is warned when turning the blog on or creating the page.
- Media archive larger than the upload limit, or missing: the import uses the
  original media addresses to fetch files, and reports those it could not get.

## Requirements *(mandatory)*

### Functional Requirements

**Articles and publication**

- **FR-001**: An administrator MUST be able to turn the blog on or off per
  domain. Turning it off hides all its public addresses without deleting any
  article.
- **FR-002**: An article MUST belong to exactly one domain and have a title, a
  slug, a body, a publication date and time, a status (draft / published), one
  category, an optional excerpt, an optional featured image, an optional author
  name and a language (defaulting to the domain's).
- **FR-003**: The publication date MUST be editable, including to a past date,
  and MUST be shown to visitors as entered (domain time zone).
- **FR-004**: An article's public address MUST be `/YYYY/MM/DD/slug/` built
  from its publication date and slug.
- **FR-005**: A published article dated in the future MUST stay invisible to
  visitors (page, lists, feed, sitemap) until that date, then appear without
  manual action.
- **FR-006**: Changing a published article's date or slug MUST create a
  permanent redirect from its previous address.
- **FR-007**: Article bodies MUST support headings, paragraphs, emphasis,
  links, lists, quotes, images from the media library and embedded media
  (video, audio) by pasting their address. The body is written in a simple
  text editor, not in the visual editor: the frame around it (header, footer,
  styles) comes from the domain's article layout (FR-013), so every article
  shares one look. *(Clarified 2026-11-27.)*
- **FR-008**: Article content MUST go through the same sanitising rules as
  pages before publication.

**Lists, archives, feed**

- **FR-009**: The blog home MUST list published articles newest first, with a
  per-domain page size (default 10) and numbered pages at `/page/<n>/`.
- **FR-010**: Category lists (`/category/<slug>/`), year lists (`/YYYY/`) and
  month lists (`/YYYY/MM/`) MUST follow the same rules; an empty one answers
  « not found ».
- **FR-011**: The blog MUST publish an RSS feed of its 20 newest articles at
  `/feed/`, and one per category at `/category/<slug>/feed/`.
- **FR-012**: Published articles MUST appear in the domain's sitemap and carry
  title, description, publication date, modification date and image metadata
  for search engines and social networks.
- **FR-013**: The blog's list layout and article layout MUST be designed per
  domain in the visual editor, each with one required area where Trefle inserts
  the list or the article; a starter design MUST exist.

**Comments**

- **FR-014**: Imported WordPress comments (approved ones only) MUST be kept
  and shown read-only under their article: author display name, date, text —
  no e-mail, address or site link is stored or shown. Visitors cannot post new
  comments; a new commenting system is out of scope. An editor MUST be able to
  delete an archived comment (e.g. on its author's request). *(Clarified
  2026-11-27.)*

**WordPress import**

- **FR-015**: An administrator MUST be able to import a WordPress export file
  (WXR) into a chosen domain, optionally with the WordPress media archive.
- **FR-016**: The import MUST keep, per post: title, slug, publication date and
  time with its time zone, author display name, category (the first one when a
  post has several; the others listed in the report), format, excerpt and
  body; per page: title, slug and body, created as Trefle pages at their
  WordPress path.
- **FR-017**: The import MUST copy every image and every audio file the
  content uses into Trefle's media library and point the content at the copy;
  embedded media and outside links are kept as references.
- **FR-017a**: Videos hosted by WordPress itself (VideoPress) MUST be listed
  before the import runs, each with its post's title and date, so the
  administrator can give a replacement address (YouTube or another supported
  provider) for each; the import turns each into an embedded video at that
  address. A video left without an address is reported and its post keeps a
  visible « video unavailable » note.
- **FR-017b**: The media library MUST accept MP3 audio files, shown to visitors
  as a standard audio player that loads nothing before play.
- **FR-018**: Everything imported MUST be created as draft; a « publish all
  imported » action MUST exist.
- **FR-019**: Re-importing the same file MUST NOT create duplicates (an item is
  identified by its WordPress identifier).
- **FR-020**: The import MUST record, for each imported post, its WordPress
  number and address, so that short links and old addresses redirect (FR-021).
- **FR-021**: After import, WordPress-specific addresses MUST permanently
  redirect to their Trefle equivalent: `/?p=<n>`, `/?page_id=<n>`,
  `/<date path>/<slug>/attachment/<x>/`, `/feed/rss/`, `/feed/atom/`,
  `/comments/feed/`, `?replytocom=` variants, and the article address without
  its trailing slash.
- **FR-022**: The import MUST produce a report listing counts, conflicts,
  missing media, VideoPress videos without a replacement, embedded videos that
  their provider says no longer exist, unknown shortcodes or blocks, and posts
  whose formatting was simplified.

**Domains**

- **FR-023**: An administrator MUST be able to declare a domain as an alias of
  another, so that every request to it permanently redirects to the same path
  on the main domain. For the first site, the main domain is
  `chtiguevara.org` (the address indexed and shared since 2012) and
  `chti-guevara.org` is its alias. *(Clarified 2026-11-27.)* Trefle serves client domains on their `www.` host, so the
  served address is `www.chtiguevara.org`; the bare `chtiguevara.org` and
  both `chti-guevara.org` hosts redirect to it, path kept (plan, research R10).

### Key Entities

- **Article**: a dated piece of content on one domain's blog — title, slug,
  body, excerpt, featured image, author name, category, language, status,
  publication date, optional origin (WordPress number and address).
- **Category**: a named group of articles within one domain — name, slug,
  optional description; previous slugs kept for redirects.
- **Blog settings** (per domain): on/off, page size, list layout, article
  layout, blog title and tagline (used by the feed).
- **Redirect**: an old address on a domain and the address it now leads to;
  created by slug/date changes, category renames and imports.
- **Blog import**: one run of the WordPress importer — domain, file, status,
  report.
- **Archived comment**: author display name, date, text, attached to an
  article; read-only, imported only.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The chtiguevara.org blog is fully imported (88 articles, 2 pages,
  its images) in under 10 minutes of the administrator's time, excluding
  review.
- **SC-002**: 100% of imported articles show the same publication date as on
  WordPress, and 100% of the old blog's public addresses (its sitemap plus the
  WordPress variants of FR-021) answer with content or one permanent redirect —
  zero « not found ».
- **SC-003**: An editor publishes a new article, from blank to live, in under 5
  minutes, without touching the visual editor.
- **SC-004**: A new or edited article reaches the public site, lists and feed
  within the usual page-publishing delay (and a scheduled one within 5 minutes
  of its date).
- **SC-005**: Blog pages meet the same bar as other published pages: no serious
  or critical accessibility violation, usable from 360px, within the page
  client-JS budget.
- **SC-006**: The feed passes a standard feed validator with no error.

## Assumptions

- The blog is a Trefle-wide feature usable by any domain; chtiguevara.org is
  only the first user. Other blog engines' exports are out of scope; WordPress
  (WXR, from WordPress.com or self-hosted) is the only import source.
- One blog per domain, at the root of the domain (not under a `/blog/` prefix),
  because that is what keeps WordPress addresses unchanged. A prefix option is
  out of scope.
- Search inside the blog, tags, multiple categories per article, multiple
  authors with profiles, and article revisions history beyond what pages have
  today are out of scope.
- The DNS switch of chtiguevara.org (WordPress.com) and chti-guevara.org
  (other registrar) to Trefle, and closing the WordPress.com site, are
  operations done after this feature ships, not part of it.
- Article pages are cached and purged at the edge like other pages; the time a
  scheduled article goes live is bounded by SC-004, not instant.
- Articles follow the existing language model (one language per article) and
  the existing roles: anyone who can edit pages can edit articles.
