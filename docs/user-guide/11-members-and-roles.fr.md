# 11. Membres et rôles

[English version](11-members-and-roles.md) · [Tous les chapitres](README.fr.md)

**Qui** : les administrateurs. Chaque membre peut changer son nom, son
avatar, son fuseau horaire et la langue de son admin depuis sa page de
compte.

## Rôles

| Rôle | Peut |
|---|---|
| **Éditeur** (*Editor*) | créer et modifier les pages, les articles, les médias et les tests A/B ; consulter les leads ; enregistrer et traiter les demandes RGPD |
| **Administrateur** (*Administrator*) | tout ce que peut un éditeur, plus : les domaines, les membres, les réglages, le code personnalisé, la correction d'un lead et l'effacement des données d'une personne |

## Ajouter un membre

![La liste des membres, avec le nom, l'e-mail, le rôle, l'état actif et le statut de l'invitation](images/11-members-list.webp)

1. **Réglages → Membres → Créer un(e) nouveau ou nouvelle** (*Settings →
   Users → Create New*).
2. Remplissez **E-mail** (*Email*), **Rôle** (*Role*) et, si vous le
   souhaitez, **Nom** (*Name*).
3. Tapez un mot de passe provisoire quelconque dans **Nouveau mot de passe**
   (*New Password*) et **Confirmez le mot de passe** (*Confirm Password*) :
   le formulaire l'exige. Ne l'envoyez pas au membre : l'invitation lui fait
   choisir le sien, et le provisoire ne sert jamais.
4. Cliquez sur **Sauvegarder** (*Save*). Trefle envoie l'e-mail d'invitation,
   avec un lien pour choisir un mot de passe. Le **Statut de l'invitation**
   (*Invitation Status*) affiche **Invité (mot de passe non défini)**
   jusqu'à la première connexion, puis **Actif**.

Le nouveau membre suit ensuite le [chapitre 1](01-getting-started.fr.md).

L'admin peut être protégée par un contrôle d'accès qui envoie un code à
usage unique par e-mail. Dans ce cas, un bandeau en haut de l'admin nomme la
nouvelle adresse, jusqu'à ce que la personne qui exploite l'installation
l'ajoute à la liste d'accès. D'ici là, le nouveau membre ne reçoit aucun
code.

## Retirer l'accès d'un membre

Ouvrez le membre, décochez **Actif** (*Is Active*), puis cliquez sur
**Sauvegarder**. L'accès s'arrête tout de suite, et toute fenêtre d'écriture
de son assistant IA se ferme. Un bandeau nomme ensuite l'adresse à retirer
de la liste d'accès.

Supprimer un membre révoque aussi ses clés d'accès IA. Trefle refuse de
désactiver, de rétrograder ou de supprimer le dernier administrateur actif.

## Réinitialiser le second facteur d'un membre

Si un membre a perdu son téléphone et sa clé de secours, ouvrez sa page de
membre, cliquez sur **Réinitialiser la double authentification** (*Reset
two-factor authentication*), puis confirmez. À sa prochaine connexion, ce membre
reconfigure son application d'authentification.

Après trop de codes erronés, un compte est verrouillé quelques minutes. Un
administrateur peut le déverrouiller tout de suite avec **Forcer le
déverrouillage** (*Force Unlock*) sur la page du membre.

## Budget IA

**Budget IA mensuel (€)** (*Monthly AI budget (€)*) limite ce que le membre
peut dépenser en imports de pages par IA (voir le
[chapitre 3](03-creating-a-page.fr.md)). Laissez-le vide pour utiliser le
budget par défaut des réglages ; `0` désactive les imports pour ce membre.

## Pour aller plus loin

- [Chapitre 1 : premiers pas](01-getting-started.fr.md)
- [Chapitre 12 : clés de l'assistant IA](12-ai-assistant.fr.md)
