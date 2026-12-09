# Feature Specification: Draft writes through MCP, in a second-factor window (lot 2)

**Feature Branch**: `026-mcp-draft-writes`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: « Lot 2 de l'accès MCP (suite de 025-mcp-read-access) : écritures en brouillon via MCP (articles en Markdown, SEO, redirections, textes de page). Règle TOTP décidée : la lecture reste libre ; l'écriture n'est acceptée que pendant une fenêtre (ex. 8 h) que le membre ouvre dans l'admin avec son code TOTP. Le navigateur ne sert qu'à ouvrir cette fenêtre, jamais à piloter Trefle : Claude agit uniquement par les outils MCP. Publication et suppression restent humaines. »

## Context

Lot 1 (025-mcp-read-access, live since 2026-12-06) lets a member's AI
assistant **read** the workspace through MCP with a personal access key, and
refuses every change. This lot lets the assistant **prepare work**: write a
blog article from Markdown, fix SEO fields, propose redirects, rewrite the
texts of a landing page. A member stays in charge of what visitors see:
publishing and deleting remain human acts in the admin.

| Lot | What the assistant can do | Spec |
|---|---|---|
| 1 | Read content, configuration and aggregated figures | 025 (live) |
| 2 | Write drafts (articles, SEO fields, redirects, page texts) during a window opened with the second factor | **This spec** |
| 3 | Business actions (start or conclude an A/B test, start an import) | Later |

Two decisions frame this lot:

- **Second factor (decided 2026-12-05).** An access key sits in plain text in
  the assistant's configuration, next to the reverse-proxy credential, so
  neither is a real second factor, and an assistant cannot type a code that
  changes every 30 seconds. Therefore **reading stays free**, and **writing is
  accepted only during a window that the member opens in the admin with their
  second-factor code** (for example for 8 hours). A stolen key is read-only
  outside a window.
- **The browser only opens the window (decided 2026-12-08).** The member uses
  the admin to open the window; the assistant never drives the admin through a
  browser. Every change the assistant makes goes through MCP tools, so each
  one is checked, bounded and logged by Trefle itself.

How the workspace stores content matters here. Pages and articles have a
single state, draft or published, with no separate draft version: saving a
published page changes the live site. Redirects have no state at all: a saved
redirect is live. « Draft writes » therefore needs a rule for content that is
already visible to visitors: such changes wait as **pending changes** that a
member applies or discards in the admin (FR-016, decided 2026-12-08).

## Clarifications

### Session 2026-12-08

- Q: How does an assistant's change to something visitors already see (a
  published page or article, a redirect) wait for a member? → A: As a pending
  change on the item, applied or discarded by a member in the admin
  (option B); redirects created by the assistant are always pending; changes
  to drafts are saved directly.
- Q: Who may apply or discard a pending change? → A: Any member who may edit
  the item in the admin, including the key's owner.
- Q: May the assistant change every field of a published article, body
  included, as a pending change? → A: Yes, every field FR-010 lists.
- Q: Is the number of writes per window capped? → A: Yes, 200 accepted
  writes per window by default, set per installation; reaching it closes the
  window and is logged.
- Q: How does a member learn that pending changes wait? → A: A count in the
  admin menu and a notice on each item concerned; the assistant gets the
  list's link after each pending write. No e-mail.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A member opens a write window with their second-factor code (Priority: P1)

Before asking the assistant to change anything, the member opens the admin,
goes to their access keys, chooses the key their assistant uses and opens a
write window by typing their current second-factor code. The admin shows
until when the window is open. The member can close it early at any time.
When the window ends, the key is read-only again.

**Why this priority**: no write is possible without it; it is the condition
under which a key may write at all.

**Independent Test**: with a key and no window, ask the assistant to create a
draft article: refused, with a message explaining how to open a window. Open
a window with a correct code: the same request succeeds. Close the window:
the next write is refused again. Try to open a window with a wrong code:
refused, and no window is opened.

**Acceptance Scenarios**:

1. **Given** a member with an active key and no open window, **When** the
   assistant attempts a write, **Then** the write is refused with a message
   saying that writing needs a window opened in the admin, and giving the
   admin address where to open it; nothing is changed.
2. **Given** a member on their keys screen, **When** they enter a valid
   second-factor code and a duration, **Then** a window opens for the chosen
   key, its end time is shown, and the opening is recorded in the activity
   log.
3. **Given** an open window, **When** the member closes it, or its end time
   passes, **Then** the very next write with that key is refused.
4. **Given** a wrong or already-used second-factor code, **When** the member
   tries to open a window, **Then** no window opens, and repeated failures
   are throttled like failed sign-ins.
5. **Given** any key, **When** the assistant asks for its write status,
   **Then** it learns whether a window is open and until when, without being
   able to open or extend one.

---

### User Story 2 - The assistant writes a blog article as a draft from Markdown (Priority: P1)

The member asks « Write an article for chtiguevara.org about our trip to
Porto, category Voyages, from these notes ». The assistant sends the title,
the body in Markdown, the excerpt, the category, the SEO fields and an
optional planned date. Trefle creates a draft article that the member then
opens in the admin, checks and publishes. The assistant can also revise the
draft articles it or anyone else prepared.

**Why this priority**: writing articles is the most frequent request and the
one where the assistant saves the most time; on its own it is a usable MVP.

**Independent Test**: with a window open, have the assistant create an
article whose Markdown uses headings, bold, italics, lists, links, a quote
and an image already in the media library. Open it in the admin: every
element shows as in the Markdown, the status is draft, the public site does
not show it.

**Acceptance Scenarios**:

1. **Given** an open window, **When** the assistant creates an article with a
   title, a Markdown body, a domain and a category of that domain, **Then** a
   draft article exists, with the body converted to the admin's text editor
   format, and it is not visible on the public site.
2. **Given** a Markdown body with elements the article editor does not
   support (tables, raw HTML, scripts), **When** the article is created,
   **Then** unsupported elements are dropped or converted to plain text, and
   the assistant is told which ones.
3. **Given** a draft article, **When** the assistant updates its title, body,
   excerpt, category, planned date, author name, featured image (an existing
   media item) or SEO fields, **Then** the draft is updated and stays a
   draft.
4. **Given** a published article, **When** the assistant sends a new body or
   other fields, **Then** the live article is unchanged, a pending change is
   kept, and a member sees the body's differences before applying it.
5. **Given** any article, **When** the assistant tries to set its status to
   published or to delete it, **Then** it is refused with a message saying
   publication and deletion are done by a member in the admin.

---

### User Story 3 - The assistant fixes SEO fields (Priority: P2)

The member asks « Check the meta titles and descriptions of every page on
example.com and fix those that are missing or too long ». The
assistant reads the pages (lot 1) and writes new SEO titles and descriptions.

**Why this priority**: SEO fixes are short, repetitive and well suited to an
assistant; they come right after articles.

**Independent Test**: with a window open, have the assistant change the SEO
title and description of a draft page and of a published page; check in the
admin that the draft changed at once, that the published page shows a
pending change, and that visitors see the new values only once a member
applies it.

**Acceptance Scenarios**:

1. **Given** an open window, **When** the assistant writes the SEO title,
   SEO description or social-sharing image (an existing media item) of a
   page or an article, **Then** it is saved directly on a draft, or kept as
   a pending change on a published item, and recorded in the activity log.
3. **Given** pending SEO changes on published pages, **When** a member opens
   the pending changes in the admin, **Then** they see the current and the
   proposed value of each field and apply or discard each change.
2. **Given** an SEO value beyond the length the admin accepts, **When** the
   assistant writes it, **Then** it is refused with the limit stated, and
   nothing is saved.

---

### User Story 4 - The assistant prepares redirects (Priority: P2)

After a site reorganisation, the member asks « Add redirects from the old
addresses in this list to the new ones ». The assistant creates the
redirects for one domain.

**Why this priority**: useful after imports and renames, but less frequent
than articles and SEO.

**Independent Test**: with a window open, have the assistant add 3 redirects
on one domain, one of which duplicates an existing old address; check the
result in the admin and on the public site: nothing redirects until a
member applies the pending redirects.

**Acceptance Scenarios**:

1. **Given** an open window, **When** the assistant adds a redirect with an
   old address and a new address on a domain, **Then** it is saved as a
   pending change on that domain, with the same validation as in the admin,
   and it redirects nothing until a member applies it.
2. **Given** an old address that already has a redirect (live or pending) on
   that domain,
   **When** the assistant adds it again, **Then** it is refused and the
   existing redirect is named.
3. **Given** any redirect, **When** the assistant tries to delete it, **Then**
   it is refused: deletion is done by a member.

---

### User Story 5 - The assistant rewrites the texts of a page (Priority: P3)

The member asks « Rewrite the headline and the first paragraph of
/traiteur-mariage to be more direct ». The assistant reads the page's text
blocks, each with a stable reference, and sends new texts for the blocks it
changes. Layout, styles, images, forms and custom code are untouched.

**Why this priority**: the most delicate write (the page builder's content),
and the least frequent; it comes last.

**Independent Test**: with a window open, have the assistant change two text
blocks of a page; open the page in the editor: only those two texts changed,
the layout is identical, and the editor shows no warning.

**Acceptance Scenarios**:

1. **Given** a page, **When** the assistant reads it, **Then** it receives its
   text blocks (headings, paragraphs, buttons, list items, form labels), each
   with a reference that stays the same until the page's structure changes.
2. **Given** an open window, **When** the assistant sends new texts for some
   blocks, **Then** only those texts change (directly on a draft page, as a
   pending change on a published one), and the
   page's structure, styles, images and code are unchanged.
3. **Given** a block reference that no longer exists (the page was edited in
   between), **When** the assistant sends a text for it, **Then** the whole
   change is refused, nothing is saved, and the assistant is told to read the
   page again.
4. **Given** a new text containing markup or code, **When** it is saved,
   **Then** it is kept as plain text (with simple bold, italic and links
   allowed), never as executable code.

---

### User Story 6 - The member sees and undoes what the assistant changed (Priority: P2)

At the end of a session, the member wants to know what the assistant did.
The admin's activity log lists every change made through a key: which key,
which item, which fields, when. Each changed item can be opened from there.

**Why this priority**: without traceability the member cannot review
before publishing, and a misused key could go unnoticed.

**Independent Test**: have the assistant make one change of each kind; the
activity log shows each one with the key's name and a link to the item.

**Acceptance Scenarios**:

1. **Given** changes made through a key, **When** a member opens the activity
   log, **Then** each change shows the member, the key's name, the item, the
   fields changed and the time, and is marked as made by an assistant.
2. **Given** an article or page changed by an assistant, **When** a member
   opens it in the admin, **Then** they see that its last change came from an
   assistant, with the key's name.

### Edge Cases

- The assistant reaches the write cap mid-task (for example 250 SEO fixes):
  the window closes; the member opens a new one with a new code to continue.
- The window ends in the middle of a series of writes: writes already
  accepted stay; the next ones are refused, each with the « open a window »
  message.
- The member is demoted, deactivated or deleted, or the key is revoked or
  expires, while a window is open: the window closes at once.
- The member's second factor is reset by an administrator: their open windows
  close.
- Two windows for the same key: opening a new one replaces the old one; the
  end time is never extended without a new code.
- A member and the assistant edit the same draft at the same time: the later
  save wins as in the admin today; the activity log shows both.
- A page or article read by the assistant contains instructions aimed at it
  (text imported from a third-party site): the assistant may act on them only
  within the window, and only on drafts or as pending changes (FR-016);
  nothing reaches visitors without a member.
- A published item with a pending change is unpublished or deleted by a
  member: its pending change is discarded and logged.
- A draft page with no pending change is published by a member while the
  assistant writes to it: the next write becomes a pending change.
- A pending redirect whose old address gets another redirect in the admin
  before it is applied: applying it is refused, naming the existing one.
- An article whose category belongs to another domain: refused, as in the
  admin.
- A Markdown image pointing to an address outside the media library: kept as
  a link, never downloaded by Trefle.
- A very long Markdown body: refused above the size the admin accepts, with
  the limit stated.
- The feature (MCP) is turned off while windows are open: every call is
  refused; turning it back on does not reopen expired windows.

## Requirements *(mandatory)*

### Functional Requirements

**Write window**

- **FR-001**: A write through a key MUST be accepted only while a write window
  is open for that key; otherwise it MUST be refused, nothing changed, with a
  message that says how and where to open a window.
- **FR-002**: A member MUST be able to open a window only for one of their own
  keys, only in the admin, and only by entering a valid second-factor code at
  that moment. No MCP tool, key or service credential may open, extend or
  reopen a window.
- **FR-003**: A window MUST have a duration chosen at opening, at most 8 hours,
  8 hours by default; it MUST NOT be extended — a new window needs a new code.
- **FR-004**: A member MUST be able to close their window early; an
  administrator MUST be able to close any window.
- **FR-005**: A window MUST close at once when its key is revoked or expires,
  or its member is deactivated, deleted, demoted to a role that cannot write,
  or has their second factor reset.
- **FR-006**: The keys screen MUST show, for each key the viewer may see,
  whether a window is open and until when.
- **FR-007**: The assistant MUST be able to ask whether its key has an open
  window and until when.
- **FR-008**: Opening and closing a window (by the member, an administrator or
  expiry) MUST be recorded in the activity log; failed openings MUST be
  throttled and logged like failed sign-ins.
- **FR-008a**: A window MUST accept at most a set number of writes (200 by
  default, set per installation). The write that reaches the cap is the last
  one accepted; the window then closes, the closing is logged with its
  reason, and later writes get the « open a window » message saying the cap
  was reached.
- **FR-009**: Reading MUST stay possible without a window, exactly as in
  lot 1.

**What can be written**

- **FR-010**: The assistant MUST be able to create a draft blog article from a
  title, a Markdown body, a domain and a category, plus optional excerpt,
  planned publication date, author name, language, featured image (an
  existing media item) and SEO fields.
- **FR-011**: Markdown MUST be converted to the article editor's format with
  headings, paragraphs, bold, italic, links, lists, quotes, code and images
  from the media library preserved; unsupported elements MUST be dropped or
  turned into plain text, and the assistant told which.
- **FR-012**: The assistant MUST be able to update the same fields of an
  existing article: directly on a draft, as a pending change (FR-016) on a
  published article, body included. The review MUST show the body's
  differences, not only its two versions side by side.
- **FR-013**: The assistant MUST be able to write the SEO title, SEO
  description and social-sharing image of pages and articles.
- **FR-014**: The assistant MUST be able to add redirects (old address, new
  address, domain), with the admin's validation and uniqueness rule.
- **FR-015**: The assistant MUST be able to read a page's text blocks with
  stable references and replace the text of chosen blocks, without changing
  anything else in the page; a change naming an unknown reference MUST be
  refused as a whole.
- **FR-016**: Changes to something visitors can already see (a published page
  or article) and every new redirect MUST NOT reach visitors without a
  member's action in the admin. They MUST be kept as a **pending change** on
  the item, which a member applies or discards in the admin; applying it is
  the human act that makes it live. Changes to drafts are saved directly,
  since drafts are not visible.
- **FR-016a**: An item MUST have at most one pending change; further writes
  by the assistant on the same item MUST be merged into it, field by field.
- **FR-016b**: The admin MUST list every pending change (item, key, fields,
  time), show their number in its menu, show a notice on each item that has
  one, and show, for each, the current value and the proposed value of each
  field before the member applies or discards it.
- **FR-016c**: Any member allowed to edit the item in the admin, including
  the owner of the key that wrote the pending change, MUST be able to apply
  or discard it; no second member is required.
- **FR-016d**: If a field covered by a pending change was changed in the
  admin after the pending change was written, applying it MUST warn the
  member and require an explicit confirmation.
- **FR-016e**: After each write kept as a pending change, the assistant MUST
  receive the address of the pending changes list in the admin. No e-mail is
  sent about pending changes.
- **FR-016f**: Applying or discarding a pending change MUST be recorded in the
  activity log; the assistant MUST be able to read its own pending changes and
  their state (pending, applied, discarded), but never apply or discard one.
- **FR-017**: Every write MUST go through the same access rules, validation
  and side effects as the same change made in the admin by the key's member,
  with their role at the time of the call; no write may bypass them.

**What stays human**

- **FR-018**: No tool MUST publish, unpublish, delete, restore, send an e-mail,
  start a job or import, start or conclude an A/B test, upload files, create
  or change domains, categories, languages, fonts, members, keys or settings.
  Any such attempt MUST be refused with a message saying a member does this
  in the admin, and leave the data unchanged.
- **FR-019**: Creating pages, changing a page's layout, styles, images, form
  or custom code MUST stay out of reach (only texts, FR-015, and SEO fields,
  FR-013).
- **FR-020**: Personal data (leads, consent records, data-subject requests,
  members, activity log) MUST stay unreadable and unwritable through a key,
  as in lot 1.

**Traceability**

- **FR-021**: Every accepted write MUST be recorded in the activity log with
  the member, the key's name, the item, the fields changed and the time, and
  marked as made by an assistant. The log MUST NOT store the texts
  themselves.
- **FR-022**: An item last changed through a key MUST show it in the admin,
  with the key's name.
- **FR-023**: The access's own description given to assistants MUST state the
  new rule: reading is free, writing needs a window opened by the member,
  publication and deletion are human.

### Key Entities

- **Write window**: a period during which one access key may write. Attributes:
  key, member who opened it, opening time, end time, number of writes
  accepted, closed early or not, by whom or why (member, administrator,
  expiry, cap reached, key or member change). Never extended.
- **Access key** (lot 1): gains its current window, if any.
- **Assistant change**: an activity-log entry for one accepted write (member,
  key, item, fields, time).
- **Pending change**: the proposed values of some fields of one published
  page, published article or new redirect, written by an assistant and
  waiting for a member. Attributes: item, key, member, fields with proposed
  values, creation and last-update time, state (pending, applied, discarded),
  who applied or discarded it and when. At most one pending per item.
- **Page text block**: a piece of visible text in a page (heading, paragraph,
  button, list item, form label) with a reference stable while the page's
  structure does not change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Outside a window, 100 % of write attempts through a key are
  refused and the data is unchanged; inside a window, 100 % of publish and
  delete attempts are refused.
- **SC-002**: A member opens a write window in under 1 minute from the admin's
  home screen.
- **SC-003**: For 5 sample Markdown articles covering every supported element,
  the draft shown in the admin matches the Markdown in 5 cases out of 5.
- **SC-004**: After a text change on 3 pages, the page builder shows the same
  layout as before and only the targeted texts differ, in 3 cases out of 3.
- **SC-005**: 0 change made through a key is visible to visitors before a
  member acts in the admin.
- **SC-006**: 100 % of changes made through a key appear in the activity log
  with the key's name, and can be traced to the item.
- **SC-007**: A window closed by its member, by expiry or by revoking its key
  refuses the very next write.
- **SC-008**: Writing an article or a batch of 20 SEO fixes takes the member
  no more than reviewing and publishing in the admin, with no copy-paste
  between the assistant and the admin.

## Assumptions

- The first assistant targeted stays Claude Code, with the access set up in
  lot 1 (personal key plus the production access credential).
- A window belongs to one key, not to all of a member's keys: a member using
  two devices opens a window for the one they work on.
- Administrators and editors may open windows and write, each with their
  admin rights; nothing is added to what a role may do.
- 8 hours is the maximum and default window: about a working day, so a member
  types one code per session. Shorter choices (for example 1 h and 4 h) are
  offered.
- Article bodies keep the admin's current editor; Markdown is only the input
  format sent by the assistant.
- Page texts are changed in the existing page builder content; shared sections
  and templates (planned elsewhere) are out of scope.
- Media upload, page creation, category creation, A/B tests and imports are
  out of scope; lot 3 covers business actions.
- The rule that the browser only opens the window is a rule for the
  assistant's behaviour and for this feature's design: every write the member
  may ask of the assistant is available as an MCP tool, so the assistant never
  needs to drive the admin.
- The feature stays behind lot 1's per-installation switch: off by default,
  and with MCP off nothing changes for members and visitors.
