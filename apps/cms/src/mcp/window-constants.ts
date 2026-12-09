/**
 * 026-mcp-draft-writes — write-window constants, in a module with no imports:
 * the collection, its endpoints and `window.ts` all need them, and the
 * collection imports the endpoints (no import cycle at load).
 */
export const MCP_WINDOWS_SLUG = "mcp-write-windows";

/** Durations a member may choose when opening a window (FR-003). */
export const WINDOW_HOURS = [1, 4, 8] as const;

export const CLOSE_REASONS = ["member", "admin", "expiry", "cap", "key", "member-change", "totp-reset"] as const;
export type CloseReason = (typeof CLOSE_REASONS)[number];
