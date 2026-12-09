"use client";

import { toast } from "@payloadcms/ui";
import { useRouter } from "next/navigation";
import React from "react";

import { useAdminText } from "../i18n/useAdminText";

/**
 * 026-mcp-draft-writes (T033) — « Appliquer » / « Rejeter » on the review of
 * an assistant's change. Each field changed in the admin since the assistant
 * wrote it needs a tick first (FR-016d); the server checks again.
 */
type Texts = { apply: string; discard: string; confirmChanged: string; applied: string; discarded: string };

const PendingChangeActions: React.FC<{ id: number | string; conflicts: { path: string; label: string }[]; texts: Texts }> = ({ id, conflicts, texts }) => {
  const { t } = useAdminText();
  const router = useRouter();
  const [ticked, setTicked] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const ready = conflicts.every((c) => ticked.includes(c.path));

  const post = async (action: "apply" | "discard") => {
    setBusy(true);
    try {
      const res = await fetch(`/api/mcp-pending-changes/${id}/${action}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "apply" ? { confirm: ticked } : {}),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string; target?: { skipped?: string[] } };
      if (!res.ok) {
        toast.error(j.error ?? t("common.failedStatus", { status: res.status }));
        router.refresh();
        return;
      }
      toast.success(action === "apply" ? texts.applied : texts.discarded);
      // 026 (T047): page texts whose block left the page were confirmed, not written.
      const skipped = j.target?.skipped?.length ?? 0;
      if (skipped) toast.warning(t("assistant.review.skipped", { count: skipped }));
      router.refresh();
    } catch {
      toast.error(t("common.actionFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: 16 }}>
      {conflicts.map((c) => (
        <label key={c.path} style={{ display: "block", marginBottom: 8 }}>
          <input
            type="checkbox"
            checked={ticked.includes(c.path)}
            onChange={(e) => setTicked((cur) => (e.target.checked ? [...cur, c.path] : cur.filter((p) => p !== c.path)))}
          />{" "}
          {c.label} — {texts.confirmChanged}
        </label>
      ))}
      <div style={{ display: "flex", gap: 8 }}>
        <button type="button" className="btn btn--style-primary btn--size-medium" disabled={busy || !ready} onClick={() => post("apply")}>
          {texts.apply}
        </button>
        <button type="button" className="btn btn--style-secondary btn--size-medium" disabled={busy} onClick={() => post("discard")}>
          {texts.discard}
        </button>
      </div>
    </div>
  );
};

export default PendingChangeActions;
