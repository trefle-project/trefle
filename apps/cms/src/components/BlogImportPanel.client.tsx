"use client";

import { useDocumentInfo, useFormFields } from "@payloadcms/ui";
import { useRouter } from "next/navigation";
import React from "react";

import type { AdminKey } from "../i18n";
import { useAdminText } from "../i18n/useAdminText";

/**
 * 024-blog (contracts/wordpress-import.md « Admin flow ») — at the top of a
 * WordPress import: upload the export, see what it holds, start, follow,
 * read the report, publish everything. The VideoPress table is the regular
 * `videoReplacements` field below (saved with the document's Save button).
 */
type Summary = { siteTitle?: string; articles?: number; pages?: number; comments?: number; categories?: number; skipped?: number };
type Line = { wpId: string; title: string; [k: string]: unknown };
type Report = Record<string, Line[] | unknown> & { counts?: Record<string, unknown>; error?: string };

const box: React.CSSProperties = { margin: "0 0 24px", padding: "16px 20px", border: "1px solid var(--theme-elevation-150)", borderRadius: 4 };
const SECTIONS = ["conflicts", "missingVideos", "unavailableEmbeds", "missingImages", "outsideImages", "unknownShortcodes", "simplified", "extraTerms", "alreadyImported"] as const;

export default function BlogImportPanel() {
  const { id } = useDocumentInfo();
  const { t } = useAdminText();
  const router = useRouter();
  const status = useFormFields(([fields]) => fields.status?.value as string | undefined) ?? "new";
  const summary = useFormFields(([fields]) => fields.summary?.value as Summary | undefined);
  const report = useFormFields(([fields]) => fields.report?.value as Report | undefined);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  // Follow a running import.
  React.useEffect(() => {
    if (status !== "queued" && status !== "running") return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [status, router]);

  if (!id) return <p style={box}>{t("blog.panelSaveFirst")}</p>;

  const call = async (action: string, body?: BodyInit) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/blog-imports/${id}/${action}`, { method: "POST", credentials: "include", body });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { errors?: { message?: string }[] } | null;
        setError(json?.errors?.[0]?.message ?? t("common.failedStatus", { status: res.status }));
        return;
      }
      router.refresh();
    } catch {
      setError(t("common.actionFailed"));
    } finally {
      setBusy(false);
    }
  };

  const upload = () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError(t("blog.importChooseFile"));
    const form = new FormData();
    form.append("file", file);
    void call("analyse", form);
  };

  const lineText = (section: (typeof SECTIONS)[number], l: Line) => {
    const extra = Object.entries(l)
      .filter(([k]) => k !== "wpId" && k !== "title" && k !== "message")
      .map(([, v]) => (Array.isArray(v) ? v.join(", ") : String(v)))
      .join(" — ");
    return extra ? `${l.title} — ${extra}` : l.title;
  };

  return (
    <div style={box} aria-live="polite">
      {(status === "new" || status === "analysed") && (
        <p>
          <label>
            {t("blog.panelFile")}{" "}
            <input ref={fileRef} type="file" accept=".xml,text/xml,application/xml" disabled={busy} />
          </label>{" "}
          <button type="button" className="btn btn--style-secondary btn--size-small" onClick={upload} disabled={busy}>
            {status === "new" ? t("blog.panelAnalyse") : t("blog.panelAnalyseAgain")}
          </button>
        </p>
      )}

      {summary && (
        <p>
          {t("blog.panelSummary", {
            site: summary.siteTitle ?? "",
            articles: summary.articles ?? 0,
            pages: summary.pages ?? 0,
            comments: summary.comments ?? 0,
            categories: summary.categories ?? 0,
          })}
        </p>
      )}

      {status === "analysed" && (
        <p>
          <button type="button" className="btn btn--style-primary btn--size-small" onClick={() => void call("start")} disabled={busy}>
            {t("blog.panelStart")}
          </button>{" "}
          {t("blog.panelStartHint")}
        </p>
      )}

      {(status === "queued" || status === "running") && (
        <p>
          {t("blog.panelRunning")}{" "}
          <button type="button" className="btn btn--style-secondary btn--size-small" onClick={() => void call("cancel")} disabled={busy}>
            {t("common.cancel")}
          </button>
        </p>
      )}

      {status === "done" && (
        <p>
          <button type="button" className="btn btn--style-primary btn--size-small" onClick={() => void call("publish-all")} disabled={busy}>
            {t("blog.panelPublishAll")}
          </button>{" "}
          {t("blog.panelPublishAllHint")}
        </p>
      )}

      {report?.error && <p role="alert">{t("blog.panelFailed", { error: report.error })}</p>}
      {error && <p role="alert">{error}</p>}

      {report?.counts && (
        <>
          <h4>{t("blog.panelReport")}</h4>
          <p>
            {t("blog.panelCounts", {
              articles: Number(report.counts.articles ?? 0),
              pages: Number(report.counts.pages ?? 0),
              categories: Number(report.counts.categories ?? 0),
              comments: Number(report.counts.comments ?? 0),
              images: Number(report.counts.images ?? 0),
              sounds: Number(report.counts.sounds ?? 0),
              redirects: Number(report.counts.redirects ?? 0),
            })}
          </p>
          {SECTIONS.map((section) => {
            const lines = (report[section] as Line[] | undefined) ?? [];
            if (!lines.length) return null;
            return (
              <details key={section} open={section !== "alreadyImported" && section !== "extraTerms"}>
                <summary>
                  {t(`blog.report.${section}` as AdminKey)} ({lines.length})
                </summary>
                <ul>
                  {lines.map((l, i) => (
                    <li key={`${l.wpId}-${i}`}>{lineText(section, l)}</li>
                  ))}
                </ul>
              </details>
            );
          })}
        </>
      )}
    </div>
  );
}
