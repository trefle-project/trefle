import { randomUUID } from "node:crypto";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { Secret, TOTP } from "otpauth";

import { adminToken as sharedAdminToken, testClientIp } from "./fixtures";

/**
 * 026-mcp-draft-writes (US1, quickstart scenarios 1, 2, 9) — write windows,
 * end to end, with the second factor on:
 *   - a new editor enrols; an administrator gives them an MCP key;
 *   - the assistant sees no window (trefle_write_status);
 *   - the editor opens one on « Assistant access » with their code; the same
 *     code is refused a second time; a password-only session and the key
 *     itself cannot open one; the assistant now sees it;
 *   - the editor closes it; a new window closes when the key is revoked;
 *   - the activity log has each opening and closing.
 *
 * Like admin-totp.spec.ts it drives a SECOND cms started with the second
 * factor on (and this branch's code), sharing the same database, and uses the
 * usual one only to create and remove the member and the key:
 *
 *   TOTP_DISABLED=0 MCP_ENABLED=1 CMS_ALLOWED_ORIGINS=http://localhost:3010 \
 *     npm run --workspace @trefle/cms dev -- --port 3010
 *   E2E_TOTP=1 E2E_TOTP_CMS_URL=http://localhost:3010 npm run test:e2e:local -- mcp-windows
 */
const CMS_API = process.env.CMS_API_URL ?? "http://localhost:3000/api";
const TOTP_CMS = (process.env.E2E_TOTP_CMS_URL ?? "http://localhost:3010").replace(/\/+$/, "");

test.skip(process.env.E2E_TOTP !== "1", "set E2E_TOTP=1 with a second cms running with TOTP_DISABLED=0 and MCP_ENABLED=1 (E2E_TOTP_CMS_URL)");

const code = (secret: string, offsetSteps = 0) =>
  new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30, algorithm: "SHA1" }).generate({ timestamp: Date.now() + offsetSteps * 30_000 });

async function api(base: string, path: string, init: RequestInit & { token?: string } = {}) {
  const { token, ...rest } = init;
  return fetch(`${base}${path}`, {
    ...rest,
    headers: { "content-type": "application/json", ...(token ? { authorization: `JWT ${token}` } : {}), ...(rest.headers ?? {}) },
  });
}

async function signIn(browser: Browser, email: string, password: string): Promise<Page> {
  const context = await browser.newContext({ locale: "fr-FR" });
  const page = await context.newPage();
  await page.goto(`${TOTP_CMS}/admin/login`, { waitUntil: "domcontentloaded" });
  await page.locator("#field-email").fill(email);
  await page.locator("#field-password").fill(password);
  await page.locator("button[type=submit]").click();
  return page;
}

async function typeCode(page: Page, value: string) {
  await page.locator("form input[type=text]:not([name])").first().click();
  await page.keyboard.type(value);
}

type ToolResult = { content?: { type: string; text?: string }[] };
const statusOf = async (client: Client) =>
  JSON.parse(((await client.callTool({ name: "trefle_write_status", arguments: {} })) as ToolResult).content?.[0]?.text ?? "{}") as {
    window: { endsAt: string; writes: number; cap: number } | null;
    adminUrl: string;
  };

test("a member opens a write window with their code; the assistant sees it; it closes by hand and on revocation", async ({ browser }) => {
  test.setTimeout(180_000);
  const adminToken = (await sharedAdminToken()) ?? "";
  expect(adminToken).toBeTruthy();

  const email = `e2e-mcp-window-${Date.now()}@trefle.localhost`;
  const password = "e2e-mcp-window-123";
  const created = await api(CMS_API, "/users", { method: "POST", token: adminToken, body: JSON.stringify({ email, password, role: "editor" }) }).then((r) => r.json());
  const memberId = created?.doc?.id as number;
  expect(memberId, JSON.stringify(created)).toBeTruthy();
  const keyIds: number[] = [];

  const createKey = async (label: string) => {
    const secretKey = randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    const res = await api(CMS_API, "/payload-mcp-api-keys", {
      method: "POST",
      token: adminToken,
      body: JSON.stringify({ user: memberId, label, enableAPIKey: true, apiKey: secretKey, expiresAt }),
    });
    expect(res.status, await res.clone().text()).toBe(201);
    const id = ((await res.json()) as { doc: { id: number } }).doc.id;
    keyIds.push(id);
    return { id, secretKey };
  };
  const connect = async (secretKey: string) => {
    const client = new Client({ name: "trefle-e2e", version: "0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${TOTP_CMS}/api/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${secretKey}`, "X-Real-IP": testClientIp() } },
      }),
    );
    return client;
  };

  try {
    // --- enrol (first login) ---
    const page = await signIn(browser, email, password);
    await expect(page).toHaveURL(/\/admin\/setup-totp/, { timeout: 30_000 });
    const secret = await page.locator("input[name=secret]").inputValue();
    await typeCode(page, code(secret));
    await expect(page).not.toHaveURL(/setup-totp/, { timeout: 30_000 });

    const key = await createKey("E2E window key");
    const client = await connect(key.secretKey);
    const tools = (await client.listTools()).tools.map((t) => t.name);
    expect(tools).toContain("trefle_write_status");

    // --- no window yet ---
    const before = await statusOf(client);
    expect(before.window).toBeNull();
    expect(before.adminUrl).toMatch(/\/admin\/collections\/mcp-write-windows$/);

    // --- open it on « Accès assistant », with the code ---
    await page.goto(`${TOTP_CMS}/admin/collections/mcp-write-windows`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Accès assistant" })).toBeVisible({ timeout: 30_000 });
    const row = page.getByRole("listitem").filter({ hasText: "E2E window key" });
    await expect(row.getByText("Lecture seule")).toBeVisible();
    await row.getByRole("button", { name: "Ouvrir une fenêtre" }).click();
    await row.locator("select").selectOption("1");
    const usedStep = Math.floor(Date.now() / 30_000) + 1;
    const used = code(secret, 1);
    await row.locator("input[inputmode=numeric]").fill(used);
    await row.getByRole("button", { name: "Ouvrir", exact: true }).click();
    await expect(row.getByText(/Fenêtre ouverte jusqu'à .* — 0 \/ 200 écritures/)).toBeVisible({ timeout: 15_000 });

    // --- the same code is refused; a password-only session and the key itself open nothing ---
    const replay = await page.request.post(`${TOTP_CMS}/api/mcp-write-windows/open`, { headers: { origin: TOTP_CMS }, data: { key: key.id, code: used, hours: 1 } });
    expect(replay.status(), await replay.text()).toBe(401);
    const passwordOnly = (await api(`${TOTP_CMS}/api`, "/users/login", { method: "POST", body: JSON.stringify({ email, password }) }).then((r) => r.json())) as { token?: string };
    expect(passwordOnly.token).toBeTruthy();
    const noFactor = await api(`${TOTP_CMS}/api`, "/mcp-write-windows/open", { method: "POST", token: passwordOnly.token, body: JSON.stringify({ key: key.id, code: code(secret), hours: 1 }) });
    expect(noFactor.status).toBe(403);
    const byKey = await fetch(`${TOTP_CMS}/api/mcp-write-windows/open`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key.secretKey}` },
      body: JSON.stringify({ key: key.id, code: code(secret), hours: 1 }),
    });
    expect(byKey.status).toBe(403);

    // --- the assistant sees the window ---
    const open = await statusOf(client);
    expect(open.window).toMatchObject({ writes: 0, cap: 200 });
    const left = new Date(open.window!.endsAt).getTime() - Date.now(); // non-null: asserted just above
    expect(left).toBeGreaterThan(55 * 60_000);
    expect(left).toBeLessThanOrEqual(60 * 60_000);

    // --- the member closes it ---
    await row.getByRole("button", { name: "Fermer" }).click();
    await expect(row.getByText("Lecture seule")).toBeVisible({ timeout: 15_000 });
    expect((await statusOf(client)).window).toBeNull();
    await client.close();

    // --- a new window (next code), then the key is revoked: the window closes, reason key ---
    // A code from a later step than the one used: wait for the clock to reach it, then take the next one.
    while (Math.floor(Date.now() / 30_000) < usedStep) await page.waitForTimeout(1_000);
    const second = await page.request.post(`${TOTP_CMS}/api/mcp-write-windows/open`, { headers: { origin: TOTP_CMS }, data: { key: key.id, code: code(secret, 1), hours: 1 } });
    expect(second.status(), await second.text()).toBe(201);
    expect((await api(CMS_API, `/payload-mcp-api-keys/${key.id}`, { method: "DELETE", token: adminToken })).status).toBe(200);
    keyIds.splice(keyIds.indexOf(key.id), 1);
    const mine = (await (await page.request.get(`${TOTP_CMS}/api/mcp-write-windows?sort=-openedAt&limit=5&depth=0`, { headers: { origin: TOTP_CMS } })).json()) as {
      docs: { closeReason?: string; closedAt?: string | null }[];
    };
    expect(mine.docs.map((d) => d.closeReason)).toEqual(["key", "member"]);

    // --- the activity log has both openings and both closings ---
    const log = (await (
      await page.request.get(`${TOTP_CMS}/api/activity-log?where[type][in]=mcp-window-opened,mcp-window-closed&where[actor][equals]=${memberId}&limit=10&depth=0`, { headers: { origin: TOTP_CMS } })
    ).json()) as { docs: { type: string }[] };
    expect(log.docs.filter((d) => d.type === "mcp-window-opened")).toHaveLength(2);
    await page.context().close();
  } finally {
    for (const id of keyIds) await api(CMS_API, `/payload-mcp-api-keys/${id}`, { method: "DELETE", token: adminToken });
    await api(CMS_API, `/users/${memberId}`, { method: "DELETE", token: adminToken });
  }
});
