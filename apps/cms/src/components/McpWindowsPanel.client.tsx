"use client";

import { toast } from "@payloadcms/ui";
import { useRouter } from "next/navigation";
import React from "react";

import { useAdminText } from "../i18n/useAdminText";

/**
 * 026-mcp-draft-writes (US1) — the interactive part of « Assistant access »:
 * open a window on one of my keys (duration + current second-factor code),
 * close mine, and for administrators close anyone's. Refreshes the server
 * view after each action.
 */
export type KeyRow = { id: number; label: string; expires: string; window: { id: number; ends: string; writes: number } | null };
export type WindowRow = { id: number; member: string; key: string; ends: string; writes: number };

const HOURS = [1, 4, 8] as const;

const McpWindowsPanel: React.FC<{ keys: KeyRow[]; openWindows: WindowRow[]; isAdmin: boolean; cap: number }> = ({ keys, openWindows, isAdmin, cap }) => {
  const { t } = useAdminText();
  const router = useRouter();
  const [opening, setOpening] = React.useState<number | null>(null);
  const [hours, setHours] = React.useState<number>(8);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const post = async (url: string, body?: unknown): Promise<boolean> => {
    setBusy(true);
    try {
      const res = await fetch(url, {
        method: "POST",
        credentials: "include",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.ok) return true;
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      toast.error(j.error ?? t("common.failedStatus", { status: res.status }));
      return false;
    } catch {
      toast.error(t("common.actionFailed"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (opening == null) return;
    if (await post("/api/mcp-write-windows/open", { key: opening, code, hours })) {
      setOpening(null);
      setCode("");
      router.refresh();
    }
  };
  const close = async (id: number) => {
    if (await post(`/api/mcp-write-windows/${id}/close`)) router.refresh();
  };

  return (
    <>
      <h2 style={{ marginBottom: 12 }}>{t("assistant.myKeys")}</h2>
      {keys.length === 0 ? (
        <p>{t("assistant.noKey")}</p>
      ) : (
        <ul style={{ listStyle: "none", padding: 0, margin: "0 0 32px" }}>
          {keys.map((k) => (
            <li key={k.id} style={{ borderBottom: "1px solid var(--theme-elevation-100)", padding: "12px 0" }}>
              <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
                <strong>{k.label}</strong>
                <span style={{ opacity: 0.7 }}>{t("assistant.expires", { date: k.expires })}</span>
                {k.window ? (
                  <>
                    <span>{t("assistant.openUntil", { time: k.window.ends, writes: k.window.writes, cap })}</span>
                    <button type="button" className="btn btn--style-secondary btn--size-small" disabled={busy} onClick={() => k.window && close(k.window.id)}>
                      {t("assistant.close")}
                    </button>
                  </>
                ) : (
                  <>
                    <span>{t("assistant.readOnly")}</span>
                    {opening !== k.id && (
                      <button type="button" className="btn btn--style-primary btn--size-small" disabled={busy} onClick={() => setOpening(k.id)}>
                        {t("assistant.open")}
                      </button>
                    )}
                  </>
                )}
              </div>
              {opening === k.id && (
                <form onSubmit={submit} style={{ display: "flex", gap: 12, alignItems: "end", flexWrap: "wrap", marginTop: 12 }}>
                  <label>
                    <div>{t("assistant.duration")}</div>
                    <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                      {HOURS.map((h) => (
                        <option key={h} value={h}>
                          {t("assistant.hours", { n: h })}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <div>{t("assistant.code")}</div>
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="\d{6}"
                      required
                      autoFocus
                      style={{ width: 120 }}
                    />
                  </label>
                  <button type="submit" className="btn btn--style-primary btn--size-small" disabled={busy || code.length !== 6}>
                    {t("assistant.submit")}
                  </button>
                  <button type="button" className="btn btn--style-secondary btn--size-small" onClick={() => setOpening(null)}>
                    {t("common.cancel")}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {isAdmin && (
        <>
          <h2 style={{ marginBottom: 12 }}>{t("assistant.openWindows")}</h2>
          {openWindows.length === 0 ? (
            <p>{t("assistant.none")}</p>
          ) : (
            <table className="table" style={{ width: "100%" }}>
              <thead>
                <tr>
                  <th>{t("assistant.member")}</th>
                  <th>{t("assistant.key")}</th>
                  <th>{t("assistant.ends")}</th>
                  <th>{t("assistant.writes")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {openWindows.map((w) => (
                  <tr key={w.id}>
                    <td>{w.member}</td>
                    <td>{w.key}</td>
                    <td>{w.ends}</td>
                    <td>
                      {w.writes} / {cap}
                    </td>
                    <td>
                      <button type="button" className="btn btn--style-secondary btn--size-small" disabled={busy} onClick={() => close(w.id)}>
                        {t("assistant.close")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </>
  );
};

export default McpWindowsPanel;
