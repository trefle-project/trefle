# 10. Blog

[Version française](10-blog.fr.md) · [All chapters](README.md)

**Who**: editors and administrators. Only an administrator turns a blog on.

A domain can have a blog: dated articles, categories and an RSS feed. This
chapter covers everyday tasks. The [blog guide](../blog.md) gives every
detail, including the import of a WordPress blog.

## Turn the blog on (administrators)

In **Contents → Domains**, open the domain, then its **Blog** section. Tick
**Blog enabled**, fill **Blog title** and, if you want one, a **Tagline**.
Click **Save**.

If a page of the domain already uses an address the blog needs (such as
`/`), a notice names it. That page keeps showing there instead of the blog.

## Create a category

![The Categories list with name, slug and domain](images/10-blog-categories.webp)

Every article needs a category. In **Blog → Categories**, click **Create
New**:

- **Domain** and **Name**. The **Slug** (the category's address) is filled
  in for you.
- **Description**: shown to search engines for the category's page. Fill it
  in.
- **Article order**: **Newest first** (default) or **Oldest first**, for a
  series meant to be read in order.

A category that still has articles can't be deleted.

## Write an article

![The Articles list with domain, category, status and publication date](images/10-blog-articles.webp)

1. **Blog → Articles → Create New**.
2. Choose the **Domain**, then fill **Title**, **Text** and **Category**.
   The text editor has headings, lists, links, quotes, images from the media
   library, and a block for an embedded video or sound (YouTube, Vimeo,
   Dailymotion, SoundCloud).
3. Optionally fill **Excerpt**, **Featured image**, **Author** and the
   **SEO** title and description.
4. Set **Status** to **Published** and click **Save**. The **Public
   address** is built from the **Publication date** and the **Slug**, such
   as `/2026/11/27/my-article`. An empty date means now; a date in the past
   is allowed.

Draft articles are never shown to visitors.

An article imported from an old blog: its text holds an **Embedded video or
sound** block with the video's address; the **Thumbnail** was made
automatically when saving.

![An article's edit view: title, text with an embedded YouTube video and its thumbnail, and on the right domain, status, publication date, category, slug and public address](images/10-blog-article-edit.webp)

## Redirects

![The Redirects list with old address, new address, source and domain](images/10-blog-redirects.webp)

When the date or the slug of a published article changes, Trefle keeps a
permanent redirect from the old address. You find these in **Blog →
Redirects**, along with those made by an import.

To add one by hand, click **Create New**: **Domain**, **Old address** (a
path starting with `/`) and **New address**. A redirect only applies when no
page or article answers at the old address.

## Going further

- [Blog guide: style, what visitors see, WordPress import](../blog.md)
- [Chapter 12: let your AI assistant draft articles](12-ai-assistant.md)
