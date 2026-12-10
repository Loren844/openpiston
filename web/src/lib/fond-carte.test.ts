import { geoArea } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { redresser, type Entite } from './fond-carte';

const carre = (sens: 1 | -1): Entite => {
  const anneau = [
    [2, 48],
    [3, 48],
    [3, 49],
    [2, 49],
    [2, 48],
  ];
  return { type: 'Feature', properties: null, geometry: { type: 'Polygon', coordinates: [sens === 1 ? anneau : [...anneau].reverse()] } };
};

describe('redresser', () => {
  it('retourne un polygone qui couvrirait tout le globe sauf lui-même', () => {
    const [a, b] = [redresser(carre(1)), redresser(carre(-1))];
    for (const e of [a, b]) expect(geoArea(e.geometry as never)).toBeLessThan(0.001);
  });

  it('ne change plus un polygone déjà redressé', () => {
    const e = redresser(carre(1));
    const avant = JSON.stringify(e);
    expect(JSON.stringify(redresser(e))).toBe(avant);
  });
});
