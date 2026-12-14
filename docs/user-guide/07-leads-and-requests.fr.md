# 7. Leads et demandes RGPD

[English version](07-leads-and-requests.md) · [Tous les chapitres](README.fr.md)

**Qui** : les éditeurs consultent les leads et traitent les demandes ; seuls
les administrateurs corrigent un lead ou effacent les données de quelqu'un.

Un **lead** est une personne qui a envoyé le formulaire d'une page
d'inscription. Trefle garde, pour chacune, la preuve de son consentement, et
vous donne les outils pour répondre à ses droits RGPD.

## Ce que voit le visiteur

Le formulaire vérifie la saisie du visiteur avant tout enregistrement. Ici,
une adresse e-mail sans « @ » est envoyée : la page revient avec « Adresse
email invalide. » sous le champ, dans la langue de la page. Ce que le visiteur
a tapé est conservé, mais la case de consentement est à recocher. Aucun lead
n'est créé tant que le formulaire n'est pas valide.

![Un visiteur remplit le formulaire d'une page d'atterrissage avec une adresse e-mail sans « @ », l'envoie, et la page revient avec un message d'erreur sous le champ e-mail](images/07-leads-form-error.webp)

## Voir et filtrer les leads

![La liste des leads, avec les boutons d'export, le filtre de période et les colonnes](images/07-leads-list.webp)

**Leads → Leads** liste tous les leads, du plus récent au plus ancien :
**E-mail** (*Email*), **Page**, **Langue** (*Language*), **Statut du
consentement** (*Consent Status* : **Consenti** (*Consented*) ou **Retiré**
(*Withdrawn*)), **Confirmé (double opt-in) le** (*Opt In Confirmed At*),
**Doublon** (*Is Duplicate*), **Envoyé le** (*Submitted At*).

- **Rechercher** par adresse e-mail ou par domaine.
- **Choisir une période** (*Choose a period*) filtre sur la date de
  **Soumission** (*Submission*) ou de **Confirmation opt-in** (*Opt-in
  confirmation*).
- **Colonnes** et **Filtres** (*Columns*, *Filters*, en haut à droite)
  affichent d'autres champs ou filtrent sur n'importe lequel (page, langue,
  statut du consentement…).

## Exporter les leads

Au-dessus de la liste, **Export :** (*Export:*) propose **Leads consentis
(CSV)** (*Consented leads (CSV)* : le choix habituel, sans les personnes qui
ont retiré leur consentement) et **Tous les leads (CSV)** (*All leads
(CSV)*). Le fichier s'ouvre dans un nouvel onglet.

## Double opt-in

Une page d'inscription peut envoyer un e-mail qui demande à la personne de
confirmer son adresse. Le clic sur son lien enregistre la confirmation
(**Confirmé (double opt-in) le**).

1. Dans **Contenus → E-mails de conf.** (*Contents → Conf. emails*), créez
   l'e-mail : **Objet** (*Subject*), **Corps** (*Body* : il doit contenir
   `{{confirmUrl}}`, remplacé par le lien propre à la personne) et **Langue**
   (*Language*).
2. Dans la page, choisissez-le comme **E-mail de confirmation (opt-in)**
   (*Opt In Email*). L'e-mail doit être dans la langue de la page.

## Être prévenu des nouveaux leads

Dans **Réglages → Valeurs par défaut** (*Settings → Default*), onglet
**Général** (*General*) : cochez **Prévenir à chaque nouveau lead** (*Notify
on every new lead*) et remplissez **Adresses à prévenir** (*Addresses to
notify*). Le même onglet règle la **Conservation des leads (mois)** (*Lead
retention (months)*) : les leads plus anciens sont effacés automatiquement
(24 mois par défaut).

## Preuves de consentement

**Leads → Preuves de consentement** (*Consent records*) garde, pour chaque
lead, le texte exact du consentement et sa version, la date, l'adresse IP et
le navigateur, et la page vue. Elles ne se modifient pas : ce sont vos
preuves.

Les personnes retirent leur consentement avec le lien de désinscription de
chaque e-mail ou de la page de confirmation ; leur lead affiche alors
**Retiré** (*Withdrawn*).

## Répondre à une demande RGPD

![L'écran des demandes RGPD, avec la case de l'e-mail du demandeur et les boutons d'export et d'effacement](images/07-leads-requests.webp)

Quand quelqu'un demande à voir, corriger ou supprimer ses données :

1. **Enregistrez la demande.** Dans **Leads → Demandes RGPD**
   (*Data-subject requests*), cliquez sur **Créer un(e) nouveau ou nouvelle**
   (*Create New*) : **E-mail** (*Email*), **Type** (**Accès**, **Effacement**,
   **Rectification**, **Portabilité** ; *Access, Erasure, Rectification,
   Portability*), **Statut** (*Status* : **Reçue** (*Received*)), **Reçue le**
   (*Received At*). Les **Notes** ne contiennent aucune donnée personnelle.
   Cliquez sur **Sauvegarder** (*Save*).
2. **Agissez**, depuis l'encadré au-dessus de la liste des demandes : tapez
   l'**email du demandeur** (*requester's email*), puis
   - **Export accès / portabilité** (*Access / portability export*) : ouvre
     un fichier avec toutes ses données, à lui envoyer ;
   - **Effacer (administrateur)** (*Erase (Administrator)*) : efface toutes
     ses données, après deux confirmations. C'est irréversible ; les leads
     sont anonymisés, les chiffres restent justes.
   - **Rectification** : un administrateur ouvre le lead et le corrige.
3. **Clôturez la demande** : passez le **Statut** à **Traitée**
   (*Completed*) et remplissez **Traitée le** (*Completed At*).

## Pour aller plus loin

- [Chapitre 8 : bandeau cookies, consentement et Google Tag Manager](08-consent-and-tagging.fr.md)
- [Modèles juridiques (registres RGPD)](../README.md#legal-templates)
