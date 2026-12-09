# Implementation Plan: Draft writes through MCP, in a second-factor window (lot 2)

**Branch**: `026-mcp-draft-writes` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/026-mcp-draft-writes/spec.md`

## Summary

Let a member's AI assistant prepare work in Trefle through MCP: draft
articles from Markdown, SEO fields, redirects and page texts. Writes are
accepted only while a **write window** is open for the key: a member opens it
in the admin with a fresh second-factor code (checked against the
`payload-totp` secret with `otpauth`, sharing the sign-in lockout), for 1, 4
or 8 hours and at most 200 writes. Lot 1's read-only guard keeps its three
layers and gains a narrow, closed-by-default **write allow-list** (articles,
pages, pending changes, window counter), plus a `beforeOperation` backstop that
refuses publishing and anything on a published item. Changes to published
pages and articles, and every new redirect, go into a new
**`mcp-pending-changes`** collection that a member reviews (diff, conflict
warning) and applies or discards in the admin. Page texts are patched in the
GrapesJS project data and the HTML is re-exported by **headless GrapesJS** in
a worker thread. Every write is in the activity log. Details and
alternatives: [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript (strict), Node 24

**Primary Dependencies**: Payload 3.94.2 with `@payloadcms/plugin-mcp`
3.94.2 (lot 1), `@payloadcms/richtext-lexical` (`convertMarkdownToLexical`),
GrapesJS 0.22.16 (already a CMS dependency, now also run server-side,
headless), `jsdom` (existing); new direct dependency: `otpauth` 9.5.2
(already in the lockfile through `payload-totp`)

**Storage**: PostgreSQL — two new tables (`mcp_write_windows`,
`mcp_pending_changes`), a `mcp_last_change` group on `pages` and `articles`,
five activity enum values ([data-model.md](data-model.md))

**Testing**: Vitest (unit `apps/cms/tests/`, DB `apps/cms/tests/db/`),
Playwright admin e2e (`apps/web/tests/e2e/`), docker e2e stack with the
second factor on

**Target Platform**: the `cms` container behind Caddy and Cloudflare Access
(unchanged from lot 1)

**Project Type**: web service (monorepo `apps/cms`, `apps/web`,
`packages/shared`)

**Performance Goals**: article, SEO and redirect writes < 2 s; page text
writes < 4 s including the headless export (< 6 s if the browser fallback of
R8 is needed); opening a window < 1 s

**Constraints**: nothing reaches visitors without a member (FR-016, SC-005);
no write outside an open window (SC-001); second factor off ⇒ no window at
all; no new reader of redirects (renderer and edge Worker unchanged); no
text in the activity log

**Scale/Scope**: a handful of keys, windows of ≤ 200 writes, pending changes
in the tens

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Simplicity First | Two small collections, tools as thin wrappers over Payload `create`/`update` with the member's rights; the guard is extended, not rewritten; pending changes reuse one shape for three targets (R6). Payload draft versions rejected as far larger (R6). | Pass |
| II. Stack-Native, Minimal Additions | Collections, list-view override, custom endpoints, UI fields, hooks; Lexical's own Markdown converter; GrapesJS's own export. One direct dependency added: `otpauth` (already installed by `payload-totp`, same version; ~30 kB; used for the exact same TOTP check) — justified in the PR and recorded in the constitution (MINOR). | Pass, with justification (Complexity Tracking) |
| III. Small, Reversible Changes | Behind `MCP_ENABLED` (lot 1) — off: no window screen, no tools; with the second factor off no window can open. One migration, down path in data-model. Five stacked PRs (below). Undo: close windows / switch off / revert. | Pass |
| IV. Working Software Over Ceremony | Guard, code check, cap, merge/conflict, Markdown and text-block logic unit-tested; atomic cap and one-pending-per-target uniqueness DB-tested; headless export fidelity gate; e2e for the whole loop (R12). | Pass |
| V. Quality the User Feels | Screens FR/EN; refusals are plain sentences with the next step (admin URL); diff review before anything goes live; published pages unchanged until applied. | Pass |
| Architecture — Edge / renderer | No change to Caddy, Access, the edge Worker or the renderer: pending redirects are not redirects until applied; applied changes go through the existing revalidation hooks. | Pass |
| Secrets | No new secret. `MCP_WINDOW_MAX_WRITES` (not secret) in `.env.example`. TOTP secrets read server-side only, never returned. | Pass |

**Post-design re-check (after Phase 1)**: unchanged. The headless GrapesJS
worker (R8) is the one new runtime pattern; it is tracked below with its
fallback, and US5 starts with a spike so the choice is proven in the
production image before page writes are built. Pass.

## Project Structure

### Documentation (this feature)

```text
specs/026-mcp-draft-writes/
├── spec.md
├── plan.md                 # this file
├── research.md             # R1–R12
├── data-model.md           # windows, pending changes, mcpLastChange, activity types
├── quickstart.md           # validation scenarios
├── contracts/
│   ├── mcp-write-tools.md          # tools, inputs, answers, errors
│   └── admin-windows-and-review.md # screens and endpoints
├── checklists/requirements.md
└── tasks.md                # /speckit-tasks (not yet)
```

### Source Code (repository root)

```text
apps/cms/
├── package.json                      # + otpauth 9.5.2 (direct)
├── src/
│   ├── access/mcp.ts                 # write allow-list + window check (R2)
│   ├── collections/
│   │   ├── McpWriteWindows.ts        # NEW (data-model), list view → MCP_WINDOWS_VIEW
│   │   ├── McpPendingChanges.ts      # NEW, review field + apply/discard endpoints
│   │   ├── Pages.ts, Articles.ts     # mcpLastChange group, sidebar notice, MCP draft backstop
│   ├── mcp/
│   │   ├── plugin.ts                 # new tools, MCP_INSTRUCTIONS (R11)
│   │   ├── window.ts                 # NEW open-window lookup, cap counter (R4, R5)
│   │   ├── window-code.ts            # NEW TOTP check, shared attempts, replay (R3)
│   │   ├── window-endpoints.ts       # NEW /open, /:id/close
│   │   ├── pending.ts                # NEW merge, conflicts, apply, discard (R6)
│   │   ├── markdown.ts               # NEW Markdown → Lexical pre-pass (R7)
│   │   ├── page-texts.ts             # NEW blocks, refs, inline text, patch (R8)
│   │   ├── gjs-export.ts             # NEW worker host; gjs-export.worker.mjs (R8)
│   │   └── tools/
│   │       ├── write-common.ts       # NEW window+cap+activity wrapper, answers, errors
│   │       ├── articles-write.ts     # trefle_create_article, trefle_update_article
│   │       ├── seo.ts                # trefle_set_seo
│   │       ├── redirects.ts          # trefle_add_redirect
│   │       ├── page-texts.ts         # trefle_get_page_texts, trefle_set_page_texts
│   │       └── status.ts             # trefle_write_status, trefle_list_pending_changes
│   ├── components/
│   │   ├── McpWindowsView.tsx        # « Accès assistant »
│   │   ├── PendingChangeReview.tsx   # diff + conflicts + buttons
│   │   └── McpNotice.tsx             # sidebar notice; nav count
│   ├── hooks/mcp-window-close.ts     # close on key/member/TOTP changes (R10)
│   ├── lib/totp-reset.ts             # + close the member's windows
│   ├── jobs/retentionSweep.ts        # + close expired windows, prune old rows
│   ├── i18n/en.ts, fr.ts
│   └── migrations/2026xxxx_026_mcp_writes.ts
├── tests/  mcp-guard-writes, mcp-window-code, mcp-pending, mcp-markdown,
│           mcp-page-texts, mcp-export (fidelity gate), db/mcp-window-cap,
│           db/mcp-pending-unique
packages/shared/src/domain.ts         # + 5 activity types
infra/.env.example, docker-compose.yml # MCP_WINDOW_MAX_WRITES
infra/deploy/README.md (+ .fr.md)     # write windows, review
apps/web/tests/e2e/mcp-writes.spec.ts
.specify/memory/constitution.md       # 2.5.0: otpauth under Principle II
```

**Structure Decision**: as in lot 1, everything MCP-specific stays in
`apps/cms/src/mcp/` (read top to bottom: window → tools → pending → apply),
the guard in `access/mcp.ts`; the two collections sit with the others. No
change to `apps/web` code, `apps/edge` or Caddy.

## Delivery (stacked PRs, one per step)

1. `026-mcp-1-window` — migration (whole data model), activity types,
   `McpWriteWindows` + endpoints + « Accès assistant » view, TOTP check,
   guard allow-list (no tool uses it yet), closing hooks, `trefle_write_status`.
   Ships US1 alone (a window opens and closes; nothing can be written yet).
2. `026-mcp-2-articles` — Markdown conversion, article tools,
   `McpPendingChanges` with review/apply/discard, `mcpLastChange`, notices,
   `trefle_list_pending_changes`. US2 + US6 (MVP).
3. `026-mcp-3-seo-redirects` — `trefle_set_seo`, `trefle_add_redirect`. US3,
   US4.
4. `026-mcp-4-page-texts` — **starts with the headless-export spike in the
   production image** (R8 open point), fidelity gate, text blocks, tools,
   page apply. US5.
5. `026-mcp-5-docs` — `MCP_INSTRUCTIONS`, deploy README EN/FR, e2e,
   constitution 2.5.0, quickstart run.

Each PR is retargeted to `main` as the one below it merges (stacked-PR
pitfall seen in 023 and 025). Release (tag) and `MCP_WINDOW_MAX_WRITES` in
production only on the owner's call; no Cloudflare change.

## Complexity Tracking

| Addition | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| `otpauth` as a direct dependency | A fresh second-factor code must be checked outside sign-in; `payload-totp` does not export its check | Own HMAC-SHA1 TOTP: a second implementation of the same algorithm, while the library is already installed (R3) |
| Re-implemented TOTP attempt counting on the plugin's `totp-attempts` row | One lockout for sign-in and window opening; the plugin's counter is not exported | A separate counter: two lockouts, guesses split across both (R3) |
| Headless GrapesJS in a worker thread | The renderer serves the editor's HTML export; a server-side text change must produce the same export | Parallel HTML/JSON patching: depends on GrapesJS's export rules; JSON-only patch: public page would keep the old text (R8) |
| `mcp-pending-changes` collection | Pages and articles have no draft version, redirects no state; nothing may reach visitors without a member | Payload `versions.drafts`: changes every edit, publish, renderer query and cache hook (R6) |
