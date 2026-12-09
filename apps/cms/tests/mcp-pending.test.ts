import { describe, expect, it, vi } from "vitest";

import { wordDiff } from "../src/lib/word-diff";
import { PendingConflict, RedirectExists, applyPending, conflicts, discardPending, mergeFields, nest, redirectOf, sameValue, type PendingFields } from "../src/mcp/pending";

/**
 * 026-mcp-draft-writes (T025, research R6, FR-016a/d) — pending changes:
 * merging keeps each field's first base, conflicts are fields changed since,
 * apply refuses unconfirmed conflicts and runs as the member, discard logs.
 */

const body = (text: string) => ({ root: { type: "root", children: [{ type: "paragraph", children: [{ type: "text", text, format: 0 }] }] } });

describe("mergeFields", () => {
  const article = { id: 7, title: "Avant", seo: { metaTitle: "SEO avant" }, body: body("Texte avant"), category: 3 };

  it("takes the item's value as base for a new field, keeps the first base after", () => {
    const first = mergeFields({}, { title: "Après 1", "seo.metaTitle": "SEO après" }, article);
    expect(first).toEqual({ title: { proposed: "Après 1", base: "Avant" }, "seo.metaTitle": { proposed: "SEO après", base: "SEO avant" } });
    const changedMeanwhile = { ...article, title: "Changé dans l'admin" };
    const second = mergeFields(first, { title: "Après 2", excerpt: "Résumé" }, changedMeanwhile);
    expect(second.title).toEqual({ proposed: "Après 2", base: "Avant" });
    expect(second.excerpt).toEqual({ proposed: "Résumé", base: null });
    expect(second["seo.metaTitle"]).toEqual(first["seo.metaTitle"]);
  });

  it("stores the body's Markdown base for the review", () => {
    const f = mergeFields({}, { body: body("Nouveau"), bodyMarkdown: "Nouveau" }, article);
    expect(f.bodyMarkdown).toEqual({ proposed: "Nouveau", base: "Texte avant" });
  });
});

describe("conflicts", () => {
  const fields: PendingFields = {
    title: { proposed: "Après", base: "Avant" },
    body: { proposed: body("Nouveau"), base: body("Texte avant") },
    bodyMarkdown: { proposed: "Nouveau", base: "Texte avant" },
    category: { proposed: 4, base: 3 },
    publishedAt: { proposed: "2026-12-10T10:00:00.000Z", base: "2026-12-01T09:00:00.000Z" },
  };

  it("none when the item is as the assistant found it (ids vs populated, date formats, body node ids aside)", () => {
    const current = { title: "Avant", body: { root: { ...body("Texte avant").root, extra: "node ids differ" } }, category: { id: 3, createdAt: "x" }, publishedAt: "2026-12-01T09:00:00Z" };
    expect(conflicts(fields, current)).toEqual([]);
  });

  it("each field a member changed since, display-only paths never", () => {
    expect(conflicts(fields, { title: "Changé", body: body("Réécrit"), category: 3, publishedAt: "2026-12-01T09:00:00.000Z" })).toEqual(["title", "body"]);
  });

  it("empty and missing count as the same", () => {
    expect(sameValue("", null)).toBe(true);
    expect(sameValue(undefined, null)).toBe(true);
  });
});

it("nest turns paths into update data", () => {
  expect(nest({ title: "T", "seo.metaTitle": "M", "seo.metaDescription": "D" })).toEqual({ title: "T", seo: { metaTitle: "M", metaDescription: "D" } });
});

// ------------------------------------------------------------- apply / discard

type Call = { collection: string; id?: unknown; data?: Record<string, unknown>; overrideAccess?: boolean; user?: unknown };

function fakePayload(row: Record<string, unknown>, target: Record<string, unknown> | null) {
  const updates: Call[] = [];
  const activity: Record<string, unknown>[] = [];
  const payload = {
    logger: { warn: vi.fn() },
    findByID: vi.fn(async ({ collection }: Call) => {
      if (collection === "mcp-pending-changes") return row;
      if (collection === "payload-mcp-api-keys") return { id: 7, label: "Claude Code — MacBook" };
      if (target) return target;
      throw new Error("not found");
    }),
    update: vi.fn(async (args: Call) => {
      updates.push(args);
      return { id: args.id };
    }),
    create: vi.fn(async (args: Call) => {
      if (args.collection === "activity-log") activity.push(args.data!);
      return { id: 1 };
    }),
  };
  return { payload, updates, activity };
}

const pendingRow = (over: Record<string, unknown> = {}) => ({
  id: 50,
  kind: "update",
  state: "pending",
  target: { relationTo: "articles", value: 12 },
  key: 7,
  fields: {
    title: { proposed: "Nouveau titre", base: "Ancien titre" },
    "seo.metaDescription": { proposed: "Desc", base: null },
    bodyMarkdown: { proposed: "x", base: "y" },
  },
  ...over,
});
const member = { id: 2, role: "editor", _strategy: "totp" };
const reqFor = (payload: unknown) => ({ payload, user: member, context: {} as Record<string, unknown> }) as never;

describe("applyPending", () => {
  it("updates the item as the member (their access, not overrideAccess), marks applied, logs; context set only during", async () => {
    const { payload, updates, activity } = fakePayload(pendingRow(), { id: 12, title: "Ancien titre", status: "published" });
    const req = reqFor(payload);
    let seenContext: unknown;
    payload.update.mockImplementationOnce(async (args: Call) => {
      seenContext = { ...(req as { context: object }).context };
      updates.push(args);
      return { id: 12 };
    });
    await applyPending(req, 50, [], new Date("2026-12-08T12:00:00Z"));

    expect(updates[0]).toMatchObject({ collection: "articles", id: 12, data: { title: "Nouveau titre", seo: { metaDescription: "Desc" } }, overrideAccess: false, user: member });
    expect(updates[0]!.data).not.toHaveProperty("bodyMarkdown");
    expect(seenContext).toMatchObject({ mcpApply: true, mcpLastChange: { keyLabel: "Claude Code — MacBook", at: "2026-12-08T12:00:00.000Z" } });
    expect((req as { context: object }).context).toEqual({});
    expect(updates[1]).toMatchObject({ collection: "mcp-pending-changes", id: 50, data: { state: "applied", decidedBy: 2 }, overrideAccess: true });
    expect(activity[0]).toMatchObject({ type: "mcp-change-applied", targetType: "article", targetId: "12", meta: { pendingId: 50, fields: ["title", "seo.metaDescription"], confirmedConflicts: [] } });
  });

  it("409 with the unconfirmed conflicts; applies once they are confirmed", async () => {
    const changed = { id: 12, title: "Changé dans l'admin", status: "published" };
    const a = fakePayload(pendingRow(), changed);
    const err = await applyPending(reqFor(a.payload), 50, []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PendingConflict);
    expect((err as PendingConflict).paths).toEqual(["title"]);
    expect(a.updates).toEqual([]);

    const b = fakePayload(pendingRow(), changed);
    await applyPending(reqFor(b.payload), 50, ["title"]);
    expect(b.updates[0]).toMatchObject({ data: { title: "Nouveau titre" } });
    expect(b.activity[0]).toMatchObject({ meta: { confirmedConflicts: ["title"] } });
  });

  it("409 when no longer pending, or the item is gone", async () => {
    const done = fakePayload(pendingRow({ state: "applied" }), { id: 12 });
    await expect(applyPending(reqFor(done.payload), 50, [])).rejects.toMatchObject({ status: 409 });
    const gone = fakePayload(pendingRow(), null);
    await expect(applyPending(reqFor(gone.payload), 50, [])).rejects.toMatchObject({ status: 409 });
  });
});

describe("applyPending — new redirect (T040)", () => {
  const redirectRow = (over: Record<string, unknown> = {}) => ({
    id: 60,
    kind: "create-redirect",
    state: "pending",
    domain: 1,
    key: 7,
    fields: { from: { proposed: "/ancien", base: null }, to: { proposed: "/nouveau", base: null } },
    ...over,
  });

  it("creates the redirect as the member (their access), marks applied, logs", async () => {
    const { payload, updates, activity } = fakePayload(redirectRow(), null);
    const created: Call[] = [];
    (payload as unknown as { find: unknown }).find = vi.fn(async () => ({ docs: [] }));
    payload.create.mockImplementation(async (args: Call) => {
      if (args.collection === "activity-log") activity.push(args.data!);
      else created.push(args);
      return { id: 900 };
    });
    const result = await applyPending(reqFor(payload), 60, []);
    expect(result).toEqual({ collection: "redirects", id: 900 });
    expect(created[0]).toMatchObject({ collection: "redirects", data: { domain: 1, from: "/ancien", to: "/nouveau", source: "manual" }, overrideAccess: false, user: member });
    expect(updates[0]).toMatchObject({ collection: "mcp-pending-changes", id: 60, data: { state: "applied" } });
    expect(activity[0]).toMatchObject({ type: "mcp-change-applied", targetType: "redirect", targetId: "900", meta: { fields: ["from", "to"] } });
  });

  it("409 naming the redirect a member made since, nothing created", async () => {
    const { payload, updates } = fakePayload(redirectRow(), null);
    (payload as unknown as { find: unknown }).find = vi.fn(async () => ({ docs: [{ id: 5, from: "/ancien", to: "/ailleurs" }] }));
    const err = await applyPending(reqFor(payload), 60, []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RedirectExists);
    expect(err).toMatchObject({ status: 409, from: "/ancien", to: "/ailleurs" });
    expect(payload.create).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
  });

  it("redirectOf reads both shapes", () => {
    expect(redirectOf(redirectRow() as never)).toEqual({ from: "/ancien", to: "/nouveau" });
    expect(redirectOf({ fields: { from: "/a", to: "/b" } } as never)).toEqual({ from: "/a", to: "/b" });
  });
});

describe("discardPending", () => {
  it("marks discarded with the reason and who, and logs", async () => {
    const { payload, updates, activity } = fakePayload(pendingRow(), null);
    await discardPending(payload as never, 50, "member", 2);
    expect(updates[0]).toMatchObject({ id: 50, data: { state: "discarded", discardReason: "member", decidedBy: 2 }, overrideAccess: true });
    expect(activity[0]).toMatchObject({ type: "mcp-change-discarded", actor: 2, targetId: "12", meta: { reason: "member" } });
  });

  it("409 when already decided", async () => {
    const { payload } = fakePayload(pendingRow({ state: "discarded" }), null);
    await expect(discardPending(payload as never, 50, "member", 2)).rejects.toMatchObject({ status: 409 });
  });
});

describe("wordDiff", () => {
  const join = (parts: { op: string; text: string }[], keep: string) => parts.filter((p) => p.op === "same" || p.op === keep).map((p) => p.text).join("");

  it("marks removed and added words; each side rebuilds exactly", () => {
    const a = "Le menu était simple et cher.\n\nFin.";
    const b = "Le menu était très simple et raisonnable.\n\nFin.";
    const d = wordDiff(a, b);
    expect(join(d, "removed")).toBe(a);
    expect(join(d, "added")).toBe(b);
    expect(d.filter((p) => p.op === "added").map((p) => p.text.trim())).toEqual(["très", "raisonnable."]);
  });

  it("gives up on huge middles: one removal, one addition", () => {
    const d = wordDiff("a b c d", "w x y z", 4);
    expect(d).toEqual([
      { op: "removed", text: "a b c d" },
      { op: "added", text: "w x y z" },
    ]);
  });
});
