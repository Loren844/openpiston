// Aides côté interface pour le suivi.
import { CHECKLIST, type Offre, type PointChecklist, type SuiviOffre } from '@shared/types';
import { aujourdhui } from './format';
import { etapeAtteinte } from './statuts';

export function checklistComplete(s: SuiviOffre, points: PointChecklist[] = CHECKLIST): boolean {
  return points.every((c) => s.checklist[c.id]);
}

export function nbCoches(s: SuiviOffre, points: PointChecklist[] = CHECKLIST): number {
  return points.filter((c) => s.checklist[c.id]).length;
}

/** « candidature faite » demande la checklist, sauf si la candidature est déjà enregistrée (étape ≥ 2). */
export function candidatureBloquee(o: Offre, points: PointChecklist[] = CHECKLIST): boolean {
  return etapeAtteinte(o.statut) < 2 && !checklistComplete(o.suivi, points);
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

// --- Candidatures dormantes (sans réponse / ghosting) ----------------------------------------
// Calculé uniquement sur les dates réelles : jamais de date inventée, aucun changement auto.

export const SEUIL_DORMANTE_DEFAUT = 14;
export const SEUILS_DORMANTE = [7, 14, 21, 30] as const;
const CLE_SEUIL_DORMANTE = 'openpiston-seuil-dormante';

export function lireSeuilDormante(): number {
  try {
    const n = Number(localStorage.getItem(CLE_SEUIL_DORMANTE));
    if (Number.isInteger(n) && n >= 1 && n <= 365) return n;
  } catch {
    /* localStorage indisponible */
  }
  return SEUIL_DORMANTE_DEFAUT;
}

export function enregistrerSeuilDormante(seuil: number): void {
  try {
    localStorage.setItem(CLE_SEUIL_DORMANTE, String(seuil));
  } catch {
    /* localStorage indisponible */
  }
}

/** Dernière activité réelle (envoi, entretien passé, relance faite) pour une candidature en attente ou en entretien. */
export function derniereActivite(o: Offre, jour = aujourdhui()): string | null {
  if (o.statut !== 'candidature_faite' && o.statut !== 'entretien') return null;
  // Un entretien à venir (ou du jour) : le processus est actif, jamais dormant.
  if (o.suivi.entretiens.some((e) => e.date >= jour)) return null;
  const dates: string[] = [];
  if (o.suivi.dateCandidature && o.suivi.dateCandidature <= jour) dates.push(o.suivi.dateCandidature);
  for (const e of o.suivi.entretiens) {
    if (e.date <= jour) dates.push(e.date);
  }
  for (const h of o.suivi.historique) {
    if (h.type === 'relance_faite') {
      const d = h.date.slice(0, 10);
      if (d <= jour) dates.push(d);
    }
  }
  if (dates.length === 0) return null;
  return dates.sort()[dates.length - 1];
}

/** Nombre de jours depuis la dernière activité si aucune relance n'est programmée ; null si non concerné ou sans date. */
export function joursSansReponse(o: Offre, jour = aujourdhui()): number | null {
  if (o.suivi.relance) return null;
  const d = derniereActivite(o, jour);
  if (!d) return null;
  return Math.round((Date.parse(`${jour}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86_400_000);
}

export function estDormante(o: Offre, seuilJours = SEUIL_DORMANTE_DEFAUT, jour = aujourdhui()): boolean {
  const j = joursSansReponse(o, jour);
  return j !== null && j >= seuilJours;
}

export interface CandidatureDormante {
  offre: Offre;
  jours: number;
}

/** Candidatures sans nouvelle ni relance programmée depuis au moins `seuilJours`, plus anciennes d'abord. */
export function candidaturesDormantes(offres: Offre[], seuilJours = SEUIL_DORMANTE_DEFAUT, jour = aujourdhui()): CandidatureDormante[] {
  const res: CandidatureDormante[] = [];
  for (const o of offres) {
    const j = joursSansReponse(o, jour);
    if (j !== null && j >= seuilJours) res.push({ offre: o, jours: j });
  }
  return res.sort((a, b) => b.jours - a.jours || (a.offre.entreprise ?? '').localeCompare(b.offre.entreprise ?? '', 'fr'));
}
