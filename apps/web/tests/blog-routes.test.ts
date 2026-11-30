import { describe, expect, it } from "vitest";

import { listPageHref, matchBlogRoute } from "../src/lib/blog-routes";

describe("matchBlogRoute (024-blog, contracts/public-routes.md)", () => {
  it.each([
    ["/", { kind: "home", page: 1 }],
    ["/page/2", { kind: "home", page: 2 }],
    ["/page/1", { kind: "redirect", to: "/" }],
    ["/category/photo", { kind: "category", slug: "photo", page: 1 }],
    ["/category/photo/page/3", { kind: "category", slug: "photo", page: 3 }],
    ["/category/photo/page/1", { kind: "redirect", to: "/category/photo" }],
    ["/2012/08/21/pirate-de-la-deule", { kind: "article", path: "/2012/08/21/pirate-de-la-deule" }],
    ["/feed/rss", { kind: "redirect", to: "/feed" }],
    ["/feed/rss2", { kind: "redirect", to: "/feed" }],
    ["/feed/atom", { kind: "redirect", to: "/feed" }],
    ["/comments/feed", { kind: "redirect", to: "/feed" }],
    ["/category/photo/feed", { kind: "redirect", to: "/feed" }],
  ])("%s", (path, route) => {
    expect(matchBlogRoute(path)).toEqual(route);
  });

  it.each(["/page/0", "/page/abc", "/page/02", "/page/", "/2012/13/01/x", "/2012/08/21", "/2012/08", "/2012", "/category/", "/category/Photo", "/feed", "/contact", "/2012/08/21/éé"])(
    "%s is not a blog route",
    (path) => {
      expect(matchBlogRoute(path)).toBeNull();
    },
  );

  it("builds pagination links", () => {
    expect(listPageHref("/", 1)).toBe("/");
    expect(listPageHref("/", 2)).toBe("/page/2");
    expect(listPageHref("/category/photo", 3)).toBe("/category/photo/page/3");
  });
});
