// 027-illustrated-docs — scripts/docs-images.mjs: formats, blur, crop, budget.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";
import { parseArgs, processImage } from "./docs-images.mjs";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "docs-images-"));
const at = (name) => path.join(dir, name);

/**
 * A white image with a black square at (10,10)–(30,30); frames stacked when
 * pages > 1, each with a grey mark at a different place (identical frames
 * would be merged into one).
 */
async function source(name, { width = 100, height = 60, pages = 1 } = {}) {
  const square = await sharp({ create: { width: 20, height: 20, channels: 4, background: "#000" } }).png().toBuffer();
  const mark = await sharp({ create: { width: 8, height: 8, channels: 4, background: "#888" } }).png().toBuffer();
  const composites = Array.from({ length: pages }, (_, p) => [
    { input: square, left: 10, top: 10 + p * height },
    { input: mark, left: 50 + p * 10, top: 40 + p * height },
  ]).flat();
  const strip = await sharp({ create: { width, height: height * pages, channels: 4, background: "#fff" } })
    .composite(composites)
    .raw()
    .toBuffer();
  const img = sharp(strip, { raw: { width, height: height * pages, channels: 4, pageHeight: height } });
  const file = at(name);
  await (pages > 1 ? img.gif({ delay: Array(pages).fill(300), loop: 0 }) : img.png()).toFile(file);
  return file;
}
const pixel = async (file, x, y, page = 0) => {
  const { data, info } = await sharp(file, { page }).raw().toBuffer({ resolveWithObject: true });
  return data[(y * info.width + x) * info.channels];
};

test("parseArgs reads rectangles and rejects bad ones", () => {
  const o = parseArgs(["in.png", "out.webp", "--blur", "1,2,3,4", "--blur", "0,0,5,5", "--crop", "0,0,10,10", "--width", "800"]);
  assert.deepEqual(o.blur, [{ left: 1, top: 2, width: 3, height: 4 }, { left: 0, top: 0, width: 5, height: 5 }]);
  assert.deepEqual(o.crop, { left: 0, top: 0, width: 10, height: 10 });
  assert.equal(o.width, 800);
  assert.throws(() => parseArgs(["a", "b", "--blur", "1,2,3"]), /bad rectangle/);
  assert.throws(() => parseArgs(["a"]), /usage/);
});

test("a still becomes a WebP no wider than --width", async () => {
  const out = at("still.webp");
  await processImage(await source("s.png", { width: 200 }), out, { width: 100 });
  const m = await sharp(out).metadata();
  assert.equal(m.format, "webp");
  assert.equal(m.width, 100);
});

test("blur hides the area it covers, and only it", async () => {
  const out = at("blurred.webp");
  await processImage(await source("b.png"), out, { blur: [{ left: 0, top: 0, width: 45, height: 45 }] });
  assert.ok((await pixel(out, 20, 20)) > 80, "the black square is blurred into the white"); // black was 0
  assert.ok((await pixel(out, 80, 50)) > 240, "outside the rectangle stays white");
});

test("crop keeps the region asked for", async () => {
  const out = at("cropped.webp");
  await processImage(await source("c.png"), out, { crop: { left: 10, top: 10, width: 20, height: 20 } });
  const m = await sharp(out).metadata();
  assert.equal([m.width, m.height].join("x"), "20x20");
});

test("an animation stays animated, keeps its delays, and is blurred on every frame", async () => {
  const out = at("anim.webp");
  await processImage(await source("a.gif", { pages: 3 }), out, { blur: [{ left: 0, top: 0, width: 45, height: 45 }] });
  const m = await sharp(out, { animated: true }).metadata();
  assert.equal(m.pages, 3);
  assert.deepEqual(m.delay, [300, 300, 300]);
  for (const page of [0, 1, 2]) assert.ok((await pixel(out, 20, 20, page)) > 80, `frame ${page} blurred`);
  await assert.rejects(processImage(at("a.gif"), at("x.webp"), { crop: { left: 0, top: 0, width: 5, height: 5 } }), /stills only/);
});

test("over budget: nothing is written", async () => {
  const big = at("noise.png");
  const { width, height } = { width: 1400, height: 900 };
  const data = Buffer.alloc(width * height * 3);
  for (let i = 0; i < data.length; i++) data[i] = (i * 2654435761) >>> 24;
  await sharp(data, { raw: { width, height, channels: 3 } }).png().toFile(big);
  const out = at("noise.webp");
  await assert.rejects(processImage(big, out), /too large/);
  assert.equal(fs.existsSync(out), false);
});
