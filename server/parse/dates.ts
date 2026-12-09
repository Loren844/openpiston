// Lecture des dates écrites à la main : « 2026-12-07 », « 2026-12-07 (republiée) »,
// « 7 déc. 2026 », « 07/12/2026 ». Retourne null si rien de sûr n'est lisible.
import { normaliser } from './texte.ts';

const MOIS: [RegExp, number][] = [
  [/^janv?/, 1],
  [/^jan/, 1],
  [/^fevr?/, 2],
  [/^feb/, 2],
  [/^mars?$|^mar$/, 3],
  [/^avr/, 4],
  [/^apr/, 4],
  [/^mai$|^may$/, 5],
  [/^juin$|^jun/, 6],
  [/^juil|^jul/, 7],
  [/^aout|^aug/, 8],
  [/^sept?|^sep/, 9],
  [/^oct/, 10],
  [/^nov/, 11],
  [/^dec/, 12],
];

function iso(a: number, m: number, j: number): string | null {
  if (m < 1 || m > 12 || j < 1 || j > 31 || a < 2000 || a > 2100) return null;
  const d = new Date(Date.UTC(a, m - 1, j));
  if (d.getUTCMonth() !== m - 1 || d.getUTCDate() !== j) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
}

function moisDepuisNom(nom: string): number | null {
  const n = normaliser(nom).replace(/\.$/, '');
  for (const [re, m] of MOIS) if (re.test(n)) return m;
  return null;
}

/** Première date lisible dans le texte, au format AAAA-MM-JJ. */
export function lireDate(texte: string | null | undefined): string | null {
  if (!texte) return null;
  let m = texte.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = texte.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = texte.match(/\b(\d{1,2})(?:er)?\s+([A-Za-zÀ-ÿ]{3,9})\.?\s+(\d{4})\b/);
  if (m) {
    const mois = moisDepuisNom(m[2]);
    if (mois) return iso(+m[3], mois, +m[1]);
  }
  return null;
}

/** Nombre de jours entre deux dates ISO (b - a). */
export function joursEntre(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
}

/** Lundi de la semaine ISO d'une date (AAAA-MM-JJ). */
export function lundiDeLaSemaine(dateIso: string): string {
  const d = new Date(dateIso + 'T00:00:00Z');
  const jour = (d.getUTCDay() + 6) % 7; // lundi = 0
  d.setUTCDate(d.getUTCDate() - jour);
  return d.toISOString().slice(0, 10);
}
