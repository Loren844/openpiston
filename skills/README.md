# Skills pour les agents qui tiennent votre dépôt

OpenPiston **lit** un dépôt Git ; ce sont vos agents (ou vous) qui l’écrivent. Ces *skills* leur apprennent le format
exact qu’OpenPiston attend, et les règles qu’il vérifie avant un envoi. Ce sont des fichiers `SKILL.md` au format
[Agent Skills](https://agentskills.io) : un en-tête YAML (`name`, `description`) puis des instructions en Markdown.

| Skill | Ce qu’elle fait | Fichiers écrits |
| --- | --- | --- |
| [`openpiston-veille`](openpiston-veille/SKILL.md) | Ajoute les offres trouvées au journal, écarte celles qui ne conviennent pas, rédige les fiches | `offres/envoyees.md`, `offres/<ID>.md` |
| [`openpiston-cv`](openpiston-cv/SKILL.md) | Adapte le CV LaTeX à une offre, compile le PDF | `cv/<ID>.tex`, `cv/<ID>.pdf` |
| [`openpiston-lettre`](openpiston-lettre/SKILL.md) | Écrit la lettre de motivation d’une offre, compile le PDF | `lettres/<ID>.tex`, `lettres/<ID>.pdf` |
| [`openpiston-profil`](openpiston-profil/SKILL.md) | Crée ou met à jour le profil : coordonnées, objectif, compétences | `profil.md` |

Toutes partagent les mêmes règles que l’application : **ne jamais postuler ni écrire à un recruteur**, **ne rien
inventer** (« non indiqué » plutôt qu’une valeur devinée), un **ID stable** par offre, et pas de push sans demande.

## Installation

### Claude Code

Copiez les dossiers dans les skills du dépôt de recherche d’emploi (pour ce dépôt seulement) ou dans vos skills
personnels (pour tous vos projets) :

```sh
# dans le dépôt de recherche d’emploi
mkdir -p .claude/skills
cp -r /chemin/vers/openpiston/skills/openpiston-* .claude/skills/

# ou pour tous vos projets
mkdir -p ~/.claude/skills
cp -r /chemin/vers/openpiston/skills/openpiston-* ~/.claude/skills/
```

Claude les charge tout seul quand la demande correspond à leur description (« ajoute ces offres au journal »,
« prépare le CV pour 2026-12-03_cortex-mobilite_… »).

### Autres agents

Tout agent qui sait lire des instructions en Markdown peut s’en servir : donnez-lui le contenu du `SKILL.md` en
consigne système, ou placez-le là où votre outil range ses skills. Un agent par skill fonctionne bien (un agent de
veille, un agent CV, un agent lettres).

## Un exemple complet

Le dossier [`exemple/depot`](../exemple/depot) est un dépôt fictif entièrement au format : journal, fiches, CV et
lettres LaTeX, profil. Montrez-le à vos agents comme modèle. La référence complète du format est dans
[docs/format-du-depot.md](../docs/format-du-depot.md).
