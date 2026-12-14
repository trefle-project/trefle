# 4. Modifier une page dans l'éditeur visuel

[English version](04-editing-a-page.md) · [Tous les chapitres](README.fr.md)

**Qui** : éditeurs et administrateurs.
**Avant de commencer** : une page ([chapitre 3](03-creating-a-page.fr.md)).

Ouvrez la page depuis **Contenus → Pages** (*Contents → Pages*). L'éditeur
visuel se trouve sous **Éditeur** (*Builder*), entre le titre de la page et
ses réglages de formulaire et de SEO.

## En 15 secondes

Cliquez sur un texte et tapez ; choisissez une couleur dans le panneau de
styles ; passez à la largeur d'un téléphone ; prévisualisez. Rien n'est en
ligne avant la sauvegarde.

![Sur une page d'atterrissage, le titre est retapé, passé en doré dans le panneau de styles, affiché à la largeur d'un téléphone, puis prévisualisé](images/04-editing-a-page-easy.webp)

## La barre d'outils de l'éditeur

![L'éditeur visuel, avec le titre sélectionné et le panneau de styles ouvert](images/04-editing-a-page-styles.webp)

| Bouton | Rôle |
|---|---|
| Liste **Appareil** (*Device* : Ordinateur de bureau, Tablette, Mobile format paysage, Mobile format portrait ; en anglais *Desktop, Tablet, Mobile Landscape, Mobile Portrait*) | Affiche la page à cette largeur d'écran. Les styles peuvent différer selon la largeur. |
| **Voir les composants** (*View components*, carré) | Affiche ou masque le contour de chaque bloc. |
| **Prévisualisation** (*Preview*, œil) | Montre la page sans les contours de l'éditeur. |
| **Plein écran** (*Fullscreen*, flèches) | Donne tout l'écran à l'éditeur. |
| **Modifier le code HTML et CSS** (*Edit the HTML and CSS code*, `</>`) | Ouvre le code de la page : voir [Code personnalisé et édition directe du HTML](../code-personnalise.fr.md). |
| **Ouvrir le gestionnaire de style** (*Open Style Manager*, pinceau) | Couleurs, polices, espacements… de l'élément sélectionné. |
| **Paramètres** (*Settings*, roue dentée) | Les réglages de l'élément sélectionné : adresse d'un lien, texte alternatif d'une image… |
| **Ouvrir le gestionnaire de calques** (*Open Layer Manager*, lignes) | La page sous forme d'arbre de blocs : pratique pour sélectionner ou déplacer un bloc caché par un autre. |
| **Ouvrir le gestionnaire de blocs** (*Open Blocks*, carrés) | Les blocs que vous pouvez ajouter. |

## Ajouter un bloc

![Le panneau des blocs de l'éditeur : Hero, Text, Image, Call-to-action button, Form, Testimonial, Section, Columns, Carousel, Custom code](images/04-editing-a-page-blocks.webp)

1. Cliquez sur **Ouvrir le gestionnaire de blocs** (*Open Blocks*).
2. Glissez un bloc dans la page : une ligne montre où il va se placer.
   **Carrousel** et **Code personnalisé** s'ajoutent aussi d'un clic :
   sélectionnez un bloc de la page, puis cliquez sur l'un d'eux dans la
   liste, et il est ajouté juste après.
3. Double-cliquez sur le texte du nouveau bloc et tapez le vôtre.

![Le bloc Texte glissé de la liste sous le formulaire, puis son texte d'exemple remplacé par une phrase](images/04-editing-a-page-drag-block.webp)

| Bloc | Usage |
|---|---|
| **Hero** | La grande bannière du haut : titre, phrase, bouton |
| **Texte** (*Text*) | Un paragraphe ou un titre |
| **Image** | Une image de la médiathèque |
| **Bouton d'action** (*Call-to-action button*) | Un bouton avec un lien |
| **Formulaire (lead)** (*Form (lead)*) | L'emplacement du formulaire de leads (pages d'inscription) ; ses champs se règlent sous **Formulaire** (*Form*), sous l'éditeur |
| **Témoignage** (*Testimonial*) | Une citation et son auteur |
| **Section**, **Colonnes** (*Columns*) | Mise en page : une bande sur toute la largeur, des colonnes côte à côte |
| **Carrousel** (*Carousel*) | Des diapositives qui défilent : voir [Le bloc carrousel](../carrousel.fr.md) |
| **Code personnalisé** (*Custom code*) | Le HTML et le script d'un widget (prise de rendez-vous, carte…) : voir [Code personnalisé](../code-personnalise.fr.md) |

## Modifier un texte

Double-cliquez sur un texte de la page et tapez. Sélectionnez des mots pour
les mettre en gras, en italique ou en lien avec la petite barre qui
apparaît.

## Changer une image

Double-cliquez sur une image : la médiathèque s'ouvre. Choisissez une image,
ou envoyez-en une depuis votre ordinateur. Ensuite, dans **Paramètres**
(*Settings*, roue dentée), remplissez son texte alternatif : il est lu par les
lecteurs d'écran et les moteurs de recherche.

Une image trop lourde est refusée avec un message qui donne la taille
maximale : compressez-la et réessayez.

## Changer l'apparence d'un élément

1. Cliquez sur l'élément dans la page.
2. Cliquez sur **Ouvrir le gestionnaire de style** (*Open Style Manager*,
   pinceau).
3. Modifiez ses couleurs, sa typographie, ses espacements ou sa taille. Les
   polices proposées sont celles du domaine ([chapitre 2](02-domains.fr.md)).
4. Pour ne le changer que sur téléphone, choisissez d'abord **Mobile format
   portrait** (*Mobile Portrait*) dans **Appareil** (*Device*).

Sur une vraie page, le titre sélectionné et la **Typographie** (*Typography*)
ouverte : sa police vient des polices du domaine.

![Le titre d'une page d'atterrissage sélectionné dans l'éditeur, avec les réglages Typographie du panneau de styles ouverts](images/04-editing-a-page-typography.webp)

La même page en **Mobile format portrait** (*Mobile Portrait*), avec le
**gestionnaire de calques** (*Open Layer Manager*) qui montre l'arbre des
blocs ; le titre sélectionné y est mis en évidence.

![La même page à la largeur d'un téléphone, avec le gestionnaire de calques qui liste ses sections, colonnes et textes](images/04-editing-a-page-mobile.webp)

## Déplacer ou supprimer un bloc

Sélectionnez-le : une petite barre apparaît dessus, avec une flèche pour
sélectionner le bloc qui l'entoure, une poignée pour le glisser, un bouton de
copie et une corbeille. **Ouvrir le gestionnaire de
calques** (*Open Layer Manager*) permet aussi de glisser les blocs dans
l'arbre.

## Sous l'éditeur

| Section | Ce que vous y réglez |
|---|---|
| **Formulaire** (*Form*, pages d'inscription) | **Champs** (*Fields* : exactement un de type E-mail), **Texte du bouton** (*Submit Label*), **Message de succès** (*Success Message*), **Finalité du consentement** (*Consent Purpose Text* : affichée à côté de la case de consentement), **URL de la politique de confidentialité** (*Privacy Notice URL*) |
| **SEO** | **Titre SEO** (*Meta Title*) et **Description SEO** (*Meta Description*), affichés par les moteurs de recherche ; **Image de partage** (*OG Image*), affichée quand la page est partagée |
| **Scripts** (administrateurs) | Des scripts ajoutés à la page, exécutés seulement avec consentement si vous le choisissez : voir [Code personnalisé](../code-personnalise.fr.md) |

## Sauvegarder

Rien n'est gardé tant que vous ne cliquez pas sur **Sauvegarder** (*Save*,
en haut à droite). Un brouillon reste invisible des visiteurs. Sauvegarder une
page **déjà publiée** met à jour la page en ligne aussitôt : les visiteurs
voient le changement en une dizaine de secondes.

## Pour aller plus loin

- [Chapitre 5 : publier une page](05-publishing.fr.md)
- [Le bloc carrousel](../carrousel.fr.md)
- [Code personnalisé et édition directe du HTML](../code-personnalise.fr.md) :
  pour les utilisateurs avancés, le HTML et le CSS de la page, et des scripts
  dans l'en-tête
