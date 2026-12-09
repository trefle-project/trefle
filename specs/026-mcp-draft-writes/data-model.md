# Data Model: Draft writes through MCP (lot 2)

**Feature**: [spec.md](spec.md) | **Research**: [research.md](research.md)

One migration (`2026xxxx_026_mcp_writes`): two new collections, one new group
on `pages` and `articles`, five activity types. Down path: drop both tables,
drop the two groups' columns; enum values stay (Postgres cannot drop them;
harmless, as in 025).

## Write window — `mcp-write-windows` (new)

| Field | Type | Rules |
|---|---|---|
| `key` | relationship → `payload-mcp-api-keys` | set by the server, index; not `required`: revoking (deleting) the key empties it (ON DELETE SET NULL), after the window was closed |
| `member` | relationship → `users` | = the key's member; set by the server; not `required`, for the same reason when a member is deleted |
| `openedAt` | date | required, server time |
| `endsAt` | date | required; `openedAt + hours`, hours ∈ {1, 4, 8} (FR-003) |
| `totpStep` | number | TOTP time step of the opening code (replay check, R3); hidden |
| `writes` | number | default 0; atomic increment per write call (R5) |
| `closedAt` | date | null while open |
| `closedBy` | relationship → `users` | null for system closings |
| `closeReason` | select | `member` · `admin` · `expiry` · `cap` · `key` · `member-change` · `totp-reset` |

- **Open** ⇔ `closedAt IS NULL AND endsAt > now`.
- Index `(key, closed_at, ends_at)`.
- Opening a window for a key that has one open closes the old one first
  (reason `member`), then creates the new one (edge case « two windows »).
- Never updated by a human except through `/close`; never deleted (kept as
  the record of who could write when). Rows older than the activity log's
  retention are removed by `retentionSweep`.
- Access: `read` — admins all, editors their own (`member = me`); `create`,
  `update`, `delete` — nobody through the API (`false`); the endpoints write
  with `overrideAccess: true` after their own checks; MCP callers may only
  run the counter update (R2, R5).

State transitions:

```text
(none) ──open (code OK)──▶ OPEN ──close (member/admin)──▶ CLOSED
                            │──endsAt passes──────────▶ CLOSED (expiry, logged lazily)
                            │──writes reaches cap─────▶ CLOSED (cap)
                            └──key off / member change / TOTP reset──▶ CLOSED
```

## Pending change — `mcp-pending-changes` (new)

| Field | Type | Rules |
|---|---|---|
| `kind` | select | `update` · `create-redirect` |
| `target` | polymorphic relationship → `pages` \| `articles` | required when `kind = update`; null otherwise |
| `domain` | relationship → `domains` | the target's domain, or the redirect's; index (list filter) |
| `fields` | json | see below; ≤ 2 000 000 characters serialised |
| `key` | relationship → `payload-mcp-api-keys` | key that last wrote it |
| `member` | relationship → `users` | the key's member |
| `state` | select | `pending` · `applied` · `discarded`; default `pending` |
| `decidedBy` | relationship → `users` | who applied or discarded |
| `decidedAt` | date | |
| `discardReason` | select | `member` · `target-unpublished` · `target-deleted` |
| `createdAt`, `updatedAt` | timestamps | |

`fields` shapes:

```text
kind = update, target = article:
  { "<path>": { "proposed": <value>, "base": <value> }, ... }
  paths: title, body (Lexical JSON; Markdown kept alongside for the review as
  "bodyMarkdown"), excerpt, category, publishedAt, authorName, language,
  featuredImage, seo.metaTitle, seo.metaDescription
kind = update, target = page:
  { "seo.metaTitle": {...}, "seo.metaDescription": {...}, "seo.ogImage": {...},
    "text:<block path>": { "proposed": "<inline text>", "base": "<text when read>" } }
  block paths: p0.3.1 (a builder text), form.fields.<i>.label, form.submitLabel
  (one flat key per block: a dotted ref cannot be a nested key; done in PR 4)
kind = create-redirect:
  { "from": { "proposed": "/old", "base": null },
    "to":   { "proposed": "/new", "base": null } }   (domain in `domain`)
```

- **One pending per target**: a hidden unique column `pendingKey`, computed
  by a `beforeChange` hook while `state = pending` (`page:<id>`,
  `article:<id>`, `redirect:<domain>:<from>`) and emptied once decided (a
  partial index cannot reach the polymorphic relation's `_rels` table). A new write merges
  field by field; a field already present keeps its first `base` (FR-016a).
- **Conflict** (FR-016d): at apply, a field is « changed since » when its
  current stored value ≠ `base` (deep equality; for blocks, current text at the
  block's path ≠ `base`, or path gone; a gone block, once confirmed, is
  skipped and listed in the answer and the activity entry).
- Access: `read` — admins and editors (all; they review each other's
  assistant work like any content); MCP callers: read their own key's rows
  only (tool `trefle_list_pending_changes`). `create`/`update` — MCP callers
  via the write tools only (R2); humans only through `/apply` and `/discard`;
  `delete` — nobody.

State transitions:

```text
(none) ──write on published item / new redirect──▶ PENDING ──more writes──▶ PENDING (merged)
PENDING ──apply (human, conflicts confirmed)──▶ APPLIED
PENDING ──discard (human)───────────────────▶ DISCARDED (member)
PENDING ──target unpublished / deleted──────▶ DISCARDED (target-…)
```

Applying a page or article change made on a published item whose target has
since gone back to draft is allowed (the change is then saved on a draft).

## Pages and articles — new group `mcpLastChange`

| Field | Type | Rules |
|---|---|---|
| `mcpLastChange.keyLabel` | text | read-only in the admin |
| `mcpLastChange.at` | date | read-only |

Set on a direct MCP write (draft) and on « apply »; cleared by a later human
save that is not an apply (FR-022). Not read by the renderer (read access:
members only). Computed by its own field hook from `req.context`, never taken
from the request body; hidden in the form, shown by the sidebar notice
(« Dernière modification par l'assistant (<clé>), <date> »), a `ui` field.

## Activity types (`packages/shared` `ACTIVITY_TYPES`)

| Type | Actor | `targetType` / `targetId` | `meta` (no text, no PII beyond ids) |
|---|---|---|---|
| `mcp-window-opened` | member | `mcp-key` / key id | `{ keyLabel, hours, endsAt }` |
| `mcp-window-closed` | closer or null | `mcp-key` / key id | `{ keyLabel, reason, writes }` |
| `mcp-write` | member | `page` · `article` · `redirect` / id or pending id | `{ keyLabel, tool, fields: [paths], pending: bool }` |
| `mcp-change-applied` | human | target type / id | `{ pendingId, keyLabel, fields, confirmedConflicts: [paths] }` |
| `mcp-change-discarded` | human or null | target type / id | `{ pendingId, keyLabel, reason }` |

## Unchanged

- `payload-mcp-api-keys` (lot 1): no new column; its current window is
  looked up from `mcp-write-windows`.
- `redirects`: no new field (pending redirects live in `mcp-pending-changes`).
- `users`: none; the TOTP secret and `totp-attempts` row are read and counted
  as in R3.
