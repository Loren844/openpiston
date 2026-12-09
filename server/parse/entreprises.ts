// Classification des entreprises : « grand groupe » et cible prioritaire Nintendo NERD.
// La liste des entreprises elle-même est dynamique (tirée des offres) ; seule la
// classification vient d'ici, car les fiches n'indiquent pas la taille de l'entreprise.
import type { Classification } from '../../shared/types.ts';
import { normaliser } from './texte.ts';

export interface EntreeGrandGroupe {
  nom: string;
  alias?: string[];
}

/** Liste de départ, copiée dans `/data/entreprises.json` au premier démarrage, modifiable ensuite. */
export const GRANDS_GROUPES_PAR_DEFAUT: EntreeGrandGroupe[] = [
  { nom: 'Thales', alias: ['Thales Group', 'Thales Alenia Space'] },
  { nom: 'Dassault Systèmes', alias: ['3DS'] },
  { nom: 'Renault Group', alias: ['Renault', 'Ampere', 'Ampere Software Technology'] },
  { nom: 'Safran' },
  { nom: 'Airbus' },
  { nom: 'Stellantis' },
  { nom: 'Valeo' },
  { nom: 'Forvia', alias: ['Faurecia', 'Hella'] },
  { nom: 'MBDA' },
  { nom: 'Naval Group' },
  { nom: 'KNDS', alias: ['Nexter', 'KNDS France'] },
  { nom: 'Schneider Electric' },
];

function contientMots(texte: string, mots: string): boolean {
  const t = ` ${normaliser(texte).replace(/[^a-z0-9]+/g, ' ')} `;
  const m = normaliser(mots).replace(/[^a-z0-9]+/g, ' ').trim();
  return m.length > 0 && t.includes(` ${m} `);
}

export function estNintendo(entreprise: string | null): boolean {
  if (!entreprise) return false;
  return /nintendo/i.test(entreprise) || /\bNERD\b/.test(entreprise);
}

export function classifier(
  entreprise: string | null,
  grandGroupeFiche: boolean | null,
  liste: EntreeGrandGroupe[],
): Classification {
  const nintendo = estNintendo(entreprise);
  if (grandGroupeFiche === true) return { type: 'grand_groupe', origine: 'fiche', nintendo };
  if (entreprise) {
    for (const e of liste) {
      if ([e.nom, ...(e.alias ?? [])].some((n) => contientMots(entreprise, n))) {
        return { type: 'grand_groupe', origine: 'liste', nintendo };
      }
    }
  }
  return { type: 'non_classee', origine: null, nintendo };
}

/** Valide le contenu de `entreprises.json`. Lève une erreur lisible si le format est faux. */
export function validerListe(donnees: unknown): EntreeGrandGroupe[] {
  const liste = (donnees as { grandsGroupes?: unknown })?.grandsGroupes;
  if (!Array.isArray(liste)) throw new Error('entreprises.json : clé « grandsGroupes » (tableau) attendue.');
  return liste.map((e, i) => {
    if (typeof e === 'string') return { nom: e };
    if (e && typeof e === 'object' && typeof (e as EntreeGrandGroupe).nom === 'string') {
      const alias = (e as EntreeGrandGroupe).alias;
      return { nom: (e as EntreeGrandGroupe).nom, alias: Array.isArray(alias) ? alias.filter((a) => typeof a === 'string') : [] };
    }
    throw new Error(`entreprises.json : entrée n° ${i + 1} invalide.`);
  });
}
