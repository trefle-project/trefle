/**
 * 025-mcp-read-access (research R11) — the switch: `MCP_ENABLED=1` turns the
 * MCP endpoint on; anything else, or unset, leaves it off. Read from the
 * environment, which does not change while the server runs, so the config
 * (built once) and the key screen (`admin.hidden`) always agree.
 */
export function isMcpEnabled(): boolean {
  return process.env.MCP_ENABLED === "1";
}

/** Default number of writes a write window accepts (026, research R5). */
export const DEFAULT_WINDOW_MAX_WRITES = 200;

/**
 * 026-mcp-draft-writes (research R5, FR-008a) — the most writes one write
 * window accepts: `MCP_WINDOW_MAX_WRITES`, a whole number ≥ 1; empty or
 * anything else means 200 (an invalid value is reported once, at the first
 * read).
 */
export function mcpWindowMaxWrites(env: NodeJS.ProcessEnv = process.env, warn: (msg: string) => void = console.warn): number {
  const raw = env.MCP_WINDOW_MAX_WRITES?.trim();
  if (!raw) return DEFAULT_WINDOW_MAX_WRITES;
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 1) return n;
  if (!warnedInvalid) {
    warnedInvalid = true;
    warn(`[mcp] MCP_WINDOW_MAX_WRITES=${JSON.stringify(raw)} is not a whole number ≥ 1; using ${DEFAULT_WINDOW_MAX_WRITES}`);
  }
  return DEFAULT_WINDOW_MAX_WRITES;
}
let warnedInvalid = false;
