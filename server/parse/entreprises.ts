// Classification des entreprises : « grand groupe » et « cible prioritaire ».
// La liste des entreprises elle-même est dynamique (tirée des offres) ; seule la
// classification vient d'ici, car les fiches n'indiquent pas la taille de l'entreprise.
// Les deux listes sont dans /data/entreprises.json, modifiables dans la page Profil.
import type { Classification, ListesEntreprises } from '../../shared/types.ts';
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

export type { ListesEntreprises };

/**
 * Cible des versions d'avant la 5.0 (codée en dur à l'époque). Reprise une seule fois dans un
 * `entreprises.json` existant qui n'a pas encore la clé `ciblesPrioritaires`, pour que rien ne change
 * à la mise à jour. Une nouvelle installation commence avec une liste vide.
 */
export const CIBLES_AVANT_V5: EntreeGrandGroupe[] = [{ nom: 'Nintendo NERD', alias: ['Nintendo'] }];

function contientMots(texte: string, mots: string): boolean {
  const t = ` ${normaliser(texte).replace(/[^a-z0-9]+/g, ' ')} `;
  const m = normaliser(mots).replace(/[^a-z0-9]+/g, ' ').trim();
  return m.length > 0 && t.includes(` ${m} `);
}

function correspond(entreprise: string, e: EntreeGrandGroupe): boolean {
  return [e.nom, ...(e.alias ?? [])].some((n) => contientMots(entreprise, n));
}

/** Nom de la cible prioritaire à laquelle l'entreprise correspond, ou null. */
export function ciblePrioritaire(entreprise: string | null, cibles: EntreeGrandGroupe[]): string | null {
  if (!entreprise) return null;
  return cibles.find((c) => correspond(entreprise, c))?.nom ?? null;
}

export function classifier(
  entreprise: string | null,
  grandGroupeFiche: boolean | null,
  listes: ListesEntreprises,
): Classification {
  const cible = ciblePrioritaire(entreprise, listes.ciblesPrioritaires);
  if (grandGroupeFiche === true) return { type: 'grand_groupe', origine: 'fiche', cible };
  if (entreprise && listes.grandsGroupes.some((e) => correspond(entreprise, e))) {
    return { type: 'grand_groupe', origine: 'liste', cible };
  }
  return { type: 'non_classee', origine: null, cible };
}

function validerEntrees(liste: unknown, cle: string): EntreeGrandGroupe[] {
  if (!Array.isArray(liste)) throw new Error(`entreprises.json : clé « ${cle} » (tableau) attendue.`);
  return liste.map((e, i) => {
    if (typeof e === 'string' && e.trim()) return { nom: e.trim(), alias: [] };
    if (e && typeof e === 'object' && typeof (e as EntreeGrandGroupe).nom === 'string' && (e as EntreeGrandGroupe).nom.trim()) {
      const alias = (e as EntreeGrandGroupe).alias;
      return {
        nom: (e as EntreeGrandGroupe).nom.trim(),
        alias: Array.isArray(alias) ? alias.filter((a): a is string => typeof a === 'string' && a.trim() !== '').map((a) => a.trim()) : [],
      };
    }
    throw new Error(`entreprises.json : « ${cle} », entrée n° ${i + 1} invalide.`);
  });
}

/** Valide la liste des grands groupes de `entreprises.json`. Lève une erreur lisible si le format est faux. */
export function validerListe(donnees: unknown): EntreeGrandGroupe[] {
  return validerEntrees((donnees as { grandsGroupes?: unknown })?.grandsGroupes, 'grandsGroupes');
}

/**
 * Valide tout `entreprises.json`. `ciblesPrioritaires` absente (fichier d'avant la 5.0) : `migrer` est vrai
 * et la liste vaut CIBLES_AVANT_V5.
 */
export function validerListes(donnees: unknown): { listes: ListesEntreprises; migrer: boolean } {
  const grandsGroupes = validerListe(donnees);
  const brut = (donnees as { ciblesPrioritaires?: unknown })?.ciblesPrioritaires;
  if (brut === undefined) return { listes: { grandsGroupes, ciblesPrioritaires: CIBLES_AVANT_V5 }, migrer: true };
  return { listes: { grandsGroupes, ciblesPrioritaires: validerEntrees(brut, 'ciblesPrioritaires') }, migrer: false };
}

/** Valide une saisie de la page Profil : les deux listes, au plus 300 entreprises chacune. */
export function validerSaisieEntreprises(corps: unknown): ListesEntreprises {
  const c = corps as { grandsGroupes?: unknown; ciblesPrioritaires?: unknown } | null;
  if (!c || typeof c !== 'object') throw new Error('Listes attendues.');
  const listes = {
    grandsGroupes: validerEntrees(c.grandsGroupes, 'grandsGroupes'),
    ciblesPrioritaires: validerEntrees(c.ciblesPrioritaires, 'ciblesPrioritaires'),
  };
  for (const [cle, liste] of Object.entries(listes)) {
    if (liste.length > 300) throw new Error(`${cle} : 300 entreprises au plus.`);
    for (const e of liste) {
      if (e.nom.length > 120 || (e.alias ?? []).some((a) => a.length > 120)) throw new Error(`${cle} : nom trop long (120 caractères au plus).`);
      if ((e.alias ?? []).length > 20) throw new Error(`${cle} : 20 autres noms au plus pour « ${e.nom} ».`);
    }
  }
  return listes;
}
