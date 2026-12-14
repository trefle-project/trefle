# 1. Premiers pas

[English version](01-getting-started.md) · [Tous les chapitres](README.fr.md)

**Qui** : tous les membres.
**Avant de commencer** : un administrateur vous a ajouté comme membre
([chapitre 11](11-members-and-roles.fr.md)) ; vous avez un smartphone avec une application
d'authentification (Google Authenticator, Microsoft Authenticator,
1Password, Bitwarden…).

> Les captures montrent l'admin en anglais. Chaque libellé est donné tel que
> vous le voyez dans l'admin en français, suivi du libellé anglais des images
> entre parenthèses.

## 1. Choisir votre mot de passe

Quand un administrateur vous ajoute, Trefle vous envoie un e-mail avec un
lien pour choisir votre mot de passe. Ouvrez le lien, tapez deux fois votre
nouveau mot de passe et validez.

Le lien n'est valable qu'un temps limité. S'il a expiré, demandez-en un
nouveau à un administrateur, ou utilisez **Mot de passe oublié ?**
(*Forgot password?*) sur la page de connexion.

## 2. Ouvrir l'admin

Ouvrez l'adresse de l'admin que votre administrateur vous a donnée (du type
`https://admin.example.com/admin`).

1. **Contrôle d'accès.** L'installation peut d'abord vous demander votre
   adresse e-mail et vous envoyer un code à usage unique par e-mail. Tapez ce
   code. Cette étape revient environ une fois par jour et par navigateur.
2. **Connexion.** Tapez votre **E-mail** (*Email*) et votre **Mot de passe**
   (*Password*), puis cliquez sur **Se connecter** (*Login*).

## 3. Configurer votre second facteur (première connexion seulement)

À votre première connexion, Trefle vous demande de configurer
l'authentification à deux facteurs.

1. Ouvrez votre application d'authentification et scannez le code QR affiché
   (ou utilisez **Ajouter le code manuellement** (*Add code manually*)).
2. Tapez le code à 6 chiffres affiché par l'application.
3. **Enregistrez la clé affichée sous le code QR** dans le gestionnaire de
   mots de passe de votre équipe. C'est votre secours si vous perdez votre
   téléphone. Si vous l'utilisez un jour, refaites ensuite votre second
   facteur : l'ancienne clé ne fonctionne plus.

Ensuite, chaque connexion demande votre mot de passe, puis un code de
l'application (**Vérification** (*Verification*)). Une session dans l'admin
dure 8 heures au plus.

Téléphone et clé perdus ? Un administrateur peut réinitialiser votre second
facteur depuis votre fiche de membre ([chapitre 11](11-members-and-roles.fr.md)) ; vous le
configurez à nouveau à votre connexion suivante.

## 4. Vous repérer

Le menu de gauche regroupe l'admin par domaine :

| Groupe | Ce que vous y trouvez |
|---|---|
| **Rapports** (*Reports*) | **Statistiques des pages** (*Pages Stats* : vues et envois par page), **Tests A/B** (*A/B experiments*) |
| **Contenus** (*Contents*) | **Domaines** (*Domains*), **Pages**, **Médias** (*Media*), **E-mails de conf.** (*Conf. emails* : e-mails de double opt-in), **Pages légales** (*Legal Pages*), **Polices** (*Fonts*), **Modifications de l'assistant** (*Assistant changes*) |
| **Blog** | **Articles**, **Catégories** (*Categories*), **Redirections** (*Redirects*), **Imports WordPress** (*WordPress imports*) |
| **Imports** | **Import de pages** (*Pages Import* : depuis une page web), **Import Penpot** (*Penpot Import*) |
| **Leads** | **Leads**, **Preuves de consentement** (*Consent records*), **Demandes RGPD** (*Data-subject requests*) |
| **Réglages** (*Settings*) | **Membres** (*Users*), **Journal d'activité** (*Activity log*), **Langues** (*Languages*), **Accès assistant** (*Assistant access*), **Clés d'accès IA** (*AI access keys*), **Valeurs par défaut** (*Default* : les réglages de l'installation) |

Certaines entrées n'apparaissent qu'aux administrateurs, ou quand une
fonction est activée.

## 5. Choisir la langue de votre admin

![Page de compte, avec le champ Langue de l'admin réglé sur English](images/01-getting-started-account.webp)

Chaque membre choisit la langue de son propre admin ; cela ne change rien
pour les autres membres ni pour les visiteurs.

1. Cliquez sur votre avatar ou vos initiales (en haut à droite), puis sur
   **Compte** (*Account*).
2. Dans **Langue de l'admin** (*Admin language*), choisissez **Français** ou
   **English**. Laissez vide pour suivre la langue de l'installation (réglée
   dans **Réglages → Valeurs par défaut** (*Settings → Default*)).
3. Cliquez sur **Sauvegarder** (*Save*). L'admin change de langue.

![Langue de l'admin réglée sur Français puis sauvegardée : la page de compte et le menu passent en français](images/01-getting-started-language.webp)

Sur la même page, vous pouvez aussi indiquer votre **Nom** (*Name*), un
**Avatar** (une image carrée) et votre **Fuseau horaire d'affichage**
(*Display time zone*) : toutes les dates de l'admin s'affichent dans ce
fuseau.

## Pour aller plus loin

- [Chapitre 2 : ajouter et régler un domaine](02-domains.fr.md)
- [Chapitre 3 : créer une page](03-creating-a-page.fr.md)
