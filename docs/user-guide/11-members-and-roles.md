# 11. Members and roles

[Version française](11-members-and-roles.fr.md) · [All chapters](README.md)

**Who**: administrators. Every member can change their own name, avatar,
time zone and admin language from their account page.

## Roles

| Role | Can |
|---|---|
| **Editor** | create and edit pages, articles, media and A/B tests; read leads; record and handle data-subject requests |
| **Administrator** | everything an editor can, plus: domains, members, settings, custom code, correcting a lead and erasing a person's data |

## Add a member

![The Users list with name, e-mail, role, Is Active and invitation status](images/11-members-list.webp)

1. **Settings → Users → Create New**.
2. Fill **Email**, **Role** and, if you want, **Name**.
3. Type any temporary password in **New Password** and **Confirm Password**
   (the form requires one). Do not send it to the member: the invitation lets
   them choose their own, and the temporary one is never needed.
4. Click **Save**. Trefle sends the invitation e-mail with a link to set a
   password. **Invitation Status** shows **Invited (password not set)** until
   the first sign-in, then **Active**.

The new member then follows [chapter 1](01-getting-started.md).

The admin may sit behind an access check that sends a one-time code by
e-mail. In that case, a banner at the top of the admin names the new address
until the person who runs the installation adds it to the access list.
Until then, the new member gets no code.

## Remove a member's access

Open the member and untick **Is Active**, then click **Save**. Access stops
at once, and any AI assistant write window of theirs closes. A banner then
names the address to remove from the access list.

Deleting a member also revokes their AI access keys. Trefle refuses to
deactivate, demote or delete the last active administrator.

## Reset a member's second factor

If a member lost their phone and their backup key, open their member page and
click **Reset two-factor authentication**, then confirm. At their next
sign-in, they set up their authenticator app again.

After too many wrong codes, an account is locked for a few minutes. An
administrator can unlock it at once with **Force Unlock** on the member's
page.

## AI budget

**Monthly AI budget (€)** limits what the member can spend on AI page
imports (see [chapter 3](03-creating-a-page.md)). Leave it empty to use the
default from the settings; `0` turns imports off for this member.

## Going further

- [Chapter 1: getting started](01-getting-started.md)
- [Chapter 12: AI assistant keys](12-ai-assistant.md)
