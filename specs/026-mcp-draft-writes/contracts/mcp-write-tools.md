# Contract: MCP write tools (lot 2)

Same endpoint, headers and key as lot 1
([025 contracts/mcp-tools.md](../../025-mcp-read-access/contracts/mcp-tools.md)).
Lot 1's read tools are unchanged. All tools below are listed whether or not a
window is open; a write tool called without an open window returns the
refusal below and changes nothing.

## Common rules

- **Window**: every tool marked *write* first checks the caller key's open
  window (research R4), then counts the call against the cap (R5).
- **Rights**: the member's own access rules apply (`overrideAccess: false`).
- **Draft or pending**: on a draft item, the write is saved on the item; on a
  published item (and for every new redirect) it is merged into the item's
  pending change. The answer always says which: `"saved": "draft" | "pending"`.
- **Answer**: JSON text with `ok`, `saved`, the item's id and admin URL, the
  pending change's id and the review list URL when `saved = "pending"`
  (FR-016e), `window: { endsAt, writesLeft }`, and `warnings` (strings).
- **Errors** (MCP tool error, `isError: true`, one plain sentence):

| Case | Text (start) |
|---|---|
| No open window | « Writing needs a write window. Open one in the admin: … » |
| Cap reached | « This window has reached its limit of N writes. Open a new one in the admin: … » |
| Publish / delete / status | « Publishing and deleting are done by a member in the admin. » |
| Not allowed by role | the admin's own refusal text |
| Validation | the admin's validation message, field named |
| Stale page text reference | « The page changed since you read it. Read it again with trefle_get_page_texts. » |
| Page not re-exportable | « This page must be saved once in the editor before its texts can be changed. » |
| Any other write | « This access is read-only. » (guard) |

## Tools

### `trefle_write_status` — read

In: none. Out: `{ window: null | { endsAt, writes, cap }, adminUrl }`.
Never opens or extends a window (FR-007).

### `trefle_create_article` — write

| In | Type | Rules |
|---|---|---|
| `domain` | id | required |
| `category` | id | required, of that domain |
| `title` | string ≤ 300 | required |
| `markdown` | string ≤ 200 000 | required; research R7 notation |
| `excerpt` | string ≤ 1 000 | |
| `publishedAt` | ISO date | planned date; does not publish |
| `authorName`, `language`, `featuredImage` (media id), `slug` | | as in the admin |
| `seo` | `{ metaTitle?, metaDescription? }` | |

Always creates a **draft**. Out adds `dropped: [kinds]` for unsupported
Markdown (FR-011).

### `trefle_update_article` — write

In: `id` + any field of `trefle_create_article` except `domain` (a move
between domains stays human). Draft → saved; published → pending (body
included, clarification 2). `status` is not an input.

### `trefle_set_seo` — write

In: `target: { type: "page" | "article", id }`, `metaTitle?`,
`metaDescription?`, `ogImage?` (media id, pages only). Limits: title ≤ 200,
description ≤ 500 characters (refused above); `warnings` when the title is
over 60 or the description over 160 characters (search engines cut them).

### `trefle_add_redirect` — write

In: `domain`, `from`, `to` — the admin's validation (`from`: path starting
with `/` or `/?p=123`; `to`: path starting with `/`). Refused when `from`
already has a redirect, live or pending, on that domain (the existing one is
named). Always **pending**.

### `trefle_get_page_texts` — read

In: `id`. Out: `{ page: { id, title, path, status, updatedAt }, blocks: [{
ref, kind: "heading" | "paragraph" | "button" | "list-item" | "form-label" |
"text", text, readOnly? }], notice? }`, `text` in the inline notation below. Blocks inside custom
code are not listed (research R8). `readOnly` (a reason): the block has
formatting the notation cannot keep (a span, a styled or targeted link…), or
the page does not re-export as served; such blocks are changed in the editor.
`notice`: the page must be saved once in the editor (its form labels can still
change).

### `trefle_set_page_texts` — write

In: `id`, `changes: [{ ref, text }]` (1–100). Every `ref` must match the
page as stored (path and text hash), else the whole call is refused. `text`:
plain text with `**bold**`, `*italic*`, `[label](url)` (http, https, mailto,
tel, a path, a `#anchor`, or `{{unsubscribeUrl}}` — added in PR 4 so the links
landing pages already have survive a rewrite); a new line is a line break;
`\` escapes `\ * [ ]`; anything else is kept as literal text. Draft page → saved and
re-exported; published page → pending.

### `trefle_list_pending_changes` — read

In: `state?` (default `pending`), `limit ≤ 100`, `page`. Out: the caller
key's own pending changes: id, kind, target (type, id, title), fields
(paths), state, decided at, review URL. Never applies or discards
(FR-016f).

## Not offered (FR-018, FR-019)

No tool publishes, unpublishes, deletes, restores, uploads, sends e-mail,
starts a job, import or A/B action, creates a page, or changes a page's
layout, styles, images, form fields, custom code, or any domain, category,
language, font, member, key or setting. Lot 1's generic tools stay `find`
only.
