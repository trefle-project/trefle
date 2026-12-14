# Implementation Plan: Illustrated README and user guide

**Branch**: `027-illustrated-docs` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/027-illustrated-docs/spec.md`

## Summary

Add a visual tour to the README and a step-by-step user guide in
`docs/user-guide/` (12 chapters, English and French), illustrated with
screenshots (WebP) and short animations (animated WebP) of the production admin in
English, one image set shared by both languages. Images are captured through
the owner's logged-in browser without changing production, except on the
« Documentation demo » draft page (id 65). Personal data is masked in the page
before capture and blurred after if needed, then every image is reviewed.
Two small dependency-free scripts process images (`sharp`, already installed)
and check the guides in CI. Delivered as six stacked pull requests.

## Technical Context

**Language/Version**: Markdown (GitHub-flavoured); Node 24 ESM scripts

**Primary Dependencies**: `sharp` 0.35.5 (already in the tree through Payload;
declared at the root at the same pinned version for the scripts) for WebP
processing; Claude in Chrome for capture (owner's browser)

**Storage**: files in the repository (`docs/user-guide/`, `docs/images/`)

**Testing**: `npm run test:docs` (the scripts' own tests) and `npm run
docs:check` (links, alt text, budgets, French twins, shot list, no real domain
in text) in CI; manual review per
[quickstart.md](quickstart.md)

**Target Platform**: the code host's Markdown rendering (private and public
repositories)

**Project Type**: documentation in a web-application monorepo

**Performance Goals**: README first screen readable without scrolling through
images; images light enough to load quickly on the code host

**Constraints**: still < 300 KB, animation < 3 MB, all stills < 15 MB, all
animations < 25 MB; no personal data in images; no production change except
page 65 and the owner's language switch; real domains allowed in images, not
in text

**Scale/Scope**: README tour (3 stills + 1 animation); 12 chapters × 2 languages;
~40–60 stills and ~6 animations; screenshots in 5 existing guides

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Simplicity First | Plain Markdown on the code host, no site generator; two short scripts; one image set for both languages | Pass |
| II. Stack-Native, Minimal Additions | No new dependency: `sharp` is already installed (Payload's image dependency); scripts are plain Node | Pass |
| III. Small, Reversible Changes | Docs only; six stacked PRs, each reverts cleanly; no app or schema change; production touched only on a draft page with no domain | Pass |
| IV. Working Software Over Ceremony | `docs:check` automates what can be checked (links, budgets, twins, domains); manual review steps written in each PR body | Pass |
| V. Quality the User Feels | Every image has alt text and a caption; text understandable without images; plain-language steps for non-engineers | Pass |
| Secrets & configuration | No secret in images: keys, tokens and codes are masked and reviewed (FR-008) | Pass |

Post-design re-check (after Phase 1): unchanged, Pass. No complexity to justify.

## Project Structure

### Documentation (this feature)

```text
specs/027-illustrated-docs/
├── plan.md              # This file
├── research.md          # R1–R10: layout, formats, animations, masking, safety, shot list, checks, PRs
├── data-model.md        # Chapter, Screenshot, Animation, Shot list entry, demo page
├── quickstart.md        # Automated check, manual review, S1–S5 scenarios
├── contracts/
│   ├── docs-tools.md        # docs-images.mjs and docs-check.mjs behaviour
│   └── capture-session.md   # How a capture session runs, in production
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
README.md                           # + visual tour at the top (US2)
docs/
├── README.md                       # + link to the user guide
├── features.md                     # + link to the user guide
├── images/                         # README tour images
├── custom-code.md / .fr.md         # + screenshots (US5)
├── penpot-import.md / import-penpot.fr.md
├── carousel.md / carrousel.fr.md
├── blog.md / blog.fr.md
├── ai-assistant.md / assistant-ia.fr.md
└── user-guide/
    ├── README.md / README.fr.md    # index by task
    ├── 01-getting-started.md / .fr.md
    ├── 02-domains.md … 12-ai-assistant.md (+ .fr.md)
    ├── shot-list.md                # every image and how to retake it (US4)
    └── images/                     # stills and animations (.webp)
scripts/
├── docs-images.mjs                 # crop, blur, resize, encode, budget
├── docs-check.mjs                  # npm run docs:check
└── *.test.mjs                      # npm run test:docs
package.json                        # + "docs:check", "test:docs"; sharp declared (same version)
.github/workflows/ci.yml            # + test:docs and docs:check steps
```

**Structure Decision**: documentation lives next to the existing guides in
`docs/`, following their `name.md` / `name.fr.md` pairing; the two scripts sit
in a new root `scripts/` folder because they serve the whole repository, not
one workspace.

## Delivery

| PR | Content | Depends on |
|---|---|---|
| 1 | Scripts, `docs:check` in CI, guide index (EN/FR), chapter template, empty shot list | — |
| 2 | README visual tour | 1 |
| 3 | Chapters 01–04 | 1 (and PR #173 for French labels) |
| 4 | Chapters 05–08 | 3 |
| 5 | Chapters 09–12 | 4 |
| 6 | Screenshots in the 5 existing guides; links from `docs/README.md` and `features.md` | 5 |

Each capture PR follows [contracts/capture-session.md](contracts/capture-session.md):
the owner logs in and switches their admin to English first.

## Complexity Tracking

None.
