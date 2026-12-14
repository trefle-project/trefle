# Feature Specification: Illustrated README and user guide

**Feature Branch**: `027-illustrated-docs`

**Created**: 2026-12-11

**Status**: Draft

**Input**: User description: « Nous allons créer de la documentation illustrée pour le readme et le manuel user de Trefle. » Choices made the same day: screenshots taken from the **production admin**; a **new step-by-step user guide**; **English and French** texts (revised the same day: one set of screenshots, admin in English); delivered as a **Spec Kit feature** with stacked pull requests.

## Context

Trefle's documentation is text only. The README explains how to run and
deploy the code; `docs/features.md` lists every feature; five task guides
(custom code, Penpot import, carousel, blog, AI assistant) exist in English
and French. Nothing shows what the admin looks like, and nothing walks a new
member through their first page from login to publication.

This feature adds pictures and a guided path:

| Deliverable | Reader | Today | After |
|---|---|---|---|
| README | Someone discovering the project (often on the public repository) | Text, developer-oriented | Opens with a short visual tour: the admin, the editor, a published page |
| User guide (`docs/user-guide/`) | A member (admin or editor) using the admin | Does not exist | One chapter per task, step by step, with screenshots |
| Existing task guides | Same | Text only | Screenshots added where a step is hard to follow in words |

Screenshots come from the **production admin**, so they show real, current
screens. That choice brings three constraints this spec turns into
requirements: the member logs in themselves (Cloudflare Access and second
factor), nothing may be changed in production while taking screenshots, and no
real personal data may appear in a committed image.

## Clarifications

### Session 2026-12-11

- Q: Where do screenshots come from? → A: The production admin; the member
  logs in, Claude captures through the member's browser without changing
  anything.
- Q: New guide or only illustrate existing guides? → A: A new step-by-step
  guide, plus screenshots in the existing guides.
- Q: Languages? → A: English and French; ~~the English guide shows the admin
  in English, the French guide shows it in French~~ — **revised the same day:
  screenshots and animations only in English**, one set shared by both
  guides; the French guide names each label in French with the English one
  in brackets (FR-005). The French admin is finished separately (PR #173,
  023 FR-014 revised) so that French wording is complete.
- Q: Delivery? → A: Spec Kit feature 027, stacked pull requests.
- Q: Real domain names visible in screenshots, given the public repository
  replaces them with `example.com` in text? → A: Allowed in images (option B);
  e-mail addresses, names and IP addresses stay masked; text and captions
  keep using `example.com` or « your domain » (FR-013).
- Q: Animated GIFs? → A: Yes, for short sequences (README tour and key
  chapters); encoded as animated WebP, far lighter than GIF on the admin's
  patterned background (research R3, measured 2026-12-11). Actions that change content (dragging a block, editing a text)
  are filmed on a dedicated draft page, « Documentation demo », created in
  production for this purpose, never published and attached to no domain
  (FR-016 to FR-018).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A new member publishes their first page with the guide (Priority: P1)

A member who has never used Trefle receives an invitation. They open the user
guide, follow the chapters in order (logging in with the second factor,
choosing the admin language, creating a page, editing it in the visual editor,
attaching it to a domain, publishing) and, at each step, the screenshot shows
the same screen they have in front of them.

**Why this priority**: It is the core path every member goes through; without
it the rest of the guide has no entry point.

**Independent Test**: A person who has not used Trefle follows only the
« Getting started » and « Pages » chapters on a test domain and publishes a
page without asking for help.

**Acceptance Scenarios**:

1. **Given** an invited member with the guide open, **When** they follow the
   getting-started chapter, **Then** each screenshot matches the screen they
   see (same menu, same labels; the admin in English).
2. **Given** the French guide and a French admin, **When** the member reads a
   step, **Then** the text gives the French label they see with the English
   label of the screenshot in brackets (« **Réglages** (*Settings*) »).
3. **Given** a step that changes something (save, publish), **When** the
   member reads it, **Then** the guide says what visitors will see and when.

---

### User Story 2 - A visitor of the repository understands Trefle in one screen (Priority: P2)

Someone lands on the README (private or public repository). Before any
installation instruction, a short visual tour shows the admin's page list, the
visual editor and a published landing page, with one sentence each, and links
to the user guide and the feature list.

**Why this priority**: The README is the first thing people see on the public
repository; pictures make the project understandable in seconds.

**Independent Test**: Show the top of the README to someone who does not know
the project; they can say what Trefle does and where to read more.

**Acceptance Scenarios**:

1. **Given** the README, **When** it is opened on the code host, **Then** the
   visual tour appears before the developer sections and every image loads.
2. **Given** the README, **When** a reader follows its links, **Then** they
   reach the user guide index in English and in French.

---

### User Story 3 - A member finds the chapter for a specific task (Priority: P2)

A member who already knows the basics needs to do something specific: review
leads and answer a data-subject request, run an A/B test and read its result,
write a blog article, add a domain, invite a member, open an AI-assistant
write window. The guide index lists tasks by name; each chapter shows the
screens involved.

**Why this priority**: After the first page, members come back to the guide
for one task at a time.

**Independent Test**: Pick any task from the index; the chapter alone is
enough to do it.

**Acceptance Scenarios**:

1. **Given** the guide index, **When** a member looks for a task, **Then** it
   appears under a plain task name (for example « Run an A/B test »), not a
   collection name.
2. **Given** a chapter that has an existing detailed guide (custom code,
   Penpot, carousel, blog, AI assistant), **When** the member reaches its end,
   **Then** it links to that guide instead of repeating it.

---

### User Story 4 - The owner keeps screenshots current after a release (Priority: P3)

After a release that changes a screen, the owner asks Claude to refresh the
screenshots. A versioned shot list says, for every image: the page to open,
what must be visible, the admin language, the size, and what must be masked.
Claude replays the list through the owner's logged-in browser and updates only
the images that changed.

**Why this priority**: Out-of-date screenshots mislead more than no
screenshots, but the first version must exist before it can be refreshed.

**Independent Test**: Run the refresh for one chapter after an admin change;
only the affected images change, and the masking rules still hold.

**Acceptance Scenarios**:

1. **Given** the shot list, **When** an image is retaken, **Then** it has the
   same name, size and framing as before, so the guide text needs no edit.
2. **Given** a refresh, **When** a screen no longer exists or has moved,
   **Then** Claude reports it instead of capturing something else.

---

### User Story 5 - Existing task guides get pictures (Priority: P3)

The five existing guides (custom code, Penpot import, carousel, blog, AI
assistant) get screenshots at the steps that are hard to describe in words;
the English and French versions share the same images.

**Why this priority**: They are already useful as text; pictures improve them
but nothing is blocked without them.

**Independent Test**: Each guide has at least one screenshot per main section,
in English and French versions alike.

**Acceptance Scenarios**:

1. **Given** an existing guide, **When** it is illustrated, **Then** its text
   still reads correctly on its own (every image has a caption and alternative
   text).

### Edge Cases

- **Personal data on screen**: leads, consent records, data-subject requests,
  members' names and e-mail addresses, opt-in e-mails, activity log. Such a
  screen is masked before the image is saved (FR-008); if masking would make
  it useless, the chapter shows a cropped part or describes the screen in
  words.
- **A screen that only appears after an action** (a confirmation dialog, an
  open write window, a publish result): it is not captured if reaching it
  would change production; the guide describes it in words, or the owner
  performs the action themselves when they intended to anyway.
- **Admin language**: screenshots are taken with the admin in English. If the
  owner's own admin is in French, they switch it themselves (or approve the
  switch) before a session, and set it back afterwards.
- **Session expiry**: Cloudflare Access or the admin session expires in the
  middle of a run; Claude stops and asks the owner to log in again, and never
  types a password or code.
- **Content that changes**: figures, dates and page lists in production change
  over time; the guide text never depends on a figure seen in an image.
- **Dark or narrow screens**: all screenshots use one window size and the
  admin's default theme, so pictures look consistent.

## Requirements *(mandatory)*

### Functional Requirements

**Content**

- **FR-001**: The README MUST open with a visual tour (at least: page list in
  the admin, the visual editor, a published page) placed before the developer
  sections, with links to the user guide and to `docs/features.md`.
- **FR-002**: A user guide MUST exist in `docs/user-guide/` in English and in
  French, with an index listing tasks by plain name.
- **FR-003**: The guide MUST cover at least these chapters: getting started
  (invitation, Cloudflare Access, second factor, admin language); domains;
  creating a page (types, templates, imports); editing in the visual editor;
  publishing and checking the live page; media; leads and data-subject
  requests; consent and tagging (cookie banner, Tag Manager); A/B tests and
  their statistics; blog; members and roles; AI assistant access and write
  windows.
- **FR-004**: Each chapter MUST be usable on its own: purpose, who may do it
  (role), numbered steps, what visitors see afterwards, and links to the
  detailed guide when one exists.
- **FR-005**: Screenshots and animations MUST show the admin in English, one
  set shared by both guides. The French guide MUST give every admin label in
  French followed by its English label in brackets, and MUST open with a note
  explaining this and that a member may switch their admin to English to
  match the pictures. Pages shown as published content may be in whatever
  language they are written in.
- **FR-006**: Every image MUST have alternative text and a caption in the
  guide's language; the text MUST stay understandable without the images.
- **FR-007**: The five existing task guides MUST receive screenshots (the same
  images in their English and French versions), and `docs/README.md` MUST link
  to the user guide.

**Screenshots and production safety**

- **FR-008**: No committed image may show real personal data: e-mail
  addresses, names, IP addresses, lead contents, consent or request details,
  access keys or tokens, codes. Such areas MUST be blurred or cropped before
  the image is written to the repository, and each image MUST be checked
  after masking.
- **FR-009**: Taking screenshots MUST NOT change anything in production: no
  save, publish, delete, apply, invite or setting change, except an admin
  language switch the owner approves (Edge Cases), changes to the
  documentation demo page (FR-017) and actions the owner performs themselves.
- **FR-010**: The owner MUST log in themselves; Claude MUST NOT enter a
  password, a second-factor code or an access token.
- **FR-011**: A versioned shot list MUST describe every image: file name, page
  or screen, what must be visible, language, window size, masking rules, and
  the chapter that uses it.
- **FR-012**: Images MUST be of consistent size and format and light enough
  for the repository (target: each image under 300 KB, all images of the
  feature under 15 MB).
- **FR-013**: Real domain names of the production installation MAY appear in
  screenshots (the public sites are not secret). E-mail addresses, people's
  names and IP addresses MUST still be masked (FR-008). Guide text, captions
  and alternative text MUST NOT name the real domains: they say « your
  domain » or use `example.com`, so the public repository's text rule still
  holds and its replacements never make a caption disagree with its image.

**Animations**

- **FR-016**: The README tour and the key chapters (at least: getting
  started, editing a page, publishing, A/B results) MUST include a short
  animation (5 to 15 seconds) of the steps, alongside the still screenshots
  the text relies on. Each animation MUST be under 3 MB and all animations of
  the feature under 25 MB.
- **FR-017**: Animations showing changes to content MUST be filmed on the
  documentation demo page only: a draft page that is never published, is
  attached to no domain and is reserved for the documentation. It MAY be
  edited and saved freely; it MUST stay a draft.
- **FR-018**: Animations MUST NOT show screens that contain personal data
  (leads, consent records, data-subject requests, members, activity log);
  those screens are shown only as masked still screenshots. Each animation
  MUST be reviewed frame by frame before commit for any visible
  e-mail, name, IP address, key or code.

**Delivery**

- **FR-014**: The work MUST be delivered as stacked pull requests: the README
  tour and the guide skeleton first, then one or more chapters per pull
  request, then the existing guides.
- **FR-015**: After merging, the public repository sync MUST carry the images
  and guides without failing its check.

### Key Entities

- **Screenshot**: an image file with a stable name (admin in English), the
  chapters that use it (English and French), its masking rules, and the date it was taken.
- **Shot list**: the versioned list of all screenshots and animations and how
  to retake them.
- **Animation**: a short looping recording of a sequence of steps, with the
  same attributes as a screenshot plus its duration and the steps it shows.
- **Documentation demo page**: a draft page in production, never published,
  attached to no domain, used only to film editing steps.
- **Chapter**: one task of the user guide, in two languages sharing the same
  screenshots, with its links.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A person who has never used Trefle publishes a page on a test
  domain by following the guide alone, in under 30 minutes.
- **SC-002**: 100 % of the chapters listed in FR-003 exist in both languages
  with at least one screenshot each, and 100 % of the admin labels named in
  the French guide are given in French with their English label.
- **SC-003**: 0 images in the repository show real personal data (checked
  image by image before each merge).
- **SC-004**: 0 changes made in production by the screenshot sessions (the
  admin's activity log shows none apart from an approved language switch and edits of
  the documentation demo page).
- **SC-005**: Refreshing the screenshots of one chapter after a release takes
  under 15 minutes of the owner's time (logging in and checking the result).
- **SC-006**: The README's visual tour lets a newcomer say what Trefle does
  after reading only the first screen.

## Assumptions

- The owner's production account has the rights to see every screen listed
  in FR-003 (owner role).
- Screens are captured through Claude in Chrome in the owner's browser, which
  is logged in to the production admin.
- Production content (pages, domains, A/B tests, articles) is rich enough to
  illustrate each chapter; where it is not (for example no running test),
  the chapter uses the closest existing screen or a description.
- The installation's own showcase site stays in English for now; the guide does
  not depend on its language.
- Images are stored in the repository next to the guides, not on an external
  host.
- `docs/features.md` stays the reference for what each feature does; the
  guide explains how to use it.
