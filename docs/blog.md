# Blog and WordPress import

User guide for Trefle admins and editors (feature 024). It explains how to
turn on a domain's blog, write articles, and move a WordPress blog in without
losing its dates or its addresses. French version: [blog.fr.md](blog.fr.md).

## Turning the blog on

**Domains → (the domain) → Blog** (administrators):

- **Blog enabled**: off by default. Off, none of the blog's addresses exist
  and no article is deleted.
- **Blog title** and **Tagline**: shown at the top of the blog and in the RSS
  feed. Without a title, the domain's label is used.
- **Articles per page**: 10 by default.
- **Time zone of dates**: an article's day, and so its address
  `/YYYY/MM/DD/…`, is taken in this zone (Europe/Paris by default).

If a page of the domain already sits on an address the blog uses (`/`,
`/page/2`, `/category/…`, `/feed`, a date address), a notice lists it: the
page keeps showing there instead of the blog.

## Writing an article

**Blog → Articles → Create**:

- **Title** and **Text**. The text editor has headings, bold, italic, links,
  lists, quotes, images and sounds (MP3) from the media library, and an
  **Embedded video or sound** block: paste a YouTube, Vimeo, Dailymotion or
  SoundCloud address. On the public site the player only loads when the
  visitor clicks « Play » (no cookie from the provider before that). For a
  YouTube video, saving stores its thumbnail in the media library: visitors
  see that image, served by us, with the « Play » button on it, and nothing
  loads from YouTube. The block's **Thumbnail** field replaces it.
- **Category** (required). Create categories in **Blog → Categories**; a
  category that still has articles cannot be deleted.
- **Publication date**: may be in the past. Empty when you publish: now. The
  address is built from it: `/2026/11/27/my-article`. Changing the date or
  the slug of a published article leaves a permanent redirect from its old
  address.
- **Excerpt** (shown in lists and the feed; empty: the start of the text),
  **Featured image**, **Author**, **SEO** title and description.

Draft articles are never public. A published article dated in the future
stays hidden until its date, but in this version it only appears once
something on the domain is published again (scheduled publishing comes
later).

## What visitors see

| Address | Shows |
|---|---|
| `/` | the newest articles, then `/page/2`, `/page/3`… |
| `/category/<slug>` | one category's articles |
| `/YYYY/MM/DD/<slug>` | the article, its archived comments, previous / next |
| `/feed` | the RSS feed (20 newest articles) |
| `/sitemap.xml`, `/robots.txt` | for search engines (every domain has them) |

The blog uses a built-in, plain frame: title, tagline, category menu, the
domain's fonts and the legal footer. Designing it in the page editor comes
in a later version.

For search engines, every article has a description (its SEO field, else
its text; a sentence made from its title, category and date when the text
is missing or very short), a share image (featured image, else the YouTube
thumbnail, else the domain's default Open Graph image or the blog logo) and
`BlogPosting` structured data, with a `VideoObject` for YouTube videos.
Imported articles keep their publication date as their last change until
they are edited. A category's description (Blog → Categories) is used as
its page's description: fill it in.

A category lists its articles newest first. Its **Article order** setting
(Blog → Categories, in the sidebar) can list them oldest first instead, for
a series meant to be watched or read in order; the « newer / older » page
links follow. The blog home, the feed and the previous / next links of an
article stay in date order.

Deleting a published article sends its address, and every old address that
led to it, permanently (301) to the blog home.

## Blog style

**Domains → (the domain) → Blog**:

- **Blog logo**: a media library image, shown at the top instead of the title
  (the title becomes its alternative text).
- **Blog CSS**: added to every blog page, after the base style. A background
  image is written with the address of a media library image (`url("…")`);
  it goes through ImgProxy as on pages.
- The text font is the first of the **Domain fonts**.

![The Blog tab of a domain: the blog logo and the Blog CSS box](images/blog-css.webp)

The result on the public blog: logo, colours and fonts all come from these
settings.

![The public blog of www.chtiguevara.org with its logo and its own style](images/blog-public.webp)

Available classes:

| Class | Element |
|---|---|
| `tf-blog` | the whole blog (header, content, footer) |
| `tf-blog-header`, `tf-blog-logo`, `tf-blog-title`, `tf-blog-tagline`, `tf-blog-nav` | the header |
| `tf-blog-main` | the content |
| `tf-blog-list`, `tf-blog-item` | the article list and each listed article |
| `tf-blog-cat-<slug>` | added to `tf-blog-item` and `tf-blog-article` by category (e.g. `tf-blog-cat-video`) |
| `tf-blog-meta`, `tf-blog-thumb`, `tf-blog-excerpt` | date and category, image, excerpt |
| `tf-blog-pagination`, `tf-blog-list-heading`, `tf-blog-empty` | pagination, a category's heading, empty list |
| `tf-blog-article`, `tf-blog-featured`, `tf-blog-body`, `tf-blog-comments`, `tf-blog-adjacent` | an article page |
| `trefle-embed`, `trefle-embed-play` | the video or sound player and its « Play » button |
| `trefle-embed-cover`, `trefle-embed-poster` | a video's thumbnail and the frame holding the button |
| `trefle-legal-footer` | the legal footer |

## Importing a WordPress blog

![A new WordPress import: choose the domain and save, then upload the export file](images/wordpress-import.webp)

1. In WordPress: **Tools → Export → All content**. On WordPress.com the
   export arrives as a `.zip` (by e-mail or download): unzip it, you need the
   `.xml` file. The media library export is not needed: Trefle fetches the
   images and sounds from the WordPress site itself, so import **before**
   closing it.
2. Turn the domain's blog on (above).
3. **Blog → WordPress imports → Create**, choose the domain, **Save**.
4. In the panel at the top, choose the `.xml` file and **Analyse the file**:
   the panel shows what it holds (articles, pages, categories, comments).
5. **VideoPress videos.** Videos hosted by WordPress.com itself disappear
   with the site. The table lists them with their article: upload each one
   elsewhere (YouTube, Vimeo, Dailymotion), paste its new address, **Save**.
   A video left empty shows « Vidéo indisponible » in its article.
6. **Start the import.** Everything is created as a **draft**; the panel
   follows the progress.
7. Read the **report**: address conflicts, images not retrieved, videos
   without an address, YouTube videos that no longer exist, simplified
   content (contact forms are removed; use a Trefle form), categories and
   tags not kept (one category per article).
8. **Publish all** publishes every article and page of this import still in
   draft.

What the import keeps: title, address, date and time, author name, first
category, excerpt, text, images and MP3s (copied into the media library),
embedded players, approved comments (name, date, text — never e-mails or
addresses). WordPress pages become Trefle pages at the same address.

Old WordPress addresses keep working: `/2012/05/07/my-post/` (with its
trailing slash), `/?p=123`, `/?page_id=56`, `/?cat=994`, attachment pages,
`/feed/rss/`, `/comments/feed/`. Running the same export again creates
nothing (already imported items are listed).

## Moving the domain to Trefle

Once the blog is published on Trefle, the domain's addresses are switched by
the operator (Cloudflare): the site is served on its `www.` host, and the
bare domain (plus any alias domain) redirects there, path kept — see
`infra/cloudflare/redirect-zone.sh`. Check the old addresses with
`specs/024-blog/scripts/check-old-urls.mjs` before and after the switch.
