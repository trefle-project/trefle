# 2. Add and set up a domain

[Version française](02-domains.fr.md) · [All chapters](README.md)

**Who**: administrators.
**Before you start**: the domain's DNS points to your Trefle installation.
That part is technical and done once per domain: see
[Adding a web domain](../../infra/deploy/README.md#step-4--adding-a-web-domain)
in the production runbook.

In Trefle, a **domain** is an address visitors type, such as `example.com`
or `www.example.com`. All domains share one workspace: pages, media and
members are common; a domain only decides **where** a page is shown. The
bare domain and its `www` form are two separate domains.

## Add a domain

![The Domains list with host name, Is Active, Label and Legal pages columns](images/02-domains-list.webp)

1. In **Contents → Domains**, click **Create New**.
2. **Hostname**: the bare address, lowercase, without `https://` or a path,
   for example `promo.example.com`.
3. Keep **Is Active** checked. An inactive domain answers « page not found »
   on every address.
4. **Label** (optional): the name shown in the admin.
5. **Default Language** (optional): the language proposed for new pages of
   this domain.
6. Click **Save**. The domain answers within a few seconds.

## The other settings

![A domain's settings: host name, Is Active, label, default language, sender name and e-mail](images/02-domains-edit.webp)

| Setting | What it does |
|---|---|
| **Sender Name**, **Sender Email** | The sender of this domain's double opt-in e-mails. Leave empty until the domain is set up with the e-mail provider: Trefle then uses the platform's sender. |
| **Branding** | **Favicon URL**, **Default OG Image** (the picture shown when a page is shared on social networks), **Theme Tokens** (advanced). |
| **Not Found Page Path** | The path of a published page of this domain, shown instead of « page not found » for any unknown address (and for the home page if no page has the path `/`). Recommended. |
| **GTM Container Id** | Your Google Tag Manager container (`GTM-…`); empty means no Tag Manager on this domain. See [chapter 8](08-consent-and-tagging.md). |
| **Consent Banner Enabled** | Shows the cookie banner on this domain. Keep it on if the pages use anything that needs consent. |
| **Domain fonts** | Google Fonts usable on every page of this domain. Trefle downloads them once and serves them itself: pages make no request to Google. |
| **Domain owner** and legal fields | Who publishes the site and controls the leads' data. They fill the domain's privacy policy and legal notice. A message tells you when something is missing. |
| **Blog** | Turns on a blog for this domain ([chapter 10](10-blog.md)). |

**Import a Penpot site** (top of the page, once the domain is saved) creates draft pages for this
domain from a Penpot design: see [Importing a Penpot site](../penpot-import.md).

## What visitors see

Nothing until a page is published on the domain
([chapter 5](05-publishing.md)). Once one is, `https://your-domain/your-path` shows
it. With a **Not Found Page Path**, unknown addresses show that page.

## Going further

- [Chapter 3: create a page](03-creating-a-page.md)
- [Production runbook: adding and removing a domain](../../infra/deploy/README.md#step-4--adding-a-web-domain)
