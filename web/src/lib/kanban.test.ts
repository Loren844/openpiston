import { describe, expect, it } from 'vitest';
import { CHECKLIST, suiviVide, type Offre, type Statut } from '@shared/types';
import { effetDeplacement } from './kanban';

const offre = (statut: Statut, coches = 0): Offre =>
  ({
    id: 'x',
    statut,
    suivi: { ...suiviVide(), checklist: Object.fromEntries(CHECKLIST.slice(0, coches).map((c) => [c.id, true])) },
  }) as unknown as Offre;

describe('déplacements du tableau', () => {
  it('passe par la vérification tant que la checklist n’est pas complète', () => {
    expect(effetDeplacement(offre('a_postuler'), 'candidature_faite')).toBe('verification');
    expect(effetDeplacement(offre('a_postuler', CHECKLIST.length), 'candidature_faite')).toBe('statut');
  });
  it('change le statut pour les autres colonnes, ne fait rien sur place', () => {
    expect(effetDeplacement(offre('retenue'), 'a_postuler')).toBe('statut');
    expect(effetDeplacement(offre('candidature_faite'), 'entretien')).toBe('statut');
    expect(effetDeplacement(offre('entretien'), 'candidature_faite')).toBe('statut'); // déjà envoyée
    expect(effetDeplacement(offre('refus'), 'refus')).toBe('rien');
  });
});
