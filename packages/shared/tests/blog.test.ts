import { describe, expect, it } from "vitest";

import { ARTICLE_PATH_RE, embedFromUrl, isBlogReservedPath } from "../src/blog";

describe("embedFromUrl (024-blog, research R8)", () => {
  const yt = "https://www.youtube-nocookie.com/embed/wdyC0Oad460";

  it.each([
    "http://www.youtube.com/watch?v=wdyC0Oad460",
    "https://youtube.com/watch?v=wdyC0Oad460&feature=related",
    "https://m.youtube.com/watch?v=wdyC0Oad460",
    "https://youtu.be/wdyC0Oad460",
    "https://www.youtube.com/embed/wdyC0Oad460",
    "https://www.youtube.com/shorts/wdyC0Oad460",
    "//www.youtube.com/watch?v=wdyC0Oad460",
  ])("plays %s from youtube-nocookie", (url) => {
    expect(embedFromUrl(url)).toEqual({ provider: "youtube", providerName: "YouTube", iframeSrc: yt });
  });

  it("refuses a YouTube URL without a valid id", () => {
    expect(embedFromUrl("https://www.youtube.com/watch?v=short")).toBeNull();
    expect(embedFromUrl("https://www.youtube.com/@ChtiGuevaraChannel")).toBeNull();
  });

  it("knows Vimeo, Dailymotion and SoundCloud", () => {
    expect(embedFromUrl("https://vimeo.com/123456")?.iframeSrc).toBe("https://player.vimeo.com/video/123456");
    expect(embedFromUrl("https://www.dailymotion.com/video/x7tgad0")?.iframeSrc).toBe("https://www.dailymotion.com/embed/video/x7tgad0");
    expect(embedFromUrl("https://dai.ly/x7tgad0")?.provider).toBe("dailymotion");
    expect(embedFromUrl("https://soundcloud.com/artist/track")?.iframeSrc).toBe(
      "https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fartist%2Ftrack",
    );
  });

  it("returns null for other hosts and non-http URLs", () => {
    expect(embedFromUrl("https://example.com/video.mp4")).toBeNull();
    expect(embedFromUrl("https://video.wordpress.com/embed/EZhlFvxt")).toBeNull();
    expect(embedFromUrl("javascript:alert(1)")).toBeNull();
    expect(embedFromUrl("not a url")).toBeNull();
  });
});

describe("blog paths (024-blog, research R4)", () => {
  it("matches article paths only", () => {
    expect(ARTICLE_PATH_RE.test("/2012/08/21/pirate-de-la-deule")).toBe(true);
    expect(ARTICLE_PATH_RE.test("/2012/13/21/x")).toBe(false);
    expect(ARTICLE_PATH_RE.test("/2012/08/21/")).toBe(false);
    expect(ARTICLE_PATH_RE.test("/2012/08/21/Pirate")).toBe(false);
  });

  it("flags the paths a blog answers on", () => {
    for (const p of ["/feed", "/feed/rss", "/page/2", "/category/photo", "/comments/feed", "/sitemap.xml", "/2012/08/21/x"]) {
      expect(isBlogReservedPath(p), p).toBe(true);
    }
    for (const p of ["/", "/feedback", "/pages", "/contact", "/categoryx"]) {
      expect(isBlogReservedPath(p), p).toBe(false);
    }
  });
});
