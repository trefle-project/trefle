# 5. Publish a page and check it online

[Version française](05-publishing.fr.md) · [All chapters](README.md)

**Who**: editors and administrators.
**Before you start**: a page ([chapter 3](03-creating-a-page.md)) and a
domain ([chapter 2](02-domains.md)).

## Subscription pages: set up the form first

A page created from the subscription template has a form block in the page
but no form fields yet. Below the editor, in **Form**:

1. Under **Fields**, click **Add Field**. **Name**: `email`, **Label**: the
   text visitors see (for example « Your e-mail »), **Type**: `email`, check
   **Required**. Add other fields the same way (first name, phone…); the form
   needs exactly one field of type `email`.
2. **Success Message**: the text shown after a visitor sends the form (when
   no **Confirmation Page** is chosen).
3. **Consent Purpose Text**: already filled from the settings; adapt it if
   needed.
4. Leave **Privacy Notice URL** and **Privacy Notice Version** empty: the
   consent link then leads to the domain's privacy policy.

## Publish

![The page sidebar: Domain, Path, Status, Page Type, Language, Confirmation Page, Opt In Email and Public link](images/05-publishing-sidebar.webp)

1. In **Contents → Pages**, open your page.
2. In the right-hand column, choose the **Domain**.
3. Type the **Path**: it starts with a slash and is unique on the domain,
   for example `/` for the home page or `/offer`. If the address is already
   taken, Trefle tells you which page uses it.
4. Set **Status** to **Published**.
5. Click **Save**.

Trefle checks the page before publishing it. A **Subscription** page needs
its form block, exactly one field of type `email`, a **Success Message** and
a **Consent Purpose Text**; if something is missing, the save is refused with
a message saying what to fix.

## Check it online

Once published, the **Public link** field in the right-hand column shows the
page's address. Open it: the page is online within about 10 seconds.

Check the page on a phone too, and, for a subscription page, send the form
once with your own address: the lead appears in **Leads → Leads**
([chapter 7](07-leads-and-requests.md)).

## Change a published page

Edit it and click **Save**: saving a published page updates the live page at
once, with no extra step. Visitors see the change within about 10 seconds.

To prepare big changes without showing them half-done, duplicate the page
(**⋮** menu, top right), work on the copy as a draft, then publish it at the
same address once the old one is unpublished.

## Unpublish

Set **Status** back to **Draft** and click **Save**. The address answers
« page not found » (or the domain's **Not Found Page Path** page) within
seconds.

## What visitors see

| Page status | At its address |
|---|---|
| Draft | « Page not found » (or the domain's fallback page) |
| Published | The page, as last saved |

Every domain also serves a privacy policy (`/privacy`) and a legal notice
(`/legal-notice`), built from the settings ([chapter 8](08-consent-and-tagging.md)).

## Going further

- [Chapter 6: images and media](06-media.md)
- [Chapter 9: test two versions of a page](09-ab-tests.md)
