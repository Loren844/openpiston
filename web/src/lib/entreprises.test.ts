import { describe, expect, it } from 'vitest';
import type { Classification, Contact, FicheEntreprise, Offre } from '@shared/types';
import { depuisTexte, regrouperEntreprises, tagsUtilises, versTexte } from './entreprises';
import { rechercher } from './recherche';

const classe = (c: Partial<Classification> = {}): Classification => ({ type: 'non_classee', origine: null, cible: null, tags: [], ...c });
const offre = (id: string, entreprise: string, cle: string, c: Partial<Classification> = {}): Offre =>
  ({ id, entreprise, cleEntreprise: cle, classification: classe(c) }) as unknown as Offre;
const fiche = (f: Partial<FicheEntreprise> & { cle: string; nom: string }): FicheEntreprise => ({
  categorie: null,
  tags: [],
  alias: [],
  site: null,
  notes: '',
  modifieLe: '2026-12-01T00:00:00.000Z',
  ...f,
});
const contact = (id: string, entreprise: string | null, offres: string[] = []): Contact => ({ id, nom: id, entreprise, offres }) as unknown as Contact;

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

describe('regroupement par entreprise', () => {
  const offres = [
    offre('a1', 'Aérolys', 'aerolys'),
    offre('a2', 'AEROLYS', 'aerolys', { type: 'startup', origine: 'saisie', tags: ['drones'] }),
    offre('c1', 'Cortex Mobilité', 'cortex mobilite', { type: 'eti', origine: 'fiche', cible: 'Cortex' }),
    offre('v1', 'Voltane', 'voltane'),
  ];
  const fiches = [fiche({ cle: 'aerolys', nom: 'Aérolys', categorie: 'startup', tags: ['drones'], alias: ['Aéro Lys'] }), fiche({ cle: 'quartz', nom: 'Quartz' })];
  const contacts = [contact('k1', 'Aéro Lys'), contact('k2', null, ['c1']), contact('k3', 'Inconnue')];
  const g = regrouperEntreprises(offres, fiches, contacts);
  const par = (cle: string) => g.find((x) => x.cle === cle)!;

  it('une entrée par clé, fiches sans offre comprises, triées par nom', () => {
    expect(g.map((x) => x.nom)).toEqual(['Aérolys', 'Cortex Mobilité', 'Quartz', 'Voltane']);
    expect(par('aerolys').offres.map((o) => o.id)).toEqual(['a1', 'a2']);
    expect(par('quartz').offres).toEqual([]);
  });
  it('catégorie et tags de la fiche, sinon ceux des offres ; cible reprise des offres', () => {
    expect(par('aerolys')).toMatchObject({ type: 'startup', origine: 'saisie', tags: ['drones'] });
    expect(par('cortex mobilite')).toMatchObject({ type: 'eti', origine: 'fiche', cible: 'Cortex' });
    expect(par('voltane')).toMatchObject({ type: 'non_classee', origine: null });
  });
  it('rattache les contacts par entreprise (alias compris) ou par offre liée', () => {
    expect(par('aerolys').contacts.map((c) => c.id)).toEqual(['k1']);
    expect(par('cortex mobilite').contacts.map((c) => c.id)).toEqual(['k2']);
    expect(g.flatMap((x) => x.contacts).some((c) => c.id === 'k3')).toBe(false);
  });
  it('liste les tags utilisés', () => {
    expect(tagsUtilises(g)).toEqual(['drones']);
  });
  it('la recherche globale trouve une entreprise par tag ou alias', () => {
    const r = rechercher('drones', { offres: [], contacts: [], documents: [], entreprises: g });
    expect(r.map((x) => x.cle)).toEqual(['e:aerolys']);
    expect(rechercher('aero lys', { offres: [], contacts: [], documents: [], entreprises: g })[0]?.lien).toBe('/entreprises?e=aerolys');
  });
});
