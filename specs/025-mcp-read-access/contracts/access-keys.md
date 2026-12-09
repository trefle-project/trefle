# Contract: access keys in the admin (025, lot 1)

**Spec**: [../spec.md](../spec.md) US3 | **Data model**: [../data-model.md](../data-model.md)

## Where

Admin → Settings → « Clés d'accès IA » / « AI access keys » (collection
`payload-mcp-api-keys`). Visible to active administrators only, and only when
`MCP_ENABLED=1`.

## Create

1. Administrator clicks « Create new ».
2. Fields: member (any active member), label (required), description
   (optional), expiry (default today + 30 days, max + 90 days).
3. « Enable API key » generates the key; it is shown with a copy button.
   Help text: « Copy it now: it will not be shown again. »
4. Save → activity log `mcp-key-created`.

Refusals (field errors, translated FR/EN):

- expiry in the past or more than 90 days after creation;
- member inactive;
- an editor reaching the URL directly → Payload's « not allowed ».

## List

Columns: label, member, expiry, last used, created. Default sort: expiry
ascending. Expired keys stay listed (until deleted) with their expiry in the
past.

## Revoke

Delete the key (single or bulk) → activity log `mcp-key-revoked`. The next
call with it gets `401`.

## Edit

Label, description and the capability checkboxes may change; member and key
may not. Expiry may be shortened, or extended up to creation + 90 days.

## Connect an assistant (documented in quickstart and the deploy README)

Claude Code, one block per environment:

```bash
claude mcp add --transport http trefle-dev http://admin.trefle.localhost:3000/api/mcp \
  --header "Authorization: Bearer <key>"
```

```bash
claude mcp add --transport http trefle https://<CMS_HOSTNAME>/api/mcp \
  --header "Authorization: Bearer <key>" \
  --header "CF-Access-Client-Id: <trefle-mcp id>" \
  --header "CF-Access-Client-Secret: <trefle-mcp secret>"
```
