import { expect, test } from "@playwright/test";

import { siteHost } from "./fixtures";
import { CMS_API, TOTP_CMS, TOTP_SKIP_REASON, api, callTool, sessionHeaders, totpMember } from "./mcp-totp";

/**
 * 026-mcp-draft-writes (T050; quickstart, the whole lot in one pass) — with
 * the second factor on (see mcp-totp.ts for the two-cms setup):
 *   - a member's key: no window, a write is refused;
 *   - the member opens a window with their code; the assistant writes a draft
 *     article and changes a published page's meta description (pending);
 *   - the member applies the pending change: the public page carries it;
 *   - the member closes the window: writing is refused again, reading still works.
 */
test.skip(process.env.E2E_TOTP !== "1", TOTP_SKIP_REASON);

const PROJECT = {
  pages: [
    {
      frames: [
        {
          component: {
            type: "wrapper",
            components: [{ tagName: "h1" }, { tagName: "div", attributes: { "data-block": "lead-form", id: "form" } }],
          },
        },
      ],
    },
  ],
};
const FORM = {
  fields: [{ name: "email", label: "Email", type: "email", required: true }],
  submitLabel: "Envoyer",
  successMessage: "Merci",
  consentPurposeText: "J'accepte d'être recontacté(e).",
  privacyNoticeUrl: "/privacy",
  privacyNoticeVersion: "2026-01",
};

const WEB = (process.env.E2E_BASE_URL ?? "http://site-a.localhost:3001").replace(/\/+$/, "");
const NO_WINDOW = /write window/i;

test("an assistant writes only inside a member's window, and a published change goes live once the member applies it", async ({ browser }) => {
  test.setTimeout(240_000);
  const m = await totpMember(browser, "e2e-mcp-writes");
  const { page } = m;
  const run = Date.now();
  const auth = { token: m.adminToken };
  const pageIds: number[] = [];
  const articleIds: number[] = [];
  const pendingIds: number[] = [];
  let close = async () => {};

  try {
    const domains = (await api(CMS_API, `/domains?where[hostname][equals]=${siteHost()}&limit=1&depth=0`, auth).then((r) => r.json())) as {
      docs: { id: number }[];
    };
    const domain = domains.docs[0]?.id;
    expect(domain, `the dev data needs the domain ${siteHost()}`).toBeTruthy();
    const languages = (await api(CMS_API, "/languages?limit=1&depth=0", auth).then((r) => r.json())) as { docs: { id: number }[] };
    const categories = (await api(CMS_API, "/categories?limit=1&depth=0", auth).then((r) => r.json())) as { docs: { id: number; domain: number }[] };
    const category = categories.docs[0];
    expect(category, "the dev data needs one blog category").toBeTruthy();

    const livePath = `/e2e-writes-${run}`;
    const created = await api(CMS_API, "/pages", {
      ...auth,
      method: "POST",
      body: JSON.stringify({
        title: `E2E writes ${run}`,
        domain,
        language: languages.docs[0]!.id,
        path: livePath,
        status: "published",
        builder: { projectData: PROJECT, html: `<h1>Writes</h1><div data-block="lead-form" id="form"></div>`, css: "" },
        form: FORM,
        seo: { metaTitle: "Avant", metaDescription: "Description d'avant" },
      }),
    });
    expect(created.status, await created.clone().text()).toBe(201);
    const liveId = ((await created.json()) as { doc: { id: number } }).doc.id;
    pageIds.push(liveId);

    const key = await m.createKey("E2E writes key");
    const client = await m.connect(key.secretKey);
    close = () => client.close();
    const article = { domain: category!.domain, category: category!.id, title: `E2E writes article ${run}`, markdown: "Un **bon** repas." };

    // --- no window: refused ---
    expect(await callTool(client, "trefle_write_status")).toMatchObject({ window: null });
    expect((await callTool(client, "trefle_create_article", article)).error).toMatch(NO_WINDOW);

    // --- the member opens a window; a draft article and a pending SEO change ---
    const opened = await m.openWindow(m.keyIds[0]!);
    expect(opened.status(), await opened.text()).toBe(201);
    const windowId = ((await opened.json()) as { id: number }).id;

    const draft = await callTool(client, "trefle_create_article", article);
    expect(draft, JSON.stringify(draft)).toMatchObject({ ok: true, saved: "draft", type: "article" });
    articleIds.push(draft.id as number);

    const description = `Description proposee par l assistant ${run}`;
    const seo = await callTool(client, "trefle_set_seo", { target: { type: "page", id: liveId }, metaDescription: description });
    expect(seo, JSON.stringify(seo)).toMatchObject({ ok: true, saved: "pending", type: "page", id: liveId });
    pendingIds.push(seo.pendingId as number);
    const before = await (await fetch(`${WEB}${livePath}`)).text();
    expect(before).not.toContain(description);

    // --- the member applies it: live on the public page ---
    const applied = await page.request.post(`${TOTP_CMS}/api/mcp-pending-changes/${seo.pendingId}/apply`, { headers: sessionHeaders, data: { confirm: [] } });
    expect(applied.status(), await applied.text()).toBe(200);
    pendingIds.length = 0;
    await expect
      .poll(async () => (await fetch(`${WEB}${livePath}`)).text(), { timeout: 30_000, message: "public page shows the applied description" })
      .toContain(`<meta name="description" content="${description}"`);

    // --- the member closes the window: writing refused again, reading still works ---
    const closed = await page.request.post(`${TOTP_CMS}/api/mcp-write-windows/${windowId}/close`, { headers: sessionHeaders });
    expect(closed.status(), await closed.text()).toBe(200);
    expect(await callTool(client, "trefle_write_status")).toMatchObject({ window: null });
    expect((await callTool(client, "trefle_set_seo", { target: { type: "page", id: liveId }, metaTitle: "Après" })).error).toMatch(NO_WINDOW);
    expect(await callTool(client, "trefle_get_article", { id: draft.id })).toMatchObject({ status: "draft", title: article.title });
  } finally {
    await close();
    for (const id of pendingIds)
      await page.request.post(`${TOTP_CMS}/api/mcp-pending-changes/${id}/discard`, { headers: sessionHeaders }).catch(() => null);
    for (const id of articleIds) await api(CMS_API, `/articles/${id}`, { method: "DELETE", token: m.adminToken });
    for (const id of pageIds) await api(CMS_API, `/pages/${id}`, { method: "DELETE", token: m.adminToken });
    await page.context().close();
    await m.cleanup();
  }
});
