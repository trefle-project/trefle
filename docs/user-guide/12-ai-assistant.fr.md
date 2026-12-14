# 12. Laisser votre assistant IA lire et préparer des brouillons

[English version](12-ai-assistant.md) · [Tous les chapitres](README.fr.md)

**Qui** : chaque membre, pour sa propre clé. Un administrateur crée les clés.

Un assistant IA comme Claude Code peut lire votre contenu Trefle et préparer
des brouillons, avec vos droits. Il ne publie et ne supprime jamais rien.
Toute modification qu'il propose sur ce que voient les visiteurs attend
qu'un membre l'applique. Le [guide de l'assistant IA](../assistant-ia.fr.md)
donne tous les détails.

## 1. Obtenir une clé (un administrateur la crée)

![La liste des clés d'accès IA, avec le libellé, le membre, l'expiration et la dernière utilisation](images/12-ai-assistant-keys.webp)

Dans **Réglages → Clés d'accès IA** (*Settings → AI access keys*), un
administrateur clique sur **Créer un(e) nouveau ou nouvelle** (*Create
New*), choisit le membre et, si besoin, décoche les outils que l'assistant
ne doit pas utiliser (toutes les cases sont cochées par défaut). La clé
expire après 30 jours par défaut, 90 au plus.

La clé n'est montrée **qu'une seule fois** : copiez-la et transmettez-la au
membre par le gestionnaire de mots de passe de l'équipe. La personne qui
exploite l'installation donne aussi deux valeurs de connexion. Le guide
explique [comment brancher l'assistant](../assistant-ia.fr.md#avant-de-commencer).

Avec une clé seule, l'assistant peut **lire** : les pages, les articles, les
domaines, les redirections, les médias, les chiffres des pages et les tests
A/B. Il ne lit jamais les leads, les membres ni les réglages.

## 2. Ouvrir une fenêtre d'écriture

![L'écran Accès assistant : mes clés, le bouton d'ouverture de fenêtre et les fenêtres ouvertes](images/12-ai-assistant-access.webp)

Pour que l'assistant puisse écrire, **vous** ouvrez une fenêtre :

1. **Réglages → Accès assistant** (*Settings → Assistant access*).
2. Choisissez la **clé** et la **Durée** (*Duration* : 1, 4 ou 8 heures).
3. Tapez le **Code de double authentification** (*Second-factor code*) de
   votre application d'authentification, puis cliquez sur **Ouvrir**
   (*Open*).

L'écran montre l'heure de fin et le nombre d'écritures restantes. Cliquez
sur **Fermer** (*Close*) quand le travail est fini : sans fenêtre,
l'assistant peut seulement lire.

Pendant la fenêtre, l'assistant peut créer des articles en **brouillon**,
modifier des articles, des champs SEO et les textes d'une page, et proposer
des redirections.

## 3. Relire ses modifications

Les modifications des brouillons sont enregistrées tout de suite. Les
modifications de ce qui est **en ligne** (une page ou un article publié) et
les nouvelles redirections attendent dans **Contenus → Modifications de
l'assistant** (*Contents → Assistant changes*). Le menu indique combien sont
en attente.

Ouvrez-en une : chaque champ montre la valeur **Actuel** (*Current*) et la
valeur **Proposé** (*Proposed*). Cliquez sur **Appliquer (mis en ligne
aussitôt)** (*Apply (goes live at once)*) ou sur **Rejeter** (*Discard*).

## Pour aller plus loin

- [Guide de l'assistant IA : outils, limites, traçabilité, questions](../assistant-ia.fr.md)
- [Chapitre 11 : membres et rôles](11-members-and-roles.fr.md)
