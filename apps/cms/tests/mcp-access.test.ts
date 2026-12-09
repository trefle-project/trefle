import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { SanitizedConfig } from "payload";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { MCP_KEYS_SLUG, MCP_READABLE_COLLECTIONS, READ_ONLY_MESSAGE, isMcpCaller } from "../src/access/mcp";

/**
 * 025-mcp-read-access (T006, research R2–R4) — the read-only guard, on the
 * real built config: every collection and global, Payload's own included,
 * so a collection added later is checked without touching this file.
 *
 * An MCP caller is the key's member marked `_strategy: "api-key"` and
 * `mcpKeyId` (src/mcp/auth.ts). It reads the allow-listed collections with
 * that member's rights, and nothing else; it can never write.
 */
let config: SanitizedConfig;

beforeAll(async () => {
  // Required at load only; nothing connects in these tests.
  vi.stubEnv("PAYLOAD_SECRET", "test-secret");
  vi.stubEnv("DATABASE_URL", "postgres://nobody@127.0.0.1:1/none");
  config = await (await import("../src/payload.config")).default;
});

const member = (role: "admin" | "editor") => ({ id: role === "admin" ? 1 : 2, role, isActive: true, collection: "users", hasTotp: true });
const viaMcp = (role: "admin" | "editor") => ({ ...member(role), _strategy: "api-key", mcpKeyId: 7 });
const verified = (role: "admin" | "editor") => ({ ...member(role), _strategy: "totp" });
const renderer = { id: 3, isService: true, collection: "users", _strategy: "api-key" };

type AccessFn = (args: unknown) => unknown;
const access = (entity: { access?: Record<string, unknown> }, op: string) => entity.access?.[op] as AccessFn | undefined;
const run = async (fn: AccessFn | undefined, user: unknown) => (fn ? await fn({ req: { user, payload: { config } } }) : undefined);
const collection = (slug: string) => config.collections.find((c) => c.slug === slug)!; // test data: slugs come from the config

const WRITE_OPS = ["create", "update", "delete", "unlock", "readVersions", "admin"];

describe("who counts as an MCP caller", () => {
  it("the marked member, the plugin's own mark, a key document; not humans nor the renderer", () => {
    expect(isMcpCaller(viaMcp("admin"))).toBe(true);
    expect(isMcpCaller({ ...member("admin"), _strategy: "mcp-api-key" })).toBe(true);
    expect(isMcpCaller({ id: 7, collection: MCP_KEYS_SLUG, _strategy: "api-key" })).toBe(true);
    expect(isMcpCaller(verified("admin"))).toBe(false);
    expect(isMcpCaller(renderer)).toBe(false);
    expect(isMcpCaller(null)).toBe(false);
  });
});

describe("access layer, every collection and global of the built config", () => {
  it("the allow-list names real collections only", () => {
    const slugs = new Set<string>(config.collections.map((c) => c.slug));
    for (const slug of MCP_READABLE_COLLECTIONS) expect(slugs.has(slug), slug).toBe(true);
  });

  it("an MCP caller can never write, whatever its role", async () => {
    for (const c of config.collections) {
      for (const op of WRITE_OPS) {
        for (const role of ["admin", "editor"] as const) {
          const fn = access(c, op);
          if (fn) expect(await run(fn, viaMcp(role)), `${c.slug}.${op} (${role})`).toBe(false);
        }
      }
    }
    for (const g of config.globals) {
      for (const op of ["update", "readVersions"]) {
        const fn = access(g, op);
        if (fn) expect(await run(fn, viaMcp("admin")), `global ${g.slug}.${op}`).toBe(false);
      }
    }
  });

  it("an MCP caller reads nothing outside the allow-list, no global either", async () => {
    for (const c of config.collections.filter((c) => !MCP_READABLE_COLLECTIONS.has(c.slug))) {
      expect(await run(access(c, "read"), viaMcp("admin")), c.slug).toBe(false);
    }
    for (const g of config.globals) expect(await run(access(g, "read"), viaMcp("admin")), g.slug).toBe(false);
  });

  it("personal data and settings are among the closed ones (FR-017)", () => {
    for (const slug of ["leads", "consent-records", "data-subject-requests", "users", "activity-log", "ab-exposures", "ab-conversions", "page-stats", "page-stats-hourly", MCP_KEYS_SLUG]) {
      expect(MCP_READABLE_COLLECTIONS.has(slug), slug).toBe(false);
    }
  });

  it("on the allow-list, an MCP caller reads exactly what its member reads", async () => {
    for (const slug of MCP_READABLE_COLLECTIONS) {
      for (const role of ["admin", "editor"] as const) {
        const fn = access(collection(slug), "read");
        expect(await run(fn, viaMcp(role)), `${slug} (${role})`).toEqual(await run(fn, verified(role)));
      }
    }
    // Members can read pages: the comparison above is not vacuous.
    expect(await run(access(collection("pages"), "read"), viaMcp("editor"))).not.toBe(false);
  });

  it("fails closed: with only the plugin's mark, or as a key document, nothing at all", async () => {
    const pluginMark = { ...member("admin"), _strategy: "mcp-api-key" };
    const keyDocument = { id: 7, collection: MCP_KEYS_SLUG, _strategy: "api-key" };
    for (const caller of [pluginMark, keyDocument]) {
      for (const slug of ["pages", "domains", "media"]) {
        expect(await run(access(collection(slug), "read"), caller), slug).toBeFalsy();
      }
    }
  });

  it("humans and the renderer keep their rights", async () => {
    expect(await run(access(collection("pages"), "update"), verified("editor"))).not.toBe(false);
    expect(await run(access(collection("leads"), "read"), verified("admin"))).not.toBe(false);
    expect(await run(access(config.globals.find((g) => g.slug === "settings")!, "update"), verified("admin"))).not.toBe(false); // the global exists
    expect(await run(access(collection("pages"), "read"), renderer)).not.toBe(false);
  });
});

describe("backstop hook (writes refused even with overrideAccess)", () => {
  type Hook = (args: { operation: string; req: unknown }) => unknown;
  const first = (entity: { hooks?: { beforeOperation?: unknown[] } }) => entity.hooks?.beforeOperation?.[0] as Hook;
  const req = (user: unknown) => ({ user, payload: { config } });

  it("throws for every non-read operation by an MCP caller, on every collection", () => {
    for (const c of config.collections) {
      const hook = first(c);
      for (const operation of ["create", "update", "delete", "autosave", "restoreVersion", "login", "refresh", "forgotPassword", "resetPassword"]) {
        expect(() => hook({ operation, req: req(viaMcp("admin")) }), `${c.slug} ${operation}`).toThrow(READ_ONLY_MESSAGE);
      }
      for (const operation of ["read", "count", "readDistinct"]) {
        expect(() => hook({ operation, req: req(viaMcp("admin")) }), `${c.slug} ${operation}`).not.toThrow();
      }
    }
  });

  it("throws for updates of every global", () => {
    for (const g of config.globals) {
      expect(() => first(g)({ operation: "update", req: req(viaMcp("admin")) }), g.slug).toThrow(READ_ONLY_MESSAGE);
      expect(() => first(g)({ operation: "read", req: req(viaMcp("admin")) }), g.slug).not.toThrow();
    }
  });

  it("lets humans and the renderer write", () => {
    const hook = first(collection("pages"));
    expect(() => hook({ operation: "update", req: req(verified("editor")) })).not.toThrow();
    expect(() => hook({ operation: "create", req: req(renderer) })).not.toThrow();
  });
});

describe("keys only work through /api/mcp", () => {
  it("Payload does not register its API-key strategy for the key collection", () => {
    // payload/dist/index.js skips it (`collection.slug !== 'payload-mcp-api-keys'`);
    // if an upgrade drops that, keys would authenticate on the REST API.
    const require = createRequire(import.meta.url);
    const source = readFileSync(require.resolve("payload").replace(/index\.js$/, "index.js"), "utf8");
    expect(source).toContain("collection.slug !== 'payload-mcp-api-keys'");
  });
});
