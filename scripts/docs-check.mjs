#!/usr/bin/env node
/**
 * 027-illustrated-docs — checks the illustrated documentation (`npm run docs:check`).
 * Rules: specs/027-illustrated-docs/contracts/docs-tools.md. Plain Node, no dependency.
 *
 * The real production domains (forbidden in guide text and image alt text) are
 * read from the public kit's check (../trefle-public-kit/check.sh) or from
 * DOCS_FORBIDDEN (a regular expression); they are never written in this
 * repository, whose public copy must not contain them.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const LIMITS = { still: 300 * 1024, animation: 3 * 1024 * 1024, stills: 15 * 1024 * 1024, animations: 25 * 1024 * 1024 };
export const IMAGE_DIRS = ["docs/user-guide/images", "docs/images"];
const GUIDE = "docs/user-guide";
const SHOT_LIST = `${GUIDE}/shot-list.md`;
const IMAGE_EXT = /\.(webp|gif|png|jpe?g|svg)$/i;

/** True for a GIF or an animated WebP (VP8X chunk with the animation flag). */
export function isAnimation(file) {
  if (/\.gif$/i.test(file)) return true;
  if (!/\.webp$/i.test(file)) return false;
  const head = Buffer.alloc(21);
  const fd = fs.openSync(file, "r");
  try {
    fs.readSync(fd, head, 0, 21, 0);
  } finally {
    fs.closeSync(fd);
  }
  return head.toString("ascii", 12, 16) === "VP8X" && (head[20] & 0x02) !== 0;
}

/** The kit's forbidden-strings pattern, DOCS_FORBIDDEN, or null. */
export function forbiddenPattern(root, env = process.env) {
  if (env.DOCS_FORBIDDEN) return new RegExp(env.DOCS_FORBIDDEN, "i");
  const kit = path.resolve(root, "../trefle-public-kit/check.sh");
  if (!fs.existsSync(kit)) return null;
  const m = fs.readFileSync(kit, "utf8").match(/^forbidden='([^']+)'/m);
  return m ? new RegExp(m[1], "i") : null;
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

/** The text with fenced code blocks blanked out, line numbers kept (examples are not content). */
export function withoutFences(text) {
  let inFence = false;
  return text
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        return "";
      }
      return inFence ? "" : line;
    })
    .join("\n");
}

/** Every image reference in a Markdown text: ![alt](src) and <img src alt>. */
export function imageLinks(text) {
  const links = [];
  const lines = withoutFences(text).split("\n");
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) links.push({ alt: m[1], src: m[2], line: i + 1 });
    for (const m of line.matchAll(/<img\b[^>]*>/gi)) {
      const src = m[0].match(/\bsrc=["']([^"']+)["']/i)?.[1];
      const alt = m[0].match(/\balt=["']([^"']*)["']/i)?.[1] ?? "";
      if (src) links.push({ alt, src, line: i + 1 });
    }
  });
  return links.filter((l) => !/^(https?:|data:)/i.test(l.src));
}

export function check(root, { forbidden = forbiddenPattern(root) } = {}) {
  const problems = [];
  const rel = (p) => path.relative(root, p).split(path.sep).join("/");
  const pages = [path.join(root, "README.md"), ...walk(path.join(root, "docs")).filter((f) => f.endsWith(".md"))].filter((f) => fs.existsSync(f));
  const used = new Set();

  for (const page of pages) {
    const text = fs.readFileSync(page, "utf8");
    const inGuide = rel(page).startsWith(`${GUIDE}/`);
    for (const link of imageLinks(text)) {
      const target = path.resolve(path.dirname(page), decodeURI(link.src.split(/[?#]/)[0]));
      used.add(target);
      if (!fs.existsSync(target)) problems.push(`${rel(page)}:${link.line}: missing image ${link.src}`);
      if (!link.alt.trim()) problems.push(`${rel(page)}:${link.line}: image without alt text ${link.src}`);
      if (forbidden && forbidden.test(link.alt)) problems.push(`${rel(page)}:${link.line}: real domain name in alt text (use example.com or « your domain »)`);
    }
    if (inGuide && forbidden) {
      text.split("\n").forEach((line, i) => {
        if (forbidden.test(line)) problems.push(`${rel(page)}:${i + 1}: real domain name (use example.com or « your domain »)`);
      });
    }
  }

  const images = IMAGE_DIRS.flatMap((d) => walk(path.join(root, d))).filter((f) => IMAGE_EXT.test(f));
  const total = { stills: 0, animations: 0 };
  for (const img of images) {
    if (!used.has(img)) problems.push(`unused image ${rel(img)}`);
    const size = fs.statSync(img).size;
    const anim = isAnimation(img);
    total[anim ? "animations" : "stills"] += size;
    const limit = anim ? LIMITS.animation : LIMITS.still;
    if (size > limit) problems.push(`too large: ${rel(img)} (${Math.round(size / 1024)} KB > ${Math.round(limit / 1024)} KB)`);
  }
  const mb = (n) => (n / 1024 / 1024).toFixed(1);
  if (total.stills > LIMITS.stills) problems.push(`image budget exceeded: stills ${mb(total.stills)} MB > ${mb(LIMITS.stills)} MB`);
  if (total.animations > LIMITS.animations) problems.push(`image budget exceeded: animations ${mb(total.animations)} MB > ${mb(LIMITS.animations)} MB`);

  // French twins: README.md ↔ README.fr.md, NN-slug.md ↔ NN-slug.fr.md.
  const guidePages = fs.existsSync(path.join(root, GUIDE)) ? fs.readdirSync(path.join(root, GUIDE)).filter((f) => f.endsWith(".md")) : [];
  for (const f of guidePages) {
    if (f === "shot-list.md") continue;
    const twin = f.endsWith(".fr.md") ? f.replace(/\.fr\.md$/, ".md") : f.replace(/\.md$/, ".fr.md");
    if (!guidePages.includes(twin)) problems.push(f.endsWith(".fr.md") ? `missing English twin of ${f}` : `missing French twin of ${f}`);
  }

  // Shot list: one « ### file-name » entry per image, and no entry without its image.
  const shotFile = path.join(root, SHOT_LIST);
  const entries = fs.existsSync(shotFile) ? [...withoutFences(fs.readFileSync(shotFile, "utf8")).matchAll(/^###\s+(\S+)/gm)].map((m) => m[1]) : [];
  const names = new Set(images.map((i) => path.basename(i)));
  for (const img of images) if (!entries.includes(path.basename(img))) problems.push(`not in shot list: ${path.basename(img)}`);
  for (const e of entries) if (!names.has(e)) problems.push(`shot list entry without image: ${e}`);

  return { problems, images: images.length, animations: images.filter(isAnimation).length, bytes: total.stills + total.animations, domainRule: Boolean(forbidden) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = path.resolve(process.argv[2] ?? ".");
  const r = check(root);
  if (!r.domainRule) console.warn("docs:check: real-domain rule skipped (no ../trefle-public-kit/check.sh and no DOCS_FORBIDDEN)");
  if (r.problems.length) {
    for (const p of r.problems) console.error(p);
    console.error(`docs:check: ${r.problems.length} problem(s)`);
    process.exit(1);
  }
  console.log(`docs:check: OK (${r.images - r.animations} stills, ${r.animations} animations, ${(r.bytes / 1024 / 1024).toFixed(1)} MB)`);
}
