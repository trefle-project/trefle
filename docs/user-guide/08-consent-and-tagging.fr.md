# 8. Bandeau cookies, consentement et pages légales

[English version](08-consent-and-tagging.md) · [Tous les chapitres](README.fr.md)

**Qui** : les administrateurs. Les éditeurs peuvent lire les réglages, mais
pas les modifier.

Chaque domaine peut charger un conteneur Google Tag Manager. Trefle affiche
alors un bandeau cookies, et les balises ne s'exécutent qu'une fois que le
visiteur a accepté. Trefle construit aussi la politique de confidentialité et
les mentions légales de chaque domaine, à partir d'informations que vous
saisissez une seule fois.

## Activer Google Tag Manager sur un domaine

Chaque domaine a son propre conteneur Tag Manager : il se règle dans le
domaine, pas dans les pages.

![Un domaine est ouvert depuis Contenus → Domaines, et un identifiant de conteneur Tag Manager est tapé dans son champ GTM Container Id, au-dessus de Consent Banner Enabled](images/08-consent-gtm-domain.webp)

Dans **Contenus → Domaines** (*Contents → Domains*), ouvrez le domaine :

- **Identifiant du conteneur GTM** (*GTM Container Id*) : l'identifiant du
  conteneur dans Google Tag Manager, par exemple `GTM-ABC1234`. Laissez-le
  vide si vous ne chargez aucune balise.
- **Bandeau de consentement** (*Consent Banner Enabled*), coché par défaut :
  affiche le bandeau cookies sur les pages du domaine. Ce réglage est
  distinct de l'identifiant du conteneur.

Cliquez sur **Sauvegarder** (*Save*). Le changement s'applique tout de suite
au site.

Trefle utilise le **mode consentement de Google** (*Google Consent Mode*).
Tant que le visiteur n'a pas cliqué sur **Accepter**, Google est informé que
le consentement est *refusé* pour la mesure et la publicité. Configurez vos
balises dans Tag Manager pour qu'elles en tiennent compte. Après un clic sur
**Accepter** ou **Refuser**, le choix est gardé six mois. Le bouton **Gérer
les cookies** reste sur la page, pour que le visiteur puisse changer d'avis.

## Traduire le bandeau

![L'onglet Consentements par défaut : texte de consentement et ligne française du bandeau cookies](images/08-consent-banner.webp)

Allez dans **Réglages → Valeurs par défaut** (*Settings → Default*), onglet
**Consentements par défaut** (*Consents default*), liste **Bandeau cookies**
(*Cookie banner*). Ajoutez une ligne par langue avec **Langue** (*Language*),
**Titre** (*Title*), **Texte** (*Text*), **Bouton « Accepter »** (*“Accept”
button*), **Bouton « Refuser »** (*“Reject” button*) et **Bouton « Gérer les
cookies »** (*“Manage cookies” button*).

Une ligne en français est obligatoire. Une page dont la langue n'a pas de
ligne affiche le bandeau en français.

Le même onglet contient le **Texte de consentement par défaut des
formulaires** (*Default consent text of the forms*) : la phrase affichée à
côté de la case à cocher des formulaires d'inscription (voir le
[chapitre 7](07-leads-and-requests.fr.md)).

## Code personnalisé et consentement

Un administrateur peut ajouter à une page un bloc **Code personnalisé**
(*Custom code*), par exemple un widget de chat ou un pixel de suivi. Chaque
bloc a un réglage :

- **Nécessite le consentement cookies** (*Needs cookie consent*) : le code ne
  s'exécute qu'après **Accepter** sur le bandeau. Utilisez-le pour tout ce
  qui dépose des cookies de suivi.
- **Essentiel** (*Essential*) : le code s'exécute toujours. Réservez-le aux
  widgets sans cookie de suivi.

Les éditeurs voient ces blocs, mais ne peuvent ni en ajouter ni les modifier.

## Pages légales

Chaque domaine sert une **politique de confidentialité** à `/privacy` et des
**mentions légales** à `/legal-notice`, dans la langue de la page qui y
mène. Trefle les construit à partir de trois sources :

1. **Réglages → Valeurs par défaut**, onglet **Entités légales** (*Legal
   entities*) : l'**Opérateur de l'installation** (*Operator of the
   installation*, la société qui fournit et héberge les sites) et ses
   **Sous-traitants** (*Processors* : nom, rôle, localisation, garanties pour
   les transferts hors UE ; cochez **Hébergeur des sites** (*Host of the
   sites*) sur l'hébergeur).
2. **Réglages → Valeurs par défaut**, onglet **Textes légaux** (*Legal
   texts*) : le modèle des deux textes, une ligne par langue. Des variables
   comme `{{owner.name}}` ou `{{suppliers}}` sont remplacées par les valeurs
   ci-dessus. Le texte d'aide du champ liste toutes les variables. Un
   paragraphe dont la variable est vide n'est pas affiché.
3. Le domaine lui-même, dans **Contenus → Domaines** : **Propriétaire du
   domaine** (*Domain owner* : qui publie le site et est responsable des
   données des leads) et, si besoin, **Paragraphes propres au domaine**
   (*Domain-specific paragraphs*). Si le propriétaire publie déjà ses propres
   textes ailleurs, remplissez **Politique de confidentialité propre
   (adresse)** (*Own privacy policy (address)*) ou **Mentions légales propres
   (adresse)** (*Own legal notice (address)*). Les liens mènent alors à ces
   adresses.

La colonne **Pages légales** (*Legal pages*) de la liste des domaines, et un
encadré en haut de chaque domaine, indiquent ce qui manque encore.

Les modèles sont un point de départ et ne constituent pas un avis juridique.
Faites-les relire.

**Contenus → Pages légales** (*Contents → Legal Pages*) est une archive en
lecture seule de chaque version publiée. Un enregistrement de consentement
renvoie à la version que la personne a vue.

## Page de mesure d'audience

Chaque domaine sert aussi `/audience-measurement`, une page qui explique les
tests A/B et leur mesure (voir le [chapitre 9](09-ab-tests.fr.md)). Il n'y a rien à remplir. La
page n'est pas indexée par les moteurs de recherche, et elle n'affiche ni
bandeau ni balises.

## Pour aller plus loin

- [Chapitre 7 : leads et demandes RGPD](07-leads-and-requests.fr.md)
- [Modèles juridiques (registres RGPD)](../README.md#legal-templates)
