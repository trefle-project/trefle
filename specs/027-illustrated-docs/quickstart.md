# Quickstart: validating the illustrated documentation

## Automated

```bash
cd ~/Claude_projects/trefle && npm run docs:check
```

Expected: `docs:check: OK (N stills, M animations, X MB)`. Any listed problem
blocks the merge.

## Manual review of a pull request

1. **Rendering**: open the PR's files on the code host (rich view). Every
   image shows; every animation plays and loops; captions sit under images.
2. **Personal data** (SC-003): look at every new or changed image at full
   size, and every animation from start to end: no e-mail address, person's
   name, IP address, key, token or code.
3. **Language** (FR-005): every screenshot shows the admin in English; in the
   French chapter each label reads **Libellé** (*English label*), and the
   French label matches the French admin (local stack or production after
   PR #173).
4. **Text without images** (FR-006): read one chapter with images hidden (or
   their alt text only); every step still makes sense.
5. **No real domain in text** (FR-013): `docs:check` covers it; a glance at
   captions confirms « your domain » or `example.com`.

## End-to-end scenarios

### S1 — A newcomer publishes a page (US1, SC-001)

A person who has not used Trefle gets an editor invitation on a test domain
and follows chapters 01 to 05 only. Pass: the page is published in under
30 minutes without asking for help; note every step where the screen did not
match the image.

### S2 — README tour (US2, SC-006)

Show the top of the README (on the code host) to someone who does not know
Trefle. Pass: they can say what it does and find the user guide.

### S3 — Refresh one chapter (US4, SC-005)

After a release, ask Claude to refresh chapter 04. Pass: only images whose
screen changed are replaced, names and sizes stay the same, `docs:check`
passes, the owner spends under 15 minutes (login + review).

### S4 — Production untouched (SC-004)

After a capture session, check what changed since the session started: the
**Activity log** in the admin (security events only: logins, 2FA, AI access
windows), then each collection's last changes (`updatedAt`). Pass: the only
content changes are saves of « Documentation demo » and the owner's language
switch (running A/B tests are also updated every hour by the analysis task);
page 65 is still a draft with no domain.

### S5 — Public export (FR-015)

After merge and release, run the public sync:

```bash
cd ~/Claude_projects/trefle-public-kit && ./sync.sh <tag>
```

Pass: the kit's check passes; the guide and images are in the exported tree.
