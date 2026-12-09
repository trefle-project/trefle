import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 026-mcp-draft-writes (T030, contracts/mcp-write-tools.md) — the article
 * write tools around their writes: input checks, the window and its cap,
 * drafts saved with the member's rights, published articles as pending
 * changes, no way to publish. The window module and the Markdown converter
 * are stubbed (their own tests cover them).
 */
const w = vi.hoisted(() => ({
  window: null as null | { id: number; key: number; member: number; endsAt: string; writes: number },
  count: { writes: 1, cap: 200 } as null | { writes: number; cap: number },
  capped: false,
  close: vi.fn(async () => 1),
}));
vi.mock("../src/mcp/window", () => ({
  findOpenWindow: async () => w.window,
  countWrite: async () => w.count,
  closeWindows: w.close,
  lastClosedOnCap: async () => w.capped,
  noWindowMessage: (cap?: number) => (cap ? `This window has reached its limit of ${cap} writes. Open…` : "Writing needs a write window. Open…"),
  adminUrl: (p: string) => `https://cms.example${p}`,
}));
vi.mock("../src/mcp/markdown", () => ({
  MARKDOWN_MAX: 200_000,
  markdownToArticleBody: async (_c: unknown, md: string) => ({ body: { root: { type: "root", children: [{ type: "paragraph", children: [{ type: "text", text: md }] }] } }, dropped: md.includes("|") ? ["table"] : [] }),
}));

import { createArticle, updateArticle } from "../src/mcp/tools/articles-write";

type Call = { collection: string; id?: unknown; data?: Record<string, unknown>; overrideAccess?: boolean; user?: unknown; req?: unknown; where?: unknown };

const member = { id: 2, role: "editor", isActive: true, collection: "users", _strategy: "api-key", mcpKeyId: 7 };
let calls: { create: Call[]; update: Call[]; activity: Record<string, unknown>[]; context: Record<string, unknown>[] };
let articles: Record<number, Record<string, unknown>>;
let pendingRows: Record<string, unknown>[];

function makeReq() {
  const req: Record<string, unknown> = { user: member, context: {} };
  req.payload = {
    config: {},
    logger: { warn: () => {} },
    findByID: async ({ collection }: Call) => (collection === "payload-mcp-api-keys" ? { id: 7, label: "Claude Code — MacBook" } : null),
    find: async ({ collection, where }: Call) => {
      const id = (where as { id?: { equals?: number } } | undefined)?.id?.equals;
      if (collection === "articles") return { docs: id != null && articles[id] ? [articles[id]] : [] };
      if (collection === "categories") return { docs: id === 3 ? [{ id: 3, domain: 1 }] : id === 4 ? [{ id: 4, domain: 2 }] : [] };
      if (collection === "mcp-pending-changes") return { docs: pendingRows };
      return { docs: [] };
    },
    create: async (args: Call) => {
      if (args.collection === "activity-log") {
        calls.activity.push(args.data!);
        return { id: 1 };
      }
      calls.create.push(args);
      calls.context.push({ ...(req.context as object) });
      return { id: args.collection === "articles" ? 99 : 500, path: "/2026/12/08/titre", ...args.data };
    },
    update: async (args: Call) => {
      calls.update.push(args);
      calls.context.push({ ...(req.context as object) });
      return { id: args.id };
    },
  };
  return req as never;
}

const text = (r: unknown) => ((r as { content: { text: string }[] }).content[0]!.text);
const answer = (r: unknown) => JSON.parse(text(r)) as Record<string, unknown>;
const isError = (r: unknown) => (r as { isError?: boolean }).isError === true;

const good = { domain: 1, category: 3, title: "Un mariage", markdown: "Le texte." };

beforeEach(() => {
  w.window = { id: 40, key: 7, member: 2, endsAt: "2026-12-08T20:00:00.000Z", writes: 0 };
  w.count = { writes: 1, cap: 200 };
  w.capped = false;
  w.close.mockClear();
  calls = { create: [], update: [], activity: [], context: [] };
  articles = { 12: { id: 12, status: "draft", domain: 1, title: "Brouillon" }, 13: { id: 13, status: "published", domain: 1, title: "En ligne", seo: { metaTitle: "Ancien" } } };
  pendingRows = [];
});

describe("trefle_create_article", () => {
  it("creates a draft with the member's rights, marked for the guard; answers id, URLs, window, dropped", async () => {
    const req = makeReq();
    const r = await createArticle({ ...good, markdown: "| a | b |", seo: { metaTitle: "x".repeat(70) } }, req);
    expect(isError(r), text(r)).toBe(false);
    expect(calls.create[0]).toMatchObject({ collection: "articles", overrideAccess: false, user: member, data: { domain: 1, category: 3, title: "Un mariage", status: "draft", seo: { metaTitle: "x".repeat(70) } } });
    expect(calls.context[0]).toMatchObject({ mcpWrite: { tool: "trefle_create_article" }, mcpLastChange: { keyLabel: "Claude Code — MacBook" } });
    expect((req as { context: object }).context).not.toHaveProperty("mcpWrite");
    expect(answer(r)).toMatchObject({
      ok: true,
      saved: "draft",
      type: "article",
      id: 99,
      adminUrl: "https://cms.example/admin/collections/articles/99",
      dropped: ["table"],
      window: { endsAt: "2026-12-08T20:00:00.000Z", writesLeft: 199 },
    });
    expect((answer(r).warnings as string[])[0]).toMatch(/70 characters/);
    expect(calls.activity[0]).toMatchObject({ type: "mcp-write", actor: 2, targetType: "article", targetId: "99", meta: { tool: "trefle_create_article", pending: false } });
    expect(JSON.stringify(calls.activity[0])).not.toContain("Le texte");
  });

  it("refuses bad input before any write: required fields, limits, and no status", async () => {
    for (const bad of [{ ...good, title: "" }, { ...good, markdown: "a".repeat(200_001) }, { ...good, status: "published" }, { ...good, seo: { metaTitle: "x".repeat(201) } }]) {
      const r = await createArticle(bad, makeReq());
      expect(isError(r), JSON.stringify(bad).slice(0, 80)).toBe(true);
    }
    expect(calls.create).toEqual([]);
  });

  it("a category of another domain is refused", async () => {
    const r = await createArticle({ ...good, category: 4 }, makeReq());
    expect(isError(r)).toBe(true);
    expect(text(r)).toMatch(/another domain/);
    expect(calls.create).toEqual([]);
  });

  it("no window → the « open a window » refusal; after a capped window, the cap wording", async () => {
    w.window = null;
    expect(text(await createArticle(good, makeReq()))).toMatch(/^Writing needs a write window/);
    w.capped = true;
    expect(text(await createArticle(good, makeReq()))).toMatch(/limit of 200 writes/);
    expect(calls.create).toEqual([]);
  });

  it("the write that reaches the cap runs, then closes the window; one over it is refused", async () => {
    w.count = { writes: 200, cap: 200 };
    const r = await createArticle(good, makeReq());
    expect(answer(r)).toMatchObject({ ok: true, window: null });
    expect(w.close).toHaveBeenCalledWith(expect.anything(), { id: { equals: 40 } }, "cap", expect.anything());

    w.close.mockClear();
    w.count = { writes: 201, cap: 200 };
    const over = await createArticle(good, makeReq());
    expect(isError(over)).toBe(true);
    expect(w.close).toHaveBeenCalledWith(expect.anything(), { id: { equals: 40 } }, "cap", expect.anything());
    expect(calls.create).toHaveLength(1);
  });

  it("a refusal from Payload or the guard comes back as one sentence", async () => {
    const req = makeReq();
    (req as { payload: { create: unknown } }).payload.create = async () => {
      throw Object.assign(new Error("Publishing and deleting are done by a member in the admin."), { name: "APIError" });
    };
    const r = await createArticle(good, req);
    expect(isError(r)).toBe(true);
    expect(text(r)).toBe("Publishing and deleting are done by a member in the admin.");
  });
});

describe("trefle_update_article", () => {
  it("a draft is updated in place", async () => {
    const r = await updateArticle({ id: 12, title: "Nouveau", seo: { metaDescription: "Desc" } }, makeReq());
    expect(answer(r)).toMatchObject({ saved: "draft", id: 12 });
    expect(calls.update[0]).toMatchObject({ collection: "articles", id: 12, overrideAccess: false, data: { title: "Nouveau", seo: { metaDescription: "Desc" } } });
  });

  it("a published article is not changed: its pending change is created, body with its Markdown", async () => {
    const r = await updateArticle({ id: 13, title: "Nouveau", markdown: "Corps" }, makeReq());
    expect(calls.update.filter((c) => c.collection === "articles")).toEqual([]);
    const row = calls.create.find((c) => c.collection === "mcp-pending-changes")!; // asserted below
    expect(row).toMatchObject({ overrideAccess: false, data: { kind: "update", target: { relationTo: "articles", value: 13 }, domain: 1, key: 7, member: 2, state: "pending" } });
    expect(row.data!.fields).toMatchObject({ title: { proposed: "Nouveau", base: "En ligne" }, bodyMarkdown: { proposed: "Corps", base: null } });
    expect(answer(r)).toMatchObject({ saved: "pending", pendingId: 500, reviewUrl: "https://cms.example/admin/collections/mcp-pending-changes/500" });
    expect(calls.activity[0]).toMatchObject({ meta: { pending: true, pendingId: 500, fields: ["body", "title"] } });
  });

  it("merges into the existing pending change", async () => {
    pendingRows = [{ id: 501, kind: "update", state: "pending", fields: { title: { proposed: "Premier", base: "En ligne" } } }];
    await updateArticle({ id: 13, seo: { metaTitle: "SEO" } }, makeReq());
    expect(calls.create.filter((c) => c.collection === "mcp-pending-changes")).toEqual([]);
    expect(calls.update[0]).toMatchObject({ collection: "mcp-pending-changes", id: 501, data: { fields: { title: { proposed: "Premier", base: "En ligne" }, "seo.metaTitle": { proposed: "SEO", base: "Ancien" } } } });
  });

  it("refuses: nothing to change, no domain move, unknown article", async () => {
    expect(text(await updateArticle({ id: 12 }, makeReq()))).toMatch(/Nothing to change/);
    expect(isError(await updateArticle({ id: 12, domain: 2 }, makeReq()))).toBe(true);
    expect(text(await updateArticle({ id: 404, title: "x" }, makeReq()))).toMatch(/not found/);
  });
});
