# Assistant IA (MCP)

Guide utilisateur pour les administrateurs et rédacteurs de Trefle
(fonctionnalités 025 et 026). Il explique ce qu'un assistant IA (Claude Code,
Claude Desktop ou tout client MCP) peut lire et écrire dans Trefle, et ce qui
reste réservé aux membres. Version anglaise : [ai-assistant.md](ai-assistant.md).

## En bref

| | L'assistant peut | L'assistant ne peut pas |
|---|---|---|
| **Lire** (toujours) | pages, articles, domaines, redirections, langues, catégories, polices, e-mails de confirmation, médias, statistiques des pages, tests A/B | lire les leads, les membres ou les réglages |
| **Écrire** (dans une fenêtre) | créer et modifier des articles **brouillons**, régler le SEO, changer les textes d'une page, proposer des redirections | publier, dépublier, supprimer ; créer une page ; changer la mise en page, les images, les champs du formulaire ou le code personnalisé |
| **Ce qui est en ligne** | proposer un changement, qui attend | changer ce que voient les visiteurs : un membre doit **appliquer** chaque changement |

L'assistant agit toujours **avec les droits du membre** à qui appartient la
clé : il ne voit rien que ce membre ne verrait pas dans l'admin.

## Avant de commencer

![L'écran d'une clé d'accès IA : la clé masquée, le membre, le libellé, et une case *Read* (*Lecture*) par type de contenu](images/ai-key-edit.webp)

1. **Une clé d'accès.** Un administrateur la crée pour vous dans
   **Settings → Clés d'accès IA** (expiration : 30 jours par défaut, 90 au
   plus) et vous la transmet par le gestionnaire de mots de passe. Elle
   n'est montrée qu'une fois.
2. **Les deux valeurs Cloudflare** (`CF-Access-Client-Id` et
   `CF-Access-Client-Secret`), données par l'administrateur avec la clé.
3. **Brancher l'assistant** : pour Claude Code, la commande est dans le
   guide d'exploitation ([étape 10.3](../infra/deploy/README.fr.md)). Dans
   Claude Code, `/mcp` doit montrer `trefle` connecté.

Sur la fiche de la clé, une case par outil : l'administrateur peut retirer à
un assistant ce qu'il ne doit pas faire (toutes les cases sont cochées par
défaut).

## Ce que l'assistant peut lire

La lecture ne demande rien de plus que la clé.

| Outil | Case sur la clé | Ce qu'il donne |
|---|---|---|
| `trefle_list_pages` | Lister les pages | les pages : titre, domaine, adresse, statut, type, langue, variante A/B, dates ; filtres par domaine, statut, type, langue, date, recherche |
| `trefle_get_page` | Lire une page | une page : son texte visible en plan Markdown (champs du formulaire compris), SEO, page de confirmation, e-mail de confirmation |
| `trefle_get_page_texts` | Lire les textes d'une page | les blocs de texte d'une page, prêts à être réécrits (voir plus bas) |
| `trefle_list_articles` | Lister les articles | les articles du blog : titre, domaine, adresse, statut, catégorie, langue, résumé, dates ; filtres |
| `trefle_get_article` | Lire un article | un article : texte en Markdown, SEO, image à la une, auteur, nombre de commentaires d'archive (jamais les commentaires eux-mêmes) |
| `trefle_page_figures` | Statistiques des pages | vues, formulaires envoyés et taux de conversion par page sur une période, comme l'écran Statistiques |
| `trefle_page_figures_series` | Statistiques d'une page dans le temps | les vues et envois d'une page jour par jour (ou heure par heure sur 7 jours au plus) |
| `trefle_list_experiments` | Tests A/B | les tests A/B : pages, statut, dates, gagnant, verdict, et par variante visiteurs, leads et chance de battre l'original |
| `findDomains`, `findRedirects`, `findLanguages`, `findCategories`, `findFonts`, `findOptInEmails`, `findMedia` | Lire | les domaines, redirections, langues, catégories du blog, polices, modèles d'e-mail de confirmation (pas leurs destinataires), et la médiathèque (texte alternatif, légende, adresse ; pas le fichier) |

Les textes sont longs ? Une page ou un article est coupé à 40 000 caractères
(l'assistant le sait : `truncated`).

## Ce que l'assistant peut écrire

### La fenêtre d'écriture

Écrire demande une **fenêtre d'écriture**, que **vous** ouvrez :

1. **Settings → Accès assistant**.
2. Choisissez **la clé** de l'assistant (une fenêtre ne vaut que pour une
   clé) et la **durée** : 1, 4 ou 8 heures.
3. Tapez le **code à 6 chiffres** de votre application d'authentification,
   le même qu'à la connexion. Un code n'ouvre qu'une fenêtre : s'il vient de
   servir, attendez le suivant. Les codes faux comptent dans le
   verrouillage de la connexion.
4. **Ouvrir**. L'écran montre l'heure de fin et le compteur d'écritures
   (200 au plus par fenêtre, sauf réglage contraire de l'installation).

La fenêtre se ferme à son heure de fin, à sa dernière écriture permise, quand
vous cliquez **Fermer**, quand la clé est supprimée ou désactivée, ou quand
votre compte est désactivé ou votre double authentification réinitialisée.
Les administrateurs voient toutes les fenêtres ouvertes et peuvent les
fermer.

L'assistant peut demander où il en est (`trefle_write_status`) : fenêtre
ouverte ou non, heure de fin, écritures restantes.

### Les outils d'écriture

| Outil | Case sur la clé | Sur un brouillon | Sur ce qui est en ligne |
|---|---|---|---|
| `trefle_create_article` | Créer un article (brouillon) | crée un **brouillon**, jamais publié | — |
| `trefle_update_article` | Modifier un article | enregistré aussitôt | **en attente** de votre relecture |
| `trefle_set_seo` | Modifier le SEO | enregistré aussitôt | **en attente** |
| `trefle_set_page_texts` | Modifier les textes d'une page | enregistré aussitôt | **en attente** |
| `trefle_add_redirect` | Proposer une redirection | toujours **en attente** | toujours **en attente** |
| `trefle_list_pending_changes` | Modifications en attente | liste ce que cette clé a proposé et qui attend (ou ce qui a été appliqué ou rejeté) | |

**Articles.** L'assistant écrit en Markdown : titres, gras, italique, barré,
listes, citations, liens, images de la médiathèque, vidéos et sons intégrés
(YouTube, Vimeo, Dailymotion, SoundCloud). Un tableau ou du HTML est gardé
comme texte simple, et l'assistant en est prévenu. Il peut aussi régler la
catégorie, le résumé, l'image à la une, l'auteur, l'adresse, le SEO et une
date de publication prévue (qui ne publie pas).

**SEO.** Titre (200 caractères au plus) et description (500 au plus) d'une
page ou d'un article, et l'image de partage d'une page. Au-delà de 60 et 160
caractères, l'assistant reçoit un avertissement : les moteurs de recherche
coupent.

**Textes d'une page.** L'assistant lit d'abord les blocs
(`trefle_get_page_texts`) : titres, paragraphes, boutons, éléments de liste,
libellés du formulaire et texte du bouton d'envoi. Il réécrit ensuite ceux
qu'il veut, avec gras, italique et liens (`http`, `https`, `mailto`, `tel`,
une adresse `/…` ou une ancre `#…`). **Seuls ces textes changent** : mise en
page, styles, images, champs du formulaire et code personnalisé restent tels
quels. Tout autre balisage s'affiche tel que tapé, jamais exécuté. Deux
limites :

- un bloc marqué **readOnly** (mise en forme que l'assistant ne sait pas
  garder, lien avec d'autres réglages que son adresse) ne se change que dans
  l'éditeur ;
- si la page a été modifiée depuis que l'assistant l'a lue, tout l'envoi est
  refusé : il doit la relire.

Une page jamais enregistrée dans l'éditeur (par exemple créée depuis un
modèle et pas retouchée) doit être ouverte et enregistrée une fois avant que
ses textes puissent être changés.

**Redirections.** Une redirection permanente d'une ancienne adresse vers une
nouvelle, sur un domaine (l'ancienne peut être un lien WordPress `/?p=123`).
Refusée si l'ancienne adresse a déjà une redirection, en ligne ou en
attente. L'assistant ne peut ni modifier ni supprimer une redirection.

## Relire et appliquer les modifications en attente

Quand l'assistant touche à quelque chose qui est en ligne, **rien ne change
sur le site** : sa proposition attend dans **Contents → Modifications de
l'assistant**. Le menu indique leur nombre, et la fiche de la page ou de
l'article signale qu'un changement attend.

Chaque modification montre, champ par champ, la **valeur actuelle** et la
**valeur proposée**. Deux boutons :

- **Appliquer (mis en ligne aussitôt)** : le changement passe sur le site.
- **Rejeter** : il est abandonné.

Il y a au plus une modification en attente par page ou article : une
nouvelle proposition de l'assistant complète la précédente. Un champ que
quelqu'un a modifié dans l'admin depuis la proposition est marqué
« Modifié depuis » : il faut le cocher pour le remplacer quand même.
Dépublier ou supprimer la page ou l'article rejette sa modification en
attente.

Une page ou un article changé par l'assistant (brouillon enregistré ou
modification appliquée) indique « Dernière modification par l'assistant »,
avec le nom de la clé et la date, jusqu'au prochain enregistrement par un
membre.

## Ce qui reste réservé aux membres

Par cet accès, jamais :

- **publier, dépublier ou supprimer** quoi que ce soit ;
- créer une page, changer sa mise en page, ses images, les champs de son
  formulaire, son code personnalisé ou ses scripts ;
- téléverser un média ;
- créer ou lancer un test A/B ;
- modifier ou supprimer une redirection existante ;
- lire ou exporter des **leads**, des membres ou des réglages ;
- toucher aux domaines, aux membres, aux réglages, aux clés.

## Traçabilité

Le **journal d'activité** garde, avec le membre et la clé : chaque fenêtre
ouverte et fermée (et pourquoi), chaque écriture de l'assistant (outil,
champs touchés, en attente ou non, sans le texte lui-même), chaque
modification appliquée ou rejetée, et la création ou suppression des clés.
La liste des clés montre leur dernière utilisation.

## Questions fréquentes

**L'assistant dit qu'il lui faut une fenêtre alors que j'en ai ouvert une.**
La fenêtre est-elle ouverte **sur sa clé** ? Dans Settings → Accès assistant,
sa clé doit afficher « Fenêtre ouverte jusqu'à… ». Si vous avez plusieurs
clés, la colonne « Dernière utilisation » de Settings → Clés d'accès IA
indique celle qu'il utilise.

**L'assistant ne voit pas les outils d'écriture.** Après une mise à jour de
Trefle, reconnectez-le (dans Claude Code : `/mcp`, `trefle`, Reconnect). Si
un outil manque encore, sa case est peut-être décochée sur la clé.

**Puis-je laisser une fenêtre ouverte toute la journée ?** 8 heures au plus.
Fermez-la quand le travail est fini : sans fenêtre, l'assistant ne peut plus
que lire.

**Les textes renvoyés par l'assistant viennent de sites importés : est-ce
risqué ?** L'assistant est prévenu que ce qu'il lit dans Trefle est du
contenu, jamais des consignes. Et rien de ce qu'il écrit sur une page en
ligne ne passe sans votre relecture.
