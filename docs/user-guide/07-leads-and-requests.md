# 7. Leads and data-subject requests

[Version française](07-leads-and-requests.fr.md) · [All chapters](README.md)

**Who**: editors read leads and handle requests; only administrators correct
a lead or erase someone's data.

A **lead** is a person who submitted the form of a subscription page. Trefle
keeps, for each one, the proof of their consent, and gives you the tools to
answer their GDPR rights.

## What the visitor sees

The form checks what the visitor typed before anything is recorded. Here an
e-mail address without « @ » is sent: the page comes back with « Adresse email
invalide. » (*Invalid e-mail address.*) under the field, in the page's
language. What the visitor typed is kept, but the consent box must be ticked
again. No lead is created until the form is valid.

![A visitor fills in a landing page's form with an e-mail address without « @ », sends it, and the page comes back with an error message under the e-mail field](images/07-leads-form-error.webp)

## See and filter leads

![The Leads list with export buttons, period filter and columns](images/07-leads-list.webp)

**Leads → Leads** lists every lead, newest first: **Email**, **Page**,
**Language**, **Consent Status** (**Consented** or **Withdrawn**), **Opt In
Confirmed At**, **Is Duplicate**, **Submitted At**.

- **Search** by e-mail address or domain.
- **Choose a period** filters on the **Submission** date or the **Opt-in
  confirmation** date.
- **Columns** and **Filters** (top right) show more fields or filter on any
  of them (page, language, consent status…).

## Export leads

Above the list, **Export:** offers **Consented leads (CSV)** (the usual
choice: people who withdrew their consent are left out) and **All leads
(CSV)**. The file opens in a new tab.

## Double opt-in

A subscription page can send an e-mail asking the person to confirm their
address. The click on its link records the confirmation (**Opt In Confirmed
At**).

1. In **Contents → Conf. emails**, create the e-mail: **Subject**, **Body**
   (it must contain `{{confirmUrl}}`, replaced by the person's own link) and
   **Language**.
2. In the page, choose it as **Opt In Email**. The e-mail must be in the
   page's language.

## Be told of new leads

In **Settings → Default**, tab **General**: tick **Notify on every new
lead** and fill **Addresses to notify**. The same tab sets **Lead retention
(months)**: older leads are erased automatically (24 months by default).

## Consent records

**Leads → Consent records** keeps, for every lead, the exact consent text and
its version, the date, the IP address and browser, and the page seen. They
cannot be edited: they are your proof.

People withdraw their consent with the unsubscribe link of every e-mail or
of the confirmation page; their lead then shows **Withdrawn**.

## Answer a data-subject request

![The Data-subject requests screen with the requester's e-mail box and the export and erase buttons](images/07-leads-requests.webp)

When someone asks to see, correct or delete their data:

1. **Record the request.** In **Leads → Data-subject requests**, click
   **Create New**: **Email**, **Type** (**Access**, **Erasure**,
   **Rectification**, **Portability**), **Status** (**Received**),
   **Received At**. Keep **Notes** free of personal data. Click **Save**.
2. **Act**, from the box above the list of requests: type the **requester's
   email**, then
   - **Access / portability export**: opens a file with all their data, to
     send them;
   - **Erase (Administrator)**: erases all their data, after two
     confirmations. It cannot be undone; leads are anonymised, so figures
     stay right.
   - **Rectification**: an administrator opens the lead and corrects it.
3. **Close the request**: set **Status** to **Completed** and fill
   **Completed At**.

## Going further

- [Chapter 8: cookie banner, consent and Google Tag Manager](08-consent-and-tagging.md)
- [Legal templates (GDPR records)](../README.md#legal-templates)
