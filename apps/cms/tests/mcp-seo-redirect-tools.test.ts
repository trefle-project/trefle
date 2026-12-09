import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 026-mcp-draft-writes (T038, T041, contracts/mcp-write-tools.md) —
 * `trefle_set_seo` (limits, warnings, draft vs pending for pages and
 * articles, no share image on an article) and `trefle_add_redirect`
 * (validation, a `from` already live or pending refused and named, always a
 * pending change). The window module is stubbed (its own tests cover it).
 */
const w = vi.hoisted(() => ({
  window: null as null | { id: number; key: number; member: number; endsAt: string; writes: number },
}));
vi.mock("../src/mcp/window", () => ({
  findOpenWindow: async () => w.window,
  countWrite: async () => ({ writes: 1, cap: 200 }),
  closeWindows: async () => 1,
  lastClosedOnCap: async () => false,
  noWindowMessage: () => "Writing needs a write window. Open…",
  adminUrl: (p: string) => `https://cms.example${p}`,
}));
vi.mock("../src/mcp/markdown", () => ({ MARKDOWN_MAX: 200_000, markdownToArticleBody: async () => ({ body: null, dropped: [] }) }));

import { addRedirect } from "../src/mcp/tools/redirects";
import { setSeo } from "../src/mcp/tools/seo";

type Call = { collection: string; id?: unknown; data?: Record<string, unknown>; overrideAccess?: boolean; user?: unknown; where?: unknown };

const member = { id: 2, role: "editor", isActive: true, collection: "users", _strategy: "api-key", mcpKeyId: 7 };
let calls: { create: Call[]; update: Call[]; activity: Record<string, unknown>[] };
let docs: Record<string, Record<number, Record<string, unknown>>>;
let liveRedirects: Record<string, unknown>[];
let pendingRows: Record<string, unknown>[];

function makeReq() {
  const req: Record<string, unknown> = { user: member, context: {} };
  req.payload = {
    config: {},
    logger: { warn: () => {} },
    findByID: async ({ collection }: Call) => (collection === "payload-mcp-api-keys" ? { id: 7, label: "Claude Code" } : null),
    find: async ({ collection, where }: Call) => {
      const id = (where as { id?: { equals?: number } } | undefined)?.id?.equals;
      if (collection === "redirects") return { docs: liveRedirects };
      if (collection === "mcp-pending-changes") {
        const key = (where as { pendingKey?: { equals?: string } }).pendingKey?.equals;
        return { docs: pendingRows.filter((r) => r.pendingKey === key) };
      }
      const doc = id != null ? docs[collection]?.[id] : undefined;
      return { docs: doc ? [doc] : [] };
    },
    create: async (args: Call) => {
      if (args.collection === "activity-log") {
        calls.activity.push(args.data!);
        return { id: 1 };
      }
      calls.create.push(args);
      return { id: 500, ...args.data };
    },
    update: async (args: Call) => {
      calls.update.push(args);
      return { id: args.id };
    },
  };
  return req as never;
}

const text = (r: unknown) => (r as { content: { text: string }[] }).content[0]!.text;
const answer = (r: unknown) => JSON.parse(text(r)) as Record<string, unknown>;
const isError = (r: unknown) => (r as { isError?: boolean }).isError === true;

beforeEach(() => {
  w.window = { id: 40, key: 7, member: 2, endsAt: "2026-12-09T20:00:00.000Z", writes: 0 };
  calls = { create: [], update: [], activity: [] };
  docs = {
    pages: { 20: { id: 20, status: "draft", domain: 1, seo: {} }, 21: { id: 21, status: "published", domain: 1, seo: { metaTitle: "Ancien", ogImage: 8 } } },
    articles: { 12: { id: 12, status: "draft", domain: 1 }, 13: { id: 13, status: "published", domain: 1, seo: { metaDescription: "Avant" } } },
    media: { 9: { id: 9 } },
    domains: { 1: { id: 1 } },
  };
  liveRedirects = [];
  pendingRows = [];
});

describe("trefle_set_seo", () => {
  it("a draft page is saved at once (seo only), with a warning past 160 characters", async () => {
    const r = await setSeo({ target: { type: "page", id: 20 }, metaTitle: "Titre", metaDescription: "d".repeat(300), ogImage: 9 }, makeReq());
    expect(isError(r), text(r)).toBe(false);
    expect(calls.update[0]).toMatchObject({ collection: "pages", id: 20, overrideAccess: false, user: member, data: { seo: { metaTitle: "Titre", metaDescription: "d".repeat(300), ogImage: 9 } } });
    expect(Object.keys(calls.update[0]!.data!)).toEqual(["seo"]);
    expect(answer(r)).toMatchObject({ saved: "draft", type: "page", id: 20, adminUrl: "https://cms.example/admin/collections/pages/20" });
    expect((answer(r).warnings as string[]).join(" ")).toMatch(/300 characters/);
    expect(calls.activity[0]).toMatchObject({ meta: { tool: "trefle_set_seo", fields: ["seo.metaTitle", "seo.metaDescription", "seo.ogImage"], pending: false } });
  });

  it("a published page or article: pending change with each field's base", async () => {
    const page = await setSeo({ target: { type: "page", id: 21 }, metaTitle: "Nouveau", ogImage: null }, makeReq());
    expect(answer(page)).toMatchObject({ saved: "pending", type: "page", id: 21, pendingId: 500 });
    expect(calls.update).toEqual([]);
    expect(calls.create[0]).toMatchObject({
      collection: "mcp-pending-changes",
      data: { kind: "update", target: { relationTo: "pages", value: 21 }, fields: { "seo.metaTitle": { proposed: "Nouveau", base: "Ancien" }, "seo.ogImage": { proposed: null, base: 8 } } },
    });

    const article = await setSeo({ target: { type: "article", id: 13 }, metaDescription: "Après" }, makeReq());
    expect(answer(article)).toMatchObject({ saved: "pending", type: "article", id: 13 });
    expect(calls.create[1]!.data!.fields).toEqual({ "seo.metaDescription": { proposed: "Après", base: "Avant" } });
  });

  it("a draft article is saved at once", async () => {
    const r = await setSeo({ target: { type: "article", id: 12 }, metaTitle: "t".repeat(61) }, makeReq());
    expect(calls.update[0]).toMatchObject({ collection: "articles", id: 12, data: { seo: { metaTitle: "t".repeat(61) } } });
    expect((answer(r).warnings as string[])[0]).toMatch(/61 characters/);
  });

  it("refuses: over the limits, a share image on an article, nothing to change, unknown item or media, no window", async () => {
    const refused = [
      { target: { type: "page", id: 20 }, metaTitle: "x".repeat(201) },
      { target: { type: "page", id: 20 }, metaDescription: "x".repeat(501) },
      { target: { type: "article", id: 12 }, ogImage: 9 },
      { target: { type: "page", id: 20 } },
      { target: { type: "page", id: 99 }, metaTitle: "x" },
      { target: { type: "page", id: 20 }, ogImage: 77 },
      { target: { type: "domain", id: 1 }, metaTitle: "x" },
    ];
    for (const args of refused) expect(isError(await setSeo(args, makeReq())), JSON.stringify(args).slice(0, 90)).toBe(true);
    w.window = null;
    expect(text(await setSeo({ target: { type: "page", id: 20 }, metaTitle: "x" }, makeReq()))).toMatch(/^Writing needs a write window/);
    expect(calls.update).toEqual([]);
    expect(calls.create).toEqual([]);
  });
});

describe("trefle_add_redirect", () => {
  it("always a pending change of its own, never a live redirect", async () => {
    const r = await addRedirect({ domain: 1, from: "/?p=123", to: "/2012/03/un-article" }, makeReq());
    expect(isError(r), text(r)).toBe(false);
    expect(calls.create.map((c) => c.collection)).toEqual(["mcp-pending-changes"]);
    expect(calls.create[0]).toMatchObject({
      overrideAccess: false,
      data: { kind: "create-redirect", domain: 1, key: 7, member: 2, state: "pending", fields: { from: { proposed: "/?p=123", base: null }, to: { proposed: "/2012/03/un-article", base: null } } },
    });
    expect(answer(r)).toMatchObject({ saved: "pending", type: "redirect", pendingId: 500, redirect: { domain: 1, from: "/?p=123", to: "/2012/03/un-article" } });
    expect(answer(r)).not.toHaveProperty("id");
    expect(calls.activity[0]).toMatchObject({ targetType: "redirect", meta: { tool: "trefle_add_redirect", pending: true, pendingId: 500 } });
  });

  it("refuses the admin's invalid addresses, and from = to", async () => {
    for (const args of [
      { domain: 1, from: "ancien", to: "/n" },
      { domain: 1, from: "/a b", to: "/n" },
      { domain: 1, from: "/a", to: "https://ailleurs.example/" },
      { domain: 1, from: "/a#x", to: "/n" },
      { domain: 1, from: "/a", to: "/a" },
    ]) {
      expect(isError(await addRedirect(args, makeReq())), JSON.stringify(args)).toBe(true);
    }
    expect(calls.create).toEqual([]);
  });

  it("refuses a from already live or pending on that domain, naming it", async () => {
    liveRedirects = [{ id: 5, from: "/ancien", to: "/ailleurs" }];
    const live = await addRedirect({ domain: 1, from: "/ancien", to: "/nouveau" }, makeReq());
    expect(text(live)).toMatch(/\/ancien already redirects to \/ailleurs .*redirect 5/);

    liveRedirects = [];
    pendingRows = [{ id: 61, kind: "create-redirect", pendingKey: "redirect:1:/ancien", fields: { from: { proposed: "/ancien" }, to: { proposed: "/autre" } } }];
    const pending = await addRedirect({ domain: 1, from: "/ancien", to: "/nouveau" }, makeReq());
    expect(text(pending)).toMatch(/to \/autre is already waiting for review \(pending change 61\)/);
    expect(calls.create).toEqual([]);
  });

  it("an unknown or hidden domain is refused", async () => {
    expect(text(await addRedirect({ domain: 9, from: "/a", to: "/b" }, makeReq()))).toMatch(/Domain 9 not found/);
  });
});
