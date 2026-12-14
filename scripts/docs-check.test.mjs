// 027-illustrated-docs — one failing and one passing case per docs:check rule.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { check, imageLinks, isAnimation } from "./docs-check.mjs";

const FORBIDDEN = /real-domain\.test/i;

async function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "docs-check-"));
  for (const [name, content] of Object.entries(files)) {
    const p = path.join(root, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, typeof content === "function" ? await content() : content);
  }
  return root;
}

const still = () => sharp({ create: { width: 20, height: 10, channels: 3, background: "#333" } }).webp().toBuffer();
const animated = () =>
  // Two different frames (identical ones are merged into a single still).
  sharp(Buffer.concat([Buffer.alloc(20 * 10 * 4, 40), Buffer.alloc(20 * 10 * 4, 200)]), { raw: { width: 20, height: 20, channels: 4, pageHeight: 10 } })
    .webp({ loop: 0, delay: [500, 500] })
    .toBuffer();
const noise = (bytes) => () => Buffer.alloc(bytes, 1);

/** A clean guide: index + one chapter in both languages, one image listed in the shot list. */
const clean = {
  "README.md": "# Trefle\n",
  "docs/user-guide/README.md": "# Guide\n",
  "docs/user-guide/README.fr.md": "# Guide\n",
  "docs/user-guide/01-start.md": "![The menu](images/01-start-menu.webp)\n*The menu.*\n",
  "docs/user-guide/01-start.fr.md": "![Le menu](images/01-start-menu.webp)\n*Le menu.*\n",
  "docs/user-guide/shot-list.md": "# Shot list\n\n### 01-start-menu.webp\n- Used in: 01-start\n",
  "docs/user-guide/images/01-start-menu.webp": still,
};
const run = async (overrides = {}, remove = []) => {
  const files = { ...clean, ...overrides };
  for (const r of remove) delete files[r];
  return check(await tree(files), { forbidden: FORBIDDEN }).problems;
};

test("a clean guide passes", async () => {
  assert.deepEqual(await run(), []);
});

test("missing image", async () => {
  const p = await run({ "docs/user-guide/01-start.md": "![The menu](images/nope.webp)\n![The menu](images/01-start-menu.webp)\n" });
  assert.deepEqual(p, ["docs/user-guide/01-start.md:1: missing image images/nope.webp"]);
});

test("unused image", async () => {
  const p = await run({ "docs/images/tour.webp": still, "docs/user-guide/shot-list.md": clean["docs/user-guide/shot-list.md"] + "\n### tour.webp\n" });
  assert.deepEqual(p, ["unused image docs/images/tour.webp"]);
});

test("image without alt text", async () => {
  const p = await run({ "docs/user-guide/01-start.md": "![](images/01-start-menu.webp)\n" });
  assert.deepEqual(p, ["docs/user-guide/01-start.md:1: image without alt text images/01-start-menu.webp"]);
});

test("still and animation over their own budget", async () => {
  const okAnim = await run({
    "docs/images/tour.webp": animated,
    "README.md": "![Tour](docs/images/tour.webp)\n",
    "docs/user-guide/shot-list.md": clean["docs/user-guide/shot-list.md"] + "\n### tour.webp\n",
  });
  assert.deepEqual(okAnim, []);
  const p = await run({ "docs/user-guide/images/01-start-menu.webp": noise(301 * 1024) });
  assert.deepEqual(p, ["too large: docs/user-guide/images/01-start-menu.webp (301 KB > 300 KB)"]);
});

test("total budget of stills", async () => {
  const many = {};
  let links = "";
  let shots = "# Shot list\n";
  for (let i = 0; i < 52; i++) {
    many[`docs/images/s${i}.webp`] = noise(299 * 1024);
    links += `![s${i}](docs/images/s${i}.webp)\n`;
    shots += `\n### s${i}.webp\n`;
  }
  const p = await run({ ...many, "README.md": links, "docs/user-guide/shot-list.md": shots + "\n### 01-start-menu.webp\n" });
  assert.deepEqual(p, ["image budget exceeded: stills 15.2 MB > 15.0 MB"]);
});

test("French twin missing, either way", async () => {
  assert.deepEqual(await run({}, ["docs/user-guide/01-start.fr.md"]), ["missing French twin of 01-start.md"]);
  const p = await run({}, ["docs/user-guide/README.md"]);
  assert.deepEqual(p, ["missing English twin of README.fr.md"]);
});

test("real domain in guide text and in alt text", async () => {
  const p = await run({
    "docs/user-guide/01-start.md": "Open real-domain.test.\n![The menu](images/01-start-menu.webp)\n",
    "README.md": "Live at real-domain.test.\n![Admin of real-domain.test](docs/user-guide/images/01-start-menu.webp)\n",
  });
  assert.deepEqual(p, [
    "README.md:2: real domain name in alt text (use example.com or « your domain »)",
    "docs/user-guide/01-start.md:1: real domain name (use example.com or « your domain »)",
  ]);
});

test("shot list out of step with the images", async () => {
  assert.deepEqual(await run({ "docs/user-guide/shot-list.md": "# Shot list\n" }), ["not in shot list: 01-start-menu.webp"]);
  const p = await run({ "docs/user-guide/shot-list.md": clean["docs/user-guide/shot-list.md"] + "\n### gone.webp\n" });
  assert.deepEqual(p, ["shot list entry without image: gone.webp"]);
});

test("examples in code blocks are neither links nor shot-list entries", async () => {
  const fence = "```markdown\n### example.webp\n![x](images/nope.webp)\n```\n";
  const p = await run({
    "docs/user-guide/shot-list.md": clean["docs/user-guide/shot-list.md"] + fence,
    "docs/user-guide/01-start.md": clean["docs/user-guide/01-start.md"] + fence,
  });
  assert.deepEqual(p, []);
});

test("image links: Markdown and <img>, remote ones ignored", () => {
  const links = imageLinks('![A](a.webp)\n<img src="b.webp" alt="B" width="600">\n![C](https://x.test/c.png)\n');
  assert.deepEqual(links, [
    { alt: "A", src: "a.webp", line: 1 },
    { alt: "B", src: "b.webp", line: 2 },
  ]);
});

test("animated WebP is told apart from a still", async () => {
  const root = await tree({ "a.webp": animated, "s.webp": still, "g.gif": still });
  assert.equal(isAnimation(path.join(root, "a.webp")), true);
  assert.equal(isAnimation(path.join(root, "s.webp")), false);
  assert.equal(isAnimation(path.join(root, "g.gif")), true);
});
