import { vi } from "vitest";

/**
 * 024-blog — a tiny in-memory stand-in for Payload's local API, enough for
 * the blog hooks and the WordPress import job: find/findByID/count/create/
 * update/delete with `equals`, `not_equals`, `contains`, `in`, `and`, and
 * dotted keys (`origin.externalId`).
 */
export type Doc = Record<string, unknown> & { id: number };
type Where = Record<string, unknown>;

const get = (doc: Record<string, unknown>, key: string): unknown =>
  key.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), doc);

export function matches(doc: Doc, where: Where | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, cond]) => {
    if (key === "and") return (cond as Where[]).every((w) => matches(doc, w));
    const c = cond as Record<string, unknown>;
    const raw = get(doc, key);
    const v = raw && typeof raw === "object" ? (raw as { id?: unknown }).id : raw;
    if ("equals" in c) return String(v) === String(c.equals);
    if ("not_equals" in c) return String(v) !== String(c.not_equals);
    if ("contains" in c) return typeof v === "string" && v.includes(String(c.contains));
    if ("in" in c) return (c.in as unknown[]).map(String).includes(String(v));
    throw new Error(`operator not faked: ${JSON.stringify(c)}`);
  });
}

type Hooks = Record<string, { beforeChange?: (args: { data: Record<string, unknown>; originalDoc?: Doc }) => Promise<Record<string, unknown>> | Record<string, unknown> }>;

export function fakePayload(seed: Record<string, Doc[]>, hooks: Hooks = {}) {
  const db: Record<string, Doc[]> = structuredClone(seed);
  let next = 1000;
  const col = (c: string) => (db[c] ??= []);
  const api = {
    db,
    config: {},
    find: vi.fn(async ({ collection, where, limit }: { collection: string; where?: Where; limit?: number }) => {
      const docs = col(collection).filter((d) => matches(d, where));
      return { docs: limit ? docs.slice(0, limit) : docs, totalDocs: docs.length };
    }),
    findByID: vi.fn(async ({ collection, id }: { collection: string; id: unknown }) => {
      const doc = col(collection).find((d) => String(d.id) === String(id));
      if (!doc) throw new Error(`${collection} ${String(id)} not found`);
      return doc;
    }),
    count: vi.fn(async ({ collection, where }: { collection: string; where?: Where }) => ({ totalDocs: col(collection).filter((d) => matches(d, where)).length })),
    create: vi.fn(async ({ collection, data, file }: { collection: string; data: Record<string, unknown>; file?: { name: string; mimetype: string } }) => {
      const out = hooks[collection]?.beforeChange ? await hooks[collection]!.beforeChange!({ data: { ...data } }) : data;
      const doc: Doc = { id: next++, ...out, ...(file ? { filename: file.name, mimeType: file.mimetype, url: `/media/${file.name}` } : {}) };
      col(collection).push(doc);
      return doc;
    }),
    update: vi.fn(async ({ collection, id, where, data }: { collection: string; id?: unknown; where?: Where; data: Record<string, unknown> }) => {
      const docs = col(collection).filter((d) => (id != null ? String(d.id) === String(id) : matches(d, where)));
      for (const d of docs) Object.assign(d, data);
      return id != null ? docs[0] : { docs };
    }),
    delete: vi.fn(async ({ collection, where }: { collection: string; where?: Where }) => {
      db[collection] = col(collection).filter((d) => !matches(d, where));
      return {};
    }),
  };
  return api;
}
