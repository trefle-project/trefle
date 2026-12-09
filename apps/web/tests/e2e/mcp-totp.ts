import { randomUUID } from "node:crypto";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, type Browser, type Page } from "@playwright/test";
import { Secret, TOTP } from "otpauth";

import { adminToken as sharedAdminToken, testClientIp } from "./fixtures";

/**
 * 026-mcp-draft-writes — what the write-window e2e specs share. They drive a
 * SECOND cms started with the second factor on, sharing the database
 * (`E2E_TOTP_CMS_URL`), and use the usual one only for administration
 * (create and remove the member and the key):
 *
 *   TOTP_DISABLED=0 MCP_ENABLED=1 CMS_ALLOWED_ORIGINS=http://localhost:3010 \
 *     npm run --workspace @trefle/cms dev -- --port 3010
 *   E2E_TOTP=1 E2E_TOTP_CMS_URL=http://localhost:3010 npm run --workspace @trefle/web test:e2e:local -- mcp-windows
 *
 * Run these specs one at a time: together they time out on the dev server's
 * first compilations.
 */
export const CMS_API = process.env.CMS_API_URL ?? "http://localhost:3000/api";
export const TOTP_CMS = (process.env.E2E_TOTP_CMS_URL ?? "http://localhost:3010").replace(/\/+$/, "");
export const TOTP_SKIP_REASON = "set E2E_TOTP=1 with a second cms running with TOTP_DISABLED=0 and MCP_ENABLED=1 (E2E_TOTP_CMS_URL)";

export const code = (secret: string, offsetSteps = 0) =>
  new TOTP({ secret: Secret.fromBase32(secret), digits: 6, period: 30, algorithm: "SHA1" }).generate({ timestamp: Date.now() + offsetSteps * 30_000 });

/** The TOTP step a code with this offset belongs to. */
export const stepOf = (offsetSteps = 0) => Math.floor(Date.now() / 30_000) + offsetSteps;

export async function api(base: string, path: string, init: RequestInit & { token?: string } = {}) {
  const { token, ...rest } = init;
  return fetch(`${base}${path}`, {
    ...rest,
    headers: { "content-type": "application/json", ...(token ? { authorization: `JWT ${token}` } : {}), ...(rest.headers ?? {}) },
  });
}

export async function signIn(browser: Browser, email: string, password: string): Promise<Page> {
  const context = await browser.newContext({ locale: "fr-FR" });
  const page = await context.newPage();
  await page.goto(`${TOTP_CMS}/admin/login`, { waitUntil: "domcontentloaded" });
  await page.locator("#field-email").fill(email);
  await page.locator("#field-password").fill(password);
  await page.locator("button[type=submit]").click();
  return page;
}

export async function typeCode(page: Page, value: string) {
  await page.locator("form input[type=text]:not([name])").first().click();
  await page.keyboard.type(value);
}

/** Cookie-session calls need an Origin, or Payload ignores the cookie (CSRF). */
export const sessionHeaders = { origin: TOTP_CMS };

type ToolResult = { content?: { type: string; text?: string }[]; isError?: boolean };

/** A tool call's answer: parsed JSON, or the error sentence. */
export async function callTool(client: Client, name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as ToolResult;
  const text = r.content?.[0]?.text ?? "";
  if (r.isError) return { error: text } as Record<string, unknown> & { error: string };
  return JSON.parse(text) as Record<string, unknown> & { error?: undefined };
}

/**
 * A throwaway editor who enrolled their second factor, with an MCP key; its
 * `cleanup` removes the key(s) and the member. `secret` is read from the
 * enrolment screen, as the member's authenticator app would.
 */
export async function totpMember(browser: Browser, prefix: string) {
  const adminToken = (await sharedAdminToken()) ?? "";
  expect(adminToken).toBeTruthy();
  const email = `${prefix}-${Date.now()}@trefle.localhost`;
  const password = `${prefix}-123456`;
  const created = await api(CMS_API, "/users", { method: "POST", token: adminToken, body: JSON.stringify({ email, password, role: "editor" }) }).then((r) => r.json());
  const memberId = created?.doc?.id as number;
  expect(memberId, JSON.stringify(created)).toBeTruthy();
  const keyIds: number[] = [];

  const page = await signIn(browser, email, password);
  await expect(page).toHaveURL(/\/admin\/setup-totp/, { timeout: 30_000 });
  const secret = await page.locator("input[name=secret]").inputValue();
  const enrolStep = stepOf();
  await typeCode(page, code(secret));
  await expect(page).not.toHaveURL(/setup-totp/, { timeout: 30_000 });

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

  /** An MCP client for this key; `base`: another cms of the same database (the Docker one runs the production image). */
  const connect = async (secretKey: string, base = TOTP_CMS) => {
    const client = new Client({ name: "trefle-e2e", version: "0" });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${base}/api/mcp`), {
        requestInit: { headers: { Authorization: `Bearer ${secretKey}`, "X-Real-IP": testClientIp() } },
      }),
    );
    return client;
  };

  let lastStep = enrolStep;
  /** Opens a window for `keyId` through the member's session, with a code newer than any used. */
  const openWindow = async (keyId: number, hours = 1) => {
    // The next step's code (accepted: ±1 step) is newer than any used once the clock reached the last used step.
    while (stepOf() < lastStep) await page.waitForTimeout(1_000);
    lastStep = stepOf(1);
    return page.request.post(`${TOTP_CMS}/api/mcp-write-windows/open`, { headers: sessionHeaders, data: { key: keyId, code: code(secret, 1), hours } });
  };

  const cleanup = async () => {
    for (const id of keyIds) await api(CMS_API, `/payload-mcp-api-keys/${id}`, { method: "DELETE", token: adminToken });
    await api(CMS_API, `/users/${memberId}`, { method: "DELETE", token: adminToken });
  };

  return { adminToken, email, password, memberId, secret, page, keyIds, createKey, connect, openWindow, cleanup };
}
