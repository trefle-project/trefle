import { serializeImport } from "@trefle/grapesjs-page-import/serialize";
import { afterAll, describe, expect, it } from "vitest";

import { STARTER_TEMPLATES } from "../src/fields/grapesjs/starterTemplates";
import { exportPage, stopExportWorker } from "../src/mcp/gjs-export";
import { pageDataWith, readBlocks, resolveRefs, type PageDoc } from "../src/mcp/page-text-blocks";
import { formBlocks, fromInline, isAllowedHref, parseRef, patchForm, refOf, toInline, type InlineNode } from "../src/mcp/page-texts";
import { BLOCKS, EXTRACT, IR } from "../../../packages/grapesjs-page-import/tests/fixtures";

/**
 * 026-mcp-draft-writes (T045, research R8, US5) — a page's texts as blocks:
 * listing, references, the inline notation both ways, and a patch that
 * changes only the texts named. Runs the real export worker.
 */
afterAll(() => stopExportWorker());

type Json = Record<string, unknown>;
const wrap = (components: unknown[]) => ({ pages: [{ frames: [{ component: { type: "wrapper", components } }] }] });

/** A page as the editor saved it: html/css are GrapesJS's export of its projectData. */
async function savedPage(projectData: Json, extra: Partial<PageDoc> = {}): Promise<PageDoc> {
  const { html, css } = await exportPage(projectData);
  return { id: 1, builder: { projectData, html, css }, form: { fields: [{ label: "E-mail" }], submitLabel: "" }, ...extra };
}

describe("the inline notation", () => {
  const t = (text: string): InlineNode => ({ text });
  const el = (tag: string, children: InlineNode[], attrs: Record<string, string> = {}): InlineNode => ({ tag, attrs, children });

  it("reads bold, italic, links and line breaks; escapes the notation's own characters", () => {
    expect(
      toInline([t("Un "), el("b", [t("grand")]), t(" et "), el("em", [t("bel")]), t(" "), el("a", [t("lien")], { href: "/offre" }), el("br", []), t("2 * 3 [x]")]),
    ).toEqual({ text: "Un **grand** et *bel* [lien](/offre)\n2 \\* 3 \\[x\\]" });
  });

  it("runs of white space are one space; the block is trimmed", () => {
    expect(toInline([t("\n      Votre   titre \n ")])).toEqual({ text: "Votre titre" });
  });

  it("formatting it cannot keep makes the block read-only (span, styled bold, link with a target or another address)", () => {
    expect(toInline([el("span", [t("x")])]).readOnly).toMatch(/<span>/);
    expect(toInline([el("b", [t("x")], { id: "i3" })]).readOnly).toBeTruthy();
    expect(toInline([el("a", [t("x")], { href: "https://a.fr", target: "_blank" })]).readOnly).toMatch(/link/);
    expect(toInline([el("a", [t("x")], { href: "javascript:alert(1)" })]).readOnly).toMatch(/link/);
    expect(toInline([el("span", [t("garde le texte")])]).text).toBe("garde le texte");
  });

  it("writes the same components back", () => {
    expect(fromInline("Un **grand** et *bel* [lien](/offre)\n2 \\* 3")).toEqual([
      { type: "textnode", content: "Un " },
      { tagName: "b", components: [{ type: "textnode", content: "grand" }] },
      { type: "textnode", content: " et " },
      { tagName: "i", components: [{ type: "textnode", content: "bel" }] },
      { type: "textnode", content: " " },
      { type: "link", attributes: { href: "/offre" }, components: [{ type: "textnode", content: "lien" }] },
      { tagName: "br" },
      { type: "textnode", content: "2 * 3" },
    ]);
  });

  it("round trip: reading what was written gives the text back", () => {
    const text = "**Gras *et italique*** puis [un lien](https://exemple.fr/a?b=1) et \\*étoile\\*";
    const toNodes = (cs: ReturnType<typeof fromInline>): InlineNode[] =>
      cs.map((c) =>
        c.type === "textnode"
          ? { text: c.content! }
          : { tag: c.type === "link" ? "a" : c.tagName!, attrs: c.attributes ?? {}, children: toNodes(c.components ?? []) },
      );
    expect(toInline(toNodes(fromInline(text))).text).toBe(text);
  });

  it("anything else stays literal: markup, unknown schemes, unclosed marks, links inside a link", () => {
    expect(fromInline("<script>alert(1)</script>")).toEqual([{ type: "textnode", content: "<script>alert(1)</script>" }]);
    expect(fromInline("[clic](javascript:alert(1))")).toEqual([{ type: "textnode", content: "[clic](javascript:alert(1))" }]);
    expect(fromInline("**pas fermé")).toEqual([{ type: "textnode", content: "**pas fermé" }]);
    expect(fromInline("[a](/b)", false)).toEqual([{ type: "textnode", content: "[a](/b)" }]);
  });

  it("allowed link targets", () => {
    for (const ok of ["https://a.fr/x", "http://a.fr", "mailto:a@b.fr", "tel:+33123", "/offre", "#form", "{{unsubscribeUrl}}"]) expect(isAllowedHref(ok), ok).toBe(true);
    for (const no of ["javascript:x", "//evil.fr", "data:text/html,x", "a b", "https://a.fr/(x)", "", "relatif"]) expect(isAllowedHref(no), no).toBe(false);
  });
});

describe("references and the form", () => {
  it("a ref is the path and the text's hash", () => {
    const ref = refOf("p0.1.0", "Bonjour");
    expect(parseRef(ref)).toEqual({ path: "p0.1.0", hash: ref.slice(-8) });
    expect(refOf("p0.1.0", "Bonjour!")).not.toBe(ref);
    expect(parseRef("p0.1")).toBeNull();
  });

  it("form labels and the submit label are blocks; patchForm changes only them", () => {
    const form = { fields: [{ name: "email", label: "E-mail", type: "email" }, { name: "nom", label: "Nom", type: "text" }], submitLabel: null };
    expect(formBlocks(form).map((b) => [b.path, b.text])).toEqual([
      ["form.fields.0.label", "E-mail"],
      ["form.fields.1.label", "Nom"],
      ["form.submitLabel", ""],
    ]);
    expect(patchForm(form, [{ path: "form.fields.1.label", text: "Votre nom" }, { path: "form.submitLabel", text: "Je m'inscris" }])).toEqual({
      fields: [{ name: "email", label: "E-mail", type: "email" }, { name: "nom", label: "Votre nom", type: "text" }],
      submitLabel: "Je m'inscris",
    });
    expect(patchForm(form, [{ path: "p0.1", text: "x" }])).toBeNull();
  });
});

describe("a page's blocks", () => {
  it("a starter page: its heading, paragraph and form labels", async () => {
    const page = await savedPage(STARTER_TEMPLATES.subscription[0].projectData as Json);
    const { blocks, difference } = await readBlocks(page);
    expect(difference).toBeNull();
    expect(blocks.map((b) => [b.path, b.kind, b.text])).toEqual([
      ["p0.0.0", "heading", "Votre titre accrocheur"],
      ["p0.0.1", "paragraph", "Une phrase de soutien qui donne envie d'agir."],
      ["form.fields.0.label", "form-label", "E-mail"],
      ["form.submitLabel", "form-label", ""],
    ]);
  });

  it("an imported page: headings, paragraphs and buttons, nothing inside custom code", async () => {
    const out = serializeImport(IR, EXTRACT, { pageType: "subscription", blocks: BLOCKS });
    const withCode = { ...out.projectData, pages: [{ frames: [{ component: { type: "wrapper", components: [
      ...((out.projectData.pages[0]!.frames[0]!.component as { components: unknown[] }).components),
      { tagName: "div", attributes: { "data-block": "custom-code", "data-code-id": "c1" }, components: [{ type: "text", tagName: "p", components: [{ type: "textnode", content: "CACHÉ" }] }] },
    ] } }] }] };
    const { blocks } = await readBlocks(await savedPage(withCode as Json));
    const kinds = new Set(blocks.map((b) => b.kind));
    for (const k of ["heading", "paragraph", "button"]) expect(kinds).toContain(k);
    expect(blocks.map((b) => b.text).join(" ")).toContain("Cultivez votre **potager** & plus");
    expect(blocks.some((b) => b.text.includes("CACHÉ"))).toBe(false);
  });

  it("a ref stays the same when another block changes", async () => {
    const page = await savedPage(STARTER_TEMPLATES.subscription[0].projectData as Json);
    const before = (await readBlocks(page)).blocks;
    const { data } = await pageDataWith(page, [{ path: "p0.0.1", kind: "paragraph", text: "Autre phrase." }]);
    const after = (await readBlocks({ ...page, ...(data as Partial<PageDoc>) })).blocks;
    expect(after[0]!.ref).toBe(before[0]!.ref);
    expect(after[1]!.ref).not.toBe(before[1]!.ref);
  });

  it("a stale or unknown ref refuses the whole call; a read-only block too", async () => {
    const page = await savedPage(wrap([
      { type: "text", tagName: "h1", components: [{ type: "textnode", content: "Titre" }] },
      { type: "text", tagName: "p", components: [{ tagName: "span", attributes: { id: "s1" }, components: [{ type: "textnode", content: "stylé" }] }] },
    ]));
    const { blocks } = await readBlocks(page);
    const [h1, styled] = blocks;
    expect(styled!.readOnly).toBeTruthy();
    expect(resolveRefs(blocks, [{ ref: h1!.ref, text: "Nouveau" }])).toMatchObject({ changes: [{ text: "Nouveau" }] });
    expect(resolveRefs(blocks, [{ ref: h1!.ref, text: "a" }, { ref: "p0.0~00000000", text: "b" }])).toMatchObject({ error: expect.stringMatching(/changed since you read it/) });
    expect(resolveRefs(blocks, [{ ref: "p9.9~12345678", text: "b" }])).toHaveProperty("error");
    expect(resolveRefs(blocks, [{ ref: styled!.ref, text: "b" }])).toMatchObject({ error: expect.stringMatching(/editor/) });
  });
});

describe("changing texts", () => {
  it("only the texts named change: same layout, styles and ids in the new html and css", async () => {
    const page = await savedPage(STARTER_TEMPLATES.subscription[0].projectData as Json);
    const { data, missing } = await pageDataWith(page, [
      { path: "p0.0.0", kind: "heading", text: "Un **nouveau** titre" },
      { path: "form.submitLabel", kind: "form-label", text: "Je m'inscris" },
    ]);
    expect(missing).toEqual([]);
    const builder = data.builder as { html: string; css: string; projectData: Json };
    expect(builder.html).toBe(page.builder!.html!.replace("Votre titre accrocheur", "Un <b>nouveau</b> titre"));
    expect(builder.css).toBe(page.builder!.css);
    expect((data.form as { submitLabel: string }).submitLabel).toBe("Je m'inscris");
  });

  it("markup typed in a text is shown as typed, never as markup", async () => {
    const page = await savedPage(STARTER_TEMPLATES.subscription[0].projectData as Json);
    const { data } = await pageDataWith(page, [{ path: "p0.0.1", kind: "paragraph", text: '<script>alert(1)</script> [x](javascript:alert(1))' }]);
    const html = (data.builder as { html: string }).html;
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; [x](javascript:alert(1))");
  });

  it("a button block gets no link inside it", async () => {
    const page = await savedPage(wrap([{ type: "link", tagName: "a", attributes: { href: "#form" }, components: [{ type: "textnode", content: "Go" }] }]));
    const { blocks } = await readBlocks(page);
    expect(blocks[0]).toMatchObject({ kind: "button", text: "Go" });
    const { data } = await pageDataWith(page, [{ path: blocks[0]!.path, kind: "button", text: "[Allez](/x)" }]);
    expect((data.builder as { html: string }).html).toContain('<a href="#form">[Allez](/x)</a>');
  });

  it("a block no longer on the page is reported missing; a page that does not re-export as served is refused", async () => {
    const page = await savedPage(STARTER_TEMPLATES.subscription[0].projectData as Json);
    expect((await pageDataWith(page, [{ path: "p0.7", kind: "text", text: "x" }])).missing).toEqual(["p0.7"]);
    const handWritten = { ...page, builder: { ...page.builder, html: "<h1>Autre page</h1>" } };
    await expect(pageDataWith(handWritten, [{ path: "p0.0.0", kind: "heading", text: "x" }])).rejects.toThrow(/saved once in the editor/);
    // Its form labels can still change: no builder change needed.
    await expect(pageDataWith(handWritten, [{ path: "form.submitLabel", kind: "form-label", text: "OK" }])).resolves.toMatchObject({ data: { form: { submitLabel: "OK" } } });
  });
});
