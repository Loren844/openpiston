// Lecture des tableaux Markdown (GFM) d'un fichier, avec le titre de section qui les précède.
import type { Avertissement } from '../../shared/types.ts';

export interface LigneTableau {
  cellules: string[];
  /** Numéro de ligne dans le fichier (1-indexé). */
  ligne: number;
}

export interface Tableau {
  /** Dernier titre Markdown (#, ##…) rencontré avant le tableau, ou null. */
  section: string | null;
  entetes: string[];
  lignes: LigneTableau[];
  ligneDebut: number;
}

const RE_SEPARATEUR = /^\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

/** Découpe une ligne `| a | b \| c |` en cellules, en respectant `\|`. */
export function decouperLigne(ligne: string): string[] {
  let s = ligne.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cellules: string[] = [];
  let courante = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && s[i + 1] === '|') {
      courante += '|';
      i++;
    } else if (c === '|') {
      cellules.push(courante.trim());
      courante = '';
    } else {
      courante += c;
    }
  }
  cellules.push(courante.trim());
  return cellules;
}

function estLigneTableau(l: string): boolean {
  return l.trim().startsWith('|') || (l.includes('|') && l.trim().length > 0);
}

/**
 * Trouve les tableaux du document. Une ligne qui a plus de cellules que l'en-tête
 * (barre verticale non échappée dans un intitulé) est recollée dans la colonne
 * `colonneFusion(entetes)` et signalée.
 */
export function lireTableaux(
  md: string,
  fichier: string,
  avertissements: Avertissement[],
  colonneFusion: (entetes: string[]) => number = () => 1,
): Tableau[] {
  const lignes = md.split(/\r?\n/);
  const tableaux: Tableau[] = [];
  let section: string | null = null;
  let dansCode = false;

  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    if (/^\s*```/.test(l)) dansCode = !dansCode;
    if (dansCode) continue;
    const titre = l.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/);
    if (titre) {
      section = titre[1];
      continue;
    }
    // En-tête = ligne avec | suivie d'une ligne séparatrice.
    if (estLigneTableau(l) && i + 1 < lignes.length && RE_SEPARATEUR.test(lignes[i + 1]) && lignes[i + 1].includes('-')) {
      const entetes = decouperLigne(l);
      const tableau: Tableau = { section, entetes, lignes: [], ligneDebut: i + 1 };
      let j = i + 2;
      for (; j < lignes.length; j++) {
        const lj = lignes[j];
        if (!lj.trim() || !lj.includes('|')) break;
        let cellules = decouperLigne(lj);
        if (cellules.length > entetes.length) {
          const surplus = cellules.length - entetes.length;
          const k = Math.min(Math.max(colonneFusion(entetes), 0), entetes.length - 1);
          const fusion = cellules.slice(k, k + surplus + 1).join(' | ');
          cellules = [...cellules.slice(0, k), fusion, ...cellules.slice(k + surplus + 1)];
          avertissements.push({
            fichier,
            ligne: j + 1,
            message: `Ligne avec ${entetes.length + surplus} cellules pour ${entetes.length} colonnes : barre « | » non échappée, recollée dans « ${entetes[k]} ».`,
          });
        } else if (cellules.length < entetes.length) {
          avertissements.push({
            fichier,
            ligne: j + 1,
            message: `Ligne incomplète : ${cellules.length} cellules pour ${entetes.length} colonnes ; les colonnes manquantes sont « non indiqué ».`,
          });
          while (cellules.length < entetes.length) cellules.push('');
        }
        tableau.lignes.push({ cellules, ligne: j + 1 });
      }
      tableaux.push(tableau);
      i = j - 1;
    }
  }
  return tableaux;
}
