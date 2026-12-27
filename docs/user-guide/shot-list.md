# Shot list

Every screenshot and animation of the user guide and the README, and how to
take it again. `npm run docs:check` fails when an image has no entry here, or
an entry has no image.

## Refreshing images

Images are taken in the production admin, through the owner's signed-in
browser, following
[the capture session contract](../../specs/027-illustrated-docs/contracts/capture-session.md):

1. The owner signs in (Cloudflare Access, then the second factor) and
   switches their admin to **English**.
2. Each entry below is replayed: open the screen, check it shows what
   « Shows » says, mask if asked, capture.
3. Raw captures are processed, never committed as they are:

   ```bash
   cd ~/Claude_projects/trefle && node scripts/docs-images.mjs <raw capture> docs/user-guide/images/<name>.webp --blur x,y,w,h
   ```

4. Every image is reviewed (every frame of an animation) for e-mail
   addresses, names, IP addresses, keys, tokens and codes.
5. « Taken » is updated.

Only the « Documentation demo » page (a draft with no domain) may be edited
and saved while capturing. Nothing else in production is changed.

## Entry format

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

- **Kind**: still or animation (both are `.webp`; animations are animated WebP).
- **Mask**: « in-page » when e-mails, names or IP addresses are replaced on
  screen before the capture; « none » otherwise.
- **Blur**: rectangles `x,y,w,h` in the raw capture's pixels, or « — ».

## Entries

### 01-getting-started-language.webp
- Used in: 01-getting-started (EN, FR)
- Kind: animation
- Screen: Account (avatar, top right), scrolled to Admin language; then the side menu
- Shows: Admin language English → Français, Save, the page and the menu in French (7 frames); the owner's language put back to English afterwards
- Mask: none in the form (name field reads « Admin »)
- Blur: 40,0,760,42 (the account e-mail in the top bar)
- Taken: 2026-12-14

### 01-getting-started-account.webp
- Used in: 01-getting-started (EN, FR)
- Kind: still
- Screen: Account (avatar, top right)
- Shows: the account form down to Admin language and the authenticator app
- Mask: in-page (own e-mail)
- Blur: —
- Taken: 2026-12-11

### 02-domains-list.webp
- Used in: 02-domains (EN, FR)
- Kind: still
- Screen: Contents → Domains
- Shows: the domain list and its Legal pages column
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 02-domains-edit.webp
- Used in: 02-domains (EN, FR)
- Kind: still
- Screen: Contents → Domains → a published domain
- Shows: the top of the domain form
- Mask: in-page (sender e-mail)
- Blur: —
- Taken: 2026-12-11

### 03-creating-a-page-wizard.webp
- Used in: 03-creating-a-page (EN, FR)
- Kind: still
- Screen: Contents → Pages → Create New
- Shows: the empty New page window (not submitted)
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 04-editing-a-page-drag-block.webp
- Used in: 04-editing-a-page (EN, FR)
- Kind: animation
- Screen: Pages → Documentation demo → editor → Open Blocks (nothing saved)
- Shows: the Text block dragged under the form, its sample text replaced by a sentence (6 frames, cropped to the editor). The drop is sent as real HTML5 drag events from the page (the automated mouse drag drops nothing); the drag line is the recorder's
- Mask: none (demo page)
- Blur: —
- Taken: 2026-12-14

### 04-editing-a-page-styles.webp
- Used in: 04-editing-a-page (EN, FR)
- Kind: still
- Screen: Pages → Documentation demo → editor
- Shows: the editor toolbar, canvas and style panel
- Mask: none (demo page)
- Blur: —
- Taken: 2026-12-14

### 04-editing-a-page-blocks.webp
- Used in: 04-editing-a-page (EN, FR)
- Kind: still
- Screen: Pages → Documentation demo → editor → blocks
- Shows: the blocks panel next to the canvas
- Mask: none (demo page)
- Blur: —
- Taken: 2026-12-14

### 05-publishing-sidebar.webp
- Used in: 05-publishing (EN, FR)
- Kind: still
- Screen: Pages → Documentation demo
- Shows: the right-hand sidebar of an unpublished draft
- Mask: none (demo page)
- Blur: —
- Taken: 2026-12-11

### 06-media-list.webp
- Used in: 06-media (EN, FR)
- Kind: still
- Screen: Contents → Media
- Shows: the media list
- Mask: none
- Blur: 95,275,42,520 (thumbnails)
- Taken: 2026-12-11

### 07-leads-form-error.webp
- Used in: 07-leads-and-requests (EN, FR)
- Kind: animation
- Screen: a published landing page with a lead form, in a visitor's browser
- Shows: typing a project and an e-mail address without « @ », ticking consent, sending, the page back with « Adresse email invalide. » (11 frames). Never send a valid address: it would create a real lead
- Mask: none (sample text typed)
- Blur: 0,775,1204,50 (testimonial names)
- Taken: 2026-12-14

### 07-leads-list.webp
- Used in: 07-leads-and-requests (EN, FR)
- Kind: still
- Screen: Leads → Leads
- Shows: the lead list (e-mails replaced, then blurred)
- Mask: in-page (lead e-mails)
- Blur: 95,350,120,95 (e-mails)
- Taken: 2026-12-11

### 07-leads-requests.webp
- Used in: 07-leads-and-requests (EN, FR)
- Kind: still
- Screen: Leads → Data-subject requests
- Shows: the action box above an empty list (nothing clicked)
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 08-consent-banner.webp
- Used in: 08-consent-and-tagging (EN, FR)
- Kind: still
- Screen: Settings → Default → Consents default
- Shows: the form consent text and the first banner row
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 08-consent-gtm-domain.webp
- Used in: 08-consent-and-tagging (EN, FR)
- Kind: animation
- Screen: Contents → Domains → a domain (nothing saved; leave with « Leave site? » discarded)
- Shows: the domain's name at the top, then typing the example id « GTM-ABC1234 » in GTM Container Id (4 frames). Never press Enter or Save
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 09-ab-tests-results.webp
- Used in: 09-ab-tests (EN, FR)
- Kind: still
- Screen: Reports → A/B experiments → the running test
- Shows: the Results table and Statistical analysis box
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 09-ab-tests-list.webp
- Used in: 09-ab-tests (EN, FR)
- Kind: still
- Screen: Reports → A/B experiments
- Shows: the test list
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 09-ab-tests-page-stats.webp
- Used in: 09-ab-tests (EN, FR)
- Kind: still
- Screen: Reports → Pages Stats
- Shows: the default period and the first rows
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 10-blog-articles.webp
- Used in: 10-blog (EN, FR)
- Kind: still
- Screen: Blog → Articles
- Shows: the first articles, oldest first
- Mask: none
- Blur: 95,308,130,26 (a title with a first name)
- Taken: 2026-12-11

### 10-blog-categories.webp
- Used in: 10-blog (EN, FR)
- Kind: still
- Screen: Blog → Categories
- Shows: the category list
- Mask: none
- Blur: —
- Taken: 2026-12-11

### 10-blog-article-edit.webp
- Used in: 10-blog (EN, FR)
- Kind: still
- Screen: Blog → Articles → an imported article with an embedded video (nothing saved)
- Shows: the edit view with the embed block, its thumbnail and the sidebar
- Mask: none
- Blur: 116,624,44,42 (thumbnail with a face)
- Taken: 2026-12-14

### 10-blog-redirects.webp
- Used in: 10-blog (EN, FR)
- Kind: still
- Screen: Blog → Redirects, filtered to the import's redirects
- Shows: old addresses from the WordPress import and where they now lead
- Mask: none
- Blur: 95,340,880,22 (a row naming a person)
- Taken: 2026-12-11

### 11-members-list.webp
- Used in: 11-members-and-roles (EN, FR)
- Kind: still
- Screen: Settings → Users
- Shows: the member list
- Mask: in-page (names and e-mails)
- Blur: —
- Taken: 2026-12-11

### 12-ai-assistant-keys.webp
- Used in: 12-ai-assistant (EN, FR)
- Kind: still
- Screen: Settings → AI access keys
- Shows: the key list (no key value is ever shown)
- Mask: in-page (member e-mail)
- Blur: —
- Taken: 2026-12-11

### 12-ai-assistant-access.webp
- Used in: 12-ai-assistant (EN, FR)
- Kind: still
- Screen: Settings → Assistant access
- Shows: the screen with no window open (button not clicked)
- Mask: none
- Blur: —
- Taken: 2026-12-11

### custom-code-view.webp
- Used in: docs/custom-code.md, docs/code-personnalise.fr.md
- Kind: still
- Screen: Editor → « Edit the HTML and CSS code », on the documentation draft page
- Shows: the page's HTML and CSS side by side
- Mask: none
- Blur: —
- Taken: 2026-12-11

### custom-code-advanced.webp
- Used in: docs/custom-code.md, docs/code-personnalise.fr.md
- Kind: animation
- Screen: Pages → Documentation demo → editor → Code view, then the « Scripts » section
- Shows: a CSS rule (`#ig3n`, Georgia italic, brick red) applied with « Vérifier et appliquer », then a head script typed in « Dans l'en-tête de la page »; nothing saved
- Mask: none (demo page, example.com script address)
- Blur: —
- Taken: 2026-12-14

### custom-code-block.webp
- Used in: docs/custom-code.md, docs/code-personnalise.fr.md
- Kind: still
- Screen: Editor → Custom code block added, on the documentation draft page (cancelled, not saved)
- Shows: the custom code dialog and its consent setting
- Mask: none
- Blur: —
- Taken: 2026-12-11

### carousel-editor.webp
- Used in: docs/carousel.md, docs/carrousel.fr.md
- Kind: still
- Screen: Editor → Carousel block selected, on the documentation draft page (not saved)
- Shows: the carousel toolbar and slide counter

- Taken: 2026-12-14

### 04-editing-a-page-easy.webp
- Used in: 04-editing-a-page (EN, FR)
- Kind: animation
- Screen: Pages → a published landing page → editor (nothing saved; leave with « Leave site? » discarded)
- Shows: retyping the headline, Typography → Color, Device « Mobile Portrait », Preview (10 frames, cropped to the editor). Never press Enter in a style field: it submits the page form
- Mask: none
- Blur: —
- Taken: 2026-12-14

### penpot-import.webp
- Used in: docs/penpot-import.md, docs/import-penpot.fr.md
- Kind: still
- Screen: Pages → Import a Penpot site (no file uploaded)
- Shows: the four steps and the domain choice
- Mask: none
- Blur: —
- Taken: 2026-12-11

### wordpress-import.webp
- Used in: docs/blog.md, docs/blog.fr.md
- Kind: still
- Screen: Imports → WordPress imports → Create new (nothing saved)
- Shows: the domain field, the status « Waiting for the file » and the file field
- Mask: none
- Blur: —
- Taken: 2026-12-11

### ai-key-edit.webp
- Used in: docs/ai-assistant.md, docs/assistant-ia.fr.md
- Kind: still
- Screen: Settings → AI access keys → a key
- Shows: the key's fields and its per-tool boxes
- Mask: in-page (member e-mail)
- Blur: —
- Taken: 2026-12-11

### tour.webp
- Used in: README (EN)
- Kind: animation
- Screen: Pages list, then Pages → Documentation demo → editor
- Shows: opening the demo page from the list, retyping its headline, turning on the preview (9 frames)
- Mask: none (demo page)
- Blur: —
- Taken: 2026-12-14

### tour-pages-list.webp
- Used in: README (EN)
- Kind: still
- Screen: Contents → Pages
- Shows: the page list, newest first
- Mask: none
- Blur: —
- Taken: 2026-12-11

### tour-editor.webp
- Used in: README (EN)
- Kind: still
- Screen: Pages → Documentation demo → editor
- Shows: the edit view with the headline selected and the style panel
- Mask: none (demo page)
- Blur: —
- Taken: 2026-12-14

### tour-published-page.webp
- Used in: README (EN)
- Kind: still
- Screen: a published landing page, in a visitor's browser
- Shows: the page with its lead form and the cookie banner's « Manage cookies » button
- Mask: none
- Blur: 0,700,1137,36 (testimonial names)
- Taken: 2026-12-11

### 04-editing-a-page-typography.webp
- Used in: 04-editing-a-page (EN, FR)
- Kind: still
- Screen: Pages → a published landing page with a styled headline → editor (nothing saved)
- Shows: the headline selected, style panel with Typography open (domain font)
- Mask: none
- Blur: —
- Taken: 2026-12-14

### 04-editing-a-page-mobile.webp
- Used in: 04-editing-a-page (EN, FR)
- Kind: still
- Screen: same page → editor, Device « Mobile Portrait », Open Layer Manager (nothing saved)
- Shows: the page at phone width and the tree of blocks
- Mask: none
- Blur: —
- Taken: 2026-12-14

### blog-css.webp
- Used in: docs/blog.md, docs/blog.fr.md
- Kind: still
- Screen: Domains → www.chtiguevara.org → Blog
- Shows: the blog logo and the Blog CSS box
- Mask: none
- Blur: —
- Taken: 2026-12-14

### blog-public.webp
- Used in: docs/blog.md, docs/blog.fr.md
- Kind: still
- Screen: the public blog, www.chtiguevara.org
- Shows: the blog's logo, colours and fonts coming from the domain's Blog settings
- Mask: crowd photo of the « Cauchemar Chti » article
- Blur: 629,455,222,220
- Taken: 2026-12-14

### architecture.webp
- Used in: README (EN), docs/features.md
- Kind: still
- Screen: none; a diagram exported from `docs/images/architecture.drawio` (draw.io), as lossless WebP
- Shows: Trefle's services, the optional Cloudflare layer and the outside services
- Mask: none
- Blur: —
- Taken: 2026-12-27
