# 9. Tests A/B et chiffres des pages

[English version](09-ab-tests.md) · [Tous les chapitres](README.fr.md)

**Qui** : les éditeurs et les administrateurs.

Un test A/B montre des versions différentes d'une page à des visiteurs
différents, et compte quelle version reçoit le plus d'envois du formulaire.
La page d'origine garde son adresse. Les visiteurs sont répartis entre
l'original et ses **variantes**.

## Avant de commencer

- La page doit être **publiée** (voir le [chapitre 5](05-publishing.fr.md)).
- Un seul test peut tourner à la fois sur une page.

## 1. Créer une variante

1. Ouvrez la page, puis son onglet **Tests A/B** (*A/B tests*).
2. Cliquez sur **Créer une variante de test** (*Create a test variant*).
   Trefle copie la page (contenu, formulaire et SEO) dans une nouvelle page
   en brouillon. La variante n'a ni domaine ni chemin à elle.
3. Ouvrez la variante depuis la liste **Variantes** (*Variants*) et modifiez
   ce que vous voulez tester : un titre, une image, le texte du bouton… (voir
   le [chapitre 4](04-editing-a-page.fr.md)).
4. **Publiez** la variante. Seules les variantes publiées participent au
   test.

Cliquez de nouveau sur **Créer une variante de test** pour tester plusieurs
alternatives.

## 2. Démarrer le test

De retour dans l'onglet **Tests A/B** de la page d'origine, cliquez sur
**Démarrer le test** (*Start the test*). Donnez un nom au test (facultatif)
et confirmez. Dès lors, les visiteurs de la page sont répartis entre
l'original et ses variantes publiées.

Le test n'enregistre rien sur l'appareil du visiteur et ne dépose aucun
cookie. Chaque domaine l'explique sur sa page `/audience-measurement` (voir
le [chapitre 8](08-consent-and-tagging.fr.md)).

## 3. Lire le résultat

![La liste des tests A/B, avec le bandeau des tests en cours, le statut et la date de début](images/09-ab-tests-list.webp)

![Les résultats d'un test en cours : visites et conversions par variante, et l'analyse statistique](images/09-ab-tests-results.webp)

Ouvrez **Rapports → Tests A/B** (*Reports → A/B experiments*). La liste
montre chaque test, avec son **Statut** (**Brouillon**, **En cours**,
**Terminé** ; *Draft*, *Running*, *Concluded*) et son verdict. Ouvrez un test
pour voir :

- **Résultats** (*Results*) : les visites et les conversions de chaque
  variante sur la période choisie. Seuls des totaux sont affichés, jamais de
  visiteur individuel.
- **Analyse statistique** (*Statistical analysis*), mise à jour toutes les
  heures (la première dans l'heure qui suit le démarrage). Elle donne la
  **probabilité de battre l'original** et l'**effet probable**, puis un
  verdict :
  - **Pas encore assez de données**, avec ce qui manque encore ;
  - **Pas de différence nette pour l'instant** ;
  - une tendance, *à confirmer* à une date donnée ;
  - **… est probablement meilleure** ou **… est probablement moins bonne**.

Si l'analyse signale une **répartition des visiteurs anormale**, les
résultats ne sont pas fiables : vérifiez le test avant de conclure.

Cliquez sur **Rafraîchir** (*Refresh*) pour mettre l'analyse à jour tout de
suite.

## 4. Conclure

Dans l'onglet **Tests A/B** de la page d'origine :

- **Promouvoir** (*Promote*) une variante : son contenu remplace celui de la
  page d'origine. La page garde son adresse, ses leads et son historique.
- **Conclure sans promouvoir** (*Conclude without promoting*) : la page
  d'origine ne change pas.

Le test apparaît alors dans l'**Historique** (*History*) de la page. Ses
chiffres sont figés.

## Chiffres des pages

![Les statistiques des pages : vues, soumissions et conversion par page sur une période](images/09-ab-tests-page-stats.webp)

**Rapports → Statistiques des pages** (*Reports → Pages Stats*) montre, pour
chaque page, les **Vues**, les **Soumissions** et la **Conversion** sur une
période. Vous pouvez chercher par titre, ID ou domaine, ouvrir le
**Graphique** d'une page (par jour, ou par heure sur sept jours au plus) et
**Exporter CSV**.

## Pour aller plus loin

- [Chapitre 8 : bandeau cookies, consentement et pages légales](08-consent-and-tagging.fr.md)
- [Chapitre 10 : blog](10-blog.fr.md)
