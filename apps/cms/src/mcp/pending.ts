import { APIError, type Payload, type PayloadRequest } from "payload";

import { MCP_PENDING_SLUG } from "./pending-constants";
import { writeActivity } from "../lib/activity";
import type { LastChange } from "./last-change";
import { readBlocks, pageDataWith, type PageDoc } from "./page-text-blocks";
import { TEXT_FIELD } from "./page-texts";
import { articleMarkdown } from "./text";

/**
 * 026-mcp-draft-writes (T024, research R6, FR-016 to FR-016f) — changes an
 * assistant proposes for a published page or article wait in
 * `mcp-pending-changes` until a member applies or discards them.
 *
 * `fields` maps a field path (`title`, `seo.metaTitle`, `body`…) to
 * `{ proposed, base }`: `base` is the item's value when that field first
 * entered the change (FR-016a: later writes merge into the same row and keep
 * it), so the review can say which fields a member changed since
 * (« Modifié depuis », FR-016d). Display-only paths (`bodyMarkdown`) help the
 * review and are not written back. A page's texts (PR 4) are
 * `text:<block path>` (`text:p0.3.1`, `text:form.submitLabel`), their value
 * the block's text in the inline notation (page-texts.ts); their base is
 * given by the tool, and the applier patches and re-exports the page.
 *
 * Reads of this collection run with `overrideAccess` and their own filter
 * (an MCP caller may not read it through the API); writes go through the MCP
 * guard (an assistant's merge) or are made after the member's own checks
 * (apply, discard).
 */

export type FieldChange = { proposed: unknown; base: unknown };
export type PendingFields = Record<string, FieldChange>;
export type TargetCollection = "pages" | "articles";

/** Paths shown at review and never written to the item. */
export const DISPLAY_ONLY: ReadonlySet<string> = new Set(["bodyMarkdown"]);

export type PendingRow = {
  id: number | string;
  kind: "update" | "create-redirect";
  state: "pending" | "applied" | "discarded";
  target?: { relationTo: TargetCollection; value: unknown } | null;
  domain?: unknown;
  fields: PendingFields;
  key?: unknown;
  member?: unknown;
};

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

export const idOf = (v: unknown): number | string | null => (v == null ? null : isObject(v) ? ((v.id as number | string | undefined) ?? null) : (v as number | string));

/** The value at a dotted path (`seo.metaTitle`). */
export function getPath(doc: unknown, path: string): unknown {
  let cur: unknown = doc;
  for (const part of path.split(".")) {
    if (!isObject(cur)) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** Nested data for `payload.update` from `{ path: value }`. */
export function nest(flat: Record<string, unknown>): Json {
  const out: Json = {};
  for (const [path, value] of Object.entries(flat)) {
    const parts = path.split(".");
    let cur = out;
    for (const part of parts.slice(0, -1)) cur = (cur[part] = isObject(cur[part]) ? cur[part] : {}) as Json;
    cur[parts[parts.length - 1]!] = value;
  }
  return out;
}

/** Comparable form: related documents by id, dates as instants, keys sorted, empty = null. */
function canonical(value: unknown): unknown {
  if (value === undefined || value === "") return null;
  if (Array.isArray(value)) return value.map(canonical);
  if (isObject(value)) {
    if ("id" in value && ("createdAt" in value || "updatedAt" in value)) return value.id; // a populated document
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])]));
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const t = Date.parse(value);
    if (!Number.isNaN(t)) return new Date(t).toISOString();
  }
  return value;
}

export const sameValue = (a: unknown, b: unknown) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

/** How a path's values are compared: an article body by its Markdown (node ids aside), the rest as values. */
const comparable = (path: string, value: unknown): unknown => (path === "body" ? articleMarkdown(value) : value);

export const isTextField = (path: string) => path.startsWith(TEXT_FIELD);
export const textPathOf = (field: string) => field.slice(TEXT_FIELD.length);

/**
 * Paths a member changed on the item since the assistant first wrote them
 * (FR-016d). Page texts are not compared here (`conflictsOf`).
 */
export function conflicts(fields: PendingFields, current: Json): string[] {
  return Object.entries(fields)
    .filter(([path]) => !DISPLAY_ONLY.has(path) && !isTextField(path))
    .filter(([path, change]) => !sameValue(comparable(path, getPath(current, path)), comparable(path, change.base)))
    .map(([path]) => path);
}

/**
 * The page's current text for each `text:` field (null: the block is gone,
 * its place on the page changed) — empty when there is none.
 */
export async function currentTexts(fields: PendingFields, current: Json): Promise<Record<string, string | null>> {
  const textFields = Object.keys(fields).filter(isTextField);
  if (!textFields.length) return {};
  const { blocks } = await readBlocks(current as PageDoc);
  const byPath = new Map(blocks.map((b) => [b.path, b.text]));
  return Object.fromEntries(textFields.map((f) => [f, byPath.get(textPathOf(f)) ?? null]));
}

/** `conflicts`, plus page texts whose block is gone or whose text changed since. */
export async function conflictsOf(fields: PendingFields, current: Json): Promise<{ conflicts: string[]; texts: Record<string, string | null> }> {
  const texts = await currentTexts(fields, current);
  const textConflicts = Object.entries(texts)
    .filter(([f, now]) => now === null || now !== fields[f]!.base)
    .map(([f]) => f);
  return { conflicts: [...conflicts(fields, current), ...textConflicts], texts };
}

/**
 * `fields` with `changes` merged in: new paths take the item's value as base
 * (or the one in `bases`: page texts), known paths keep theirs.
 */
export function mergeFields(existing: PendingFields, changes: Record<string, unknown>, current: Json, bases: Record<string, unknown> = {}): PendingFields {
  const out: PendingFields = { ...existing };
  for (const [path, proposed] of Object.entries(changes)) {
    const base = out[path]
      ? out[path]!.base
      : path in bases
        ? bases[path]
        : path === "bodyMarkdown"
          ? articleMarkdown(current.body)
          : (getPath(current, path) ?? null);
    out[path] = { proposed, base: isTextField(path) ? base : (canonical(base) ?? null) };
  }
  return out;
}

/** A pending redirect's addresses. */
export function redirectOf(row: Pick<PendingRow, "fields">): { from: string; to: string } {
  const value = (path: string) => {
    const v = row.fields[path] as unknown;
    return String((typeof v === "object" && v !== null ? (v as FieldChange).proposed : v) ?? "");
  };
  return { from: value("from"), to: value("to") };
}

const slugOf = (collection: TargetCollection) => (collection === "pages" ? "page" : "article");

/** The pending row of an item, if any (server-side read). */
export async function findPending(payload: Payload, collection: TargetCollection, id: number | string, req?: PayloadRequest): Promise<PendingRow | null> {
  const found = await payload.find({
    collection: MCP_PENDING_SLUG,
    where: { pendingKey: { equals: `${slugOf(collection)}:${id}` } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  });
  return (found.docs[0] as unknown as PendingRow | undefined) ?? null;
}

type McpUser = { id?: number | string; mcpKeyId?: unknown } | null | undefined;

/**
 * Merges an assistant's changes into the item's pending change (created on
 * first use). Runs as the MCP caller, through the guard: the request must
 * be marked by a write tool (`runWrite`). Returns the row id.
 */
export async function mergePending(
  req: PayloadRequest,
  target: { collection: TargetCollection; id: number | string; domain: unknown; current: Json },
  changes: Record<string, unknown>,
  bases: Record<string, unknown> = {},
): Promise<number | string> {
  const user = req.user as McpUser;
  const existing = await findPending(req.payload, target.collection, target.id);
  const fields = mergeFields(existing?.fields ?? {}, changes, target.current, bases);
  const common = { overrideAccess: false as const, user: req.user, req, depth: 0 };
  if (existing) {
    await req.payload.update({ collection: MCP_PENDING_SLUG, id: existing.id, data: { fields, key: idOf(user?.mcpKeyId) == null ? null : Number(idOf(user?.mcpKeyId)) }, ...common });
    return existing.id;
  }
  const row = await req.payload.create({
    collection: MCP_PENDING_SLUG,
    data: {
      kind: "update",
      target: { relationTo: target.collection, value: Number(target.id) },
      domain: idOf(target.domain) == null ? null : Number(idOf(target.domain)),
      fields,
      key: idOf(user?.mcpKeyId) == null ? null : Number(idOf(user?.mcpKeyId)),
      member: user?.id == null ? null : Number(user.id),
      state: "pending",
    },
    ...common,
  });
  return row.id;
}

/** The pending redirect with this `from` on this domain, if any (server-side read). */
export async function findPendingRedirect(payload: Payload, domain: number | string, from: string): Promise<PendingRow | null> {
  const found = await payload.find({
    collection: MCP_PENDING_SLUG,
    where: { pendingKey: { equals: `redirect:${domain}:${from}` } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
  });
  return (found.docs[0] as unknown as PendingRow | undefined) ?? null;
}

/**
 * A new redirect proposed by an assistant (T039): always a pending change of
 * its own, never merged (the tool refuses a `from` already live or pending).
 * Runs as the MCP caller, through the guard. Returns the row id.
 */
export async function proposeRedirect(req: PayloadRequest, redirect: { domain: number | string; from: string; to: string }): Promise<number | string> {
  const user = req.user as McpUser;
  const row = await req.payload.create({
    collection: MCP_PENDING_SLUG,
    data: {
      kind: "create-redirect",
      domain: Number(redirect.domain),
      fields: { from: { proposed: redirect.from, base: null }, to: { proposed: redirect.to, base: null } },
      key: idOf(user?.mcpKeyId) == null ? null : Number(idOf(user?.mcpKeyId)),
      member: user?.id == null ? null : Number(user.id),
      state: "pending",
    },
    overrideAccess: false,
    user: req.user,
    req,
    depth: 0,
  });
  return row.id;
}

// ------------------------------------------------------------ apply / discard

export class PendingConflict extends APIError {
  constructor(public readonly paths: string[]) {
    super("Some fields were changed in the admin since the assistant wrote them. Confirm them to apply anyway.", 409, { conflicts: paths });
  }
}

/**
 * How a pending change of each kind is written: `update` on its page or
 * article (page texts patched into the *current* page and re-exported),
 * `create-redirect` as a new redirect. `skipped`: page texts whose block is
 * gone (a confirmed conflict), not written.
 */
export type Applied = { collection: string; id: number | string; skipped?: string[] };
export type Applier = (req: PayloadRequest, row: PendingRow, current: Json) => Promise<Applied>;

const updateTarget: Applier = async (req, row, current) => {
  const collection = row.target!.relationTo; // kind update: required by the collection
  const id = idOf(row.target!.value)!;
  const entries = Object.entries(row.fields).filter(([path]) => !DISPLAY_ONLY.has(path));
  const data = nest(Object.fromEntries(entries.filter(([path]) => !isTextField(path)).map(([path, change]) => [path, change.proposed])));
  const texts = entries.filter(([path]) => isTextField(path));
  let skipped: string[] = [];
  if (texts.length) {
    const { blocks } = await readBlocks(current as PageDoc);
    const byPath = new Map(blocks.map((b) => [b.path, b]));
    const present = texts.filter(([f]) => byPath.has(textPathOf(f)));
    skipped = texts.filter(([f]) => !byPath.has(textPathOf(f))).map(([f]) => f);
    const patched = await pageDataWith(
      current as PageDoc,
      present.map(([f, change]) => ({ path: textPathOf(f), kind: byPath.get(textPathOf(f))!.kind, text: String(change.proposed ?? "") })),
    );
    Object.assign(data, patched.data);
    skipped.push(...patched.missing.map((p) => `${TEXT_FIELD}${p}`));
  }
  await req.payload.update({ collection, id, data, overrideAccess: false, user: req.user, req, depth: 0 });
  return skipped.length ? { collection, id, skipped } : { collection, id };
};

/** A live redirect already answers this `from` on the domain (made since the assistant proposed it). */
export class RedirectExists extends APIError {
  constructor(
    public readonly from: string,
    public readonly to: string,
  ) {
    super(`A redirect from ${from} already exists on this domain (to ${to}).`, 409, { from, to });
  }
}

/** The live redirect from `from` on `domain`, if any. */
export async function findLiveRedirect(payload: Payload, domain: number | string, from: string, req?: PayloadRequest) {
  const found = await payload.find({
    collection: "redirects",
    where: { and: [{ domain: { equals: domain } }, { from: { equals: from } }] },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  });
  return (found.docs[0] as unknown as { id: number; from: string; to: string } | undefined) ?? null;
}

const createRedirect: Applier = async (req, row) => {
  const domain = idOf(row.domain);
  const { from, to } = redirectOf(row);
  if (domain == null || !from || !to) throw new APIError("This redirect is incomplete.", 400);
  const live = await findLiveRedirect(req.payload, domain, from, req);
  if (live) throw new RedirectExists(live.from, live.to);
  const doc = await req.payload.create({
    collection: "redirects",
    data: { domain: Number(domain), from, to, source: "manual" },
    overrideAccess: false,
    user: req.user,
    req,
    depth: 0,
  });
  return { collection: "redirects", id: doc.id };
};

export const APPLIERS: Record<string, Applier> = { update: updateTarget, "create-redirect": createRedirect };

async function keyLabelOf(payload: Payload, key: unknown): Promise<string> {
  const id = idOf(key);
  if (id == null) return "";
  const doc = (await payload.findByID({ collection: "payload-mcp-api-keys", id, depth: 0, overrideAccess: true }).catch(() => null)) as { label?: string } | null;
  return doc?.label ?? "";
}

async function loadRow(payload: Payload, id: number | string, req?: PayloadRequest): Promise<PendingRow> {
  const row = (await payload.findByID({ collection: MCP_PENDING_SLUG, id, depth: 0, overrideAccess: true, req }).catch(() => null)) as PendingRow | null;
  if (!row) throw new APIError("Not found.", 404);
  return row;
}

async function loadTarget(payload: Payload, row: PendingRow): Promise<Json | null> {
  if (row.kind !== "update" || !row.target) return null;
  return (await payload
    .findByID({ collection: row.target.relationTo, id: idOf(row.target.value)!, depth: 0, overrideAccess: true })
    .catch(() => null)) as Json | null;
}

/** The pending row, its item's conflicts and current page texts, for the review screen. */
export async function reviewOf(
  payload: Payload,
  id: number | string,
): Promise<{ row: PendingRow; current: Json | null; conflicts: string[]; texts: Record<string, string | null> }> {
  const row = await loadRow(payload, id);
  const current = await loadTarget(payload, row);
  if (!current) return { row, current, conflicts: [], texts: {} };
  const found = await conflictsOf(row.fields, current);
  return { row, current, conflicts: row.state === "pending" ? found.conflicts : [], texts: found.texts };
}

/**
 * Applies a pending change as the member (`req.user`, never an MCP caller —
 * the endpoint checks): their own access rules decide (`overrideAccess:
 * false`), the item's usual hooks run. 409 when it is no longer pending or
 * a conflicting field is not in `confirm`.
 */
export async function applyPending(req: PayloadRequest, id: number | string, confirm: string[], now = new Date()) {
  const row = await loadRow(req.payload, id);
  if (row.state !== "pending") throw new APIError("This change was already applied or discarded.", 409);
  const current = await loadTarget(req.payload, row);
  if (row.kind === "update" && !current) throw new APIError("The item no longer exists.", 409);
  const found = current ? (await conflictsOf(row.fields, current)).conflicts : [];
  const unconfirmed = found.filter((p) => !confirm.includes(p));
  if (unconfirmed.length) throw new PendingConflict(unconfirmed);

  const applier = APPLIERS[row.kind];
  if (!applier) throw new APIError("This kind of change cannot be applied.", 400);
  const keyLabel = await keyLabelOf(req.payload, row.key);
  const ctx = req.context as { mcpApply?: boolean; mcpLastChange?: LastChange };
  ctx.mcpApply = true;
  ctx.mcpLastChange = { keyLabel, at: now.toISOString() };
  let result: Applied;
  try {
    result = await applier(req, row, current ?? {});
  } finally {
    delete ctx.mcpApply;
    delete ctx.mcpLastChange;
  }

  await req.payload.update({
    collection: MCP_PENDING_SLUG,
    id: row.id,
    data: { state: "applied", decidedBy: Number((req.user as McpUser)?.id) || null, decidedAt: now.toISOString() },
    overrideAccess: true,
    depth: 0,
  });
  await writeActivity(req.payload, {
    type: "mcp-change-applied",
    actor: (req.user as McpUser)?.id ?? null,
    targetType: row.kind === "update" ? slugOf(row.target!.relationTo) : "redirect",
    targetId: String(result.id),
    meta: {
      pendingId: row.id,
      keyLabel,
      fields: Object.keys(row.fields).filter((p) => !DISPLAY_ONLY.has(p)),
      confirmedConflicts: found,
      ...(result.skipped ? { skipped: result.skipped } : {}),
    },
  });
  return result;
}

export type DiscardReason = "member" | "target-unpublished" | "target-deleted";

/**
 * Discards a pending change (by a member, or because its item left the
 * site). From a hook of that item, pass its `req`: the row references the
 * item, and a second transaction would wait for the item's own (deadlock).
 */
export async function discardPending(
  payload: Payload,
  id: number | string,
  reason: DiscardReason,
  decidedBy: number | string | null = null,
  now = new Date(),
  req?: PayloadRequest,
) {
  const row = await loadRow(payload, id, req);
  if (row.state !== "pending") throw new APIError("This change was already applied or discarded.", 409);
  await payload.update({
    collection: MCP_PENDING_SLUG,
    id: row.id,
    data: { state: "discarded", discardReason: reason, decidedBy: decidedBy == null ? null : Number(decidedBy), decidedAt: now.toISOString() },
    overrideAccess: true,
    depth: 0,
    req,
  });
  await writeActivity(payload, {
    type: "mcp-change-discarded",
    actor: decidedBy,
    targetType: row.kind === "update" && row.target ? slugOf(row.target.relationTo) : "redirect",
    targetId: row.kind === "update" && row.target ? String(idOf(row.target.value)) : undefined,
    meta: { pendingId: row.id, reason },
  });
}

