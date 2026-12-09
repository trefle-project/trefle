# Feature Specification: Read-only MCP access to Trefle (lot 1)

**Feature Branch**: `025-mcp-read-access`

**Created**: 2026-12-05

**Status**: Draft

**Input**: User description: « Rédige la spec 025, lot 1 ». Starting point: the 2026-12-05 feasibility study on making Trefle drivable through MCP (Model Context Protocol), which proposed three lots — 1. read, 2. draft writes, 3. business actions — and the decision taken the same day on the second factor: **reading needs no second-factor code; writing will need a window that the member opens in the admin with their code** (lot 2).

## Context

Members already use an AI assistant (Claude Code) to work on their sites, but
the assistant cannot see what is in Trefle: which pages exist on which domain,
what they say, which are published, how they perform, which A/B tests are
running. Today the member copies that information by hand from the admin.

MCP is the standard way for an AI assistant to call a service's tools. This
feature gives Trefle an MCP entry point that lets a member's assistant **read**
the workspace's content and figures, with the member's own rights, and nothing
more. It is the first of three lots:

| Lot | What the assistant can do | This spec |
|---|---|---|
| 1 | Read content, configuration and aggregated figures | **Yes** |
| 2 | Write drafts (articles, SEO fields, redirects, page texts), during a window opened with the second factor | No |
| 3 | Business actions (start or conclude an A/B test, start an import) | No |

Two constraints shape lot 1:

- **Second factor.** The admin requires a second-factor code at sign-in
  (019). An assistant cannot type a code that changes every 30 seconds, and
  its access key is stored in plain text in the assistant's configuration,
  next to any other credential it needs. Decision 2026-12-05: an access key
  may **read without the second factor**, and can **never write** in lot 1.
  A stolen key therefore reveals what the member could read, and nothing
  else.
- **Personal data.** Leads, consent evidence, data-subject requests, members
  and the activity log are personal data. Handing them to an AI assistant
  would add a processor, often outside the EU. They stay out of reach;
  only aggregated counts are exposed.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A member's assistant reads the workspace's pages and articles (Priority: P1)

An administrator creates an access key for a member (possibly themselves) in
the admin. The member adds Trefle to their AI assistant with that key. They
then ask the assistant questions such as « Which pages are published on
example.com? », « What does the landing page /traiteur-mariage
say, and what is its meta description? », « List the blog articles of
chtiguevara.org in the category Voyages ». The assistant answers from
Trefle's live content.

**Why this priority**: it is the core value of the feature: the assistant
sees the same content the member sees, without copy-paste. On its own it is
a usable MVP.

**Independent Test**: create a key for an editor, connect a local assistant
with it, ask for the list of published pages of one domain and the text of
one page; compare with the admin.

**Acceptance Scenarios**:

1. **Given** a valid key belonging to an active member, **When** the
   assistant asks for the pages of a domain, **Then** it receives each page's
   title, path, domain, status (draft or published), type, language,
   publication date and last modification date.
2. **Given** a valid key, **When** the assistant asks for one page, **Then**
   it receives its readable text content, its SEO fields and its settings
   (domain, path, confirmation page, opt-in e-mail), but not its editor's
   internal layout data.
3. **Given** a valid key, **When** the assistant asks for blog articles
   filtered by domain, category, status or date, **Then** it receives the
   matching articles with their title, path, excerpt, categories, dates and
   readable body.
4. **Given** a valid key, **When** the assistant asks for domains,
   redirects, languages, categories, fonts or media, **Then** it receives
   them as the member sees them in the admin (media: description, alt text,
   size, public address — not the file itself).
5. **Given** a key whose member is an editor, **When** the assistant asks for
   something an editor cannot see in the admin, **Then** it gets the same
   refusal the editor would get.

---

### User Story 2 - The assistant reads performance figures and A/B tests (Priority: P2)

The member asks « Which pages had the most leads last month? », « What is the
conversion rate of /traiteur-mariage since 1 November? », « Is the A/B test on
page 19 conclusive? ». The assistant answers from Trefle's figures.

**Why this priority**: figures are what a member most often copies by hand
to analyse them elsewhere; they come right after the content itself.

**Independent Test**: for one page and one period, compare the views,
submissions and conversion rate returned to the assistant with the Pages
Stats screen for the same member (same time zone); for one experiment,
compare with its results panel.

**Acceptance Scenarios**:

1. **Given** a valid key, **When** the assistant asks for page figures over a
   period, **Then** it receives, per page and per day, views, form
   submissions and the conversion rate, counted in the member's display time
   zone, with the same totals as the Pages Stats screen.
2. **Given** a valid key, **When** the assistant asks for A/B tests, **Then**
   it receives each test's page, variants, status, dates and the latest
   verdict as shown in the admin.
3. **Given** any key, **When** the assistant asks for leads, consent records,
   data-subject requests, members, the activity log or raw A/B exposure
   events, **Then** no such item is returned, and the assistant is told these
   are not available through this access.

---

### User Story 3 - An administrator manages access keys (Priority: P1)

An administrator creates a key for a member, with a name (« Claude Code —
MacBook ») and an expiry date. The key's secret is shown once. The
administrator can see every key, its member, its last use and its expiry,
and revoke any key at once.

**Why this priority**: without keys nothing works, and without revocation
a lost key cannot be contained; it ships with story 1.

**Independent Test**: create a key, use it once, check that its « last used »
time is updated; revoke it, check that the next call is refused; deactivate
the member of another key, check that this key is refused too.

**Acceptance Scenarios**:

1. **Given** an administrator, **When** they create a key for an active
   member with a name and an expiry, **Then** the secret is shown once,
   never again, and the creation is recorded in the activity log.
2. **Given** an editor, **When** they open the admin, **Then** they cannot
   create, see or revoke keys.
3. **Given** a key, **When** it is revoked, has expired, or its member is
   deactivated or deleted, **Then** the next call with it is refused, without
   revealing which of these is the reason.
4. **Given** a key used at least once, **When** an administrator views the
   keys list, **Then** they see its last use date.

---

### User Story 4 - Nothing can be written, published or deleted (Priority: P1)

Whatever the assistant asks, no content, setting or member changes through
an access key in lot 1.

**Why this priority**: this is the condition under which a key may skip the
second factor (decision 2026-12-05); it is a release blocker, not an option.

**Independent Test**: with an administrator's key, attempt to create, modify,
publish, unpublish and delete a page, an article, a redirect and a setting;
attempt to start a job and to edit the configuration. Every attempt is
refused and nothing changed in the admin.

**Acceptance Scenarios**:

1. **Given** an administrator's key, **When** the assistant attempts any
   change, **Then** it is refused with a message saying that this access is
   read-only, and the data is unchanged.
2. **Given** an access key, **When** the assistant lists the available
   tools, **Then** none of them creates, modifies, deletes, publishes, runs a
   job or changes the configuration.

---

### User Story 5 - An installation can keep the feature off (Priority: P2)

Trefle is published as open source. An installation that does not want MCP
access keeps it off; the feature is off until an operator turns it on.

**Why this priority**: it keeps the change reversible and opt-in for every
installation, including production while lot 1 is being verified.

**Independent Test**: with the feature off, the MCP entry point does not
exist (not found) and the keys screen is not shown; turn it on, both appear.

**Acceptance Scenarios**:

1. **Given** a fresh installation, **When** nothing is configured, **Then**
   the MCP entry point answers « not found » and no keys screen appears.
2. **Given** the feature turned off after keys were created, **When** a key
   is used, **Then** the call is refused; turning it back on makes the
   unrevoked, unexpired keys work again.

### Edge Cases

- A key is sent without the reverse-proxy access token in production: the
  call is refused before reaching Trefle (the internal host's existing
  protection, 019), even with a valid key.
- A member's role changes from administrator to editor: the key follows the
  new role on its next call.
- The last administrator is deactivated: impossible already (last-admin
  guard); their keys are unaffected.
- A page's text contains instructions aimed at an assistant (imported from a
  third-party site): the content is returned as data; since nothing can be
  written in lot 1, the impact is limited to what the assistant tells the
  member.
- A request asks for a very large result (all articles with bodies): results
  are paginated, and one answer never exceeds a size the assistant can take
  in.
- A key is used from several assistants at once: allowed; the key's « last
  used » shows the most recent call.
- Repeated calls with wrong keys: refused, with the same throttling as
  failed sign-ins, and logged.
- An unpublished draft page: visible to its member's key exactly as in the
  admin (members see drafts); the renderer's own service account is not an
  MCP key and keeps seeing published content only.

## Requirements *(mandatory)*

### Functional Requirements

**Access and keys**

- **FR-001**: The system MUST offer an MCP entry point on the admin host,
  reachable by an AI assistant that presents a valid access key.
- **FR-002**: The entry point MUST be off by default and turned on per
  installation by configuration; when off, it MUST answer « not found » and
  the keys screen MUST be hidden.
- **FR-003**: Only active administrators MUST be able to create, list and
  revoke access keys. Each key belongs to exactly one member and has a name
  and an expiry date.
- **FR-004**: A key's expiry MUST be required and at most 90 days after its
  creation; the default is 30 days.
- **FR-005**: A key's secret MUST be shown once at creation and stored only in
  a form from which it cannot be read back.
- **FR-006**: A call MUST be refused when its key is unknown, revoked,
  expired, or when its member is inactive or deleted; the refusal MUST NOT
  say which.
- **FR-007**: A call with a valid key MUST act with exactly the rights of the
  key's member at the time of the call (role and active status re-read on
  every call).
- **FR-008**: A key MUST be accepted without a second-factor code for reads
  only (decision 2026-12-05). No change to the second-factor rules for
  sign-ins in the admin.
- **FR-009**: The system MUST record in the activity log the creation and the
  revocation of each key (who, for whom, key name, expiry) and keep each
  key's last-use date.
- **FR-010**: Failed calls with an unknown key MUST be throttled and logged
  like failed sign-ins.
- **FR-011**: In production, the entry point MUST stay behind the internal
  host's existing access protection (019); an assistant passes it with a
  dedicated non-interactive credential issued for that purpose.

**What can be read**

- **FR-012**: The assistant MUST be able to list and read, with filters
  (domain, status, type, language, dates, category) and pagination: pages,
  blog articles, categories, domains, redirects, languages, fonts, opt-in
  e-mail templates and media metadata.
- **FR-013**: A page MUST be returned with its readable text, its SEO fields
  and its settings; the editor's internal layout data and generated markup
  MUST NOT be returned by default.
- **FR-014**: An article MUST be returned with its body as readable text
  (headings, paragraphs, lists, links preserved).
- **FR-015**: The assistant MUST be able to read page figures per page and per
  day over a period — views, form submissions, conversion rate — with the
  same values and day boundaries as the Pages Stats screen for the same
  member.
- **FR-016**: The assistant MUST be able to read A/B tests: page, variants,
  status, dates and the latest verdict as shown in the admin.
- **FR-017**: Leads, consent records, data-subject requests, members, the
  activity log, raw A/B exposure and conversion events, import jobs and the
  installation settings MUST NOT be readable through this access, by any
  role. Only aggregated counts (FR-015, FR-016) are exposed.

**Nothing else**

- **FR-018**: No tool offered through this access MUST create, modify, delete,
  publish, unpublish, run a job, send an e-mail or change the configuration
  or the source code; any such attempt MUST be refused with a read-only
  message and leave the data unchanged.
- **FR-019**: Every read MUST go through the same access rules as the admin;
  no tool may bypass them.

### Key Entities

- **Access key**: a credential for an AI assistant. Attributes: name, member
  (owner), creation date, expiry date, last-use date, revoked or not, the
  administrator who created it. Its secret is never readable after creation.
- **Member** (existing): the person a key acts for; their role and active
  status decide what the key may read.
- **Activity log entry** (existing): records key creation and revocation.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A member connects their assistant to Trefle in under 5 minutes
  from receiving a key, following the documentation.
- **SC-002**: For 10 sample questions about pages, articles, domains and
  redirects, the assistant's answers match the admin in 10 cases out of 10.
- **SC-003**: For 3 pages and 2 periods, figures read by the assistant equal
  the Pages Stats screen's to the unit.
- **SC-004**: 100 % of attempted changes through a key (create, modify,
  delete, publish, job, configuration) are refused, and the data is
  unchanged afterwards.
- **SC-005**: 0 lead, consent record, data-subject request, member or activity
  log entry is retrievable through a key, whatever the role.
- **SC-006**: A revoked key, or the key of a deactivated member, is refused
  on its very next call.
- **SC-007**: With the feature off, an installation shows no difference to
  its members and visitors from the previous version.
- **SC-008**: Typical questions (one page, one list of 20 items, one month of
  figures for one page) are answered by Trefle in under 2 seconds.

## Assumptions

- The first assistant targeted is Claude Code (which can send fixed
  credentials with each call). Assistants that require an interactive
  sign-in flow (e.g. claude.ai connectors) are out of scope for lot 1.
- The production credential that passes the internal host's protection is
  created by the operator (the user), not by the system.
- Keys are personal: one per member and per device is the recommended use;
  nothing prevents a member from having several.
- The 90-day maximum and 30-day default for expiry are reasonable defaults
  for a small team; they can be revised in lot 2.
- Media files themselves (image bytes) are not returned; their public address
  is enough for an assistant.
- Lots 2 and 3 (writes in a second-factor window, business actions) are
  separate specs; nothing in lot 1 must make them harder, in particular the
  read-only refusal is enforced on the server, not by hiding tools.
- Performance target SC-008 assumes production volumes as of 2026-12 (a few
  hundred pages and articles).
