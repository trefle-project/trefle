# Data Model: Read-only MCP access (025, lot 1)

**Spec**: [spec.md](spec.md) | **Research**: [research.md](research.md)

One new collection, provided by `@payloadcms/plugin-mcp` and adapted by
`overrideApiKeyCollection` (research R5). No change to existing collections.

## Access key — collection `payload-mcp-api-keys`

| Field | Type | Origin | Rules |
|---|---|---|---|
| `user` | relationship → `users` | plugin | Required. Set by the administrator at creation (any active member); never changed afterwards. |
| `label` | text | plugin | Required in Trefle (« Claude Code — MacBook »). Title of the document. |
| `description` | text | plugin | Optional purpose. |
| `enableAPIKey`, `apiKey`, `apiKeyIndex` | Payload API-key fields | Payload (`auth.useAPIKey`) | Generated in the admin, shown once. `apiKey` encrypted with `PAYLOAD_SECRET`, never readable (`read: () => false`); `apiKeyIndex` = HMAC-SHA256, used for the lookup. |
| `expiresAt` | date | **Trefle** | Required. Default creation + 30 days. Validation: after now, at most creation + 90 days (FR-004). |
| `lastUsedAt` | date | **Trefle** | Read-only. Set by `overrideAuth` at most once every 5 minutes. |
| `<collection>.find` checkboxes | group of checkbox | plugin | One per enabled collection (domains, redirects, languages, categories, fonts, opt-in-emails, media). Default **on** in Trefle. |
| `payload-mcp-tool.<tool>` checkboxes | group of checkbox | plugin | One per custom tool. Default on. |
| `createdAt`, `updatedAt` | dates | Payload | — |

**Access**: create / read / update / delete → active administrator only;
any MCP caller → refused (research R2). Hidden from editors' navigation and
when `MCP_ENABLED` is off.

**Lifecycle**:

```text
created (admin) ──► valid ──► expired (expiresAt passed)   → refused
                      │
                      ├──► member deactivated or deleted   → refused
                      │
                      └──► deleted (= revoked, admin)       → refused, row gone
```

Every refusal gives the same `401` (FR-006).

**Activity log** (`writeActivity`, existing `activity-log` collection):

| Type | When | `actor` | `targetType` / `targetId` | `meta` |
|---|---|---|---|---|
| `mcp-key-created` | after create | administrator | `payload-mcp-api-keys` / key id | `{ memberId, role, expiresAt }` |
| `mcp-key-revoked` | after delete | administrator | `payload-mcp-api-keys` / key id | `{ memberId, role }` |

The two types are added to `ACTIVITY_TYPES` (`packages/shared/src/domain.ts`)
and to the `activity-log.type` select (a Postgres enum: the migration below
adds the two values). The key's label is free text and may hold a name: it
is **not** copied to the log, whose rule is « never PII »; ids only.

No entry per call (volume); `lastUsedAt` shows use.

## Migration

`npm --workspace @trefle/cms run payload:migrate:create` after the plugin and
the override are in place: creates the key table, its capability columns,
and the relationship to `users`, and adds `mcp-key-created` /
`mcp-key-revoked` to the activity type enum. Down path: drop the table and the
`payload_mcp_api_keys_id` columns Payload adds to `payload_locked_documents_rels`
and `payload_preferences_rels`; the two enum values stay (unused values are
harmless; Postgres cannot drop an enum value without recreating the type).

**Schema follows the tool list**: each collection enabled in the plugin and
each custom tool adds a checkbox column to the key table. Adding or removing
one later (lot 2) needs a migration; expand → contract applies (Principle III).

## Read models returned to the assistant

Not stored: shapes built by the tools. See
[contracts/mcp-tools.md](contracts/mcp-tools.md).

- **PageSummary**: id, title, domain host, path, public URL, status, type,
  language code, A/B variant of (id or null), publishedAt, updatedAt.
- **PageDetail**: PageSummary + text (Markdown outline, research R7),
  truncated flag, SEO (meta title, meta description, OG image URL),
  confirmation page (id, path), opt-in e-mail (id, name).
- **ArticleSummary**: id, title, domain host, path, status, category names,
  language, excerpt, publishedAt, updatedAt.
- **ArticleDetail**: ArticleSummary + body (Markdown), truncated flag, SEO,
  featured image URL, author name, archived comments count.
- **PageFigures**: page id, title, domain, status, views, submissions,
  conversion rate (null when no view); plus period, time zone, day basis.
- **FigureSeries**: page id (or deleted pages), step, time zone, points
  `{ t, views, submissions }`.
- **ExperimentSummary**: id, name, control page, variant pages, status,
  startedAt, endedAt, winner, verdict line, per-arm visitors / leads /
  probability to beat control, analysis refreshed at.
