import { describe, expect, it } from 'vitest';
import { suiviVide, type Contact, type Offre } from '@shared/types';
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

describe('agenda des contacts et tests techniques', () => {
  it('ajoute les prises de contact prévues, en retard comprises', () => {
    const ev = evenementsAgenda([], [contact('c-1', '2026-12-01'), contact('c-2', null), contact('c-3', '2026-12-12')]);
    expect(ev.map((e) => e.cle)).toEqual(['c-1.contact', 'c-3.contact']);
    const s = sectionsAgenda(ev, '2026-12-09');
    expect(s.enRetard.map((e) => e.contact?.id)).toEqual(['c-1']);
    expect(s.semaine.map((e) => e.contact?.id)).toEqual(['c-3']);
  });

  it('classe les tests techniques selon leur date limite et leur statut', () => {
    const offre = {
      id: 'o-1',
      statut: 'entretien',
      suivi: {
        ...suiviVide(),
        tests: [
          { id: 'x-00000001', titre: 'En retard', type: 'maison', statut: 'en_cours', echeance: '2026-12-05', lien: '', notes: '' },
          { id: 'x-00000002', titre: 'Déjà rendu', type: 'maison', statut: 'rendu', echeance: '2026-12-06', lien: '', notes: '' },
          { id: 'x-00000003', titre: 'Cette semaine', type: 'etude_de_cas', statut: 'a_faire', echeance: '2026-12-12', lien: '', notes: '' },
          { id: 'x-00000004', titre: 'Sans date', type: 'qcm', statut: 'a_faire', echeance: null, lien: '', notes: '' },
        ],
      },
    } as unknown as Offre;
    const ev = evenementsAgenda([offre]);
    expect(ev.map((e) => e.test?.id)).toEqual(['x-00000001', 'x-00000002', 'x-00000003']);
    const s = sectionsAgenda(ev, '2026-12-09');
    expect(s.enRetard.map((e) => e.test?.id)).toEqual(['x-00000001']);
    expect(s.passes.map((e) => e.test?.id)).toEqual(['x-00000002']);
    expect(s.semaine.map((e) => e.test?.id)).toEqual(['x-00000003']);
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
