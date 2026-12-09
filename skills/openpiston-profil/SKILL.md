---
name: openpiston-profil
description: Crée ou met à jour profil.md, le profil de recherche d'emploi d'un dépôt lu par OpenPiston (identité, coordonnées, objectif, formation, compétences, cibles). À utiliser pour démarrer un dépôt OpenPiston ou corriger une coordonnée, un objectif ou une compétence.
---

# Profil de recherche d'emploi pour OpenPiston

`profil.md`, à la racine du dépôt, décrit la personne et ce qu'elle cherche. Les autres agents (veille, CV, lettres)
le lisent avant tout travail ; OpenPiston l'affiche et en tire les coordonnées à copier.

## Règles absolues

- **Tu n'écris que ce que l'utilisateur t'a dit** ou ce qui figure dans ses documents (CV existant, LinkedIn qu'il
  t'a fourni). Rien d'inventé, rien d'embelli. Une information inconnue : ne l'écris pas, ou écris `non indiqué`.
- **Tu ne publies rien** et tu n'envoies rien : tu modifies un fichier, l'utilisateur relit.
- Ce fichier contient des données personnelles : le dépôt doit rester **privé**.

## Structure

```markdown
# Profil de Camille Exemple — recherche d'emploi

## Identité et contact
- Camille Exemple, basée à Paris.
- E-mail : camille@exemple.invalid · téléphone : 06 00 00 00 00.
- LinkedIn : linkedin.com/in/camille-exemple · GitHub : github.com/camille-exemple.
- Portfolio : https://portfolio.example.com
- Permis : Permis B

## Objectif
- Poste : ingénieur·e junior logiciel embarqué.
- Contrat : CDI uniquement.
- Lieu : Paris et petite couronne.
- Démarrage : septembre 2027.
- Exclusions : ESN, postes de lead.

## Formation
- 2024–2027 : diplôme d'ingénieur, systèmes embarqués (école).

## Expériences
- 2025–2027 : alternance, …

## Compétences
| Domaine | Outils |
|---|---|
| Langages | C, C++, Rust, Python |

## Cibles prioritaires
- …
```

## Ce qu'OpenPiston lit

- Les **sections de contact** sont celles dont le titre contient *Identité*, *Contact*, *Coordonnées*, *Liens* ou
  *Réseaux*. Mets-y les coordonnées, une par ligne ou plusieurs séparées par ` · `.
- E-mails, téléphones et liens sont reconnus où qu'ils soient dans la ligne. Une ligne `- Libellé : valeur` sans lien
  devient une coordonnée nommée « Libellé ».
- L'e-mail et le téléphone écrits ici sont comparés à ceux du CV avant envoi : garde-les identiques partout.
- Les entreprises citées ici (cibles, expériences) ne déclenchent pas l'alerte « lettre qui cite une autre
  entreprise ».
- Le reste du fichier est affiché tel quel : Markdown simple (titres `##`, listes, tableaux).

## Modifier une coordonnée

Change la valeur à l'endroit où elle est écrite, sans toucher au reste de la ligne. Si elle apparaît dans un CV ou
une lettre, signale-le à l'utilisateur (ou à l'agent CV) : le contrôle avant envoi relèvera l'écart.
