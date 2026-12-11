import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyserExperience, analyserSalaire, analyserTeletravail } from '../parse/analyse.ts';
import { lireDate, lundiDeLaSemaine } from '../parse/dates.ts';
import { inventorierDocuments, estGenerique } from '../parse/documents.ts';
import { ciblePrioritaire, classifier, GRANDS_GROUPES_PAR_DEFAUT, validerListe, validerListes, validerSaisieEntreprises } from '../parse/entreprises.ts';
import { lireFiche } from '../parse/fiche.ts';
import { construireJeu, villeDepuisLieu, type Lecteur } from '../parse/index.ts';
import { cleColonne, lireJournal, statutDepuisTexte } from '../parse/journal.ts';
import { decouperLigne, lireTableaux } from '../parse/tableau.ts';
import { slugifier, valeurOuNull } from '../parse/texte.ts';
import { extraireUrls, siteDepuisUrl, urlCanonique } from '../parse/urls.ts';
import type { Avertissement } from '../../shared/types.ts';

const FIXTURE = join(import.meta.dirname, 'fixtures', 'ancien-format');

function lecteurMemoire(fichiers: Record<string, string>, autres: string[] = []): Lecteur {
  return {
    lister: () => [...Object.keys(fichiers), ...autres],
    lire: (c) => fichiers[c] ?? null,
  };
}

// Orbitane est fictive : ajoutée à la liste pour tester le badge « grand groupe » venant de la liste.
const GROUPES_FIXTURE = { grandsGroupes: [...GRANDS_GROUPES_PAR_DEFAUT, { nom: 'Orbitane', alias: [] }], ciblesPrioritaires: [] };
const DEFAUT = { grandsGroupes: GRANDS_GROUPES_PAR_DEFAUT, ciblesPrioritaires: [] };
const VIDE = { grandsGroupes: [], ciblesPrioritaires: [] };

function lecteurReel(): Lecteur {
  const fichiers: Record<string, string> = {};
  for (const f of readdirSync(join(FIXTURE, 'offres'))) fichiers[`offres/${f}`] = readFileSync(join(FIXTURE, 'offres', f), 'utf8');
  fichiers['profil.md'] = '# Profil';
  const listing = readFileSync(join(FIXTURE, 'listing-cv-lettres.txt'), 'utf8').split('\n').filter(Boolean);
  return lecteurMemoire(fichiers, listing);
}

// ---------------------------------------------------------------------------
describe('texte', () => {
  it('slugifie accents et ligatures', () => {
    expect(slugifier('Intégrateur Logiciel Temps Réel (H/F)')).toBe('integrateur-logiciel-temps-reel-h-f');
    expect(slugifier('Cœur de métier')).toBe('coeur-de-metier');
  });
  it('reconnaît les valeurs absentes', () => {
    for (const v of ['', ' ', 'non indiqué', 'Non indiqué.', 'N/A', '—', 'non précisé', '`non indiqué`']) expect(valeurOuNull(v)).toBeNull();
    expect(valeurOuNull(' CDI ')).toBe('CDI');
  });
});

describe('dates', () => {
  it('lit les formats rencontrés', () => {
    expect(lireDate('2026-12-07')).toBe('2026-12-07');
    expect(lireDate('2026-12-07 (republiée)')).toBe('2026-12-07');
    expect(lireDate('publiée le 7 déc. 2026 (22:25 UTC)')).toBe('2026-12-07');
    expect(lireDate('1er février 2027')).toBe('2027-02-01');
    expect(lireDate('07/12/2026')).toBe('2026-12-07');
    expect(lireDate('12 août 2026')).toBe('2026-08-12');
  });
  it('refuse les dates impossibles ou absentes', () => {
    expect(lireDate('2026-02-30')).toBeNull();
    expect(lireDate('non indiqué')).toBeNull();
    expect(lireDate(null)).toBeNull();
    expect(lireDate('il y a 3 jours')).toBeNull();
  });
  it('calcule le lundi de la semaine ISO', () => {
    expect(lundiDeLaSemaine('2026-12-09')).toBe('2026-12-07');
    expect(lundiDeLaSemaine('2026-12-13')).toBe('2026-12-07');
    expect(lundiDeLaSemaine('2026-12-07')).toBe('2026-12-07');
  });
});

describe('URL canonique', () => {
  it('retire les paramètres de suivi', () => {
    expect(urlCanonique('https://www.hellowork.com/fr-fr/emplois/80000001.html?utm_source=x&utm_medium=y#top')).toBe(
      'https://hellowork.com/fr-fr/emplois/80000001.html',
    );
  });
  it('garde les paramètres qui identifient l’offre', () => {
    expect(urlCanonique('https://carrieres.orbitane.example/fr/fr/apply?jobSeqNo=ABC&utm_campaign=z')).toBe(
      'https://carrieres.orbitane.example/fr/fr/apply?jobSeqNo=ABC',
    );
  });
  it('normalise LinkedIn (id numérique, sous-domaine pays, recherche)', () => {
    const attendu = 'https://linkedin.com/jobs/view/4491284786';
    expect(urlCanonique('https://www.linkedin.com/jobs/view/4491284786/?refId=abc&trackingId=def')).toBe(attendu);
    expect(urlCanonique('https://fr.linkedin.com/jobs/view/ingenieur-r-d-logiciel-c-4491284786')).toBe(attendu);
    expect(urlCanonique('https://www.linkedin.com/jobs/search/?currentJobId=4491284786&keywords=embarque')).toBe(attendu);
  });
  it('normalise Indeed (jk) et Welcome to the Jungle (langue)', () => {
    expect(urlCanonique('https://fr.indeed.com/viewjob?jk=ABC123&from=serp&vjs=3')).toBe('https://indeed.com/viewjob?jk=abc123');
    expect(urlCanonique('https://fr.indeed.com/rc/clk?jk=abc123&tk=x')).toBe('https://indeed.com/viewjob?jk=abc123');
    expect(urlCanonique('https://www.welcometothejungle.com/en/companies/orbitane/jobs/xyz_paris?q=1')).toBe(
      urlCanonique('https://www.welcometothejungle.com/fr/companies/orbitane/jobs/xyz_paris/'),
    );
  });
  it('refuse ce qui n’est pas une URL http(s)', () => {
    expect(urlCanonique('non indiqué')).toBeNull();
    expect(urlCanonique('javascript:alert(1)')).toBeNull();
    expect(urlCanonique('ftp://exemple.fr/a')).toBeNull();
  });
  it('ne plante pas sur un pourcentage mal formé dans le chemin', () => {
    expect(urlCanonique('https://exemple.fr/offres/100%-remote/?utm_source=x')).toBe('https://exemple.fr/offres/100%-remote');
  });
  it('extrait les URL d’un texte Markdown', () => {
    expect(extraireUrls('[lien](https://a.fr/x) et <https://b.fr/y>, puis https://c.fr/z.')).toEqual([
      'https://a.fr/x',
      'https://b.fr/y',
      'https://c.fr/z',
    ]);
  });
  it('nomme les sites', () => {
    expect(siteDepuisUrl('https://fr.indeed.com/viewjob?jk=1')).toBe('Indeed');
    expect(siteDepuisUrl('https://job-boards.eu.greenhouse.io/pixelune/jobs/1')).toBe('Greenhouse');
    expect(siteDepuisUrl('https://carrieres.orbitane.example/x')).toBe('Site carrieres.orbitane.example');
  });
});

describe('tableaux Markdown', () => {
  it('respecte les barres échappées', () => {
    expect(decouperLigne('| a | b \\| c | d |')).toEqual(['a', 'b | c', 'd']);
    expect(decouperLigne('| a || c |')).toEqual(['a', '', 'c']);
  });
  it('recolle une barre non échappée dans la colonne Poste et le signale', () => {
    const av: Avertissement[] = [];
    const md = '| Date | Poste | URL |\n|---|---|---|\n| 2026-12-01 | Dev C | C++ | https://a.fr/1 |\n';
    const [t] = lireTableaux(md, 'x.md', av);
    expect(t.lignes[0].cellules).toEqual(['2026-12-01', 'Dev C | C++', 'https://a.fr/1']);
    expect(av).toHaveLength(1);
  });
  it('complète une ligne trop courte et le signale', () => {
    const av: Avertissement[] = [];
    const [t] = lireTableaux('| A | B | C |\n|:--|:-:|--:|\n| 1 | 2 |\n', 'x.md', av);
    expect(t.lignes[0].cellules).toEqual(['1', '2', '']);
    expect(av[0].message).toMatch(/incomplète/);
  });
  it('ignore les tableaux dans un bloc de code', () => {
    expect(lireTableaux('```\n| A |\n|---|\n| 1 |\n```\n', 'x.md', [])).toHaveLength(0);
  });
});

describe('journal envoyees.md', () => {
  it('reconnaît les colonnes quel que soit l’ordre ou l’accentuation', () => {
    expect(cleColonne('Date digest')).toBe('dateDigest');
    expect(cleColonne('Publiée le')).toBe('publiee');
    expect(cleColonne('Date de publication')).toBe('publiee');
    expect(cleColonne('Société')).toBe('entreprise');
    expect(cleColonne('Lien')).toBe('url');
    expect(cleColonne('Couleur')).toBeNull();
  });
  it('traduit les statuts écrits à la main', () => {
    expect(statutDepuisTexte('retenue')).toBe('retenue');
    expect(statutDepuisTexte('Candidature faite (2026-12-10)')).toBe('candidature_faite');
    expect(statutDepuisTexte('`écartée`')).toBe('ecartee');
    expect(statutDepuisTexte('à postuler')).toBe('a_postuler');
    expect(statutDepuisTexte('')).toBeNull();
    expect(statutDepuisTexte('peut-être')).toBeNull();
  });
  it('accepte des colonnes réordonnées et manquantes', () => {
    const md = [
      '| URL | Entreprise | Poste |',
      '|---|---|---|',
      '| https://exemple.fr/o/1 | ACME | Dev embarqué |',
    ].join('\n');
    const [l] = lireJournal(md, 'x.md', []);
    expect(l).toMatchObject({ entreprise: 'ACME', poste: 'Dev embarqué', lieu: null, contrat: null, statut: null, type: 'envoyee' });
  });
});

describe('analyse : expérience', () => {
  it('ne prend « confirmé » que pour un profil, pas pour une source ou une date', () => {
    const v = (texte: string) => analyserExperience([{ texte, origine: 'remarques' }]).niveau;
    expect(v('Seule source confirmée.')).toBe('non_indique');
    expect(v('Date de publication confirmée sur le site.')).toBe('non_indique');
    expect(v('Profil confirmé recherché.')).toBe('a_verifier');
    expect(v('Ingénieur(e) confirmé(e)')).toBe('a_verifier');
    expect(v('Développeuse confirmée en C')).toBe('a_verifier');
  });

  it('lit un nombre d’années lié à l’expérience', () => {
    const r = analyserExperience([{ texte: 'Vous avez au moins 3 ans d’expérience en C.', origine: 'annonce' }]);
    expect(r).toMatchObject({ niveau: 'alerte', annees: 3, origine: 'annonce' });
  });
  it('accepte 0 à 2 ans sans alerte', () => {
    expect(analyserExperience([{ texte: 'Expérience : 0 à 2 ans', origine: 'fiche' }]).niveau).toBe('ok');
  });
  it('ne confond pas Bac+5, des effectifs ou un budget avec une expérience', () => {
    const t = 'Diplômé Bac+5. Orbitane compte 85 000 collaborateurs dans 65 pays et investit 4,5 milliards par an.';
    expect(analyserExperience([{ texte: t, origine: 'annonce' }]).niveau).toBe('non_indique');
  });
  it('signale « à vérifier » une formulation sans nombre', () => {
    const r = analyserExperience([{ texte: 'vous justifiez d’une expérience significative dans le domaine', origine: 'annonce' }]);
    expect(r.niveau).toBe('a_verifier');
    expect(r.annees).toBeNull();
    expect(r.extrait).toMatch(/expérience significative/);
  });
  it('lit les motifs d’écart (« 5 ans + 2 ans de lead » → 5)', () => {
    const r = analyserExperience([{ texte: '5 ans + 2 ans de lead', origine: 'motif' }]);
    expect(r).toMatchObject({ niveau: 'alerte', annees: 5 });
  });
  it('préfère une durée chiffrée à une formulation vague, même dans une source moins prioritaire', () => {
    const r = analyserExperience([
      { texte: 'Lead développeur embarqué', origine: 'poste' },
      { texte: '7 ans minimum, poste de lead', origine: 'motif' },
    ]);
    expect(r).toMatchObject({ niveau: 'alerte', annees: 7, origine: 'motif' });
  });
  it('rend « non indiqué » quand rien n’est écrit', () => {
    expect(analyserExperience([{ texte: null, origine: 'fiche' }])).toEqual({ niveau: 'non_indique', annees: null, extrait: null, origine: null });
  });
});

describe('analyse : salaire', () => {
  it('prend le champ de la fiche s’il existe', () => {
    expect(analyserSalaire('42–48 k€ brut annuel', null)).toEqual({ texte: '42–48 k€ brut annuel', origine: 'fiche' });
  });
  it('trouve un montant explicite dans l’annonce', () => {
    expect(analyserSalaire(null, 'Rémunération : 45 000 € brut annuel\nAutre ligne').texte).toBe('Rémunération : 45 000 € brut annuel');
  });
  it('n’invente rien (« package attractif », milliards)', () => {
    const t = '- Un package de rémunération attractif\nLe Groupe investit près de 4,5 milliards d’euros par an';
    expect(analyserSalaire(null, t)).toEqual({ texte: null, origine: null });
  });
});

describe('analyse : télétravail', () => {
  it('détecte le télétravail complet, l’hybride et le présentiel explicites', () => {
    expect(analyserTeletravail([{ texte: 'Poste en full remote depuis la France.', origine: 'annonce' }]).mode).toBe('teletravail');
    expect(analyserTeletravail([{ texte: 'Télétravail 2 jours par semaine possible.', origine: 'annonce' }]).mode).toBe('hybride');
    expect(analyserTeletravail([{ texte: 'Organisation en travail hybride.', origine: 'annonce' }]).mode).toBe('hybride');
    expect(analyserTeletravail([{ texte: 'Paris (hybride)', origine: 'lieu' }]).mode).toBe('hybride');
    expect(analyserTeletravail([{ texte: 'Poste en présentiel uniquement, pas de télétravail.', origine: 'annonce' }]).mode).toBe('presentiel');
    expect(analyserTeletravail([{ texte: 'Lyon (sur site)', origine: 'lieu' }]).mode).toBe('presentiel');
  });

  it('n’invente rien et évite les faux positifs techniques', () => {
    expect(analyserTeletravail([{ texte: 'Début, salaire, télétravail : non précisés.', origine: 'remarques' }]).mode).toBe('non_indique');
    expect(analyserTeletravail([{ texte: 'Développement logiciel pour véhicules hybrides et architectures cloud hybride.', origine: 'annonce' }]).mode).toBe('non_indique');
    expect(analyserTeletravail([{ texte: 'CDI basé à Toulouse.', origine: 'annonce' }]).mode).toBe('non_indique');
  });
});

describe('entreprises', () => {
  it('classe les grands groupes de la liste, alias compris', () => {
    expect(classifier('Thales', null, DEFAUT).type).toBe('grand_groupe');
    expect(classifier('KNDS / Nexter', null, DEFAUT).type).toBe('grand_groupe');
    expect(classifier('Renault Group', null, DEFAUT).type).toBe('grand_groupe');
    expect(classifier('Brisebois Électronique', null, DEFAUT).type).toBe('non_classee');
  });
  it('n’accroche pas un mot au milieu d’un autre', () => {
    expect(classifier('Thalesia Conseil', null, DEFAUT).type).toBe('non_classee');
  });
  it('respecte la classification écrite dans la fiche', () => {
    expect(classifier('Inconnue SA', 'grand_groupe', VIDE)).toEqual({ type: 'grand_groupe', origine: 'fiche', cible: null, tags: [] });
    expect(classifier('Inconnue SA', 'eti', VIDE).type).toBe('eti');
  });
  it('reconnaît les cibles prioritaires de la liste, alias compris', () => {
    const cibles = [{ nom: 'Pixelune', alias: ['PXL'] }, { nom: 'Atelier Quartz' }];
    expect(ciblePrioritaire('Pixelune Studio', cibles)).toBe('Pixelune');
    expect(ciblePrioritaire('PXL (Paris)', cibles)).toBe('Pixelune');
    expect(ciblePrioritaire('Pixelunettes', cibles)).toBeNull();
    expect(ciblePrioritaire('atelier quartz', cibles)).toBe('Atelier Quartz');
    expect(ciblePrioritaire('Pixelune', [])).toBeNull();
    // Une cible peut aussi être un grand groupe : les deux badges.
    expect(classifier('Orbitane', null, { grandsGroupes: [{ nom: 'Orbitane' }], ciblesPrioritaires: [{ nom: 'Orbitane' }] })).toEqual({
      type: 'grand_groupe',
      origine: 'liste',
      cible: 'Orbitane',
      tags: [],
    });
  });
  it('valide entreprises.json', () => {
    expect(validerListe({ grandsGroupes: ['Avelor', { nom: 'Kerlann', alias: ['Kerlann Systèmes', ' ', 3] }] })).toEqual([
      { nom: 'Avelor', alias: [] },
      { nom: 'Kerlann', alias: ['Kerlann Systèmes'] },
    ]);
    expect(() => validerListe({})).toThrow(/grandsGroupes/);
    expect(() => validerListe({ grandsGroupes: [{ nom: '' }] })).toThrow(/entrée n° 1/);
  });
  it('reprend la cible d’avant la 5.0 dans un fichier sans « ciblesPrioritaires »', () => {
    expect(validerListes({ grandsGroupes: [] })).toEqual({ listes: { grandsGroupes: [], ciblesPrioritaires: [] }, migrer: true });
    expect(validerListes({ grandsGroupes: [], ciblesPrioritaires: [] })).toEqual({ listes: { grandsGroupes: [], ciblesPrioritaires: [] }, migrer: false });
    expect(() => validerListes({ grandsGroupes: [], ciblesPrioritaires: 'Pixelune' })).toThrow(/ciblesPrioritaires/);
  });
  it('valide une saisie de la page Profil', () => {
    expect(validerSaisieEntreprises({ grandsGroupes: ['A'], ciblesPrioritaires: [{ nom: ' B ', alias: ['b2'] }] })).toEqual({
      grandsGroupes: [{ nom: 'A', alias: [] }],
      ciblesPrioritaires: [{ nom: 'B', alias: ['b2'] }],
    });
    expect(() => validerSaisieEntreprises({ grandsGroupes: [] })).toThrow(/ciblesPrioritaires/);
    expect(() => validerSaisieEntreprises({ grandsGroupes: [], ciblesPrioritaires: [{ nom: 'x'.repeat(121) }] })).toThrow(/trop long/);
    expect(() => validerSaisieEntreprises(null)).toThrow();
  });
});

describe('documents', () => {
  it('regroupe .tex/.pdf, ignore les modèles et repère les CV génériques', () => {
    const listing = readFileSync(join(FIXTURE, 'listing-cv-lettres.txt'), 'utf8').split('\n').filter(Boolean);
    const docs = inventorierDocuments(listing);
    expect(docs.map((d) => d.nom)).toEqual([
      '2026-12-08-orbitane-integrateur-logiciel-temps-reel',
      'cv-fr-2026-12',
      'cv-orbitane-integrateur-temps-reel-2026-12-08',
    ]);
    const cv = docs.find((d) => d.nom.startsWith('cv-orbitane'))!;
    expect(cv).toMatchObject({
      type: 'cv',
      tex: 'cv/cv-orbitane-integrateur-temps-reel-2026-12-08.tex',
      pdf: 'cv/cv-orbitane-integrateur-temps-reel-2026-12-08.pdf',
      autres: ['cv/cv-orbitane-integrateur-temps-reel-2026-12-08.md'],
      date: '2026-12-08',
      jetons: ['orbitane', 'integrateur', 'temps', 'reel'],
    });
    expect(estGenerique(docs.find((d) => d.nom === 'cv-fr-2026-12')!)).toBe(true);
  });
});

describe('villes', () => {
  it('extrait la ville du lieu', () => {
    expect(villeDepuisLieu('Gennevilliers (92)')).toBe('Gennevilliers');
    expect(villeDepuisLieu('Paris 13e')).toBe('Paris');
    expect(villeDepuisLieu('Paris (75013), hybride')).toBe('Paris');
    expect(villeDepuisLieu('Vélizy-Villacoublay (78)')).toBe('Vélizy-Villacoublay');
    expect(villeDepuisLieu(null)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
describe('journal fictif, ancien format (sans ID)', () => {
  const jeu = construireJeu(lecteurReel(), GROUPES_FIXTURE);
  const orbitane = () => jeu.offres.find((o) => o.poste?.startsWith('Intégrateur Logiciel'))!;

  it('lit 4 offres envoyées et 6 écartées', () => {
    expect(jeu.offres.filter((o) => o.provenance === 'envoyee')).toHaveLength(4);
    expect(jeu.offres.filter((o) => o.provenance === 'ecartee')).toHaveLength(6);
    expect(jeu.offres.filter((o) => o.provenance === 'fiche')).toHaveLength(0);
    expect(jeu.avertissements).toEqual([]);
  });

  it('remplit les champs de l’offre Orbitane sans rien inventer', () => {
    const o = orbitane();
    expect(o).toMatchObject({
      entreprise: 'Orbitane',
      lieu: 'Gennevilliers (92)',
      ville: 'Gennevilliers',
      contrat: 'CDI',
      dateDigest: '2026-12-08',
      publiee: '2026-12-07',
      statut: 'nouvelle',
      statutDepot: null,
      classification: { type: 'grand_groupe', origine: 'liste', cible: null },
    });
    expect(o.salaire).toEqual({ texte: null, origine: null });
    expect(o.experience.niveau).toBe('a_verifier');
    expect(o.experience.extrait).toMatch(/expérience significative/);
    expect(o.fiche?.adequation).toBeNull();
    expect(o.fiche?.texteAnnonce).toMatch(/^Lieu : Gennevilliers/);
  });

  it('liste les deux sites de l’offre Orbitane (journal + fiche)', () => {
    expect(orbitane().sources.map((s) => [s.site, s.origine])).toEqual([
      ['Welcome to the Jungle', 'journal'],
      ['Site Orbitane', 'fiche'],
    ]);
  });

  it('rattache le CV malgré l’écart de nommage, et la lettre', () => {
    const o = orbitane();
    const cv = jeu.documents.find((d) => d.id === o.cv?.documentId);
    const lettre = jeu.documents.find((d) => d.id === o.lettre?.documentId);
    expect(cv?.nom).toBe('cv-orbitane-integrateur-temps-reel-2026-12-08');
    expect(o.cv?.confiance).toBe('auto');
    expect(lettre?.nom).toBe('2026-12-08-orbitane-integrateur-logiciel-temps-reel');
    expect(o.lettre?.confiance).toBe('auto');
    expect(jeu.documentsNonRattaches).toEqual([]);
  });

  it('ne rattache rien à l’autre offre Orbitane', () => {
    const servo = jeu.offres.find((o) => o.poste?.includes('servomécanismes'))!;
    expect(servo.cv).toBeNull();
    expect(servo.lettre).toBeNull();
  });

  it('garde « non indiqué » (null) pour le contrat Motrice', () => {
    const renault = jeu.offres.find((o) => o.entreprise === 'Motrice Automobile')!;
    expect(renault.contrat).toBeNull();
    expect(renault.publieeBrut).toBe('2026-12-07');
  });

  it('garde la mention « (republiée) » brute et lit la date', () => {
    const ds = jeu.offres.find((o) => o.entreprise === 'Simulys')!;
    expect(ds.publieeBrut).toBe('2026-12-07 (republiée)');
    expect(ds.publiee).toBe('2026-12-07');
  });

  it('traite les écartées : statut, motif, expérience', () => {
    const bellatel = jeu.offres.find((o) => o.entreprise?.startsWith('Bellatel'))!;
    expect(bellatel).toMatchObject({ statut: 'ecartee', motifEcart: '5 ans et plus', lieu: null, contrat: null });
    expect(bellatel.experience).toMatchObject({ niveau: 'alerte', annees: 5, origine: 'motif' });
    const confirme = jeu.offres.find((o) => o.poste?.endsWith('confirmé'))!;
    expect(confirme.experience.niveau).toBe('a_verifier');
  });

  it('donne des identifiants stables', () => {
    const a = construireJeu(lecteurReel(), GROUPES_FIXTURE).offres.map((o) => o.id);
    expect(a).toEqual(jeu.offres.map((o) => o.id));
    expect(new Set(a).size).toBe(a.length);
  });
});

// ---------------------------------------------------------------------------
describe('cas limites d’assemblage', () => {
  const entete = '| Date digest | Poste | Entreprise | Lieu | Contrat | Source | Publiée le | URL | Statut |\n|---|---|---|---|---|---|---|---|---|\n';

  it('fusionne deux lignes dont l’URL canonique est la même', () => {
    const md =
      entete +
      '| 2026-12-01 | Dev | ACME | Paris | CDI | LinkedIn | 2026-11-30 | https://www.linkedin.com/jobs/view/123456789?trk=a | |\n' +
      '| 2026-12-08 | Dev | ACME | Paris | CDI | LinkedIn | 2026-11-30 | https://fr.linkedin.com/jobs/view/123456789/ | retenue |\n';
    const jeu = construireJeu(lecteurMemoire({ 'offres/envoyees.md': md }), VIDE);
    expect(jeu.offres).toHaveLength(1);
    expect(jeu.offres[0].sources).toHaveLength(1);
    expect(jeu.avertissements[0].message).toMatch(/fusionnées/);
  });

  it('accepte plusieurs URL dans une même cellule', () => {
    const md = entete + '| 2026-12-01 | Dev | ACME | Paris | CDI | | | https://fr.indeed.com/viewjob?jk=ab1 · https://www.linkedin.com/jobs/view/987654321 | |\n';
    const jeu = construireJeu(lecteurMemoire({ 'offres/envoyees.md': md }), VIDE);
    expect(jeu.offres[0].sources.map((s) => s.site)).toEqual(['Indeed', 'LinkedIn']);
  });

  it('ajoute les liens « Autres sources » d’une fiche et la rattache par URL', () => {
    const md = entete + '| 2026-12-01 | Dev embarqué | ACME | Paris | CDI | LinkedIn | | https://www.linkedin.com/jobs/view/111111111 | |\n';
    const fiche = [
      '# Offre — ACME, Dev embarqué, Paris',
      '- Lien : https://www.linkedin.com/jobs/view/111111111?refId=z',
      '- Autres sources : https://fr.indeed.com/viewjob?jk=zz9, https://acme.fr/carrieres/42',
      '- Salaire : 44 k€ brut annuel',
      '- Expérience : 1 an minimum',
      '## Adéquation',
      'Bonne.',
    ].join('\n');
    const jeu = construireJeu(lecteurMemoire({ 'offres/envoyees.md': md, 'offres/2026-12-01_acme_dev.md': fiche }), VIDE);
    const o = jeu.offres[0];
    expect(jeu.offres).toHaveLength(1);
    expect(o.sources.map((s) => s.site)).toEqual(['LinkedIn', 'Indeed', 'Site acme.fr']);
    expect(o.salaire).toEqual({ texte: '44 k€ brut annuel', origine: 'fiche' });
    expect(o.experience).toMatchObject({ niveau: 'ok', annees: 1, origine: 'fiche' });
    expect(o.fiche?.adequation).toBe('Bonne.');
  });

  it('crée une offre à partir d’une fiche sans ligne de journal', () => {
    const fiche = '# Offre — Pixelune Studio, Candidature spontanée, Paris\n- Lien : https://job-boards.eu.greenhouse.io/pixelune/jobs/1\n';
    const jeu = construireJeu(lecteurMemoire({ 'offres/2026-12-09_pixelune_spontanee.md': fiche }), { grandsGroupes: [], ciblesPrioritaires: [{ nom: 'Pixelune' }] });
    expect(jeu.offres).toHaveLength(1);
    expect(jeu.offres[0]).toMatchObject({
      provenance: 'fiche',
      entreprise: 'Pixelune Studio',
      poste: 'Candidature spontanée',
      lieu: 'Paris',
      contrat: null,
      classification: { cible: 'Pixelune' },
    });
    expect(jeu.avertissements.some((a) => a.fichier === 'offres/envoyees.md')).toBe(true);
  });

  it('propose une suggestion (pas un lien sûr) quand deux offres se ressemblent', () => {
    const md =
      entete +
      '| 2026-12-01 | Ingénieur logiciel embarqué | ACME | Paris | CDI | | | https://a.fr/1 | |\n' +
      '| 2026-12-01 | Ingénieur logiciel embarqué senior | ACME | Lyon | CDI | | | https://a.fr/2 | |\n';
    const jeu = construireJeu(lecteurMemoire({ 'offres/envoyees.md': md }, ['cv/cv-acme-ingenieur-logiciel-embarque-2026-12-01.pdf']), VIDE);
    const rattachees = jeu.offres.filter((o) => o.cv);
    expect(rattachees).toHaveLength(1);
    expect(rattachees[0].cv?.confiance).toBe('suggestion');
  });

  it('laisse un document sans entreprise connue dans « non rattachés »', () => {
    const md = entete + '| 2026-12-01 | Dev | ACME | Paris | CDI | | | https://a.fr/1 | |\n';
    const jeu = construireJeu(lecteurMemoire({ 'offres/envoyees.md': md }, ['lettres/2026-12-01-globex-dev.pdf']), VIDE);
    expect(jeu.documentsNonRattaches).toHaveLength(1);
  });

  it('signale un statut inconnu sans l’inventer', () => {
    const md = entete + '| 2026-12-01 | Dev | ACME | Paris | CDI | | | https://a.fr/1 | peut-être |\n';
    const jeu = construireJeu(lecteurMemoire({ 'offres/envoyees.md': md }), VIDE);
    expect(jeu.offres[0]).toMatchObject({ statut: 'nouvelle', statutDepot: 'peut-être' });
    expect(jeu.avertissements[0].message).toMatch(/Statut inconnu/);
  });
});

describe('fiche', () => {
  it('lit les champs, les sections et la date du nom', () => {
    const f = lireFiche(
      'offres/2026-12-08_orbitane_integrateur-logiciel-temps-reel.md',
      readFileSync(join(FIXTURE, 'offres', '2026-12-08_orbitane_integrateur-logiciel-temps-reel.md'), 'utf8'),
    );
    expect(f.date).toBe('2026-12-08');
    expect(f.titreEntreprise).toBe('Orbitane');
    expect(f.titrePoste).toBe('Intégrateur Logiciel Temps Réel Embarqué (H/F)');
    expect(f.titreLieu).toBe('Gennevilliers');
    expect(f.sourceNommee).toBe('Welcome to the Jungle');
    expect(f.publiee).toBe('2026-12-07');
    expect(f.champs.map((c) => c.cle)).toEqual(['Source', 'Lien', 'Candidature (site Orbitane)', 'Contrat']);
    expect(f.sections.map((s) => s.titre)).toEqual(["Texte de l'offre"]);
    expect(f.categorie).toBeNull();
  });
  it('lit « Type d’entreprise : grand groupe »', () => {
    expect(lireFiche('offres/x.md', "# Offre — X, Y\n- Type d'entreprise : Grand groupe\n").categorie).toBe('grand_groupe');
  });
  it('lit les autres catégories d’entreprise', () => {
    const cat = (t: string) => lireFiche('offres/x.md', `# Offre — X, Y\n- Type d'entreprise : ${t}\n`).categorie;
    expect(cat('ETI')).toBe('eti');
    expect(cat('Start-up')).toBe('startup');
    expect(cat('ESN')).toBe('esn');
    expect(cat('PME')).toBe('pme');
    expect(cat('Cabinet de conseil')).toBe('cabinet');
    expect(cat('Association')).toBeNull();
  });
});
