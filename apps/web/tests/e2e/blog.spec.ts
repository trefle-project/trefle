import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * 024-blog (US1, SC-005) — a published blog on a running stack: home order
 * and pagination, an article, a category, accessibility (no serious or
 * critical axe violation), 360px without horizontal scroll, and no request
 * to a video provider before the visitor clicks « Play ».
 *
 * Needs a domain whose blog is on and holds published articles, at least
 * one with an embedded YouTube video (for instance the WordPress import of
 * quickstart V3). Gated: set E2E_BLOG_URL to its origin, e.g.
 *   E2E_BLOG_URL=http://chtiguevara.localhost:3001
 */
const BLOG = process.env.E2E_BLOG_URL?.replace(/\/+$/, "");
test.skip(!BLOG, "set E2E_BLOG_URL to a blog with published articles");

const noBlocking = async (page: import("@playwright/test").Page) => {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking, JSON.stringify(blocking.map((v) => `${v.id}: ${v.nodes.length}`), null, 2)).toEqual([]);
};

test("the home lists articles newest first and paginates", async ({ page }) => {
  await page.goto(`${BLOG}/`);
  const dates = await page.locator(".tf-blog-item time").evaluateAll((els) => els.map((e) => e.getAttribute("datetime") ?? ""));
  expect(dates.length).toBeGreaterThan(1);
  expect([...dates].sort().reverse()).toEqual(dates);
  await page.getByRole("link", { name: /plus anciens|older/i }).click();
  await expect(page).toHaveURL(/\/page\/2$/);
  await noBlocking(page);
});

test("an article and its category", async ({ page }) => {
  await page.goto(`${BLOG}/`);
  const first = page.locator(".tf-blog-item h2 a").first();
  const title = (await first.textContent())?.trim() ?? "";
  await first.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await noBlocking(page);
  await page.locator(".tf-blog-article .tf-blog-meta a[href^='/category/']").first().click();
  await expect(page).toHaveURL(/\/category\/[a-z0-9-]+$/);
  await noBlocking(page);
});

test("usable at 360px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (const path of ["/", "/category/video"]) {
    await page.goto(`${BLOG}${path}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow, path).toBe(false);
  }
});

test("a video loads nothing from its provider before « Play »", async ({ page }) => {
  const thirdParty: string[] = [];
  page.on("request", (r) => {
    if (/youtube|ytimg|googlevideo|vimeo|dailymotion|soundcloud/.test(new URL(r.url()).hostname)) thirdParty.push(r.url());
  });
  await page.goto(`${BLOG}/category/liens`);
  const withVideo = page.locator(".tf-blog-item h2 a");
  // Find an article with an embed among the first ones.
  const hrefs = await withVideo.evaluateAll((els) => els.slice(0, 10).map((e) => (e as HTMLAnchorElement).href));
  let found = false;
  for (const href of hrefs) {
    await page.goto(href);
    if (await page.locator("figure.trefle-embed").count()) {
      found = true;
      break;
    }
  }
  test.skip(!found, "no article with an embed in the first ten of /category/liens");
  const play = page.locator(".trefle-embed-play").first();
  await expect(play).toBeVisible();
  expect(thirdParty).toEqual([]);
  await play.click();
  await expect(page.locator("iframe.trefle-embed-frame").first()).toHaveAttribute("src", /youtube-nocookie\.com\/embed\//);
});
