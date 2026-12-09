import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, CollectionBeforeChangeHook, Payload, PayloadRequest } from "payload";
import { ValidationError } from "payload";

import { articleBodyToHtml } from "../fields/article-body";
import { articlePath, nextFreeSlug, slugify } from "../lib/blog/path";
import { ensureEmbedPosters } from "../lib/blog/video-posters";
import { revalidateTags } from "./revalidate";

/**
 * 024-blog — the article hooks (research R2, R3, R6):
 * - `articleBeforeChange`: slug from the title when empty, `path` from the
 *   publication date in the blog's time zone (same-day clash → `-2`), refuses
 *   a path a page of the domain already uses, stores the YouTube thumbnails
 *   (T072), renders `bodyHtml`;
 * - `articleRedirectOnMove`: a published article whose path changed leaves a
 *   permanent redirect old → new, and redirects pointing at the old path are
 *   moved along (no chains);
 * - `articleRedirectsOnDelete`: a deleted published article's address, and
 *   every redirect that led to it, now lead permanently to the blog home
 *   (user's call 2026-11-28: no 404 for removed posts);
 * - `articleRevalidate*`: `domain:<id>` whenever the published state or
 *   published content changes.
 */

type Data = Record<string, unknown>;
const idOf = (v: unknown): string | undefined =>
  v == null ? undefined : typeof v === "object" ? String((v as { id?: unknown }).id) : String(v);

async function blogTimeZone(payload: Payload, domainId: string, req: PayloadRequest): Promise<string | undefined> {
  const domain = (await payload.findByID({ collection: "domains", id: domainId, depth: 0, overrideAccess: true, req }).catch(() => null)) as {
    blog?: { timeZone?: string | null } | null;
  } | null;
  return domain?.blog?.timeZone ?? undefined;
}

const fail = (path: string, fr: string, en: string, req: PayloadRequest): never => {
  throw new ValidationError({ errors: [{ path, message: req.i18n?.language === "fr" ? fr : en }] });
};

export const articleBeforeChange: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const merged: Data = { ...(originalDoc ?? {}), ...data };
  const domainId = idOf(merged.domain);

  if ((!merged.slug || String(merged.slug).trim() === "") && typeof merged.title === "string") {
    data.slug = slugify(merged.title) || "article";
    merged.slug = data.slug;
  }

  if (merged.status === "published" && !merged.publishedAt) {
    data.publishedAt = new Date().toISOString();
    merged.publishedAt = data.publishedAt;
  }

  if (domainId && merged.publishedAt && typeof merged.slug === "string") {
    const tz = await blogTimeZone(req.payload, domainId, req);
    const base = articlePath(merged.publishedAt as string, merged.slug, tz);
    const dayPrefix = base.slice(0, base.lastIndexOf("/") + 1);
    const sameDay = await req.payload.find({
      collection: "articles",
      where: { and: [{ domain: { equals: domainId } }, { path: { contains: dayPrefix } }, ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : [])] },
      select: { path: true },
      limit: 0,
      depth: 0,
      overrideAccess: true,
      req,
    });
    const taken = new Set(
      sameDay.docs.map((d) => String((d as { path?: string }).path ?? "")).filter((p) => p.startsWith(dayPrefix)).map((p) => p.slice(dayPrefix.length)),
    );
    const slug = nextFreeSlug(merged.slug, taken);
    if (slug !== merged.slug) data.slug = slug;
    const path = `${dayPrefix}${slug}`;

    const page = await req.payload.find({
      collection: "pages",
      where: { and: [{ domain: { equals: domainId } }, { path: { equals: path } }] },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    });
    if (page.docs.length) {
      fail("slug", `L'adresse ${path} est déjà celle d'une page de ce domaine : changez l'adresse de l'article ou de la page.`, `${path} is already the address of a page on this domain: change the article's or the page's address.`, req);
    }
    data.path = path;
  } else {
    data.path = null;
  }

  if ("body" in data) {
    // T072 — YouTube thumbnails fetched once and stored with us, before the HTML that shows them.
    data.body = await ensureEmbedPosters(data.body, req.payload);
    data.bodyHtml = await articleBodyToHtml(data.body, req.payload, req);
  }
  return data;
};

export const articleRedirectOnMove: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const oldPath = previousDoc?.status === "published" ? (previousDoc.path as string | null) : null;
  const newPath = doc.path as string | null;
  const domain = idOf(doc.domain);
  if (!domain || !oldPath || !newPath || oldPath === newPath || doc.status !== "published") return doc;

  const { payload } = req;
  const common = { overrideAccess: true, req, depth: 0 } as const;
  // Redirects that led to the old path now lead to the new one (no chains).
  await payload.update({ collection: "redirects", where: { and: [{ domain: { equals: domain } }, { to: { equals: oldPath } }] }, data: { to: newPath }, ...common });
  // The new path is live: a redirect from it would never be read.
  await payload.delete({ collection: "redirects", where: { and: [{ domain: { equals: domain } }, { from: { equals: newPath } }] }, ...common });
  const existing = await payload.find({ collection: "redirects", where: { and: [{ domain: { equals: domain } }, { from: { equals: oldPath } }] }, limit: 1, ...common });
  if (existing.docs[0]) await payload.update({ collection: "redirects", id: existing.docs[0].id, data: { to: newPath, source: "article" }, ...common });
  else await payload.create({ collection: "redirects", data: { domain: Number(domain), from: oldPath, to: newPath, source: "article" }, ...common });
  return doc;
};

export const articleRedirectsOnDelete: CollectionAfterDeleteHook = async ({ doc, req }) => {
  const domain = idOf(doc?.domain);
  const path = doc?.path as string | null | undefined;
  if (!domain || !path || path === "/") return doc;
  const { payload } = req;
  const common = { overrideAccess: true, req, depth: 0 } as const;
  // Old addresses that led to the article lead home (no chain through the deleted address).
  await payload.update({ collection: "redirects", where: { and: [{ domain: { equals: domain } }, { to: { equals: path } }] }, data: { to: "/" }, ...common });
  // A published article's own address was public: it leads home too.
  if (doc.status !== "published") return doc;
  const existing = await payload.find({ collection: "redirects", where: { and: [{ domain: { equals: domain } }, { from: { equals: path } }] }, limit: 1, ...common });
  if (existing.docs[0]) await payload.update({ collection: "redirects", id: existing.docs[0].id, data: { to: "/", source: "article" }, ...common });
  else await payload.create({ collection: "redirects", data: { domain: Number(domain), from: path, to: "/", source: "article" }, ...common });
  return doc;
};

export const articleRevalidate: CollectionAfterChangeHook = ({ doc, previousDoc, context }) => {
  // « Publish all imported » revalidates once for the whole batch.
  if (context?.skipRevalidate) return doc;
  if (previousDoc?.status !== "published" && doc?.status !== "published") return doc;
  const tags = new Set<string>();
  for (const d of [idOf(doc.domain), idOf(previousDoc?.domain)]) if (d) tags.add(`domain:${d}`);
  if (tags.size) void revalidateTags({ reason: "blog-changed", tags: [...tags] });
  return doc;
};

export const articleRevalidateOnDelete: CollectionAfterDeleteHook = ({ doc }) => {
  const d = idOf(doc?.domain);
  if (doc?.status === "published" && d) void revalidateTags({ reason: "blog-changed", tags: [`domain:${d}`] });
  return doc;
};
