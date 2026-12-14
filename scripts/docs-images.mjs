#!/usr/bin/env node
/**
 * 027-illustrated-docs — turn a raw capture into a documentation image.
 *
 *   node scripts/docs-images.mjs <raw> <output> [--blur x,y,w,h]... [--crop x,y,w,h] [--width N]
 *
 * Still (one frame in, .webp out) → WebP, quality 82, at most --width px wide
 *   (default 1440).
 * Animation (several frames in, e.g. the browser recorder's GIF) → animated
 *   WebP, quality 75 (or GIF when the output ends in .gif), at most --width px
 *   wide (default 1280), frame delays kept, loops forever. Animated WebP is
 *   10–15 times lighter than GIF on the admin's patterned background.
 * --blur rectangles are in the raw capture's pixels and are applied first, on
 * every frame of an animation; --crop (stills only) comes next, then the
 * resize. Exits 1 without writing when the result is over budget (still
 * 300 KB, animation 3 MB). See specs/027-illustrated-docs/contracts/docs-tools.md.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

export const BUDGET = { still: 300 * 1024, animation: 3 * 1024 * 1024 };

export function parseArgs(argv) {
  const opts = { blur: [], crop: null, width: null, inputs: [] };
  const rect = (v) => {
    const n = String(v ?? "").split(",").map(Number);
    if (n.length !== 4 || n.some((x) => !Number.isInteger(x) || x < 0) || n[2] === 0 || n[3] === 0) {
      throw new Error(`bad rectangle « ${v} » (expected x,y,w,h in pixels)`);
    }
    return { left: n[0], top: n[1], width: n[2], height: n[3] };
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--blur") opts.blur.push(rect(argv[++i]));
    else if (a === "--crop") opts.crop = rect(argv[++i]);
    else if (a === "--width") opts.width = Number(argv[++i]);
    else opts.inputs.push(a);
  }
  if (opts.inputs.length !== 2) {
    throw new Error("usage: docs-images.mjs <raw> <output> [--blur x,y,w,h]... [--crop x,y,w,h] [--width N]");
  }
  return opts;
}

/** Composites a blurred copy of each rectangle onto every frame of a stacked strip. */
async function blurStrip(strip, info, frameHeight, rects) {
  const pages = info.height / frameHeight;
  const base = () => sharp(strip, { raw: { width: info.width, height: info.height, channels: 4 } });
  const overlays = [];
  for (let p = 0; p < pages; p++) {
    for (const r of rects) {
      const width = Math.min(r.width, info.width - r.left);
      const height = Math.min(r.height, frameHeight - r.top);
      if (width <= 0 || height <= 0) throw new Error(`blur rectangle outside the image: ${r.left},${r.top},${r.width},${r.height}`);
      const top = r.top + p * frameHeight;
      const sigma = Math.max(12, Math.round(Math.min(width, height) / 3));
      const patch = await base().extract({ left: r.left, top, width, height }).blur(sigma).png().toBuffer();
      overlays.push({ input: patch, left: r.left, top });
    }
  }
  return base().composite(overlays).raw().toBuffer();
}

async function animation(raw, { blur, width, gif }) {
  const meta = await sharp(raw, { animated: true }).metadata();
  const frameHeight = meta.pageHeight ?? meta.height;
  const pages = meta.pages ?? 1;
  const { data, info } = await sharp(raw, { animated: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const strip = blur.length ? await blurStrip(data, info, frameHeight, blur) : data;
  const scale = Math.min(1, width / info.width);
  const outWidth = Math.round(info.width * scale);
  const outFrame = Math.round(frameHeight * scale);
  const resized = await sharp(strip, { raw: { width: info.width, height: info.height, channels: 4 } })
    .resize({ width: outWidth, height: outFrame * pages, fit: "fill" })
    .raw()
    .toBuffer();
  const out = sharp(resized, { raw: { width: outWidth, height: outFrame * pages, channels: 4, pageHeight: outFrame } });
  return gif
    ? out.gif({ effort: 10, colours: 128, dither: 0.5, loop: 0, delay: meta.delay, interFrameMaxError: 8, interPaletteMaxError: 6 }).toBuffer()
    : out.webp({ quality: 75, effort: 6, loop: 0, delay: meta.delay }).toBuffer();
}

async function still(raw, { blur, crop, width }) {
  let input = raw;
  if (blur.length) {
    const { data, info } = await sharp(raw).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const out = await blurStrip(data, info, info.height, blur);
    input = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  }
  let img = sharp(input);
  if (crop) img = img.extract(crop);
  return img.resize({ width, withoutEnlargement: true }).webp({ quality: 82, effort: 6 }).toBuffer();
}

/** Writes the processed image and returns its size in bytes; throws over budget. */
export async function processImage(input, output, opts = {}) {
  const blur = opts.blur ?? [];
  const crop = opts.crop ?? null;
  const ext = path.extname(output).toLowerCase();
  if (ext !== ".gif" && ext !== ".webp") throw new Error(`output must be .webp or .gif: ${output}`);
  const raw = fs.readFileSync(input);
  const frames = (await sharp(raw, { animated: true }).metadata()).pages ?? 1;
  const isAnimation = frames > 1 || ext === ".gif";
  if (isAnimation && crop) throw new Error("--crop is for stills only");
  const width = opts.width ?? (isAnimation ? 1280 : 1440);
  const result = isAnimation
    ? await animation(raw, { blur, width, gif: ext === ".gif" })
    : await still(raw, { blur, crop, width });
  const budget = isAnimation ? BUDGET.animation : BUDGET.still;
  if (result.length > budget) {
    const kb = (n) => `${Math.round(n / 1024)} KB`;
    throw Object.assign(new Error(`too large: ${output} (${kb(result.length)} > ${kb(budget)})`), { code: "OVER_BUDGET" });
  }
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, result);
  return result.length;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const opts = parseArgs(process.argv.slice(2));
    const size = await processImage(opts.inputs[0], opts.inputs[1], opts);
    console.log(`${opts.inputs[1]}: ${Math.round(size / 1024)} KB`);
  } catch (e) {
    console.error(`docs-images: ${e.message}`);
    process.exit(1);
  }
}
