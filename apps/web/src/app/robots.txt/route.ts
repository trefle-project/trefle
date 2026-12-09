import { buildRobots, requestOrigin } from "../../lib/blog-feed";

/** GET /robots.txt (024-blog, US5) — crawl everything public, and where the sitemap is. */
export async function GET(): Promise<Response> {
  return new Response(buildRobots(await requestOrigin()), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
