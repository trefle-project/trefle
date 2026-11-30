/**
 * 024-blog — what the CMS and the renderer both need to agree on for blogs:
 * the paths a blog owns on its domain, the WordPress query links that
 * redirect, and the embed providers an article may contain
 * (specs/024-blog/research.md R4, R6, R8).
 */

/**
 * Path prefixes a domain's blog answers on (besides `/` and the article
 * paths `/YYYY/MM/DD/<slug>`). A page under one of them hides the blog route
 * (the page wins) — the admin warns about it when the blog is turned on.
 */
export const BLOG_RESERVED_PREFIXES = ["/feed", "/page/", "/category/", "/comments/feed", "/sitemap.xml", "/robots.txt"] as const;

/** `/YYYY/MM/DD/<slug>` — an article path. */
export const ARTICLE_PATH_RE = /^\/(\d{4})\/(0[1-9]|1[0-2])\/(0[1-9]|[12]\d|3[01])\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

/** True for a path the blog of a domain would answer on. */
export function isBlogReservedPath(path: string): boolean {
  if (ARTICLE_PATH_RE.test(path)) return true;
  return BLOG_RESERVED_PREFIXES.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p || path.startsWith(`${p}/`)));
}

/** WordPress query links (`/?p=123`) that redirect to their Trefle equivalent. */
export const WP_LEGACY_QUERY_PARAMS = ["p", "page_id", "cat", "attachment_id"] as const;
export type WpLegacyQueryParam = (typeof WP_LEGACY_QUERY_PARAMS)[number];

// --- Embeds ------------------------------------------------------------------

export type EmbedProvider = "youtube" | "vimeo" | "dailymotion" | "soundcloud";

export type Embed = {
  provider: EmbedProvider;
  /** Name shown on the click-to-load placeholder. */
  providerName: string;
  /** The player address loaded on click. */
  iframeSrc: string;
};

const PROVIDER_NAMES: Record<EmbedProvider, string> = {
  youtube: "YouTube",
  vimeo: "Vimeo",
  dailymotion: "Dailymotion",
  soundcloud: "SoundCloud",
};

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^(www\.|m\.)/, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(?:embed|shorts|v|live)\/([^/?#]+)/);
      id = m?.[1] ?? null;
    }
  }
  return id && YT_ID.test(id) ? id : null;
}

/**
 * The provider and player address for a pasted video or audio URL, or null
 * when the URL is not from a supported provider (the article then shows it
 * as a plain link). YouTube plays from youtube-nocookie.com.
 */
export function embedFromUrl(raw: string): Embed | null {
  let url: URL;
  try {
    url = new URL(raw.trim().replace(/^\/\//, "https://"));
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^www\./, "");

  const make = (provider: EmbedProvider, iframeSrc: string): Embed => ({ provider, providerName: PROVIDER_NAMES[provider], iframeSrc });

  const yt = youtubeId(url);
  if (yt) return make("youtube", `https://www.youtube-nocookie.com/embed/${yt}`);

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const m = url.pathname.match(/^\/(?:video\/)?(\d+)/);
    if (m) return make("vimeo", `https://player.vimeo.com/video/${m[1]}`);
  }
  if (host === "dailymotion.com" || host === "dai.ly") {
    const m = host === "dai.ly" ? url.pathname.match(/^\/([a-zA-Z0-9]+)/) : url.pathname.match(/^\/(?:embed\/)?video\/([a-zA-Z0-9]+)/);
    if (m) return make("dailymotion", `https://www.dailymotion.com/embed/video/${m[1]}`);
  }
  if (host === "soundcloud.com" && url.pathname.split("/").filter(Boolean).length >= 2) {
    const track = `https://soundcloud.com${url.pathname}`;
    return make("soundcloud", `https://w.soundcloud.com/player/?url=${encodeURIComponent(track)}`);
  }
  return null;
}
