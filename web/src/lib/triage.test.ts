import { describe, expect, it } from 'vitest';
import { suiviVide, type Offre, type Statut } from '@shared/types';
import { composerNoteEcart, fileTriage, voisinsOffre } from './triage';

function offre(id: string, statut: Statut, extra: Partial<Offre> = {}): Offre {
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
    suivi: suiviVide(),
  };
}

describe('triage', () => {
  it('ne garde que les nouvelles offres, triées de la plus récente à la plus ancienne puis sans date en dernier', () => {
    const offres = [
      offre('1', 'retenue', { dateDigest: '2026-12-11' }),
      offre('2', 'nouvelle', { dateDigest: '2026-12-08', entreprise: 'Bêta' }),
      offre('3', 'nouvelle', { dateDigest: '2026-12-10', entreprise: 'Gamma' }),
      offre('4', 'nouvelle', { dateDigest: null, entreprise: 'Alpha' }),
      offre('5', 'nouvelle', { dateDigest: '2026-12-10', entreprise: 'Alpha' }),
      offre('6', 'ecartee', { dateDigest: '2026-12-11' }),
    ];
    expect(fileTriage(offres).map((o) => o.id)).toEqual(['5', '3', '2', '4']);
  });

  it('ajoute un motif d’écart sans écraser les notes existantes', () => {
    expect(composerNoteEcart('', 'Trop loin')).toBe('Motif d’écart : Trop loin');
    expect(composerNoteEcart('Note existante', '  Hors cible  ')).toBe('Note existante\nMotif d’écart : Hors cible');
    expect(composerNoteEcart('Note existante', '   ')).toBe('Note existante');
  });

  it('calcule les voisins précédent et suivant et la position', () => {
    expect(voisinsOffre(['a', 'b', 'c'], 'a')).toEqual({ precedent: null, suivant: 'b', position: 1, total: 3 });
    expect(voisinsOffre(['a', 'b', 'c'], 'b')).toEqual({ precedent: 'a', suivant: 'c', position: 2, total: 3 });
    expect(voisinsOffre(['a', 'b', 'c'], 'c')).toEqual({ precedent: 'b', suivant: null, position: 3, total: 3 });
    expect(voisinsOffre(['a'], 'a')).toBeNull();
    expect(voisinsOffre(['a', 'b'], 'z')).toBeNull();
  });
});
