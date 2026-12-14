# 2. Ajouter et régler un domaine

[English version](02-domains.md) · [Tous les chapitres](README.fr.md)

**Qui** : administrateurs.
**Avant de commencer** : le DNS du domaine pointe vers votre installation
Trefle. Cette partie est technique et se fait une fois par domaine : voir
[Ajout d'un domaine web](../../infra/deploy/README.fr.md#étape-4--ajout-dun-domaine-web)
dans le guide d'exploitation.

Dans Trefle, un **domaine** est une adresse que tapent les visiteurs, comme
`example.com` ou `www.example.com`. Tous les domaines partagent un même
espace : pages, médias et membres sont communs ; un domaine décide seulement
**où** une page s'affiche. Le domaine nu et sa forme `www` sont deux domaines
distincts.

## Ajouter un domaine

![La liste des domaines, avec les colonnes nom d'hôte, actif, libellé et pages légales](images/02-domains-list.webp)

1. Dans **Contenus → Domaines** (*Contents → Domains*), cliquez sur **Créer
   un(e) nouveau ou nouvelle** (*Create New*).
2. **Nom d'hôte** (*Hostname*) : l'adresse nue, en minuscules, sans
   `https://` ni chemin, par exemple `promo.example.com`.
3. Laissez **Actif** (*Is Active*) coché. Un domaine inactif répond « page
   introuvable » sur toutes ses adresses.
4. **Libellé** (*Label*, facultatif) : le nom affiché dans l'admin.
5. **Langue par défaut** (*Default Language*, facultatif) : la langue
   proposée pour les nouvelles pages de ce domaine.
6. Cliquez sur **Sauvegarder** (*Save*). Le domaine répond en quelques
   secondes.

## Les autres réglages

![Les réglages d'un domaine : nom d'hôte, actif, libellé, langue par défaut, nom et e-mail de l'expéditeur](images/02-domains-edit.webp)

| Réglage | Rôle |
|---|---|
| **Nom de l'expéditeur**, **E-mail de l'expéditeur** (*Sender Name*, *Sender Email*) | L'expéditeur des e-mails de double opt-in de ce domaine. Laissez vide tant que le domaine n'est pas configuré chez le fournisseur d'e-mails : Trefle utilise alors l'expéditeur de la plateforme. |
| **Identité visuelle** (*Branding*) | **URL du favicon** (*Favicon URL*), **Image de partage par défaut** (*Default OG Image* : l'image affichée quand une page est partagée sur les réseaux sociaux), **Jetons de thème** (*Theme Tokens*, avancé). |
| **Chemin de la page introuvable (404)** (*Not Found Page Path*) | Le chemin d'une page publiée de ce domaine, affichée à la place de « page introuvable » pour toute adresse inconnue (et pour l'accueil si aucune page n'a le chemin `/`). Recommandé. |
| **Identifiant du conteneur GTM** (*GTM Container Id*) | Votre conteneur Google Tag Manager (`GTM-…`) ; vide = pas de Tag Manager sur ce domaine. Voir le [chapitre 8](08-consent-and-tagging.fr.md). |
| **Bandeau de consentement** (*Consent Banner Enabled*) | Affiche le bandeau cookies sur ce domaine. Gardez-le si les pages utilisent quoi que ce soit qui demande un consentement. |
| **Polices du domaine** (*Domain fonts*) | Les polices Google Fonts utilisables sur toutes les pages du domaine. Trefle les télécharge une fois et les sert lui-même : les pages n'envoient aucune requête à Google. |
| **Propriétaire du domaine** (*Domain owner*) et champs légaux | Qui publie le site et est responsable des données des leads. Ils remplissent la politique de confidentialité et les mentions légales du domaine. Un message signale ce qui manque. |
| **Blog** | Active un blog sur ce domaine ([chapitre 10](10-blog.fr.md)). |

**Importer un site Penpot** (*Import a Penpot site*, en haut de la page, une fois le domaine enregistré) crée
des pages brouillon pour ce domaine à partir d'une maquette Penpot : voir
[Importer un site Penpot](../import-penpot.fr.md).

## Ce que voient les visiteurs

Rien tant qu'aucune page n'est publiée sur le domaine
([chapitre 5](05-publishing.fr.md)). Ensuite, `https://votre-domaine/votre-chemin`
l'affiche. Avec un **Chemin de la page introuvable**, les adresses inconnues
affichent cette page.

## Pour aller plus loin

- [Chapitre 3 : créer une page](03-creating-a-page.fr.md)
- [Guide d'exploitation : ajouter et retirer un domaine](../../infra/deploy/README.fr.md#étape-4--ajout-dun-domaine-web)
