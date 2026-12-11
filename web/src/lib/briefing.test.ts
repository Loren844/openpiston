import { describe, expect, it } from 'vitest';
import type { Contact, Entretien, Offre, Question } from '@shared/types';
import { contactsPourBriefing, estUrlHttp, grouperQuestionsBriefing, urlBriefing } from './briefing';

const q = (id: string, champs: Partial<Question> = {}): Question => ({
  id,
  texte: `Question ${id}`,
  reponse: '',
  categorie: 'technique',
  entreprise: null,
  typesEntretien: [],
  posees: [],
  ajouteeLe: '2026-12-01T10:00:00Z',
  modifieeLe: '2026-12-01T10:00:00Z',
  ...champs,
});

const contact = (id: string, nom: string, champs: Partial<Contact> = {}): Contact => ({
  id,
  nom,
  entreprise: null,
  role: null,
  email: null,
  telephone: null,
  lien: null,
  origine: null,
  notes: '',
  offres: [],
  aRecontacter: null,
  echanges: [],
  ajouteLe: '2026-12-01T10:00:00Z',
  modifieLe: '2026-12-01T10:00:00Z',
  ...champs,
});

describe('briefing d’entretien', () => {
  it('construit une URL encodée pour le briefing', () => {
    expect(urlBriefing('2026-12-01_acme', 'e-abc123')).toBe('/offres/2026-12-01_acme/entretiens/e-abc123');
    expect(urlBriefing('offre/1', 'e 2')).toBe('/offres/offre%2F1/entretiens/e%202');
  });

  it('reconnaît uniquement les liens http(s) sans espaces internes', () => {
    expect(estUrlHttp('https://meet.google.com/abc-defg-hij')).toBe(true);
    expect(estUrlHttp('  http://visio.local/salle  ')).toBe(true);
    expect(estUrlHttp('12 rue de la Paix, Paris')).toBe(false);
    expect(estUrlHttp('javascript:alert(1)')).toBe(false);
    expect(estUrlHttp(null)).toBe(false);
  });

  it('sépare les questions attendues et les questions à poser tout en respectant l’ordre de pertinence', () => {
    const offre: Pick<Offre, 'entreprise' | 'cleEntreprise'> = { entreprise: 'Acme Corp', cleEntreprise: 'acme' };
    const entretien: Pick<Entretien, 'type'> = { type: 'technique' };
    const liste = [
      q('q-gen', { texte: 'Générale' }),
      q('q-autre', { texte: 'Autre société', entreprise: 'Beta' }),
      q('q-type', { texte: 'Technique', typesEntretien: ['technique'] }),
      q('q-ent', { texte: 'Spécifique Acme', entreprise: 'Acme' }),
      q('q-poser-1', { texte: 'Quelle est la stack ?', categorie: 'a_poser' }),
      q('q-poser-autre', { texte: 'Question RH seule', categorie: 'a_poser', typesEntretien: ['rh'] }),
    ];
    const g = grouperQuestionsBriefing(liste, offre, entretien);
    expect(g.recruteur.map((x) => x.id)).toEqual(['q-ent', 'q-type', 'q-gen']);
    expect(g.aPoser.map((x) => x.id)).toEqual(['q-poser-1']);
  });

  it('distingue les contacts liés à l’entretien et les autres contacts pertinents sans doublons', () => {
    const offre = { id: 'o-1', entreprise: 'Acme SAS', cleEntreprise: 'acme' };
    const entretien = { contactIds: ['c-2'] };
    const contacts = [
      contact('c-1', 'Alice', { entreprise: 'Acme', offres: [] }),
      contact('c-2', 'Bruno', { entreprise: 'Acme', offres: ['o-1'] }),
      contact('c-3', 'Chloé', { entreprise: 'Cabinet Recrutement', offres: ['o-1'] }),
      contact('c-4', 'David', { entreprise: 'Autre', offres: ['o-9'] }),
    ];
    const r = contactsPourBriefing(contacts, offre, entretien);
    expect(r.liesEntretien.map((c) => c.id)).toEqual(['c-2']);
    expect(r.autresPertinents.map((c) => c.id)).toEqual(['c-3', 'c-1']);
  });
});
