import { describe, expect, it } from 'vitest';
import type { Contact } from '@shared/types';
import { evenementsAgenda, sectionsAgenda } from './agenda';
import { correspond, motsRecherche, normaliserRecherche } from './recherche';

const contact = (id: string, aRecontacter: string | null): Contact => ({
  id,
  nom: `Contact ${id}`,
  entreprise: null,
  role: null,
  email: null,
  telephone: null,
  lien: null,
  origine: null,
  notes: '',
  offres: [],
  aRecontacter,
  echanges: [],
  ajouteLe: '2026-12-01T00:00:00Z',
  modifieLe: '2026-12-01T00:00:00Z',
});

describe('agenda des contacts', () => {
  it('ajoute les prises de contact prévues, en retard comprises', () => {
    const ev = evenementsAgenda([], [contact('c-1', '2026-12-01'), contact('c-2', null), contact('c-3', '2026-12-12')]);
    expect(ev.map((e) => e.cle)).toEqual(['c-1.contact', 'c-3.contact']);
    const s = sectionsAgenda(ev, '2026-12-09');
    expect(s.enRetard.map((e) => e.contact?.id)).toEqual(['c-1']);
    expect(s.semaine.map((e) => e.contact?.id)).toEqual(['c-3']);
  });
});

describe('recherche', () => {
  it('ignore accents, casse et ordre des mots', () => {
    const t = normaliserRecherche('Ingénieur  Logiciel — Cortex MOBILITÉ');
    expect(correspond(t, motsRecherche('mobilite ingenieur'))).toBe(true);
    expect(correspond(t, motsRecherche('rust'))).toBe(false);
    expect(motsRecherche('  ')).toEqual([]);
  });
});
