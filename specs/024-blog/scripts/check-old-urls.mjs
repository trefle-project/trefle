#!/usr/bin/env node
/**
 * 024-blog (quickstart V4, SC-002) — every public address of the old
 * WordPress blog must answer on the new host with content or ONE permanent
 * redirect to content: never « not found ».
 *
 * Reads the old site's sitemap (and sitemap index), adds the WordPress
 * variants of FR-021 (with and without trailing slash, feeds, pagination,
 * categories, and `/?p=<id>` links when the export is given), then requests
 * each address on the new host without following redirects automatically.
 *
 * Usage:
 *   node check-old-urls.mjs <old-origin | saved-sitemap.xml> <new-origin> [wxr-export.xml] [--host <Host header>]
 * Save the old sitemap before the old site closes:
 *   curl -sL https://chtiguevara.org/sitemap.xml -o old-sitemap.xml
 * Examples:
 *   node check-old-urls.mjs https://chtiguevara.org http://localhost:3001 export.xml --host chtiguevara.localhost
 *   node check-old-urls.mjs https://chtiguevara.org https://www.chtiguevara.org
 * Exit code 1 when any address fails.
 */
import { readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";

const args = process.argv.slice(2);
const hostIdx = args.indexOf("--host");
const hostHeader = hostIdx >= 0 ? args.splice(hostIdx, 2)[1] : undefined;
const [oldOrigin, newOrigin, wxrFile] = args;
if (!oldOrigin || !newOrigin) {
  console.error("Usage: node check-old-urls.mjs <old-origin> <new-origin> [wxr-export.xml] [--host <Host>]");
  process.exit(2);
}

const locs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

async function sitemapUrls(url, depth = 0) {
  // A saved copy (taken before the old site closes) instead of a live address.
  if (!/^https?:\/\//.test(url)) return locs(readFileSync(url, "utf8")).filter((u) => !/\.(jpe?g|png|gif|webp|mp3|mp4)$/i.test(u));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  const xml = await res.text();
  if (/<sitemapindex/.test(xml) && depth < 2) return (await Promise.all(locs(xml).map((u) => sitemapUrls(u, depth + 1)))).flat();
  return locs(xml).filter((u) => !/\.(jpe?g|png|gif|webp|mp3|mp4)$/i.test(u));
}

const paths = new Set();
const sitemapSource = /^https?:\/\//.test(oldOrigin) ? `${oldOrigin.replace(/\/+$/, "")}/sitemap.xml` : oldOrigin;
for (const u of await sitemapUrls(sitemapSource)) {
  const p = new URL(u).pathname;
  paths.add(p);
  paths.add(p.endsWith("/") && p !== "/" ? p.slice(0, -1) : `${p}/`);
}
for (const p of ["/", "/page/2/", "/feed/", "/feed/rss/", "/feed/atom/", "/comments/feed/"]) paths.add(p);

if (wxrFile) {
  const xml = readFileSync(wxrFile, "utf8");
  for (const item of xml.split("<item>").slice(1)) {
    const type = /<wp:post_type><!\[CDATA\[(\w+)\]\]>/.exec(item)?.[1];
    const status = /<wp:status><!\[CDATA\[(\w+)\]\]>/.exec(item)?.[1];
    const id = /<wp:post_id>(\d+)<\/wp:post_id>/.exec(item)?.[1];
    if (status !== "publish" || !id) continue;
    if (type === "post") paths.add(`/?p=${id}`);
    if (type === "page") paths.add(`/?page_id=${id}`);
  }
  for (const m of xml.matchAll(/<wp:category_nicename><!\[CDATA\[([^\]]+)\]\]>/g)) if (m[1] !== "uncategorized") paths.add(`/category/${m[1]}/`);
  for (const m of xml.matchAll(/<wp:term_id>(\d+)<\/wp:term_id>\s*<wp:category_nicename><!\[CDATA\[([^\]]+)\]\]>/g)) if (m[2] !== "uncategorized") paths.add(`/?cat=${m[1]}`);
}

/** One request, no automatic redirect; the Host header can be forced (local *.localhost hosts). */
function head(url) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(u, { method: "GET", headers: hostHeader ? { host: hostHeader } : {}, timeout: 20_000 }, (res) => {
      res.resume();
      resolve({ status: res.statusCode ?? 0, location: res.headers.location ?? null });
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (e) => resolve({ status: 0, location: String(e.message) }));
    req.end();
  });
}

const base = newOrigin.replace(/\/+$/, "");
const results = [];
const queue = [...paths].sort();
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      // A WordPress query link must redirect (a 200 would be the home page).
      const mustRedirect = path.includes("?");
      // An address with a trailing slash may take two hops: Next's own 308
      // drops the slash (plan: Next's trailing-slash handling is left as it
      // is for the whole site), then a stored redirect — /feed/rss → /feed,
      // or a deleted article's address → the home. Allowed and counted.
      const maxHops = path.split("?")[0].endsWith("/") && path !== "/" ? 2 : 1;
      let current = path;
      let res = await head(base + current);
      const hops = [];
      while ([301, 308].includes(res.status) && res.location && hops.length < maxHops) {
        const target = new URL(res.location, base + current);
        current = `${target.pathname}${target.search}`;
        hops.push(current);
        res = await head(base + current);
      }
      // Two hops only when the first one just dropped the trailing slash.
      const slashFirst = hops.length < 2 || hops[0] === path.split("?")[0].replace(/\/+$/, "");
      const ok = res.status === 200 && (!mustRedirect || hops.length > 0) && slashFirst;
      results.push({ path, first: hops.length ? "redirect" : res.status, hops, final: res.status, ok });
    }
  }),
);

results.sort((a, b) => a.path.localeCompare(b.path));
for (const r of results) console.log(`${r.ok ? "OK  " : "FAIL"} ${r.hops.length ? `→ ${r.hops.join(" → ")} ` : ""}${r.final}  ${r.path}`);
const failed = results.filter((r) => !r.ok);
const one = results.filter((r) => r.ok && r.hops.length === 1).length;
const two = results.filter((r) => r.ok && r.hops.length === 2).length;
console.log(`\n${results.length} addresses: ${results.length - failed.length} OK (${one} through one permanent redirect, ${two} trailing-slash addresses through two), ${failed.length} failing.`);
process.exit(failed.length ? 1 : 0);
