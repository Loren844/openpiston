// Règles du tableau (Kanban) des candidatures.
import { CHECKLIST, type Offre, type PointChecklist, type Statut } from '@shared/types';
import { candidatureBloquee } from './suivi';

export const COLONNES_KANBAN: Statut[] = ['retenue', 'a_postuler', 'candidature_faite', 'entretien', 'offre', 'refus'];

/** Ce que fait un déplacement vers `vers` : changer le statut, ouvrir la vérification, ou rien. */
export function effetDeplacement(o: Offre, vers: Statut, points: PointChecklist[] = CHECKLIST): 'statut' | 'verification' | 'rien' {
  if (o.statut === vers) return 'rien';
  if (vers === 'candidature_faite' && candidatureBloquee(o, points)) return 'verification';
  return 'statut';
}
