import type { Payload } from "payload";
import { isBlogReservedPath } from "@trefle/shared";

import { adminText } from "../i18n";

/**
 * 024-blog (spec, Edge Cases) — on a domain whose blog is on, the pages whose
 * path a blog address would use. The page wins at that address; this only
 * says so, it never blocks saving.
 */
export default async function BlogPathConflicts({
  data,
  payload,
  i18n,
}: {
  data?: { id?: number | string; blog?: { enabled?: boolean | null } | null };
  payload: Payload;
  i18n?: { language?: string };
}) {
  if (!data?.id || !data.blog?.enabled) return null;
  const t = adminText(i18n?.language);
  const found = await payload.find({
    collection: "pages",
    where: { domain: { equals: data.id } },
    select: { title: true, path: true },
    limit: 0,
    depth: 0,
    overrideAccess: true,
  });
  const conflicts = found.docs.filter((p) => typeof p.path === "string" && p.path !== "/" && isBlogReservedPath(p.path));
  if (!conflicts.length) return null;
  return (
    <div role="status" style={{ margin: "8px 0 16px", padding: "8px 12px", borderLeft: "3px solid var(--theme-warning-500)" }}>
      <p style={{ margin: 0 }}>{t("blog.conflictsTitle")}</p>
      <ul style={{ margin: "4px 0" }}>
        {conflicts.map((p) => (
          <li key={p.id}>
            <a href={`/admin/collections/pages/${p.id}`}>{p.title}</a> — <code>{p.path}</code>
          </li>
        ))}
      </ul>
      <p style={{ margin: 0 }}>{t("blog.conflictsHint")}</p>
    </div>
  );
}
