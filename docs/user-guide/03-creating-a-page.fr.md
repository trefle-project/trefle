# 3. Créer une page

[English version](03-creating-a-page.md) · [Tous les chapitres](README.fr.md)

**Qui** : éditeurs et administrateurs.
**Avant de commencer** : rien. Une page peut être créée sans domaine et
rattachée à un domaine plus tard ([chapitre 5](05-publishing.fr.md)).

## Les trois types de page

| Type | À quoi il sert | Pour le publier |
|---|---|---|
| **Inscription (formulaire lead)** (*Subscription (lead form)*) | Une page d'atterrissage qui recueille des adresses e-mail (leads) avec leur consentement | Un formulaire avec exactement un champ **E-mail** (*Email*) |
| **Libre (pas de formulaire)** (*Free (no form)*) | Toute page sans formulaire : accueil, présentation, à propos… | Rien de plus |
| **Confirmation (post-soumission)** (*Confirmation (after submission)*) | La page que voit un visiteur après avoir envoyé le formulaire d'une page d'inscription | Rien de plus ; choisissez-la ensuite comme **Page de confirmation** (*Confirmation Page*) d'une page d'inscription |

Le type est interne : les visiteurs ne le voient jamais. Il détermine le
modèle de départ et ce qui est vérifié avant la publication.

## Créer une page à partir d'un modèle

![La fenêtre Nouvelle page : point de départ, titre, type de page, modèle, langue, domaine et chemin](images/03-creating-a-page-wizard.webp)

1. Dans **Contenus → Pages** (*Contents → Pages*), cliquez sur **Créer un(e)
   nouveau ou nouvelle** (*Create New*). La fenêtre **Nouvelle page**
   (*New page*) s'ouvre.
2. **Point de départ** (*Starting point*) : gardez **Modèle** (*Template*).
3. **Titre** (*Title*) : le nom de la page dans l'admin (les visiteurs voient
   le titre SEO, réglé plus tard dans la page).
4. **Type de page** (*Page type*) et **Modèle** (*Template*) : le modèle suit
   le type (**Page d'inscription (par défaut)**, **Page libre (par défaut)**,
   **Page de confirmation (par défaut)** ; en anglais *Subscription page
   (default)*, *Free page (default)*, *Confirmation page (default)*).
5. **Langue** (*Language*) : la langue de la page. Elle détermine la langue
   des textes intégrés du formulaire et la langue sous laquelle les leads sont
   enregistrés.
6. **Domaine (facultatif)** (*Domain (optional)*) et **Chemin (facultatif,
   ex. /promo-x)** (*Path (optional, e.g. /promo-x)*) : vous pouvez les
   indiquer maintenant ou à la publication. Le chemin se remplit une fois un
   domaine choisi ; Trefle vous prévient si cette adresse est déjà prise.
7. Cliquez sur **Continuer** (*Continue*). La page s'ouvre dans l'éditeur,
   remplie avec le modèle, en **Brouillon** (*Draft*).
8. Cliquez sur **Sauvegarder** (*Save*) pour la garder.

Rien n'est visible des visiteurs tant que la page est un brouillon.

## Créer une page à partir d'une page web existante

Trefle peut transformer une page existante en blocs modifiables. La
conversion utilise un modèle d'IA et coûte un peu : la fenêtre affiche le
**budget restant** (*budget left*) du mois.

1. Dans **Nouvelle page**, choisissez **Importer depuis une page web**
   (*Import from a web page*).
2. Collez l'**Adresse de la page à importer** (*Address of the page to
   import*). Si Trefle ne peut pas atteindre la page (derrière une connexion,
   ou qui bloque les robots), enregistrez-la depuis votre navigateur (« Page
   web, complète », ou `.mhtml`) et utilisez **Vous avez déjà la page
   enregistrée ?** (*Already have the page saved?*) pour envoyer le fichier
   (25 Mo au plus).
3. Remplissez **Titre**, **Type de page**, **Langue**, et si vous voulez le
   domaine et le chemin, puis cliquez sur **Importer** (*Import*).
4. Au bout d'une minute environ, un brouillon s'ouvre. Les textes sont
   gardés tels quels ; les images sont ajoutées aux **Médias** (*Media*) ; le
   formulaire de la page d'origine devient le formulaire de leads. Vérifiez
   chaque bloc avant de publier.

L'import ne modifie ni ne publie jamais une page existante. **Imports →
Import de pages** (*Imports → Pages Import*) liste les imports passés et les
dépenses du mois.

## Créer des pages à partir d'une maquette Penpot

Une maquette entière faite dans Penpot peut devenir un ensemble de pages
brouillon, une par board, pour un domaine : voir
[Importer un site Penpot](../import-penpot.fr.md).

## Pour aller plus loin

- [Chapitre 4 : modifier une page dans l'éditeur visuel](04-editing-a-page.fr.md)
- [Chapitre 5 : publier une page](05-publishing.fr.md)
