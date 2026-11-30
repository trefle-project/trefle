import { describe, expect, it } from "vitest";

import { articlePath, nextFreeSlug, slugify } from "../src/lib/blog/path";

describe("articlePath (024-blog, research R3)", () => {
  it("takes the day in the blog's time zone", () => {
    // 21 August 2012, 23:30 in Paris = 21:30 UTC.
    expect(articlePath("2012-08-21T21:30:00Z", "pirate-de-la-deule", "Europe/Paris")).toBe("/2012/08/21/pirate-de-la-deule");
    // 22 August, 00:30 in Paris = 21 August 22:30 UTC: the 22nd.
    expect(articlePath("2012-08-21T22:30:00Z", "x", "Europe/Paris")).toBe("/2012/08/22/x");
    expect(articlePath("2012-08-21T22:30:00Z", "x", "UTC")).toBe("/2012/08/21/x");
    expect(articlePath("2012-08-21T22:30:00Z", "x", "America/New_York")).toBe("/2012/08/21/x");
  });

  it("follows the daylight-saving change", () => {
    // 28 October 2012, Paris back to UTC+1 at 03:00: 23:30 UTC is 00:30 the 29th.
    expect(articlePath("2012-10-28T23:30:00Z", "x", "Europe/Paris")).toBe("/2012/10/29/x");
    // Summer: 22:30 UTC on 30 June is 00:30 on 1 July.
    expect(articlePath("2012-06-30T22:30:00Z", "x", "Europe/Paris")).toBe("/2012/07/01/x");
  });

  it("falls back to Europe/Paris on an unknown or missing zone", () => {
    expect(articlePath("2012-08-21T22:30:00Z", "x", "Mars/Olympus")).toBe("/2012/08/22/x");
    expect(articlePath("2012-08-21T22:30:00Z", "x", null)).toBe("/2012/08/22/x");
  });
});

describe("slugify / nextFreeSlug", () => {
  it.each([
    ["Trou d'la Sécu", "trou-dla-secu"],
    ["Ché les plus belles !", "che-les-plus-belles"],
    ["Pas de Calais ?!", "pas-de-calais"],
    ["Mélenchon demande l’asile politique !", "melenchon-demande-lasile-politique"],
    ["  ", ""],
  ])("%s → %s", (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  it("suffixes a taken slug", () => {
    expect(nextFreeSlug("luxe", new Set())).toBe("luxe");
    expect(nextFreeSlug("luxe", new Set(["luxe"]))).toBe("luxe-2");
    expect(nextFreeSlug("luxe", new Set(["luxe", "luxe-2"]))).toBe("luxe-3");
  });
});
