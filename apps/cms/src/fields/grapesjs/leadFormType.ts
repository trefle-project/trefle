import type { Component as GjsComponent, Editor as GjsEditor } from "grapesjs";

import { CAROUSEL_TYPES } from "@trefle/grapesjs-page-import/carousel";

export const LEAD_FORM_BLOCK_ID = "lead-form";

// 014-custom-code-editing (FR-010) — the lead-form placeholder as a real
// component type, recognised by its marker. Pages saved as projectData keep
// the block's own `droppable`/`editable` flags, but HTML re-parsed from the
// « Code » view (or any HTML import) would otherwise come back as a plain,
// droppable, editable div — letting blocks be nested in the form slot.
// 016-carousel-block (FR-007) — never inside a carousel slide, however deep:
// the form must stay visible without interaction (the publish guard enforces it).
// Its own module (026): the server's headless export registers it too.
const inCarouselSlide = (target: GjsComponent) =>
  target.is(CAROUSEL_TYPES.slide) || Boolean(target.closestType(CAROUSEL_TYPES.slide));

export const leadFormType = (editor: GjsEditor) => {
  if (editor.Components.getType(LEAD_FORM_BLOCK_ID)) return; // hot reload
  editor.Components.addType(LEAD_FORM_BLOCK_ID, {
    isComponent: (el: HTMLElement) =>
      typeof el.getAttribute === "function" && el.getAttribute("data-block") === LEAD_FORM_BLOCK_ID,
    model: {
      defaults: {
        name: "Formulaire (lead)",
        droppable: false,
        editable: false,
        draggable: (_self: GjsComponent, target: GjsComponent) => !inCarouselSlide(target),
      },
    },
  });
};
