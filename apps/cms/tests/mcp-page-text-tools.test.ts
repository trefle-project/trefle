import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 026-mcp-draft-writes (T046–T048, contracts/mcp-write-tools.md, US5) —
 * `trefle_get_page_texts` / `trefle_set_page_texts` (draft saved and
 * re-exported, published → pending with each text's base, stale refs and
 * pages that do not re-export refused whole) and the page-text applier
 * (patches the *current* page, conflicts, a block gone). The window module
 * is stubbed (its own tests cover it); the export worker is the real one.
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

import { STARTER_TEMPLATES } from "../src/fields/grapesjs/starterTemplates";
import { exportPage, stopExportWorker } from "../src/mcp/gjs-export";
import { PageNotExportable } from "../src/mcp/page-text-blocks";
import { PendingConflict, applyPending, reviewOf } from "../src/mcp/pending";
import { getPageTexts, setPageTexts } from "../src/mcp/tools/page-texts";

type Json = Record<string, unknown>;
type Call = { collection: string; id?: unknown; data?: Json; overrideAccess?: boolean; user?: unknown; where?: unknown };

const member = { id: 2, role: "editor", isActive: true, collection: "users", _strategy: "api-key", mcpKeyId: 7 };
const PROJECT = STARTER_TEMPLATES.subscription[0].projectData as Json;
let saved: { html: string; css: string };

beforeAll(async () => {
  saved = await exportPage(PROJECT);
});
afterAll(() => stopExportWorker());

const page = (over: Json = {}): Json => ({
  id: 20,
  title: "Mariage",
  path: "/mariage",
  status: "draft",
  domain: 1,
  updatedAt: "2026-12-09T10:00:00.000Z",
  builder: { projectData: PROJECT, ...saved },
  form: { fields: [{ name: "email", label: "E-mail", type: "email" }], submitLabel: null },
  ...over,
});

let calls: { create: Call[]; update: Call[]; activity: Json[] };
let docs: Record<number, Json>;

function makeReq() {
  const req: Json = { user: member, context: {} };
  req.payload = {
    config: {},
    logger: { warn: () => {} },
    findByID: async ({ collection }: Call) => (collection === "payload-mcp-api-keys" ? { id: 7, label: "Claude Code" } : null),
    find: async ({ collection, where }: Call) => {
      if (collection === "mcp-pending-changes") return { docs: [] };
      const id = (where as { id?: { equals?: number } } | undefined)?.id?.equals;
      const doc = id != null ? docs[id] : undefined;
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
const answer = (r: unknown) => JSON.parse(text(r)) as Json;
const isError = (r: unknown) => (r as { isError?: boolean }).isError === true;
type Listed = { blocks: { ref: string; kind: string; text: string; readOnly?: string }[]; notice?: string };

beforeEach(() => {
  w.window = { id: 40, key: 7, member: 2, endsAt: "2026-12-09T20:00:00.000Z", writes: 0 };
  calls = { create: [], update: [], activity: [] };
  docs = { 20: page(), 21: page({ id: 21, status: "published" }) };
});

describe("trefle_get_page_texts", () => {
  it("lists the page's blocks with refs, form labels included", async () => {
    const out = (await getPageTexts({ id: 20 }, makeReq())) as Listed & { page: Json };
    expect(out.page).toEqual({ id: 20, title: "Mariage", path: "/mariage", status: "draft", updatedAt: "2026-12-09T10:00:00.000Z" });
    expect(out.blocks.map((b) => [b.kind, b.text])).toEqual([
      ["heading", "Votre titre accrocheur"],
      ["paragraph", "Une phrase de soutien qui donne envie d'agir."],
      ["form-label", "E-mail"],
      ["form-label", ""],
    ]);
    expect(out.blocks[0]!.ref).toMatch(/^p0\.0\.0~[0-9a-f]{8}$/);
    expect(out.notice).toBeUndefined();
  });

  it("not found; a page that does not re-export as served: its builder blocks read-only, its form labels writable", async () => {
    expect(await getPageTexts({ id: 99 }, makeReq())).toEqual({ error: "not-found" });
    docs[20] = page({ builder: { projectData: PROJECT, html: "<h1>Écrite à la main</h1>", css: "" } });
    const out = (await getPageTexts({ id: 20 }, makeReq())) as Listed;
    expect(out.notice).toMatch(/saved once in the editor/);
    expect(out.blocks[0]!.readOnly).toMatch(/editor/);
    expect(out.blocks[2]!.readOnly).toBeUndefined();
  });
});

describe("trefle_set_page_texts", () => {
  async function refs(id = 20) {
    return ((await getPageTexts({ id }, makeReq())) as Listed).blocks.map((b) => b.ref);
  }

  it("a draft page: saved at once, re-exported, only the texts named changed", async () => {
    const [h1, , label, submit] = await refs();
    const r = await setPageTexts(
      { id: 20, changes: [{ ref: h1, text: "Un **mariage** réussi" }, { ref: label, text: "Votre e-mail" }, { ref: submit, text: "Je réserve" }] },
      makeReq(),
    );
    expect(isError(r), text(r)).toBe(false);
    expect(answer(r)).toMatchObject({ saved: "draft", type: "page", id: 20, adminUrl: "https://cms.example/admin/collections/pages/20" });
    const update = calls.update[0]!;
    expect(update).toMatchObject({ collection: "pages", id: 20, overrideAccess: false, user: member });
    const data = update.data as { builder: { html: string; css: string; projectData: Json }; form: Json };
    expect(Object.keys(data).sort()).toEqual(["builder", "form"]);
    expect(data.builder.html).toBe(saved.html.replace("Votre titre accrocheur", "Un <b>mariage</b> réussi"));
    expect(data.builder.css).toBe(saved.css);
    expect(data.form).toEqual({ fields: [{ name: "email", label: "Votre e-mail", type: "email" }], submitLabel: "Je réserve" });
    expect(calls.activity[0]).toMatchObject({ meta: { tool: "trefle_set_page_texts", fields: ["text:p0.0.0", "text:form.fields.0.label", "text:form.submitLabel"], pending: false } });
  });

  it("a published page: a pending change holding each text and its base, the page untouched", async () => {
    const [h1, p] = await refs(21);
    const r = await setPageTexts({ id: 21, changes: [{ ref: h1, text: "Nouveau titre" }, { ref: p, text: "Nouvelle phrase." }] }, makeReq());
    expect(answer(r)).toMatchObject({ saved: "pending", type: "page", id: 21, pendingId: 500 });
    expect(calls.update).toEqual([]);
    expect(calls.create[0]).toMatchObject({
      collection: "mcp-pending-changes",
      data: {
        kind: "update",
        target: { relationTo: "pages", value: 21 },
        fields: {
          "text:p0.0.0": { proposed: "Nouveau titre", base: "Votre titre accrocheur" },
          "text:p0.0.1": { proposed: "Nouvelle phrase.", base: "Une phrase de soutien qui donne envie d'agir." },
        },
      },
    });
  });

  it("refused whole, nothing written: a stale ref, an unknown ref, no change, a page that does not re-export, no window", async () => {
    const [h1] = await refs();
    const cases: [Json, RegExp][] = [
      [{ id: 20, changes: [{ ref: h1, text: "a" }, { ref: "p0.0.1~00000000", text: "b" }] }, /changed since you read it/],
      [{ id: 20, changes: [{ ref: "p0.9~12345678", text: "b" }] }, /changed since you read it/],
      [{ id: 20, changes: [{ ref: h1, text: "Votre titre accrocheur" }] }, /Nothing to change/],
      [{ id: 99, changes: [{ ref: h1, text: "x" }] }, /not found/],
      [{ id: 20, changes: [] }, /changes/],
    ];
    for (const [args, message] of cases) {
      const r = await setPageTexts(args, makeReq());
      expect(isError(r), JSON.stringify(args)).toBe(true);
      expect(text(r)).toMatch(message);
    }
    docs[20] = page({ builder: { projectData: PROJECT, html: "<h1>Écrite à la main</h1>", css: "" } });
    const r = await setPageTexts({ id: 20, changes: [{ ref: h1, text: "x" }] }, makeReq());
    expect(text(r)).toBe("This page must be saved once in the editor before its texts can be changed.");
    w.window = null;
    expect(text(await setPageTexts({ id: 21, changes: [{ ref: h1, text: "x" }] }, makeReq()))).toMatch(/write window/);
    expect(calls.update).toEqual([]);
    expect(calls.create).toEqual([]);
  });
});

// ------------------------------------------------------------------ apply

function fakePayload(row: Json, target: Json | null) {
  const updates: Call[] = [];
  const activity: Json[] = [];
  const payload = {
    logger: { warn: vi.fn() },
    findByID: vi.fn(async ({ collection }: Call) => {
      if (collection === "mcp-pending-changes") return row;
      if (collection === "payload-mcp-api-keys") return { id: 7, label: "Claude Code" };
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
const human = { id: 2, role: "editor", _strategy: "totp" };
const reqFor = (payload: unknown) => ({ payload, user: human, context: {} as Json }) as never;
const textRow = (fields: Json) => ({ id: 60, kind: "update", state: "pending", target: { relationTo: "pages", value: 21 }, key: 7, fields });

/** The published page after a member's own edit in the editor (re-saved: html/css are the editor's export). */
async function editedPage(paragraph: string): Promise<Json> {
  const projectData = structuredClone(PROJECT) as { pages: { frames: { component: { components: { components: { components: { content: string }[] }[] }[] } }[] }[] };
  projectData.pages[0]!.frames[0]!.component.components[0]!.components[1]!.components[0]!.content = paragraph;
  const out = await exportPage(projectData as unknown as Json);
  return page({ id: 21, status: "published", builder: { projectData, ...out } });
}

describe("applying page texts", () => {
  it("patches the current page (a member's unrelated edit kept), as the member", async () => {
    const current = await editedPage("Phrase changée par un membre.");
    const { payload, updates, activity } = fakePayload(textRow({ "text:p0.0.0": { proposed: "Titre de l'assistant", base: "Votre titre accrocheur" } }), current);
    const result = await applyPending(reqFor(payload), 60, []);
    expect(result).toEqual({ collection: "pages", id: 21 });
    const data = updates[0]!.data as { builder: { html: string } };
    expect(updates[0]).toMatchObject({ collection: "pages", id: 21, overrideAccess: false, user: human });
    expect(data.builder.html).toContain("Titre de l'assistant");
    expect(data.builder.html).toContain("Phrase changée par un membre.");
    expect(activity[0]).toMatchObject({ type: "mcp-change-applied", meta: { fields: ["text:p0.0.0"], confirmedConflicts: [] } });
  });

  it("a text a member changed since is a conflict, applied once confirmed; the review shows the current text", async () => {
    const current = await editedPage("Phrase changée par un membre.");
    const row = textRow({ "text:p0.0.1": { proposed: "Phrase de l'assistant.", base: "Une phrase de soutien qui donne envie d'agir." } });
    const a = fakePayload(row, current);
    const err = await applyPending(reqFor(a.payload), 60, []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PendingConflict);
    expect((err as PendingConflict).paths).toEqual(["text:p0.0.1"]);
    expect(a.updates).toEqual([]);

    const review = await reviewOf(a.payload as never, 60);
    expect(review.texts).toEqual({ "text:p0.0.1": "Phrase changée par un membre." });
    expect(review.conflicts).toEqual(["text:p0.0.1"]);

    const b = fakePayload(row, current);
    await applyPending(reqFor(b.payload), 60, ["text:p0.0.1"]);
    expect((b.updates[0]!.data as { builder: { html: string } }).builder.html).toContain("Phrase de l'assistant.");
  });

  it("a block gone from the page: a conflict; once confirmed it is skipped and listed, the rest applied", async () => {
    const current = page({ id: 21, status: "published" });
    const row = textRow({
      "text:p0.5": { proposed: "Perdu", base: "Ancien bloc" },
      "text:form.submitLabel": { proposed: "Envoyer ma demande", base: "" },
    });
    const a = fakePayload(row, current);
    await expect(applyPending(reqFor(a.payload), 60, [])).rejects.toMatchObject({ paths: ["text:p0.5"] });
    const b = fakePayload(row, current);
    const result = await applyPending(reqFor(b.payload), 60, ["text:p0.5"]);
    expect(result).toEqual({ collection: "pages", id: 21, skipped: ["text:p0.5"] });
    expect(b.updates[0]!.data).toEqual({ form: { fields: [{ name: "email", label: "E-mail", type: "email" }], submitLabel: "Envoyer ma demande" } });
    expect(b.activity[0]).toMatchObject({ meta: { skipped: ["text:p0.5"] } });
  });

  it("a page that no longer re-exports as served is refused (409), nothing written", async () => {
    const current = page({ id: 21, status: "published", builder: { projectData: PROJECT, html: "<h1>Écrite à la main</h1>", css: "" } });
    const { payload, updates } = fakePayload(textRow({ "text:p0.0.0": { proposed: "x", base: "Votre titre accrocheur" } }), current);
    const err = await applyPending(reqFor(payload), 60, []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PageNotExportable);
    expect(updates).toEqual([]);
  });
});
