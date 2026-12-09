import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { runRetentionSweep } from "../../src/lib/retention";
import { scratchSchema } from "./scratch-schema";

/**
 * 026-mcp-draft-writes (T020, research R10) — the nightly sweep removes
 * closed write windows and decided assistant changes older than the
 * retention cutoff; open windows and pending changes always stay.
 */
let db: Awaited<ReturnType<typeof scratchSchema>>;
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000).toISOString();

beforeAll(async () => {
  db = await scratchSchema(async (schema, query) => {
    await query(`CREATE TABLE ${schema}.pages (id integer PRIMARY KEY)`);
    await query(`CREATE TABLE ${schema}.experiments (id serial PRIMARY KEY, growthbook_experiment_key varchar, ended_at timestamptz)`);
    await query(`CREATE TABLE ${schema}.ab_exposures (id serial PRIMARY KEY, experiment_key varchar)`);
    await query(`CREATE TABLE ${schema}.ab_conversions (id serial PRIMARY KEY, experiment_key varchar)`);
    await query(`CREATE TABLE ${schema}.mcp_write_windows (LIKE public.mcp_write_windows INCLUDING ALL)`);
    await query(`CREATE TABLE ${schema}.mcp_pending_changes (LIKE public.mcp_pending_changes INCLUDING ALL)`);
  });
  const win = (label: string, ends: string, closed: string | null) =>
    db.query("INSERT INTO mcp_write_windows (key_id, member_id, opened_at, ends_at, writes, closed_at, close_reason) VALUES (NULL, NULL, $1, $1, 0, $2, $3)", [ends, closed, label]);
  await win("member", daysAgo(800), daysAgo(800)); // old, closed → removed
  await win("admin", daysAgo(10), daysAgo(10)); // recent, closed → kept
  const change = (state: string, decided: string | null, key: string | null) =>
    db.query("INSERT INTO mcp_pending_changes (kind, fields, state, decided_at, pending_key) VALUES ('update', '{}', $1, $2, $3)", [state, decided, key]);
  await change("applied", daysAgo(800), null); // removed
  await change("discarded", daysAgo(10), null); // kept
  await change("pending", null, "page:1"); // always kept
});
afterAll(async () => db?.drop());

describe("retention sweep — MCP (026)", () => {
  it("removes old closed windows and old decided changes; keeps recent ones and pending ones", async () => {
    const cutoff = new Date(Date.now() - 365 * 24 * 3600 * 1000);
    const payload = {
      ...(db.payload as object),
      find: async () => ({ docs: [], hasNextPage: false }),
      delete: async () => ({ docs: [] }),
    };
    const result = await runRetentionSweep(payload as never, { olderThan: cutoff });
    expect(result).toMatchObject({ mcpWindowsExpired: 0, mcpWindowsDeleted: 1, mcpChangesDeleted: 1 });
    expect((await db.query("SELECT close_reason FROM mcp_write_windows")).rows.map((r) => r.close_reason)).toEqual(["admin"]);
    expect((await db.query("SELECT state FROM mcp_pending_changes ORDER BY state::text")).rows.map((r) => r.state)).toEqual(["discarded", "pending"]);
  });
});
