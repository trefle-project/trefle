# 10. Blog

[English version](10-blog.md) · [Tous les chapitres](README.fr.md)

**Qui** : les éditeurs et les administrateurs. Seul un administrateur active
un blog.

Un domaine peut avoir un blog : des articles datés, des catégories et un flux
RSS. Ce chapitre couvre les tâches courantes. Le [guide du blog](../blog.fr.md)
donne tous les détails, dont l'import d'un blog WordPress.

## Activer le blog (administrateurs)

Dans **Contenus → Domaines** (*Contents → Domains*), ouvrez le domaine, puis
sa section **Blog**. Cochez **Blog activé** (*Blog enabled*), remplissez
**Titre du blog** (*Blog title*) et, si vous le souhaitez, un **Sous-titre**
(*Tagline*). Cliquez sur **Sauvegarder** (*Save*).

Si une page du domaine occupe déjà une adresse dont le blog a besoin (comme
`/`), un message la nomme. Cette page continue de s'afficher à cette adresse
à la place du blog.

## Créer une catégorie

![La liste des catégories, avec le nom, l'adresse et le domaine](images/10-blog-categories.webp)

Chaque article a besoin d'une catégorie. Dans **Blog → Catégories** (*Blog →
Categories*), cliquez sur **Créer un(e) nouveau ou nouvelle** (*Create New*) :

- **Domaine** (*Domain*) et **Nom** (*Name*). L'**Adresse** (*Slug*) de la
  catégorie se remplit toute seule.
- **Description** : présentée aux moteurs de recherche pour la page de la
  catégorie. Remplissez-la.
- **Ordre des articles** (*Article order*) : **Du plus récent au plus
  ancien** (par défaut) ou **Du plus ancien au plus récent**, pour une série
  à lire dans l'ordre.

Une catégorie qui contient encore des articles ne peut pas être supprimée.

## Écrire un article

![La liste des articles, avec le domaine, la catégorie, le statut et la date de publication](images/10-blog-articles.webp)

1. **Blog → Articles → Créer un(e) nouveau ou nouvelle** (*Create New*).
2. Choisissez le **Domaine**, puis remplissez **Titre** (*Title*), **Texte**
   (*Text*) et **Catégorie** (*Category*). L'éditeur de texte propose des
   titres, des listes, des liens, des citations, des images de la
   médiathèque, et un bloc pour une vidéo ou un son intégré (YouTube, Vimeo,
   Dailymotion, SoundCloud).
3. Si besoin, remplissez **Résumé** (*Excerpt*), **Image à la une**
   (*Featured image*), **Auteur** (*Author*) et le titre et la description
   **SEO**.
4. Mettez **Statut** (*Status*) sur **Publié** (*Published*) et cliquez sur
   **Sauvegarder**. L'**Adresse publique** (*Public address*) est construite
   à partir de la **Date de publication** (*Publication date*) et de
   l'**Adresse** (*Slug*), par exemple `/2026/11/27/mon-article`. Une date
   vide veut dire maintenant ; une date passée est acceptée.

Les articles en brouillon ne sont jamais montrés aux visiteurs.

Un article importé d'un ancien blog : son texte contient un bloc **Vidéo ou
son intégré** (*Embedded video or sound*) avec l'adresse de la vidéo ; la
**Vignette** (*Thumbnail*) a été créée automatiquement à la sauvegarde.

![La fiche d'un article : titre, texte avec une vidéo YouTube intégrée et sa miniature, et à droite le domaine, le statut, la date de publication, la catégorie, l'adresse et l'adresse publique](images/10-blog-article-edit.webp)

## Redirections

![La liste des redirections, avec l'ancienne adresse, la nouvelle, la source et le domaine](images/10-blog-redirects.webp)

Quand la date ou l'adresse d'un article publié change, Trefle garde une
redirection permanente depuis l'ancienne adresse. Vous les trouvez dans
**Blog → Redirections** (*Blog → Redirects*), avec celles créées par un
import.

Pour en ajouter une à la main, cliquez sur **Créer un(e) nouveau ou nouvelle** : **Domaine**,
**Ancienne adresse** (*Old address* : un chemin commençant par `/`) et
**Nouvelle adresse** (*New address*). Une redirection ne s'applique que si
aucune page ni aucun article ne répond à l'ancienne adresse.

## Pour aller plus loin

- [Guide du blog : style, ce que voient les visiteurs, import WordPress](../blog.fr.md)
- [Chapitre 12 : laisser votre assistant IA préparer des articles](12-ai-assistant.fr.md)
