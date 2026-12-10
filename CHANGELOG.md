# Changelog

Les versions suivent le [versionnage sémantique](https://semver.org/lang/fr/). Chaque version publiée a son image
`ghcr.io/loren844/openpiston:X.Y.Z`.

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
