import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";

import { articleLastModified, articleShareImage, articleYouTube, blogPostingJsonLd, buildRobots, buildRss, buildSitemap, xmlEscape } from "../src/lib/blog-feed";

/**
 * 024-blog (US5, contracts/public-routes.md) — the feed, sitemap, robots.txt
 * and an article's structured data.
 */
const ORIGIN = "https://www.blog.test";
const parse = (xml: string) => {
  const doc = new JSDOM(xml, { contentType: "text/xml" }).window.document;
  expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
  return doc;
};

describe("buildRss", () => {
  const articles = [
    { title: "Trou d'la Sécu", path: "/2012/10/02/trou-dela-secu", publishedAt: "2012-10-02T18:58:54.000Z", excerpt: null, category: { id: 1, name: "Video", slug: "video" }, summary: "Eul sécu <&> \u0001ch'ti" },
    { title: "A & B", path: "/2012/09/12/a-b", publishedAt: "2012-09-12T13:50:52.000Z", excerpt: null, category: 1, summary: "" },
  ];

  it("is well-formed RSS 2.0 with escaped text and original dates", () => {
    const doc = parse(buildRss({ origin: ORIGIN, title: "chtiguevara", description: "Viv' Eul' Revolution !", language: "fr", articles }));
    expect(doc.querySelector("channel > title")?.textContent).toBe("chtiguevara");
    const items = Array.from(doc.querySelectorAll("item"));
    expect(items).toHaveLength(2);
    expect(items[0]!.querySelector("link")?.textContent).toBe(`${ORIGIN}/2012/10/02/trou-dela-secu`);
    expect(items[0]!.querySelector("pubDate")?.textContent).toBe("Tue, 02 Oct 2012 18:58:54 GMT");
    expect(items[0]!.querySelector("category")?.textContent).toBe("Video");
    expect(items[0]!.querySelector("description")?.textContent).toBe("Eul sécu <&> ch'ti");
    expect(items[1]!.querySelector("title")?.textContent).toBe("A & B");
    expect(doc.querySelector("channel > lastBuildDate")?.textContent).toBe("Tue, 02 Oct 2012 18:58:54 GMT");
  });

  it("has a self link and no lastBuildDate when empty", () => {
    const xml = buildRss({ origin: ORIGIN, title: "t", description: "", language: "fr", articles: [] });
    parse(xml);
    expect(xml).toContain(`<atom:link href="${ORIGIN}/feed" rel="self" type="application/rss+xml"/>`);
    expect(xml).not.toContain("lastBuildDate");
  });
});

describe("buildSitemap", () => {
  it("lists each address once with its last change", () => {
    const doc = parse(
      buildSitemap(ORIGIN, [
        { path: "/", lastmod: "2012-10-02T18:58:54.000Z" },
        { path: "/2012/10/02/trou-dela-secu", lastmod: "2012-10-03T00:00:00.000Z" },
        { path: "/2012/10/02/trou-dela-secu", lastmod: "2012-10-03T00:00:00.000Z" },
        { path: "/category/video" },
      ]),
    );
    const locs = Array.from(doc.querySelectorAll("loc")).map((l) => l.textContent);
    expect(locs).toEqual([`${ORIGIN}/`, `${ORIGIN}/2012/10/02/trou-dela-secu`, `${ORIGIN}/category/video`]);
    expect(doc.querySelectorAll("lastmod")).toHaveLength(2);
  });
});

describe("buildRobots", () => {
  it("allows the site, keeps Trefle's working addresses out, points at the sitemap", () => {
    const robots = buildRobots(ORIGIN);
    expect(robots).toContain("User-agent: *\nAllow: /");
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Disallow: /preview/");
    expect(robots).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });
});

describe("blogPostingJsonLd", () => {
  it("describes the article and can't close its script element", () => {
    const json = blogPostingJsonLd(
      ORIGIN,
      { id: 1, title: "</script><b>x", slug: "x", path: "/2012/05/07/x", publishedAt: "2012-05-07T07:25:52.000Z", updatedAt: "2012-05-08T00:00:00.000Z", authorName: "Chti Guevara" },
      "chtiguevara",
      { image: "https://assets.test/a.webp" },
    );
    expect(json).not.toContain("</script>");
    expect(JSON.parse(json)).toEqual({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: "</script><b>x",
      datePublished: "2012-05-07T07:25:52.000Z",
      dateModified: "2012-05-08T00:00:00.000Z",
      mainEntityOfPage: `${ORIGIN}/2012/05/07/x`,
      url: `${ORIGIN}/2012/05/07/x`,
      image: "https://assets.test/a.webp",
      author: { "@type": "Person", name: "Chti Guevara" },
      publisher: { "@type": "Organization", name: "chtiguevara" },
    });
  });

  it("adds a VideoObject for a YouTube video", () => {
    const json = JSON.parse(
      blogPostingJsonLd(ORIGIN, { id: 2, title: "Eul' Maroilles", slug: "m", path: "/2012/05/16/m", publishedAt: "2012-05-16T08:00:00.000Z", updatedAt: "2012-05-16T08:00:00.000Z", bodyHtml: YT }, "chtiguevara", { description: "Une vidéo." }),
    );
    expect(json.description).toBe("Une vidéo.");
    expect(json.video).toEqual({
      "@type": "VideoObject",
      name: "Eul' Maroilles",
      description: "Une vidéo.",
      thumbnailUrl: "https://i.ytimg.com/vi/wdyC0Oad460/hqdefault.jpg",
      uploadDate: "2012-05-16T08:00:00.000Z",
      embedUrl: "https://www.youtube-nocookie.com/embed/wdyC0Oad460",
      url: "https://www.youtube.com/watch?v=wdyC0Oad460",
    });
  });

  it("escapes XML", () => {
    expect(xmlEscape(`a<b>&"c'`)).toBe("a&lt;b&gt;&amp;&quot;c&apos;");
  });
});

const YT = '<figure class="trefle-embed" data-provider="youtube" data-src="https://www.youtube-nocookie.com/embed/wdyC0Oad460"><a href="https://www.youtube.com/watch?v=wdyC0Oad460">YouTube</a></figure>';

describe("articleLastModified", () => {
  const published = "2012-05-07T07:25:52.000Z";
  it("keeps the publication date for an article imported and published the same day", () => {
    expect(articleLastModified({ publishedAt: published, createdAt: "2026-11-28T10:00:00.000Z", updatedAt: "2026-11-28T10:05:00.000Z" })).toBe(published);
  });
  it("takes the last save of an imported article edited later", () => {
    expect(articleLastModified({ publishedAt: published, createdAt: "2026-11-28T10:00:00.000Z", updatedAt: "2026-12-03T09:00:00.000Z" })).toBe("2026-12-03T09:00:00.000Z");
  });
  it("takes the last save of an article written in Trefle", () => {
    expect(articleLastModified({ publishedAt: "2026-11-01T08:00:00.000Z", createdAt: "2026-10-31T08:00:00.000Z", updatedAt: "2026-11-01T09:00:00.000Z" })).toBe("2026-11-01T09:00:00.000Z");
  });
  it("never goes before the publication date (scheduled article)", () => {
    expect(articleLastModified({ publishedAt: "2026-12-01T08:00:00.000Z", createdAt: "2026-11-20T08:00:00.000Z", updatedAt: "2026-11-20T09:00:00.000Z" })).toBe("2026-12-01T08:00:00.000Z");
  });
});

describe("articleShareImage", () => {
  const base = { id: 1, title: "t", slug: "t", path: "/t", publishedAt: "2012-01-01T00:00:00.000Z", updatedAt: "2012-01-01T00:00:00.000Z" };
  it("prefers the featured image, then the YouTube thumbnail, then the fallback", () => {
    expect(articleShareImage({ ...base, featuredImage: { id: 3, url: "https://assets.test/f.jpg" }, bodyHtml: YT }, "https://assets.test/logo.png")).toBe("https://assets.test/f.jpg");
    expect(articleShareImage({ ...base, bodyHtml: YT }, "https://assets.test/logo.png")).toBe("https://i.ytimg.com/vi/wdyC0Oad460/hqdefault.jpg");
    expect(articleShareImage({ ...base, bodyHtml: "<p>x</p>" }, "https://assets.test/logo.png")).toBe("https://assets.test/logo.png");
    expect(articleShareImage({ ...base, bodyHtml: "<p>x</p>" })).toBeUndefined();
  });
  it("prefers the thumbnail stored with us (T072) to YouTube's", () => {
    const withPoster = YT.replace("embed/wdyC0Oad460\">", 'embed/wdyC0Oad460"><img class="trefle-embed-poster" src="https://assets.test/youtube-wdyC0Oad460-1a2b3c4d.webp?a=1&amp;b=2" alt="">');
    expect(articleShareImage({ ...base, bodyHtml: withPoster })).toBe("https://assets.test/youtube-wdyC0Oad460-1a2b3c4d.webp?a=1&b=2");
    expect(articleYouTube(withPoster)?.thumbnailUrl).toBe("https://assets.test/youtube-wdyC0Oad460-1a2b3c4d.webp?a=1&b=2");
  });
  it("finds only YouTube players", () => {
    expect(articleYouTube('<figure class="trefle-embed" data-provider="vimeo" data-src="https://player.vimeo.com/video/1">')).toBeNull();
  });
});
