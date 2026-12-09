// Recherche plein texte côté navigateur : sans accents, sans casse, tous les mots doivent apparaître.

/** Minuscules, sans accents, espaces simples. */
export function normaliserRecherche(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Mots de la requête, normalisés. */
export const motsRecherche = (q: string) => normaliserRecherche(q).split(' ').filter(Boolean);

/** Vrai si chaque mot de la requête apparaît dans le texte (déjà normalisé). */
export const correspond = (texteNormalise: string, mots: string[]) => mots.every((m) => texteNormalise.includes(m));
