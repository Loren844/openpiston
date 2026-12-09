---
name: openpiston-lettre
description: Rédige la lettre de motivation LaTeX d'une candidature dans un dépôt lu par OpenPiston (lettres/<ID>.tex et lettres/<ID>.pdf compilés avec pdflatex). À utiliser pour écrire ou retoucher la lettre d'une offre à partir de sa fiche et de profil.md.
---

# Lettre de motivation pour OpenPiston

Tu écris la lettre d'une candidature : `lettres/<ID>.tex` et son PDF `lettres/<ID>.pdf`, où `<ID>` est
l'identifiant de l'offre dans `offres/envoyees.md` (format `AAAA-MM-JJ_entreprise_poste`). OpenPiston rattache la
lettre à l'offre par ce nom et la contrôle avant envoi.

## Règles absolues

- **Rien d'inventé.** Pas d'expérience, de projet, de chiffre ou de motivation que la personne n'a pas. Les faits
  viennent de `profil.md`, du CV et de la fiche de l'offre ; ce qui manque, tu le demandes.
- **Tu n'envoies rien** et tu n'écris à personne : la lettre est relue par l'utilisateur dans OpenPiston.
- Une lettre par offre. Ne recycle pas une lettre sans retirer **tout** ce qui concerne l'autre entreprise.

## Méthode

1. Lis `profil.md`, la fiche `offres/<ID>.md` (*Texte de l'offre*, *Adéquation*, *Angle*) et le CV de la même
   offre `cv/<ID>.tex` s'il existe.
2. Pars d'un modèle `lettres/_squelette-….tex` s'il y en a un.
3. Écris pour **cette** entreprise et **ce** poste : pourquoi eux, ce que la personne apporte (deux ou trois faits
   précis), une conclusion simple. Ton sobre, sans formule creuse.
4. Compile, vérifie, commite.

## Ce que vérifie OpenPiston avant l'envoi

Respecte-le d'emblée :

- **L'entreprise est nommée** dans la lettre, telle qu'écrite dans le journal.
- **Aucune autre entreprise visée** n'apparaît (les entreprises citées dans `profil.md`, comme un employeur passé,
  sont acceptées).
- **Aucun reste de modèle** : `XXX`, `TODO`, `TBD`, `À COMPLÉTER`, `[Entreprise]`, `[Poste]`, `[Date]`, `<nom>`…
- **450 mots au plus**, **une seule page**.
- **Datée** : une date en toutes lettres (`3 décembre 2026`) de moins de 14 jours au moment de l'envoi, ou
  `\today` (la lettre sera recompilée le jour de l'envoi).
- **Coordonnées** identiques à celles de `profil.md`.
- **Le PDF est plus récent que le `.tex`** : recompile après toute modification.

## Contraintes LaTeX

- **pdfLaTeX** uniquement, sans `-shell-escape`. Pas de XeLaTeX, LuaLaTeX ni `fontspec`.
- Paquets de TeX Live `latex-base`, `latex-recommended`, `latex-extra`, `fonts-recommended`, `lang-french`, plus
  `cm-super` et `lmodern`. `\usepackage[french]{babel}`, `[utf8]{inputenc}`, `[T1]{fontenc}`.
- Rien lu par chemin absolu ni avec `..`.
- Compile avec `pdflatex -interaction=nonstopmode -halt-on-error lettres/<ID>.tex` (dans `lettres/`), puis
  supprime `.aux`, `.log`, `.out`.

## Avant de terminer

- `lettres/<ID>.tex` et `lettres/<ID>.pdf` existent, avec exactement l'ID du journal.
- Relis la lettre en cherchant le nom d'une autre entreprise et les crochets oubliés.
- Commit (`lettre: <ID>`), sans push si l'utilisateur ne l'a pas demandé.
