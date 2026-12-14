# 8. Cookie banner, consent and legal pages

[Version française](08-consent-and-tagging.fr.md) · [All chapters](README.md)

**Who**: administrators. Editors can read the settings but not change them.

Each domain can load a Google Tag Manager container. Trefle then shows a
cookie banner, and tags only run once the visitor accepts. Trefle also builds
each domain's privacy policy and legal notice from information you fill in
once.

## Turn on Google Tag Manager for a domain

Each domain has its own Tag Manager container: set it in the domain, not in
the pages.

![A domain is opened from Contents → Domains, and a Tag Manager container id is typed in its GTM Container Id field, above Consent Banner Enabled](images/08-consent-gtm-domain.webp)

In **Contents → Domains**, open the domain:

- **GTM Container Id**: the container id from Google Tag Manager, such as
  `GTM-ABC1234`. Leave it empty if you load no tags.
- **Consent Banner Enabled** (ticked by default): shows the cookie banner on
  the domain's pages. This setting is separate from the container id.

Click **Save**. The change applies to the site straight away.

Trefle uses **Google Consent Mode**. Until the visitor clicks **Accept**,
Google is told that consent is *denied* for measurement and advertising.
Configure your tags in Tag Manager to respect this. After a click on
**Accept** or **Reject**, the choice is kept for six months. The **Manage
cookies** button stays on the page so the visitor can change their mind.

## Translate the banner

![The Consents default tab: default consent text and the cookie banner's French row](images/08-consent-banner.webp)

Go to **Settings → Default**, tab **Consents default**, list **Cookie
banner**. Add one row per language with **Language**, **Title**, **Text**,
**“Accept” button**, **“Reject” button** and **“Manage cookies” button**.

A French row is required. A page whose language has no row shows the French
banner.

The same tab holds the **Default consent text of the forms**, the sentence
shown next to the checkbox of subscription forms (see
[chapter 7](07-leads-and-requests.md)).

## Custom code and consent

An administrator can add a **Custom code** block to a page, for example a
chat widget or a tracking pixel. Each block has a setting:

- **Needs cookie consent**: the code runs only after **Accept** on the
  banner. Use it for anything that sets tracking cookies.
- **Essential**: the code always runs. Keep it for widgets with no tracking
  cookie.

Editors can see these blocks but can't add or change them.

## Legal pages

Every domain serves a **privacy policy** at `/privacy` and a **legal
notice** at `/legal-notice`, in the language of the page that links to them.
Trefle builds them from three sources:

1. **Settings → Default**, tab **Legal entities**: the **Operator of the
   installation** (the company that provides and hosts the sites) and its
   **Processors** (name, role, location, safeguards for transfers outside
   the EU; tick **Host of the sites** on the host).
2. **Settings → Default**, tab **Legal texts**: the template of the two
   texts, one row per language. Variables such as `{{owner.name}}` or
   `{{suppliers}}` are replaced by the values above. The field's help text
   lists every variable. A paragraph whose variable is empty is left out.
3. The domain itself, in **Contents → Domains**: **Domain owner** (who
   publishes the site and controls the leads' data), and optionally
   **Domain-specific paragraphs**. If the owner already publishes their own
   texts elsewhere, fill **Own privacy policy (address)** or **Own legal
   notice (address)**. Links then lead there.

The **Legal pages** column of the domain list, and a box at the top of each
domain, tell you what is still missing.

The templates are a starting point and are not legal advice. Have them
reviewed.

**Contents → Legal Pages** is a read-only archive of every version that was
published. A consent record points to the version the person saw.

## Audience measurement page

Every domain also serves `/audience-measurement`, a page that explains A/B
tests and their measurement (see [chapter 9](09-ab-tests.md)). Nothing needs to be filled in.
The page is not indexed by search engines, and it shows no banner or tags.

## Going further

- [Chapter 7: leads and data-subject requests](07-leads-and-requests.md)
- [Legal templates (GDPR records)](../README.md#legal-templates)
