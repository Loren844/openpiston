// Logique pure du mode Triage / Inbox et de la navigation Précédente / Suivante sur les offres.
import type { Offre, Statut } from '@shared/types';

const CLE_NAVIGATION = 'openpiston:navigation-offres';

export interface ContexteNavigationOffres {
  ids: string[];
  retour: string;
}

export interface VoisinsOffre {
  precedent: string | null;
  suivant: string | null;
  position: number;
  total: number;
}

export interface ActionTriage {
  offreId: string;
  poste: string;
  entreprise: string;
  nouveauStatut: Statut;
  statutAvant: Statut | null;
  notesAvant: string;
}

export const MOTIFS_ECART_RAPIDES = ['Expérience demandée', 'Lieu / distance', 'Hors cible', 'Salaire / conditions'] as const;

function dateOffre(o: Offre): string {
  return o.dateDigest ?? o.fiche?.date ?? o.manuelle?.ajouteeLe.slice(0, 10) ?? '';
}

/** Offres au statut « nouvelle », triées de la plus récente à la plus ancienne (sans score opaque). */
export function fileTriage(offres: Offre[]): Offre[] {
  return offres
    .filter((o) => o.statut === 'nouvelle')
    .sort((a, b) => {
      const da = dateOffre(a);
      const db = dateOffre(b);
      if (da !== db) {
        if (!da) return 1;
        if (!db) return -1;
        return db.localeCompare(da);
      }
      const ea = a.entreprise ?? '';
      const eb = b.entreprise ?? '';
      if (ea !== eb) return ea.localeCompare(eb, 'fr');
      return (a.poste ?? '').localeCompare(b.poste ?? '', 'fr');
    });
}

/** Ajoute un motif d'écart facultatif à la fin des notes existantes sans rien écraser. */
export function composerNoteEcart(notesExistantes: string, motif: string): string {
  const m = motif.trim();
  if (!m) return notesExistantes;
  const ligne = `Motif d’écart : ${m}`;
  const base = notesExistantes.trimEnd();
  return base ? `${base}\n${ligne}` : ligne;
}

/** Calcule l'offre précédente et l'offre suivante dans une liste ordonnée d'IDs. */
export function voisinsOffre(ids: string[], idActuel: string): VoisinsOffre | null {
  const index = ids.indexOf(idActuel);
  if (index === -1 || ids.length <= 1) return null;
  return {
    precedent: index > 0 ? ids[index - 1] : null,
    suivant: index < ids.length - 1 ? ids[index + 1] : null,
    position: index + 1,
    total: ids.length,
  };
}

/** Mémorise la liste d'offres filtrée/triée courante dans sessionStorage pour Précédente / Suivante. */
export function enregistrerNavigationOffres(contexte: ContexteNavigationOffres): void {
  try {
    sessionStorage.setItem(CLE_NAVIGATION, JSON.stringify(contexte));
  } catch {
    /* sessionStorage indisponible : la navigation simple continue de fonctionner */
  }
}

/** Relit la dernière liste d'offres mémorisée dans sessionStorage. */
export function lireNavigationOffres(): ContexteNavigationOffres | null {
  try {
    const brut = sessionStorage.getItem(CLE_NAVIGATION);
    if (!brut) return null;
    const obj = JSON.parse(brut) as Partial<ContexteNavigationOffres>;
    if (!Array.isArray(obj.ids) || typeof obj.retour !== 'string') return null;
    if (!obj.retour.startsWith('/')) return null;
    return {
      ids: obj.ids.filter((x): x is string => typeof x === 'string'),
      retour: obj.retour,
    };
  } catch {
    return null;
  }
}
