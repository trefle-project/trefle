import React from "react";
import type { Payload, UIFieldServerProps } from "payload";

import { adminText } from "../i18n";
import { effectiveZone, formatAdminDate } from "../lib/admin-time";
import { wordDiff, type DiffPart } from "../lib/word-diff";
import { DISPLAY_ONLY, getPath, idOf, isTextField, redirectOf, reviewOf, textPathOf, type PendingRow } from "../mcp/pending";
import { articleMarkdown } from "../mcp/text";
import PendingChangeActions from "./PendingChangeActions.client";

/**
 * 026-mcp-draft-writes (T033, contracts/admin-windows-and-review.md) — the
 * review of an assistant's pending change, on its edit view: per field the
 * item's current value and the proposed one (long texts as a word diff),
 * fields a member changed since flagged « Modifié depuis », and the
 * « Appliquer » / « Rejeter » actions. Read here with `overrideAccess` (the
 * collection is members-only; this view is in the members' admin).
 */

type Text = { fr: string; en: string };
const LABELS: Record<string, Text> = {
  title: { fr: "Titre", en: "Title" },
  body: { fr: "Texte", en: "Text" },
  excerpt: { fr: "Résumé", en: "Excerpt" },
  category: { fr: "Catégorie", en: "Category" },
  publishedAt: { fr: "Date de publication", en: "Publication date" },
  authorName: { fr: "Auteur", en: "Author" },
  language: { fr: "Langue", en: "Language" },
  featuredImage: { fr: "Image à la une", en: "Featured image" },
  slug: { fr: "Adresse", en: "Slug" },
  "seo.metaTitle": { fr: "Titre SEO", en: "SEO title" },
  "seo.metaDescription": { fr: "Description SEO", en: "SEO description" },
  "seo.ogImage": { fr: "Image de partage", en: "Share image" },
  from: { fr: "Depuis", en: "From" },
  to: { fr: "Vers", en: "To" },
};

const PAGE_TEXT: Text = { fr: "Texte de la page", en: "Page text" };

/** Related documents shown by name, not id. */
const RELATIONS: Record<string, { collection: "categories" | "languages" | "media"; field: string }> = {
  category: { collection: "categories", field: "name" },
  language: { collection: "languages", field: "code" },
  featuredImage: { collection: "media", field: "filename" },
  "seo.ogImage": { collection: "media", field: "filename" },
};

export type ReviewRow = { path: string; label: string; current: string; proposed: string; diff: DiffPart[] | null; conflict: boolean };

async function display(payload: Payload, path: string, value: unknown, tz: string): Promise<string> {
  if (value == null || value === "") return "";
  const rel = RELATIONS[path];
  if (rel) {
    const id = idOf(value);
    if (id == null) return "";
    const doc = (await payload.findByID({ collection: rel.collection, id, depth: 0, overrideAccess: true }).catch(() => null)) as Record<string, unknown> | null;
    return doc ? `${String(doc[rel.field] ?? "")} (#${id})` : `#${id}`;
  }
  if (path === "publishedAt" && typeof value === "string") return formatAdminDate(value, tz);
  return typeof value === "string" ? value : JSON.stringify(value);
}

/**
 * 026 (PR 4) — a page text's row label: which form label, or the page text
 * with the start of its text as it was when the assistant read it.
 */
function textLabel(path: string, base: unknown, t: ReturnType<typeof adminText>): string {
  const block = textPathOf(path);
  const field = /^form\.fields\.(\d+)\.label$/.exec(block);
  if (field) return t("assistant.review.formLabel", { n: Number(field[1]) + 1 });
  if (block === "form.submitLabel") return t("assistant.review.formButton");
  const start = String(base ?? "").replace(/\s+/g, " ").trim();
  return start ? `${t("assistant.review.pageText")} « ${start.length > 40 ? `${start.slice(0, 40)}…` : start} »` : t("assistant.review.pageText");
}

const isLong = (a: string, b: string) => a.length + b.length > 120 || a.includes("\n") || b.includes("\n");

/** The rows of the review, in the order the assistant wrote them. */
export async function reviewRows(
  payload: Payload,
  row: PendingRow,
  current: Record<string, unknown> | null,
  conflicts: string[],
  tz: string,
  lang: "fr" | "en",
  texts: Record<string, string | null> = {},
): Promise<ReviewRow[]> {
  const t = adminText(lang);
  const rows: ReviewRow[] = [];
  for (const [path, change] of Object.entries(row.fields)) {
    if (DISPLAY_ONLY.has(path)) continue;
    let now: string;
    let next: string;
    let label = LABELS[path]?.[lang] ?? path;
    if (isTextField(path)) {
      label = textLabel(path, change.base, t);
      now = current ? (texts[path] ?? t("assistant.review.blockGone")) : "";
      next = String(change.proposed ?? "");
    } else if (path === "body") {
      now = current ? articleMarkdown(current.body) : "";
      next = typeof row.fields.bodyMarkdown?.proposed === "string" ? row.fields.bodyMarkdown.proposed : articleMarkdown(change.proposed);
    } else {
      now = current ? await display(payload, path, getPath(current, path), tz) : "";
      next = await display(payload, path, change.proposed, tz);
    }
    rows.push({
      path,
      label,
      current: now,
      proposed: next,
      diff: isLong(now, next) ? wordDiff(now, next) : null,
      conflict: conflicts.includes(path),
    });
  }
  return rows;
}

const cell: React.CSSProperties = { padding: "8px 10px", verticalAlign: "top", borderBottom: "1px solid var(--theme-elevation-100)", whiteSpace: "pre-wrap", wordBreak: "break-word" };

function Diff({ parts }: { parts: DiffPart[] }) {
  return (
    <span>
      {parts.map((p, i) =>
        p.op === "same" ? (
          <span key={i}>{p.text}</span>
        ) : p.op === "removed" ? (
          <del key={i} style={{ background: "var(--theme-error-100)", textDecoration: "line-through" }}>
            {p.text}
          </del>
        ) : (
          <ins key={i} style={{ background: "var(--theme-success-100)", textDecoration: "none" }}>
            {p.text}
          </ins>
        ),
      )}
    </span>
  );
}

export default async function PendingChangeReview({ id, payload, i18n, req }: UIFieldServerProps) {
  if (id == null) return null;
  const lang = (i18n?.language === "fr" ? "fr" : "en") as "fr" | "en";
  const t = adminText(lang);
  const user = req?.user as { id: number; displayTimezone?: string | null } | null | undefined;
  const settings = (await payload.findGlobal({ slug: "settings", depth: 0, overrideAccess: true })) as { adminTimezone?: string | null };
  const tz = effectiveZone(user ?? null, settings);

  const { row, current, conflicts, texts } = await reviewOf(payload, id).catch(() => ({ row: null, current: null, conflicts: [] as string[], texts: {} }));
  if (!row) return <p>{t("assistant.errors.changeNotFound")}</p>;
  const rows = await reviewRows(payload, row, current, conflicts, tz, lang, texts);
  const live = row.kind === "create-redirect" || current?.status === "published";

  const keyDoc = idOf(row.key) == null ? null : ((await payload.findByID({ collection: "payload-mcp-api-keys", id: idOf(row.key)!, depth: 0, overrideAccess: true }).catch(() => null)) as { label?: string } | null);
  const updatedAt = (row as { updatedAt?: string }).updatedAt;
  const stateLabel = { applied: { fr: "appliquée", en: "applied" }, discarded: { fr: "rejetée", en: "discarded" }, pending: { fr: "en attente", en: "pending" } }[row.state][lang];
  const itemTitle = row.kind === "update" ? String(current?.title ?? `#${idOf(row.target?.value)}`) : t("assistant.review.newRedirect", redirectOf(row));
  const itemHref = row.kind === "update" && row.target ? `/admin/collections/${row.target.relationTo}/${idOf(row.target.value)}` : null;

  return (
    <div className="trefle-pending-review" style={{ marginBottom: 24 }}>
      <h3 style={{ marginTop: 0 }}>{t("assistant.review.title")}</h3>
      <p>
        {t("assistant.review.item")} : {itemHref ? <a href={itemHref}>{itemTitle}</a> : itemTitle}
        <br />
        {t("assistant.review.byKey", { key: keyDoc?.label ?? "—", date: updatedAt ? formatAdminDate(updatedAt, tz) : "" })}
      </p>
      <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
        <thead>
          <tr>
            <th style={{ ...cell, width: "18%", textAlign: "left" }}>{t("assistant.review.field")}</th>
            <th style={{ ...cell, textAlign: "left" }}>{t("assistant.review.current")}</th>
            <th style={{ ...cell, textAlign: "left" }}>{t("assistant.review.proposed")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.path} data-path={r.path}>
              <td style={cell}>
                <strong>{r.label}</strong>
                {r.conflict ? (
                  <div>
                    <span className="pill pill--style-warning" style={{ marginTop: 4, display: "inline-block" }}>
                      {t("assistant.review.changedSince")}
                    </span>
                  </div>
                ) : null}
              </td>
              {r.diff ? (
                <td style={cell} colSpan={2}>
                  <Diff parts={r.diff} />
                </td>
              ) : (
                <>
                  <td style={cell}>{r.current || <em>{t("assistant.review.empty")}</em>}</td>
                  <td style={cell}>{r.proposed || <em>{t("assistant.review.empty")}</em>}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {row.state === "pending" ? (
        <PendingChangeActions
          id={row.id}
          conflicts={rows.filter((r) => r.conflict).map((r) => ({ path: r.path, label: r.label }))}
          texts={{
            apply: t(live ? "assistant.review.applyLive" : "assistant.review.apply"),
            discard: t("assistant.review.discard"),
            confirmChanged: t("assistant.review.confirmChanged"),
            applied: t("assistant.review.applied"),
            discarded: t("assistant.review.discarded"),
          }}
        />
      ) : (
        <p style={{ marginTop: 16 }}>{t("assistant.review.decided", { state: stateLabel })}</p>
      )}
    </div>
  );
}

/** List column: the changed fields' names. */
export function ChangedFieldsCell({ rowData, i18n }: { rowData?: { fields?: Record<string, unknown> | null }; i18n?: { language?: string } }) {
  const lang = i18n?.language === "fr" ? "fr" : "en";
  const paths = Object.keys(rowData?.fields ?? {}).filter((p) => !DISPLAY_ONLY.has(p));
  // 026 (PR 4): a page's texts count as one « Page text » entry.
  const texts = paths.filter(isTextField).length;
  const names = paths.filter((p) => !isTextField(p)).map((p) => LABELS[p]?.[lang] ?? p);
  if (texts) names.push(`${PAGE_TEXT[lang]}${texts > 1 ? ` (${texts})` : ""}`);
  return <span>{names.join(", ")}</span>;
}
