# 028-ux-polish — backlog

A running list of UX improvements, collected as they are noticed and shipped
together as one feature (same process as `specs/022-ux-improvement/`). While
the list is open, items are only recorded here; when it is closed, it becomes
the input of `spec.md` (Speckit specify → clarify → plan → tasks →
implement).

**Status**: Open (opened 2026-12-14)

Each item: where it shows, what is wrong today, what is wanted, who noticed
it and when. Priority: P1 = gets in the way, P2 = confusing, P3 = polish.

## Items

The first five were found during the 027 « new member » test (T026,
2026-12-14), run in production by a test member using the English admin.

### UX-01 — Editor: a new Text block gets French sample text

- **Where**: page editor (GrapesJS), « Text » block.
- **Today**: a dropped Text block always contains « Rédigez votre contenu
  ici. », whatever the member's admin language and the page's language
  (`apps/cms/src/fields/grapesjs/blocks.ts`, hard-coded `<p>`).
- **Wanted**: the sample text follows the member's admin language (English
  admin → English sample), or the page's language if that reads better —
  to decide at spec time. Other blocks with sample text get the same rule.
- **Noticed by**: T026, 2026-12-14. **Priority**: P2.

### UX-02 — Account: the save message appears in the previous language

- **Where**: admin → Account, when the member changes « Admin language »
  and saves.
- **Today**: the confirmation toast shows in the language the admin was in
  before the save; the new language only applies after the page reloads.
- **Wanted**: the toast in the new language, or the reload first and the
  message after it.
- **Noticed by**: T026, 2026-12-14. **Priority**: P3.

### UX-03 — Forms: French « add field » button reads « Ajouter Field »

- **Where**: admin → a page's form settings (subscription pages), in the
  French admin.
- **Today**: the Fields array's singular label is the same in both languages
  (`apps/cms/src/fields/form.ts`, `labels.singular: sameInBoth("Field")`),
  so Payload's French button most likely reads « Ajouter Field » (not seen
  on screen yet: the test ran in English — check first).
- **Wanted**: « Ajouter un champ » (singular `{ fr: "Champ", en: "Field" }`).
- **Noticed by**: T026, 2026-12-14. **Priority**: P3.

### UX-04 — Pages: the « Tests A/B » tab stays French in the English admin

- **Where**: a page's edit screen, document tabs.
- **Today**: the tab label is a fixed string
  (`apps/cms/src/collections/Pages.ts`, `tab: { label: "Tests A/B", … }`),
  missed by 023's admin translation.
- **Wanted**: « A/B tests » in English, « Tests A/B » in French (the
  collection already has both labels in `Experiments.ts`).
- **Noticed by**: T026, 2026-12-14. **Priority**: P2.

### UX-05 — Public site: the form retry page is titled « Trefle »

- **Where**: the page a visitor sees when a lead form must be sent again
  (`/form-retry`, any domain).
- **Today**: its browser-tab title is the product name « Trefle », from the
  public app's root layout (`apps/web/src/app/layout.tsx`,
  `metadata.title`); visitors of a client site see a name they do not know.
- **Wanted**: the domain's site name (or the page's own title), never
  « Trefle »; check the other public fallback pages (errors) the same way.
- **Noticed by**: T026, 2026-12-14. **Priority**: P2.

## Already handled elsewhere

- Subscription pages could not be saved with an empty privacy link (publish
  check stricter than 021): fixed in #180, live in `026.4-publish-guard-privacy`.
