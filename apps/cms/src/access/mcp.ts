import {
  APIError,
  type Access,
  type CollectionBeforeOperationHook,
  type GlobalBeforeOperationHook,
  type PayloadRequest,
  type SanitizedConfig,
} from "payload";

import { findOpenWindow, noWindowMessage } from "../mcp/window";

/**
 * 025-mcp-read-access (research R2, R4) — what a member's AI assistant may do
 * through an MCP access key: read the collections below with the member's
 * rights, and nothing else, ever.
 *
 * The owner decided on 2026-12-05 that keys read without the second factor
 * (research R3); that holds only because this module makes every write
 * impossible, in two layers applied to the built config:
 *  - access: for an MCP caller, every collection and global operation other
 *    than `read` is `false`, and `read` is `false` outside the allow-list;
 *  - backstop: a `beforeOperation` hook refuses any non-read operation by an
 *    MCP caller, even one run with `overrideAccess: true`.
 * The tools themselves only read (layer 1, `src/mcp/`).
 *
 * An allow-list, not a list of exclusions: a collection added later —
 * Payload's own included — stays closed until someone opens it here.
 * Leads, consent records, data-subject requests, members, the activity log,
 * raw A/B events, imports, settings: never readable (FR-017).
 *
 * 026-mcp-draft-writes (research R2) — the one exception: an assistant may
 * prepare drafts while its member has opened a write window with their
 * second-factor code. A non-read operation by an MCP caller passes only when
 * the collection and operation are in `MCP_WRITABLE`, a write tool marked the
 * request (`req.context.mcpWrite`), and the key has an open window; on pages
 * and articles the backstop also checks the request's own data
 * (`checkDraftWrite`): drafts only, never a status change, only the fields
 * the write tools send. Deleting, globals and every other collection stay
 * closed.
 */

/** The plugin's access-key collection. */
export const MCP_KEYS_SLUG = "payload-mcp-api-keys";

/** Collections an MCP caller may read (with its member's rights). No global. */
export const MCP_READABLE_COLLECTIONS: ReadonlySet<string> = new Set([
  "pages",
  "articles",
  "categories",
  "domains",
  "redirects",
  "languages",
  "fonts",
  "opt-in-emails",
  "media",
  "experiments",
]);

/** Operations that only read. Anything else is refused to an MCP caller. */
const READ_OPERATIONS: ReadonlySet<string> = new Set(["read", "count", "readDistinct"]);

export const READ_ONLY_MESSAGE = "This access is read-only.";
export const HUMAN_ONLY_MESSAGE = "Publishing and deleting are done by a member in the admin.";

/** What an MCP caller may write, inside a write window, through a write tool (research R2). */
export const MCP_WRITABLE: Readonly<Record<string, ReadonlySet<string>>> = {
  articles: new Set(["create", "update"]),
  pages: new Set(["update"]),
  "mcp-pending-changes": new Set(["create", "update"]),
};

type WriteCtx = { mcpWrite?: unknown };

/** The operation is one a write tool may run now: allow-listed, marked, window open. */
async function mayWrite(slug: string, operation: string, req: PayloadRequest): Promise<"yes" | "no" | "no-window"> {
  if (!MCP_WRITABLE[slug]?.has(operation)) return "no";
  if (!(req.context as WriteCtx | undefined)?.mcpWrite) return "no";
  return (await findOpenWindow(req)) ? "yes" : "no-window";
}

type Caller = { mcpKeyId?: unknown; _strategy?: unknown; collection?: unknown } | null | undefined;

/**
 * A request made through an MCP access key. `src/mcp/auth.ts` marks the
 * member it authenticates with `mcpKeyId` (and `_strategy: "api-key"`, so the
 * second-factor layers let reads through). The plugin's own mark and a key
 * document acting as a user count too, so a missing override fails closed.
 */
export const isMcpCaller = (user: unknown): boolean => {
  const u = user as Caller;
  return Boolean(u) && (u?.mcpKeyId != null || u?._strategy === "mcp-api-key" || u?.collection === MCP_KEYS_SLUG);
};

type AccessArgs = { req: PayloadRequest };
type AccessMap = Record<string, unknown>;

/** Payload's default when an operation has no access function. */
const payloadDefault: Access = ({ req }) => Boolean(req.user);

/** For an MCP caller: refused, unless a write tool may run this operation now (then the member's own rule). */
const closedToMcp =
  (fn: Access, slug: string | null, op: string): Access =>
  async (args) => {
    const { req } = args as AccessArgs;
    if (!isMcpCaller(req.user)) return fn(args);
    if (slug && (await mayWrite(slug, op, req)) === "yes") return fn(args);
    return false;
  };

function guardAccess(access: AccessMap | undefined, required: string[], readable: boolean, slug: string | null): AccessMap {
  const out: AccessMap = { ...access };
  for (const op of new Set([...required, ...Object.keys(out)])) {
    const fn = out[op];
    if (fn !== undefined && typeof fn !== "function") continue;
    if (op === "read" && readable) continue;
    out[op] = closedToMcp((fn as Access | undefined) ?? payloadDefault, slug, op);
  }
  return out;
}

// ------------------------------------------------------------ draft backstop

/** Fields a write tool may send, per collection (contracts/mcp-write-tools.md). Groups list their sub-fields. */
const DRAFT_FIELDS: Record<string, Record<string, true | readonly string[]>> = {
  articles: {
    title: true, body: true, excerpt: true, category: true, publishedAt: true, authorName: true,
    language: true, featuredImage: true, slug: true, status: true, domain: true,
    seo: ["metaTitle", "metaDescription"],
  },
  pages: {
    seo: ["metaTitle", "metaDescription", "ogImage"],
    builder: ["projectData", "html", "css"],
    form: ["fields", "submitLabel"],
  },
};

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/** A page form with its labels removed: what must not change when only labels do. */
const formShape = (form: unknown): string => {
  if (!isObject(form)) return JSON.stringify(form ?? null);
  const fields = Array.isArray(form.fields) ? form.fields.map((f) => (isObject(f) ? { ...f, label: null } : f)) : form.fields;
  return JSON.stringify({ ...form, fields, submitLabel: null });
};

/**
 * Checks what an MCP caller sends to `pages` or `articles` (research R2):
 * only the fields of `DRAFT_FIELDS`; a status other than draft is refused;
 * `domain` only on create; an update only of a single draft document (by id);
 * a page's form only its labels. Throws an `APIError`; returns when allowed.
 */
export async function checkDraftWrite(slug: string, operation: string, args: { id?: unknown; data?: unknown; where?: unknown }, req: PayloadRequest): Promise<void> {
  const allowed = DRAFT_FIELDS[slug];
  if (!allowed) return;
  const data = (isObject(args.data) ? args.data : {}) as Json;
  if (data.status !== undefined && data.status !== "draft") throw new APIError(HUMAN_ONLY_MESSAGE, 403);
  for (const [name, value] of Object.entries(data)) {
    if (name === "mcpLastChange") continue; // computed by its own hook, never taken from the body
    const rule = allowed[name];
    if (!rule) throw new APIError(READ_ONLY_MESSAGE, 403);
    if (name === "domain" && operation !== "create") throw new APIError(READ_ONLY_MESSAGE, 403);
    if (Array.isArray(rule) && isObject(value) && Object.keys(value).some((k) => !rule.includes(k))) throw new APIError(READ_ONLY_MESSAGE, 403);
  }
  if (operation === "create") return;
  if (args.id == null) throw new APIError(READ_ONLY_MESSAGE, 403); // no update of many documents at once
  const current = (await req.payload.findByID({ collection: slug as "pages", id: args.id as string, depth: 0, overrideAccess: true })) as unknown as Json;
  if (current.status !== "draft") throw new APIError(HUMAN_ONLY_MESSAGE, 403);
  if (slug === "pages" && data.form !== undefined) {
    const next = { ...(isObject(current.form) ? current.form : {}), ...(isObject(data.form) ? data.form : {}) };
    if (formShape(next) !== formShape(current.form)) throw new APIError(READ_ONLY_MESSAGE, 403);
  }
}

/**
 * The backstop. Synchronous refusal for everything outside `MCP_WRITABLE`
 * (lot 1's guarantee, unchanged); only an allow-listed operation marked by a
 * write tool waits for the window lookup and the draft check.
 */
function refuseWrites(slug: string | null, operation: string, args: { id?: unknown; data?: unknown }, req: PayloadRequest): void | Promise<void> {
  if (!isMcpCaller(req.user) || READ_OPERATIONS.has(operation)) return;
  const marked = Boolean((req.context as WriteCtx | undefined)?.mcpWrite);
  if (!slug || !MCP_WRITABLE[slug]?.has(operation) || !marked) {
    throw new APIError(READ_ONLY_MESSAGE, 403);
  }
  return (async () => {
    if ((await mayWrite(slug, operation, req)) !== "yes") throw new APIError(noWindowMessage(), 403);
    await checkDraftWrite(slug, operation, args, req);
  })();
}

const collectionBackstop =
  (slug: string): CollectionBeforeOperationHook =>
  ({ args, operation, req }) =>
    // Nothing returned: Payload keeps its own arguments.
    refuseWrites(slug, operation, (args ?? {}) as { id?: unknown; data?: unknown }, req);
const globalBackstop: GlobalBeforeOperationHook = ({ operation, req }) => refuseWrites(null, operation, {}, req);

/**
 * Applies both layers to every collection and global of the built config
 * (so Payload's internal collections are covered too). Returns the same
 * config object.
 */
export function withMcpReadOnly(config: SanitizedConfig): SanitizedConfig {
  for (const collection of config.collections) {
    const readable = MCP_READABLE_COLLECTIONS.has(collection.slug);
    collection.access = guardAccess(
      collection.access as AccessMap,
      ["create", "read", "update", "delete"],
      readable,
      collection.slug,
    ) as typeof collection.access;
    collection.hooks = {
      ...collection.hooks,
      beforeOperation: [collectionBackstop(collection.slug), ...(collection.hooks?.beforeOperation ?? [])],
    };
  }
  for (const global of config.globals) {
    global.access = guardAccess(global.access as AccessMap, ["read", "update"], false, null) as typeof global.access;
    global.hooks = {
      ...global.hooks,
      beforeOperation: [globalBackstop, ...(global.hooks?.beforeOperation ?? [])],
    };
  }
  return config;
}
