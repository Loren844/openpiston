// Aides côté interface pour le suivi.
import { CHECKLIST, type Offre, type SuiviOffre } from '@shared/types';
import { aujourdhui } from './format';
import { etapeAtteinte } from './statuts';

export function checklistComplete(s: SuiviOffre): boolean {
  return CHECKLIST.every((c) => s.checklist[c.id]);
}

export function nbCoches(s: SuiviOffre): number {
  return CHECKLIST.filter((c) => s.checklist[c.id]).length;
}

/** « candidature faite » demande la checklist, sauf si la candidature est déjà enregistrée (étape ≥ 2). */
export function candidatureBloquee(o: Offre): boolean {
  return etapeAtteinte(o.statut) < 2 && !checklistComplete(o.suivi);
}

export type EtatRelance = 'en_retard' | 'aujourdhui' | 'a_venir';

export function etatRelance(relance: string | null, jour = aujourdhui()): EtatRelance | null {
  if (!relance) return null;
  if (relance < jour) return 'en_retard';
  if (relance === jour) return 'aujourdhui';
  return 'a_venir';
}

/** Relances prévues, en retard d'abord puis par date. */
export function relances(offres: Offre[]) {
  return offres
    .filter((o) => o.suivi.relance)
    .sort((a, b) => a.suivi.relance!.localeCompare(b.suivi.relance!));
}

export function nbRelancesDues(offres: Offre[], jour = aujourdhui()): number {
  return offres.filter((o) => o.suivi.relance && o.suivi.relance <= jour).length;
}
