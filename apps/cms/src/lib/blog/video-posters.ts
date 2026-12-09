import { createHash } from "node:crypto";

import type { Payload } from "payload";
import sharp from "sharp";
import { embedFromUrl } from "@trefle/shared";

import { downloadMedia, normalise } from "../import/images";

/**
 * 024-blog (T072) — a YouTube video in an article shows its thumbnail, served
 * by us: at save, the server fetches it ONCE from YouTube and stores it in the
 * media library; the embed block keeps it as its `poster`. Visitors then load
 * our copy, and nothing reaches Google before they click « Play » (research R8).
 * An editor can replace the poster by hand; an existing one is never touched.
 */

export type PosterDeps = {
  download: (url: string) => Promise<Buffer>;
  normalise: (input: Buffer, displayWidth: number) => Promise<Buffer>;
  width: (input: Buffer) => Promise<number>;
};

export const defaultPosterDeps: PosterDeps = {
  download: (url) => downloadMedia(url, "image/"),
  normalise,
  width: async (input) => (await sharp(input).metadata()).width ?? 0,
};

/** A deleted or private video still answers, with YouTube's 120×90 grey stand-in: not a thumbnail. */
const MIN_POSTER_WIDTH = 200;

/** The largest still YouTube has: maxres only exists for HD uploads, hq always does (letterboxed 4:3). */
export const youtubePosterUrls = (id: string) => [`https://i.ytimg.com/vi/${id}/maxresdefault.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`];

export function youtubeIdOf(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const embed = embedFromUrl(url);
  if (embed?.provider !== "youtube") return null;
  return embed.iframeSrc.match(/\/embed\/([A-Za-z0-9_-]{11})$/)?.[1] ?? null;
}

type Node = { type?: string; fields?: Record<string, unknown>; children?: Node[] };

function embedNodes(node: Node | undefined, out: Node[] = []): Node[] {
  if (!node) return out;
  if (node.type === "block" && node.fields?.blockType === "embed") out.push(node);
  for (const c of node.children ?? []) embedNodes(c, out);
  return out;
}

/** The media id of a poster already in the library for this video (any earlier save, any article). */
async function existingPoster(payload: Payload, id: string): Promise<number | null> {
  const found = await payload.find({
    collection: "media",
    where: { filename: { contains: `youtube-${id}-` } },
    limit: 20,
    depth: 0,
    overrideAccess: true,
    // Own object per call: the storage plugin keeps per-upload state in `context`.
    context: {},
  });
  // The database compares without case; YouTube ids are case-sensitive.
  const own = found.docs.find((d) => String(d.filename ?? "").startsWith(`youtube-${id}-`));
  return (own?.id as number | undefined) ?? null;
}

async function createPoster(payload: Payload, id: string, caption: string, deps: PosterDeps): Promise<number | null> {
  for (const url of youtubePosterUrls(id)) {
    let raw: Buffer;
    try {
      raw = await deps.download(url);
    } catch {
      continue;
    }
    if ((await deps.width(raw)) < MIN_POSTER_WIDTH) continue;
    const data = await deps.normalise(raw, 1280);
    const hash = createHash("sha256").update(data).digest("hex").slice(0, 8);
    const media = await payload.create({
      collection: "media",
      data: { alt: caption || `YouTube ${id}`, altPending: false },
      file: { data, name: `youtube-${id}-${hash}.webp`, mimetype: "image/webp", size: data.length },
      overrideAccess: true,
      depth: 0,
      // No `req`: the article's request (and its context) must not be shared with the upload.
      context: {},
    });
    return media.id as number;
  }
  return null;
}

/**
 * Gives every YouTube embed of a body without a poster its thumbnail. Returns
 * a new body when it changed one, else the same object. Never throws for a
 * thumbnail that can't be fetched: the video keeps its plain « Play » button.
 */
export async function ensureEmbedPosters(body: unknown, payload: Payload, deps: PosterDeps = defaultPosterDeps): Promise<unknown> {
  const root = (body as { root?: Node } | null | undefined)?.root;
  if (!root) return body;
  const missing = embedNodes(root).filter((n) => youtubeIdOf(n.fields?.url) && n.fields?.poster == null);
  if (!missing.length) return body;

  const copy = structuredClone(body) as { root: Node };
  const nodes = embedNodes(copy.root).filter((n) => youtubeIdOf(n.fields?.url) && n.fields?.poster == null);
  const byVideo = new Map<string, number | null>();
  let changed = false;
  // One after the other: a handful per article, and uploads must not run in parallel on shared state.
  for (const node of nodes) {
    const id = youtubeIdOf(node.fields!.url)!;
    if (!byVideo.has(id)) {
      try {
        byVideo.set(id, (await existingPoster(payload, id)) ?? (await createPoster(payload, id, String(node.fields!.caption ?? "").trim(), deps)));
      } catch (e) {
        payload.logger?.warn({ msg: "video_poster_failed", video: id, err: (e as Error).message });
        byVideo.set(id, null);
      }
    }
    const poster = byVideo.get(id);
    if (poster != null) {
      node.fields!.poster = poster;
      changed = true;
    }
  }
  return changed ? copy : body;
}
