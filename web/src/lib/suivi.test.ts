import { describe, expect, it } from 'vitest';
import { suiviVide, type Offre, type Statut, type SuiviOffre } from '@shared/types';
import { candidaturesDormantes, derniereActivite, estDormante, joursSansReponse } from './suivi';

function offre(id: string, statut: Statut, suivi: Partial<SuiviOffre> = {}): Offre {
  return {
    id,
    idDepot: null,
    remarques: null,
    poste: `Poste ${id}`,
    entreprise: `Entreprise ${id}`,
    cleEntreprise: `entreprise-${id}`,
    lieu: null,
    ville: null,
    contrat: null,
    dateDigest: '2026-11-01',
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
    suivi: { ...suiviVide(), ...suivi },
  };
}

describe('candidatures dormantes', () => {
  const jour = '2026-12-11';

  it('ne devine jamais une date absente et ignore les offres avec relance ou entretien à venir', () => {
    expect(joursSansReponse(offre('1', 'candidature_faite'), jour)).toBeNull();
    expect(joursSansReponse(offre('2', 'candidature_faite', { dateCandidature: '2026-11-10', relance: '2026-12-15' }), jour)).toBeNull();
    expect(
      joursSansReponse(
        offre('3', 'entretien', {
          dateCandidature: '2026-11-01',
          entretiens: [{ id: 'e1', date: '2026-12-14', heure: '10:00', type: 'visio', lieu: '', interlocuteurs: '', preparation: '', compteRendu: '' }],
        }),
        jour,
      ),
    ).toBeNull();
    expect(joursSansReponse(offre('4', 'refus', { dateCandidature: '2026-11-01' }), jour)).toBeNull();
  });

  it('prend en compte la dernière activité réelle (candidature, entretien passé, relance faite)', () => {
    const o1 = offre('1', 'candidature_faite', { dateCandidature: '2026-11-20' });
    expect(derniereActivite(o1, jour)).toBe('2026-11-20');
    expect(joursSansReponse(o1, jour)).toBe(21);
    expect(estDormante(o1, 14, jour)).toBe(true);
    expect(estDormante(o1, 30, jour)).toBe(false);

    // Une relance faite récemment remet le compteur à zéro.
    const o2 = offre('2', 'candidature_faite', {
      dateCandidature: '2026-11-10',
      historique: [{ date: '2026-12-05T09:00:00.000Z', type: 'relance_faite' }],
    });
    expect(derniereActivite(o2, jour)).toBe('2026-12-05');
    expect(joursSansReponse(o2, jour)).toBe(6);
    expect(estDormante(o2, 14, jour)).toBe(false);

    // Un entretien passé sans nouvelles depuis plus de 14 jours est détecté.
    const o3 = offre('3', 'entretien', {
      dateCandidature: '2026-11-01',
      entretiens: [{ id: 'e1', date: '2026-11-25', heure: null, type: 'rh', lieu: '', interlocuteurs: '', preparation: '', compteRendu: '' }],
    });
    expect(derniereActivite(o3, jour)).toBe('2026-11-25');
    expect(joursSansReponse(o3, jour)).toBe(16);

    expect(candidaturesDormantes([o2, o3, o1], 14, jour).map((x) => [x.offre.id, x.jours])).toEqual([
      ['1', 21],
      ['3', 16],
    ]);
  });
});
