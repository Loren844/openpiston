import { LIBELLES_STATUT, type Statut } from '@shared/types';

/** Pastilles discrètes : un point coloré + libellé en couleur de texte (jamais la couleur seule). */
export const COULEUR_STATUT: Record<Statut, string> = {
  nouvelle: 'bg-zinc-400 dark:bg-zinc-500',
  retenue: 'bg-sky-500',
  a_postuler: 'bg-amber-500',
  candidature_faite: 'bg-indigo-500',
  entretien: 'bg-teal-500',
  offre: 'bg-green-600 dark:bg-green-500',
  refus: 'bg-rose-500',
  ecartee: 'bg-zinc-300 dark:bg-zinc-600',
};

/** Même couleur pour les points de la carte (SVG). */
export const REMPLISSAGE_STATUT: Record<Statut, string> = {
  nouvelle: 'fill-zinc-400 dark:fill-zinc-500',
  retenue: 'fill-sky-500',
  a_postuler: 'fill-amber-500',
  candidature_faite: 'fill-indigo-500',
  entretien: 'fill-teal-500',
  offre: 'fill-green-600 dark:fill-green-500',
  refus: 'fill-rose-500',
  ecartee: 'fill-zinc-300 dark:fill-zinc-600',
};

export const ORDRE_STATUT: Statut[] = ['nouvelle', 'retenue', 'a_postuler', 'candidature_faite', 'entretien', 'offre', 'refus', 'ecartee'];

export function libelleStatut(s: Statut): string {
  return LIBELLES_STATUT[s];
}

/** Étape la plus avancée atteinte (pour l'entonnoir) à partir du statut courant. */
export function etapeAtteinte(s: Statut): number {
  switch (s) {
    case 'nouvelle':
    case 'ecartee':
      return 0;
    case 'retenue':
    case 'a_postuler':
      return 1;
    case 'candidature_faite':
    case 'refus': // un refus suppose une candidature
      return 2;
    case 'entretien':
      return 3;
    case 'offre':
      return 4;
  }
}
