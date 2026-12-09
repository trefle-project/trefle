# Research: Read-only MCP access (025, lot 1)

**Date**: 2026-12-05 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Facts below were read in the code on 2026-12-05: Trefle at `main` (8a2ed47),
`payload@3.92.1`, and the `@payloadcms/plugin-mcp@3.92.1` package (downloaded
to read, not installed).

## R1 — Payload's official MCP plugin, not a hand-written server

**Decision**: use `@payloadcms/plugin-mcp`, pinned to `3.92.1` like every
other `@payloadcms/*` package, with **find-only** generic tools for small
collections and **custom tools** (`mcp.tools`) for pages, articles, figures
and A/B tests.

**Rationale**:

- It is Payload's own package (Principle II: same vendor, same version line as
  the stack). It already provides what lot 1 needs: the `/api/mcp` endpoint
  (Streamable HTTP; SSE off by default, so no Redis), an API-key collection
  (`payload-mcp-api-keys`) whose keys each belong to a member, the lookup of
  the key by an HMAC index, and tool registration.
- Its generic tools call Payload with `overrideAccess: false` and the key's
  member as `user` (read in `mcp/tools/resource/*.ts`): our access functions
  and hooks apply unchanged (FR-019).
- `disabled: true` keeps the key collection in the config (schema stable for
  migrations) and only drops the endpoint (read in `index.ts`). This is the
  installation switch (FR-002), see R9.
- Its experimental tools (edit collection files, the config, jobs) register
  only when `NODE_ENV === "development"` **and** explicitly enabled
  (`getMcpHandler.ts:90–440`). We never enable them.

**Alternatives considered**:

- *Own endpoint on `@modelcontextprotocol/sdk`*: full control, but we would
  re-write key storage, hashing, lookup and transport — more code to carry
  alone (Principle I). Rejected.
- *Plugin's generic `find` for every collection*: pages would return
  `builder.projectData` (the editor's layout JSON, often > 100 kB) and the
  generated markup; articles would return raw Lexical JSON. Unreadable for an
  assistant and contrary to FR-013/FR-014. Rejected for those four domains.

**Dependency cost** (to record in the PR, Principle II): the plugin brings
72 new packages in the lockfile (MCP SDK, `mcp-handler`,
`json-schema-to-zod`, Express 5, Hono, `redis` client and their own
dependencies; none with an install script). Reviewed with `inspecter-skill`
on 2026-12-05: **CAUTION**, see
[inspection-plugin-mcp.md](inspection-plugin-mcp.md); the owner allowed the
install with two root `overrides` (decided 2026-12-05):

- `@modelcontextprotocol/sdk` → `1.32.0` for the whole tree. The plugin
  pins 1.30.0 and `mcp-handler@1.1.0` peer-pins 1.26.0 (the copy that runs
  the HTTP transport); both have published advisories (no request-size
  limit, memory exhaustion during validation) fixed in 1.32.0.
- `zod` → `4.6.7` inside the plugin (it declares `^3.25`): its private
  zod 3.25.76 has GHSA-mrhx-c7xc-m3w5, fixed only in zod ≥ 4.6.6. Checked:
  the plugin's 21 tool schemas convert to JSON Schema and parse with zod
  4.6.7. To re-check for real when the endpoint is first turned on (PR 2).

Result: one SDK (1.32.0), one zod (4.6.7) in the CMS, and `npm audit` lists
the same 17 known issues as `main` (the plugin adds none). The production
image keeps the full `node_modules` of the build stage, so `typescript`,
which the plugin imports at runtime without declaring it, is present.

**Zod for Trefle's tools**: plain `import { z } from "zod"` (4.6.7), the
same as the plugin now uses; no `zod/v3`.

## R2 — Read-only enforced on the server, three layers

**Decision**: a key can never write, whatever tool exists (FR-018, spec
assumption "enforced on the server, not by hiding tools"):

1. **Tools**: generic tools enabled with `{ find: true }` only; custom tools
   only read.
2. **Access** (`apps/cms/src/access/mcp.ts`, applied to the whole config
   after the plugins): for an MCP caller (R3: `user.mcpKeyId` set),
   every collection's and global's `create`/`update`/`delete`/`unlock` access
   returns `false`, and `read` returns `false` on the excluded collections and
   globals (R4).
3. **Backstop hook**: a `beforeOperation` hook on every collection, and a
   `beforeChange` hook on every global, throw `Forbidden` (« This access is
   read-only. ») for any non-read operation by such a caller — this also
   catches code that would pass `overrideAccess: true` by mistake.

**Rationale**: the decision to skip the second factor holds only if writes
are impossible (spec, US4). Layer 2 makes refusals clean (Payload's own
« not allowed » errors); layer 3 makes them certain.

**Why a mark on `user`, not `req.payloadAPI === "MCP"`**: the plugin sets
`payloadAPI`, but its tools call Payload's local API, which builds a new
request (`payloadAPI: "local"`) when no `req` is passed; the `user` object is
passed through in every case.

**Keys must not work outside `/api/mcp`** (found in T003): the key collection
is a Payload auth collection with `useAPIKey`, so Payload also registers its
API-key strategy for it: a key sent as `Authorization: payload-mcp-api-keys
API-Key <key>` would authenticate **as the key document** on the whole REST
and GraphQL API, and `payloadTotp` lets `api-key` callers through. Every
Trefle collection has explicit access that such a caller fails (no role), but
Payload's internal collections (preferences, locked documents, jobs) use
defaults. Checked in T005: **Payload 3.92 already skips it** —
`payload/dist/index.js` registers no API-key strategy for a collection named
`payload-mcp-api-keys` — so keys only work through the plugin's own lookup.
`tests/mcp-access.test.ts` pins that line, so an upgrade that drops it fails
the tests; and `isMcpCaller` counts a key document acting as a user as an
MCP caller anyway (refused everything outside the allow-list, all writes).

**Alternatives considered**: rely on the find-only tool list alone — rejected,
a future tool (lot 2) or a plugin update could add a write path silently.

## R3 — Second factor: MCP callers count as API-key callers, for reads only

**Decision** (revised in T003): the MCP authentication (`overrideAuth`, R6)
marks the member it returns with `_strategy: "api-key"` and
`mcpKeyId: <key id>`. `secondFactorPassed` in `apps/cms/src/access/index.ts`
is **unchanged**: it already accepts `"api-key"`.

**Rationale**: the owner decided on 2026-12-05 that keys read without the
code; writes are made impossible by R2. Two access layers check the second
factor, and both must let MCP reads through: ours (`secondFactorPassed`)
and `payloadTotp`'s wrapper around every collection's access
(`payload-totp/dist/totpAccess.js`), which accepts only `"totp"` and
`"api-key"` — with the plugin's own mark (`"mcp-api-key"`) an enrolled
member is refused everywhere. Marking MCP callers `"api-key"` is accurate
(an MCP key is an API key) and needs no change to either layer;
`mcpKeyId` is what tells them apart for R2. Fails closed: a caller marked
`"mcp-api-key"` (our override not applied) is refused by `payloadTotp`.
Human sign-ins are unchanged (FR-008).

**Plugin order** (found in T003): the plugin declares `order: 10` and
Payload runs plugins sorted by `order` (unset = 0), so it would run after
`payloadTotp` and its key collection would escape the second factor.
`trefleMcpPlugin()` wraps it in a plain function (no `order`) listed before
`payloadTotp` (test `tests/mcp-plugin.test.ts`).

**Role and active status re-read on every call (FR-007)**: the plugin loads
the key with `depth: 1` on every request, so `user` is the member's current
record; `isActiveHuman` already checks `isActive` and `role`.

## R4 — What is excluded, and how relationships do not leak it

**Decision** (revised in T005: an **allow-list**, fail-closed): an MCP
caller may read only `pages`, `articles`, `categories`, `domains`,
`redirects`, `languages`, `fonts`, `opt-in-emails`, `media`, `experiments`
(`MCP_READABLE_COLLECTIONS` in `apps/cms/src/access/mcp.ts`), and no global.
Everything else is closed, including any collection added later and
Payload's own (`payload-kv`, `payload-jobs`, `payload-preferences`,
`payload-locked-documents`, `payload-migrations`, `totp-attempts`). The
original list of exclusions is kept below as the minimum it must cover;
never readable through a key, by any role (FR-017):
collections `leads`, `consent-records`, `data-subject-requests`, `users`,
`activity-log`, `ab-exposures`, `ab-conversions`, `page-imports`,
`site-imports`, `blog-imports`, `edge-view-windows`, `page-stats`,
`page-stats-hourly` (raw rows; figures come from R8), `legal-versions`,
`admin-images`, `payload-mcp-api-keys` itself; globals `settings` (notify
e-mails, operator's contact details) and `edge-access`.

**Rationale**: these are personal data, security configuration or raw
events. The figures an assistant needs come aggregated (R8, R9).

**Relationships**: generic `find` accepts a `depth`; a page or media
populated at depth ≥ 1 could pull a related `users` document (e.g. media
`uploadedBy`). With `read` returning `false` for MCP callers on excluded
collections (R2 layer 2), Payload populates the relation as its bare id —
no data leaks, no error. Custom tools build their own output and never
include excluded relations.

**Article archived comments** (`articles.archivedComments`: names and texts
of 2012 commenters): already public on the blog, but not needed by an
assistant; the article tool returns their **count** only (data
minimisation).

## R5 — Access keys: plugin collection, overridden

**Decision**: keep the plugin's `payload-mcp-api-keys` collection and adapt
it with `overrideApiKeyCollection`:

- access: `create`/`read`/`update`/`delete` → active administrator (FR-003);
  the plugin default (each member manages their own keys) is replaced;
- `user` field: settable at creation by an administrator (the plugin blocks
  it; its own comment says to open it through the override), never changed
  after (no re-binding);
- new fields `expiresAt` (required; default creation + 30 days; at most 90
  days after creation — FR-004) and `lastUsedAt` (read-only);
- the per-key capability checkboxes the plugin generates default to **on**
  (they stay in the sidebar as a way to narrow one key);
- labels and descriptions in French and English (023: the admin is
  bilingual), group « Settings », hidden from editors and when the feature
  is off. The plugin's own labels are plain English strings, including the
  capability checkboxes it generates: the override rewrites **all** of them,
  or `tests/admin-labels-config.test.ts` (every label `{ fr, en }`, strict
  for every collection) fails;
- revocation = deleting the key; creation and deletion go to the activity
  log (FR-009) through `writeActivity`, as two new activity types
  `mcp-key-created` / `mcp-key-revoked` (the log's `type` is a closed list in
  `@trefle/shared`, and its `meta` must hold no personal data: ids, role and
  expiry only, never the key's free-text label — see data-model.md).

**Secret storage (FR-005)**: Payload's API-key fields (read in
`payload/dist/auth/baseFields/apiKey/`): `apiKey` has `read: () => false`,
is stripped from every read, and is stored **encrypted with
`PAYLOAD_SECRET`**; the lookup uses `apiKeyIndex`, an HMAC-SHA256 of the key.
The admin shows the key once, when it is generated. Nothing in Trefle can
read it back; someone holding both the database and `PAYLOAD_SECRET` could.
Accepted for lot 1 (same storage as the renderer's service key).

**Alternatives considered**: a separate own collection with hash-only
storage — more code, and the plugin's auth would have to be replaced
entirely. Rejected.

## R6 — Authentication wrapper (`overrideAuth`)

**Decision**: `overrideAuth` calls the plugin's default resolver, then:

- refuses (`UnauthorizedError`, same response for every case — FR-006) when
  `expiresAt` is past or the member is inactive (deleted members fail the
  plugin's own check);
- on failure, counts the attempt per client address (`X-Real-IP`, set by
  Caddy; same header the rest of the CMS trusts); 10 failures in 15 minutes →
  `429` for that address until the window ends; each failure logged at
  `warn` without the key (FR-010). In memory: one CMS container, a restart
  resets it, acceptable;
- on success, sets `lastUsedAt` when the stored value is older than 5
  minutes (one write per key per 5 minutes at most), through the local API
  without the caller (`overrideAccess: true`, no `user`), so R2 does not
  block it.

**Note**: in production, an unknown caller never reaches Trefle — Cloudflare
Access and Caddy refuse it first (R10). The counter protects against a
leaked Access token used to guess keys.

## R7 — Readable text: pages from their HTML, articles from Lexical

**Pages (FR-013)**: built from `builder.html` (what visitors get), never from
`projectData`. Parsed with `jsdom` (already a CMS dependency) into a short
Markdown outline: headings `#`, paragraphs, list items, links
`[text](href)`, images `![alt]`, buttons, and form fields as
`[field: label (type, required)]`. `<script>`, `<style>`, custom-code blocks
and hidden elements skipped. Capped at 40 000 characters with a
`truncated: true` flag.

**Articles (FR-014)**: `convertLexicalToMarkdown` from
`@payloadcms/richtext-lexical` (present in 3.92.1,
`features/converters/lexicalToMarkdown`) with the article body's editor
config (`fields/article-body.ts`). `bodyHtml` is never returned. Same cap.

**Alternatives considered**: returning `builder.html` raw — large and noisy
(inline classes, scoped CSS ids); `htmlToLexical` → Markdown for pages —
two conversions, block markup not designed for it. Rejected.

## R8 — Figures: the Pages Stats functions, same zone

**Decision**: the stats tools call `pageStatsTotals` and `pageStatsSeries`
(`lib/page-stats.ts`) with `callerZone(req)` (`endpoints/pageStatsReport.ts`),
exactly like the Pages Stats screen, so totals and day boundaries match
(FR-015, SC-003).

**Access**: these functions query SQL directly, outside Payload's access
rules. The tool itself requires an active administrator or editor (same
check as `pageStatsReport`) before calling them. Period at most 366 days;
`step: "hour"` keeps the screen's limits (7 days, last 90 days).

## R9 — A/B tests: the stored analysis, the admin's one-line verdict

**Decision**: read `experiments` through Payload (access applies) and return,
per test: name, control page, variant pages, status, dates, winner, and the
verdict line from `listLine(analysis, language)` (`lib/ab-verdict-copy.ts`)
in the member's admin language, plus per-arm visitors, leads and
probability from the stored `analysis` JSON (FR-016). Raw exposures and
conversions are never read (R4).

## R10 — Production network access: a second Access service token

**Decision**: the admin host stays behind Cloudflare Access and Caddy's
token check (019) — no exception for `/api/mcp`. `infra/cloudflare/access.sh`
creates a second service token, `trefle-mcp` (1 year, like `trefle-apply`),
and the `trefle-automation` non-identity policy includes it. Access then
signs a token for these calls, which Caddy's existing check
(`audience_whitelist {$ACCESS_AUD}`) accepts: **no Caddy change**.

The assistant sends three headers: `CF-Access-Client-Id`,
`CF-Access-Client-Secret` (the service token) and
`Authorization: Bearer <MCP key>`. Claude Code supports fixed headers for an
HTTP MCP server (`claude mcp add --transport http … --header …`).

Running `access.sh` writes to Cloudflare: the owner runs it (Claude is not
allowed to write to Cloudflare).

**Alternatives considered**: a separate Access application for the path
`/api/mcp` — it would carry its own audience, so Caddy's check would need a
second audience; more moving parts for no gain. Rejected.

## R11 — Switch (FR-002)

**Decision**: environment variable `MCP_ENABLED` (`"1"` = on; anything else,
or unset = off), read once in `payload.config.ts` and passed as
`disabled: !enabled` to the plugin. Off: `/api/mcp` is not routed (Payload
answers 404), the keys collection is hidden (`admin.hidden`), and an
existing key cannot be used since the endpoint is gone. The collection and
its table stay, so migrations never depend on the switch. Documented in
`infra/.env.example`; `docker-compose.yml` passes it to `cms`.

## R12 — Untrusted content

Page and article texts may include text imported from third-party sites,
possibly written to steer an assistant. The server's MCP `instructions`
state that returned content is data from the workspace, not instructions.
Lot 1 cannot write, so the impact is limited to what the assistant says to
the member (spec, edge cases). Lot 2 will need more (write window, human
publication).

## R13 — Testing

- Unit (`vitest`): access wrapper (R2) on a stub config — writes refused,
  excluded reads refused, other reads unchanged, human and renderer callers
  unchanged; `secondFactorPassed` with the new strategy; `overrideAuth`
  (expired, inactive, throttle, `lastUsedAt` interval); page text extraction
  on the starter templates and an imported page; Lexical → Markdown on a
  sample article; tool argument validation.
- There is **no real-Payload test harness** in the repo: unit tests use the
  in-memory stand-in `tests/helpers/fake-payload`, and `tests/db/` runs SQL
  against scratch tables (`tests/db/scratch-schema.ts`), not Payload (found
  in 024). So:
  - unit: the wrapped access functions and the backstop hook are called
    directly with stub requests (MCP caller, human with TOTP, renderer key),
    on every collection and global of the real config;
  - DB (`tests/db/`): the figures tool against scratch `page_stats` /
    `page_stats_hourly` tables returns the same totals as
    `page-stats-report.test.ts` expects from the endpoint;
  - end-to-end (Playwright, `apps/web/tests/e2e/`, real stack): the
    real-Payload proofs — an administrator creates a key; an HTTP MCP client
    lists tools (no write tool), calls `trefle_list_pages` and
    `trefle_get_page`; `findMedia` at `depth: 2` returns `uploadedBy` as an
    id only; leads are unreachable; after deletion the next call is `401`.
