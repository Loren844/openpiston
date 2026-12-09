// Outils de normalisation de texte : accents, slugs, jetons, valeurs absentes.

const MOTS_VIDES = new Set([
  'h', 'f', 'hf', 'fh', 'x', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'et', 'en', 'a', 'au', 'aux',
  'pour', 'sur', 'un', 'une', 'the', 'of', 'and', 'in', 'for', 'to', 'sa', 'sas', 'se', 'group', 'groupe',
]);

/** Minuscules, sans accents, ligatures dépliées. */
export function normaliser(s: string): string {
  return s
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export function slugifier(s: string): string {
  return normaliser(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Mots significatifs d'un texte, pour les rapprochements approximatifs. */
export function jetons(s: string | null | undefined, motsEnPlus: Iterable<string> = []): string[] {
  if (!s) return [];
  const exclus = new Set(motsEnPlus);
  return slugifier(s)
    .split('-')
    .filter((t) => t.length > 0 && !MOTS_VIDES.has(t) && !exclus.has(t));
}

/** Deux jetons « se ressemblent » : identiques, ou même racine sur 6 lettres (intégrateur / intégration). */
export function jetonsProches(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 6 && b.length >= 6) return a.slice(0, 6) === b.slice(0, 6);
  return false;
}

const VALEURS_ABSENTES = new Set([
  '',
  '-',
  '—',
  '–',
  'n/a',
  'na',
  'nc',
  'non indique',
  'non indiquee',
  'non precise',
  'non precisee',
  'non affiche',
  'non communique',
  'inconnu',
  '?',
]);

/** Nettoie une valeur de cellule ou de champ ; `null` si elle signifie « absent ». */
export function valeurOuNull(s: string | null | undefined): string | null {
  if (s == null) return null;
  const v = s
    .replace(/`/g, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const n = normaliser(v).replace(/[.\s]+$/g, '');
  if (VALEURS_ABSENTES.has(n)) return null;
  return v;
}

/** Hash court et stable (FNV-1a 64 bits en hex), pour les identifiants. */
export function hashCourt(s: string): string {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (const c of new TextEncoder().encode(s)) {
    h ^= BigInt(c);
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0').slice(0, 12);
}
