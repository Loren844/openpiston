import { describe, expect, it } from 'vitest';
import { suiviVide, type Contact, type Offre } from '@shared/types';
import {
  extraireVariables,
  rendreModele,
  SQUELETTES_DEPART,
  valeursDepuisContact,
  valeursDepuisOffre,
  variablesManquantes,
} from './modeles';

const offreBase: Offre = {
  id: '2026-12-01-acme-dev',
  idDepot: null,
  remarques: null,
  poste: 'Développeur Full-Stack',
  entreprise: 'Acme Corp',
  lieu: 'Lyon',
  ville: 'Lyon',
  contrat: 'CDI',
  dateDigest: '2026-12-01',
  publieeBrut: null,
  publiee: null,
  sources: [],
  statutDepot: null,
  statut: 'candidature_faite',
  statutLu: 'nouvelle',
  provenance: 'envoyee',
  manuelle: null,
  motifEcart: null,
  fiche: null,
  cleEntreprise: 'acme-corp',
  classification: { type: 'non_classee', origine: null, tags: [], cible: null },
  experience: { niveau: 'non_indique', annees: null, extrait: null, origine: null },
  salaire: { texte: null, origine: null },
  teletravail: { mode: 'non_indique', extrait: null, origine: null },
  cv: null,
  lettre: null,
  suivi: { ...suiviVide(), dateCandidature: '2026-12-05' },
};

const contactBase: Contact = {
  id: 'c-1234567890',
  nom: 'Camille Dupont',
  role: 'Tech Recruiter',
  entreprise: 'Acme Corp',
  email: 'camille@acme.example',
  telephone: null,
  lien: null,
  origine: null,
  notes: '',
  offres: [],
  aRecontacter: null,
  echanges: [],
  ajouteLe: '2026-12-01T10:00:00Z',
  modifieLe: '2026-12-01T10:00:00Z',
};

describe('modeles — variables et rendu', () => {
  it('extrait les variables uniques dans leur ordre d’apparition', () => {
    const vars = extraireVariables('Bonjour {{ interlocuteur }}, poste {{poste}} chez {{entreprise}} ({{poste}}).');
    expect(vars).toEqual(['interlocuteur', 'poste', 'entreprise']);
  });

  it('remplace uniquement les variables renseignées et conserve les autres intactes', () => {
    const texte = 'Bonjour {{interlocuteur}}, candidature {{poste}} chez {{entreprise}}.';
    expect(rendreModele(texte, { entreprise: 'Acme Corp', poste: '   ', interlocuteur: undefined })).toBe(
      'Bonjour {{interlocuteur}}, candidature {{poste}} chez Acme Corp.',
    );
  });

  it('signale les variables manquantes', () => {
    const texte = 'Bonjour {{interlocuteur}}, poste {{poste}} chez {{entreprise}} ({{custom}}).';
    expect(variablesManquantes(texte, { entreprise: 'Acme', poste: 'Dev' })).toEqual(['interlocuteur', 'custom']);
  });

  it('extrait les valeurs depuis une offre sans inventer de date si dateCandidature est absente', () => {
    const v = valeursDepuisOffre(offreBase, 'Camille Dupont');
    expect(v.entreprise).toBe('Acme Corp');
    expect(v.poste).toBe('Développeur Full-Stack');
    expect(v.interlocuteur).toBe('Camille Dupont');
    expect(v.date_candidature).toContain('2026');
    expect(v.date_candidature).toContain('5');

    const sansDate = valeursDepuisOffre({ ...offreBase, suivi: suiviVide() });
    expect(sansDate.date_candidature).toBeUndefined();
    expect(sansDate.interlocuteur).toBeUndefined();
  });

  it('extrait les valeurs depuis un contact sans inventer les champs vides', () => {
    expect(valeursDepuisContact(contactBase)).toEqual({
      interlocuteur: 'Camille Dupont',
      entreprise: 'Acme Corp',
    });
    expect(valeursDepuisContact({ ...contactBase, entreprise: null })).toEqual({
      interlocuteur: 'Camille Dupont',
    });
  });

  it('fournit des squelettes de départ sans réponses rédigées à la place de l’utilisateur', () => {
    expect(SQUELETTES_DEPART.length).toBeGreaterThanOrEqual(4);
    for (const s of SQUELETTES_DEPART) {
      expect(s.contenu).toContain('[à compléter');
    }
  });
});
