import type { Payload, TaskConfig } from "payload";

import { revalidateTags } from "../hooks/revalidate";

/**
 * 024-blog (T072) — gives the articles saved before thumbnails existed their
 * YouTube thumbnails: each article with a YouTube video and no thumbnail is
 * saved again, so the article hook fetches and stores them (`ensureEmbedPosters`).
 * Queued once by the migration that ships it; safe to run again (it only
 * touches articles still without one). One revalidation per domain at the end.
 */
export async function runVideoPosters(payload: Payload): Promise<{ articles: number }> {
  const todo = await payload.find({
    collection: "articles",
    where: { bodyHtml: { contains: 'data-provider="youtube"' } },
    limit: 0,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    context: {},
  });
  const domains = new Set<string>();
  let articles = 0;
  for (const doc of todo.docs) {
    const html = String(doc.bodyHtml ?? "");
    // Every YouTube figure already has its image: nothing to do.
    const videos = html.match(/<figure class="trefle-embed" data-provider="youtube"[^>]*>(<img class="trefle-embed-poster")?/g) ?? [];
    if (videos.every((v) => v.includes("trefle-embed-poster"))) continue;
    // Own context object per call (the storage plugin keeps per-upload state in it).
    const saved = await payload.update({ collection: "articles", id: doc.id, data: { body: doc.body }, overrideAccess: true, depth: 0, context: { skipRevalidate: true } });
    if (String(saved.bodyHtml ?? "").includes("trefle-embed-poster")) articles++;
    const domain = typeof doc.domain === "object" && doc.domain ? (doc.domain as { id: unknown }).id : doc.domain;
    if (doc.status === "published" && domain != null) domains.add(String(domain));
  }
  if (domains.size) await revalidateTags({ reason: "blog-changed", tags: [...[...domains].map((d) => `domain:${d}`), "page-list"] });
  payload.logger?.info({ msg: "video_posters_done", articles });
  return { articles };
}

export const videoPostersTask: TaskConfig<"video-posters"> = {
  slug: "video-posters",
  label: "Vignettes des vidéos",
  retries: 1,
  handler: async ({ req }) => {
    const { articles } = await runVideoPosters(req.payload);
    return { output: { articles } };
  },
  outputSchema: [{ name: "articles", type: "number" }],
};
