---
name: openpiston-cv
description: Adapte le CV LaTeX d'une personne à une offre précise, dans un dépôt lu par OpenPiston (cv/<ID>.tex et cv/<ID>.pdf compilés avec pdflatex). À utiliser pour préparer le CV d'une candidature à partir de la fiche de l'offre et de profil.md.
---

# CV adapté à une offre, pour OpenPiston

Tu prépares le CV d'une candidature : `cv/<ID>.tex` et son PDF `cv/<ID>.pdf`, où `<ID>` est l'identifiant de l'offre
dans `offres/envoyees.md` (format `AAAA-MM-JJ_entreprise_poste`). OpenPiston rattache le CV à l'offre par ce nom et
le contrôle avant envoi.

## Règles absolues

- **Rien d'inventé.** Chaque expérience, compétence, date ou résultat vient de `profil.md`, du CV de base ou de ce
  que l'utilisateur t'a dit. Tu choisis, ordonnes et reformules ; tu n'ajoutes pas.
- **Tu n'envoies rien.** Le CV est relu par l'utilisateur, dans OpenPiston, avant toute candidature.
- Une information inconnue ne s'écrit pas (pas de « niveau B2 » supposé, pas de chiffre arrondi à la hausse).

## Méthode

1. Lis `profil.md`, la fiche `offres/<ID>.md` (sections *Texte de l'offre*, *Adéquation*, *Angle*) et le CV de base
   (`cv/cv-fr-AAAA-MM.tex` ou `.pdf`, le plus récent).
2. Pars du CV de base ou d'un modèle `cv/_squelette-….tex`. Garde sa mise en page.
3. Mets en avant ce que l'offre demande et que la personne a vraiment : titre du CV, ordre des expériences,
   compétences citées dans l'annonce en premier.
4. Compile, vérifie, commite.

## Contraintes LaTeX

- **pdfLaTeX** uniquement, sans `-shell-escape` (pas de `minted`, pas de `\write18`). Pas de XeLaTeX, pas de
  LuaLaTeX, pas de `fontspec`.
- Paquets disponibles : ceux de TeX Live `latex-base`, `latex-recommended`, `latex-extra`, `fonts-recommended`,
  `lang-french`, plus `cm-super` et `lmodern` (`geometry`, `babel` français, `hyperref`, `enumitem`, `titlesec`,
  `marvosym`, `xcolor`, `tabularx`, `parskip`…). Rien à télécharger. `fontawesome5` n'y est pas (il est dans
  `fonts-extra`) : pour des icônes, utilise `marvosym`.
- `\usepackage[utf8]{inputenc}` et `\usepackage[T1]{fontenc}` pour les accents.
- Pas de fichier lu par chemin absolu ni avec `..` : tout ce que le `.tex` utilise est dans le même dossier.
- Compile avec `pdflatex -interaction=nonstopmode -halt-on-error cv/<ID>.tex` (dans `cv/`), puis supprime
  `.aux`, `.log`, `.out` : seuls le `.tex` et le `.pdf` vont dans le dépôt.

## Ce que vérifie OpenPiston avant l'envoi

Respecte-le d'emblée :

- **Une seule page.**
- **Aucun reste de modèle** : `XXX`, `TODO`, `TBD`, `À COMPLÉTER`, `[Entreprise]`, `[Poste]`, `<nom>`…
- **E-mail et téléphone identiques à ceux de `profil.md`.**
- **Le PDF est plus récent que le `.tex`** : recompile après toute modification.
- Pas de nom d'une autre entreprise visée par une autre candidature.

## Avant de terminer

- `cv/<ID>.tex` et `cv/<ID>.pdf` existent, avec exactement l'ID du journal.
- Le PDF fait une page et s'ouvre.
- Commit (`cv: <ID>`), sans push si l'utilisateur ne l'a pas demandé.
