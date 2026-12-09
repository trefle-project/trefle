import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { pendingKeyOf } from "../../src/collections/McpPendingChanges";
import { scratchSchema } from "./scratch-schema";

/**
 * 026-mcp-draft-writes (T026, research R6, FR-016a) — one pending change per
 * item, held by the database: `pending_key` is unique (the migration's
 * index, copied with the table) and set only while pending, so a second
 * pending row for an item is refused, and a new one is accepted once the
 * first is applied or discarded.
 */
let db: Awaited<ReturnType<typeof scratchSchema>>;

beforeAll(async () => {
  db = await scratchSchema(async (schema, query) => {
    await query(`CREATE TABLE ${schema}.mcp_pending_changes (LIKE public.mcp_pending_changes INCLUDING ALL)`);
  });
});
afterAll(async () => db?.drop());
beforeEach(async () => {
  await db.query("DELETE FROM mcp_pending_changes");
});

const key = (state: string) => pendingKeyOf({ kind: "update", state, target: { relationTo: "articles", value: 12 } });
const insert = (state: string) =>
  db.query("INSERT INTO mcp_pending_changes (kind, fields, state, pending_key) VALUES ('update', '{}'::jsonb, $1, $2) RETURNING id", [state, key(state)]);

describe("one pending change per item", () => {
  it("a second pending row for the same item is refused", async () => {
    await insert("pending");
    await expect(insert("pending")).rejects.toThrow(/duplicate key|unique/i);
  });

  it("once applied (key emptied), a new pending row is accepted; decided rows never clash", async () => {
    const { rows } = await insert("pending");
    await db.query("UPDATE mcp_pending_changes SET state = 'applied', pending_key = $2 WHERE id = $1", [rows[0].id, key("applied")]);
    await insert("pending");
    await insert("discarded");
    await insert("applied");
    const { rows: all } = await db.query("SELECT state::text, pending_key FROM mcp_pending_changes ORDER BY state::text");
    expect(all).toEqual([
      { state: "applied", pending_key: null },
      { state: "applied", pending_key: null },
      { state: "discarded", pending_key: null },
      { state: "pending", pending_key: "article:12" },
    ]);
  });
});
