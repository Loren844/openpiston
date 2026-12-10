import { describe, expect, it } from 'vitest';
import type { Question } from '@shared/types';
import { estPosee, suggestions } from './questions';

const q = (id: string, champs: Partial<Question> = {}): Question => ({
  id,
  texte: id,
  reponse: '',
  categorie: 'technique',
  entreprise: null,
  typesEntretien: [],
  posees: [],
  ajouteeLe: '',
  modifieeLe: '',
  ...champs,
});

describe('questions suggérées pour un entretien', () => {
  const banque = [
    q('a-poser', { categorie: 'a_poser' }),
    q('generale'),
    q('rh', { typesEntretien: ['rh'] }),
    q('technique', { typesEntretien: ['technique'] }),
    q('cortex', { entreprise: 'Cortex Mobilité SAS' }),
    q('autre', { entreprise: 'Voltane' }),
  ];
  const offre = { entreprise: 'Cortex Mobilité', cleEntreprise: 'cortex mobilite' };

  it('garde l’entreprise, le type et les générales, dans cet ordre', () => {
    expect(suggestions(banque, offre, { type: 'technique' }).map((x) => x.id)).toEqual(['cortex', 'technique', 'generale', 'a-poser']);
    expect(suggestions(banque, offre, { type: 'rh' }).map((x) => x.id)).toEqual(['cortex', 'rh', 'generale', 'a-poser']);
  });
  it('reconnaît « posée » par offre et entretien', () => {
    const x = q('x', { posees: [{ offre: 'o1', entretien: 'e-00000001' }] });
    expect(estPosee(x, 'o1', 'e-00000001')).toBe(true);
    expect(estPosee(x, 'o1', 'e-00000002')).toBe(false);
  });
});
