import { APIError, Forbidden, ValidationError, type Endpoint, type PayloadRequest } from "payload";

import { isAdminOrEditor } from "../access";
import { isMcpCaller } from "../access/mcp";
import { adminText } from "../i18n";
import { PendingConflict, RedirectExists, applyPending, discardPending } from "./pending";
import { PageNotExportable } from "./page-text-blocks";
import { isMcpEnabled } from "./switch";
import { refusalText } from "./tools/write-common";

/**
 * 026-mcp-draft-writes (T032, contracts/admin-windows-and-review.md) — a
 * member applies or discards an assistant's pending change, from its review
 * screen. Never an MCP caller (FR-016f), always a session past the second
 * factor. Applying runs as that member: their access to the item decides
 * (`overrideAccess: false` in `applyPending`), as for an edit in the admin.
 */

const humanSession = (req: PayloadRequest): boolean => Boolean(req.user) && !isMcpCaller(req.user) && isAdminOrEditor({ req } as never) === true;

const t = (req: PayloadRequest) => adminText(req.i18n?.language);

type Body = { confirm?: unknown };

async function readBody(req: PayloadRequest): Promise<Body> {
  try {
    return ((await req.json?.()) ?? {}) as Body;
  } catch {
    return {};
  }
}

const idParam = (req: PayloadRequest) => String((req.routeParams as { id?: unknown } | undefined)?.id ?? "");

function errorResponse(req: PayloadRequest, err: unknown): Response {
  if (err instanceof PendingConflict) return Response.json({ error: t(req)("assistant.errors.conflict"), conflicts: err.paths }, { status: 409 });
  if (err instanceof PageNotExportable) return Response.json({ error: t(req)("assistant.errors.notExportable") }, { status: 409 });
  if (err instanceof RedirectExists) return Response.json({ error: t(req)("assistant.errors.redirectExists", { from: err.from, to: err.to }) }, { status: 409 });
  if (err instanceof Forbidden) return Response.json({ error: t(req)("assistant.errors.notAllowed") }, { status: 403 });
  if (err instanceof ValidationError) return Response.json({ error: refusalText(err) }, { status: 400 });
  if (err instanceof APIError && err.status === 404) return Response.json({ error: t(req)("assistant.errors.changeNotFound") }, { status: 404 });
  if (err instanceof APIError && err.status === 409) return Response.json({ error: t(req)("assistant.errors.alreadyDecided") }, { status: 409 });
  if (err instanceof APIError && err.status < 500) return Response.json({ error: err.message }, { status: err.status });
  throw err;
}

/** POST /api/mcp-pending-changes/:id/apply — `{ confirm: [field paths] }`. */
export const applyPendingEndpoint: Endpoint = {
  path: "/:id/apply",
  method: "post",
  handler: async (req) => {
    if (!isMcpEnabled()) return new Response(null, { status: 404 });
    if (!humanSession(req)) return Response.json({ error: t(req)("assistant.errors.notAllowed") }, { status: 403 });
    const body = await readBody(req);
    const confirm = Array.isArray(body.confirm) ? body.confirm.filter((p): p is string => typeof p === "string") : [];
    try {
      const target = await applyPending(req, idParam(req), confirm);
      return Response.json({ ok: true, target });
    } catch (err) {
      return errorResponse(req, err);
    }
  },
};

/** POST /api/mcp-pending-changes/:id/discard */
export const discardPendingEndpoint: Endpoint = {
  path: "/:id/discard",
  method: "post",
  handler: async (req) => {
    if (!isMcpEnabled()) return new Response(null, { status: 404 });
    if (!humanSession(req)) return Response.json({ error: t(req)("assistant.errors.notAllowed") }, { status: 403 });
    try {
      await discardPending(req.payload, idParam(req), "member", (req.user as { id: number | string }).id);
      return Response.json({ ok: true });
    } catch (err) {
      return errorResponse(req, err);
    }
  },
};
