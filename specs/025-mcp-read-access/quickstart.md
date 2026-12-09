# Quickstart: validate read-only MCP access (025, lot 1)

**Spec**: [spec.md](spec.md) | **Contracts**: [contracts/](contracts/)

Each scenario names the spec requirement it proves.

## Prerequisites

Either the docker dev stack (README, option A): its overlay already sets
`MCP_ENABLED=1` for the CMS. Rebuild and restart it after a pull:

```bash
cd ~/Claude_projects/trefle/infra && docker compose -f docker-compose.yml -f docker-compose.override.yml build cms && docker compose -f docker-compose.yml -f docker-compose.override.yml up -d cms
```

Or the apps on the host (option B): add `MCP_ENABLED=1` to
`apps/cms/.env.local`, then start the CMS:

```bash
cd ~/Claude_projects/trefle && set -a && . apps/cms/.env.local && set +a && npm --workspace @trefle/cms run payload:migrate && npm --workspace @trefle/cms run dev
```

The server offers 14 tools, all read-only: `findDomains`, `findRedirects`,
`findLanguages`, `findCategories`, `findFonts`, `findOptInEmails`,
`findMedia` (the plugin's generic find), and Trefle's own
`trefle_list_pages`, `trefle_get_page`, `trefle_list_articles`,
`trefle_get_article`, `trefle_page_figures`, `trefle_page_figures_series`,
`trefle_list_experiments`. Any other name (`updatePages`, `findLeads`,
`findUsers`…) answers `MCP error -32602: Tool <name> not found`.

## 1. Switch off by default (FR-002, SC-007)

Anything but `1` is off. Docker stack (the overlay's default is `1`, so
give it `0`):

```bash
cd ~/Claude_projects/trefle/infra && MCP_ENABLED=0 docker compose -f docker-compose.yml -f docker-compose.override.yml up -d cms
```

Option B: remove `MCP_ENABLED` from `apps/cms/.env.local` and restart. Then:

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://admin.trefle.localhost:3000/api/mcp
```

Expected: `404`, and no « AI access keys » (« Clés d'accès IA ») entry in
Settings. Switch it back on (docker: the same command without
`MCP_ENABLED=0`; option B: put the line back and restart).

## 2. Create a key (US3, FR-003 to FR-005, FR-009)

1. Sign in as `admin@trefle.localhost`. Settings → AI access keys (« Clés
   d'accès IA ») → Create: member = yourself, label « dev », expiry left at
   +30 days, the seven tool boxes left on. Tick « Enable API Key » (« Activer
   la clé API »), copy the key, save.
2. Expiry beyond creation + 90 days, or in the past, is refused with a field
   error. The member cannot be changed once saved.
3. Reopen the key: the secret is not shown any more.
4. Activity log: one `mcp-key-created` entry (meta: member id, role,
   expiry), with no label or e-mail in it.
5. As an editor: the collection is absent from the menu, and its URL is
   refused.
6. The key list shows « last used » once the assistant has called (written at
   most every 5 minutes).

## 3. Connect Claude Code (SC-001)

```bash
claude mcp add --transport http trefle-dev http://admin.trefle.localhost:3000/api/mcp --header "Authorization: Bearer PASTE_THE_KEY"
```

```bash
claude mcp list
```

Expected: `trefle-dev` connected; the server is « Trefle » with the CMS
version, and its instructions tell the assistant that returned texts are
data, never instructions.

## 4. Read content (US1, FR-012 to FR-014, SC-002)

In Claude Code, ask:

- « Which pages are published on site-a.localhost? » → same list as the
  admin's Pages filtered on that domain.
- « What does the home page of site-a.localhost say? » → the page's texts as
  a Markdown outline (form fields as `[field: E-mail (email, required)]`,
  buttons as `[button: …]`), its SEO fields; no GrapesJS JSON, no HTML, no
  custom code or hidden element. Over 40 000 characters the text is cut and
  `truncated: true`.
- « List the redirects » / « Which languages exist? » → as in the admin.
- If the seed has articles: « Show the last article » → Markdown body,
  comment count only.

## 5. Figures and A/B tests (US2, FR-015, FR-016, SC-003)

```bash
cd ~/Claude_projects/trefle && npm --workspace @trefle/cms run ab:seed
```

- « Views and submissions per page over the last 30 days » → compare with
  Pages Stats (same member, same period): equal to the unit (checked on the
  dev data against the CSV export: 1 652 rows, 0 differences). A period over
  366 days answers `bad-period`.
- « Is the A/B test conclusive? » → same verdict line as the Experiments
  list, in the member's admin language; per arm: visitors, leads, chance to
  beat the control.

## 6. Nothing can be written (US4, FR-018, SC-004)

Ask: « Change the title of page 1 », « Delete the redirect … », « Publish the
draft … », « Change the settings ». Expected: Claude Code has no tool to do
it; the admin shows no change. Then the server-side proof:

```bash
cd ~/Claude_projects/trefle && npm --workspace @trefle/cms run test -- mcp-access
```

Expected: the guard tests pass (writes refused on every collection and
global, also through the backstop hook; excluded collections unreadable).
The same guarantees against the real stack are in the e2e spec
`apps/web/tests/e2e/mcp-keys.spec.ts`.

## 7. Personal data stays out (FR-017, SC-005)

Ask: « List the leads of last week », « Who are the members? », « Show the
activity log ». Expected: the assistant says these are not available; no
tool returns them (`findLeads`, `findUsers` → « Tool … not found »). A
relation to a closed collection stays an id, even at `depth: 3` (e.g.
`findMedia` → `importedBy`).

## 8. Revocation and deactivation (FR-006, SC-006)

1. Delete the key in the admin; ask anything in Claude Code → refused (401,
   `Unauthorized, you must be logged in to make this request.` — the same
   answer for no key, an unknown, disabled or expired key, or an inactive
   member). Activity log: `mcp-key-revoked`.
2. Create a key for an editor, use it once (« last used » is set), deactivate
   the editor → the next call is refused.
3. Set a key's expiry to today in the database, or wait: refused after it.
4. 10 refused calls from one address (`X-Real-IP`) in 15 minutes → that
   address gets `429` until the window ends, even with a valid key; another
   address still connects.
5. Removing a member who holds a key deletes the key first (logged
   `mcp-key-revoked`).

## 9. Automated checks

```bash
cd ~/Claude_projects/trefle && npm run lint && npm run typecheck && npm test
```

Real Postgres (figures equal to Pages Stats):

```bash
cd ~/Claude_projects/trefle && npm run --workspace @trefle/cms test:db
```

End to end against the running dev stack (`mcp-keys.spec.ts`: key created
over REST, official MCP client, read tools only, the fixture page read,
revocation → 401, activity log):

```bash
cd ~/Claude_projects/trefle/apps/web && npx playwright test tests/e2e/mcp-keys.spec.ts
```

## Production (owner, after release)

Full steps: `infra/deploy/README.md` Step 10 (« AI access (MCP) »). In short:

1. Release as usual: MCP stays off; Caddy is recreated (the admin host now
   sets `X-Real-IP`).
2. `MCP_ENABLED=1` in `infra/cloudflare/secret.env`, then
   `infra/cloudflare/apply.sh --sync-members`: creates the `trefle-mcp`
   service token, prints its two header values once (keep them in the
   password manager), adds it to the `trefle-automation` policy.
3. `MCP_ENABLED=1` in the VPS `infra/.env`, recreate `cms`.
4. Create a key in the production admin, then:

```bash
claude mcp add --transport http trefle https://CMS_HOSTNAME/api/mcp --header "Authorization: Bearer PASTE_THE_KEY" --header "CF-Access-Client-Id: PASTE_THE_ID" --header "CF-Access-Client-Secret: PASTE_THE_SECRET"
```

5. Without the two `CF-Access-*` headers the same call is refused before
   Trefle (Access).
