import { expect, test } from "@playwright/test";

import { CMS_API, TOTP_CMS, TOTP_SKIP_REASON, api, callTool, sessionHeaders, totpMember } from "./mcp-totp";

/**
 * 026-mcp-draft-writes (US2, US6; quickstart scenarios 3, 4, 10) — an
 * assistant writes blog articles through MCP, end to end, with the second
 * factor on (see mcp-totp.ts for the two-cms setup):
 *   - no window: refused; with one, a new article is a draft (Markdown in,
 *     table kept as text and reported), read back with lot 1's tool;
 *   - a draft is changed in place; no way to publish;
 *   - once the member published it, the assistant's change waits as a
 *     pending change; the member changed the title meanwhile, so the review
 *     flags it and « Appliquer » needs a tick; applied, the article carries
 *     the change and « Dernière modification par l'assistant »;
 *   - a second pending change is discarded when the member unpublishes, a
 *     third when the member deletes the article.
 */
test.skip(process.env.E2E_TOTP !== "1", TOTP_SKIP_REASON);

test("an assistant drafts an article, its change to the published article waits for review, the member applies it", async ({ browser }) => {
  test.setTimeout(240_000);
  const m = await totpMember(browser, "e2e-mcp-articles");
  const { page } = m;
  const articleIds: number[] = [];
  let close = async () => {};

  try {
    const categories = (await api(CMS_API, "/categories?limit=1&depth=0", { token: m.adminToken }).then((r) => r.json())) as { docs: { id: number; domain: number }[] };
    const category = categories.docs[0];
    expect(category, "the dev data needs one blog category").toBeTruthy();
    const domain = category!.domain;

    const key = await m.createKey("E2E articles key");
    const client = await m.connect(key.secretKey);
    close = () => client.close();
    const draft = { domain, category: category!.id, title: `E2E assistant article ${Date.now()}`, markdown: "## Le menu\n\nUn **bon** repas.\n\n- entrée\n- plat\n\n| a | b |\n| --- | --- |\n| 1 | 2 |" };

    // --- no window: refused, nothing written ---
    const refused = await callTool(client, "trefle_create_article", draft);
    expect(refused.error).toMatch(/^Writing needs a write window/);

    // --- window open: a draft from Markdown ---
    expect((await m.openWindow(key.id)).status()).toBe(201);
    const created = await callTool(client, "trefle_create_article", draft);
    expect(created, JSON.stringify(created)).toMatchObject({ ok: true, saved: "draft", type: "article", dropped: ["table"] });
    const id = created.id as number;
    articleIds.push(id);
    expect((created.window as { writesLeft: number }).writesLeft).toBe(199);
    const read = await callTool(client, "trefle_get_article", { id });
    expect(read).toMatchObject({ status: "draft", title: draft.title });
    expect(read.body).toContain("## Le menu\n\nUn **bon** repas.\n\n- entrée\n- plat");

    // --- a draft changes in place; no status input ---
    expect(await callTool(client, "trefle_update_article", { id, excerpt: "Résumé de l'assistant" })).toMatchObject({ ok: true, saved: "draft" });
    expect((await callTool(client, "trefle_update_article", { id, status: "published" })).error).toBeTruthy();

    // --- the member publishes it; the assistant's next change waits ---
    const publish = await page.request.patch(`${TOTP_CMS}/api/articles/${id}`, { headers: sessionHeaders, data: { status: "published" } });
    expect(publish.status(), await publish.text()).toBe(200);
    const v2 = `${draft.title} — v2`;
    const pending = await callTool(client, "trefle_update_article", { id, title: v2, markdown: "## Le menu\n\nUn **très bon** repas." });
    expect(pending, JSON.stringify(pending)).toMatchObject({ ok: true, saved: "pending" });
    expect(pending.reviewUrl).toMatch(new RegExp(`/admin/collections/mcp-pending-changes/${pending.pendingId}$`));
    const live = (await api(CMS_API, `/articles/${id}?depth=0`, { token: m.adminToken }).then((r) => r.json())) as { title: string };
    expect(live.title).toBe(draft.title);

    // --- meanwhile the member edits the title: the review flags it ---
    expect((await page.request.patch(`${TOTP_CMS}/api/articles/${id}`, { headers: sessionHeaders, data: { title: `${draft.title} (member)` } })).status()).toBe(200);
    await page.goto(`${TOTP_CMS}/admin/collections/mcp-pending-changes/${pending.pendingId}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Modification proposée par l'assistant" })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('tr[data-path="title"]')).toContainText("Modifié depuis");
    await expect(page.locator('tr[data-path="body"] ins')).toContainText("très");
    const applyButton = page.getByRole("button", { name: "Appliquer (mis en ligne aussitôt)" });
    await expect(applyButton).toBeDisabled();
    await page.getByRole("checkbox").check();
    await applyButton.click();
    await expect(page.getByText("Modification appliquée.")).toBeVisible({ timeout: 15_000 });

    const applied = (await (await page.request.get(`${TOTP_CMS}/api/articles/${id}?depth=0`, { headers: sessionHeaders })).json()) as {
      title: string;
      status: string;
      mcpLastChange?: { keyLabel?: string; at?: string };
    };
    expect(applied).toMatchObject({ title: v2, status: "published", mcpLastChange: { keyLabel: "E2E articles key" } });
    const after = await callTool(client, "trefle_get_article", { id });
    expect(after.body).toContain("Un **très bon** repas.");
    await page.goto(`${TOTP_CMS}/admin/collections/articles/${id}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/Dernière modification par l'assistant \(E2E articles key\)/)).toBeVisible({ timeout: 30_000 });

    // --- the assistant sees its change as applied ---
    const appliedList = (await callTool(client, "trefle_list_pending_changes", { state: "applied" })) as { docs: { id: number }[] };
    expect(appliedList.docs.map((d) => d.id)).toContain(pending.pendingId);

    // --- a second change waits; the menu counts it; unpublishing discards it ---
    const second = await callTool(client, "trefle_update_article", { id, seo: { metaTitle: "Un titre SEO" } });
    expect(second).toMatchObject({ saved: "pending" });
    await page.goto(`${TOTP_CMS}/admin/collections/articles/${id}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Modification de l'assistant en attente")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('a[href$="/collections/mcp-pending-changes"][data-trefle-count]').first()).toBeAttached({ timeout: 15_000 });
    expect((await page.request.patch(`${TOTP_CMS}/api/articles/${id}`, { headers: sessionHeaders, data: { status: "draft" } })).status()).toBe(200);
    const discarded = (await callTool(client, "trefle_list_pending_changes", { state: "discarded" })) as { docs: { id: number }[] };
    expect(discarded.docs.map((d) => d.id)).toContain(second.pendingId);

    // --- published again with a waiting change, then deleted by the member: the change is discarded too ---
    expect((await page.request.patch(`${TOTP_CMS}/api/articles/${id}`, { headers: sessionHeaders, data: { status: "published" } })).status()).toBe(200);
    const third = await callTool(client, "trefle_update_article", { id, excerpt: "Encore" });
    expect(third).toMatchObject({ saved: "pending" });
    const { path } = (await api(CMS_API, `/articles/${id}?depth=0`, { token: m.adminToken }).then((r) => r.json())) as { path: string };
    const started = Date.now();
    expect((await page.request.delete(`${TOTP_CMS}/api/articles/${id}`, { headers: sessionHeaders })).status()).toBe(200);
    expect(Date.now() - started, "no wait on the item's own transaction").toBeLessThan(10_000);
    articleIds.splice(articleIds.indexOf(id), 1);
    // A deleted published article leaves a redirect to the blog home (024): not kept in the dev data.
    await api(CMS_API, `/redirects?where[from][equals]=${encodeURIComponent(path)}&where[domain][equals]=${domain}`, { method: "DELETE", token: m.adminToken });
    const afterDelete = (await callTool(client, "trefle_list_pending_changes", { state: "discarded" })) as { docs: { id: number }[] };
    expect(afterDelete.docs.map((d) => d.id)).toContain(third.pendingId);

    // --- the trace: writes (paths only) and the apply ---
    const log = (await (
      await page.request.get(`${TOTP_CMS}/api/activity-log?where[targetId][equals]=${id}&where[type][in]=mcp-write,mcp-change-applied,mcp-change-discarded&limit=20&depth=0`, {
        headers: sessionHeaders,
      })
    ).json()) as { docs: { type: string; meta?: Record<string, unknown> }[] };
    const types = log.docs.map((d) => d.type);
    expect(types.filter((t) => t === "mcp-write")).toHaveLength(5);
    expect(types).toContain("mcp-change-applied");
    expect(types).toContain("mcp-change-discarded");
    expect(JSON.stringify(log.docs)).not.toContain("très bon");
  } finally {
    await close();
    for (const id of articleIds) await api(CMS_API, `/articles/${id}`, { method: "DELETE", token: m.adminToken });
    await m.page.context().close();
    await m.cleanup();
  }
});
