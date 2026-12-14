# Contract: a capture session

How Claude takes or refreshes screenshots in production (FR-008 to FR-011,
FR-016 to FR-018). The same steps apply to every session.

## Before

1. The owner logs in to the production admin in Chrome (Cloudflare Access,
   then the second factor). Claude never types a password, code or token.
2. The owner's admin is switched to English (Account → admin language), by
   the owner or with their approval.
3. Claude opens its own tab, in a window of the same size as the previous
   session's (so retaken images keep their framing), and opens the first
   screen of the shot list.

## For each entry of the shot list

1. Open the screen; check it shows what the entry says (« Shows »). If the
   screen has moved or no longer exists, **stop and report** rather than
   capture something else.
2. If the entry lists « Mask: in-page », run the masking script in the tab
   (text nodes only: e-mails, names, IPs → neutral values). Check visually
   that nothing real is left.
3. Capture (still) or record (animation: one frame per action, a screenshot
   right after starting and right before stopping; export without overlays).
4. Only on page id 65 (« Documentation demo », checked in the tab title) may
   Claude type, drag or save. Never publish it, never give it a domain.
5. Process the file with `scripts/docs-images.mjs` (blur, crop, size).
6. Look at the output (every frame of an animation) for any e-mail,
   name, IP address, key, token or code. If one is found, redo the entry.
7. Update « Taken » in the shot list.

## After

1. Reload the admin tab (drops any in-page masking), close Claude's tabs.
2. The owner switches their admin back to French if they want.
3. `npm run docs:check` passes; the pull request body lists the entries taken
   and confirms the review of each image.
4. The activity log of the session shows no change other than edits of
   page 65 and the language switch (SC-004); Claude reads the activity log
   list (not its details) to confirm.

## Never

- Capture or record leads, consent records, data-subject requests, members
  or the activity log as an animation (stills only, masked).
- Click publish, apply, discard, delete, invite, or save anywhere but page 65.
- Commit a raw capture.
