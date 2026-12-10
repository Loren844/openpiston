# Installation

OpenPiston tourne dans un conteneur Docker, sur n’importe quelle machine de votre réseau local : NAS, mini-PC,
serveur maison. L’image publiée est en `linux/amd64` ; pour un Raspberry Pi ou une autre machine ARM, construisez-la
vous-même ([plus bas](#construire-limage-soi-même)). Il n’est **pas fait pour être exposé sur Internet** : on y
accède depuis le réseau local, ou de l’extérieur par un VPN.

- [1. Ce qu’il faut](#1-ce-quil-faut)
- [2. Deux jetons GitHub](#2-deux-jetons-github)
- [3. Démarrer le conteneur](#3-démarrer-le-conteneur)
- [4. Accès par VPN, jamais par Internet](#4-accès-par-vpn-jamais-par-internet)
- [Mise à jour](#mise-à-jour)
- [Exemple pas à pas : NAS UGREEN (UGOS Pro)](#exemple-pas-à-pas--nas-ugreen-ugos-pro)
- [Construire l’image soi-même](#construire-limage-soi-même)
- [Variables d’environnement](#variables-denvironnement)

## 1. Ce qu’il faut

- **Docker** avec Docker Compose. Rien d’autre : ni git, ni Node, ni LaTeX. L’image contient tout, y compris TeX Live
  (environ 500 Mo de plus) pour compiler les CV et lettres sans réseau.
- **Un dépôt Git privé** qui contient votre recherche d’emploi, au [format lu par OpenPiston](format-du-depot.md).
  Vos agents (ou vous) l’alimentent ; OpenPiston le clone et le lit. Les [skills](../skills/) expliquent ce format à un
  agent.

Au premier démarrage, le conteneur **clone lui-même** le dépôt dans son volume, puis le tient à jour : bouton
*Synchroniser*, et automatiquement toutes les `OPENPISTON_SYNCHRO_MINUTES` minutes.

## 2. Deux jetons GitHub

**a) Lecture de votre dépôt (pour le conteneur).** *Settings → Developer settings → Personal access tokens →
Fine-grained tokens → Generate new token* :

- *Repository access* : *Only select repositories* → votre dépôt de recherche d’emploi, et lui seul ;
- *Permissions → Contents* : *Read-only* (rien d’autre). *Read and write* seulement si vous activez l’envoi sur
  GitHub depuis l’éditeur (`OPENPISTON_PUSH_MANUEL`) ;
- *Expiration* : un an au plus, notez la date.

**b) Téléchargement de l’image, seulement si le paquet ghcr.io est privé.** Les jetons fine-grained ne gèrent pas
encore ghcr.io : *Tokens (classic) → Generate new token (classic)*, en cochant **uniquement `read:packages`**, puis
une fois sur la machine :

```sh
docker login ghcr.io -u VOTRE-COMPTE   # mot de passe : le jeton classic read:packages
```

Avec *Contents : Read-only*, aucun de ces jetons ne peut pousser ni modifier quoi que ce soit.

## 3. Démarrer le conteneur

Copiez [`docker-compose.nas.yml`](../docker-compose.nas.yml) dans un dossier de la machine, sous le nom
`docker-compose.yml`, et remplissez les lignes marquées `←` :

| Ligne | Valeur |
|---|---|
| `OPENPISTON_PASSWORD` | mot de passe de l’interface (12 caractères ou plus conseillés, 8 au minimum) |
| `OPENPISTON_SESSION_SECRET` | 64 caractères au hasard : `openssl rand -hex 32` |
| `GIT_TOKEN` | le jeton fine-grained en lecture seule |
| `OPENPISTON_GIT_URL` | l’adresse `https://` de votre dépôt, sans identifiant |
| `192.168.1.20` dans `ports` | l’adresse IP locale de la machine |
| `OPENPISTON_PUSH_MANUEL` (facultatif) | `"oui"` pour le bouton *Envoyer sur GitHub* de l’éditeur (jeton en écriture) ; `"non"` par défaut |
| `OPENPISTON_GIT_NOM`, `OPENPISTON_GIT_EMAIL` (facultatif) | auteur des commits faits par l’éditeur |

```sh
chmod 600 docker-compose.yml     # il contient le mot de passe et le jeton
docker compose up -d && docker compose logs -f
```

Les journaux doivent afficher `Dépôt cloné.` puis `à l’écoute sur 0.0.0.0:8080` (l’adresse dans le conteneur ; sur
la machine, le port n’est publié que sur l’IP choisie). Ouvrez `http://IP-de-la-machine:8080`. Si le clone échoue
(jeton expiré, faute de frappe), le message s’affiche dans la vue d’ensemble, carte *Lecture du dépôt* ; corrigez puis
cliquez sur *Synchroniser* pour réessayer.

**Où sont les données ?** Le clone et vos données vivent dans les volumes Docker `openpiston-depot` et
`openpiston-data`. Pour les voir dans un gestionnaire de fichiers (ou les sauvegarder avec le reste), remplacez-les par
des dossiers : `- ./depot:/repo` et `- ./data:/data`. Ils doivent être vides au départ et accessibles en écriture à
l’utilisateur 1000 du conteneur (`sudo chown 1000:1000 depot data`). La page *Données* de l’interface télécharge aussi
une sauvegarde `.zip` de `/data`.

## 4. Accès par VPN, jamais par Internet

- Le port est publié **sur une seule adresse du réseau local**, jamais sur `0.0.0.0`.
- **Ne créez aucune redirection de port** sur la box ou le routeur, et n’activez pas l’accès à distance du fabricant
  du NAS pour ce port.
- Depuis le téléphone, connectez-vous d’abord au VPN qui donne accès à votre réseau local (WireGuard, Tailscale, VPN de
  la box ou du NAS), puis ouvrez `http://IP-de-la-machine:8080`.
- Le trafic est en HTTP : il circule chiffré dans le tunnel VPN. Si vous mettez un reverse proxy HTTPS devant, le cookie
  de session reste `SameSite=Strict` et l’en-tête `Origin` est vérifié.
- **Application sur le téléphone** : en HTTP, *Ajouter à l’écran d’accueil* suffit (icône, plein écran). L’installation
  complète, avec service worker, demande HTTPS : un reverse proxy local avec un certificat reconnu par le téléphone
  (par exemple le HTTPS intégré de Tailscale, ou le reverse proxy du NAS), toujours sans ouvrir de port sur Internet.
  Voir [Installer sur le téléphone](utilisation.md#installer-sur-le-téléphone).

## Mise à jour

**Les offres, CV et lettres** : rien à faire. Le conteneur récupère le dépôt toutes les `OPENPISTON_SYNCHRO_MINUTES`
minutes et à chaque clic sur **Synchroniser**, puis relit seul les fichiers. Sans commit local, c’est une simple avance
rapide. Avec des commits faits par l’éditeur, ils sont replacés après ceux du dépôt (`git rebase`) ; si les deux
touchent les mêmes lignes, **rien n’est changé** et le conflit s’affiche dans la page *Documents*. Aucune fusion n’est
jamais faite en douce.

**L’application elle-même** : chaque modification de `main` publie une nouvelle image `latest`.

```sh
docker compose pull && docker compose up -d
```

Les volumes sont conservés. Pour figer une version, remplacez `latest` par une étiquette de version `X.Y.Z` (une par version
publiée, voir le [CHANGELOG](../CHANGELOG.md)) ou par `sha-<commit>`.

**Installé sous l’ancien nom « Veille » ?** Rien ne casse : les variables `VEILLE_…` restent lues quand la variable
`OPENPISTON_…` correspondante manque (le journal du conteneur liste celles à renommer), et la session comme les
brouillons de l’éditeur sont gardés. **Gardez vos noms de volumes** (`veille-depot`, `veille-data`) et le même projet
Compose : en changer crée des volumes vides, et le suivi n’apparaît plus.

## Mot de passe oublié

Le mot de passe n’est enregistré nulle part dans OpenPiston, ni dans `/data` ni dans le dépôt : c’est la valeur de
`OPENPISTON_PASSWORD` dans la configuration du conteneur. Il n’y a donc pas de lien de réinitialisation.

- **Le retrouver** : ouvrez le `docker-compose.yml` (ou le `.env`) sur la machine, ou, dans l’interface Docker du
  NAS, la configuration du projet ou du conteneur (variables d’environnement).
- **Le changer** : remplacez la valeur (8 caractères au moins) puis recréez le conteneur, `docker compose up -d` (ou
  *Redéployer* / *Reconstruire* le projet dans l’interface du NAS). Un simple redémarrage ne relit pas toujours le
  fichier.

Les données de `/data` et le dépôt sont conservés. Si `OPENPISTON_SESSION_SECRET` ne change pas, les sessions déjà
ouvertes restent valides jusqu’à leur expiration ; changez aussi ce secret pour déconnecter tous les appareils.

## Exemple pas à pas : NAS UGREEN (UGOS Pro)

Testé sur un UGREEN DXP2800. Le principe est le même sur Synology (Container Manager) ou QNAP (Container Station).

1. **SSH** (pour `docker login`, seulement si l’image est privée) : *Panneau de configuration → Terminal → activer
   SSH*, puis `sudo docker login ghcr.io -u VOTRE-COMPTE`.
2. Dans l’application **Docker** d’UGOS : *Projet → Créer*, choisissez un dossier (par ex.
   `/volume1/docker/openpiston`) et collez le contenu de `docker-compose.nas.yml`, rempli comme au point 3.
3. L’adresse IP du NAS est dans *Panneau de configuration → Réseau*.
4. *Déployer*, puis ouvrez `http://IP-du-NAS:8080` par le VPN. N’activez pas *UGREENlink* pour ce port.
5. Mise à jour : ouvrez le projet et choisissez *Mettre à jour l’image* (ou en SSH :
   `sudo docker compose pull && sudo docker compose up -d`).

## Construire l’image soi-même

Sans passer par ghcr.io, depuis un clone de ce dépôt :

```sh
cp .env.exemple .env      # remplissez OPENPISTON_PASSWORD, OPENPISTON_GIT_URL ou OPENPISTON_DEPOT…
docker compose up -d --build
```

Image multi-architecture, pour la publier dans votre propre registre :

```sh
docker buildx build --platform linux/amd64,linux/arm64 -t registre.local/openpiston:latest --push .
```

## Variables d’environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `OPENPISTON_PASSWORD` | *(obligatoire)* | mot de passe de l’interface ; le conteneur refuse de démarrer s’il manque ou fait moins de 8 caractères |
| `OPENPISTON_SESSION_SECRET` | aléatoire au démarrage | clé de signature des sessions (32 caractères ou plus) ; sans elle, reconnexion à chaque redémarrage |
| `OPENPISTON_SESSION_DAYS` | `30` | durée d’une session, en jours |
| `GIT_TOKEN` | — | jeton GitHub pour cloner et synchroniser ; jamais écrit sur disque |
| `OPENPISTON_GIT_URL` | — | dépôt à cloner (`https://`, sans identifiant) ; vide : le dossier `/repo` est utilisé tel quel |
| `OPENPISTON_GIT_BRANCHE` | `main` | branche suivie |
| `OPENPISTON_SYNCHRO_MINUTES` | `0` | synchronisation automatique (5 minutes au moins ; `0` : désactivée) |
| `OPENPISTON_PUSH_MANUEL` | `non` | `oui` : bouton *Envoyer sur GitHub* dans l’éditeur (jamais de push automatique) |
| `OPENPISTON_GIT_NOM`, `OPENPISTON_GIT_EMAIL` | `OpenPiston (éditeur du dashboard)`, `openpiston@localhost` | auteur des commits locaux de l’éditeur |
| `OPENPISTON_WATCH_POLLING` | `0` | `1` si les changements de fichiers ne sont pas détectés (partage réseau) |
| `OPENPISTON_REPO`, `OPENPISTON_DATA` | `/repo`, `/data` | dossiers dans le conteneur (à ne changer qu’en développement) |
| `OPENPISTON_HOST`, `OPENPISTON_PORT` | `0.0.0.0`, `8080` | écoute dans le conteneur ; c’est la ligne `ports` du compose qui limite l’accès |
| `TZ` | — | fuseau horaire (`Europe/Paris`), utilisé pour les dates du jour |

`docker-compose.yml` (construction locale) lit en plus `OPENPISTON_BIND_IP`, `OPENPISTON_PORT_HOTE`,
`OPENPISTON_DEPOT`, `OPENPISTON_DONNEES`, `PUID` et `PGID` depuis `.env` : voir [`.env.exemple`](../.env.exemple).
