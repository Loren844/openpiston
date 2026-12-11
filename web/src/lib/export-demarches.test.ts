import { describe, expect, it } from 'vitest';
import { suiviVide, type Offre, type Statut, type SuiviOffre } from '@shared/types';
import { exporterCsv, exporterMarkdown, filtrerDemarches } from './export-demarches';

function offre(statut: Statut, extra: Partial<Offre> = {}, suivi: Partial<SuiviOffre> = {}): Offre {
  return {
    id: Math.random().toString(36).slice(2),
    idDepot: null,
    remarques: null,
    poste: 'Développeur',
    entreprise: 'Aérolys',
    cleEntreprise: 'aerolys',
    lieu: 'Paris',
    ville: 'Paris',
    contrat: 'CDI',
    dateDigest: '2026-12-01',
    publieeBrut: null,
    publiee: null,
    sources: [{ site: 'LinkedIn', url: 'https://linkedin.com/jobs/view/1', canonique: 'https://linkedin.com/jobs/view/1', origine: 'journal' }],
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
    teletravail: { mode: 'hybride', extrait: 'Hybride', origine: 'annonce' },
    cv: null,
    lettre: null,
    ...extra,
    suivi: { ...suiviVide(), ...suivi },
  };
}

describe('export-demarches', () => {
  it('filtre par statut et période sans inventer de date', () => {
    const offres = [
      offre('ecartee', { entreprise: 'Écartée' }, { dateCandidature: '2026-12-05' }),
      offre('retenue', { entreprise: 'Retenue', dateDigest: '2026-12-06' }),
      offre('candidature_faite', { entreprise: 'Envoyée récente' }, { dateCandidature: '2026-12-08' }),
      offre('entretien', { entreprise: 'Ancienne' }, { dateCandidature: '2026-10-01' }),
      offre('candidature_faite', { entreprise: 'Sans date', dateDigest: null }),
    ];

    const envoyeesDec = filtrerDemarches(offres, { du: '2026-12-01', au: '2026-12-31', envoyeesSeulement: true });
    expect(envoyeesDec.map((o) => o.entreprise)).toEqual(['Envoyée récente']);

    const toutesDec = filtrerDemarches(offres, { du: '2026-12-01', au: '2026-12-31', envoyeesSeulement: false });
    expect(toutesDec.map((o) => o.entreprise)).toEqual(['Envoyée récente', 'Retenue']);

    const sansPeriode = filtrerDemarches(offres, { envoyeesSeulement: true });
    expect(sansPeriode.map((o) => o.entreprise)).toEqual(['Envoyée récente', 'Ancienne', 'Sans date']);
  });

  it('exporte en CSV UTF-8 BOM avec séparateur ; et protection contre l’injection de formules', () => {
    const offres = [
      offre(
        'entretien',
        { entreprise: '=CMD("calc")', poste: 'Ingénieur "C++" ; temps réel' },
        {
          dateCandidature: '2026-12-08',
          notes: '+Note\nligne 2',
          entretiens: [{ id: 'e1', date: '2026-12-12', heure: null, type: 'technique', lieu: '', interlocuteurs: '', preparation: '', compteRendu: '' }],
        },
      ),
    ];
    const csv = exporterCsv(offres);
    expect(csv.startsWith('\uFEFFDate;Entreprise;Poste;')).toBe(true);
    expect(csv).toContain(`"'=CMD(""calc"")"` );
    expect(csv).toContain(`"Ingénieur ""C++"" ; temps réel"`);
    expect(csv).toContain('2026-12-12 technique');
    expect(csv).toContain("'+Note · ligne 2");
  });

  it('exporte en Markdown avec synthèse, période et échappement des barres', () => {
    const offres = [
      offre('entretien', { entreprise: 'A | B', poste: 'Dev Rust' }, { dateCandidature: '2026-12-08', notes: 'Appel | positif' }),
      offre('candidature_faite', { entreprise: 'C', poste: 'Dev C' }, { dateCandidature: '2026-12-05' }),
    ];
    const md = exporterMarkdown(offres, { du: '2026-12-01', au: '2026-12-31' });
    expect(md).toContain('# Bilan des démarches');
    expect(md).toContain('du 1 déc. 2026 au 31 déc. 2026');
    expect(md).toContain('- **Candidatures envoyées** : 2');
    expect(md).toContain('- **Entretiens** : 1');
    expect(md).toContain('A \\| B');
    expect(md).toContain('Appel \\| positif');
  });
});
