# Data model: Illustrated README and user guide

No database change. The « data » of this feature is files in the repository.

## Chapter

Two Markdown files, `docs/user-guide/NN-slug.md` (English) and
`docs/user-guide/NN-slug.fr.md` (French).

| Part | Rule |
|---|---|
| Title | The task in plain words (« Publish a page »), same number in both languages |
| Who | Roles that may do it (admin, editor) |
| Before you start | What must exist first, with links to earlier chapters |
| Steps | Numbered; each admin label in **bold**; in French: **Libellé** (*English label*) |
| Images | `![alt](images/NN-slug-name.webp)` followed by an italic caption line; alt and caption in the chapter's language |
| What visitors see | After any step that changes the live site |
| Going further | Links to the detailed guide when one exists |

Chapters (FR-003): 01 getting started, 02 domains, 03 creating a page,
04 editing a page, 05 publishing, 06 media, 07 leads and data-subject requests,
08 consent and tagging, 09 A/B tests, 10 blog, 11 members and roles,
12 AI assistant.

## Screenshot

A file `docs/user-guide/images/NN-slug-name.webp` (or `docs/images/…` for the
README).

| Attribute | Rule |
|---|---|
| Name | Chapter number and slug + a short kebab-case name; stable across refreshes |
| Format | WebP, ≤ 1440 px wide, < 300 KB; captured at one window size per session |
| Admin language | English |
| Masking | In-page replacement and/or listed blur rectangles (research R4) |
| Taken | Date in the shot list |

## Animation

Same as a screenshot, plus:

| Attribute | Rule |
|---|---|
| Name | `…-name.webp` (animated WebP; `.gif` only if needed) |
| Length | one frame per step, 3 to 15 frames, 5 to 15 seconds, loops |
| Size | ≤ 1280 px wide, < 3 MB |
| Where | Navigation anywhere; edits only on the « Documentation demo » page (id 65) |
| Excluded screens | Leads, consent records, data-subject requests, members, activity log |

## Shot list entry

One `###` section per image in `docs/user-guide/shot-list.md`:

```markdown
### 04-editing-a-page-drag-block.webp
- Used in: 04-editing-a-page (EN, FR)
- Kind: animation
- Screen: Pages → Documentation demo → editor
- Shows: dragging the « Text » block under the hero, then typing a sentence
- Mask: none (demo page)
- Blur: —
- Taken: 2026-12-12
```

`Blur` lists rectangles `x,y,w,h` in the raw capture's pixels, or « — ».

## Documentation demo page

Production page id 65, « Documentation demo »: draft, no domain, English,
subscription template. May be edited and saved during capture sessions;
must never be published or attached to a domain (FR-017).
