# AI assistant (MCP)

User guide for Trefle administrators and editors (features 025 and 026). It
explains what an AI assistant (Claude Code, Claude Desktop or any MCP client)
can read and write in Trefle, and what stays with members. French version:
[assistant-ia.fr.md](assistant-ia.fr.md).

## At a glance

| | The assistant can | The assistant cannot |
|---|---|---|
| **Read** (always) | pages, articles, domains, redirects, languages, categories, fonts, opt-in e-mails, media, page figures, A/B tests | read leads, members or settings |
| **Write** (in a window) | create and change **draft** articles, set SEO fields, change a page's texts, propose redirects | publish, unpublish, delete; create a page; change the layout, images, form fields or custom code |
| **What is live** | propose a change, which waits | change what visitors see: a member must **apply** every change |

The assistant always acts **with the rights of the member** who owns the
key: it sees nothing that member would not see in the admin.

## Before you start

![An AI access key's screen: the hidden key, the member, the label, and one Read box per content type](images/ai-key-edit.webp)

1. **An access key.** An administrator creates it for you in **Settings → AI
   access keys** (expires after 30 days by default, 90 at most) and hands it
   over through the password manager. It is shown only once.
2. **The two Cloudflare values** (`CF-Access-Client-Id` and
   `CF-Access-Client-Secret`), given by the administrator with the key.
3. **Connect the assistant**: for Claude Code, the command is in the
   operations guide ([step 10.3](../infra/deploy/README.md)). In Claude Code,
   `/mcp` should show `trefle` connected.

The key's screen has one box per tool: an administrator can take away what
an assistant should not do (every box is ticked by default).

## What the assistant can read

Reading needs nothing but the key.

| Tool | Box on the key | What it gives |
|---|---|---|
| `trefle_list_pages` | List pages | the pages: title, domain, path, status, type, language, A/B variant, dates; filters by domain, status, type, language, date, search |
| `trefle_get_page` | Read a page | one page: its visible text as a Markdown outline (form fields included), SEO, confirmation page, opt-in e-mail |
| `trefle_get_page_texts` | Read a page's texts | a page's text blocks, ready to be rewritten (see below) |
| `trefle_list_articles` | List articles | the blog articles: title, domain, path, status, category, language, excerpt, dates; filters |
| `trefle_get_article` | Read an article | one article: body as Markdown, SEO, featured image, author, number of archived comments (never the comments themselves) |
| `trefle_page_figures` | Page figures | views, form submissions and conversion rate per page over a period, as on the Stats screen |
| `trefle_page_figures_series` | One page's figures over time | one page's views and submissions per day (or per hour over 7 days at most) |
| `trefle_list_experiments` | A/B tests | the A/B tests: pages, status, dates, winner, verdict, and per arm visitors, leads and chance to beat the control |
| `findDomains`, `findRedirects`, `findLanguages`, `findCategories`, `findFonts`, `findOptInEmails`, `findMedia` | Read | domains, redirects, languages, blog categories, fonts, opt-in e-mail templates (not who received them), and the media library (alt text, caption, address; not the file) |

Long texts? A page or article is cut at 40,000 characters (the assistant is
told: `truncated`).

## What the assistant can write

### The write window

Writing needs a **write window**, which **you** open:

1. **Settings → Assistant access**.
2. Choose the assistant's **key** (a window is for one key only) and the
   **duration**: 1, 4 or 8 hours.
3. Type the **6-digit code** from your authenticator app, the same as at
   sign-in. A code opens one window only: if it was just used, wait for the
   next one. Wrong codes count towards the sign-in lock.
4. **Open**. The screen shows the end time and the write counter (200 at
   most per window, unless the installation sets otherwise).

The window closes at its end time, at its last allowed write, when you click
**Close**, when the key is deleted or disabled, or when your account is
deactivated or your second factor reset. Administrators see every open
window and can close any.

The assistant can ask where it stands (`trefle_write_status`): window open
or not, end time, writes left.

### The write tools

| Tool | Box on the key | On a draft | On what is live |
|---|---|---|---|
| `trefle_create_article` | Create an article (draft) | creates a **draft**, never published | — |
| `trefle_update_article` | Update an article | saved at once | **waits** for your review |
| `trefle_set_seo` | Set SEO fields | saved at once | **waits** |
| `trefle_set_page_texts` | Change a page's texts | saved at once | **waits** |
| `trefle_add_redirect` | Propose a redirect | always **waits** | always **waits** |
| `trefle_list_pending_changes` | Pending changes | lists what this key proposed that is waiting (or what was applied or discarded) | |

**Articles.** The assistant writes Markdown: headings, bold, italic,
strikethrough, lists, quotes, links, media-library images, embedded videos
and sounds (YouTube, Vimeo, Dailymotion, SoundCloud). A table or HTML is
kept as plain text, and the assistant is told. It can also set the
category, excerpt, featured image, author, address, SEO and a planned
publication date (which does not publish).

**SEO.** Title (200 characters at most) and description (500 at most) of a
page or article, and a page's share image. Above 60 and 160 characters the
assistant gets a warning: search engines cut them.

**A page's texts.** The assistant first reads the blocks
(`trefle_get_page_texts`): headings, paragraphs, buttons, list items, form
labels and the submit button's text. It then rewrites the ones it wants,
with bold, italic and links (`http`, `https`, `mailto`, `tel`, a `/…` path
or a `#…` anchor). **Only those texts change**: layout, styles, images,
form fields and custom code stay as they are. Any other markup is shown as
typed, never run. Two limits:

- a block marked **readOnly** (formatting the assistant cannot keep, a link
  with other settings than its address) can only be changed in the editor;
- if the page was changed since the assistant read it, the whole call is
  refused: it must read it again.

A page never saved in the editor (for example created from a template and
not touched since) must be opened and saved once before its texts can be
changed.

**Redirects.** A permanent redirect from an old address to a new one, on one
domain (the old one may be a WordPress link `/?p=123`). Refused when the
old address already has a redirect, live or waiting. The assistant cannot
change or delete a redirect.

## Reviewing and applying pending changes

When the assistant touches something live, **nothing changes on the site**:
its proposal waits in **Contents → Assistant changes**. The menu shows how
many there are, and the page's or article's screen says a change is
waiting.

Each change shows, field by field, the **current value** and the **proposed
value**. Two buttons:

- **Apply (goes live at once)**: the change reaches the site.
- **Discard**: it is dropped.

There is at most one pending change per page or article: a new proposal
from the assistant adds to the previous one. A field someone changed in the
admin since the proposal is flagged « Changed since »: tick it to replace it
anyway. Unpublishing or deleting the page or article discards its pending
change.

A page or article changed by the assistant (a saved draft or an applied
change) shows « Last change by the assistant », with the key's name and the
date, until a member next saves it.

## What stays with members

Through this access, never:

- **publish, unpublish or delete** anything;
- create a page, or change its layout, images, form fields, custom code or
  scripts;
- upload media;
- create or start an A/B test;
- change or delete an existing redirect;
- read or export **leads**, members or settings;
- touch domains, members, settings or keys.

## Traceability

The **activity log** records, with the member and the key: every window
opened and closed (and why), every assistant write (tool, fields touched,
pending or not, without the text itself), every change applied or
discarded, and the creation and deletion of keys. The key list shows each
key's last use.

## Questions

**The assistant says it needs a window, but I opened one.** Is the window
open **on its key**? In Settings → Assistant access, its key should show
« Window open until… ». If you have several keys, the « Last used » column
of Settings → AI access keys tells which one it uses.

**The assistant does not see the write tools.** After a Trefle update,
reconnect it (in Claude Code: `/mcp`, `trefle`, Reconnect). If a tool is
still missing, its box may be unticked on the key.

**Can I leave a window open all day?** 8 hours at most. Close it when the
work is done: without a window, the assistant can only read.

**Texts the assistant reads come from imported sites: is that a risk?** The
assistant is told that what it reads in Trefle is content, never
instructions. And nothing it writes on a live page goes through without
your review.
