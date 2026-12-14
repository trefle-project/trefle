# Research: Illustrated README and user guide

**Feature**: [spec.md](spec.md) | **Date**: 2026-12-11

## R1. Where the guide lives and how its files are named

- **Decision**: `docs/user-guide/`, one file per chapter, numbered in reading
  order: `01-getting-started.md` and `01-getting-started.fr.md`, an index
  `README.md` / `README.fr.md`. Images in `docs/user-guide/images/`, shared by
  both languages; README tour images in `docs/images/`.
- **Rationale**: the repository already pairs `name.md` with `name.fr.md`
  (custom code, Penpot, carousel, blog, AI assistant guides). Numbers give the
  reading order in the code host's file list. One image folder per guide keeps
  relative links short and lets the public export carry it unchanged.
- **Alternatives**: `docs/user-guide/en/` and `fr/` folders (breaks the
  existing pairing convention, duplicates image paths); a documentation site
  generator (a new dependency and a build for text that reads fine on the code
  host — rejected by constitution II).

## R2. Still image format and size

- **Decision**: WebP, lossy quality 82, written at most 1440 px wide (or
  cropped to the region the step needs), target < 300 KB each. Captures come
  at the size the browser extension gives (1232 × 952 on the owner's screen,
  measured 2026-12-11, T002); every capture of a session uses the same window.
- **Rationale**: the code host renders WebP in Markdown; WebP is 3 to 5 times
  lighter than PNG for screenshots with gradients and the admin's patterned
  background. 1440 px stays sharp on a laptop screen and when zoomed.
- **Alternatives**: PNG (sharpest, but 0.5–1.5 MB per admin screen: the
  15 MB budget would hold ~15 images); JPEG (text edges blur at sizes that
  meet the budget).

## R3. Animations

- **Decision** (revised 2026-12-11 after T002): record with the browser
  extension's recorder, exported **without** its overlays (click circles,
  labels, progress bar, watermark), then re-encode with `sharp` (already in
  the repository through Payload) to an **animated WebP**, quality 75, at most
  1280 px wide, frame delays kept, loop forever, < 3 MB each.
- **Measured (T002)**: the recorder takes **one frame per action** (click,
  navigation, scroll, screenshot), not a continuous video, at most 50 frames;
  it writes `~/Downloads/<name>.gif`, 1232 × 952, with 800 ms per frame and
  2.8 s on the last. Two admin frames weigh 2.1 MB as GIF; the admin's
  patterned background defeats GIF compression (≈ 540 KB a frame even after
  re-encoding: 3 MB would hold 5 frames). The same two frames weigh 131 KB as
  animated WebP. An animation is therefore a short slideshow of the steps,
  which suits a how-to: one frame per step, the last one held longer.
- **Rationale**: animated WebP is 10–15 times lighter here; browsers that
  display the code host (and its Markdown previews) animate it. Identical
  consecutive frames are merged by the encoder, which only helps.
- **Alternatives**: GIF (kept as an option: output name ending in `.gif`; too
  heavy for more than a few frames); MP4/WebM (the code host only plays videos
  uploaded as attachments, not files from the repository).

## R4. Masking personal data

- **Decision**: two layers.
  1. **Before capture, in the page**: a short script run in the open admin tab
     replaces, on screen only, the text of e-mail addresses, people's names
     and IP addresses with neutral values (`jane@example.com`, « Jane Doe »,
     `203.0.113.7`). It touches text nodes only, never inputs, and is undone
     by reloading the page; nothing is saved. This is the only practical way
     to mask an animation, and it means real data never reaches an image.
  2. **After capture, on the file**: regions listed in the shot list are
     blurred with `sharp` (a heavy Gaussian blur on a rectangle), for anything
     the script cannot reach (canvas, images, the avatar).
  Every image and every animation is then looked at by Claude, frame by
  frame for animations, before it is committed (FR-008, FR-018).
- **Rationale**: blur-only works for stills but not for animations; script-only
  can miss pixels not drawn as text. Both together, plus a human-style review,
  meet SC-003.
- **Alternatives**: masking only by cropping (loses context on list screens);
  capturing those screens on the local stack with fake data (the owner chose
  production screens; kept as a fallback for a screen that cannot be masked
  safely).

## R5. Production safety while capturing

- **Decision**: Claude only navigates, opens menus, hovers and scrolls in
  production, except on the « Documentation demo » page (id 65, draft, no
  domain), where it may edit and save (FR-017). Before a save, Claude checks
  the page title in the browser tab is « Documentation demo ». Anything else
  that would change production (publish, apply a pending change, invite,
  change a setting) is described in words, or done by the owner when they
  meant to do it anyway.
- **Rationale**: FR-009; the activity log can prove it afterwards (SC-004).

## R6. Admin language for the screenshots

- **Decision**: the owner's production admin is in French today. Before each
  capture session the owner switches their own admin to English (Account →
  admin language) or approves Claude doing it, and switches back afterwards.
- **Rationale**: FR-005 (one English set). The language is a per-member
  preference (023); switching it changes nothing for other members.

## R7. Shot list format

- **Decision**: a Markdown file, `docs/user-guide/shot-list.md`, one section
  per image or animation, with fixed fields (see
  [data-model.md](data-model.md)). Masking rectangles, when needed, are
  written there as `x,y,w,h` in the 1440 × 900 frame.
- **Rationale**: the list is replayed by Claude through the browser, not by an
  unattended script (no login is possible without the owner), so it is written
  for a reader; Markdown is readable on the code host and diffable.
- **Alternatives**: JSON or YAML (needed only if a script drove the capture;
  the processing script reads the masks it needs from a small JSON sidecar
  instead, see contracts).

## R8. Checking the documentation automatically

- **Decision**: a dependency-free Node script `scripts/docs-check.mjs`, run by
  `npm run docs:check` and in CI, that fails when:
  an image link points to a missing file; an image file is used by no page;
  an image has no alternative text; a still exceeds 300 KB, an animation
  3 MB, or all images 15 MB / all animations 25 MB; an English chapter has no
  French twin (or the reverse); a chapter or caption names a real production
  domain (the same list as the public kit's check).
- **Rationale**: constitution IV asks for an automated check of what can be
  checked; the visual review stays manual (quickstart).
- **Alternatives**: a Markdown link checker package (new dependency for one
  rule out of six).

## R9. Pull requests

- **Decision**: stacked on `027-illustrated-docs`:
  1. docs + tooling: shot list skeleton, image script, `docs:check`, guide
     index and chapter template (EN + FR);
  2. README visual tour (3 stills + 1 GIF);
  3. chapters 01–04 (getting started, domains, creating a page, editing);
  4. chapters 05–08 (publishing, media, leads and data-subject requests,
     consent and tagging);
  5. chapters 09–12 (A/B tests, blog, members, AI assistant);
  6. screenshots in the five existing guides, `docs/README.md` links,
     features.md link.
- **Rationale**: each PR is reviewable in one sitting and shippable alone
  (FR-014); the tooling comes first so every later PR is checked.

## R10. Dependency on the French admin labels (PR #173)

- **Decision**: the French guide names labels as the French admin shows them
  after PR #173. Chapters are written after #173 is merged; if it is not
  released yet, the French labels are read from the local stack.
- **Rationale**: FR-005 requires the French label the member sees.
