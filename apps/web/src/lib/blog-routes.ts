import { ARTICLE_PATH_RE } from "@trefle/shared";

/**
 * 024-blog (research R4, contracts/public-routes.md) — which blog address a
 * path is, on a domain whose blog is on. Pure: the catch-all route asks it
 * only after no page answered at that path.
 */
export type BlogRoute =
  | { kind: "home"; page: number }
  | { kind: "category"; slug: string; page: number }
  | { kind: "article"; path: string }
  | { kind: "redirect"; to: string };

const SLUG = "([a-z0-9]+(?:-[a-z0-9]+)*)";
const PAGE = "(?:/page/(\\d{1,4}))?";
const HOME_RE = new RegExp(`^${PAGE}$`);
const CATEGORY_RE = new RegExp(`^/category/${SLUG}${PAGE}$`);

/** `n` from `/page/<n>`: 1 when absent, null when invalid (0, leading zeros). */
function pageNumber(raw: string | undefined): number | null {
  if (raw === undefined) return 1;
  if (!/^[1-9]\d*$/.test(raw)) return null;
  return Number(raw);
}

/** WordPress feed addresses that all lead to the blog's one feed (`/category/x/feed` too, until per-category feeds exist). */
const FEED_VARIANT_RE = /^(?:\/feed\/(?:rss2?|atom|rdf)|\/comments\/feed|\/category\/[a-z0-9-]+\/feed)$/;

export function matchBlogRoute(path: string): BlogRoute | null {
  if (path === "/") return { kind: "home", page: 1 };
  if (FEED_VARIANT_RE.test(path)) return { kind: "redirect", to: "/feed" };

  const home = HOME_RE.exec(path);
  if (home) {
    const n = pageNumber(home[1]);
    if (n === null) return null;
    return n === 1 ? { kind: "redirect", to: "/" } : { kind: "home", page: n };
  }

  const cat = CATEGORY_RE.exec(path);
  if (cat) {
    const n = pageNumber(cat[2]);
    if (n === null) return null;
    if (n === 1 && cat[2] !== undefined) return { kind: "redirect", to: `/category/${cat[1]}` };
    return { kind: "category", slug: cat[1]!, page: n };
  }

  if (ARTICLE_PATH_RE.test(path)) return { kind: "article", path };
  return null;
}

/** `/page/<n>` under a list's base (`/` or `/category/x`). */
export function listPageHref(base: string, page: number): string {
  if (page <= 1) return base;
  return base === "/" ? `/page/${page}` : `${base}/page/${page}`;
}
