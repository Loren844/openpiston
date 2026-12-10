import { describe, expect, it } from 'vitest';
import type { EtatCarte, Offre, Statut } from '@shared/types';
import { distancesParOffre, formatDistance, lieuxAPlacer, pointsCarte, statutDominant } from './carte';

const offre = (id: string, statut: Statut): Offre => ({ id, statut }) as unknown as Offre;
const pos = (nom: string, lat: number, lon: number) => ({ nom, pays: 'FR', lat, lon, origine: 'ville' as const });
const etat: EtatCarte = {
  villesDisponibles: true,
  depart: { nom: 'Paris', lat: 48.8534, lon: 2.3488 },
  erreur: null,
  lieux: [
    { lieu: 'Toulouse', offres: ['t1'], position: pos('Toulouse', 43.6043, 1.4437), motif: null, candidats: [] },
    { lieu: 'Paris 13e', offres: ['p1', 'p2'], position: pos('Paris', 48.8534, 2.3488), motif: null, candidats: [] },
    { lieu: 'Paris', offres: ['p3'], position: pos('Paris', 48.8534, 2.3488), motif: null, candidats: [] },
    { lieu: 'Télétravail', offres: ['r1'], position: null, motif: 'vague', candidats: [] },
    { lieu: null, offres: ['x1'], position: null, motif: 'absent', candidats: [] },
  ],
};
const offres = [offre('t1', 'ecartee'), offre('p1', 'nouvelle'), offre('p2', 'entretien'), offre('p3', 'refus'), offre('r1', 'nouvelle'), offre('x1', 'nouvelle')];

describe('carte', () => {
  it('un point par position, couleur du statut le plus avancé, du plus proche au plus loin', () => {
    const p = pointsCarte(etat, offres, true);
    expect(p.map((x) => x.position.nom)).toEqual(['Paris', 'Toulouse']);
    expect(p[0].offres.map((o) => o.id)).toEqual(['p1', 'p2', 'p3']);
    expect(p[0].lieux).toEqual(['Paris 13e', 'Paris']);
    expect(p[0].statut).toBe('entretien');
    expect(p[0].distance).toBe(0);
    expect(Math.round(p[1].distance!)).toBe(588);
  });
  it('masque les offres écartées par défaut', () => {
    expect(pointsCarte(etat, offres).map((x) => x.position.nom)).toEqual(['Paris']);
  });
  it('distances par offre, lieux à placer, format', () => {
    const d = distancesParOffre(etat);
    expect(Math.round(d.get('t1')!)).toBe(588);
    expect(d.has('r1')).toBe(false);
    expect(distancesParOffre({ ...etat, depart: null }).size).toBe(0);
    expect(lieuxAPlacer(etat).map((l) => l.lieu)).toEqual(['Télétravail']);
    expect(formatDistance(0.4)).toBe('moins de 1 km');
    expect(formatDistance(5.26)).toBe('5,3 km');
    expect(formatDistance(1240.4).replace(/\s/g, ' ')).toBe('1 240 km');
  });
  it('statut dominant', () => {
    expect(statutDominant(['refus', 'nouvelle'])).toBe('nouvelle');
    expect(statutDominant(['ecartee'])).toBe('ecartee');
  });
});
