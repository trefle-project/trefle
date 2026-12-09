import type { SanitizedConfig } from "payload";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { HUMAN_ONLY_MESSAGE, MCP_WRITABLE, READ_ONLY_MESSAGE } from "../src/access/mcp";

/**
 * 026-mcp-draft-writes (T011, research R2) — the write exception of the MCP
 * guard, on the real built config. An MCP caller may write only:
 * an allow-listed collection and operation, from a write tool (the request
 * is marked `context.mcpWrite`), while its key has an open window; and on
 * pages and articles only drafts, only the tools' fields, never a status.
 */
const window = vi.hoisted(() => ({ open: true }));
vi.mock("../src/mcp/window", () => ({
  findOpenWindow: async () => (window.open ? { id: 1, key: 7, member: 1, endsAt: "2099-01-01T00:00:00Z", writes: 0 } : null),
  noWindowMessage: () => "Writing needs a write window. Open one in the admin.",
}));

let config: SanitizedConfig;

beforeAll(async () => {
  vi.stubEnv("PAYLOAD_SECRET", "test-secret");
  vi.stubEnv("DATABASE_URL", "postgres://nobody@127.0.0.1:1/none");
  config = await (await import("../src/payload.config")).default;
});

beforeEach(() => {
  window.open = true;
});

const viaMcp = (role: "admin" | "editor") => ({ id: 1, role, isActive: true, collection: "users", hasTotp: true, _strategy: "api-key", mcpKeyId: 7 });
const verified = { id: 1, role: "editor", isActive: true, collection: "users", hasTotp: true, _strategy: "totp" };

/** A stored document per id, for the draft check's `findByID`. */
const stored: Record<string, Record<string, unknown>> = {
  "1": { id: 1, status: "draft", form: { fields: [{ name: "email", type: "email", label: "E-mail" }], submitLabel: "Send" } },
  "2": { id: 2, status: "published" },
};
const req = (user: unknown, marked = true) => ({
  user,
  context: marked ? { mcpWrite: { tool: "test" } } : {},
  payload: { config, findByID: async ({ id }: { id: string }) => stored[String(id)] },
});

type AccessFn = (args: unknown) => unknown;
type Hook = (args: { args?: unknown; operation: string; req: unknown }) => unknown;
const collection = (slug: string) => config.collections.find((c) => c.slug === slug)!; // test data: slugs come from the config
const access = (slug: string, op: string) => (collection(slug).access as Record<string, AccessFn | undefined>)[op];
const backstop = (slug: string) => collection(slug).hooks!.beforeOperation![0] as unknown as Hook; // first hook: withMcpReadOnly puts it there
const allowed = (slug: string, op: string) => Boolean(MCP_WRITABLE[slug]?.has(op));

describe("access layer", () => {
  it("inside a window, from a tool: only the allow-list opens, with the member's own rule", async () => {
    for (const c of config.collections) {
      for (const op of ["create", "update", "delete"]) {
        const fn = access(c.slug, op);
        if (!fn) continue;
        const result = await fn({ req: req(viaMcp("editor")) });
        if (allowed(c.slug, op)) expect(result, `${c.slug}.${op}`).not.toBe(false);
        else expect(result, `${c.slug}.${op}`).toBe(false);
      }
    }
  });

  it("without a window, or without a tool's mark, nothing opens", async () => {
    for (const [slug, ops] of Object.entries(MCP_WRITABLE)) {
      for (const op of ops) {
        window.open = false;
        expect(await access(slug, op)!({ req: req(viaMcp("admin")) }), `${slug}.${op} no window`).toBe(false);
        window.open = true;
        expect(await access(slug, op)!({ req: req(viaMcp("admin"), false) }), `${slug}.${op} unmarked`).toBe(false);
      }
    }
  });

  it("delete stays closed everywhere", async () => {
    for (const c of config.collections) {
      const fn = access(c.slug, "delete");
      if (fn) expect(await fn({ req: req(viaMcp("admin")) }), c.slug).toBe(false);
    }
  });

  it("humans keep their own rules on the new collections (no write through the API)", async () => {
    for (const slug of ["mcp-write-windows", "mcp-pending-changes"]) {
      for (const op of ["create", "update", "delete"]) {
        expect(await access(slug, op)!({ req: req(verified, false) }), `${slug}.${op}`).toBe(false);
      }
    }
  });
});

describe("backstop", () => {
  const call = (slug: string, operation: string, args: unknown, r = req(viaMcp("admin"))) => backstop(slug)({ args, operation, req: r });

  it("refuses at once (synchronously) outside the allow-list, even marked and in a window", () => {
    for (const c of config.collections) {
      for (const op of ["create", "update", "delete"]) {
        if (allowed(c.slug, op)) continue;
        expect(() => call(c.slug, op, {}), `${c.slug}.${op}`).toThrow(READ_ONLY_MESSAGE);
      }
    }
    for (const g of config.globals) {
      expect(() => (g.hooks!.beforeOperation![0] as unknown as Hook)({ operation: "update", req: req(viaMcp("admin")) }), g.slug).toThrow(READ_ONLY_MESSAGE);
    }
  });

  it("refuses an allow-listed operation not marked by a tool", () => {
    expect(() => call("articles", "create", { data: { title: "x" } }, req(viaMcp("admin"), false))).toThrow(READ_ONLY_MESSAGE);
  });

  it("refuses with the « open a window » message when no window is open", async () => {
    window.open = false;
    await expect(call("articles", "create", { data: { title: "x" } }) as Promise<void>).rejects.toThrow("Writing needs a write window");
  });

  it("articles: a draft with the tools' fields passes; a status, another field or a published article is refused", async () => {
    await expect(call("articles", "create", { data: { title: "T", body: {}, domain: 1, category: 2, status: "draft", seo: { metaTitle: "m" } } })).resolves.toBeUndefined();
    await expect(call("articles", "update", { id: 1, data: { title: "T2", excerpt: "e" } })).resolves.toBeUndefined();
    await expect(call("articles", "create", { data: { title: "T", status: "published" } })).rejects.toThrow(HUMAN_ONLY_MESSAGE);
    await expect(call("articles", "update", { id: 1, data: { status: "published" } })).rejects.toThrow(HUMAN_ONLY_MESSAGE);
    await expect(call("articles", "update", { id: 2, data: { title: "x" } })).rejects.toThrow(HUMAN_ONLY_MESSAGE);
    await expect(call("articles", "update", { id: 1, data: { format: "video" } })).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(call("articles", "update", { id: 1, data: { domain: 3 } })).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(call("articles", "update", { where: {}, data: { title: "x" } })).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(call("articles", "update", { id: 1, data: { seo: { metaTitle: "m", robots: "noindex" } } })).rejects.toThrow(READ_ONLY_MESSAGE);
  });

  it("pages: SEO, builder export and form labels pass on a draft; anything else is refused", async () => {
    await expect(call("pages", "update", { id: 1, data: { seo: { metaTitle: "m" } } })).resolves.toBeUndefined();
    await expect(call("pages", "update", { id: 1, data: { builder: { projectData: {}, html: "", css: "" } } })).resolves.toBeUndefined();
    const relabelled = { fields: [{ name: "email", type: "email", label: "Votre e-mail" }], submitLabel: "Envoyer" };
    await expect(call("pages", "update", { id: 1, data: { form: relabelled } })).resolves.toBeUndefined();
    const retyped = { fields: [{ name: "email", type: "text", label: "E-mail" }], submitLabel: "Send" };
    await expect(call("pages", "update", { id: 1, data: { form: retyped } })).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(call("pages", "update", { id: 1, data: { builder: { blockCount: {} } } })).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(call("pages", "update", { id: 1, data: { title: "x" } })).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(call("pages", "update", { id: 1, data: { customCode: {} } })).rejects.toThrow(READ_ONLY_MESSAGE);
    await expect(call("pages", "update", { id: 2, data: { seo: { metaTitle: "m" } } })).rejects.toThrow(HUMAN_ONLY_MESSAGE);
  });

  it("mcpLastChange in the body is ignored, not refused (its hook computes it)", async () => {
    await expect(call("articles", "update", { id: 1, data: { title: "T", mcpLastChange: { keyLabel: "x", at: "y" } } })).resolves.toBeUndefined();
  });

  it("humans are not concerned", () => {
    expect(call("pages", "update", { id: 2, data: { status: "published" } }, req(verified, false))).toBeUndefined();
  });
});
