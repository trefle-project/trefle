import { expect, test } from "@playwright/test";

import { siteHost } from "./fixtures";
import {
  CMS_API,
  TOTP_CMS,
  TOTP_SKIP_REASON,
  api,
  callTool,
  sessionHeaders,
  totpMember,
} from "./mcp-totp";

/**
 * 026-mcp-draft-writes (US5; quickstart scenario 7) — an assistant rewrites
 * a page's texts through MCP, with the second factor on (see mcp-totp.ts
 * for the two-cms setup):
 *   - the Docker cms (production image, `next start`) lists the blocks too:
 *     the export worker starts from the server bundle;
 *   - a draft page: two texts and the form's button saved at once; the rest
 *     of its HTML is byte for byte the same; a ref read before is stale;
 *   - a page whose HTML is not the editor's export is refused;
 *   - a published page: pending; nothing public changes before the member
 *     applies from the review screen; then the public page shows it;
 *   - the draft opens in the editor with the new texts.
 */
test.skip(process.env.E2E_TOTP !== "1", TOTP_SKIP_REASON);

const DOCKER_CMS = (process.env.CMS_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const WEB = (process.env.E2E_BASE_URL ?? "http://site-a.localhost:3001").replace(/\/+$/, "");

/**
 * A page as the editor saves it: `HTML`/`CSS` are GrapesJS 0.22's export of
 * `PROJECT` (computed with the cms's export worker), attributes in the order
 * the stored (jsonb) projectData gives back. If GrapesJS changes its export,
 * the tools refuse this page (« saved once in the editor »).
 */
const PROJECT = {
  pages: [
    {
      frames: [
        {
          component: {
            type: "wrapper",
            components: [
              { type: "text", tagName: "h1", components: [{ type: "textnode", content: "Titre d'origine" }] },
              { type: "text", tagName: "p", components: [{ type: "textnode", content: "Paragraphe d'origine." }] },
              { type: "link", tagName: "a", attributes: { href: "#form" }, components: [{ type: "textnode", content: "Je m'inscris" }] },
              { tagName: "div", attributes: { "data-block": "lead-form", id: "form" } },
            ],
          },
        },
      ],
    },
  ],
};
const HTML =
  '<div><h1>Titre d\'origine</h1><p>Paragraphe d\'origine.</p><a href="#form">Je m\'inscris</a><div id="form" data-block="lead-form"></div></div>';
const CSS = "* { box-sizing: border-box; } body {margin: 0;}";
const FORM = {
  fields: [{ name: "email", label: "Email", type: "email", required: true }],
  submitLabel: "Envoyer",
  successMessage: "Merci",
  consentPurposeText: "J'accepte d'être recontacté(e).",
  privacyNoticeUrl: "/privacy",
  privacyNoticeVersion: "2026-01",
};

type Block = { ref: string; kind: string; text: string; readOnly?: string };

test("an assistant rewrites a page's texts; a published page changes only once the member applies", async ({ browser }) => {
  test.setTimeout(240_000);
  const m = await totpMember(browser, "e2e-mcp-texts");
  const { page } = m;
  const run = Date.now();
  const pageIds: number[] = [];
  const pendingIds: number[] = [];
  const closers: (() => Promise<void>)[] = [];

  try {
    const auth = { token: m.adminToken };
    const domains = (await api(CMS_API, `/domains?where[hostname][equals]=${siteHost()}&limit=1&depth=0`, auth).then((r) => r.json())) as {
      docs: { id: number }[];
    };
    const domain = domains.docs[0]?.id;
    expect(domain, `the dev data needs the domain ${siteHost()}`).toBeTruthy();
    const languages = (await api(CMS_API, "/languages?limit=1&depth=0", auth).then((r) => r.json())) as { docs: { id: number }[] };
    const newPage = async (status: "draft" | "published", path: string, html = HTML) => {
      const res = await api(CMS_API, "/pages", {
        ...auth,
        method: "POST",
        body: JSON.stringify({
          title: `E2E textes ${status} ${run}`,
          domain,
          language: languages.docs[0]!.id,
          path,
          status,
          builder: { projectData: PROJECT, html, css: CSS },
          form: FORM,
        }),
      });
      expect(res.status, await res.clone().text()).toBe(201);
      const id = ((await res.json()) as { doc: { id: number } }).doc.id;
      pageIds.push(id);
      return id;
    };
    const draftId = await newPage("draft", `/e2e-textes-draft-${run}`);
    const livePath = `/e2e-textes-live-${run}`;
    const liveId = await newPage("published", livePath);
    const handId = await newPage("draft", `/e2e-textes-main-${run}`, "<h1>Titre d'origine</h1><p>Écrite à la main.</p>");

    const key = await m.createKey("E2E page texts key");
    const client = await m.connect(key.secretKey);
    closers.push(() => client.close());

    // --- the production image reads the blocks too (worker started by `next start`) ---
    const docker = await m.connect(key.secretKey, DOCKER_CMS);
    closers.push(() => docker.close());
    const fromImage = (await callTool(docker, "trefle_get_page_texts", { id: draftId })) as { blocks?: Block[]; error?: string };
    expect(fromImage.error, JSON.stringify(fromImage)).toBeUndefined();
    expect(fromImage.blocks!.map((b) => [b.kind, b.text])).toEqual([
      ["heading", "Titre d'origine"],
      ["paragraph", "Paragraphe d'origine."],
      ["button", "Je m'inscris"],
      ["form-label", "Email"],
      ["form-label", "Envoyer"],
    ]);

    expect((await m.openWindow(key.id)).status()).toBe(201);

    // --- a draft page: saved at once; the rest of its HTML unchanged ---
    const read = (await callTool(client, "trefle_get_page_texts", { id: draftId })) as { blocks: Block[] };
    const [h1, p, button, , submit] = read.blocks;
    const draft = await callTool(client, "trefle_set_page_texts", {
      id: draftId,
      changes: [
        { ref: h1!.ref, text: "Un **nouveau** titre" },
        { ref: button!.ref, text: "Je réserve" },
        { ref: submit!.ref, text: "Recevoir l'offre" },
      ],
    });
    expect(draft, JSON.stringify(draft)).toMatchObject({ ok: true, saved: "draft", type: "page", id: draftId });
    const stored = (await api(CMS_API, `/pages/${draftId}?depth=0`, auth).then((r) => r.json())) as {
      builder: { html: string; css: string };
      form: { submitLabel: string; fields: { label: string }[] };
    };
    expect(stored.builder.html).toBe(
      HTML.replace("Titre d'origine", "Un <b>nouveau</b> titre").replace(">Je m'inscris<", ">Je réserve<"),
    );
    expect(stored.builder.css).toBe(CSS);
    expect(stored.form.submitLabel).toBe("Recevoir l'offre");
    expect(stored.form.fields[0]!.label).toBe("Email");

    // A ref read before the change is stale: the whole call is refused.
    const stale = await callTool(client, "trefle_set_page_texts", {
      id: draftId,
      changes: [{ ref: p!.ref, text: "OK" }, { ref: h1!.ref, text: "Encore" }],
    });
    expect(stale.error).toMatch(/changed since you read it/);

    // A page whose HTML is not the editor's export.
    const handRefs = (await callTool(client, "trefle_get_page_texts", { id: handId })) as { blocks: Block[]; notice?: string };
    expect(handRefs.notice).toMatch(/saved once in the editor/);
    const hand = await callTool(client, "trefle_set_page_texts", { id: handId, changes: [{ ref: handRefs.blocks[0]!.ref, text: "x" }] });
    expect(hand.error).toBe("This page must be saved once in the editor before its texts can be changed.");

    // --- a published page: pending; applied by the member from the review ---
    const liveBlocks = ((await callTool(client, "trefle_get_page_texts", { id: liveId })) as { blocks: Block[] }).blocks;
    const sentence = `Paragraphe de l'assistant ${run}.`;
    const pending = await callTool(client, "trefle_set_page_texts", { id: liveId, changes: [{ ref: liveBlocks[1]!.ref, text: sentence }] });
    expect(pending, JSON.stringify(pending)).toMatchObject({ ok: true, saved: "pending", type: "page", id: liveId });
    pendingIds.push(pending.pendingId as number);
    expect(await (await fetch(`${WEB}${livePath}`)).text()).not.toContain(sentence);

    await page.goto(`${TOTP_CMS}/admin/collections/mcp-pending-changes/${pending.pendingId}`, { waitUntil: "domcontentloaded" });
    const row = page.locator(`tr[data-path="text:p0.1"]`);
    await expect(row).toContainText("Texte de la page « Paragraphe d'origine. »", { timeout: 30_000 });
    await expect(row).toContainText(sentence);
    await page.getByRole("button", { name: "Appliquer (mis en ligne aussitôt)" }).click();
    await expect(page.getByText("Modification appliquée.")).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(async () => (await fetch(`${WEB}${livePath}`)).text(), { timeout: 30_000, message: "public page shows the applied text" })
      .toContain(sentence);

    // --- the draft opens in the editor with its new texts ---
    await page.goto(`${TOTP_CMS}/admin/collections/pages/${draftId}`, { waitUntil: "domcontentloaded" });
    const canvas = page.frameLocator("iframe.gjs-frame");
    await expect(canvas.locator("h1")).toHaveText("Un nouveau titre", { timeout: 60_000 });
    await expect(canvas.locator("h1 b")).toHaveText("nouveau");
    await expect(canvas.locator("a[href='#form']")).toHaveText("Je réserve");
  } finally {
    for (const id of pendingIds) {
      await page.request.post(`${TOTP_CMS}/api/mcp-pending-changes/${id}/discard`, { headers: sessionHeaders, data: {} }).catch(() => {});
    }
    for (const close of closers) await close().catch(() => {});
    for (const id of pageIds) await api(CMS_API, `/pages/${id}`, { method: "DELETE", token: m.adminToken });
    await m.cleanup();
  }
});
