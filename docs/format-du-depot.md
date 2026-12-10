# Format du dépôt

OpenPiston ne demande rien d’autre qu’un dépôt Git de fichiers Markdown et LaTeX. Ce document décrit **exactement**
ce qu’il lit. Le dossier [`exemple/depot/`](../exemple/depot/) en est un exemple complet, et les
[skills](../skills/) en font des consignes pour un agent.

- [Arborescence](#arborescence)
- [Identifiant d’une offre](#identifiant-dune-offre)
- [Le journal `offres/envoyees.md`](#le-journal-offresenvoyeesmd)
- [La fiche `offres/<ID>.md`](#la-fiche-offresidmd)
- [CV et lettres](#cv-et-lettres)
- [`profil.md`](#profilmd)
- [Règles de lecture](#règles-de-lecture)

## Arborescence

```text
mon-depot/
├── profil.md                 # qui vous êtes, ce que vous cherchez, vos coordonnées
├── offres/
│   ├── envoyees.md           # le journal : une ligne par offre, jamais supprimée
│   └── <ID>.md               # la fiche détaillée d'une offre (facultative)
├── cv/
│   ├── cv-fr-AAAA-MM.pdf     # le CV de base
│   ├── <ID>.tex / <ID>.pdf   # le CV adapté à une offre
│   └── _squelette-….tex      # modèles (ignorés)
└── lettres/
    ├── <ID>.tex / <ID>.pdf   # la lettre d'une offre
    └── _squelette-….tex      # modèles (ignorés)
```

Tout autre dossier (`linkedin/`, notes…) est ignoré. Rien n’est obligatoire : un journal seul suffit pour commencer.

## Identifiant d’une offre

Chaque offre a un **ID** : `AAAA-MM-JJ_entreprise_poste`.

- La date est celle du jour où l’offre est entrée dans le journal.
- Trois blocs séparés par `_` ; à l’intérieur d’un bloc, mots séparés par `-`.
- Minuscules, sans accent ni ponctuation. Entreprise : nom court (`aerolys`, `cortex-mobilite`). Poste : six mots au
  plus.
- **Le même ID partout**, seule l’extension change : `offres/<ID>.md`, `cv/<ID>.tex|.pdf`, `lettres/<ID>.tex|.pdf`.

L’ID sert d’adresse dans l’interface (`/offres/<ID>`) et relie la fiche, le CV et la lettre sans ambiguïté. Il ne doit
plus changer une fois écrit : le suivi saisi dans OpenPiston y est attaché.

## Le journal `offres/envoyees.md`

Deux tableaux Markdown. Le premier liste les offres retenues par la veille, le second (sous un titre qui contient
« écartées ») celles qui ont été vues puis écartées.

```markdown
# Offres envoyées

| ID | Date digest | Poste | Entreprise | Lieu | Contrat | Publiée le | Sources | Remarques | Statut |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-03_cortex-mobilite_ingenieur-logiciel-embarque | 2026-12-03 | Ingénieur logiciel embarqué | Cortex Mobilité | Guyancourt (78) | CDI | 2026-12-01 | Cortex Carrières : https://… ; LinkedIn : https://www.linkedin.com/jobs/view/… | Alternance acceptée comme expérience. | |

## Écartées (vues, non envoyées)

| Date | Poste | Entreprise | Motif | Sources |
|---|---|---|---|---|
| 2026-12-03 | Lead développeur embarqué | Brisebois Électronique | 7 ans minimum | LinkedIn : https://… |
```

| Colonne | Contenu | Aussi reconnue sous le nom |
|---|---|---|
| `ID` | identifiant de l’offre | `Identifiant`, `Réf`, `Référence` |
| `Date digest` | `AAAA-MM-JJ`, jour d’entrée dans le journal | `Date`, `Vue le` |
| `Poste`, `Entreprise`, `Lieu`, `Contrat` | tels qu’écrits dans l’annonce | `Intitulé`, `Société`, `Employeur`, `Ville`, `Localisation`, `Type de contrat` |
| `Publiée le` | `AAAA-MM-JJ`, éventuellement suivi d’une précision entre parenthèses : `2026-11-15 (republiée le 2026-12-07)` | toute colonne contenant « publi » |
| `Sources` | toutes les pages de l’offre, `Site : URL` séparés par ` ; `, la principale en premier | `URL`, `Liens` |
| `Remarques` | ce qu’il faut savoir avant de postuler ; affiché en tête de l’offre | `Notes`, `Commentaires` |
| `Statut` | vide, ou `retenue`, `à postuler`, `candidature faite`, `entretien`, `offre`, `refus`, `écartée` | `État` |
| `Motif` | (tableau des écartées) pourquoi l’offre est écartée | `Raison` |

- Les colonnes sont reconnues **quel que soit leur ordre**, sans tenir compte des accents ni de la casse.
- Une cellule vide, « non indiqué », « N/A » ou « — » s’affiche « non indiqué ».
- Une barre `|` dans une cellule s’écrit `\|`.
- `Lieu` sert à placer l’offre sur la carte, au centre de la ville. Le département ou le pays lève les homonymes :
  `Valence (26)`, `Munich, Allemagne`. Plusieurs villes (`Paris / Lyon`), un lieu vague (`Télétravail`,
  `Île-de-France`) ou une ville ambiguë restent « à placer » : on les place à la main dans la page *Carte*.
- L’ancien format (colonnes `Source` et `URL`, sans `ID`) reste lu : l’offre reçoit alors un identifiant court
  calculé à partir de son URL (ou, sans URL, de l’entreprise, du poste et de la date). Une fiche sans ligne dans le
  journal prend le nom de son fichier comme ID.
- Le statut écrit dans le journal est le point de départ ; celui choisi dans OpenPiston **prime** sur lui.

## La fiche `offres/<ID>.md`

Facultative. Elle enrichit l’offre : texte de l’annonce, analyse, liens supplémentaires.

```markdown
# Offre — Cortex Mobilité, Ingénieur logiciel embarqué, Guyancourt

- Source : LinkedIn, publiée le 1 déc. 2026
- Lien : https://www.linkedin.com/jobs/view/…
- Candidature (site Cortex) : https://…
- Autres sources : https://…, https://…
- Contrat : CDI, temps plein
- Salaire : 44–48 k€ brut annuel
- Expérience : 0 à 2 ans
- Type d'entreprise : ETI

## Texte de l'offre
(le texte de l'annonce, copié tel quel)

## Adéquation
(points forts, écarts)

## Angle
(ce qu'il faut mettre en avant dans la candidature)
```

- **Titre** : `# Offre — Entreprise, Poste, Lieu`.
- **Champs** : lignes `- Clé : valeur` avant la première section. Tous les liens trouvés dans les champs deviennent
  des sources ; le libellé entre parenthèses nomme le site (`Candidature (site Cortex)` → « Site Cortex »).
- `Salaire` est repris tel quel. Sinon, OpenPiston cherche une ligne de l’annonce qui affiche un montant.
- `Type d'entreprise` donne la catégorie de l’entreprise si le texte contient l’un de ces mots : *startup* (ou
  *start-up*, *scale-up*), *PME* (ou *TPE*), *ETI*, *grand groupe* (ou *grande entreprise*, *multinationale*), *ESN*
  (ou *SSII*), *cabinet* ou *conseil*. Sinon, rien n’est deviné. La fiche la plus récente d’une entreprise vaut pour
  toutes ses offres ; une catégorie choisie dans la page *Entreprises* l’emporte, et sans fiche ni choix, la liste
  des grands groupes (`/data/entreprises.json`) décide.
- **Sections** : `## Texte de l'offre`, `## Adéquation` et `## Angle` ont leur place dans la page de l’offre ; toute
  autre section `## …` est affichée à la suite.
- Une fiche sans ligne de journal apparaît quand même (provenance « fiche ») : rien n’est perdu.

## CV et lettres

- `cv/<ID>.tex` et `cv/<ID>.pdf`, `lettres/<ID>.tex` et `lettres/<ID>.pdf` : le PDF est ce qui s’affiche, le `.tex`
  ce que l’éditeur ouvre. Un `.md` du même nom est listé avec eux.
- `cv/cv-fr-AAAA-MM.pdf` : le **CV de base** (le plus récent est proposé dans la page Profil).
- Fichiers commençant par `_` ou `.` : modèles ou fichiers techniques, ignorés.
- Les PDF sont **compilés avec pdfLaTeX**, sans `-shell-escape`. Classes et paquets disponibles dans l’image :
  `texlive-latex-base`, `-latex-recommended`, `-latex-extra`, `-fonts-recommended`, `-lang-french`, `cm-super`,
  `lmodern`. Pas de XeLaTeX ni de LuaLaTeX.
- Ne laissez pas de fichiers de compilation (`.aux`, `.log`, `.out`) dans le dépôt.

**Rattachement à une offre.** D’abord par nom exact (`<ID>`). Sinon, par rapprochement : l’entreprise doit figurer
dans le nom du fichier, puis comptent les mots du poste et la date. Un lien sûr est rattaché tout seul ; un lien
probable est proposé « à confirmer ». Les documents sans offre sont listés dans la vue d’ensemble et se rattachent à la
main depuis la page de l’offre.

## `profil.md`

Affiché en entier dans la page Profil. Les **sections de contact** (titre contenant *Identité*, *Contact*,
*Coordonnées*, *Liens* ou *Réseaux*) sont lues pour en tirer les coordonnées à copier en un clic :

```markdown
## Identité et contact
- Camille Exemple, basée à Paris.
- E-mail : camille@exemple.invalid · téléphone : 06 00 00 00 00.
- LinkedIn : linkedin.com/in/camille-exemple · GitHub : github.com/camille-exemple.
- Portfolio : https://portfolio.example.com
- Permis : Permis B
```

- E-mails, numéros de téléphone et liens (LinkedIn, GitHub, site…) sont reconnus où qu’ils soient dans la ligne.
- Une ligne `- Libellé : valeur` sans lien devient une coordonnée « Libellé ».
- Les marques de vérification des agents (`✅ (source)`) ne sont pas copiées.
- Le contrôle avant envoi vérifie que l’e-mail et le téléphone de `profil.md` figurent sur le CV.
- Les entreprises citées dans `profil.md` ne déclenchent pas l’alerte « lettre qui cite une autre entreprise ».

## Règles de lecture

- **Rien n’est inventé.** Une valeur absente s’affiche « non indiqué », jamais une valeur par défaut.
- **Déduplication** par URL canonique : paramètres de suivi retirés, LinkedIn ramené à l’identifiant de l’offre,
  Indeed au paramètre `jk`, Welcome to the Jungle sans la langue. Deux lignes avec la même URL, ou le même ID, font une
  seule offre (avec un avertissement).
- **Expérience demandée** : une durée écrite (« 3 ans », « 5+ years ») déclenche une alerte au-delà de 2 ans ; une
  formulation sans durée (« expérience significative », « confirmé », « senior ») est signalée « à vérifier », avec
  l’extrait qui le justifie. Sont lus : le champ et la section `Expérience` de la fiche, le texte de l’annonce, les
  remarques, le poste et le motif d’écart.
- **Grand groupe** : champ de la fiche, sinon la liste *Grands groupes* de `/data/entreprises.json` (créée au premier
  démarrage, modifiable dans la page *Profil* ou à la main, relue automatiquement ; noms et alias).
- **Cible prioritaire** : badge étoilé pour toute entreprise de la liste *Cibles prioritaires* du même fichier (vide
  sur une nouvelle installation, à remplir dans la page *Profil*).
- **Problèmes de format** (colonne inconnue, `|` non échappée, statut inconnu, ID en double…) : signalés dans la vue
  d’ensemble, carte *Lecture du dépôt*, avec le fichier et la ligne. Un fichier mal formé ne fait jamais planter
  l’application : les données précédentes restent affichées.
