// Regroupement des offres par entreprise, commun au serveur et à l'interface.
import type { CategorieEntreprise } from './types.ts';

const FORMES_JURIDIQUES = new Set(['sa', 'sas', 'sasu', 'sarl', 'eurl', 'sca', 'snc', 'gmbh', 'ag', 'inc', 'ltd', 'llc', 'plc', 'bv', 'nv', 'spa', 'srl', 'group', 'groupe']);

/**
 * Clé d'une entreprise : minuscules, sans accents, sans ce qui est entre parenthèses ni forme juridique.
 * « Cortex Mobilité SAS » et « cortex mobilite » donnent la même clé ; « Consultex (ESN) » donne « consultex ».
 * Chaîne vide si rien ne reste.
 */
export function cleEntreprise(nom: string): string {
  const mots = nom
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const utiles = mots.filter((m) => !FORMES_JURIDIQUES.has(m));
  return (utiles.length ? utiles : mots).join(' ').slice(0, 120);
}

/**
 * Catégorie lue dans le champ « Type d'entreprise » d'une fiche (texte libre écrit par vous ou vos agents).
 * Null quand le texte ne correspond à aucune catégorie : rien n'est deviné.
 */
export function categorieDepuisTexte(texte: string): CategorieEntreprise | null {
  const t = texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
  if (/grand\s*groupe|grande entreprise|multinationale/.test(t)) return 'grand_groupe';
  if (/\beti\b|entreprise de taille intermediaire/.test(t)) return 'eti';
  if (/start.?up|scale.?up|jeune pousse/.test(t)) return 'startup';
  if (/\besn\b|\bssii\b|societe de services/.test(t)) return 'esn';
  if (/\bpme\b|\btpe\b|petite (et|ou) moyenne/.test(t)) return 'pme';
  if (/cabinet|conseil/.test(t)) return 'cabinet';
  return null;
}
