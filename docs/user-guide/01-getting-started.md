# 1. Getting started

[Version française](01-getting-started.fr.md) · [All chapters](README.md)

**Who**: every member.
**Before you start**: an administrator has added you as a member
([chapter 11](11-members-and-roles.md)); you have a smartphone with an authenticator app
(Google Authenticator, Microsoft Authenticator, 1Password, Bitwarden…).

## 1. Set your password

When an administrator adds you, Trefle sends you an e-mail with a link to set
your password. Open the link, type a new password twice and confirm.

The link is valid for a limited time. If it has expired, ask an
administrator to send a new one, or use **Forgot password?** on the sign-in
page.

## 2. Open the admin

Open the admin address your administrator gave you (it looks like
`https://admin.example.com/admin`).

1. **Access check.** The installation may first ask for your e-mail address
   and send you a one-time code by e-mail. Type the code. This step is asked
   about once a day per browser.
2. **Sign in.** Type your **Email** and **Password**, then click **Login**.

## 3. Set up your second factor (first sign-in only)

At your first sign-in, Trefle asks you to set up two-factor authentication.

1. Open your authenticator app and scan the QR code shown on screen (or use
   **Add code manually**).
2. Type the 6-digit code the app shows.
3. **Save the key shown under the QR code** in your team's password manager.
   It is your backup if you lose your phone. If you ever use it, set up your
   second factor again afterwards: the old key stops working.

From then on, every sign-in asks for your password, then a code from the app
(**Verification**). An admin session lasts up to 8 hours.

Lost your phone and the key? An administrator can reset your second factor
from your member page ([chapter 11](11-members-and-roles.md)); you then set it up again at
your next sign-in.

## 4. Find your way around

The menu on the left groups the admin by area:

| Group | What you find there |
|---|---|
| **Reports** | **Pages Stats** (views and submissions per page), **A/B experiments** |
| **Contents** | **Domains**, **Pages**, **Media**, **Conf. emails** (double opt-in e-mails), **Legal Pages**, **Fonts**, **Assistant changes** |
| **Blog** | **Articles**, **Categories**, **Redirects**, **WordPress imports** |
| **Imports** | **Pages Import** (from a web page), **Penpot Import** |
| **Leads** | **Leads**, **Consent records**, **Data-subject requests** |
| **Settings** | **Users** (members), **Activity log**, **Languages**, **Assistant access**, **AI access keys**, **Default** (the installation's settings) |

Some entries only appear to administrators, or when a feature is turned on.

## 5. Choose your admin language

![Account page, with the Admin language field set to English](images/01-getting-started-account.webp)

Each member chooses the language of their own admin; it changes nothing for
other members or for visitors.

1. Click your avatar or initials (top right), then **Account**.
2. In **Admin language**, choose **English** or **Français**. Leave it empty
   to use the installation's language (set in **Settings → Default**).
3. Click **Save**. The admin switches language.

![Admin language set to Français and saved: the account page and the menu switch to French](images/01-getting-started-language.webp)

On the same page you can also set your **Name**, an **Avatar** (a square
image) and your **Display time zone**: every date in the admin is shown in
that zone.

## Going further

- [Chapter 2: add and set up a domain](02-domains.md)
- [Chapter 3: create a page](03-creating-a-page.md)
