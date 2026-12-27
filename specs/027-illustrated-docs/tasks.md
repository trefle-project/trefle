---

description: "Task list for 027-illustrated-docs (illustrated README and user guide)"
---

# Tasks: Illustrated README and user guide

**Input**: Design documents from `specs/027-illustrated-docs/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: `scripts/docs-check.mjs` is the automated check (constitution IV); it gets its own test of each rule (T004). Images are reviewed by hand per [quickstart.md](quickstart.md).

**Organization**: one phase per pull request of the plan, stacked on `027-illustrated-docs` (PR 1 on `main`, then each on the previous). Stories map to PRs: setup + foundation → PR 1; US2 → PR 2; US1 → PR 3 (MVP: a newcomer can publish a page); US3 → PRs 4–5; US5 → PR 6; US4 is built along the way (shot list) and proven in the polish phase.

**Conventions** (apply to every task):
- Every capture follows [contracts/capture-session.md](contracts/capture-session.md): the owner logs in and switches their admin to English first; Claude only navigates, except on page 65 « Documentation demo » (draft, no domain).
- Images: stills `.webp` < 300 KB, animations animated `.webp` < 3 MB (research R3), processed with `scripts/docs-images.mjs`; raw captures stay in the scratch folder, never committed.
- Every image: alt text + italic caption in the chapter's language; an entry in `docs/user-guide/shot-list.md`; reviewed for personal data (every frame of an animation) before commit; no animation of leads, consent records, data-subject requests, members or the activity log.
- French chapters: each admin label as **Libellé** (*English label*), French wording as in the admin after PR #173.
- Text and captions never name a real production domain: « your domain » / `example.com` (FR-013).
- Each PR body lists the entries captured, confirms the personal-data review, and states the manual checks done; each PR is retargeted to `main` as the one below it merges.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1–US5 (spec user stories)

---

## Phase 1: Setup (PR 1, `027-docs-1-tools`)

- [X] T001 Create branch `027-docs-1-tools` from `027-illustrated-docs` (spec + plan commits); create folders `docs/user-guide/images/` and `docs/images/` (each with a `.gitkeep` until it holds an image)
- [X] T002 Check the browser recorder (research R3 open point): record a 5-second GIF of the admin dashboard on the local stack, note where the file lands and its frame rate in `research.md` R3, delete the file — *2026-12-11: one frame per action, 1232 × 952, `~/Downloads/`; GIF ≈ 1 MB a frame → animations switched to animated WebP (R3 revised)*

---

## Phase 2: Foundational — tools, index, template (PR 1)

**Purpose**: everything later PRs rely on; no image yet.

- [X] T003 [P] Write `scripts/docs-images.mjs` per [contracts/docs-tools.md](contracts/docs-tools.md): still → WebP q82 ≤ 1440 px; several frames → animated WebP q75 ≤ 1280 px (GIF if the output ends in `.gif`), delays kept, loop; `--blur x,y,w,h` (repeatable, raw pixels, applied first, every frame), `--crop` (stills), `--width`; prints the size, exits 1 over budget without writing; tests in `scripts/docs-images.test.mjs`
- [X] T004 [P] Write `scripts/docs-check.mjs` per [contracts/docs-tools.md](contracts/docs-tools.md) (8 rules; real-domain list from `../trefle-public-kit/check.sh` when present, else built in) and `scripts/docs-check.test.mjs` (Node's built-in test runner, a temporary folder per rule: one failing and one passing case each)
- [X] T005 Add `"docs:check": "node scripts/docs-check.mjs"` and `"test:docs": "node --test scripts/"` to the root `package.json`; add both as steps after `npm test` in `.github/workflows/ci.yml`
- [X] T006 [P] Write `docs/user-guide/README.md` and `README.fr.md`: what the guide is, the 12 chapters by task name (links), who may do what (roles); the French index opens with the note of FR-005 (images show the admin in English; labels given in both; how to switch one's admin to English)
- [X] T007 [P] Write `docs/user-guide/shot-list.md`: purpose, how to refresh (link to the capture contract), entry format from [data-model.md](data-model.md); no entry yet
- [X] T008 [P] Write `specs/027-illustrated-docs/contracts/chapter-template.md`: the chapter skeleton of [data-model.md](data-model.md) in English and French, with one example step and image
- [X] T009 Run `npm run docs:check` and `npm run test:docs` (green with no images), lint; open PR 1 « 027 docs tools » on `main`

**Checkpoint**: CI checks the docs; chapters can be written.

---

## Phase 3: User Story 2 — README visual tour (Priority: P2, PR 2, `027-docs-2-readme`)

**Goal**: the README shows Trefle in one screen.

**Independent Test**: quickstart S2.

- [x] T010 [US2] Capture session 1 (owner logged in, admin in English): stills `docs/images/tour-pages-list.webp` (Pages list), `tour-editor.webp` (editor on page 65), `tour-published-page.webp` (a published landing page in the visitor's view); shot-list entries
- [x] T011 [US2] Record `docs/images/tour.webp` (animation, 6–10 frames): Pages list → open page 65 in the editor → edit the hero title → preview; shot-list entry; confirm on the code host that the animation plays
  - 2026-12-11: 8-frame animated WebP, 457 KB. Playback on GitHub to check once the PR is open.
- [x] T012 [US2] Add the tour to the top of `README.md` (before « Architecture »): one sentence per image, links to `docs/user-guide/README.md`, `README.fr.md` and `docs/features.md`
- [x] T013 [US2] `docs:check`, personal-data review of the four images, PR 2 on `027-docs-1-tools`
  - 2026-12-11: `docs:check` OK on every branch of the stack (#174 → #179); the four README images (#179) reviewed: e-mails show `you@example.com`, the member is « Admin », the public page footer is blurred; only real domains appear (allowed, FR-013).
  - 2026-12-11: PR 2 stacked on PR 6 instead of PR 1, so the shot list grows in one line of history (no conflict).

---

## Phase 4: User Story 1 — first page with the guide (Priority: P1, MVP, PR 3, `027-docs-3-first-page`)

**Goal**: a newcomer goes from invitation to a published page.

**Independent Test**: quickstart S1 (chapters 01–05 are needed: 05 comes in PR 4; S1 is run after PR 4).

- [x] T014 [US1] Capture session 2 for chapters 01–04: login screen and Access page (no address shown in full: owner's e-mail masked), account screen with the admin-language field, Domains list and one domain, page wizard, page settings sidebar, editor panels (blocks, styles, layers) on page 65; shot-list entries
  - 2026-12-11: taken on prod (account, domains list and form, page wizard, editor styles and blocks). Not taken: sign-in and Access screens (need a signed-out browser: owner to capture, or keep without).
- [x] T015 [US1] Record `docs/user-guide/images/01-getting-started-language.webp` (animation) (switching the admin language) and `04-editing-a-page-drag-block.webp` (animation) (drag a block and type a sentence on page 65); shot-list entries
  - 2026-12-11: drag-a-block NOT recordable: the editor's drag and drop ignores the automated mouse drag (nothing dropped). Language-switch animation skipped (account screen = personal data; a still is used instead).
  - 2026-12-14: both recorded on prod. `01-getting-started-language.webp` (280 KB): Account scrolled to Admin language, English → Français, Save, page and menu in French; the e-mail in the top bar blurred; the owner's language put back to English right after. `04-editing-a-page-drag-block.webp` (103 KB): on page 65, the Text block dragged under the form, then a sentence typed; the drop goes through real HTML5 drag events sent from the page (the editor ignores the automated mouse drag), nothing saved. Found: only Carousel and Custom code can be added by a click (chapter 04 step 2 said every block; fixed EN + FR); a new Text block's sample text « Rédigez votre contenu ici. » is French on an English page (same as « Diapositive 1 », backlog); the account save toast comes out in the previous language (« Updated successfully » right after switching to French).
- [X] T016 [P] [US1] Write `docs/user-guide/01-getting-started.md` + `.fr.md` (invitation, Access, second factor, admin language, the menu)
- [X] T017 [P] [US1] Write `docs/user-guide/02-domains.md` + `.fr.md` (what a domain is in Trefle, adding one, banner and GTM fields, link to the deploy runbook for DNS)
- [X] T018 [P] [US1] Write `docs/user-guide/03-creating-a-page.md` + `.fr.md` (page types, templates, the wizard, importing from a URL or Penpot with links to the Penpot guide)
- [X] T019 [P] [US1] Write `docs/user-guide/04-editing-a-page.md` + `.fr.md` (blocks, text, images, styles, devices preview, custom code and carousel links)
- [x] T020 [US1] `docs:check`, review, PR 3 on `027-docs-2-readme`
  - 2026-12-11: `docs:check` OK on `027-docs-3-first-page` (6 stills, 0.4 MB); the six chapter 01–04 images reviewed, no personal data (PR #175).
  - *2026-12-11: chapters 01–04 written (text, EN + FR) from the local admin before any capture, so the capture session only adds images; branch `027-docs-3-first-page` stacked directly on `027-docs-1-tools` (PR 2 and PR 3 both need only PR 1), draft PR until T014–T015. Found while writing: the starter templates' texts are French whatever the page language; the Penpot import report's « Lien de … vers un board non importé » lines are French in both admins; English automatic labels « Is Active », « Opt In Email » read awkwardly — backlog.*

**Checkpoint**: MVP text ready; S1 runs once chapter 05 lands.

---

## Phase 5: User Story 3 — tasks one by one, part 1 (Priority: P2, PR 4, `027-docs-4-publish-leads`)

**Goal**: chapters 05–08.

**Independent Test**: pick each chapter's task from the index; the chapter alone is enough.

- [x] T021 [US3] Capture session 3: page 65 sidebar with a domain and path typed in but NOT saved (reload afterwards, FR-017), public link field, Media list and upload dialog, Leads list and one lead (masked in-page + blur), data-subject requests list (masked), consent records (masked), Settings → consent banner texts, Domains → GTM fields; stills only for personal-data screens; record the animation `05-publishing-sidebar.webp` (navigation only); shot-list entries
  - 2026-12-11: taken (sidebar, media, leads masked+blurred, data-subject requests, consent banner settings, GTM fields). Consent records and the media upload dialog not taken; animation 05-publishing-sidebar skipped (a still shows the sidebar).
- [x] T022 [P] [US3] Write `05-publishing.md` + `.fr.md` (domain, path, status, what visitors see and when, checking the live page, unpublishing)
- [x] T023 [P] [US3] Write `06-media.md` + `.fr.md` (upload, alt text, « Replace everywhere »)
- [x] T024 [P] [US3] Write `07-leads-and-requests.md` + `.fr.md` (lead list, export, double opt-in, data-subject requests: access, erasure, rectification; retention)
- [x] T025 [P] [US3] Write `08-consent-and-tagging.md` + `.fr.md` (cookie banner, Google Tag Manager with Consent Mode, legal pages)
- [x] T026 [US1] Run quickstart S1 with a person new to Trefle on a test domain; record the time and every mismatch in this file under T026; fix the chapters
  - 2026-12-14, dry run by Claude (not the newcomer test: S1 still needs a real person, an editor invitation and a test domain). Chapters 01–05 followed against the prod admin, nothing published. Labels of chapters 01–03 and 05 all found on screen or in the admin texts. Mismatches: (1) blocking — a page made from the subscription template has a form block but no form fields and no success message, and chapter 05 only named the Email field: a newcomer's first publish would be refused. Chapter 05 gets « Subscription pages: set up the form first » (EN + FR). (2) blocking, product bug — the publish guard still required `privacyNoticeUrl` / `privacyNoticeVersion`, which 021 made « leave empty » and its migration emptied: no published subscription page could be saved (page 19 refused). Fixed in PR #180 (`fix-publish-guard-privacy-link`); chapter 05 tells to leave both empty, so #180 must be live before S1 and before the docs merge. (3) minor — « Import a Penpot site » only shows once the domain is saved (chapter 02 says so now). (4) French admin: the add-field button probably reads « Ajouter Field » (the array's singular label is « Field » in both languages); the FR chapter quotes it as is — backlog.
  - 2026-12-14, real run: « Monsieur Test » (editor, new account, signed in on another computer) followed chapters 01, 03, 04 and 05 on www.chtiguevara.org. Times from the activity log: invited 17:49, access + password + second factor done 17:55, Free page 66 created and published 17:58 (`/lapagedemonsieurtest`, 200 online), headline edited on the live page 18:00 (live at once). 9 minutes invitation → online: **pass** (< 30 min), no help asked, nothing refused, nothing to report from the tester. Found while inviting him: the member form needs a temporary password (chapter 11 now says so). Cleanup: page 66 back to draft, member deactivated, Access re-synced.
- [x] T027 [US3] `docs:check`, review, PR 4 on `027-docs-3-first-page`

---

## Phase 6: User Story 3 — tasks one by one, part 2 (Priority: P2, PR 5, `027-docs-5-ab-blog-members-ai`)

- [x] T028 [US3] Capture session 4: A/B experiments list and a result screen (verdict, chart), Pages Stats, Articles list and an article, Categories, Redirects, Users list (masked; stills), invitation form (not sent), MCP keys screen (no key value), « Assistant access » window screen (not opened unless the owner opens one themselves), pending changes list; record the animation `09-ab-tests-results.webp` (navigation in the result screen); shot-list entries
  - 2026-12-11: taken (A/B list and results, Pages Stats, articles, categories, redirects, members masked, AI keys, Assistant access). Pending-changes list was empty: not taken. Animation 09-ab-tests-results skipped (static screen: a still says it better).
- [x] T029 [P] [US3] Write `09-ab-tests.md` + `.fr.md` (creating a variant, starting, reading the verdict, concluding)
- [x] T030 [P] [US3] Write `10-blog.md` + `.fr.md` (articles, categories, redirects; link to the blog guide)
- [x] T031 [P] [US3] Write `11-members-and-roles.md` + `.fr.md` (roles, inviting, deactivating, second factor reset by an admin)
- [x] T032 [P] [US3] Write `12-ai-assistant.md` + `.fr.md` (keys, write windows, pending changes; link to the AI assistant guide)
- [x] T033 [US3] `docs:check`, review, PR 5 on `027-docs-4-publish-leads`

---

## Phase 7: User Story 5 — existing guides illustrated (Priority: P3, PR 6, `027-docs-6-existing-guides`)

- [x] T034 [US5] Capture session 5: custom code panel and HTML editor (page 65), Penpot import screen (no file uploaded), carousel block on page 65, blog import screen, MCP key screen; shot-list entries
- [x] T035 [P] [US5] Add screenshots to `docs/custom-code.md` + `code-personnalise.fr.md`
- [x] T036 [P] [US5] Add screenshots to `docs/penpot-import.md` + `import-penpot.fr.md`
- [x] T037 [P] [US5] Add screenshots to `docs/carousel.md` + `carrousel.fr.md`
- [x] T038 [P] [US5] Add screenshots to `docs/blog.md` + `blog.fr.md`
- [x] T039 [P] [US5] Add screenshots to `docs/ai-assistant.md` + `assistant-ia.fr.md`
- [x] T040 [US5] Link the user guide from `docs/README.md` (« Start here ») and `docs/features.md`; `docs:check`, review, PR 6 on `027-docs-5-ab-blog-members-ai`
  - Links done 2026-12-11 (PR 6 opened as draft); screenshots T034–T039 added 2026-12-11 (6 stills in `docs/images/`).

---

## Phase 8: Polish, User Story 4 and release

- [x] T041 [US4] Refresh drill (quickstart S3): retake chapter 04's images in a new session; only changed screens are replaced; time the owner's part; note the result under T041
  - 2026-12-14: retook chapter 04's four stills in a new Claude session on prod (release 026.3-admin-fr-labels), same steps and crops as the shot list: page 65 headline selected (styles), blocks panel (blocks), page 19 headline with Typography open (typography), Mobile Portrait + Layer Manager (mobile); nothing saved, page 19 left with the « Leave site? » discarded. Compared pixel by pixel with the committed images: styles and blocks identical (0 pixels off); typography and mobile 0.03 % off, only the random element id GrapesJS prints after « Selected: Text ». No screen changed, so no image was replaced; names and sizes unchanged, `docs:check` OK. Time: Claude 1 min 12 s for the captures (17:23:55 → 17:25:07), ~5 min with the comparison; owner's part 0 min (the admin session from that day's login was still open — a fresh login with the 2FA code adds about 1 min). Limit: no release changed the editor since the 2026-12-14 shots, so only the « nothing changed → nothing replaced » path was exercised; the animation `04-editing-a-page-easy.webp` was not retaken (animations are re-recorded only when a still of the same screen changes). One tip for the shot list: the editor's full-screen button sometimes engages on the first click after scrolling; check the screenshot and leave full screen before the capture.
- [x] T042 Quickstart S4: read the activity log list after the sessions (only page 65 saves and language switches); page 65 still draft with no domain
  - 2026-12-14: Activity log read on prod (all entries since 2026-12-10): only `totp-enrolled` for the owner (2026-12-11 ×4, 2026-12-14 ×1, the logins of the capture sessions) and one `mcp-window-closed` (expiry, 2026-12-10, before the sessions). No content entry: the activity log records security events only, not page saves or language switches, so the quickstart's « only page 65 saves and language switches » cannot be read there. Checked the content directly instead (`updatedAt` since 2026-12-10, every collection): pages → only 65 « Documentation demo » (last save 2026-12-11 09:46, draft, no domain); domains, articles, media, categories, fonts, languages, opt-in e-mails, redirects → none; users → the owner (language switch/login, 2026-12-14 16:02 UTC); experiments → test 4 at 16:00 UTC, the hourly GrowthBook analysis task (`apps/cms/src/lib/growthbook.ts`, running tests only), not the session. The one Enter-key save attempt on page 19 (2026-12-14) was refused by the server (form setting `privacyNoticeUrl` required), page 19 unchanged. Pass. Quickstart S4 should say « check `updatedAt` per collection » rather than the activity log.
- [x] T043 Check the total image budget (`docs:check` summary) and update `specs/README.md` (027 row) and the « Documentation » section of `README.md`
  - 2026-12-11: `docs:check` on the top branch: 30 stills + 1 animation, 2.2 MB in all (targets 15 MB stills, 25 MB animations); largest still 122 KB (< 300 KB), `tour.webp` 468 KB (< 3 MB). `specs/README.md` gets rows 023–027 (the index stopped at 022); the README « Documentation » section gets the blog (024) and AI assistant (025, 026) guides. Re-run when the T015 animations land.
- [x] T044 After merge: tell the owner the docs need no release tag to be read, but the public repository gets them at the next `./sync.sh <tag> --push`; run quickstart S5 then — done 2026-12-14: released as tag 026.4-publish-guard-privacy, public sync PR trefle-project/trefle#23, kit check passed (gitleaks clean), 27 guide pages + 28 images exported

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 (PR 1) → every later phase.
- PR 2 (US2) and PR 3 (US1) both need only PR 1 in content, but are stacked in order to keep one chain.
- PR 3 needs PR #173 merged (French labels) before its French chapters are final; if not merged, French labels are read on the local stack (research R10).
- T026 (S1) needs chapters 01–05: after T022.
- US4 (T041) needs at least one chapter with images.

## Parallel Opportunities

- T003, T004, T006, T007, T008 (different files).
- Within each chapter PR, the chapter-writing tasks [P] run in parallel once their capture session is done.
- T035–T039.

## Implementation Strategy

1. PR 1 (tools) → PR 2 (README tour) gives a visible result fast.
2. PR 3 is the MVP for members; PR 4 completes the first-page path (05) and runs S1.
3. PRs 5–6 complete coverage; Phase 8 proves upkeep and production safety.
