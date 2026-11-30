import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { chunksToLexical, UNAVAILABLE_VIDEO_TEXT } from "../src/lib/blog/wxr-map";
import { cleanEmbedUrl, fullSizeUrl, normaliseWpContent } from "../src/lib/blog/wxr-normalise";
import { assertWxr, gmtToIso, parseWxr, videoPressVideos, WxrError } from "../src/lib/blog/wxr-parse";

/**
 * 024-blog (research R9, R11, contracts/wordpress-import.md) — reading a
 * WordPress export and turning post content into article bodies. The
 * fixture is a trimmed copy of a real WordPress.com export, with every
 * personal detail replaced.
 */
const XML = readFileSync(join(__dirname, "fixtures/wxr/blog-sample.xml"), "utf8");
const norm = (content: string, over: Partial<Parameters<typeof normaliseWpContent>[0]> = {}) =>
  normaliseWpContent({ content, format: "standard", title: "T", attachments: [], attachmentsById: new Map(), ...over });

describe("assertWxr / parseWxr", () => {
  it("accepts a WordPress export", () => {
    expect(() => assertWxr(XML)).not.toThrow();
  });

  it("refuses other files with a code", () => {
    const code = (xml: string) => {
      try {
        assertWxr(xml);
        return "ok";
      } catch (e) {
        return e instanceof WxrError ? e.code : "crash";
      }
    };
    expect(code("<html><body>hi</body></html>")).toBe("not-wxr");
    expect(code('<?xml version="1.0"?><rss version="2.0"><channel><item/></channel></rss>')).toBe("not-wxr");
    expect(code(XML.slice(0, 5000))).toBe("not-xml");
    expect(code("not xml at all")).toBe("not-xml");
  });

  it("reads site, authors, categories and items", () => {
    const wxr = parseWxr(XML);
    expect(wxr.site).toEqual({ title: "chtiguevara", description: "Viv' Eul' Revolution !", link: "https://chtiguevara.org" });
    expect(wxr.authors.get("eulchti")).toBe("Chti Guevara");
    expect(wxr.categories.map((c) => c.nicename)).toContain("photo");
    const posts = wxr.items.filter((i) => i.type === "post");
    const lensois = posts.find((p) => p.title === "Lensois en 1998")!;
    expect(lensois).toMatchObject({
      status: "publish",
      slug: "lensois-en-1998",
      dateGmt: "2012-05-07T07:25:52.000Z",
      format: "image",
      link: "https://chtiguevara.org/2012/05/07/lensois-en-1998/",
      categories: [
        { nicename: "photo", name: "Photo" },
        { nicename: "liens", name: "Liens" },
      ],
      tags: ["foot"],
    });
    const draft = posts.find((p) => p.status === "draft")!;
    expect(draft.dateGmt).toBeNull();
    expect(wxr.items.filter((i) => i.type === "page").map((p) => p.title).sort()).toEqual(["Contact", "Partenaires"]);
  });

  it("keeps comments without e-mail, IP or site address", () => {
    const wxr = parseWxr(XML);
    const virginie = wxr.items.find((i) => i.title === "Virginie, 5 ans.")!;
    expect(virginie.comments[0]).toEqual({ authorName: "Visiteur", dateGmt: "2012-05-04T16:33:14.000Z", text: "Bon anniversaire !\nCh'est bin.", approved: true, type: "" });
    expect(JSON.stringify(wxr.items.map((i) => i.comments))).not.toMatch(/@|192\.0\.2/);
  });

  it("lists VideoPress videos once, with their post", () => {
    const videos = videoPressVideos(parseWxr(XML));
    expect(videos.map((v) => v.guid).sort()).toEqual(["jrGZsUuM", "pYFGtoI9"]);
    expect(videos.find((v) => v.guid === "pYFGtoI9")).toEqual({ guid: "pYFGtoI9", postTitle: "Chtiguevara, ch'est mi !", postDate: "2012-05-01T07:00:46.000Z" });
  });

  it("converts WordPress GMT dates", () => {
    expect(gmtToIso("2012-10-02 18:58:54")).toBe("2012-10-02T18:58:54.000Z");
    expect(gmtToIso("0000-00-00 00:00:00")).toBeNull();
  });
});

describe("normaliseWpContent", () => {
  it("makes paragraphs and line breaks like wpautop", () => {
    expect(norm("Un\ndeux\n\nTrois").chunks).toEqual([{ kind: "html", html: "<p>Un<br>deux</p><p>Trois</p>" }]);
    expect(norm("<h3>Titre</h3>\n\nTexte").chunks).toEqual([{ kind: "html", html: "<h3>Titre</h3><p>Texte</p>" }]);
  });

  it("turns media shortcodes into chunks", () => {
    const { chunks } = norm('[wpvideo pYFGtoI9 w="400"]\n\n[youtube http://www.youtube.com/watch?v=D9swLfQk7UQ?rel=0&amp;w=250]\n\nhttps://vimeo.com/123456');
    expect(chunks).toEqual([
      { kind: "videopress", guid: "pYFGtoI9" },
      { kind: "embed", url: "https://www.youtube.com/watch?v=D9swLfQk7UQ" },
      { kind: "embed", url: "https://vimeo.com/123456" },
    ]);
  });

  it("reads captions and linked images", () => {
    const { chunks } = norm('[caption id="x" align="alignnone" width="300"]<a href="https://ex.test/big.jpg"><img src="https://b.files.wordpress.com/2012/05/a-300x200.jpg?w=300" alt="" /></a> Eul terril[/caption]\n\nSuite');
    expect(chunks[0]).toEqual({ kind: "image", src: "https://b.files.wordpress.com/2012/05/a-300x200.jpg?w=300", alt: "Eul terril", caption: "Eul terril", href: "https://ex.test/big.jpg" });
    expect(chunks[1]).toEqual({ kind: "html", html: "<p>Suite</p>" });
    expect(fullSizeUrl("https://b.files.wordpress.com/2012/05/a-300x200.jpg?w=300")).toBe("https://b.files.wordpress.com/2012/05/a.jpg");
  });

  it("shows the attached files of image and audio posts first, once", () => {
    const attachments = ["https://x.wordpress.com/wp-content/uploads/2012/05/photo.jpg", "https://x.wordpress.com/wp-content/uploads/2012/05/son.mp3", "https://x.wordpress.com/wp-content/uploads/2012/05/clip.mp4"];
    const image = norm("Champions !", { format: "image", attachments, title: "Lens" }).chunks;
    expect(image.map((c) => c.kind)).toEqual(["image", "audio", "html"]);
    const already = norm('<img src="https://x.wordpress.com/wp-content/uploads/2012/05/photo-300x200.jpg" alt="p">', { format: "image", attachments: attachments.slice(0, 1) }).chunks;
    expect(already).toHaveLength(1);
    expect(norm("Texte", { format: "link", attachments }).chunks.map((c) => c.kind)).toEqual(["html"]);
  });

  it("drops contact forms and reports unknown shortcodes", () => {
    const r = norm('[contact-form to="a@b.test"][contact-field label="Nom" /][/contact-form]\n\n[poll id="3"] Texte');
    expect(r.simplified).toEqual(["contact-form"]);
    expect(r.unknownShortcodes).toEqual(["poll"]);
    expect(r.chunks).toEqual([{ kind: "html", html: '<p>[poll id="3"] Texte</p>' }]);
  });

  it("cleans embed addresses", () => {
    expect(cleanEmbedUrl("http://youtu.be/wdyC0Oad460")).toBe("https://www.youtube.com/watch?v=wdyC0Oad460");
    expect(cleanEmbedUrl("//www.dailymotion.com/video/x7tgad0")).toBe("https://www.dailymotion.com/video/x7tgad0");
  });
});

describe("chunksToLexical", () => {
  const deps = (over: Partial<Parameters<typeof chunksToLexical>[1]> = {}) => ({
    htmlToNodes: (html: string) => [{ type: "paragraph", html }],
    storeImage: async (src: string) => (src.includes("broken") ? { failure: "unreachable" } : { id: 7 }),
    storeAudio: async () => ({ id: 8 }),
    isOwnFile: (src: string) => src.includes("wordpress.com"),
    videoUrl: (guid: string) => (guid === "known" ? "https://www.youtube.com/watch?v=wdyC0Oad460" : undefined),
    ...over,
  });

  it("builds uploads, embeds and the unavailable-video note", async () => {
    const r = await chunksToLexical(
      [
        { kind: "html", html: "<p>a</p>" },
        { kind: "image", src: "https://x.wordpress.com/a-300x200.jpg", alt: "a", href: "https://ex.test" },
        { kind: "image", src: "https://x.wordpress.com/broken.jpg", alt: "" },
        { kind: "image", src: "https://elsewhere.test/b.jpg", alt: "b" },
        { kind: "audio", src: "https://x.wordpress.com/s.mp3", title: "Son" },
        { kind: "videopress", guid: "known" },
        { kind: "videopress", guid: "gone" },
        { kind: "embed", url: "https://vimeo.com/1" },
      ],
      deps(),
    );
    const kids = r.body.root.children as { type: string; value?: number; fields?: { url?: string }; children?: { text?: string }[] }[];
    expect(kids.map((k) => k.type)).toEqual(["paragraph", "upload", "paragraph", "upload", "block", "paragraph", "block"]);
    expect(kids[1]!.value).toBe(7);
    expect(kids[4]!.fields?.url).toBe("https://www.youtube.com/watch?v=wdyC0Oad460");
    expect(kids[5]!.children?.[0]?.text).toBe(UNAVAILABLE_VIDEO_TEXT);
    expect(r.missingImages).toEqual([{ src: "https://x.wordpress.com/broken.jpg", reason: "unreachable" }]);
    expect(r.outsideImages).toEqual(["https://elsewhere.test/b.jpg"]);
    expect(r.missingVideos).toEqual(["gone"]);
    expect(r.embedUrls).toEqual(["https://www.youtube.com/watch?v=wdyC0Oad460", "https://vimeo.com/1"]);
    expect(r.simplified).toEqual(["image-links"]);
    expect(r.firstImageId).toBe(7);
  });
});
