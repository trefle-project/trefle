import { WP_LEGACY_QUERY_PARAMS } from "@trefle/shared";

/**
 * 024-blog (research R6, contracts/public-routes.md) — WordPress addresses
 * that live in the query string. Pure: the middleware decides with these.
 */

/** `/?p=123` → `"/?p=123"`, the `from` the import stored; null when the URL carries no such link. */
export function wpLegacyKey(search: URLSearchParams): string | null {
  for (const name of WP_LEGACY_QUERY_PARAMS) {
    const value = search.get(name);
    if (value && /^\d{1,10}$/.test(value)) return `/?${name}=${value}`;
  }
  return null;
}

/** The same address without WordPress's comment-reply parameter, or null when it has none. */
export function withoutReplyToCom(pathname: string, search: URLSearchParams): string | null {
  if (!search.has("replytocom")) return null;
  const rest = new URLSearchParams(search);
  rest.delete("replytocom");
  const q = rest.toString();
  return q ? `${pathname}?${q}` : pathname;
}
