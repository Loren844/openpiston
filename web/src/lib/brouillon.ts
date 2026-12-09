// Brouillon de l'éditeur, gardé dans le navigateur (localStorage) tant qu'il n'est pas enregistré :
// une page rechargée, un onglet fermé ou un enregistrement refusé ne font rien perdre.

export interface Brouillon {
  source: string;
  /** Empreinte du fichier sur le disque quand le brouillon a commencé. */
  base: string;
  /** Horodatage ISO de la dernière frappe. */
  date: string;
}

const cle = (chemin: string) => `openpiston:brouillon:${chemin}`;
/** Clé de l'ancien nom de l'application (« Veille ») : encore lue, pour ne perdre aucun brouillon. */
const ancienneCle = (chemin: string) => `veille:brouillon:${chemin}`;

export function lireBrouillon(chemin: string, stockage: Storage = localStorage): Brouillon | null {
  try {
    const b = JSON.parse(stockage.getItem(cle(chemin)) ?? stockage.getItem(ancienneCle(chemin)) ?? 'null') as Partial<Brouillon> | null;
    if (!b || typeof b.source !== 'string' || typeof b.base !== 'string' || typeof b.date !== 'string') return null;
    return { source: b.source, base: b.base, date: b.date };
  } catch {
    return null;
  }
}

export function ecrireBrouillon(chemin: string, b: Brouillon, stockage: Storage = localStorage) {
  try {
    stockage.setItem(cle(chemin), JSON.stringify(b));
    stockage.removeItem(ancienneCle(chemin));
  } catch {
    /* stockage plein ou désactivé : tant pis, l'éditeur fonctionne quand même */
  }
}

export function effacerBrouillon(chemin: string, stockage: Storage = localStorage) {
  try {
    stockage.removeItem(cle(chemin));
    stockage.removeItem(ancienneCle(chemin));
  } catch {
    /* rien */
  }
}

export type DecisionBrouillon =
  /** Pas de brouillon utile : on ouvre le fichier. */
  | { type: 'aucun' }
  /** Brouillon fait sur cette version du fichier : on le reprend directement. */
  | { type: 'reprendre'; brouillon: Brouillon }
  /** Le fichier a changé depuis le brouillon : on demande avant de reprendre. */
  | { type: 'conflit'; brouillon: Brouillon };

/** Que faire d'un brouillon à l'ouverture du fichier. */
export function decider(brouillon: Brouillon | null, contenu: string, empreinte: string): DecisionBrouillon {
  if (!brouillon || brouillon.source === contenu) return { type: 'aucun' };
  return brouillon.base === empreinte ? { type: 'reprendre', brouillon } : { type: 'conflit', brouillon };
}
