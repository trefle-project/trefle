import { DEFAULT_ZONE, isValidZone, zoneDay } from "../admin-time";

/**
 * 024-blog (research R3) — an article's public address, `/YYYY/MM/DD/<slug>`,
 * from its publication instant and slug. The day is the calendar day in the
 * blog's time zone, so « 23:30 on 21 August, Paris time » stays the 21st
 * whatever the server's zone.
 */
export function articlePath(publishedAt: Date | string, slug: string, timeZone?: string | null): string {
  const tz = isValidZone(timeZone) ? timeZone : DEFAULT_ZONE;
  const day = zoneDay(new Date(publishedAt), tz);
  return `/${day.replace(/-/g, "/")}/${slug}`;
}

/** « Trou d'la Sécu ! » → `trou-dla-secu`. Lowercase ASCII words joined by `-`. */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

/** A slug in the `a-z0-9-` form the paths use. */
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** `slug`, or `slug-2`, `slug-3`… — the first one not in `taken`. */
export function nextFreeSlug(slug: string, taken: ReadonlySet<string>): string {
  if (!taken.has(slug)) return slug;
  for (let n = 2; ; n++) {
    const candidate = `${slug}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
