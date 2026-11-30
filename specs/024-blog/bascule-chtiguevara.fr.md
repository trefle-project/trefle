# Bascule de chtiguevara.org vers Trefle (quickstart V8)

Procédure pas à pas pour l'opérateur, **après** la release qui contient
024-blog (PR #127 à #136). Rien ici ne fait partie du code : ce sont des
actions en production, sur Cloudflare et chez GoDaddy. Les étapes 1 à 4 se
font sans aucun risque pour l'ancien site ; la coupure réelle est à
l'étape 6 et dure le temps de la propagation DNS.

Situation de départ (relevée le 2026-11-27) :

| Domaine | Registrar | DNS aujourd'hui | Mail |
|---|---|---|---|
| `chtiguevara.org` | GoDaddy | WordPress.com (`ns1/ns2/ns3.wordpress.com`) | Google (`aspmx.l.google.com` …) |
| `chti-guevara.org` | GoDaddy | GoDaddy (`ns29/ns30.domaincontrol.com`), simple redirection | GoDaddy (`smtp.secureserver.net`, `mailstore1.secureserver.net`) |

Cible : le blog servi sur **`https://www.chtiguevara.org`** ;
`chtiguevara.org`, `chti-guevara.org` et `www.chti-guevara.org` redirigent
vers lui en gardant le chemin (research R10).

Le sitemap WordPress et l'export sont déjà sauvegardés dans
`~/Claude_projects/chtiguevara-export/` (`wordpress-sitemap.xml`,
`chtiguevara.WordPress.2026-11-27.xml`).

## 0. Avant de commencer

- Fait le 29/11/2026 : les 19 vidéos sont en ligne, publiques et lisibles dans
  un article, sur la chaîne YouTube. Le tableau des 19 correspondances
  (identifiant VideoPress → adresse YouTube) est dans
  `~/Claude_projects/chtiguevara-export/videos-youtube.tsv` (tâche T032).
- La release 024 est déployée (`infra/deploy/release.sh <tag>`), **et le
  Worker dans la même fenêtre** (`npm run deploy --workspace @trefle/edge`) :
  il laisse passer jusqu'à l'origine le flux, le sitemap, `robots.txt` et les
  anciennes adresses WordPress en `?p=…`.

## 1. Créer le domaine dans l'admin de production

Dans l'admin : **Domaines → Créer**.

- Nom d'hôte : `www.chtiguevara.org` ; libellé : `chtiguevara` ; langue par
  défaut : Français.
- **Blog** : activé ; titre `chtiguevara` ; sous-titre `Viv' Eul' Revolution !`.
- Identité du propriétaire pour les pages légales (021) : à compléter comme
  pour les autres domaines (l'admin indique ce qui manque).

## 2. Importer et publier

**Blog → Imports WordPress → Créer** : domaine `www.chtiguevara.org`,
Enregistrer, envoyer `chtiguevara.WordPress.2026-11-27.xml`, coller les 19
adresses YouTube de `videos-youtube.tsv` (chaque ligne en face de son
identifiant VideoPress), Enregistrer, **Lancer l'import**, lire le rapport, **Tout
publier**.

Attendu (comme en dev) : 88 articles, 2 pages, 4 catégories, 6 commentaires,
43 images, 4 sons, 238 redirections ; « Vidéos VideoPress sans nouvelle
adresse » vide.

## 2 bis. Habiller le blog comme en 2012

Dans **Médiathèque → Créer**, envoyer les 4 images de
`~/Claude_projects/chtiguevara-export/images-du-theme/` (texte alternatif :
« Logo chtiguevara.org », « Carte du Nord-Pas-de-Calais », « Terrils du
bassin minier », « Blason du Nord-Pas-de-Calais »).

Ouvrir `~/Claude_projects/chtiguevara-export/blog-chtiguevara.css` et
remplacer `ADRESSE-NPDC`, `ADRESSE-TERRILS` et `ADRESSE-BLASON` par
l'adresse (URL) de `npdc.png`, `chti-pays1.png` et `blason-npdc.png` dans la
médiathèque.

Dans **Domaines → www.chtiguevara.org → Blog** : **Logo du blog** =
`chtiguevara-276px.png` ; **CSS du blog** = le contenu du fichier ;
Enregistrer. Vérifier l'accueil, un article vidéo et la vue mobile.

## 2 ter. Réglages pour les moteurs de recherche

Dans **Domaines → www.chtiguevara.org → Blog** : **Articles par page** =
`20` (les plus anciens articles passent de 9 à 5 clics de l'accueil).

Dans **Blog → Catégories**, remplir la **Description** de chacune (elle
devient la description de la page de la catégorie) :

| Catégorie | Description |
|---|---|
| Photo | Les photos détournées de Chti Guevara : le Nord-Pas-de-Calais en montages, de SuperChti au Pirate de la Deule. Viv' Eul' Revolution ! |
| Video | Les vidéos de Chti Guevara : sketches et parodies en ch'ti sur la vie dans le Nord, du Pastis du Nord au Trou d'la Sécu. |
| Liens | Les trouvailles de Chti Guevara sur le Web : pubs, recettes, braderie de Lille, Côte d'Opale et tout ce qui fait parler du Nord. |
| Audio | Les sons de Chti Guevara : archives, chansons et messages en ch'ti, des Actualités Françaises de 1945 à Tchao Bébert. |

Dans **Blog → Catégories → Video**, **Ordre des articles** = « Du plus ancien
au plus récent » (les 19 vidéos, du 1er mai au 2 octobre 2012, sur une page).

## 2 quater. Supprimer les articles « Liens » aux liens morts

Vérification faite le 2026-11-28 sur les 43 articles « Liens » (59 liens) :
20 mènent à un site disparu, à une page introuvable, à une vidéo supprimée
ou privée, ou à un domaine racheté qui n'a plus rien à voir ; 2 autres sont
supprimés sur décision du 30/11/2026 (22 en tout). Les sites
changent avec le temps : juste avant la bascule, relancer la vérification
(elle relit les 43 articles sauvegardés dans `articles-liens.json`, teste
chaque lien et affiche CASSÉ / DOUTE / OK) et comparer à la liste.

```bash
cd /path/to/chtiguevara-export
python3 -I verifier-liens.py articles-liens.json resultat-liens.json
```

Dans **Blog → Articles**, filtrer sur la catégorie **Liens**, cocher les
articles ci-dessous et **Supprimer**. Leur adresse et leurs anciennes
adresses (`/?p=…`, pièces jointes) redirigent alors définitivement (301)
vers l'accueil du blog, et les liens « Précédent / Suivant » des autres
articles s'ajustent seuls.

| Article | Adresse | Raison |
|---|---|---|
| Hacking ! | `/2012/05/03/hacking` | page presidentielles.net presque vide (décision du 30/11) |
| Chtitelovestory.fr | `/2012/05/15/chtitelovestory-fr` | site disparu |
| Maroilles | `/2012/05/16/maroilles` | page France 2 disparue |
| Marietoutoule.com | `/2012/05/22/marietoutoule-com` | site disparu |
| Zef | `/2012/05/31/zef` | site disparu |
| Renaud I Bot Un D'mi | `/2012/06/07/renaud-i-bot-un-dmi` | vidéo YouTube supprimée |
| Dicochti | `/2012/06/20/dicochti` | site disparu |
| Acoute-ichi.com | `/2012/06/22/acoute-ichi-com` | site disparu |
| Chtribu.com | `/2012/06/26/chtribu-com` | site disparu |
| Chti' Médias | `/2012/06/29/chti-medias` | site disparu |
| Not' bassin minier | `/2012/07/02/not-bassin-minier` | La Voix du Nord refuse les robots (décision du 30/11) |
| Les Terrils à l'Unesco ! | `/2012/07/17/les-terrils-a-lunesco` | vidéo Dailymotion supprimée |
| Pasnimportequoi.com | `/2012/07/19/pasnimportequoi-com` | site disparu |
| Tuning Ch'ti | `/2012/07/27/tuning-chti` | site disparu + vidéo YouTube privée |
| Lien sur Touquet | `/2012/07/31/lien-sur-touquet` | vidéo YouTube supprimée |
| Gogole | `/2012/08/01/gogole` | page introuvable (404) |
| Braderie de Lille 2012 | `/2012/08/03/braderie-de-lille-2012` | domaine racheté (blog de voyage) |
| Les Deschiens : Ch'ti baston | `/2012/08/06/les-deschiens-chti-baston` | vidéo YouTube supprimée |
| Et Alors ! | `/2012/08/14/et-alors` | vidéo YouTube privée |
| La Canicule et la Bière | `/2012/08/22/la-canicule-et-la-biere` | page INA introuvable (404) |
| Pays du Nord Magazine | `/2012/09/11/pays-du-nord-magazine` | domaine racheté (blog de voyage) |
| Dédicace de Serge le Chti | `/2012/09/12/dedicace-de-serge-le-chti` | vidéo YouTube supprimée |

Gardés après vérification : Le Spotlight (le site a changé d'adresse, même
comedy club), videochti.fr.

## 3. Ajouter les deux zones à Cloudflare (sans changer encore les serveurs de noms)

Dans le tableau de bord Cloudflare (compte Trefle) : **Add a site** →
`chtiguevara.org` → plan **Free** ; puis de même pour `chti-guevara.org`.
Cloudflare recopie les enregistrements existants. **Ne pas encore changer
les serveurs de noms chez GoDaddy.**

Dans la zone `chtiguevara.org`, vérifier et corriger les enregistrements :

| Nom | Type | Valeur | Proxy |
|---|---|---|---|
| `chtiguevara.org` | MX ×7 | les serveurs Google recopiés (`aspmx.l.google.com` priorité 1, `alt1`/`alt2` priorité 5, `aspmx2…5.googlemail.com` priorité 10) | — |
| TXT éventuels (SPF, vérification Google) | TXT | recopiés tels quels | — |
| `chtiguevara.org` | A / AAAA de WordPress.com (192.0.78.x) | **à supprimer** (le script pose son propre enregistrement) | — |
| `www` | CNAME | `sites.example.com` | **DNS only (gris)** |
| `_acme-challenge.www` | CNAME | `acme-delegate.example.com` | DNS only |

Dans la zone `chti-guevara.org` : garder les MX/TXT de GoDaddy recopiés,
supprimer les A/CNAME de la redirection GoDaddy (le script les remplace).

## 4. Préparer Cloudflare for SaaS, Caddy et les redirections

Le jeton `CLOUDFLARE_REDIRECT_TOKEN` (zones `chtiguevara.org` et
`chti-guevara.org` : Zone Read, DNS Edit, Single Redirect Edit) va dans
`infra/cloudflare/secret.env` (voir `infra/cloudflare/README.md`).

Créer le nom d'hôte personnalisé :

```bash
cd /path/to/trefle
infra/cloudflare/add-client-domain.sh www.chtiguevara.org
```

Ajouter `www.chtiguevara.org` à `WEB_HOSTNAMES` dans `infra/.env`, puis
faire une release (Caddy obtient son certificat par DNS-01), comme pour
tout domaine client (`infra/deploy/README.fr.md` §7.4).

Poser les redirections, d'abord à blanc, puis pour de bon :

```bash
cd /path/to/trefle
infra/cloudflare/redirect-zone.sh chtiguevara.org https://www.chtiguevara.org --dry-run
infra/cloudflare/redirect-zone.sh chti-guevara.org https://www.chtiguevara.org --dry-run
```

```bash
cd /path/to/trefle
infra/cloudflare/redirect-zone.sh chtiguevara.org https://www.chtiguevara.org
infra/cloudflare/redirect-zone.sh chti-guevara.org https://www.chtiguevara.org
```

## 5. Dernières vérifications avant la coupure

- Le blog est publié en production (admin : 88 articles « Publié »).
- Dans la zone `chtiguevara.org`, les MX Google sont présents.

## 6. Changer les serveurs de noms chez GoDaddy (la coupure)

Chez GoDaddy, pour **chtiguevara.org** puis **chti-guevara.org** : **DNS →
Serveurs de noms → Modifier → Personnalisés**, remplacer par les deux
serveurs que Cloudflare indique pour chaque zone. Pour `chtiguevara.org`, il
faudra aussi retirer le domaine du site WordPress.com (WordPress.com →
Domaines) si GoDaddy ne laisse pas changer les serveurs de noms.

Attendre que Cloudflare affiche les zones **Active** (de quelques minutes à
quelques heures), puis relancer jusqu'à ce que les deux statuts soient
`active` :

```bash
cd /path/to/trefle
infra/cloudflare/add-client-domain.sh www.chtiguevara.org
```

Pendant ce délai, `www.chtiguevara.org` peut afficher une erreur de
certificat quelques minutes : c'est attendu.

## 7. Vérifier

Les redirections des domaines :

```bash
curl -sI "https://chtiguevara.org/2012/05/07/lensois-en-1998/?p=1" | grep -i '^location'
curl -sI "https://chti-guevara.org/category/photo/" | grep -i '^location'
curl -sI "https://www.chti-guevara.org/" | grep -i '^location'
```

Attendu : `https://www.chtiguevara.org/…` avec le même chemin (et `?p=1`).

Toutes les anciennes adresses, depuis le sitemap sauvegardé :

```bash
cd /path/to/trefle
node specs/024-blog/scripts/check-old-urls.mjs /path/to/chtiguevara-export/wordpress-sitemap.xml https://www.chtiguevara.org /path/to/chtiguevara-export/chtiguevara.WordPress.2026-11-27.xml
```

Attendu : `285 addresses: 285 OK`. Les adresses des 22 articles supprimés
à l'étape 2 quater mènent à l'accueil (celles qui finissent par `/` en deux
redirections permanentes, comptées à part par le script).

Le mail de `chtiguevara.org` : envoyer un message de test à une adresse du
domaine et vérifier qu'il arrive.

## 8. Après la bascule

- **Google Search Console** : ajouter la propriété `chtiguevara.org`
  (domaine), déclarer `https://www.chtiguevara.org/sitemap.xml`.
- **Vitesse réelle** : passer `https://www.chtiguevara.org` dans PageSpeed
  Insights (mobile), puis suivre le rapport « Pages » de Search Console les
  semaines suivantes.
- **WordPress.com** : une fois tout vérifié (quelques jours), fermer le site.
  Ne pas supprimer le compte avant d'être sûr de ne plus avoir besoin de
  l'export.
- Le domaine `chti-guevara.org` et sa redirection GoDaddy ne servent plus :
  la redirection est désormais chez Cloudflare.

## Retour arrière

Tant que le site WordPress.com n'est pas fermé : chez GoDaddy, remettre les
serveurs de noms d'origine (`ns1/ns2/ns3.wordpress.com` pour
`chtiguevara.org`, `ns29/ns30.domaincontrol.com` pour `chti-guevara.org`).
L'ancien site revient tel quel après propagation.
