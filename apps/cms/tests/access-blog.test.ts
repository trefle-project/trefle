import { describe, expect, it } from "vitest";

import { isAdminOrEditor, isStaffOrService, publishedOnly } from "../src/access";
import { Articles } from "../src/collections/Articles";
import { Categories } from "../src/collections/Categories";
import { Redirects } from "../src/collections/Redirects";

/**
 * 024-blog — the blog collections follow the pages' access matrix
 * (contracts/payload-collections.md §D): members write, the renderer's
 * service account reads (published articles only), anonymous callers get
 * nothing.
 */
const req = (user: unknown) => ({ req: { user } }) as never;
const editor = { id: 1, role: "editor", isActive: true };
const service = { id: 2, isService: true, _strategy: "api-key" };

describe("blog access", () => {
  it("uses the shared access rules", () => {
    expect(Articles.access?.read).toBe(publishedOnly);
    for (const c of [Categories, Redirects]) expect(c.access?.read).toBe(isStaffOrService);
    for (const c of [Articles, Categories, Redirects]) {
      expect(c.access?.create).toBe(isAdminOrEditor);
      expect(c.access?.update).toBe(isAdminOrEditor);
      expect(c.access?.delete).toBe(isAdminOrEditor);
    }
  });

  it("gives the service account published articles only, anonymous nothing", () => {
    expect(publishedOnly(req(service))).toEqual({ status: { equals: "published" } });
    expect(publishedOnly(req(editor))).toBe(true);
    expect(publishedOnly(req(null))).toBe(false);
    expect(isStaffOrService(req(null))).toBe(false);
    expect(isAdminOrEditor(req(service))).toBe(false);
  });
});
