import { describe, expect, it } from 'vitest';
import { depuisTexte, versTexte } from './entreprises';

describe('listes d’entreprises en texte', () => {
  it('lit une entreprise par ligne, ses alias après les deux-points', () => {
    expect(depuisTexte('Nintendo NERD : Nintendo, Nintendo European Research & Development\n\n  Safran  \nsafran\nAcme :\n')).toEqual([
      { nom: 'Nintendo NERD', alias: ['Nintendo', 'Nintendo European Research & Development'] },
      { nom: 'Safran', alias: [] },
      { nom: 'Acme', alias: [] },
    ]);
  });
  it('fait l’aller-retour', () => {
    const liste = [{ nom: 'Thales', alias: ['Thales Group'] }, { nom: 'MBDA', alias: [] }];
    expect(depuisTexte(versTexte(liste))).toEqual(liste);
  });
});
