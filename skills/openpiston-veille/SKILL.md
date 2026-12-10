---
name: openpiston-veille
description: Tient le journal des offres d'emploi d'un dépôt lu par OpenPiston (offres/envoyees.md) et rédige les fiches d'offre (offres/<ID>.md). À utiliser pour ajouter des offres trouvées en veille, en écarter, mettre à jour un statut ou écrire la fiche détaillée d'une annonce.
---

# Veille d'offres pour OpenPiston

Tu tiens la liste des offres d'une recherche d'emploi, dans un dépôt Git qu'OpenPiston affiche. Tu écris deux choses :
le **journal** `offres/envoyees.md` et, si l'offre en vaut la peine, sa **fiche** `offres/<ID>.md`.

## Règles absolues

- **Tu ne postules jamais** et tu n'écris jamais à un recruteur. Tu listes, c'est tout.
- **Tu n'inventes rien.** Une information absente de l'annonce s'écrit `non indiqué` (ou cellule vide). Pas de salaire
  estimé, pas de date devinée, pas de contrat supposé.
- **Tu ne supprimes jamais une ligne** du journal. Une offre qui ne convient plus change de statut (`écartée`).
- **Un ID écrit ne change plus** : le suivi de l'utilisateur y est attaché.
- Lis `profil.md` avant de commencer : il dit ce qui est cherché (poste, contrat, lieu, date, exclusions).

## L'identifiant (ID)

`AAAA-MM-JJ_entreprise_poste`

- Date du jour où l'offre entre dans le journal.
- Trois blocs séparés par `_`, mots séparés par `-` à l'intérieur d'un bloc.
- Minuscules, sans accent, sans ponctuation. Entreprise : nom court (`cortex-mobilite`). Poste : six mots au plus.
- Exemple : `2026-12-03_cortex-mobilite_ingenieur-logiciel-embarque-automobile`.
- Deux offres du même jour avec le même ID : ajoute un mot distinctif au poste.
- Le même ID sert pour la fiche, le CV et la lettre : `offres/<ID>.md`, `cv/<ID>.tex`, `lettres/<ID>.tex`.

## Le journal `offres/envoyees.md`

Deux tableaux Markdown, dans cet ordre. Ne change ni les en-têtes ni l'ordre des colonnes d'un journal existant.

```markdown
# Offres envoyées

| ID | Date digest | Poste | Entreprise | Lieu | Contrat | Publiée le | Sources | Remarques | Statut |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-03_cortex-mobilite_ingenieur-logiciel-embarque | 2026-12-03 | Ingénieur logiciel embarqué | Cortex Mobilité | Guyancourt (78) | CDI | 2026-12-01 | Cortex Carrières : https://… ; LinkedIn : https://www.linkedin.com/jobs/view/123 | Alternance acceptée comme expérience. | |

## Écartées (vues, non envoyées)

| Date | Poste | Entreprise | Motif | Sources |
|---|---|---|---|---|
| 2026-12-03 | Lead développeur embarqué | Brisebois Électronique | 7 ans minimum | LinkedIn : https://… |
```

- **Date digest** et **Publiée le** : `AAAA-MM-JJ`. Une précision va entre parenthèses :
  `2026-11-15 (republiée le 2026-12-07)`. Date de publication inconnue : `non indiqué`.
- **Poste, Entreprise, Lieu, Contrat** : tels qu'écrits dans l'annonce.
- **Lieu** : OpenPiston place l'offre sur sa carte à partir de ce champ. Garde la ville de l'annonce et, si
  l'annonce les donne (adresse, code postal), ajoute le département ou le pays : `Valence (26)`, `Saint-Denis (93)`,
  `Munich, Allemagne`. Sans eux, une ville qui a des homonymes reste « à placer » et l'utilisateur la choisit à la
  main. Ne déduis pas un département que l'annonce ne donne pas. Plusieurs villes : sépare-les par ` / `
  (`Paris / Lyon`). Télétravail complet ou région seule : écris-le tel quel (`Télétravail`, `Île-de-France`).
- **Sources** : toutes les pages où l'offre est publiée, au format `Site : URL`, séparées par ` ; `, la plus fiable
  en premier (site de l'entreprise, puis job boards). Copie les URL complètes ; OpenPiston retire lui-même les
  paramètres de suivi.
- **Remarques** : ce que l'utilisateur doit savoir avant de postuler (piège, exigence limite, contact). Courtes.
- **Statut** : vide pour une nouvelle offre. Valeurs possibles : `retenue`, `à postuler`, `candidature faite`,
  `entretien`, `offre`, `refus`, `écartée`. Tu ne mets `candidature faite` que si l'utilisateur te dit l'avoir fait.
- Une barre `|` dans une cellule s'écrit `\|`.
- **Écartées** : une offre vue et refusée d'emblée (hors cible, trop d'expérience, ESN exclue…) va dans le second
  tableau avec un **motif** factuel tiré de l'annonce. Ne la repropose pas ensuite.
- Avant d'ajouter une offre, vérifie qu'elle n'y est pas déjà (même URL, ou même entreprise et même poste). Si elle
  a une nouvelle source, ajoute-la à la ligne existante.

## La fiche `offres/<ID>.md`

Facultative, mais utile pour toute offre retenue : elle garde le texte de l'annonce, qui disparaît souvent en ligne.

```markdown
# Offre — Cortex Mobilité, Ingénieur logiciel embarqué, Guyancourt

- Source : LinkedIn, publiée le 1 déc. 2026
- Lien : https://www.linkedin.com/jobs/view/123
- Candidature (site Cortex) : https://…
- Autres sources : https://…, https://…
- Contrat : CDI, temps plein
- Salaire : 44–48 k€ brut annuel
- Expérience : 0 à 2 ans
- Type d'entreprise : ETI

## Texte de l'offre

(le texte de l'annonce, copié tel quel, sans le réécrire)

## Adéquation

- Points forts : …
- Écarts : …

## Angle

(ce qu'il faut mettre en avant dans le CV et la lettre)
```

- Les champs `- Clé : valeur` viennent **avant** la première section. N'écris que ceux que l'annonce donne :
  pas de ligne `Salaire` si l'annonce ne donne pas de salaire.
- `Expérience` : la phrase exacte de l'annonce (« 3 à 5 ans », « débutant accepté »). OpenPiston signale lui-même
  ce qui dépasse 2 ans ou reste flou (« confirmé », « expérience significative »).
- `Type d'entreprise` : la catégorie, si l'annonce ou le site de l'entreprise la donne clairement. Écris l'un de
  ces mots : `startup`, `PME`, `ETI`, `grand groupe`, `ESN`, `cabinet de conseil`. OpenPiston l'applique à toutes
  les offres de l'entreprise (la fiche la plus récente l'emporte). Dans le doute, n'écris pas la ligne : la
  catégorie se choisit aussi dans la page *Entreprises*.
- `## Adéquation` et `## Angle` sont ton analyse : appuie-la sur `profil.md` et le texte de l'annonce, sans
  exagérer.

## Avant de terminer

- Le tableau reste un tableau valide : même nombre de cellules par ligne que l'en-tête.
- Chaque ID est unique, au bon format, et correspond au nom de la fiche.
- Aucune valeur inventée ; `non indiqué` là où l'annonce ne dit rien.
- Commit avec un message clair (`veille: 3 offres du 2026-12-03`). Pas de push si l'utilisateur ne l'a pas demandé.
