"use client";

import { usePathname } from "next/navigation";
import React from "react";

/**
 * 026-mcp-draft-writes (T035, FR-016b) — the number of pending assistant
 * changes next to their menu entry: « Modifications de l'assistant (3) ».
 * Payload's menu labels are static, so the count is set on the link as
 * `data-trefle-count` and shown by custom.css. Refreshed on every page
 * change. Nothing when the collection is not in the menu (MCP off).
 */
const LINK = 'a[href$="/collections/mcp-pending-changes"]';

export default function McpPendingNavCount() {
  const pathname = usePathname();
  React.useEffect(() => {
    const link = document.querySelector<HTMLAnchorElement>(LINK);
    if (!link) return;
    let stale = false;
    fetch("/api/mcp-pending-changes?where[state][equals]=pending&limit=0&depth=0", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { totalDocs?: number } | null) => {
        if (stale) return;
        const n = j?.totalDocs ?? 0;
        if (n > 0) link.setAttribute("data-trefle-count", String(n));
        else link.removeAttribute("data-trefle-count");
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [pathname]);
  return null;
}
