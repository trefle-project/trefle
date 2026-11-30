import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getActiveDomainByHost, getRunningTestFor, getRedirect } = vi.hoisted(() => ({
  getActiveDomainByHost: vi.fn(),
  getRunningTestFor: vi.fn(),
  getRedirect: vi.fn(),
}));
vi.mock("../src/lib/payload-client", () => ({ getActiveDomainByHost, getRunningTestFor }));
vi.mock("../src/lib/payload-client/blog", () => ({ getRedirect }));

import { middleware } from "../src/middleware";
import { withoutReplyToCom, wpLegacyKey } from "../src/lib/wp-legacy";

/**
 * 024-blog (US3, research R6) — WordPress links in the query string: `?p=`
 * style links lead where the import stored them, `?replytocom=` is dropped,
 * and anything without a stored redirect goes on untouched.
 */
const request = (path: string) => new NextRequest(`https://www.blog.test${path}`, { headers: { host: "www.blog.test" } });

beforeEach(() => {
  vi.clearAllMocks();
  getActiveDomainByHost.mockResolvedValue({ id: "3", blog: { enabled: true } });
  getRunningTestFor.mockResolvedValue(null);
  getRedirect.mockImplementation(async (_d: string, from: string) => (from === "/?p=318" ? "/2012/05/07/lensois-en-1998" : null));
});

describe("WordPress query links", () => {
  it("sends /?p=<id> to its article with one 301 on the visitor's host", async () => {
    const res = await middleware(request("/?p=318"));
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://www.blog.test/2012/05/07/lensois-en-1998");
    expect(getRedirect).toHaveBeenCalledWith("3", "/?p=318");
  });

  it("lets an unknown id, or a domain without a blog, through", async () => {
    expect((await middleware(request("/?p=999"))).status).toBe(200);
    getActiveDomainByHost.mockResolvedValue({ id: "4", blog: { enabled: false } });
    expect((await middleware(request("/?p=318"))).status).toBe(200);
  });

  it("drops ?replytocom= keeping the rest", async () => {
    const res = await middleware(request("/2012/05/04/virginie-5-ans/?replytocom=7&utm_source=x"));
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://www.blog.test/2012/05/04/virginie-5-ans/?utm_source=x");
  });

  it("keeps the visitor's scheme and host behind the proxy", async () => {
    const res = await middleware(
      new NextRequest("http://web:3001/?p=318", { headers: { host: "web:3001", "x-forwarded-host": "www.blog.test", "x-forwarded-proto": "https" } }),
    );
    expect(res.headers.get("location")).toBe("https://www.blog.test/2012/05/07/lensois-en-1998");
  });

  it("never touches the API or Next's assets", async () => {
    const res = await middleware(request("/api/leads?p=318"));
    expect(res.status).not.toBe(301);
    expect(getRedirect).not.toHaveBeenCalled();
  });
});

describe("wp-legacy helpers", () => {
  it("reads the first WordPress id parameter, digits only", () => {
    expect(wpLegacyKey(new URLSearchParams("page_id=90"))).toBe("/?page_id=90");
    expect(wpLegacyKey(new URLSearchParams("cat=994&x=1"))).toBe("/?cat=994");
    expect(wpLegacyKey(new URLSearchParams("p=abc"))).toBeNull();
    expect(wpLegacyKey(new URLSearchParams("q=1"))).toBeNull();
  });

  it("strips replytocom only when present", () => {
    expect(withoutReplyToCom("/a", new URLSearchParams("replytocom=1"))).toBe("/a");
    expect(withoutReplyToCom("/a", new URLSearchParams("x=1"))).toBeNull();
  });
});
