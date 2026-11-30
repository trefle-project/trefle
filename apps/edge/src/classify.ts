import { LEGACY_PUBLIC_PATHS, LEGAL_NOTICE_PAGE_PATH, MEASUREMENT_PAGE_PATH, PRIVACY_PAGE_PATH, WP_LEGACY_QUERY_PARAMS } from "@trefle/shared";

/**
 * 020-edge-html-cache, contracts/edge-worker.md §1 — which requests the Worker
 * serves from the edge cache ("page") and which go to the origin untouched
 * ("pass"): anything but GET/HEAD, Next's client-navigation requests (their
 * RSC payloads are per request), and the pages that carry per-visitor
 * content.
 */
const PASS_HEADERS = ["rsc", "next-router-state-tree", "next-router-prefetch"];
// 018 — the measurement page; 021 — the legal pages, whose language is in the
// query string (cached pages are fetched without it); 023 — their French
// paths of before, which redirect with the query kept.
const PASS_PATHS = new Set([
  "/confirm",
  "/confirmation",
  "/unsubscribe",
  "/form-retry",
  MEASUREMENT_PAGE_PATH,
  PRIVACY_PAGE_PATH,
  LEGAL_NOTICE_PAGE_PATH,
  ...Object.keys(LEGACY_PUBLIC_PATHS),
]);

// 024-blog (research R6) — feeds, sitemap and robots are XML/text the origin
// caches itself; WordPress links in the query string are answered by the
// origin (a redirect): cached pages are fetched without their query, so the
// edge would otherwise serve them the home page.
const BLOG_PASS_RE = /^\/(?:feed(?:\/.*)?|comments\/feed|category\/[^/]+\/feed|sitemap\.xml|robots\.txt)$/;
const WP_QUERY_PARAMS = [...WP_LEGACY_QUERY_PARAMS, "replytocom"];

export function classify(request: Request): "pass" | "page" {
  if (request.method !== "GET" && request.method !== "HEAD") return "pass";
  if (PASS_HEADERS.some((name) => request.headers.has(name))) return "pass";
  const url = new URL(request.url);
  if (url.searchParams.has("_rsc")) return "pass";
  if (url.pathname === "/preview" || url.pathname.startsWith("/preview/")) return "pass";
  if (PASS_PATHS.has(url.pathname)) return "pass";
  if (BLOG_PASS_RE.test(url.pathname.replace(/\/+$/, ""))) return "pass";
  if (WP_QUERY_PARAMS.some((name) => url.searchParams.has(name))) return "pass";
  return "page";
}
