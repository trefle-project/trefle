import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { countWrite } from "../../src/mcp/window";
import { scratchSchema } from "./scratch-schema";

/**
 * 026-mcp-draft-writes (T012, research R5, FR-008a) — the write cap is one
 * atomic UPDATE … RETURNING: parallel writes each get a distinct count, so a
 * window never accepts more than its cap; a closed window counts nothing.
 */
let db: Awaited<ReturnType<typeof scratchSchema>>;

beforeAll(async () => {
  db = await scratchSchema(async (schema, query) => {
    // Without its foreign keys (LIKE copies columns, defaults and indexes only).
    await query(`CREATE TABLE ${schema}.mcp_write_windows (LIKE public.mcp_write_windows INCLUDING ALL)`);
  });
});
afterAll(async () => db?.drop());
beforeEach(async () => {
  await db.query("DELETE FROM mcp_write_windows");
  vi.stubEnv("MCP_WINDOW_MAX_WRITES", "20");
});

const insertWindow = async (closed = false) => {
  const { rows } = await db.query(
    "INSERT INTO mcp_write_windows (key_id, member_id, opened_at, ends_at, writes, closed_at) VALUES (7, 1, now(), now() + interval '1 hour', 0, $1) RETURNING id",
    [closed ? new Date().toISOString() : null],
  );
  return Number(rows[0].id);
};

describe("countWrite", () => {
  it("50 parallel writes on a cap of 20: counts 1..50 exactly once each, 20 within the cap", async () => {
    const id = await insertWindow();
    const results = await Promise.all(Array.from({ length: 50 }, () => countWrite(db.payload, id)));
    const counts = results.map((r) => r!.writes).sort((a, b) => a - b); // never null: the window is open
    expect(counts).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(counts.filter((n) => n <= results[0]!.cap)).toHaveLength(20);
    expect(results[0]!.cap).toBe(20);
  });

  it("a closed window counts nothing", async () => {
    const id = await insertWindow(true);
    expect(await countWrite(db.payload, id)).toBeNull();
    const { rows } = await db.query("SELECT writes::int FROM mcp_write_windows WHERE id = $1", [id]);
    expect(rows[0].writes).toBe(0);
  });
});
