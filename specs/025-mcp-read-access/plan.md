# Implementation Plan: Read-only MCP access to Trefle (lot 1)

**Branch**: `025-mcp-read-access` | **Date**: 2026-12-05 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/025-mcp-read-access/spec.md`

## Summary

Give a member's AI assistant (Claude Code first) read-only access to the
workspace through MCP, with the member's own rights. Payload's official
`@payloadcms/plugin-mcp` (3.92.1, same version as Payload) provides the
`/api/mcp` endpoint, the access-key collection and key lookup. Trefle adds:
generic **find-only** tools for small collections; seven **custom tools** for
pages (readable text, not editor JSON), articles (Markdown), figures (the
Pages Stats functions) and A/B tests; a **three-layer read-only guard**
(tools, access, backstop hook) so that a key — which skips the second factor
by the 2026-12-05 decision — can never write; admin-only keys with an expiry
and last-use date; an installation switch `MCP_ENABLED`, off by default. In
production the endpoint stays behind Cloudflare Access, reached with a second
service token. Details and alternatives: [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node 24

**Primary Dependencies**: Payload 3.92.1, Next 16.4.6; new:
`@payloadcms/plugin-mcp@3.92.1` (brings `@modelcontextprotocol/sdk@1.32.0`,
`mcp-handler`, `json-schema-to-zod`, Express 5, Hono, `redis` client — 72 packages; root `overrides`: SDK 1.32.0, plugin's zod 4.6.7, see [inspection-plugin-mcp.md](inspection-plugin-mcp.md)); existing `jsdom`,
`@payloadcms/richtext-lexical` (Markdown converter)

**Storage**: PostgreSQL 16 — one new table (keys), two new values in the
activity type enum

**Testing**: Vitest (unit `apps/cms/tests/`, DB `apps/cms/tests/db/`),
Playwright admin e2e

**Target Platform**: the `cms` container (Linux, Docker), behind Caddy and
Cloudflare Access in production

**Project Type**: web service (monorepo: `apps/cms`, `apps/web`,
`packages/shared`)

**Performance Goals**: typical tool call answered in < 2 s (SC-008) at
2026-12 volumes (a few hundred pages and articles)

**Constraints**: read-only through a key, server-enforced (FR-018); no
personal data (FR-017); outputs ≤ 40 000 characters of text per document,
lists ≤ 100 items per page; no change to human sign-in, the renderer's
service key, or Caddy

**Scale/Scope**: one CMS container, a handful of keys, 7 generic + 7 custom
tools

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Simplicity First | Vendor plugin instead of an own MCP server; one guard module; tools are thin wrappers over existing functions (`pageStatsTotals`, `listLine`, Lexical converter). No new abstraction layer. | Pass |
| II. Stack-Native, Minimal Additions | `@payloadcms/plugin-mcp` is Payload's own package, kept on Payload's exact version. Its transitive dependencies (MCP SDK, `mcp-handler`, nested zod 3) are justified in the PR (R1). Reviewed with `inspecter-skill` before install. | Pass, with justification (Complexity Tracking) |
| III. Small, Reversible Changes | Behind `MCP_ENABLED` (off by default); migration adds a table and two enum values, down path documented (data-model). Delivered in stacked PRs (below). Undo: switch off, or revert. | Pass |
| IV. Working Software Over Ceremony | New access rules, hook, endpoint auth and data transformations get automated tests (R13), including a DB test for the read-only and exclusion guarantees. | Pass |
| V. Quality the User Feels | Admin screen bilingual (023 label test), loading/error states are Payload's; refusals are plain sentences; documentation for connecting an assistant. No change to published pages. | Pass |
| Architecture — Edge | Admin host keeps Cloudflare Access + Caddy check; new service token created by `access.sh` (code, not dashboard). | Pass |
| Secrets | Key shown once, stored encrypted + HMAC index; service token secret only in the owner's client config and `infra/cloudflare/secret.env` (git-crypt). `MCP_ENABLED` in `.env.example`. | Pass |

**Post-design re-check (after Phase 1)**: unchanged — the design added the
activity enum values and the label translations, both within existing
patterns. Pass.

## Project Structure

### Documentation (this feature)

```text
specs/025-mcp-read-access/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R13
├── data-model.md        # access key, activity types, read models
├── quickstart.md        # validation scenarios
├── contracts/
│   ├── mcp-tools.md     # endpoint, headers, errors, tools
│   └── access-keys.md   # admin screen, connect an assistant
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks (not yet)
```

### Source Code (repository root)

```text
apps/cms/
├── package.json                      # + @payloadcms/plugin-mcp@3.92.1
├── src/
│   ├── payload.config.ts             # mcpPlugin(...) + withMcpReadOnly(config)
│   ├── access/
│   │   ├── index.ts                  # secondFactorPassed accepts "mcp-api-key"
│   │   └── mcp.ts                    # NEW isMcpCaller, withMcpReadOnly (R2, R4)
│   ├── mcp/                          # NEW
│   │   ├── plugin.ts                 # plugin options: collections, tools, instructions, switch
│   │   ├── keys.ts                   # overrideApiKeyCollection: access, fields, labels, hooks
│   │   ├── auth.ts                   # overrideAuth: expiry, active, throttle, lastUsedAt (R6)
│   │   ├── text.ts                   # page HTML → Markdown outline (R7)
│   │   └── tools/
│   │       ├── pages.ts              # trefle_list_pages, trefle_get_page
│   │       ├── articles.ts           # trefle_list_articles, trefle_get_article
│   │       ├── figures.ts            # trefle_page_figures, trefle_page_figures_series
│   │       └── experiments.ts        # trefle_list_experiments
│   ├── i18n/en.ts, fr.ts             # key screen labels, refusal texts
│   └── migrations/2026xxxx_025_mcp_keys.ts
├── tests/
│   ├── mcp-access.test.ts            # guard + second factor (unit)
│   ├── mcp-auth.test.ts              # overrideAuth
│   ├── mcp-text.test.ts              # page outline, article Markdown
│   ├── mcp-tools.test.ts             # argument validation, shaping, role checks
│   └── db/mcp-figures.test.ts        # figures tool = Pages Stats totals (scratch tables)
packages/shared/src/domain.ts         # ACTIVITY_TYPES + mcp-key-created / mcp-key-revoked
infra/
├── .env.example                      # MCP_ENABLED
├── docker-compose.yml                # pass MCP_ENABLED to cms
├── cloudflare/access.sh              # + trefle-mcp service token
├── cloudflare/access/policies.json   # trefle-automation includes it
└── deploy/README.md (+ .fr.md)       # connect an assistant; enable in prod
apps/web/tests/e2e/mcp-keys.spec.ts   # admin e2e: create key → MCP call → revoke
```

**Structure Decision**: everything MCP-specific lives in `apps/cms/src/mcp/`
(read top to bottom: plugin options → keys → auth → tools), with the guard in
`access/` next to the rules it wraps. No change to `apps/web` code, `apps/edge`
or Caddy.

## Delivery (stacked PRs, one per step)

1. `025-mcp-1-guard` — inspect the plugin (`inspecter-skill`), install it
   disabled, `withMcpReadOnly`, second-factor change, activity types,
   migration, unit + DB tests. Ships nothing visible (switch off).
2. `025-mcp-2-keys` — key collection override, `overrideAuth`, switch, admin
   labels FR/EN; generic find tools.
3. `025-mcp-3-tools` — custom tools (pages, articles, figures, experiments),
   text extraction, server instructions.
4. `025-mcp-4-infra` — `MCP_ENABLED` wiring, `access.sh` service token, deploy
   README, e2e.

Release (tag) and the prod steps (`access.sh`, `MCP_ENABLED=1`) only on the
owner's call.

## Complexity Tracking

| Addition | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| `@payloadcms/plugin-mcp` and its MCP SDK / `mcp-handler` (72 packages, two `overrides`) | Payload has no MCP endpoint; MCP is the feature | Own server on the SDK: same SDK dependency plus our own key storage, lookup and transport (R1) |
| Backstop `beforeOperation` hook on every collection (layer 3) | Read-only must hold even if code passes `overrideAccess: true`; it is the condition for skipping the second factor | Access rules alone: bypassed by `overrideAccess: true` (R2) |
