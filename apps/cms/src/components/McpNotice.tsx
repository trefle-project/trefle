import React from "react";
import type { UIFieldServerProps } from "payload";

import { adminText } from "../i18n";
import { effectiveZone, formatAdminDate } from "../lib/admin-time";
import { findPending, type TargetCollection } from "../mcp/pending";
import { MCP_PENDING_SLUG } from "../mcp/pending-constants";
import { isMcpEnabled } from "../mcp/switch";

/**
 * 026-mcp-draft-writes (T035, FR-016b, FR-022) — in the sidebar of a page
 * or an article: « Modification de l'assistant en attente — Voir » when the
 * assistant proposed a change that waits for review, and « Dernière
 * modification par l'assistant (<clé>), <date> » from `mcpLastChange`.
 * Nothing when MCP is off or there is nothing to say.
 */
export default async function McpNotice({ id, collectionSlug, data, payload, i18n, req }: UIFieldServerProps) {
  if (!isMcpEnabled() || id == null) return null;
  const t = adminText(i18n?.language);
  const pending = await findPending(payload, collectionSlug as TargetCollection, id).catch(() => null);
  const last = (data as { mcpLastChange?: { keyLabel?: string | null; at?: string | null } } | undefined)?.mcpLastChange;
  if (!pending && !last?.at) return null;

  const user = req?.user as { displayTimezone?: string | null } | null | undefined;
  const settings = (await payload.findGlobal({ slug: "settings", depth: 0, overrideAccess: true })) as { adminTimezone?: string | null };
  const tz = effectiveZone(user ?? null, settings);

  return (
    <div className="trefle-mcp-notice" style={{ marginBottom: 16 }}>
      {pending ? (
        <p className="trefle-mcp-notice__pending" style={{ margin: "0 0 8px", fontWeight: 600 }}>
          {t("assistant.notice.pending")} — <a href={`/admin/collections/${MCP_PENDING_SLUG}/${pending.id}`}>{t("assistant.notice.view")}</a>
        </p>
      ) : null}
      {last?.at ? (
        <p className="trefle-mcp-notice__last" style={{ margin: 0, color: "var(--theme-elevation-600)" }}>
          {t("assistant.notice.lastChange", { key: last.keyLabel || "—", date: formatAdminDate(last.at, tz) })}
        </p>
      ) : null}
    </div>
  );
}
