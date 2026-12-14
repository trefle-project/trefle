# 3. Create a page

[Version française](03-creating-a-page.fr.md) · [All chapters](README.md)

**Who**: editors and administrators.
**Before you start**: nothing. A page can be created without a domain and
attached to one later ([chapter 5](05-publishing.md)).

## The three page types

| Type | What it is for | To publish it |
|---|---|---|
| **Subscription (lead form)** | A landing page that collects e-mail addresses (leads) with consent | A form with exactly one **Email** field |
| **Free (no form)** | Any page without a form: home page, presentation, about… | Nothing more |
| **Confirmation (after submission)** | The page a visitor sees after submitting a subscription page's form | Nothing more; then choose it as the **Confirmation Page** of a subscription page |

The type is internal: visitors never see it. It decides the starting
template and what is checked before publishing.

## Create a page from a template

![The New page window: starting point, title, page type, template, language, domain and path](images/03-creating-a-page-wizard.webp)

1. In **Contents → Pages**, click **Create New**. The **New page** window
   opens.
2. **Starting point**: keep **Template**.
3. **Title**: the page's name in the admin (visitors see the SEO title, set
   later in the page).
4. **Page type** and **Template**: the template follows the type
   (**Subscription page (default)**, **Free page (default)**,
   **Confirmation page (default)**).
5. **Language**: the page's language. It decides the language of the lead
   form's built-in texts and under which language leads are recorded.
6. **Domain (optional)** and **Path (optional, e.g. /promo-x)**: you can set
   them now or when publishing. The path is available once a domain is
   chosen; Trefle warns you if that address is already used.
7. Click **Continue**. The page opens in the editor, filled with the
   template, as a **Draft**.
8. Click **Save** to keep it.

Nothing is visible to visitors as long as the page is a draft.

## Create a page from an existing web page

Trefle can turn an existing page into editable blocks. The conversion uses an
AI model and costs a little: the window shows the **budget left** for the
month.

1. In **New page**, choose **Import from a web page**.
2. Paste the **Address of the page to import**. If the page cannot be reached
   by Trefle (behind a login, or blocking robots), save it from your browser
   (« Web page, complete », or `.mhtml`) and use **Already have the page
   saved?** to upload the file (25 MB at most).
3. Fill in **Title**, **Page type**, **Language**, and optionally the domain
   and path, then click **Import**.
4. After about a minute, a draft opens. Texts are kept as they were; images
   are added to **Media**; the source page's form becomes the lead form.
   Check every block before publishing.

The import never changes or publishes an existing page. **Imports → Pages
Import** lists past imports and the month's spending.

## Create pages from a Penpot design

A whole design made in Penpot can become a set of draft pages, one per
board, for a domain: see [Importing a Penpot site](../penpot-import.md).

## Going further

- [Chapter 4: edit a page in the visual editor](04-editing-a-page.md)
- [Chapter 5: publish a page](05-publishing.md)
