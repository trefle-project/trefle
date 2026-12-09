import { readFileSync } from "node:fs";

import type { SanitizedConfig } from "payload";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { MARKDOWN_MAX, markdownToArticleBody, splitMarkdown, type MediaFinder } from "../src/mcp/markdown";
import { articleMarkdown } from "../src/mcp/text";

/**
 * 026-mcp-draft-writes (T028, research R7) — Markdown from an assistant into
 * an article body, with the real article editor (built config), and back
 * through lot 1's reader: what can be kept round-trips.
 */
let config: SanitizedConfig;

beforeAll(async () => {
  vi.stubEnv("PAYLOAD_SECRET", "test-secret");
  vi.stubEnv("DATABASE_URL", "postgres://nobody@127.0.0.1:1/none");
  config = await (await import("../src/payload.config")).default;
});

const BUFFET = "https://assets.example.com/buffet.jpg";
const finder: MediaFinder = async (urls, ids) => ({
  byUrl: new Map(urls.filter((u) => u === BUFFET).map((u) => [u, 5])),
  ids: new Set(ids.filter((id) => id === 9)),
});

type Node = { type?: string; tag?: string; value?: unknown; fields?: Record<string, unknown>; children?: Node[]; text?: string; format?: number };
const top = (body: { root: { children: Node[] } }) => body.root.children;

describe("markdownToArticleBody", () => {
  it("keeps headings (h2–h4), emphasis, links, lists, quotes, media, embeds; lists what it could not keep", async () => {
    const md = readFileSync(new URL("./fixtures/mcp/article.md", import.meta.url), "utf8");
    const { body, dropped } = await markdownToArticleBody(config, md, finder);
    const nodes = top(body);

    expect(dropped).toEqual(["html", "table"]);
    expect(nodes.filter((n) => n.type === "heading").map((n) => n.tag)).toEqual(["h2", "h2", "h3", "h4"]);
    expect(nodes.some((n) => n.type === "list")).toBe(true);
    expect(nodes.some((n) => n.type === "quote")).toBe(true);
    expect(nodes.filter((n) => n.type === "upload")).toEqual([expect.objectContaining({ value: 5, relationTo: "media", version: 3 })]);
    expect(nodes.find((n) => n.type === "block")?.fields).toMatchObject({
      blockType: "embed",
      url: "https://www.youtube.com/watch?v=GCopRDtCvmQ",
      caption: "Le discours",
    });
    expect(JSON.stringify(body)).not.toContain("alert");

    // Back through lot 1's reader (media populated as `find` gives it).
    const upload = nodes.find((n) => n.type === "upload")!; // asserted above
    upload.value = { id: 5, url: BUFFET, alt: "Le buffet dressé" };
    expect(articleMarkdown(body)).toBe(
      [
        "## Un mariage au bord de l'eau",
        "Le **menu** était *simple* et ~~cher~~ raisonnable, voir [notre carte](https://example.com/carte).",
        "## Les entrées",
        "- Tartare de saumon\n- Velouté de potimarron\n  - avec des croûtons",
        "### Le plat",
        "1. Filet de bœuf\n2. Légumes du marché",
        "#### Détails",
        "> Une cuisine de saison, faite sur place.",
        `![Le buffet dressé](${BUFFET})`,
        "[Photo d'un invité](https://ailleurs.example.org/photo.jpg)",
        "[embed: https://www.youtube.com/watch?v=GCopRDtCvmQ] Le discours",
        "Plat | Prix",
        "Entrée | 12 €",
        "Fin du récit.",
      ].join("\n\n"),
    );
  });

  it("round-trips lot 1's own output unchanged", async () => {
    const md = "## Titre\n\nUn **texte** avec un [lien](https://example.com).\n\n- un\n- deux\n\n[embed: https://vimeo.com/1] Légende";
    const { body, dropped } = await markdownToArticleBody(config, md, finder);
    expect(dropped).toEqual([]);
    expect(articleMarkdown(body)).toBe(md);
  });

  it("`[media: id]` → that media when the member can see it, else kept as text", async () => {
    const { body } = await markdownToArticleBody(config, "[media: 9]\n\n[media: 10]", finder);
    expect(top(body).map((n) => n.type)).toEqual(["upload", "paragraph"]);
    expect(top(body)[0]).toMatchObject({ value: 9 });
  });

  it("an image inside a paragraph becomes a link; an embed of a non-web address stays text", async () => {
    const { body } = await markdownToArticleBody(config, "Voir ![le plan](https://x.example/plan.png) ici.\n\n[embed: javascript:alert(1)]", finder);
    expect(articleMarkdown(body)).toBe("Voir [le plan](https://x.example/plan.png) ici.\n\n[embed: javascript:alert(1)]");
    expect(top(body).some((n) => n.type === "block")).toBe(false);
  });

  it("code blocks and rules become text; `<style>` goes with its content", () => {
    const { segments, dropped } = splitMarkdown("avant\n\n```js\nconst a = 1;\n```\n\n---\n\n<style>p{}</style>après");
    expect(dropped).toEqual(["code", "horizontal-rule", "html"]);
    expect(segments).toHaveLength(1);
    expect(segments[0]).toMatchObject({ kind: "md" });
    expect((segments[0] as { text: string }).text).toContain("const a = 1;");
    expect((segments[0] as { text: string }).text).not.toContain("p{}");
  });

  it("refuses Markdown over the limit", async () => {
    await expect(markdownToArticleBody(config, "a".repeat(MARKDOWN_MAX + 1), finder)).rejects.toThrow(/longer than/);
  });
});
