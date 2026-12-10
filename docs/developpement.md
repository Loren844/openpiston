# Développement

## Démarrer

Node 22 et npm. pdflatex est facultatif : sans lui, l’éditeur ne peut pas compiler et les tests de l’éditeur
utilisent un faux pdflatex.

```sh
npm install
npm run exemple:pdf     # facultatif : régénère les PDF de l'exemple (pdflatex requis)
OPENPISTON_PASSWORD=motdepasse-dev \
OPENPISTON_REPO=./exemple/depot \
OPENPISTON_DATA=./data \
OPENPISTON_PORT=8080 \
npm run dev
```

L’interface est sur <http://localhost:5173> (Vite relaie `/api` vers le port 8080). `./data` est ignoré par git.
`exemple/depot` n’est pas un clone : `profil.md` y est en lecture seule et l’éditeur ne peut pas enregistrer. Pour
tout essayer, copiez-le ailleurs et faites-en un dépôt git (`git init && git add -A && git commit -m init`).

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | API (tsx watch) et interface (Vite) ensemble |
| `npm test` | Tests Vitest : parseur, API, suivi, synchronisation git, éditeur, sauvegarde |
| `npm run typecheck` | `tsc --noEmit` sur le serveur, l’interface et les types partagés |
| `npm run build` | Interface dans `dist/web`, serveur en un fichier `dist/server.mjs` (esbuild), villes de la carte dans `dist/geo` (`scripts/preparer-carte.mjs`, depuis `all-the-cities` ; frontières depuis `world-atlas`) |
| `npm start` | Lance la version construite |
| `npm run exemple:pdf` | Recompile les CV et lettres de `exemple/depot` |

## Organisation du code

```
server/            API Fastify (Node 22)
  main.ts          point d’entrée
  config.ts        variables d’environnement
  auth.ts          mot de passe et cookie de session signé
  app.ts           routes /api/…
  depot.ts         clone, relecture automatique, git pull
  parse/           lecture du dépôt : journal, fiches, documents, profil, expérience, salaire, URL
  suivi.ts         /data/suivi.json (statuts, relances, notes, entretiens, historique)
  manuelles.ts     offres ajoutées à la main (/data/offres.json)
  infos.ts         coordonnées et CV ajoutés dans OpenPiston (/data/infos.json, /data/cv)
  contacts.ts      carnet de contacts (/data/contacts.json)
  agenda.ts        export .ics (entretiens, relances, contacts à reprendre)
  editeur.ts       lecture et enregistrement des .tex et de profil.md (commit local)
  latex.ts         compilation pdflatex isolée
  controles.ts     contrôles avant envoi
  sauvegarde.ts    zip de /data (écriture et lecture maison, sans dépendance)
  __tests__/       tests, et fixtures/ (journaux fictifs dans les deux formats)
shared/types.ts    types communs au serveur et à l’interface
web/src/           interface React
web/public/        fichiers servis tels quels : icônes, manifeste, service worker (sw.js)
  pages/           une page par écran
  components/      composants (ui/ : boutons, cartes, dialogues dans le style shadcn/ui)
  lib/             appels API, statistiques, agenda, Kanban, recherche, diff, brouillons
exemple/depot/     dépôt fictif complet (Camille Exemple)
scripts/           build du serveur, copie de pdf.js, génération des PDF d’exemple
```

## Pile technique

- **Serveur** : Node 22, Fastify 5, TypeScript, chokidar (surveillance du dépôt), git en ligne de commande.
- **Interface** : React 19, Vite, Tailwind CSS 4, composants dans le style shadcn/ui (Radix), TanStack Query,
  React Router, CodeMirror 6 (éditeur), pdf.js (aperçu), Recharts (graphiques), lucide (icônes), police Inter servie
  en local.
- **Image** : Debian slim, TeX Live (pdflatex et les paquets courants des CV), utilisateur non root.
- Les couleurs des graphiques sont lisibles par les daltoniens en thème clair et sombre ; chaque graphique a une vue
  tableau.

## Image Docker

```sh
docker build -t openpiston .
# multi-architecture, pour la publier dans un registre :
docker buildx build --platform linux/amd64,linux/arm64 -t registre.local/openpiston:latest --push .
```

Le workflow `image.yml` publie `ghcr.io/<propriétaire>/openpiston` à chaque push sur `main` (`latest`, `sha-…`) et à
chaque tag `vX.Y.Z`.

## Règles du projet

À respecter dans toute contribution (voir aussi [CONTRIBUTING.md](../CONTRIBUTING.md)) :

- aucune action vers l’extérieur au nom de l’utilisateur (candidature, message, push automatique) ;
- une donnée absente reste « non indiqué » ;
- aucune ressource chargée depuis Internet, aucune télémétrie ;
- le dépôt n’est modifié que par l’éditeur, avec un commit local ;
- jamais de données personnelles réelles dans les tests ou l’exemple.
