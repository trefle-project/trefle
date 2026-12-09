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
 * 026-mcp-draft-writes (US3, US4; quickstart scenarios 5, 6) — an assistant
 * sets SEO fields and proposes redirects through MCP, with the second factor
 * on (see mcp-totp.ts for the two-cms setup):
 *   - SEO of a draft page: saved at once; a 300-character description gives
 *     a warning, 600 is refused;
 *   - SEO of a published page: pending; applied by the member, it is on the
 *     page;
 *   - three redirects on one domain, one with an old address that already
 *     redirects: two pending, one refused naming the existing redirect;
 *     nothing redirects before a member applies; once applied, the old
 *     address answers a permanent redirect (308, the renderer's
 *     `permanentRedirect`; 301 accepted too).
 */
test.skip(process.env.E2E_TOTP !== "1", TOTP_SKIP_REASON);

/** A publishable page: one lead form (the publish guard counts it in projectData). */
const PROJECT = {
  pages: [
    {
      frames: [
        {
          component: {
            type: "wrapper",
            components: [
              { tagName: "h1" },
              { tagName: "div", attributes: { "data-block": "lead-form", id: "form" } },
            ],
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

const PERMANENT = [301, 308];

const WEB = (process.env.E2E_BASE_URL ?? "http://site-a.localhost:3001").replace(/\/+$/, "");

test("an assistant sets SEO fields and proposes redirects; nothing is live until the member applies", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const m = await totpMember(browser, "e2e-mcp-seo");
  const { page } = m;
  const run = Date.now();
  const pageIds: number[] = [];
  const redirectIds: number[] = [];
  const pendingIds: number[] = [];
  let close = async () => {};

  try {
    const auth = { token: m.adminToken };
    const domains = (await api(
      CMS_API,
      `/domains?where[hostname][equals]=${siteHost()}&limit=1&depth=0`,
      auth,
    ).then((r) => r.json())) as { docs: { id: number }[] };
    const domain = domains.docs[0]?.id;
    expect(domain, `the dev data needs the domain ${siteHost()}`).toBeTruthy();
    const languages = (await api(CMS_API, "/languages?limit=1&depth=0", auth).then((r) =>
      r.json(),
    )) as { docs: { id: number }[] };
    const newPage = async (status: "draft" | "published", path: string) => {
      const res = await api(CMS_API, "/pages", {
        ...auth,
        method: "POST",
        body: JSON.stringify({
          title: `E2E SEO ${status} ${run}`,
          domain,
          language: languages.docs[0]!.id,
          path,
          status,
          builder: {
            projectData: PROJECT,
            html: `<h1>SEO ${status}</h1><div data-block="lead-form" id="form"></div>`,
            css: "",
          },
          form: FORM,
          seo: { metaTitle: "Avant", metaDescription: "Description d'avant" },
        }),
      });
      expect(res.status, await res.clone().text()).toBe(201);
      const id = ((await res.json()) as { doc: { id: number } }).doc.id;
      pageIds.push(id);
      return id;
    };
    const draftId = await newPage("draft", `/e2e-seo-draft-${run}`);
    const livePath = `/e2e-seo-live-${run}`;
    const liveId = await newPage("published", livePath);

    const key = await m.createKey("E2E SEO key");
    const client = await m.connect(key.secretKey);
    close = () => client.close();
    expect((await m.openWindow(key.id)).status()).toBe(201);

    // --- draft page: saved at once; long description warned, too long refused ---
    const draft = await callTool(client, "trefle_set_seo", {
      target: { type: "page", id: draftId },
      metaTitle: "Titre de l'assistant",
      metaDescription: "d".repeat(300),
    });
    expect(draft, JSON.stringify(draft)).toMatchObject({
      ok: true,
      saved: "draft",
      type: "page",
      id: draftId,
    });
    expect((draft.warnings as string[]).join(" ")).toMatch(/300 characters/);
    const tooLong = await callTool(client, "trefle_set_seo", {
      target: { type: "page", id: draftId },
      metaDescription: "d".repeat(600),
    });
    expect(tooLong.error).toMatch(/metaDescription/);
    const stored = (await api(CMS_API, `/pages/${draftId}?depth=0`, auth).then((r) =>
      r.json(),
    )) as { seo: { metaTitle: string; metaDescription: string } };
    expect(stored.seo).toMatchObject({
      metaTitle: "Titre de l'assistant",
      metaDescription: "d".repeat(300),
    });

    // --- published page: pending; applied by the member, on the page ---
    const description = `Description proposée ${run}`;
    const pending = await callTool(client, "trefle_set_seo", {
      target: { type: "page", id: liveId },
      metaDescription: description,
    });
    expect(pending, JSON.stringify(pending)).toMatchObject({
      ok: true,
      saved: "pending",
      type: "page",
      id: liveId,
    });
    expect(
      (
        (await api(CMS_API, `/pages/${liveId}?depth=0`, auth).then((r) => r.json())) as {
          seo: { metaDescription: string };
        }
      ).seo.metaDescription,
    ).toBe("Description d'avant");
    const applySeo = await page.request.post(
      `${TOTP_CMS}/api/mcp-pending-changes/${pending.pendingId}/apply`,
      { headers: sessionHeaders, data: { confirm: [] } },
    );
    expect(applySeo.status(), await applySeo.text()).toBe(200);
    const appliedPage = (await api(CMS_API, `/pages/${liveId}?depth=0`, auth).then((r) =>
      r.json(),
    )) as { seo: { metaDescription: string; metaTitle: string } };
    expect(appliedPage.seo).toMatchObject({ metaDescription: description, metaTitle: "Avant" });
    await expect
      .poll(async () => (await fetch(`${WEB}${livePath}`)).text(), {
        timeout: 30_000,
        message: "public page shows the applied description",
      })
      .toContain(`<meta name="description" content="${description}"`);

    // --- three redirects on one domain: one old address already redirects ---
    const existing = await api(CMS_API, "/redirects", {
      ...auth,
      method: "POST",
      body: JSON.stringify({ domain, from: `/e2e-old-0-${run}`, to: "/", source: "manual" }),
    });
    expect(existing.status, await existing.clone().text()).toBe(201);
    redirectIds.push(((await existing.json()) as { doc: { id: number } }).doc.id);

    const r1 = await callTool(client, "trefle_add_redirect", {
      domain,
      from: `/e2e-old-1-${run}`,
      to: livePath,
    });
    const r2 = await callTool(client, "trefle_add_redirect", {
      domain,
      from: `/e2e-old-2-${run}`,
      to: livePath,
    });
    const r3 = await callTool(client, "trefle_add_redirect", {
      domain,
      from: `/e2e-old-0-${run}`,
      to: livePath,
    });
    for (const r of [r1, r2]) if (typeof r.pendingId === "number") pendingIds.push(r.pendingId);
    expect(r1, JSON.stringify(r1)).toMatchObject({ ok: true, saved: "pending", type: "redirect" });
    expect(r2).toMatchObject({ ok: true, saved: "pending", type: "redirect" });
    expect(r3.error).toMatch(new RegExp(`/e2e-old-0-${run} already redirects to /`));
    // The same old address twice: the second names the waiting one.
    const again = await callTool(client, "trefle_add_redirect", {
      domain,
      from: `/e2e-old-1-${run}`,
      to: "/ailleurs",
    });
    expect(again.error).toMatch(new RegExp(`pending change ${r1.pendingId}`));

    // Nothing redirects before a member applies.
    for (const n of [1, 2]) {
      const res = await fetch(`${WEB}/e2e-old-${n}-${run}`, { redirect: "manual" });
      expect(PERMANENT, `old address ${n} before apply`).not.toContain(res.status);
    }

    // The review names the redirect; the member applies one.
    await page.goto(`${TOTP_CMS}/admin/collections/mcp-pending-changes/${r1.pendingId}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText(`Nouvelle redirection : /e2e-old-1-${run} → ${livePath}`),
    ).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Appliquer (mis en ligne aussitôt)" }).click();
    await expect(page.getByText("Modification appliquée.")).toBeVisible({ timeout: 15_000 });

    const made = (await api(
      CMS_API,
      `/redirects?where[from][equals]=${encodeURIComponent(`/e2e-old-1-${run}`)}&where[domain][equals]=${domain}&depth=0`,
      auth,
    ).then((r) => r.json())) as {
      docs: { id: number; to: string; source: string }[];
    };
    expect(made.docs[0]).toMatchObject({ to: livePath, source: "manual" });
    redirectIds.push(made.docs[0]!.id);
    await expect
      .poll(
        async () =>
          PERMANENT.includes(
            (await fetch(`${WEB}/e2e-old-1-${run}`, { redirect: "manual" })).status,
          ),
        { timeout: 30_000, message: "the applied redirect is permanent" },
      )
      .toBe(true);
    expect(PERMANENT).not.toContain(
      (await fetch(`${WEB}/e2e-old-2-${run}`, { redirect: "manual" })).status,
    );

    // A manual redirect made since the proposal: applying the other one is refused, naming it.
    const manual = await api(CMS_API, "/redirects", {
      ...auth,
      method: "POST",
      body: JSON.stringify({ domain, from: `/e2e-old-2-${run}`, to: "/manuel", source: "manual" }),
    });
    redirectIds.push(((await manual.json()) as { doc: { id: number } }).doc.id);
    const late = await page.request.post(
      `${TOTP_CMS}/api/mcp-pending-changes/${r2.pendingId}/apply`,
      { headers: sessionHeaders, data: { confirm: [] } },
    );
    expect(late.status()).toBe(409);
    expect(((await late.json()) as { error: string }).error).toMatch(/\/manuel/);
    expect(
      (
        await page.request.post(`${TOTP_CMS}/api/mcp-pending-changes/${r2.pendingId}/discard`, {
          headers: sessionHeaders,
        })
      ).status(),
    ).toBe(200);
  } finally {
    await close();
    // Still-pending redirects of this run (after a failure): discarded, as a member would.
    for (const id of pendingIds)
      await page.request
        .post(`${TOTP_CMS}/api/mcp-pending-changes/${id}/discard`, { headers: sessionHeaders })
        .catch(() => null);
    for (const id of redirectIds)
      await api(CMS_API, `/redirects/${id}`, { method: "DELETE", token: m.adminToken });
    for (const id of pageIds)
      await api(CMS_API, `/pages/${id}`, { method: "DELETE", token: m.adminToken });
    await m.page.context().close();
    await m.cleanup();
  }
});
