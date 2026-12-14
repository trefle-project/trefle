# Blog et import WordPress

Guide utilisateur pour les administrateurs et rédacteurs de Trefle
(fonctionnalité 024). Il explique comment activer le blog d'un domaine,
écrire des articles et reprendre un blog WordPress sans perdre ses dates ni
ses adresses. Version anglaise : [blog.md](blog.md).

## Activer le blog

**Domaines → (le domaine) → Blog** (administrateurs) :

- **Blog activé** : désactivé par défaut. Désactivé, aucune adresse du blog
  n'existe et aucun article n'est supprimé.
- **Titre du blog** et **Sous-titre** : affichés en tête du blog et dans le
  flux RSS. Sans titre, le nom du domaine est utilisé.
- **Articles par page** : 10 par défaut.
- **Fuseau horaire des dates** : le jour d'un article, donc son adresse
  `/AAAA/MM/JJ/…`, est pris dans ce fuseau (Europe/Paris par défaut).

Si une page du domaine occupe déjà une adresse du blog (`/`, `/page/2`,
`/category/…`, `/feed`, une adresse datée), un avertissement la signale : la
page reste affichée à cette adresse à la place du blog.

## Écrire un article

**Blog → Articles → Créer** :

- **Titre** et **Texte**. L'éditeur propose titres, gras, italique, liens,
  listes, citations, images et sons (MP3) de la médiathèque, et un bloc
  **Vidéo ou son intégré** : collez une adresse YouTube, Vimeo, Dailymotion
  ou SoundCloud. Sur le site, le lecteur ne se charge qu'au clic du visiteur
  sur « Lire » (aucun cookie du fournisseur avant). Pour une vidéo YouTube,
  l'enregistrement range sa vignette dans la médiathèque : le visiteur voit
  cette image, servie par nous, avec le bouton « Lire » par-dessus, sans
  rien charger depuis YouTube. Le champ **Vignette** du bloc permet de la
  remplacer.
- **Catégorie** (obligatoire). Les catégories se créent dans **Blog →
  Catégories** ; une catégorie qui contient encore des articles ne peut pas
  être supprimée.
- **Date de publication** : peut être passée. Vide à la publication :
  maintenant. L'adresse en découle : `/2026/11/27/mon-article`. Changer la
  date ou l'adresse d'un article publié laisse une redirection permanente
  depuis l'ancienne adresse.
- **Résumé** (listes et flux ; vide : le début du texte), **Image à la une**,
  **Auteur**, titre et description **SEO**.

Un brouillon n'est jamais public. Un article publié daté dans le futur reste
caché jusqu'à sa date, mais dans cette version il n'apparaît qu'à la
prochaine publication sur le domaine (la publication programmée viendra
plus tard).

## Ce que voient les visiteurs

| Adresse | Affiche |
|---|---|
| `/` | les derniers articles, puis `/page/2`, `/page/3`… |
| `/category/<adresse>` | les articles d'une catégorie |
| `/AAAA/MM/JJ/<adresse>` | l'article, ses commentaires d'archive, précédent / suivant |
| `/feed` | le flux RSS (20 derniers articles) |
| `/sitemap.xml`, `/robots.txt` | pour les moteurs de recherche (sur tous les domaines) |

Le blog utilise un cadre simple fourni par Trefle : titre, sous-titre, menu
des catégories, polices du domaine et pied de page légal. Le dessiner dans
l'éditeur de pages viendra dans une version suivante.

Pour les moteurs de recherche, chaque article a une description (son champ
SEO, sinon son texte ; une phrase faite de son titre, de sa catégorie et de
sa date quand le texte manque ou est très court), une image de partage
(image à la une, sinon la miniature YouTube, sinon l'image Open Graph par
défaut du domaine ou le logo du blog) et des données structurées
`BlogPosting`, avec un `VideoObject` pour les vidéos YouTube. Un article
importé garde sa date de publication comme dernière modification tant qu'il
n'est pas modifié. La description d'une catégorie (Blog → Catégories) sert
de description à sa page : pensez à la remplir.

Une catégorie liste ses articles du plus récent au plus ancien. Son réglage
**Ordre des articles** (Blog → Catégories, dans la colonne de droite) peut
les lister du plus ancien au plus récent, pour une série à voir ou à lire
dans l'ordre ; les liens « plus récents / plus anciens » des pages suivent.
L'accueil du blog, le flux et les liens précédent / suivant d'un article ne
changent pas.

Supprimer un article publié fait rediriger définitivement (301) son adresse,
et toutes les anciennes adresses qui menaient à lui, vers l'accueil du blog.

## Style du blog

**Domaines → (le domaine) → Blog** :

- **Logo du blog** : une image de la médiathèque, affichée en tête à la place
  du titre (le titre devient son texte alternatif).
- **CSS du blog** : ajouté à chaque page du blog, après le style de base. Une
  image de fond s'écrit avec l'adresse d'une image de la médiathèque
  (`url("…")`) ; elle passe par ImgProxy comme sur les pages.
- La police du texte est la première des **Polices du domaine**.

![L'onglet Blog d'un domaine : le logo du blog et la zone CSS du blog](images/blog-css.webp)

Le résultat sur le blog public : le logo, les couleurs et les polices
viennent de ces réglages.

![Le blog public de www.chtiguevara.org avec son logo et son propre style](images/blog-public.webp)

Classes disponibles :

| Classe | Élément |
|---|---|
| `tf-blog` | tout le blog (en-tête, contenu, pied de page) |
| `tf-blog-header`, `tf-blog-logo`, `tf-blog-title`, `tf-blog-tagline`, `tf-blog-nav` | l'en-tête |
| `tf-blog-main` | le contenu |
| `tf-blog-list`, `tf-blog-item` | la liste d'articles et chaque article listé |
| `tf-blog-cat-<adresse>` | ajoutée à `tf-blog-item` et à `tf-blog-article` selon la catégorie (ex. `tf-blog-cat-video`) |
| `tf-blog-meta`, `tf-blog-thumb`, `tf-blog-excerpt` | date et catégorie, image, résumé |
| `tf-blog-pagination`, `tf-blog-list-heading`, `tf-blog-empty` | pagination, titre d'une catégorie, liste vide |
| `tf-blog-article`, `tf-blog-featured`, `tf-blog-body`, `tf-blog-comments`, `tf-blog-adjacent` | la page d'un article |
| `trefle-embed`, `trefle-embed-play` | le lecteur vidéo ou son et son bouton « Lire » |
| `trefle-embed-cover`, `trefle-embed-poster` | la vignette d'une vidéo et le cadre qui porte le bouton |
| `trefle-legal-footer` | le pied de page légal |

## Importer un blog WordPress

![Un nouvel import WordPress : choisir le domaine et enregistrer, puis envoyer le fichier d'export](images/wordpress-import.webp)

1. Dans WordPress : **Outils → Exporter → Tout le contenu**. Sur
   WordPress.com l'export arrive en `.zip` (par e-mail ou téléchargement) :
   décompressez-le, il faut le fichier `.xml`. L'export de la médiathèque est
   inutile : Trefle récupère images et sons sur le site WordPress lui-même,
   donc importez **avant** de le fermer.
2. Activez le blog du domaine (ci-dessus).
3. **Blog → Imports WordPress → Créer**, choisissez le domaine,
   **Enregistrer**.
4. Dans le panneau en haut, choisissez le fichier `.xml` puis **Analyser le
   fichier** : le panneau indique ce qu'il contient (articles, pages,
   catégories, commentaires).
5. **Vidéos VideoPress.** Les vidéos hébergées par WordPress.com
   disparaissent avec le site. Le tableau les liste avec leur article :
   mettez chacune en ligne ailleurs (YouTube, Vimeo, Dailymotion), collez sa
   nouvelle adresse, **Enregistrer**. Une vidéo laissée vide affiche
   « Vidéo indisponible » dans son article.
6. **Lancer l'import.** Tout est créé en **brouillon** ; le panneau suit
   l'avancement.
7. Lisez le **rapport** : conflits d'adresse, images non récupérées, vidéos
   sans adresse, vidéos YouTube qui n'existent plus, contenus simplifiés (les
   formulaires de contact sont retirés : utilisez un formulaire Trefle),
   catégories et étiquettes non reprises (une catégorie par article).
8. **Tout publier** publie les articles et pages de cet import encore en
   brouillon.

Ce que l'import garde : titre, adresse, date et heure, nom de l'auteur,
première catégorie, résumé, texte, images et MP3 (copiés dans la
médiathèque), lecteurs intégrés, commentaires approuvés (nom, date, texte —
jamais les e-mails ni les adresses). Les pages WordPress deviennent des
pages Trefle à la même adresse.

Les anciennes adresses WordPress continuent de fonctionner :
`/2012/05/07/mon-article/` (avec la barre oblique finale), `/?p=123`,
`/?page_id=56`, `/?cat=994`, pages de pièces jointes, `/feed/rss/`,
`/comments/feed/`. Relancer le même export ne crée rien (les éléments déjà
importés sont listés).

## Faire passer le domaine sur Trefle

Une fois le blog publié sur Trefle, l'opérateur bascule les adresses du
domaine (Cloudflare) : le site est servi sur son hôte `www.`, et le domaine
nu (ainsi que tout domaine alias) y redirige en gardant le chemin — voir
`infra/cloudflare/redirect-zone.sh`. Vérifiez les anciennes adresses avec
`specs/024-blog/scripts/check-old-urls.mjs` avant et après la bascule.
