import { mcpPlugin } from "@payloadcms/plugin-mcp";
import type { CollectionConfig, Config } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";

import { KEY_DEFAULT_DAYS, MCP_KEYS_SLUG, mcpKeysCollection, validateExpiresAt } from "../src/mcp/keys";
import { untranslated } from "./helpers/labels";

/**
 * 025-mcp-read-access (T012, T017, contracts/access-keys.md) — the « AI
 * access keys » screen: verified administrators only, visible only when the
 * feature is on, member fixed at creation, expiry at most 90 days, every
 * text in French and English, capabilities on by default.
 */
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const DAY = 24 * 60 * 60 * 1000;
const users: CollectionConfig = { slug: "users", auth: true, fields: [] };

/** The key collection as the plugin builds it with Trefle's override, with some capabilities enabled. */
async function keysCollection(): Promise<CollectionConfig> {
  const config = await mcpPlugin({
    disabled: true,
    userCollection: "users",
    overrideApiKeyCollection: mcpKeysCollection,
    collections: { domains: { enabled: { find: true } }, "opt-in-emails": { enabled: { find: true } } },
    mcp: { tools: [{ name: "trefle_list_pages", description: "List pages.", handler: async () => ({ content: [] }), parameters: {} }] },
  } as Parameters<typeof mcpPlugin>[0])({ collections: [users], secret: "x", db: {} as Config["db"] } as Config);
  return config.collections!.find((c) => c.slug === MCP_KEYS_SLUG)!; // added by the plugin
}

type Node = Record<string, unknown> & { name?: string; type?: string; fields?: Node[]; admin?: Record<string, unknown> };
const all = (fields: Node[]): Node[] => fields.flatMap((f) => [f, ...all(f.fields ?? [])]);
const field = (c: CollectionConfig, name: string) => all(c.fields as unknown as Node[]).find((f) => f.name === name)!;

const totpPayload = { config: { custom: { totp: { pluginOptions: { disabled: false } } } } };
const run = (fn: unknown, user: unknown) => (fn as (a: unknown) => unknown)({ req: { user, payload: totpPayload } });
const verified = (role: "admin" | "editor") => ({ id: 1, role, isActive: true, collection: "users", _strategy: "totp" });
const viaMcp = { ...verified("admin"), _strategy: "api-key", mcpKeyId: 7 };

describe("who manages keys", () => {
  it("verified administrators only: not editors, not an admin on the password alone", async () => {
    const keys = await keysCollection();
    for (const op of ["create", "read", "update", "delete", "unlock"] as const) {
      expect(run(keys.access?.[op], verified("admin")), op).toBe(true);
      expect(run(keys.access?.[op], verified("editor")), op).toBe(false);
      expect(run(keys.access?.[op], { ...verified("admin"), _strategy: "local-jwt" }), op).toBe(false);
      expect(run(keys.access?.[op], null), op).toBe(false);
    }
  });

  it("an MCP caller never reaches keys (the read-only guard adds this on the built config)", async () => {
    // isAdmin alone would let the key's admin through: mcp-access.test.ts
    // checks the guard closes `payload-mcp-api-keys` on the real config.
    expect(run((await keysCollection()).access?.read, viaMcp)).toBe(true);
  });

  it("is in Settings, listed only to active admins and only when the feature is on", async () => {
    const keys = await keysCollection();
    const hidden = keys.admin?.hidden as (a: { user: unknown }) => boolean;
    vi.stubEnv("MCP_ENABLED", "1");
    expect(hidden({ user: { role: "admin", isActive: true } })).toBe(false);
    expect(hidden({ user: { role: "editor", isActive: true } })).toBe(true);
    expect(hidden({ user: { role: "admin", isActive: false } })).toBe(true);
    expect(hidden({ user: null })).toBe(true);
    vi.stubEnv("MCP_ENABLED", "");
    expect(hidden({ user: { role: "admin", isActive: true } })).toBe(true);
    expect(keys.admin?.group).toEqual({ fr: "Réglages", en: "Settings" });
    expect(keys.admin?.defaultColumns).toEqual(["label", "user", "expiresAt", "lastUsedAt", "createdAt"]);
    expect(keys.defaultSort).toBe("expiresAt");
  });
});

describe("fields", () => {
  it("the member is set by an administrator at creation and never changed", async () => {
    const user = field(await keysCollection(), "user") as unknown as { access: Record<"create" | "update", (a: unknown) => unknown>; filterOptions: unknown };
    const args = (u: unknown) => ({ req: { user: u, payload: totpPayload } });
    expect(user.access.create(args(verified("admin")))).toBe(true);
    expect(user.access.create(args(verified("editor")))).toBe(false);
    expect(user.access.update(args(verified("admin")))).toBe(false);
    expect(user.filterOptions).toEqual({ and: [{ isActive: { equals: true } }, { isService: { not_equals: true } }] });
  });

  it("label is required; lastUsedAt is read-only", async () => {
    const keys = await keysCollection();
    expect(field(keys, "label").required).toBe(true);
    const lastUsed = field(keys, "lastUsedAt") as unknown as { access: Record<"create" | "update", () => boolean>; admin: { readOnly?: boolean } };
    expect(lastUsed.access.create()).toBe(false);
    expect(lastUsed.access.update()).toBe(false);
    expect(lastUsed.admin.readOnly).toBe(true);
  });

  it("every capability checkbox is on by default", async () => {
    const boxes = all((await keysCollection()).fields as unknown as Node[]).filter((f) => f.type === "checkbox");
    expect(boxes.map((b) => b.name).sort()).toEqual(["find", "find", "trefleListPages"]);
    for (const b of boxes) expect(b.defaultValue, b.name).toBe(true);
  });

  it("every text is in French and English (023), the plugin's included", async () => {
    const keys = await keysCollection();
    expect(untranslated(keys.fields as unknown[], MCP_KEYS_SLUG)).toEqual([]);
    expect(keys.labels).toEqual({
      singular: { fr: "Clé d'accès IA", en: "AI access key" },
      plural: { fr: "Clés d'accès IA", en: "AI access keys" },
    });
    expect(field(keys, "find").label).toEqual({ fr: "Lire", en: "Read" });
    const sections = (keys.fields as unknown as Node[]).filter((f) => f.type === "collapsible").map((f) => f.label);
    expect(sections).toEqual([{ fr: "Domaines", en: "Domains" }, { fr: "E-mails de conf.", en: "Conf. emails" }, { fr: "Outils", en: "Tools" }]);
    const description = keys.admin?.description as { fr: string; en: string };
    expect(description.en).toContain("it will not be shown again");
    expect(description.fr).toContain("elle ne sera plus affichée");
  });
});

describe("expiry (FR-004)", () => {
  const now = new Date("2026-12-05T10:00:00Z");
  const check = (value: Date | string | null, options: { createdAt?: string; previousValue?: Date | string } = {}) =>
    validateExpiresAt(value, { data: { createdAt: options.createdAt }, previousValue: options.previousValue } as never);
  const plus = (days: number, from = now) => new Date(from.getTime() + days * DAY);

  it("defaults to creation + 30 days", async () => {
    vi.useFakeTimers({ now });
    const expiresAt = field(await keysCollection(), "expiresAt") as Node & { defaultValue: () => string };
    expect(expiresAt.defaultValue()).toBe(plus(KEY_DEFAULT_DAYS).toISOString());
    expect(check(expiresAt.defaultValue())).toBe(true);
  });

  it("refuses the past and more than 90 days; accepts up to the 90th day", () => {
    vi.useFakeTimers({ now });
    expect(check(null)).toMatch(/Required/);
    expect(check("not a date")).toMatch(/Invalid/);
    expect(check(plus(-1))).toMatch(/future/);
    expect(check(now)).toMatch(/future/);
    expect(check(plus(91))).toMatch(/90 days/);
    expect(check(plus(90))).toBe(true);
    // The picker gives a day at noon UTC: the 90th day is allowed whatever the hour of creation.
    expect(check(new Date("2027-03-05T12:00:00Z"), { createdAt: "2026-12-05T09:00:00Z" })).toBe(true);
    expect(check(new Date("2027-03-06T12:00:00Z"), { createdAt: "2026-12-05T09:00:00Z" })).toMatch(/90 days/);
  });

  it("counts from the key's creation when editing, and lets an expired key be edited", () => {
    vi.useFakeTimers({ now });
    const createdAt = plus(-60).toISOString();
    expect(check(plus(31), { createdAt })).toMatch(/90 days/); // 91 days after creation
    expect(check(plus(30), { createdAt })).toBe(true);
    const expired = plus(-1);
    expect(check(expired, { createdAt, previousValue: expired })).toBe(true);
  });
});
