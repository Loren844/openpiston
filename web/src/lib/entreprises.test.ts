import { describe, expect, it } from 'vitest';
import { depuisTexte, versTexte } from './entreprises';

describe('listes d’entreprises en texte', () => {
  it('lit une entreprise par ligne, ses alias après les deux-points', () => {
    expect(depuisTexte('Pixelune : PXL, Pixelune Studio\n\n  Avelor  \navelor\nAcme :\n')).toEqual([
      { nom: 'Pixelune', alias: ['PXL', 'Pixelune Studio'] },
      { nom: 'Avelor', alias: [] },
      { nom: 'Acme', alias: [] },
    ]);
  });
  it('fait l’aller-retour', () => {
    const liste = [{ nom: 'Orbitane', alias: ['Orbitane Group'] }, { nom: 'Kerlann', alias: [] }];
    expect(depuisTexte(versTexte(liste))).toEqual(liste);
  });
});
