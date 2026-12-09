import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { serializeImport } from "@trefle/grapesjs-page-import/serialize";
import { convertBoard, readPenpotFile } from "@trefle/grapesjs-page-import/penpot";
import { afterAll, describe, expect, it } from "vitest";

import { STARTER_TEMPLATES } from "../src/fields/grapesjs/starterTemplates";
import { exportAndCompare, exportPage, stopExportWorker } from "../src/mcp/gjs-export";
import { BLOCKS, EXTRACT, IR } from "../../../packages/grapesjs-page-import/tests/fixtures";

/**
 * 026-mcp-draft-writes (T043, research R8) — the fidelity gate. A page's
 * texts are changed by patching `projectData` and re-exporting it on the
 * server; that is only safe when the export of the *unchanged* page is the
 * HTML and CSS the public page already serves. Runs the real worker (tsx +
 * jsdom + GrapesJS headless).
 */
afterAll(() => stopExportWorker());

type Json = Record<string, unknown>;

/** What a Postgres `jsonb` column gives back: every object's keys by length, then by bytes. */
function asJsonb<T>(v: T): T {
  if (Array.isArray(v)) return v.map(asJsonb) as T;
  if (v && typeof v === "object") {
    const keys = Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));
    return Object.fromEntries(keys.map((k) => [k, asJsonb((v as Json)[k])])) as T;
  }
  return v;
}

const penpot = (name: string) =>
  readPenpotFile(
    new Uint8Array(readFileSync(fileURLToPath(new URL(`../../../packages/grapesjs-page-import/tests/fixtures/${name}`, import.meta.url)))),
  );

describe("pages saved by the editor", () => {
  it.each(Object.entries(STARTER_TEMPLATES))("a %s page, once saved, exports as stored — after the jsonb round trip too", async (_type, [tpl]) => {
    // The editor's save: projectData as it was, html/css from GrapesJS.
    const saved = await exportPage(tpl.projectData as Json);
    const reopened = asJsonb(tpl.projectData as Json);
    expect((await exportAndCompare(reopened, saved)).difference).toBeNull();
  });

  it("a real difference is one: a changed text is reported", async () => {
    const tpl = STARTER_TEMPLATES.subscription[0];
    const saved = await exportPage(tpl.projectData as Json);
    const out = await exportAndCompare(tpl.projectData as Json, { ...saved, html: saved.html.replace("Votre titre accrocheur", "Autre titre") });
    expect(out.difference).toMatch(/^html at \d+/);
  });

  it("a real CSS difference is one", async () => {
    const tpl = STARTER_TEMPLATES.subscription[0];
    const saved = await exportPage(tpl.projectData as Json);
    const out = await exportAndCompare(tpl.projectData as Json, { ...saved, css: saved.css.replace("max-width:480px", "max-width:500px") });
    expect(out.difference).toMatch(/^css at \d+/);
  });
});

describe("pages never saved in the editor", () => {
  it("a URL import exports as stored (no wrapper, no GrapesJS base CSS: the renderer's own)", async () => {
    const out = serializeImport(IR, EXTRACT, { pageType: "subscription", blocks: BLOCKS });
    const res = await exportAndCompare(asJsonb(out.projectData as unknown as Json), { html: out.html, css: out.css });
    expect(res.difference).toBeNull();
  });

  it.each(["blog-mini.penpot", "agence-mini.penpot"])("every board of %s exports as stored", async (name) => {
    const f = penpot(name);
    const site = f.pages.find((p) => p.name === "Site")!;
    for (const b of site.boards) {
      const out = convertBoard(f, site.id, b.id, { paths: {}, images: {}, fonts: new Set(), fileName: name });
      const res = await exportAndCompare(asJsonb(out.projectData as unknown as Json), { html: out.html, css: out.css });
      expect(res.difference, `${name} ${b.name}`).toBeNull();
    }
  });

  it("a starter template's own html is not the editor's export: such a page is refused until saved once", async () => {
    // Known since 2026-12-09: the templates' html was written by hand and
    // their projectData describes another page (the free page's texts, the
    // confirmation's <section>, the hero's inline style GrapesJS drops).
    for (const [[tpl]] of [[STARTER_TEMPLATES.free], [STARTER_TEMPLATES.confirmation]] as const) {
      expect((await exportAndCompare(tpl.projectData as Json, { html: tpl.html, css: tpl.css })).difference).not.toBeNull();
    }
  });
});

describe("the worker", () => {
  it("exports what the editor registers: layout, carousel, lead form and custom code types keep their markers", async () => {
    const projectData = {
      pages: [
        {
          frames: [
            {
              component: {
                type: "wrapper",
                components: [
                  { tagName: "div", attributes: { "data-block": "lead-form", id: "form" } },
                  { tagName: "div", attributes: { "data-block": "custom-code", "data-code-id": "c1" } },
                ],
              },
            },
          ],
        },
      ],
    };
    const { html } = await exportPage(projectData);
    expect(html).toContain('data-block="lead-form"');
    expect(html).toContain('data-code-id="c1"');
  });

  it("an unreadable projectData is an error, and the next call still works", async () => {
    await expect(exportPage({ pages: "nope" } as unknown as Json)).rejects.toThrow();
    const tpl = STARTER_TEMPLATES.free[0];
    await expect(exportPage(tpl.projectData as Json)).resolves.toHaveProperty("html");
  });
});
