# Contract: chapter template

Every chapter of `docs/user-guide/` follows this skeleton, in English
(`NN-slug.md`) and French (`NN-slug.fr.md`). Images are shared.

## English

```markdown
# 5. Publish a page

[Version française](05-publishing.fr.md) · [All chapters](README.md)

**Who**: editors and administrators.
**Before you start**: a page ([chapter 3](03-creating-a-page.md)) and a domain
([chapter 2](02-domains.md)).

## Steps

1. In **Pages**, open your page.
2. In the sidebar, choose the **Domain** and type the **Path**, for example
   `/offer`.

   ![The page sidebar with a domain and a path filled in](images/05-publishing-sidebar.webp)
   *The sidebar: domain, path and status.*

3. Set **Status** to **Published**, then click **Save**.

## What visitors see

The page is online at `https://your-domain/offer` within about 10 seconds.

## Going further

- [Custom code and direct HTML editing](../custom-code.md)
```

## French

```markdown
# 5. Publier une page

[English version](05-publishing.md) · [Tous les chapitres](README.fr.md)

**Qui** : éditeurs et administrateurs.
**Avant de commencer** : une page ([chapitre 3](03-creating-a-page.fr.md)) et
un domaine ([chapitre 2](02-domains.fr.md)).

## Étapes

1. Dans **Pages** (*Pages*), ouvrez votre page.
2. Dans la colonne de droite, choisissez le **Domaine** (*Domain*) et tapez le
   **Chemin** (*Path*), par exemple `/offre`.

   ![La colonne de droite de la page avec un domaine et un chemin remplis](images/05-publishing-sidebar.webp)
   *La colonne de droite : domaine, chemin et statut (admin en anglais).*

3. Passez le **Statut** (*Status*) à **Publiée** (*Published*), puis cliquez
   sur **Sauvegarder** (*Save*).

## Ce que voient les visiteurs

La page est en ligne à l'adresse `https://votre-domaine/offre` en une dizaine
de secondes.

## Pour aller plus loin

- [Code personnalisé et édition directe du HTML](../code-personnalise.fr.md)
```

## Rules

- Title: chapter number and the task in plain words.
- Each admin label in **bold**; in French, the French label then the English
  one in italics and brackets, once per label per step.
- An image comes right after the step it illustrates, indented under it, with
  alt text (what the image shows) and an italic caption line.
- No real domain name in text, alt text or captions: « your domain »,
  `example.com`, `votre-domaine`.
- « What visitors see » after any step that changes the live site.
- Links between chapters stay within the same language.
