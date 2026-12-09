# Contract: admin — write windows and pending changes (lot 2)

Both screens exist only when `MCP_ENABLED=1`. Labels FR/EN (023 label test).

## « Accès assistant » / « Assistant access » — `/admin/collections/mcp-write-windows`

Every active member (admin or editor) sees:

- **My keys**: for each of the member's own unrevoked, unexpired keys: name,
  expiry, and either « Fenêtre ouverte jusqu'à 18:40 — 12 / 200 écritures »
  with « Fermer », or « Lecture seule » with « Ouvrir une fenêtre ».
- **Open dialog**: duration (1 h · 4 h · 8 h, default 8 h), the current
  second-factor code (6 digits), « Ouvrir ». Errors: wrong code, code already
  used, too many attempts (account locked — same lock as sign-in).
- Administrators also see **Open windows** of all members (member, key, end,
  writes) with « Fermer ».

A member with no key sees « Aucune clé. Un administrateur peut vous en créer
une. »

### Endpoints

| Method / path | Body | Who | Result |
|---|---|---|---|
| `POST /api/mcp-write-windows/open` | `{ key, code, hours }` | active member, session past TOTP, own key, not an MCP caller | `201 { id, endsAt }`; `400` bad input; `403` not own key or not allowed; `401` wrong/used code; `423` locked; `404` MCP off |
| `POST /api/mcp-write-windows/:id/close` | — | the window's member, or an admin | `200`; `403` otherwise |

## Pending changes — `/admin/collections/mcp-pending-changes`

- **Menu**: the entry shows the number of pending changes (FR-016b), e.g.
  « Modifications de l'assistant (3) ».
- **List**: default filter `state = pending`; columns: item (title, link),
  kind (page · article · redirection), fields, member, key, updated.
- **Review (edit view)**: per field, current value and proposed value; long
  texts (article body as Markdown, page text blocks) as a word diff. Fields
  changed in the admin since the assistant wrote them are flagged
  « Modifié depuis » and need a tick before « Appliquer » is enabled
  (FR-016d). Buttons: « Appliquer » (goes live if the item is published),
  « Rejeter ».

### Endpoints

| Method / path | Body | Who | Result |
|---|---|---|---|
| `POST /api/mcp-pending-changes/:id/apply` | `{ confirm: [field paths] }` | a member allowed to edit the target (redirects: admin or editor), session past TOTP, not an MCP caller | `200 { target }`; `409 { conflicts: [paths] }` if a conflicting field is not in `confirm`; `409` if no longer pending; validation errors as `400` |
| `POST /api/mcp-pending-changes/:id/discard` | — | same | `200` |

## On pages and articles (sidebar)

- « Modification de l'assistant en attente — Voir » when a pending change
  exists for the item.
- « Dernière modification par l'assistant (Claude Code — MacBook), 8 déc.
  14:02 » from `mcpLastChange`.
