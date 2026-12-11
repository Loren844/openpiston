// Comparateur d'offres et suivi des packages : fonctions pures (aucune estimation ni conversion inventée).
import type { Offre, PackageOffre } from '@shared/types';

export const PACKAGE_VIDE: PackageOffre = {
  fixeBrutAnnuel: null,
  variable: '',
  interessement: '',
  avantages: '',
  teletravailConfirme: '',
  dateDebut: null,
  dateLimiteReponse: null,
  notesNegociation: '',
};

/** Vrai si au moins un champ du package est renseigné. */
export function aDesConditions(o: Pick<Offre, 'suivi'>): boolean {
  const p = o.suivi.package;
  if (!p) return false;
  return (
    p.fixeBrutAnnuel !== null ||
    !!p.variable.trim() ||
    !!p.interessement.trim() ||
    !!p.avantages.trim() ||
    !!p.teletravailConfirme.trim() ||
    p.dateDebut !== null ||
    p.dateLimiteReponse !== null ||
    !!p.notesNegociation.trim()
  );
}

/** Vrai si l'offre est en statut offre/entretien ou dispose déjà de conditions saisies. */
export function estPrioritaireComparateur(o: Pick<Offre, 'statut' | 'suivi'>): boolean {
  return o.statut === 'offre' || o.statut === 'entretien' || aDesConditions(o);
}

/** Offres comparables (hors écartées), triées : statut offre, puis entretien, puis avec conditions, puis le reste. */
export function candidatsComparateur(offres: Offre[]): Offre[] {
  const poids = (o: Offre) => {
    if (o.statut === 'offre') return 4;
    if (o.statut === 'entretien' && aDesConditions(o)) return 3;
    if (o.statut === 'entretien') return 2;
    if (aDesConditions(o)) return 1;
    return 0;
  };
  return offres
    .filter((o) => o.statut !== 'ecartee')
    .sort(
      (a, b) =>
        poids(b) - poids(a) ||
        (a.entreprise ?? '').localeCompare(b.entreprise ?? '', 'fr') ||
        (a.poste ?? '').localeCompare(b.poste ?? '', 'fr'),
    );
}

/** Sélection initiale (2 à 4 offres max) quand aucune sélection n'est passée dans l'URL. */
export function selectionInitialeComparateur(offres: Offre[], max = 4): string[] {
  const tries = candidatsComparateur(offres);
  const prioritaires = tries.filter(estPrioritaireComparateur);
  const base = prioritaires.length >= 2 ? prioritaires : tries;
  return base.slice(0, max).map((o) => o.id);
}

const FORMAT_EUROS = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** Met en forme le salaire fixe brut annuel tel que saisi (sans aucune conversion en net). */
export function formatFixeBrut(montant: number | null | undefined): string | null {
  if (montant === null || montant === undefined || !Number.isFinite(montant)) return null;
  return `${FORMAT_EUROS.format(montant)} € brut / an`;
}
