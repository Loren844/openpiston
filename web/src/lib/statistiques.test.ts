import { describe, expect, it } from 'vitest';
import { suiviVide, type Offre, type Statut, type SuiviOffre } from '@shared/types';
import { candidaturesParSemaine, mediane, modeTravail, repartition, repartitionClotures, synthese, tranchesDelai, typeEntreprise } from './statistiques';

function offre(statut: Statut, extra: Partial<Offre> = {}, suivi: Partial<SuiviOffre> = {}): Offre {
  return {
    id: Math.random().toString(36).slice(2),
    idDepot: null,
    remarques: null,
    poste: 'Poste',
    entreprise: 'Entreprise',
    cleEntreprise: 'entreprise',
    lieu: null,
    ville: null,
    contrat: null,
    dateDigest: null,
    publieeBrut: null,
    publiee: null,
    sources: [],
    statutDepot: null,
    statut,
    statutLu: statut,
    provenance: 'envoyee',
    manuelle: null,
    motifEcart: null,
    fiche: null,
    classification: { type: 'non_classee', origine: null, cible: null, tags: [] },
    experience: { niveau: 'non_indique', annees: null, extrait: null, origine: null },
    salaire: { texte: null, origine: null },
    teletravail: { mode: 'non_indique', extrait: null, origine: null },
    cv: null,
    lettre: null,
    ...extra,
    suivi: { ...suiviVide(), ...suivi },
  };
}

describe('statistiques', () => {
  it('médiane, y compris paire et vide', () => {
    expect(mediane([])).toBeNull();
    expect(mediane([5, 1, 3])).toBe(3);
    expect(mediane([4, 1, 3, 2])).toBe(2.5);
  });

  it('taux et délais sans rien inventer : pas de date, pas de délai', () => {
    const offres = [
      offre('nouvelle'),
      offre('ecartee'),
      offre('retenue'),
      offre('candidature_faite', { publiee: '2026-12-01' }, { dateCandidature: '2026-12-04' }),
      offre('candidature_faite'), // statut venu du dépôt, sans date
      offre('refus', { publiee: '2026-11-20' }, {
        dateCandidature: '2026-11-25',
        historique: [{ date: '2026-12-05T10:00:00.000Z', type: 'statut', de: 'candidature_faite', vers: 'refus' }],
      }),
      offre('entretien', {}, {
        dateCandidature: '2026-11-28',
        historique: [{ date: '2026-12-02T09:00:00.000Z', type: 'statut', de: 'candidature_faite', vers: 'entretien' }],
      }),
    ];
    const s = synthese(offres);
    expect(s).toMatchObject({ suivies: 6, retenues: 5, postulees: 4, postuleesDatees: 3, reponses: 2, entretiens: 1, refus: 1 });
    expect(s.tauxCandidature).toBeCloseTo(4 / 5);
    expect(s.tauxReponse).toBeCloseTo(2 / 4);
    expect(s.delaiPublicationCandidature).toEqual({ mediane: 4, n: 2 }); // 3 j et 5 j
    expect(s.delaiReponse).toEqual({ mediane: 7, n: 2 }); // 10 j et 4 j
    expect(synthese([offre('nouvelle')]).tauxCandidature).toBeNull();
  });

  it('candidatures par semaine : semaines vides comprises, statuts antérieurs ignorés', () => {
    const offres = [
      offre('candidature_faite', {}, { dateCandidature: '2026-12-08' }),
      offre('entretien', {}, { dateCandidature: '2026-12-09' }),
      offre('candidature_faite', {}, { dateCandidature: '2026-11-30' }),
      offre('a_postuler', {}, { dateCandidature: '2026-12-08' }),
    ];
    const r = candidaturesParSemaine(offres, '2026-12-09', 3);
    expect(r).toEqual([
      { semaine: '2026-11-23', candidatures: 0 },
      { semaine: '2026-11-30', candidatures: 1 },
      { semaine: '2026-12-07', candidatures: 2 },
    ]);
  });

  it('répartition par source, type et mode de travail avec taux de conversion, écartées exclues', () => {
    const src = (site: string) => ({ site, url: 'https://x', canonique: 'x', origine: 'journal' as const });
    const offres = [
      offre('entretien', { sources: [src('LinkedIn'), src('Indeed')], teletravail: { mode: 'hybride', extrait: 'Hybride', origine: 'annonce' } }),
      offre('refus', { sources: [src('LinkedIn')], teletravail: { mode: 'teletravail', extrait: 'Full remote', origine: 'annonce' } }),
      offre('candidature_faite', { sources: [src('LinkedIn')], teletravail: { mode: 'hybride', extrait: 'Hybride', origine: 'annonce' } }),
      offre('nouvelle', { sources: [src('LinkedIn')] }),
      offre('ecartee', { sources: [src('LinkedIn')] }),
      offre('nouvelle'),
    ];
    const parSite = repartition(offres, (o) => o.sources.map((s) => s.site));
    expect(parSite).toEqual([
      { cle: 'LinkedIn', vues: 4, postulees: 3, reponses: 2, entretiens: 1, tauxReponse: 2 / 3, tauxEntretien: 1 / 3 },
      { cle: 'Indeed', vues: 1, postulees: 1, reponses: 1, entretiens: 1, tauxReponse: 1, tauxEntretien: 1 },
      { cle: 'non indiqué', vues: 1, postulees: 0, reponses: 0, entretiens: 0, tauxReponse: null, tauxEntretien: null },
    ]);
    expect(typeEntreprise(offre('nouvelle', { classification: { type: 'grand_groupe', origine: 'liste', cible: null, tags: [] } }))).toBe('Grand groupe');
    expect(repartition(offres, (o) => [modeTravail(o)]).map((l) => [l.cle, l.vues, l.entretiens])).toEqual([
      ['Hybride', 2, 1],
      ['Non indiqué', 2, 0],
      ['Télétravail', 1, 0],
    ]);
  });

  it('tranches de délai entre publication et candidature', () => {
    const offres = [
      offre('candidature_faite', { publiee: '2026-12-01' }, { dateCandidature: '2026-12-01' }),
      offre('candidature_faite', { publiee: '2026-11-01' }, { dateCandidature: '2026-12-15' }),
      offre('candidature_faite', { publiee: '2026-12-10' }, { dateCandidature: '2026-12-01' }), // incohérent : ignoré
    ];
    expect(tranchesDelai(offres).map((t) => t.candidatures)).toEqual([1, 0, 0, 0, 1]);
  });

  it('répartition des motifs de clôture sur les refus', () => {
    const offres = [
      offre('refus', {}, { motifCloture: 'sans_reponse' }),
      offre('refus', {}, { motifCloture: 'sans_reponse' }),
      offre('refus', {}, { motifCloture: 'profil' }),
      offre('refus'),
      offre('candidature_faite'),
    ];
    expect(repartitionClotures(offres)).toEqual([
      { cle: 'Sans réponse (ghosting)', n: 2 },
      { cle: 'Non précisé', n: 1 },
      { cle: 'Profil / expérience', n: 1 },
    ]);
  });
});
