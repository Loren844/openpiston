import { describe, expect, it } from 'vitest';
import { suiviVide, type Contact, type DocumentCandidature, type Offre } from '@shared/types';
import { extraire, rechercher } from './recherche';

const offre = (id: string, champs: Partial<Offre> = {}, notes = ''): Offre =>
  ({
    id,
    poste: null,
    entreprise: null,
    lieu: null,
    ville: null,
    contrat: null,
    remarques: null,
    motifEcart: null,
    fiche: null,
    manuelle: null,
    ...champs,
    suivi: { ...suiviVide(), notes },
  }) as unknown as Offre;

const contact = (id: string, nom: string, entreprise = '', notes = ''): Contact =>
  ({ id, nom, entreprise, role: '', email: '', origine: '', notes, echanges: [] }) as unknown as Contact;

const doc = (nom: string, tex: string | null): DocumentCandidature =>
  ({ id: nom, type: 'cv', nom, dossier: 'cv', tex, pdf: null, autres: [], date: null, jetons: nom.split('-') }) as DocumentCandidature;

const sources = {
  offres: [
    offre('o1', { poste: 'Ingénieur logiciel embarqué', entreprise: 'Élara', ville: 'Massy' }),
    offre('o2', { poste: 'Développeur C++', entreprise: 'Brisebois' }, 'Contact pris avec l’équipe Élara au salon'),
    offre('o3', { poste: 'Firmware', entreprise: 'Avelor', fiche: { texteAnnonce: 'Vous travaillerez sur un RTOS temps réel.' } as Offre['fiche'] }),
  ],
  contacts: [contact('c-1', 'Camille Martin', 'Elara', 'Rencontrée au forum')],
  documents: [doc('cv-elara-embarque-2026-12-01', 'cv/cv-elara-embarque-2026-12-01.tex'), doc('lettre-brisebois', null)],
};

describe('recherche globale', () => {
  it('ignore les accents et la casse, et cherche partout', () => {
    const r = rechercher('ELARA', sources);
    expect(r.map((x) => x.cle)).toEqual(['o:o1', 'o:o2', 'c:c-1', 'd:cv-elara-embarque-2026-12-01']);
  });

  it('classe d’abord ce qui correspond au titre et donne un extrait sinon', () => {
    const r = rechercher('elara', sources).filter((x) => x.type === 'offre');
    expect(r[0].cle).toBe('o:o1');
    expect(r[0].extrait).toBeNull();
    expect(r[1].extrait).toMatch(/^Notes : .*Élara au salon/);
  });

  it('ne répète pas en extrait ce que le sous-titre montre déjà', () => {
    const c = { ...contact('c-2', 'Lou Roy'), role: 'Responsable logiciel' } as Contact;
    const r = rechercher('logiciel', { offres: [], contacts: [c], documents: [] });
    expect(r).toHaveLength(1);
    expect(r[0].extrait).toBeNull();
  });

  it('exige tous les mots, éventuellement dans des champs différents', () => {
    expect(rechercher('avelor rtos', sources).map((x) => x.cle)).toEqual(['o:o3']);
    expect(rechercher('avelor brisebois', sources)).toEqual([]);
    expect(rechercher('   ', sources)).toEqual([]);
  });

  it('donne les bons liens', () => {
    const r = rechercher('elara', sources);
    expect(r.find((x) => x.type === 'offre')!.lien).toBe('/offres/o1');
    expect(r.find((x) => x.type === 'contact')!.lien).toBe('/contacts?c=c-1');
    expect(r.find((x) => x.type === 'document')!.lien).toBe('/documents/editer?fichier=cv%2Fcv-elara-embarque-2026-12-01.tex');
    expect(rechercher('lettre brisebois', sources).find((x) => x.type === 'document')!.lien).toBe('/documents');
  });

  it('trouve les pages par leurs mots-clés', () => {
    expect(rechercher('kanban', sources).map((x) => x.titre)).toEqual(['Candidatures']);
    expect(rechercher('sauvegarde', sources)[0].lien).toBe('/donnees');
  });

  it('limite le nombre de résultats par groupe', () => {
    const offres = Array.from({ length: 20 }, (_, i) => offre(`o${i}`, { poste: `Poste ${i}`, entreprise: 'Acme' }));
    expect(rechercher('acme', { offres, contacts: [], documents: [] })).toHaveLength(8);
  });

  it('trouve les sources de veille manuelle et renvoie vers /offres?sources=1', () => {
    const r = rechercher('rust wttj', {
      offres: [],
      contacts: [],
      documents: [],
      sourcesVeille: [
        {
          id: 's-1234567890',
          nom: 'WTTJ Rust Paris',
          url: 'https://www.welcometothejungle.com/fr/jobs?query=rust',
          notes: 'Vérifier le mardi',
          vueLe: null,
          ajouteeLe: '2026-12-10T10:00:00.000Z',
          modifieeLe: '2026-12-10T10:00:00.000Z',
        },
      ],
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ type: 'source', titre: 'WTTJ Rust Paris', lien: '/offres?sources=1' });
  });

  it('trouve les modèles de messages et renvoie vers /modeles?m=<id>#<id>', () => {
    const r = rechercher('relance j+7', {
      offres: [],
      contacts: [],
      documents: [],
      modeles: [
        {
          id: 't-12345678',
          titre: 'Relance J+7',
          categorie: 'relance',
          contenu: 'Bonjour {{interlocuteur}}, je reviens vers vous pour {{poste}} chez {{entreprise}}.',
          tags: ['email', 'suivi'],
          ajouteLe: '2026-12-10T10:00:00.000Z',
          modifieLe: '2026-12-10T10:00:00.000Z',
        },
      ],
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ type: 'modele', titre: 'Relance J+7', lien: '/modeles?m=t-12345678#t-12345678' });
  });
});

describe('extrait', () => {
  it('coupe autour du mot, avec des points de suspension', () => {
    const t = `${'a'.repeat(100)} Équipe embarquée ${'b'.repeat(100)}`;
    const e = extraire(t, 'equipe');
    expect(e.startsWith('…')).toBe(true);
    expect(e.endsWith('…')).toBe(true);
    expect(e).toContain('Équipe embarquée');
  });
});
