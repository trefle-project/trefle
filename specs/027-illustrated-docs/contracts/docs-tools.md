# Contract: documentation tools

Two scripts, no new dependency (`sharp` is already installed through Payload).

## `scripts/docs-images.mjs` — process captured images

```
node scripts/docs-images.mjs <raw file> <output path> [--blur x,y,w,h ...] [--crop x,y,w,h] [--width N]
```

| Input | Output |
|---|---|
| A one-frame image (PNG, JPEG, WebP) | WebP, quality 82, at most `--width` px wide (default 1440), after blur and crop |
| A several-frame image (the recorder's GIF) | Animated WebP, quality 75, at most `--width` px wide (default 1280), frame delays kept, loop forever; `--blur` on every frame. GIF instead when the output name ends in `.gif` |

- Blur rectangles are in the raw capture's pixels and are applied **before**
  crop and resize. `--crop` is for stills only.
- Prints the output size; exits 1 when the output exceeds its budget
  (300 KB still, 3 MB animation), so an over-budget file is never written
  silently.
- Raw captures stay outside the repository (scratch folder); only outputs are
  committed.

## `scripts/docs-check.mjs` — check the guides (`npm run docs:check`, CI)

Scans `README.md`, `docs/**/*.md` and the image folders. Exits 1 and lists
every problem when:

| Rule | Message example |
|---|---|
| An image link points to a missing file (code blocks are ignored, here and for shot-list entries) | `docs/user-guide/04-editing-a-page.md: missing image images/04-x.webp` |
| An image in `docs/user-guide/images/` or `docs/images/` is linked from no page | `unused image docs/user-guide/images/old.webp` |
| An image link has empty alternative text | `…: image without alt text images/04-x.webp` |
| A still > 300 KB, an animation (GIF or animated WebP) > 3 MB | `too large: … (412 KB > 300 KB)` |
| All stills > 15 MB or all animations > 25 MB | `image budget exceeded: stills 15.4 MB > 15 MB` |
| A chapter `NN-slug.md` has no `NN-slug.fr.md` (or the reverse) | `missing French twin of 05-publishing.md` |
| A guide page or caption names a real production domain | `05-publishing.fr.md:12: real domain name (use example.com or « your domain »)` |
| An image is missing from the shot list (or the reverse) | `not in shot list: 04-editing-a-page-drag-block.webp` |

The real-domain list is read from the public kit's rule when present
(`../trefle-public-kit/check.sh`) or from `DOCS_FORBIDDEN` (a regular
expression); otherwise that rule is skipped with a warning. It is never written
in the repository: its public copy must not contain the real domains (the kit
would refuse it). In CI, without the kit, the rule is skipped; the kit's own
check catches the same strings at the next public sync.

Tests: `npm run test:docs` (`scripts/*.test.mjs`, Node's test runner): one
failing and one passing case per rule, and the image script's formats, blur,
crop and budget.
