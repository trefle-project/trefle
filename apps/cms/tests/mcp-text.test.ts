import { CAROUSEL_MARKER, CAROUSEL_SLIDE_MARKER, CODE_ID_ATTR, CUSTOM_CODE_MARKER } from "@trefle/shared";
import { describe, expect, it } from "vitest";

import { STARTER_TEMPLATES } from "../src/fields/grapesjs/starterTemplates";
import { TEXT_LIMIT, articleMarkdown, capText, pageOutline } from "../src/mcp/text";

/**
 * 025-mcp-read-access (T023, research R7, FR-013) — what an assistant reads
 * of a page or an article: the visible text, never markup, styles, scripts,
 * custom code or hidden elements.
 */

const FORM = {
  fields: [
    { name: "email", label: "E-mail", type: "email", required: true },
    { name: "firstName", label: "Prénom", type: "text", required: false },
  ],
  submitLabel: "Je m'inscris",
};

/** No markup, CSS or script may reach the text. */
const expectClean = (text: string) => {
  expect(text).not.toMatch(/<\/?[a-z][^>]*>/i);
  expect(text).not.toMatch(/class=|style=|data-block|padding|margin|\{[^}]*:[^}]*;/);
  expect(text).not.toMatch(/alert\(|<script|function\s*\(/);
};

describe("pageOutline on the starter templates", () => {
  const html = (id: keyof typeof STARTER_TEMPLATES) => STARTER_TEMPLATES[id][0].html;

  it("subscription page: title, paragraph, then the page's form fields and button", () => {
    const text = pageOutline(html("subscription"), FORM);
    expect(text).toBe(
      [
        "# Votre titre accrocheur",
        "Une phrase de soutien qui donne envie d'agir.",
        "[field: E-mail (email, required)]",
        "[field: Prénom (text)]",
        "[button: Je m'inscris]",
      ].join("\n"),
    );
    expectClean(text);
  });

  it("free page: title and paragraph, no form", () => {
    const text = pageOutline(html("free"), FORM);
    expect(text).toBe("# Votre titre accrocheur\nUne phrase de soutien qui donne envie d'agir.");
  });

  it("confirmation page: the link keeps its target", () => {
    const text = pageOutline(html("confirmation"));
    expect(text).toContain("# Merci pour votre inscription !");
    expect(text).toContain("[se désinscrire]({{unsubscribeUrl}})");
    expectClean(text);
  });

  it("a form without saved fields still shows its button", () => {
    expect(pageOutline('<div data-block="lead-form"></div>', null)).toBe("[button: Submit]");
  });
});

describe("pageOutline on an imported page", () => {
  const IMPORTED = `
    <div>
      <style>.hero{color:red;padding:10px}</style>
      <script>alert("hi")</script>
      <header><nav><ul>
        <li><a href="/">Accueil</a></li>
        <li><a href="/offre">Offre <b>pro</b></a><ul><li><a href="/offre/mariage">Mariage</a></li></ul></li>
      </ul></nav></header>
      <section class="hero" style="padding:40px"><h1>Traiteur à Lille</h1><h2>Buffets et cocktails</h2>
        <p>Des plats <strong>faits maison</strong>, livrés <em>chez vous</em>.<br>Devis en 24 h.</p>
        <a class="btn" role="button" href="#devis">Demander un devis</a>
      </section>
      <div data-block="${CAROUSEL_MARKER}">
        <div data-block="${CAROUSEL_SLIDE_MARKER}"><div data-block="image"><img src="/a.jpg" alt="Buffet froid"></div><div data-block="rich-text"><p>Diapo un</p></div></div>
        <div data-block="${CAROUSEL_SLIDE_MARKER}"><div data-block="image"><img src="/b.jpg" alt="Pièce montée"></div><div data-block="rich-text"><p>Diapo deux</p></div></div>
      </div>
      <div data-block="${CUSTOM_CODE_MARKER}" ${CODE_ID_ATTR}="c1"><p>placeholder text</p></div>
      <div style="display: none"><p>Texte masqué</p></div>
      <p hidden>Aussi masqué</p>
      <span aria-hidden="true">★★★</span>
      <ol><li>Choisir</li><li>Commander</li></ol>
      <blockquote><p>Le meilleur buffet de la région.</p></blockquote>
      <table><tr><th>Formule</th><th>Prix</th></tr><tr><td>Cocktail</td><td>25 €</td></tr></table>
      <iframe src="https://www.youtube.com/embed/abc"></iframe>
      <form>
        <label for="nom">Nom</label><input id="nom" name="nom" required>
        <label>Invités <input type="number" name="invites"></label>
        <input type="hidden" name="token" value="secret-token">
        <textarea name="message" placeholder="Votre message"></textarea>
        <button type="submit">Envoyer</button>
      </form>
    </div>`;
  const text = pageOutline(IMPORTED);

  it("keeps headings, paragraphs with emphasis flattened, links and the link button", () => {
    expect(text).toContain("# Traiteur à Lille");
    expect(text).toContain("## Buffets et cocktails");
    expect(text).toContain("Des plats faits maison, livrés chez vous.\nDevis en 24 h.");
    expect(text).toContain("[button: Demander un devis](#devis)");
  });

  it("lists, nested lists and numbered lists", () => {
    expect(text).toContain("- [Accueil](/)\n- [Offre pro](/offre)\n  - [Mariage](/offre/mariage)");
    expect(text).toContain("1. Choisir\n2. Commander");
  });

  it("every carousel slide, images by their alt text", () => {
    expect(text).toContain("![Buffet froid]");
    expect(text).toContain("Diapo un");
    expect(text).toContain("![Pièce montée]");
    expect(text).toContain("Diapo deux");
  });

  it("quotes, tables and embeds", () => {
    expect(text).toContain("> Le meilleur buffet de la région.");
    expect(text).toContain("Formule | Prix\nCocktail | 25 €");
    expect(text).toContain("[embed: https://www.youtube.com/embed/abc]");
  });

  it("form fields with their labels, once; hidden inputs left out", () => {
    expect(text).toContain("[field: Nom (text, required)]");
    expect(text).toContain("[field: Invités (number)]");
    expect(text).toContain("[field: Votre message (textarea)]");
    expect(text).toContain("[button: Envoyer]");
    expect(text).not.toMatch(/Nom \[field: Nom/);
    expect(text).not.toContain("secret-token");
  });

  it("no script, style, custom code nor hidden element", () => {
    for (const hidden of ["placeholder text", "Texte masqué", "Aussi masqué", "★★★", "color:red"]) {
      expect(text, hidden).not.toContain(hidden);
    }
    expectClean(text);
  });
});

describe("capText", () => {
  it("leaves a short text alone", () => {
    expect(capText("court")).toEqual({ text: "court", truncated: false });
    expect(capText("x".repeat(TEXT_LIMIT))).toEqual({ text: "x".repeat(TEXT_LIMIT), truncated: false });
  });

  it("cuts at the limit, at a line end when one is close, and says so", () => {
    const lines = Array.from({ length: 30_000 }, (_, i) => `ligne ${i}`).join("\n");
    const { text, truncated } = capText(lines);
    expect(truncated).toBe(true);
    expect(text.length).toBeLessThanOrEqual(TEXT_LIMIT);
    expect(text.length).toBeGreaterThan(TEXT_LIMIT * 0.9);
    expect(lines.startsWith(text + "\n")).toBe(true);
  });

  it("cuts mid-line when there is no line end near the limit", () => {
    const { text, truncated } = capText("y".repeat(TEXT_LIMIT + 10));
    expect(truncated).toBe(true);
    expect(text).toHaveLength(TEXT_LIMIT);
  });
});

describe("articleMarkdown", () => {
  const text = (t: string, format = 0) => ({ type: "text", text: t, format });
  const body = {
    root: {
      type: "root",
      children: [
        { type: "heading", tag: "h2", children: [text("Notre histoire")] },
        {
          type: "paragraph",
          children: [
            text("Un "),
            text("traiteur", 1),
            text(" "),
            text("familial", 2),
            text(", "),
            text("ancien", 4),
            text(" et "),
            { type: "link", fields: { url: "https://exemple.fr/contact", linkType: "custom" }, children: [text("joignable")] },
            { type: "linebreak" },
            text("depuis 1990."),
          ],
        },
        { type: "heading", tag: "h3", children: [text("Nos formules")] },
        {
          type: "list",
          listType: "bullet",
          children: [
            { type: "listitem", children: [text("Cocktail")] },
            {
              type: "listitem",
              children: [text("Buffet"), { type: "list", listType: "number", children: [{ type: "listitem", children: [text("froid")] }, { type: "listitem", children: [text("chaud")] }] }],
            },
          ],
        },
        { type: "quote", children: [text("Un régal.")] },
        { type: "upload", relationTo: "media", value: { id: 3, alt: "La cuisine", url: "https://assets.exemple.fr/cuisine.webp" } },
        { type: "upload", relationTo: "media", value: 9 },
        { type: "block", fields: { blockType: "embed", url: "https://www.youtube.com/watch?v=abc", caption: "Visite" } },
        { type: "paragraph", children: [] },
      ],
    },
  };
  const md = articleMarkdown(body);

  it("headings, emphasis, links and line breaks", () => {
    expect(md).toContain("## Notre histoire");
    expect(md).toContain("Un **traiteur** *familial*, ~~ancien~~ et [joignable](https://exemple.fr/contact)\ndepuis 1990.");
    expect(md).toContain("### Nos formules");
  });

  it("lists stay together, nested ones indented", () => {
    expect(md).toContain("- Cocktail\n- Buffet\n  1. froid\n  2. chaud");
  });

  it("quotes, images, embeds; empty paragraphs dropped", () => {
    expect(md).toContain("> Un régal.");
    expect(md).toContain("![La cuisine](https://assets.exemple.fr/cuisine.webp)");
    expect(md).toContain("[media: 9]");
    expect(md).toContain("[embed: https://www.youtube.com/watch?v=abc] Visite");
    expect(md).not.toMatch(/\n{3,}/);
    expect(md.endsWith("Visite")).toBe(true);
  });

  it("nothing for an empty or missing body", () => {
    expect(articleMarkdown(null)).toBe("");
    expect(articleMarkdown({ root: { children: [] } })).toBe("");
  });
});
