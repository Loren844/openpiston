# Changelog

Les versions suivent le [versionnage sémantique](https://semver.org/lang/fr/). Chaque version publiée a son image
`ghcr.io/loren844/openpiston:X.Y.Z`.

## 7.4.0 — 2026-12-14

### Ajouté

- **Agenda : abonnement calendrier pour le téléphone.** *S’abonner sur le téléphone* crée un lien secret
  (`/api/abonnement/<jeton>.ics`) que le calendrier de l’iPhone, du Mac ou d’Android (via ICSx⁵) relit tout seul :
  entretiens, tests techniques, relances et contacts à reprendre se mettent à jour sans export. Rappels optionnels
  (entretien 1 h avant, le reste à 9 h le jour même). Le jeton (256 bits) se régénère ou se désactive, est limité en
  essais et reste hors des sauvegardes `.zip`. C’est le téléphone qui va chercher le flux, par le réseau local ou le
  VPN : aucun service de calendrier en ligne n’est appelé.

### Corrigé

- **Dialogues larges écrasés sur ordinateur** depuis la refonte mobile (7.2.0) : *Copier un modèle de message*,
  coffre à pièces, différences de l’éditeur, fiches entreprise et contact, etc. restaient à la largeur d’une petite
  fenêtre, avec des libellés qui se chevauchaient. Ils retrouvent leur largeur prévue.
- **`npm run dev`** : la connexion et toute modification échouaient sur « Origine refusée » (le proxy de Vite 8
  réécrivait l’en-tête `Host`).

## 7.3.0 — 2026-12-14

### Ajouté

- **Messages : filtre Gmail généré.** Un fichier de filtres à importer dans Gmail (*Filtres et adresses bloquées →
  Importer des filtres*) pose le libellé lu par OpenPiston sur les e-mails envoyés à l’alias `+candidatures` et sur
  ceux des entreprises suivies, même envoyés à l’adresse habituelle. Les domaines ne sont jamais devinés : ils
  viennent du site d’une fiche entreprise, de l’e-mail d’un contact ou d’un message déjà rattaché, et se décochent un
  par un. Plateformes de recrutement (Workday, Greenhouse, Lever…) en option. Aussi copiable comme recherche Gmail.
  OpenPiston reste en lecture seule : c’est vous qui importez le fichier.

### Modifié

- L’exemple d’alias Gmail devient `votreadresse+candidatures@gmail.com` (toutes les adresses ne sont pas
  `prenom.nom`) ; sans adresse saisie, le bouton de copie est désactivé.

## 7.2.0 — 2026-12-12

### Amélioré

- **Refonte complète de l’expérience mobile & PWA** (#18) :
  - **Barre de navigation basse fixe** sur téléphone (*Accueil*, *Offres*, *Suivi* avec badge relances, *Messages* avec
    badge non-lus, *Plus*), gestion des zones sûres (`safe-area-inset-top/bottom`) et **tiroir latéral scrollable**.
  - **Modales en bottom-sheet scrollables** (`max-h-[90dvh]`) ancrées en bas sur mobile et palette de recherche globale
    adaptée au téléphone.
  - **Anti-zoom iOS & confort tactile** : champs et listes à 16 px sur mobile, boutons agrandis au doigt, `touch-action:
    manipulation` et suppression des débordements horizontaux.
  - **Offres** : ajout d’un **sélecteur de tri mobile** (date, statut, entreprise, poste, ville, distance, contrat +
    inversion asc/desc), filtres en colonne unique avec libellés de dates, et cartes mobiles enrichies.
  - **Triage (`g t`)** : **barre de décision fixe au pouce** juste au-dessus de la navigation basse (*Écarter*,
    *Retenir*, *Postuler*, *Passer*).
  - **Candidatures** : **Kanban avec `scroll-snap`** colonne par colonne + **pilules de saut rapide** en haut et
    flèches agrandies ; colonne **Critère `sticky left-0`** dans le Comparateur ; sélecteur de vue pleine largeur.
  - **Vue d’ensemble, Offre, Messages & Agenda** : suppression des écrasements de titres par les badges sur écran
    étroit, onglets *Messages* défilables horizontalement et boutons d’actions principaux adaptés mobile.

## 7.1.0 — 2026-12-12

### Ajouté

- **Messages — réception automatique des e-mails de candidatures en lecture seule (`g i`)** (#17) :
  - Client IMAP-TLS autonome (zéro dépendance externe) strictement en **lecture seule** (`EXAMINE` + `BODY.PEEK[]`) :
    aucun client SMTP, aucune commande de modification ou de suppression, ne touche même pas au statut lu dans Gmail.
  - Guide pas-à-pas Gmail intégré directement dans la page *Messages* : création et choix libre du nom du libellé
    (avec sélection en 1 clic parmi les libellés détectés au test), filtre automatique via l’alias `+candidatures`,
    création du mot de passe d’application Google et encart détaillant pourquoi la connexion est sûre.
  - Affichage en **texte brut anti-tracking** (HTML, scripts et images distantes bloqués), détection des liens visio
    (Meet, Teams, Zoom, Whereby, Webex) et liste des pièces jointes.
  - Moteur de **rattachement automatique conservateur** (`auto` / `suggestion` / `manuel`) aux offres et contacts
    selon le contact connu, le domaine pro de l’expéditeur (hors webmails et ATS génériques) ou le nom de l’entreprise.
  - Intégrations complètes : badge de messages non lus dans le menu latéral, carte *Messages* sur la *Vue d’ensemble*,
    carte *E-mails reçus* sur chaque fiche *Offre*, ajout 1 clic aux *Contacts*, accès aux *Modèles de réponse*, et
    indexation dans la recherche globale `Ctrl + K`.
  - Sécurité stockage : e-mails importés dans `/data/mails.json` (inclus dans la sauvegarde `.zip`, lecture seule `423`
    si corrompu) ; identifiants isolés dans `/data/imap.json` (droits `0600`), **volontairement exclus des sauvegardes
    `.zip`** et jamais exposés par l’API. Variables d’environnement `OPENPISTON_IMAP_*` optionnelles.

### Modifié

- Mise à jour complète de `README.md` et `docs/utilisation.md` avec l’ensemble des fonctionnalités des versions 6.2, 7.0 et 7.1.

## 7.0.0 — 2026-12-11

### Ajouté

- **Mode Triage / Inbox (`g t`) et navigation Précédente / Suivante** (#7, #10) : file de tri rapide des nouvelles
  offres une par une au clic ou au clavier (`r` retenir, `p` à postuler, `e` écarter avec motif rapide, `u` annuler,
  `j`/`k` ou `←`/`→` passer/précédente), et navigation directe Précédente / Suivante depuis chaque fiche offre.
- **Liaisons transversales** (#9, #11) : contacts du carnet rattachables aux entretiens (`contactIds`), suggestion en
  un clic des contacts déjà enregistrés chez la même entreprise, bandeau d’historique des autres offres et notes de la
  fiche entreprise sur la page d’une offre, création rapide d’offre/contact pré-remplis depuis *Entreprises*, liens
  visio cliquables et contacts liés dans l’*Agenda*, et sources de veille indexées dans `Ctrl + K`.
- **Candidatures dormantes (ghosting) & motifs de clôture** (#8, #12) : détection des candidatures sans réponse ni
  relance depuis un seuil configurable (7, 14, 21 ou 30 jours) dans la vue d’ensemble, *Candidatures* (liste et Kanban)
  et sur la fiche offre, avec actions manuelles rapides (*Programmer une relance* / *Clôturer sans réponse*) ; motif de
  clôture facultatif et précision libre sur les refus, avec répartition dans *Statistiques*.
- **Bibliothèque de modèles de messages & réponses courtes ATS (`g l`)** (#4, #13) : création et gestion de modèles
  avec variables `{{entreprise}}`, `{{poste}}`, `{{interlocuteur}}`, `{{date_candidature}}` (ou libres — jamais
  devinées), 4 squelettes de départ volontaires, copie en un clic (OpenPiston n’envoie jamais rien), accès contextuel
  prérempli depuis les fiches *Offre* et *Contact*, indexation `Ctrl + K`. Gardée dans `/data/modeles.json` et comprise
  dans la sauvegarde.
- **Vue « Briefing d’entretien » tout-en-un pendant l’appel** (#3, #14) : vue dédiée `/offres/:id/entretiens/:entretienId`
  accessible depuis *Offre*, *Agenda* et *À faire cette semaine*, regroupant lien visio/lieu, interlocuteurs avec copie
  rapide des coordonnées, notes de préparation éditables, banque de questions filtrée (*attendues* / *à poser*) avec
  case *posée*, contexte poste & entreprise, aperçu PDF intégré du CV et de la lettre, accès aux modèles de
  remerciement, et prise de notes *Compte rendu* en direct avec sauvegarde automatique dans `/data/suivi.json`.
- **Coffre à pièces annexes & suivi des tests techniques** (#5, #15) :
  - Coffre local sur *Documents* (`/data/pieces.json` + `/data/pieces/`) pour diplômes, relevés de notes, lettres de
    recommandation, attestations et portfolio (PDF, PNG, JPEG, WebP, ZIP ; 15 Mo max, vérifiés par *magic bytes*),
    aperçu intégré PDF/images, téléchargement 1 clic, rattachement aux offres, sauvegarde/restauration `.zip` stricte
    et indexation `Ctrl + K`.
  - Suivi des tests techniques et études de cas dans `/data/suivi.json` (titre, type, statut rapide, date limite, lien
    cliquable/copiable, consignes & débriefing Markdown), intégré automatiquement à l’*Agenda*, *À faire cette semaine*
    et l’export `.ics`.
- **Comparateur d’offres & suivi des packages** (#6, #16) : bloc structuré *Conditions & package* sur chaque fiche
  offre (salaire fixe brut annuel, variable, intéressement, avantages, télétravail confirmé, date de début, date limite
  de réponse, notes de négociation — tous facultatifs, sans aucune estimation de net) et onglet **Comparateur** dans
  *Candidatures* pour comparer 2 à 4 offres côte à côte (avec distance depuis *Carte* et mention explicite `non indiqué`).

### Modifié

- L’API et `/data` gagnent de nouveaux fichiers sauvegardés (`modeles.json`, `pieces.json`, `pieces/`) ainsi que des
  champs étendus sur `suivi.json` (`motifCloture`, `detailCloture`, `entretiens[].contactIds`, `tests`, `package`). Les
  données `/data` des versions 6.x restent lues sans aucune migration.

## 6.2.0 — 2026-12-11

### Ajouté

- **Mode de travail** : détection stricte du télétravail, de l’hybride et du présentiel dans les offres (sans deviner
  ni confondre avec des mentions techniques comme « véhicules hybrides » ou « cloud hybride »), affichage avec extrait
  source sur la page d’une offre et filtre dédié sur *Offres*.
- **Checklist avant envoi configurable** : personnalisation des points exigés avant de passer une offre en
  *candidature faite* (modifier, réordonner, ajouter, supprimer, réinitialiser par défaut) depuis *Profil → Checklist
  avant envoi*. Gardée dans `/data/checklist.json` et comprise dans la sauvegarde.
- **Sources de veille manuelle** : panneau pliable *Offres → Sources de veille* pour regrouper ses recherches
  sauvegardées et pages carrières, triées de la moins récemment consultée à la plus récente, avec marquage à la date du
  jour au clic (aucun appel réseau côté serveur). Gardées dans `/data/sources.json` et comprises dans la sauvegarde.
- **Statistiques de conversion** : carte *Taux d’entretien*, répartition *Par mode de travail* et affichage des taux
  de réponse et d’entretien dans les infobulles et tableaux par site, type d’entreprise, mode de travail, ville et
  contrat.
- **Export des démarches** (*Statistiques → Exporter les démarches…*) : export local dans le navigateur sur une période
  choisie en CSV (UTF-8 BOM, séparateur `;`, protection contre l’injection de formules tableur) ou en bilan Markdown
  téléchargeable et copiable.

### Corrigé

- Retrait des dernières mentions personnelles dans la checklist par défaut et les placeholders de l’interface.
- Correctifs serveur et interface : gestion des URLs mal encodées, export `.ics`, droits de fichiers, suppression
  d’offres manuelles, rafraîchissement des caches, formulaires et affichages.

## 6.1.0 — 2026-12-10

### Ajouté

- **Carte** : noms des villes pour se repérer (les plus peuplées d’abord, sans chevauchement, plus nombreux en
  zoomant), zoom jusqu’à quelques kilomètres, ouverture sur une région d’environ 900 km autour du départ, cercles de
  5 à 2000 km choisis selon le zoom, échelle, nom du point de départ.
- **Carte** : fond détaillé en zoomant (Natural Earth 1:10m, domaine public, environ 2,8 Mo compressés chargés à la
  demande) : côtes fines, zones urbaines, limites des régions et départements, fleuves, lacs, routes principales et
  autoroutes. Le fond est dessiné sur un canvas, seulement ce qui est visible : le déplacement reste fluide.
- Les fichiers de la carte sont servis compressés (gzip préparé à la construction).

### Modifié

- **Entreprises** : une liste déroulante filtrable remplace la longue liste de gauche ; flèches pour passer d’une
  entreprise à l’autre, fiche sur toute la largeur.
- **Connexion** : aide *Mot de passe oublié ?* (où se trouve `OPENPISTON_PASSWORD`, comment le changer), aussi dans
  le guide d’installation.
- **Entreprises** : les tags se choisissent dans une liste déroulante des tags existants ; un nouveau tag se crée
  sur demande et reprend l’existant s’il n’en diffère que par la casse ou les accents.
- **Déconnexion** : confirmation dans une fenêtre, puis retour direct à l’écran de connexion (il fallait recharger la
  page).

## 6.0.0 — 2026-12-10

### Ajouté

- **Entreprises** (page *Entreprises*, `g e`) : une fiche par entreprise avec ses offres, ses contacts, une
  catégorie (startup, PME, ETI, grand groupe, ESN, cabinet de conseil), des tags libres, des alias, un site et des
  notes. Les offres d’une même entreprise sont regroupées sans tenir compte de la casse, des accents ni de la forme
  juridique. Filtres catégorie et tag sur *Offres*, badge de catégorie sur chaque offre, lien vers la fiche depuis
  la page d’une offre. Gardées dans `/data/fiches-entreprises.json`.
- **Questions d’entretien** (page *Questions*, `g q`) : banque de questions et de réponses préparées en Markdown,
  par thème, entreprise et type d’entretien. Proposées dans la carte *Entretiens* de chaque offre, à cocher une fois
  posées. Questions courantes à ajouter d’un clic, sans réponse. Gardées dans `/data/questions.json`.
- **Carte** (page *Carte*, `g m`) : planisphère en projection Equal Earth, sans rues ni tuiles. Point de départ (ville
  ou clic), cercles à 50, 200 et 1000 km, offres au centre de leur ville colorées par statut, bulle avec les liens,
  liste du plus proche au plus loin. Un lieu vague, introuvable ou ambigu n’est jamais deviné : il reste *à placer*.
  Filtre et tri par distance à vol d’oiseau sur *Offres*. Gardée dans `/data/carte.json`.
- Frontières Natural Earth (domaine public) et villes GeoNames de plus de 1000 habitants (CC BY 4.0) embarquées dans
  l’image, préparées à la construction : aucun appel à un service de cartes ou de géocodage.
- Entreprises et questions dans la recherche globale. Les trois nouveaux fichiers de `/data` sont dans la sauvegarde.

### Modifié

- Le champ `Type d'entreprise` d’une fiche reconnaît toutes les catégories (« ETI », « start-up », « ESN »…), plus
  seulement « grand groupe ». La fiche la plus récente d’une entreprise vaut pour toutes ses offres.
- Dans les données de l’API, `classification.type` peut valoir `startup`, `pme`, `eti`, `esn` ou `cabinet` en plus de
  `grand_groupe` et `non_classee` ; `classification.origine` gagne `saisie` et `classification.tags` apparaît ; chaque
  offre a un `cleEntreprise`. Changement incompatible pour un outil qui lirait l’API, d’où la version majeure. Les
  fichiers du dépôt et de `/data` existants se lisent sans migration.
- La statistique *Type* répartit les offres par catégorie.

## 5.0.1 — 2026-12-10

### Modifié

- Plus aucune entreprise réelle dans le code, les données d’exemple, les tests ni la documentation, hors la liste
  des grands groupes proposée par défaut. Les offres d’exemple concernées passent à des entreprises inventées.
- La migration d’un `entreprises.json` d’avant la v5 n’ajoute plus de cible prioritaire : la liste est vide, comme
  sur une nouvelle installation. Si vous veniez d’une version antérieure, ajoutez vos cibles dans *Profil →
  Entreprises suivies* (un fichier déjà migré par la 5.0.0 garde les siennes).

## 5.0.0 — 2026-12-09

### Ajouté

- **Contacts et réseau** (page *Contacts*, `g r`) : fiche par personne, échanges datés, date pour reprendre contact
  (dans l’agenda et l’export `.ics`), liens avec les offres, carte *Contacts* sur la page d’une offre. Gardés dans
  `/data/contacts.json`, compris dans la sauvegarde.
- **Vue tableau (Kanban)** des candidatures : une colonne par statut, glisser-déposer ou flèches au clavier. Vers
  *Candidature faite*, la vérification avant envoi s’ouvre tant que la checklist n’est pas complète.
- **Recherche globale** (`Ctrl + K` / `⌘ + K`) : offres (annonce, notes, entretiens compris), contacts, documents et
  pages, dans le navigateur.
- **Application installable** : manifeste, icônes, service worker en HTTPS (interface seulement, jamais `/api`).
  Écran *Serveur injoignable* quand le réseau ou le VPN manque.
- **Cibles prioritaires configurables** dans la page *Profil* (carte *Entreprises suivies*), avec la liste des grands
  groupes. API `GET`/`PUT /api/entreprises`.

### Modifié

- `/data/entreprises.json` gagne une liste `ciblesPrioritaires`. **Migration automatique** : un fichier d’avant la v5
  reçoit l’ancienne cible codée en dur, que vous pouvez ensuite modifier ou retirer ; une nouvelle installation
  commence avec une liste vide.
- Dans les données de l’API, l’ancien booléen de `classification` qui marquait la cible codée en dur devient `classification.cible` (nom de la cible ou
  `null`). Seul changement incompatible, d’où la version majeure ; il ne touche que les outils qui liraient l’API.
- Le filtre de la page *Offres* s’appelle *Cibles prioritaires et grands groupes*, ce qu’il a toujours fait.

## 4.0.0 — 2026-12-09

Première version publique, dans ce dépôt. Aucune nouvelle fonction par rapport à la v4 privée : code et
documentation rendus génériques, données de test fictives.

### Ajouté

- Offres ajoutées à la main (salon, réseau, candidature spontanée), gardées dans `/data/offres.json`.
- Entretiens sur la page d’une offre, page Agenda et export `.ics`.
- Contrôles automatiques dans la vérification avant envoi (restes de modèle, entreprise citée, longueur, date,
  coordonnées, nombre de pages, PDF plus ancien que le `.tex`).
- Page Données : sauvegarde de `/data` en `.zip` et restauration vérifiée, avec copie de l’état précédent.
- Logo OpenPiston (piston), icône pour l’écran d’accueil.
- Skills pour les agents qui écrivent le dépôt (`skills/`), documentation complète (`docs/`).
- Workflows CI et publication de l’image avec étiquettes de version.

### Modifié

- Textes de l’interface sans référence à un matériel précis (« serveur » au lieu de « NAS »).
- `docker-compose.nas.yml` : volumes `openpiston-depot` et `openpiston-data` pour une nouvelle installation.

## Avant la publication

Développé dans un dépôt privé, sous le nom « Veille » jusqu’à la v3.

- **v3** : éditeur LaTeX (pdfLaTeX dans l’image, différences, commit local, envoi manuel désactivé par défaut) ;
  page Profil (coordonnées modifiables, sources de CV) ; renommage en OpenPiston, anciennes variables `VEILLE_…`
  toujours lues.
- **v2** : suivi des candidatures (statuts, checklist avant envoi, relances, notes, historique), statistiques.
- **v1** : lecture seule du dépôt (journal, fiches, CV et lettres), déduplication des sources, alertes d’expérience,
  conteneur qui clone le dépôt lui-même.
