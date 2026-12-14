# 5. Publier une page et la vérifier en ligne

[English version](05-publishing.md) · [Tous les chapitres](README.fr.md)

**Qui** : éditeurs et administrateurs.
**Avant de commencer** : une page ([chapitre 3](03-creating-a-page.fr.md)) et
un domaine ([chapitre 2](02-domains.fr.md)).

## Pages d'inscription : configurer d'abord le formulaire

Une page créée depuis le modèle d'inscription contient le bloc du formulaire,
mais pas encore de champs. Sous l'éditeur, dans **Formulaire** (*Form*) :

1. Sous **Champs** (*Fields*), cliquez sur **Ajouter Field** (*Add Field*).
   **Nom** (*Name*) : `email`, **Libellé** (*Label*) : le texte que voient
   les visiteurs (par exemple « Votre e-mail »), **Type** : `email`, cochez
   **Obligatoire** (*Required*). Ajoutez les autres champs de la même façon
   (prénom, téléphone…) ; le formulaire doit avoir exactement un champ de
   type `email`.
2. **Message de succès** (*Success Message*) : le texte affiché quand un
   visiteur a envoyé le formulaire (si aucune **Page de confirmation** n'est
   choisie).
3. **Finalité du consentement** (*Consent Purpose Text*) : déjà rempli depuis
   les réglages ; adaptez-le si besoin.
4. Laissez vides **URL de la politique de confidentialité** et **Version de
   la politique de confidentialité** : le lien du consentement mène alors à
   la politique de confidentialité du domaine.

## Publier

![La barre latérale de la page : domaine, chemin, statut, type de page, langue, page de confirmation, e-mail d'opt-in et lien public](images/05-publishing-sidebar.webp)

1. Dans **Contenus → Pages** (*Contents → Pages*), ouvrez votre page.
2. Dans la colonne de droite, choisissez le **Domaine** (*Domain*).
3. Tapez le **Chemin** (*Path*) : il commence par une barre oblique et est
   unique sur le domaine, par exemple `/` pour l'accueil ou `/offre`. Si
   l'adresse est déjà prise, Trefle vous indique quelle page l'utilise.
4. Passez le **Statut** (*Status*) à **Publiée** (*Published*).
5. Cliquez sur **Sauvegarder** (*Save*).

Trefle vérifie la page avant de la publier. Une page **Inscription** doit
avoir son bloc formulaire, exactement un champ de type `email`, un **Message
de succès** et une **Finalité du consentement** ; s'il manque quelque chose,
l'enregistrement est refusé avec un message qui dit quoi corriger.

## La vérifier en ligne

Une fois publiée, le champ **Lien public** (*Public link*) de la colonne de
droite affiche l'adresse de la page. Ouvrez-la : la page est en ligne en une
dizaine de secondes.

Vérifiez aussi la page sur un téléphone et, pour une page d'inscription,
envoyez le formulaire une fois avec votre propre adresse : le lead apparaît
dans **Leads → Leads** ([chapitre 7](07-leads-and-requests.fr.md)).

## Modifier une page publiée

Modifiez-la et cliquez sur **Sauvegarder** (*Save*) : sauvegarder une page
publiée met à jour la page en ligne aussitôt, sans autre étape. Les visiteurs
voient le changement en une dizaine de secondes.

Pour préparer de gros changements sans les montrer à moitié faits, dupliquez
la page (menu **⋮**, en haut à droite), travaillez sur la copie en brouillon,
puis publiez-la à la même adresse une fois l'ancienne dépubliée.

## Dépublier

Repassez le **Statut** (*Status*) à **Brouillon** (*Draft*) et cliquez sur
**Sauvegarder** (*Save*). L'adresse répond « page introuvable » (ou affiche la
page du **Chemin de la page introuvable** du domaine) en quelques secondes.

## Ce que voient les visiteurs

| Statut de la page | À son adresse |
|---|---|
| Brouillon | « Page introuvable » (ou la page de secours du domaine) |
| Publiée | La page, telle qu'enregistrée en dernier |

Chaque domaine sert aussi une politique de confidentialité (`/privacy`) et
des mentions légales (`/legal-notice`), construites à partir des réglages
([chapitre 8](08-consent-and-tagging.fr.md)).

## Pour aller plus loin

- [Chapitre 6 : images et médias](06-media.fr.md)
- [Chapitre 9 : tester deux versions d'une page](09-ab-tests.fr.md)
