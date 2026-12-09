import { randomUUID } from "node:crypto";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, test } from "@playwright/test";

import { adminToken, pageUrl, siteHost, testClientIp } from "./fixtures";

/**
 * 025-mcp-read-access (T033, quickstart scenarios 1–3, 8) — an AI assistant
 * reading Trefle over MCP, end to end on the running stack (the dev overlay
 * sets MCP_ENABLED=1):
 *   - an administrator creates an access key through the REST API;
 *   - the official MCP client (Streamable HTTP, the SDK version the plugin
 *     uses) connects with it, finds only read tools, reads the fixture page;
 *   - nothing personal comes back: no lead tool, no member expanded;
 *   - the key deleted, the next call is refused (401);
 *   - the activity log records the creation and the revocation.
 *
 * Each test sends its own X-Real-IP: the CMS counts refused keys per address
 * (10 in 15 minutes → 429), so a shared address could trip another run.
 */
const CMS_URL = process.env.CMS_URL ?? "http://localhost:3000";
const CMS_API = process.env.CMS_API_URL ?? `${CMS_URL}/api`;
const MCP_URL = `${CMS_API}/mcp`;

type ToolResult = { isError?: boolean; content?: { type: string; text?: string }[] };

const textOf = (r: ToolResult) => (r.content ?? []).map((c) => c.text ?? "").join("\n");
const jsonOf = <T>(r: ToolResult): T => JSON.parse(textOf(r)) as T;

let token: string | undefined;
let memberId: number | undefined;

async function api(path: string, init: RequestInit = {}) {
  return fetch(`${CMS_API}${path}`, {
    ...init,
    headers: { "content-type": "application/json", authorization: `JWT ${token}`, ...(init.headers ?? {}) },
  });
}

/** A key for the shared administrator, through the REST API as the key screen saves it. */
async function createKey(label: string): Promise<{ id: number; key: string }> {
  const key = randomUUID();
  const res = await api("/payload-mcp-api-keys", {
    method: "POST",
    body: JSON.stringify({ user: memberId, label, enableAPIKey: true, apiKey: key }),
  });
  expect(res.status, await res.clone().text()).toBe(201);
  return { id: ((await res.json()) as { doc: { id: number } }).doc.id, key };
}

async function connect(key: string, ip: string): Promise<Client> {
  const client = new Client({ name: "trefle-e2e", version: "0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(MCP_URL), {
      requestInit: { headers: { Authorization: `Bearer ${key}`, "X-Real-IP": ip } },
    }),
  );
  return client;
}

test.beforeAll(async () => {
  token = await adminToken();
  if (!token) return;
  const me = (await api("/users/me").then((r) => r.json())) as { user?: { id: number } };
  memberId = me.user?.id;
});

test.describe("AI access over MCP (025)", () => {
  test.skip(() => !token || !memberId, "no admin token — stack not up / not seeded");

  test.beforeAll(async () => {
    const probe = await fetch(MCP_URL, { method: "POST", headers: { "X-Real-IP": testClientIp() } });
    test.skip(probe.status === 404, "MCP_ENABLED is not 1 on the CMS under test");
  });

  test("a key reads the site with read tools only, then stops working once deleted", async () => {
    test.setTimeout(60_000);
    const ip = testClientIp();
    const { id, key } = await createKey(`E2E ${Date.now()}`);
    let client: Client | undefined;
    try {
      client = await connect(key, ip);
      expect(client.getServerVersion()?.name).toBe("Trefle");

      // Read tools only: no create/update/delete, nothing on leads or members.
      const names = (await client.listTools()).tools.map((t) => t.name);
      expect(names).toEqual(expect.arrayContaining(["trefle_list_pages", "trefle_get_page", "findMedia"]));
      for (const name of names) {
        expect(name, name).not.toMatch(/^(create|update|delete)/);
        expect(name, name).not.toMatch(/lead|user|subscriber/i);
      }
      const leads = (await client.callTool({ name: "findLeads", arguments: {} })) as ToolResult;
      expect(leads.isError).toBe(true);

      // The fixture page global-setup published, by domain and path.
      const path = new URL(pageUrl()).pathname;
      const list = jsonOf<{ docs: { id: number; domain: string; path: string; publicUrl: string }[] }>(
        (await client.callTool({ name: "trefle_list_pages", arguments: { domain: siteHost(), q: path } })) as ToolResult,
      );
      const listed = list.docs.find((d) => d.path === path);
      expect(listed, `${siteHost()}${path} in trefle_list_pages`).toBeTruthy();
      expect(listed?.publicUrl).toBe(`https://${siteHost()}${path}`);

      const page = jsonOf<{ id: number; text: string; builder?: unknown }>(
        (await client.callTool({ name: "trefle_get_page", arguments: { domain: siteHost(), path } })) as ToolResult,
      );
      expect(page.id).toBe(listed?.id);
      expect(page.text).toMatch(/\[button: /);
      expect(page.text).not.toMatch(/<\/?[a-z][^>]*>/i);
      expect(page).not.toHaveProperty("builder");
      // global-setup captured a lead on this page: its address never comes back.
      expect(JSON.stringify(page)).not.toContain("e2e-setup-");

      // A generic find tool, deep: a relation to a closed collection stays an id.
      const media = (await client.callTool({
        name: "findMedia",
        arguments: { limit: 1, depth: 2, where: JSON.stringify({ importedBy: { exists: true } }) },
      })) as ToolResult;
      expect(media.isError ?? false).toBe(false);
      const raw = textOf(media);
      const doc = raw.includes("{") ? (JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as { importedBy?: unknown }) : {};
      if (doc.importedBy === undefined) {
        test.info().annotations.push({ type: "note", description: "no imported media on this stack — closed-relation check not exercised" });
      } else {
        expect(typeof doc.importedBy).toBe("number");
      }
      expect(raw).not.toMatch(/"email"\s*:/);
    } finally {
      await client?.close();
    }

    // Revoked: the same key is refused at once.
    expect((await api(`/payload-mcp-api-keys/${id}`, { method: "DELETE" })).status).toBe(200);
    const after = await fetch(MCP_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "X-Real-IP": ip,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "trefle-e2e", version: "0" } },
      }),
    });
    expect(after.status).toBe(401);

    // Activity log: created and revoked, ids and role only, never the label.
    const log = (await api(
      `/activity-log?where[targetId][equals]=${id}&where[type][in]=mcp-key-created,mcp-key-revoked&limit=10`,
    ).then((r) => r.json())) as { docs: { type: string; meta?: Record<string, unknown> }[] };
    expect(log.docs.map((d) => d.type).sort()).toEqual(["mcp-key-created", "mcp-key-revoked"]);
    for (const entry of log.docs) {
      expect(entry.meta?.memberId).toBe(memberId);
      expect(JSON.stringify(entry.meta)).not.toContain("E2E ");
    }
  });

  test("no key or an unknown key is refused with 401", async () => {
    const ip = testClientIp();
    const init = (auth?: string) => ({
      method: "POST",
      headers: {
        ...(auth ? { Authorization: auth } : {}),
        "X-Real-IP": ip,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect((await fetch(MCP_URL, init())).status).toBe(401);
    expect((await fetch(MCP_URL, init(`Bearer ${randomUUID()}`))).status).toBe(401);
  });
});
