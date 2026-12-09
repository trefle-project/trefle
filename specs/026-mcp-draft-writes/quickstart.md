# Quickstart: validate MCP draft writes (026, lot 2)

**Spec**: [spec.md](spec.md) | **Contracts**: [contracts/](contracts/) |
**Data model**: [data-model.md](data-model.md)

Each scenario names the spec requirement it proves. The assistant side is
driven through MCP tools only (Claude Code, or the SDK client used in 025);
the browser is used only to open windows and to review pending changes.

## Prerequisites

Lot 1's setup ([025 quickstart](../../025-mcp-read-access/quickstart.md),
Prerequisites and scenario 2): dev stack with `MCP_ENABLED=1`, a key for
`admin@trefle.localhost`, an assistant connected with it.

Windows need the second factor **on** (research R3). The dev overlay turns it
off by default; restart the CMS with it on:

```bash
cd ~/Claude_projects/trefle/infra && TOTP_DISABLED=0 docker compose -f docker-compose.yml -f docker-compose.override.yml up -d cms
```

Sign in again and enrol an authenticator app when asked. Have one draft
page, one published page, one draft and one published article on a dev
domain.

## 1. No window, no write (US1 scenario 1, FR-001, FR-009, SC-001)

Ask the assistant for `trefle_write_status`: `window: null`. Ask it to create
an article: refused with « Writing needs a write window… » and the admin URL.
Reads (`trefle_list_pages`) still work. Admin: no new article.

## 2. Open, use, close a window (US1, FR-002 to FR-008)

1. Admin → « Accès assistant » → your key → « Ouvrir une fenêtre », 1 h,
   current code. The screen shows the end time and « 0 / 200 ».
2. Same code again within 30 s → « code already used ». Five wrong codes →
   locked; signing out and in is refused for the same lock time (shared lock).
   Unlock with the 019 reset if needed.
3. `trefle_write_status` → `endsAt` ≈ now + 1 h.
4. « Fermer » → the next write is refused. Activity log:
   `mcp-window-opened`, `mcp-window-closed` (reason `member`).
5. With `TOTP_DISABLED=1` (dev default), « Ouvrir une fenêtre » answers that
   the second factor is required.

## 3. Article from Markdown (US2, FR-010 to FR-012, SC-003)

With a window open, have the assistant create an article from the fixture
`apps/cms/tests/fixtures/mcp/article.md` (headings h2–h4, bold, italic,
strike, list, quote, a media-library image, `[embed: https://youtu.be/…]`, a
table). Expected: draft in the admin, every element rendered, the table in
`dropped`; public site: not visible; `trefle_get_article` returns the same
Markdown (round-trip, table excepted). Then ask it to publish or delete it:
refused (« Publishing and deleting are done by a member »).

## 4. Pending change on a published article (US2 scenario 4, FR-016, FR-012)

Have the assistant rewrite the published article's body. Public page
unchanged. Admin menu shows « Modifications de l'assistant (1) »; the
article's sidebar shows the notice. Open the review: body diff. Edit the
article's title in the admin meanwhile, then have the assistant change the
title too: « Modifié depuis » on title, « Appliquer » needs the tick. Apply:
the public page shows the new body and title; activity `mcp-change-applied`.

## 5. SEO (US3, FR-013)

`trefle_set_seo` on the draft page (saved at once) and on the published page
(pending). A 300-character description → `warnings`; 600 → refused. Apply the
pending one; check `<meta name="description">` on the public page.

## 6. Redirects (US4, FR-014)

`trefle_add_redirect` × 3 on one domain, one with an existing `from`: two
pending, one refused naming the existing redirect. Before applying,
`curl -sI` the two old addresses: no redirect. Apply one; it answers a permanent redirect (308: the renderer's
`permanentRedirect`, as for every Trefle redirect).

## 7. Page texts (US5, FR-015, FR-019, SC-004)

1. Fidelity gate first: `npm --workspace @trefle/cms run test -- mcp-export`
   passes, and `npm --workspace @trefle/cms run mcp:export-check` lists the
   pages that do not re-export as served (read-only; e2e pages written by hand
   and pages never saved since their starter template are expected there).
2. `trefle_get_page_texts` on the draft page; `trefle_set_page_texts` on the
   title and one paragraph with `**bold**` and a link. Open the page in the
   editor: only those texts changed, layout identical, no warning.
3. Edit any text in the editor and save; resend the old refs → refused as a
   whole (« The page changed since you read it »).
4. A text with `<script>` is shown as literal text on the preview.
5. The same on the published page → pending; apply; public page updated.

## 8. Cap (FR-008a)

Restart the CMS with `MCP_WINDOW_MAX_WRITES=3`, open a window, make 4 writes:
the 3rd is accepted and closes the window (reason `cap`), the 4th is refused
with the cap message.

## 9. Closing on key or member change (FR-005)

Open a window, then revoke the key (admin): next call 401; activity
`mcp-window-closed` (reason `key`). Same with the member deactivated, and
with « Réinitialiser la double authentification » on the member.

## 10. Traceability (US6, FR-021, FR-022, SC-006)

Activity log: one `mcp-write` per accepted call with key label, tool, field
paths, `pending`, and no text. A draft changed by the assistant shows
« Dernière modification par l'assistant (dev) »; a human save clears it.

## 11. Automated

```bash
cd ~/Claude_projects/trefle && npm --workspace @trefle/cms run test && npm --workspace @trefle/cms run test:db
```

The write e2e specs need a second cms with the second factor on, sharing the
dev database (see `apps/web/tests/e2e/mcp-totp.ts`). Start it in one terminal:

```bash
cd ~/Claude_projects/trefle && TOTP_DISABLED=0 MCP_ENABLED=1 CMS_ALLOWED_ORIGINS=http://localhost:3010 npm run --workspace @trefle/cms dev -- --port 3010
```

Then run each spec on its own (together they collide on the dev server's
first compilations):

```bash
cd ~/Claude_projects/trefle && for s in mcp-windows mcp-articles mcp-seo-redirects mcp-page-texts mcp-writes; do E2E_TOTP=1 E2E_TOTP_CMS_URL=http://localhost:3010 npm run --workspace @trefle/web test:e2e:local -- $s --workers=1; done
```

Stopping that cms leaves `next dev` changes in `apps/cms/AGENTS.md`,
`importMap.js` and `payload-types.ts`: revert them.
