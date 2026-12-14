<div align="center">

<img src="docs/assets/logo.svg" alt="" width="96" height="96">

# OpenPiston

**Le tableau de bord de votre recherche d’emploi.**
Auto-hébergé, il lit le dépôt Git où vous (ou vos agents) tenez vos offres, CV et lettres, et vous aide à suivre
chaque candidature. Il n’envoie jamais rien à personne.

[![CI](https://github.com/Loren844/openpiston/actions/workflows/ci.yml/badge.svg)](https://github.com/Loren844/openpiston/actions/workflows/ci.yml)
[![Image Docker](https://github.com/Loren844/openpiston/actions/workflows/image.yml/badge.svg)](https://github.com/Loren844/openpiston/actions/workflows/image.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-blue.svg)](LICENSE)

[Installation](docs/installation.md) · [Format du dépôt](docs/format-du-depot.md) · [Skills pour agents](skills/README.md) · [Utilisation](docs/utilisation.md) · [Sécurité](docs/securite.md)

<img src="docs/assets/captures/vue-ensemble.png" alt="Vue d’ensemble d’OpenPiston : compteurs d’offres, entonnoir de candidature, activité par semaine, dernières offres et tâches de la semaine" width="900">

</div>

## Pourquoi

Une recherche d’emploi sérieuse, c’est des dizaines d’offres, autant de CV et de lettres adaptés, des relances, des
entretiens. Beaucoup la tiennent dans un tableur ; de plus en plus la confient en partie à des agents IA qui
cherchent des offres et préparent les documents.

OpenPiston part d’une idée simple : **tout vit dans un dépôt Git privé**, en Markdown et en LaTeX, lisible par vous,
par vos agents et par l’historique de Git. OpenPiston le lit, le met en forme et y ajoute ce qu’un dépôt ne sait pas
faire : statuts, relances, contacts, agenda, statistiques, vérifications avant envoi.

## Principes

- **N’envoie jamais rien.** Ni candidature, ni message à un recruteur. Vous postulez vous-même ; OpenPiston
  enregistre que c’est fait. Même avec la réception d’e-mails activée, OpenPiston n’a aucun client SMTP et reste en
  lecture seule stricte (`EXAMINE` + `BODY.PEEK[]`).
- **N’invente rien.** Une information absente s’affiche « non indiqué ». Pas de salaire estimé, pas de date devinée.
- **Reste chez vous.** Un conteneur Docker sur votre réseau local, un mot de passe, aucune télémétrie, rien chargé
  depuis un CDN, aucun appel extérieur hors synchronisation de votre dépôt Git et lecture optionnelle d’un libellé
  IMAP. Pas d’exposition sur Internet : on y accède par VPN.
- **Le dépôt reste la source de vérité.** OpenPiston ne le modifie que par son éditeur, avec un commit local que vous
  relisez. Jamais de push automatique.

## Ce qu’il fait

| | |
| --- | --- |
| **Offres & triage** (`g o`, `g t`) | Lit le journal et les fiches du dépôt, fusionne une offre publiée sur plusieurs sites, détecte le mode de travail (télétravail, hybride, présentiel), signale l’expérience demandée, les grands groupes et vos cibles prioritaires. Ajoute des offres à la main, regroupe vos **sources de veille manuelle**, trie les nouvelles une par une au clavier (**mode Triage / Inbox** : `r`, `p`, `e`, `u`, `j`/`k`) et parcourt la liste filtrée en Précédente / Suivante depuis chaque fiche. |
| **Suivi, dormantes & comparateur** (`g c`) | Statut de chaque offre, date d’envoi, relances, notes, historique horodaté, en liste ou en **Kanban** (glisser-déposer). Détecte les **candidatures dormantes** (sans réponse depuis 7 à 30 jours) avec relance ou clôture rapide, enregistre le **motif de clôture** des refus, suit les **conditions & packages** (fixe, variable, avantages, notes de négociation) et **compare 2 à 4 offres côte à côte**. |
| **Messages — e-mails reçus** (`g i`) | Reçoit automatiquement les e-mails liés à vos candidatures en **lecture seule stricte** depuis un libellé Gmail dédié (ou tout dossier IMAP) avec tutoriel pas-à-pas intégré et choix libre du libellé. Affichage en **texte brut anti-tracking** (HTML et images distantes bloqués), rattachement automatique conservateur aux offres et contacts, détection des liens visio, affichage direct sur la fiche offre et la vue d’ensemble. |
| **Vérification avant envoi** | Le CV et la lettre côte à côte, une **checklist configurable**, et des contrôles automatiques : reste de modèle (`XXX`, `[Poste]`), lettre qui cite une autre entreprise, plus d’une page, plus de 450 mots, date trop ancienne, coordonnées absentes du CV. |
| **Documents, éditeur LaTeX & coffre à pièces** (`g d`) | Modifier un CV ou une lettre, compiler avec pdfLaTeX dans le conteneur, voir les erreurs à la ligne, relire les différences, enregistrer dans un commit local. **Coffre à pièces annexes** (diplômes, relevés, attestations, portfolio en PDF, image ou ZIP) avec aperçu intégré et rattachement aux offres. |
| **Entretiens, Briefing, tests techniques & agenda** (`g a`) | **Vue Briefing d’entretien** tout-en-un pendant l’appel (lien visio, interlocuteurs liés, questions cochables, aperçu CV/lettre, prise de notes en direct), suivi des **tests techniques / études de cas** avec date limite, relances, contacts à reprendre, vue « à faire cette semaine », export `.ics` et **abonnement calendrier** : un lien secret que votre téléphone relit tout seul, rappels compris. |
| **Modèles de messages** (`g l`) | Bibliothèque de modèles et réponses courtes ATS avec variables (`{{entreprise}}`, `{{poste}}`, `{{interlocuteur}}`, `{{date_candidature}}`), squelettes de départ volontaires, copie en 1 clic (jamais d’envoi) et accès contextuel pré-rempli depuis *Offres*, *Contacts* et *Messages*. |
| **Entreprises** (`g e`) | Une fiche par entreprise : catégorie (startup, PME, ETI, grand groupe, ESN, cabinet), tags, notes, alias, site, historique complet de ses offres et contacts, et création rapide d’offre/contact pré-remplis. |
| **Carte** (`g m`) | Planisphère sans rues ni tuiles : votre point de départ, les offres au centre de leur ville, cercles de distance, distance à vol d’oiseau. Un lieu vague ou ambigu reste à placer. Données embarquées, aucun service en ligne. |
| **Questions d’entretien** (`g q`) | Une banque de questions et de réponses préparées, proposées dans chaque entretien et dans le *Briefing* selon l’entreprise et le type, à cocher une fois posées. |
| **Contacts** (`g r`) | Recruteurs et personnes rencontrées, échanges notés, date pour reprendre contact, liens avec les offres et entretiens, ajout en 1 clic depuis un e-mail reçu. Rien n’est envoyé : c’est un carnet. |
| **Statistiques & export** (`g s`) | Entonnoir, taux de réponse et d’entretien, délais, candidatures par semaine, répartition par site, ville, mode de travail, type d’entreprise et motif de clôture. Chaque graphique a sa vue tableau, plus un **export des démarches** (CSV / Markdown) sur période. |
| **Profil** (`g p`) | Vos coordonnées à copier en un clic, vos CV, `profil.md` modifiable, vos cibles prioritaires, la liste des grands groupes et la **checklist avant envoi** personnalisable. |
| **Recherche globale** (`Ctrl + K`) | Offres (annonces, notes, entretiens, tests et packages compris), messages, entreprises, contacts, questions, modèles, pièces annexes, sources de veille, documents et pages, sans accents ni casse. |
| **Sauvegarde** (`g b`) | Copie quotidienne du suivi, export `.zip` complet de vos données (y compris modèles, pièces annexes et e-mails importés — vos identifiants IMAP dans `imap.json` restent volontairement exclus des archives), restauration vérifiée. |

Interface en français, thème clair et sombre, utilisable au téléphone et installable sur l’écran d’accueil,
raccourcis clavier (`g` puis une lettre).

<details>
<summary><strong>Plus de captures</strong></summary>

<br>

**Une offre** : entretiens, texte de l’annonce, analyse, suivi.
<img src="docs/assets/captures/offre.png" alt="Page d’une offre avec ses entretiens, le texte de l’annonce et le suivi">

**Vérification avant envoi** : checklist, contrôles automatiques, CV et lettre.
<img src="docs/assets/captures/verification.png" alt="Vérification avant envoi avec les contrôles automatiques et les PDF du CV et de la lettre">

**Éditeur** : source LaTeX à gauche, PDF à droite.
<img src="docs/assets/captures/editeur.png" alt="Éditeur LaTeX avec le source et l’aperçu PDF">

**Candidatures en tableau** : glisser une carte change son statut.
<img src="docs/assets/captures/kanban.png" alt="Vue tableau des candidatures, une colonne par statut">

**Carte** : point de départ, cercles de distance, offres par statut.
<img src="docs/assets/captures/carte.png" alt="Carte de l’Europe centrée sur Paris avec les cercles de distance et les offres">

**Entreprises** : catégorie, tags, offres et notes.
<img src="docs/assets/captures/entreprises.png" alt="Page Entreprises avec la liste et la fiche d’une entreprise">

**Questions d’entretien** : réponses préparées par thème.
<img src="docs/assets/captures/questions.png" alt="Banque de questions d’entretien classées par thème">

**Contacts** : échanges, prochaine prise de contact, offres liées.
<img src="docs/assets/captures/contacts.png" alt="Fiche d’un contact avec ses coordonnées, ses échanges et l’offre liée">

**Recherche globale** (`Ctrl + K`) : offres, contacts, documents.
<img src="docs/assets/captures/recherche.png" alt="Palette de recherche avec des offres, un contact et des documents">

**Agenda** et **statistiques**.
<img src="docs/assets/captures/agenda.png" alt="Agenda des entretiens et relances">
<img src="docs/assets/captures/statistiques.png" alt="Statistiques de candidature">

**Thème sombre.**
<img src="docs/assets/captures/vue-ensemble-sombre.png" alt="Vue d’ensemble en thème sombre">

</details>

## Comment ça marche

```mermaid
flowchart LR
    A["Vos agents IA<br/>(veille, CV, lettres)"] -- commits --> D[("Dépôt Git privé<br/>offres · cv · lettres · profil.md")]
    V["Vous"] -- commits --> D
    D -- "git pull" --> O["OpenPiston<br/>(Docker, réseau local)"]
    O -- "commit local<br/>(éditeur)" --> D
    M["Libellé Gmail / IMAP<br/>(optionnel)"] -. "lecture seule" .-> O
    O <--> S[("/data<br/>suivi, agenda, contacts, entreprises,<br/>questions, modèles, pièces, mails, carte")]
    U["Vous, par VPN"] -- navigateur --> O
```

1. Le dépôt contient un **journal** des offres (`offres/envoyees.md`), une **fiche** par offre, un **CV** et une
   **lettre** LaTeX par candidature, et votre **profil**. Le format est décrit dans
   [docs/format-du-depot.md](docs/format-du-depot.md).
2. OpenPiston le clone, le relit à chaque changement et le resynchronise régulièrement.
3. Ce que vous saisissez (statuts, relances, notes, entretiens, tests, packages, contacts, modèles, pièces, mails) va
   dans `/data`, jamais dans le dépôt.

## Skills pour vos agents

Le dossier [`skills/`](skills/README.md) contient des skills au format Agent Skills (`SKILL.md`), à donner à Claude
Code ou à tout autre agent pour qu’il écrive le dépôt exactement comme OpenPiston le lit :

| Skill | Rôle |
| --- | --- |
| [`openpiston-veille`](skills/openpiston-veille/SKILL.md) | Ajoute les offres au journal, écarte celles qui ne conviennent pas, rédige les fiches |
| [`openpiston-cv`](skills/openpiston-cv/SKILL.md) | Adapte le CV LaTeX à une offre et compile le PDF |
| [`openpiston-lettre`](skills/openpiston-lettre/SKILL.md) | Écrit la lettre d’une offre en respectant les contrôles avant envoi |
| [`openpiston-profil`](skills/openpiston-profil/SKILL.md) | Tient `profil.md` : coordonnées, objectif, compétences |

Elles reprennent les mêmes règles : ne jamais postuler à votre place, ne rien inventer, un identifiant stable par
offre.

## Démarrage rapide

**Pour essayer**, avec le dépôt d’exemple fictif fourni (Node 22) :

```sh
git clone https://github.com/Loren844/openpiston.git && cd openpiston
npm install
OPENPISTON_PASSWORD=essai-openpiston OPENPISTON_REPO=./exemple/depot OPENPISTON_DATA=./data npm run dev
```

Ouvrez <http://localhost:5173>, mot de passe `essai-openpiston`.

**Pour l’utiliser**, avec Docker, sur une machine de votre réseau (NAS, mini-PC, serveur) :

```sh
curl -O https://raw.githubusercontent.com/Loren844/openpiston/main/docker-compose.nas.yml
# remplissez OPENPISTON_GIT_URL, GIT_TOKEN et OPENPISTON_PASSWORD (voir docs/installation.md)
docker compose -f docker-compose.nas.yml up -d
```

Le conteneur clone votre dépôt avec un jeton GitHub en lecture seule, puis se synchronise tout seul. Le guide
complet (jetons, VPN, mises à jour, exemple pas à pas) est dans [docs/installation.md](docs/installation.md).

## Documentation

| | |
| --- | --- |
| [Installation](docs/installation.md) | Docker, jetons GitHub, VPN, mise à jour, variables d’environnement |
| [Format du dépôt](docs/format-du-depot.md) | Arborescence, identifiants, journal, fiches, CV et lettres, `profil.md` |
| [Utilisation](docs/utilisation.md) | Chaque page de l’application |
| [Skills](skills/README.md) | Faire écrire le dépôt par vos agents |
| [Sécurité](docs/securite.md) | Ce qu’OpenPiston ne fait jamais, mesures en place, signaler une faille |
| [Développement](docs/developpement.md) | Lancer le code, organisation, pile technique |
| [Contribuer](CONTRIBUTING.md) | Règles, branches, messages de commit |
| [Changelog](CHANGELOG.md) | Historique des versions |

## Pile technique

Node 22, Fastify, TypeScript · React 19, Vite, Tailwind CSS 4, Radix, TanStack Query, CodeMirror 6, pdf.js, Recharts,
d3-geo ·
Vitest · Docker avec TeX Live (pdfLaTeX). Aucune base de données : des fichiers JSON dans `/data`, écrits de façon
atomique.

## Feuille de route

Les idées pour la suite sont dans les [issues](https://github.com/Loren844/openpiston/issues). Proposez les vôtres ;
elles doivent respecter les [principes](#principes) : rien envoyé, rien inventé, rien hors de chez vous.

## Licence

[MIT](LICENSE).

Données embarquées pour la carte : fond [Natural Earth](https://www.naturalearthdata.com/) (domaine public : pays via
`world-atlas` ; lacs, fleuves, régions, zones urbaines et routes au 1:10m dans [`carte/natural-earth`](carte/natural-earth)) ; villes [GeoNames](https://www.geonames.org/) sous licence
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (via `all-the-cities`), réduites aux champs utiles (nom,
pays, département, population, coordonnées).
