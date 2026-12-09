// Différences ligne à ligne entre deux versions d'un fichier, présentées par blocs avec contexte.
// Calcul local (aucune dépendance). Pour une ligne modifiée, on surligne la partie qui change.

export type TypeLigne = 'egal' | 'ajout' | 'suppression';

export interface LigneDiff {
  type: TypeLigne;
  texte: string;
  /** Numéro de ligne dans l'ancienne version (suppression, egal). */
  avant: number | null;
  /** Numéro de ligne dans la nouvelle version (ajout, egal). */
  apres: number | null;
  /** Partie modifiée de la ligne [début, fin[, quand la ligne a un équivalent de l'autre côté. */
  surligne?: [number, number];
}

export interface BlocDiff {
  lignes: LigneDiff[];
  /** Lignes identiques masquées avant ce bloc. */
  masqueesAvant: number;
}

export interface ResultatDiff {
  blocs: BlocDiff[];
  ajouts: number;
  suppressions: number;
  identique: boolean;
  /** Lignes identiques masquées après le dernier bloc. */
  masqueesApres: number;
}

const decouper = (t: string) => (t === '' ? [] : t.replace(/\r\n/g, '\n').split('\n'));

/** Suite d'opérations (plus longue sous-suite commune) entre a et b. */
function operations(a: string[], b: string[]): LigneDiff[] {
  // Début et fin communs : retirés avant le calcul (le cas courant : quelques lignes modifiées).
  let debut = 0;
  while (debut < a.length && debut < b.length && a[debut] === b[debut]) debut++;
  let fin = 0;
  while (fin < a.length - debut && fin < b.length - debut && a[a.length - 1 - fin] === b[b.length - 1 - fin]) fin++;
  const ma = a.slice(debut, a.length - fin);
  const mb = b.slice(debut, b.length - fin);

  const res: LigneDiff[] = [];
  for (let i = 0; i < debut; i++) res.push({ type: 'egal', texte: a[i], avant: i + 1, apres: i + 1 });

  const n = ma.length;
  const m = mb.length;
  if (n * m > 4_000_000) {
    // Trop gros pour une comparaison fine : tout le milieu est remplacé.
    ma.forEach((t, i) => res.push({ type: 'suppression', texte: t, avant: debut + i + 1, apres: null }));
    mb.forEach((t, j) => res.push({ type: 'ajout', texte: t, avant: null, apres: debut + j + 1 }));
  } else {
    // lcs[i][j] = longueur de la plus longue sous-suite commune de ma[i..] et mb[j..].
    const lcs = new Uint32Array((n + 1) * (m + 1));
    const w = m + 1;
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        lcs[i * w + j] = ma[i] === mb[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && ma[i] === mb[j]) {
        res.push({ type: 'egal', texte: ma[i], avant: debut + i + 1, apres: debut + j + 1 });
        i++;
        j++;
      } else if (j < m && (i >= n || lcs[i * w + j + 1] >= lcs[(i + 1) * w + j])) {
        res.push({ type: 'ajout', texte: mb[j], avant: null, apres: debut + j + 1 });
        j++;
      } else {
        res.push({ type: 'suppression', texte: ma[i], avant: debut + i + 1, apres: null });
        i++;
      }
    }
  }

  for (let k = 0; k < fin; k++) {
    const ia = a.length - fin + k;
    const ib = b.length - fin + k;
    res.push({ type: 'egal', texte: a[ia], avant: ia + 1, apres: ib + 1 });
  }
  return regrouper(res);
}

/** Dans chaque groupe de changements, les suppressions avant les ajouts (lecture plus naturelle). */
function regrouper(ops: LigneDiff[]): LigneDiff[] {
  const res: LigneDiff[] = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i].type === 'egal') {
      res.push(ops[i++]);
      continue;
    }
    const sup: LigneDiff[] = [];
    const ajo: LigneDiff[] = [];
    while (i < ops.length && ops[i].type !== 'egal') (ops[i].type === 'suppression' ? sup : ajo).push(ops[i++]);
    // Lignes modifiées deux à deux : on surligne la partie qui diffère.
    for (let k = 0; k < Math.min(sup.length, ajo.length); k++) {
      const [s, a] = surlignage(sup[k].texte, ajo[k].texte);
      sup[k].surligne = s;
      ajo[k].surligne = a;
    }
    res.push(...sup, ...ajo);
  }
  return res;
}

/** Partie différente de deux lignes (préfixe et suffixe communs retirés). */
export function surlignage(a: string, b: string): [[number, number], [number, number]] {
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  return [
    [p, a.length - s],
    [p, b.length - s],
  ];
}

/** Différences entre `avant` et `apres`, en blocs avec `contexte` lignes inchangées autour. */
export function differences(avant: string, apres: string, contexte = 3): ResultatDiff {
  const ops = operations(decouper(avant), decouper(apres));
  const ajouts = ops.filter((o) => o.type === 'ajout').length;
  const suppressions = ops.filter((o) => o.type === 'suppression').length;
  const blocs: BlocDiff[] = [];
  // Indices des lignes à garder : les changements et leur contexte.
  const garder = new Array<boolean>(ops.length).fill(false);
  ops.forEach((o, i) => {
    if (o.type === 'egal') return;
    for (let k = Math.max(0, i - contexte); k <= Math.min(ops.length - 1, i + contexte); k++) garder[k] = true;
  });
  let masquees = 0;
  let courant: BlocDiff | null = null;
  ops.forEach((o, i) => {
    if (!garder[i]) {
      masquees++;
      courant = null;
      return;
    }
    if (!courant) {
      courant = { lignes: [], masqueesAvant: masquees };
      blocs.push(courant);
      masquees = 0;
    }
    courant.lignes.push(o);
  });
  return { blocs, ajouts, suppressions, identique: ajouts === 0 && suppressions === 0, masqueesApres: masquees };
}
