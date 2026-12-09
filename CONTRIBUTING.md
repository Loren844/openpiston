# Contribuer

Merci de votre intérêt. OpenPiston est un petit projet : ouvrez une issue avant un gros changement, pour en parler.

## Règles du projet

Une contribution ne doit jamais :

- envoyer quoi que ce soit au nom de l’utilisateur (candidature, message, push automatique) ;
- afficher une valeur devinée : une donnée absente reste « non indiqué » ;
- charger une ressource depuis Internet ou ajouter de la télémétrie ;
- modifier le dépôt de l’utilisateur ailleurs que dans l’éditeur (commit local, relu avant) ;
- ajouter des données personnelles réelles, y compris dans les tests (voir `server/__tests__/fixtures/LISEZMOI.md`).

## Mettre en place

Voir [docs/developpement.md](docs/developpement.md). Avant d’ouvrir une pull request :

```sh
npm run typecheck
npm test
npm run build
```

## Branches

`type/sujet-court`, en minuscules avec des tirets : `feat/recherche-globale`, `fix/date-relance`,
`docs/installation-arm`. Partez de `main` à jour.

## Messages de commit

[Conventional Commits](https://www.conventionalcommits.org/fr/) :

```
type(portée): résumé à l’impératif, en minuscules

Corps facultatif : pourquoi, pas comment.
```

| Type | Pour |
| --- | --- |
| `feat` | une fonction nouvelle |
| `fix` | une correction |
| `docs` | la documentation seule |
| `refactor` | du code réorganisé sans changement de comportement |
| `test` | des tests |
| `build` | Dockerfile, dépendances, scripts de construction |
| `ci` | les workflows |
| `chore` | le reste (configuration, nettoyage) |

Portées courantes : `parse`, `suivi`, `editeur`, `profil`, `agenda`, `sauvegarde`, `ui`, `image`, `skills`.
Un changement incompatible porte `!` (`feat(parse)!: …`) et un paragraphe `BREAKING CHANGE:`.

## Langue

L’interface, la documentation et les messages de commit sont en français.
