# Changelog

Les versions suivent le [versionnage sémantique](https://semver.org/lang/fr/). Chaque version publiée a son image
`ghcr.io/loren844/openpiston:X.Y.Z`.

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
