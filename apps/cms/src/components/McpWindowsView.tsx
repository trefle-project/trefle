import React from "react";
import type { ListViewServerProps } from "payload";

import { MCP_KEYS_SLUG } from "../access/mcp";
import { adminText } from "../i18n";
import { effectiveZone, formatAdminDate } from "../lib/admin-time";
import { mcpWindowMaxWrites } from "../mcp/switch";
import { MCP_WINDOWS_SLUG } from "../mcp/window-constants";
import McpWindowsPanel, { type KeyRow, type WindowRow } from "./McpWindowsPanel.client";

/**
 * 026-mcp-draft-writes (contracts/admin-windows-and-review.md, research R9;
 * US1) — replaces the `mcp-write-windows` list view with « Assistant
 * access »: the member's own keys with their open window (or « Read-only »
 * and « Open a window »), and for administrators every open window.
 *
 * Keys are read here with `overrideAccess` but only the member's own (name,
 * expiry): editors still cannot open the keys collection (025 FR-003).
 */
type KeyDoc = { id: number; label?: string | null; expiresAt?: string | null; enableAPIKey?: boolean | null };
type WindowDoc = { id: number; key?: { id: number; label?: string | null } | number | null; member?: { id: number; email?: string | null; name?: string | null } | number | null; endsAt: string; writes?: number | null };

export default async function McpWindowsView({ payload, user, i18n }: ListViewServerProps) {
  const t = adminText(i18n?.language);
  const me = user as { id: number; role?: string; displayTimezone?: string | null } | null;
  if (!me) return null;
  const settings = (await payload.findGlobal({ slug: "settings", depth: 0, overrideAccess: true })) as { adminTimezone?: string | null };
  const tz = effectiveZone(me, settings);
  const now = new Date().toISOString();
  const cap = mcpWindowMaxWrites();

  const keys = (
    await payload.find({
      collection: MCP_KEYS_SLUG,
      where: { and: [{ user: { equals: me.id } }, { expiresAt: { greater_than: now } }, { enableAPIKey: { not_equals: false } }] },
      sort: "label",
      depth: 0,
      limit: 50,
      overrideAccess: true,
    })
  ).docs as unknown as KeyDoc[];

  const isAdmin = me.role === "admin";
  const open = (
    await payload.find({
      collection: MCP_WINDOWS_SLUG,
      where: {
        and: [{ closedAt: { exists: false } }, { endsAt: { greater_than: now } }, ...(isAdmin ? [] : [{ member: { equals: me.id } }])],
      },
      sort: "endsAt",
      depth: 1,
      limit: 100,
      overrideAccess: true,
    })
  ).docs as unknown as WindowDoc[];

  const keyIdOf = (w: WindowDoc) => (typeof w.key === "object" && w.key ? w.key.id : w.key);
  const rows: KeyRow[] = keys.map((k) => {
    const w = open.find((o) => keyIdOf(o) === k.id);
    return {
      id: k.id,
      label: k.label ?? `#${k.id}`,
      expires: k.expiresAt ? formatAdminDate(k.expiresAt, tz, "date") : "",
      window: w ? { id: w.id, ends: formatAdminDate(w.endsAt, tz), writes: Number(w.writes ?? 0) } : null,
    };
  });
  const all: WindowRow[] = isAdmin
    ? open.map((w) => ({
        id: w.id,
        member: typeof w.member === "object" && w.member ? (w.member.name || w.member.email || `#${w.member.id}`) : `#${w.member ?? "?"}`,
        key: typeof w.key === "object" && w.key ? (w.key.label ?? `#${w.key.id}`) : `#${w.key ?? "?"}`,
        ends: formatAdminDate(w.endsAt, tz),
        writes: Number(w.writes ?? 0),
      }))
    : [];

  return (
    <div className="collection-list">
      <div className="gutter--left gutter--right" style={{ paddingTop: 24, paddingBottom: 48, maxWidth: 900 }}>
        <h1 style={{ marginBottom: 8 }}>{t("assistant.title")}</h1>
        <p style={{ marginBottom: 24, opacity: 0.8 }}>{t("assistant.intro")}</p>
        <McpWindowsPanel keys={rows} openWindows={all} isAdmin={isAdmin} cap={cap} />
      </div>
    </div>
  );
}
