import { describe, expect, it } from 'vitest';
import { suiviVide, type Offre, type Statut } from '@shared/types';
import {
  aDesConditions,
  candidatsComparateur,
  formatFixeBrut,
  PACKAGE_VIDE,
  selectionInitialeComparateur,
} from './comparateur';

const offre = (id: string, statut: Statut, entreprise: string, pkg: Offre['suivi']['package'] = null): Offre =>
  ({
    id,
    statut,
    entreprise,
    poste: `Poste ${id}`,
    suivi: { ...suiviVide(), package: pkg },
  }) as unknown as Offre;

describe('comparateur d’offres et packages', () => {
  it('détecte si une offre a au moins une condition renseignée', () => {
    expect(aDesConditions(offre('o1', 'entretien', 'Acme', null))).toBe(false);
    expect(aDesConditions(offre('o2', 'entretien', 'Acme', { ...PACKAGE_VIDE }))).toBe(false);
    expect(aDesConditions(offre('o3', 'entretien', 'Acme', { ...PACKAGE_VIDE, fixeBrutAnnuel: 45000 }))).toBe(true);
    expect(aDesConditions(offre('o4', 'entretien', 'Acme', { ...PACKAGE_VIDE, avantages: '10 RTT' }))).toBe(true);
  });

  it('trie les candidats en mettant offres reçues, entretiens puis offres avec package en premier, sans les écartées', () => {
    const liste = [
      offre('ecartee', 'ecartee', 'Zeta'),
      offre('cand', 'candidature_faite', 'Delta'),
      offre('ent', 'entretien', 'Gamma'),
      offre('off', 'offre', 'Beta'),
      offre('cand-pkg', 'candidature_faite', 'Alpha', { ...PACKAGE_VIDE, fixeBrutAnnuel: 48000 }),
    ];
    expect(candidatsComparateur(liste).map((o) => o.id)).toEqual(['off', 'ent', 'cand-pkg', 'cand']);
  });

  it('sélectionne jusqu’à 4 offres prioritaires par défaut', () => {
    const liste = [
      offre('o1', 'offre', 'A'),
      offre('o2', 'offre', 'B'),
      offre('o3', 'entretien', 'C'),
      offre('o4', 'entretien', 'D'),
      offre('o5', 'entretien', 'E'),
      offre('o6', 'candidature_faite', 'F'),
    ];
    expect(selectionInitialeComparateur(liste)).toEqual(['o1', 'o2', 'o3', 'o4']);
  });

  it('formate le salaire fixe brut annuel sans aucune estimation de net', () => {
    expect(formatFixeBrut(null)).toBeNull();
    expect(formatFixeBrut(undefined)).toBeNull();
    const texte = formatFixeBrut(48500)!;
    expect(texte).toContain('48');
    expect(texte).toContain('500');
    expect(texte).toContain('brut / an');
  });
});
