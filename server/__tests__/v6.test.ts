// v6 : fiches d'entreprise (catégorie, tags, alias).
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { cleEntreprise } from '../../shared/entreprises.ts';
import { validerFicheEntreprise } from '../fiches-entreprises.ts';
import { Villes } from '../geo.ts';
import { distanceKm } from '../../shared/geo.ts';
import { gzipSync } from 'node:zlib';

/** Extrait de villes au format de dist/geo/villes.tsv.gz (nom, pays, département, population, lat, lon). */
const VILLES = [
  ['Paris', 'FR', '', 2138551, 48.8534, 2.3488],
  ['Paris', 'US', '', 24782, 33.6609, -95.5555],
  ['Saint-Denis', 'FR', '93', 96128, 48.9356, 2.3539],
  ['Saint-Denis', 'RE', '', 137195, -20.8823, 55.4504],
  ['Massy', 'FR', '91', 38768, 48.7269, 2.283],
  ['Gennevilliers', 'FR', '92', 42294, 48.9335, 2.2933],
  ['Guyancourt', 'FR', '78', 31989, 48.7734, 2.0739],
  ['Toulouse', 'FR', '31', 433055, 43.6043, 1.4437],
  ['Munich', 'DE', '', 1260391, 48.1374, 11.5755],
  ['London', 'GB', '', 7556900, 51.5085, -0.1257],
  ['Valence', 'FR', '26', 63148, 44.9256, 4.9236],
  ['Valence', 'FR', '82', 5144, 44.1067, 0.8904],
].map((v) => v.join('\t')).join('\n');
const ecrireVilles = (dossier: string) => {
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, 'villes.tsv.gz'), gzipSync(VILLES + '\n'));
};

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';

let tmp: string;
let depot: Depot;
let app: FastifyInstance;
let cookie: string;

const api = async <T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: { cookie } });
  return { code: r.statusCode, corps: (r.headers['content-type']?.toString().includes('json') ? r.json() : r.body) as T, r };
};
const offres = (entreprise: string) => depot.donnees.offres.filter((o) => o.entreprise === entreprise);

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-v6-'));
  cpSync(EXEMPLE, join(tmp, 'depot'), { recursive: true });
  depot = new Depot(join(tmp, 'depot'), join(tmp, 'data'));
  await depot.recharger();
  ecrireVilles(join(tmp, 'geo'));
  app = creerApp(
    lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: join(tmp, 'data'), OPENPISTON_WEB_DIR: join(tmp, 'web'), OPENPISTON_GEO_DIR: join(tmp, 'geo') }),
    depot,
  );
  await app.ready();
  const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
  cookie = `openpiston_session=${r.cookies[0].value}`;
});

afterAll(async () => {
  await app.close();
  await depot.fermer();
  rmSync(tmp, { recursive: true, force: true });
});

describe('clé d’entreprise', () => {
  it('ignore accents, casse, parenthèses et forme juridique', () => {
    expect(cleEntreprise('Cortex Mobilité SAS')).toBe('cortex mobilite');
    expect(cleEntreprise('cortex mobilite')).toBe('cortex mobilite');
    expect(cleEntreprise('Consultex (ESN)')).toBe('consultex');
    expect(cleEntreprise('Groupe')).toBe('groupe');
    expect(cleEntreprise('  !! ')).toBe('');
  });
});

describe('validation d’une fiche', () => {
  it('nettoie tags et alias (doublons, casse, vides)', () => {
    const f = validerFicheEntreprise({ nom: 'Voltane', tags: ['Drones', 'drones', ' ', 'Défense'], alias: ['Voltane SAS', 'Voltane Énergie'] });
    expect(f.tags).toEqual(['Drones', 'Défense']);
    // « Voltane SAS » a la même clé que le nom : inutile.
    expect(f.alias).toEqual(['Voltane Énergie']);
    expect(f.categorie).toBeNull();
    expect(f.site).toBeNull();
  });
  it('refuse une catégorie inconnue, un site invalide, un champ inconnu, trop de tags', () => {
    expect(() => validerFicheEntreprise({ nom: 'X', categorie: 'multinationale' })).toThrow(/Catégorie/);
    expect(() => validerFicheEntreprise({ nom: 'X', site: 'javascript:alert(1)' })).toThrow(/Site/);
    expect(() => validerFicheEntreprise({ nom: 'X', cible: true })).toThrow(/Champ inconnu/);
    expect(() => validerFicheEntreprise({ nom: 'X', tags: Array.from({ length: 21 }, (_, i) => `t${i}`) })).toThrow(/20 au plus/);
    expect(() => validerFicheEntreprise({ nom: '  ' })).toThrow(/Nom obligatoire/);
  });
});

describe('catégories', () => {
  it('la fiche du dépôt la plus récente s’applique à toutes les offres de l’entreprise', () => {
    // Deux offres Cortex Mobilité ; la fiche « Type d'entreprise : ETI » vaut pour les deux.
    expect(offres('Cortex Mobilité').map((o) => o.classification.type)).toEqual(['eti', 'eti']);
    expect(offres('Aérolys').every((o) => o.classification.type === 'non_classee' && o.classification.origine === null)).toBe(true);
  });

  it('enregistre une fiche, applique sa catégorie et ses tags à toutes les offres', async () => {
    const { code, corps } = await api('PUT', '/api/fiches-entreprises/aerolys', {
      nom: 'Aérolys',
      categorie: 'startup',
      tags: ['drones', 'défense'],
      site: 'https://aerolys.example',
      notes: 'Rencontrés au salon.',
    });
    expect(code).toBe(200);
    expect(corps.fiche.cle).toBe('aerolys');
    expect(corps.fiches).toHaveLength(1);
    const a = offres('Aérolys');
    expect(a.length).toBe(3);
    expect(a.every((o) => o.classification.type === 'startup' && o.classification.origine === 'saisie')).toBe(true);
    expect(a[0].classification.tags).toEqual(['drones', 'défense']);
    const fichier = JSON.parse(readFileSync(join(tmp, 'data', 'fiches-entreprises.json'), 'utf8'));
    expect(fichier.version).toBe(1);
    expect(fichier.entreprises[0].nom).toBe('Aérolys');
  });

  it('la catégorie saisie l’emporte sur la fiche du dépôt ; sans catégorie, la fiche reprend la main', async () => {
    await api('PUT', '/api/fiches-entreprises/cortex%20mobilite', { nom: 'Cortex Mobilité', categorie: 'grand_groupe' });
    expect(offres('Cortex Mobilité').every((o) => o.classification.type === 'grand_groupe' && o.classification.origine === 'saisie')).toBe(true);
    await api('PUT', '/api/fiches-entreprises/cortex%20mobilite', { nom: 'Cortex Mobilité', categorie: null, tags: ['auto'] });
    expect(offres('Cortex Mobilité').every((o) => o.classification.type === 'eti' && o.classification.origine === 'fiche')).toBe(true);
  });

  it('regroupe sous une fiche les offres écrites autrement (alias)', async () => {
    const { code } = await api('PUT', '/api/fiches-entreprises/kerlann%20systemes', { nom: 'Kerlann Systèmes', categorie: 'pme', alias: ['Brisebois Électronique'] });
    expect(code).toBe(200);
    const b = offres('Brisebois Électronique');
    expect(b.every((o) => o.cleEntreprise === 'kerlann systemes' && o.classification.type === 'pme')).toBe(true);
  });

  it('refuse un alias déjà pris, un nom qui ne correspond pas à la clé, une fiche qui est l’alias d’une autre', async () => {
    let r = await api('PUT', '/api/fiches-entreprises/voltane', { nom: 'Voltane', alias: ['Brisebois Électronique'] });
    expect(r.code).toBe(400);
    expect(r.corps.erreur).toMatch(/Kerlann/);
    r = await api('PUT', '/api/fiches-entreprises/voltane', { nom: 'Autre nom' });
    expect(r.code).toBe(400);
    r = await api('PUT', '/api/fiches-entreprises/brisebois%20electronique', { nom: 'Brisebois Électronique' });
    expect(r.code).toBe(400);
    expect(r.corps.erreur).toMatch(/alias/);
  });

  it('supprime une fiche : les offres retrouvent leur classement d’origine', async () => {
    const { code, corps } = await api('DELETE', '/api/fiches-entreprises/kerlann%20systemes');
    expect(code).toBe(200);
    expect(corps.fiches.map((f: { cle: string }) => f.cle)).not.toContain('kerlann systemes');
    expect(offres('Brisebois Électronique').every((o) => o.cleEntreprise === 'brisebois electronique' && o.classification.type === 'non_classee')).toBe(true);
    expect((await api('DELETE', '/api/fiches-entreprises/inconnue')).code).toBe(404);
  });

  it('un fichier illisible n’est jamais écrasé (lecture seule)', async () => {
    const data = join(tmp, 'data-cassee');
    mkdirSync(data, { recursive: true });
    writeFileSync(join(data, 'fiches-entreprises.json'), '{ pas du json');
    const d = new Depot(join(tmp, 'depot'), data);
    await d.recharger();
    expect(d.fichesEntreprises.erreur).toMatch(/illisible/);
    expect(d.donnees.avertissements[0].fichier).toBe('fiches-entreprises.json');
    expect(() => d.fichesEntreprises.enregistrer('voltane', { nom: 'Voltane' })).toThrow(/illisible/);
    expect(readFileSync(join(data, 'fiches-entreprises.json'), 'utf8')).toBe('{ pas du json');
    await d.fermer();
  });

  it('la sauvegarde contient les fiches', async () => {
    const r = await api('GET', '/api/sauvegarde');
    expect(r.code).toBe(200);
    expect(r.r.rawPayload.includes(Buffer.from('fiches-entreprises.json'))).toBe(true);
  });
});

describe('banque de questions', () => {
  const ID_OFFRE = '2026-10-29_cortex-mobilite_ingenieur-logiciel-temps-reel';
  let idQ = '';
  let idEntretien = '';

  it('ajoute une question avec sa réponse préparée', async () => {
    const { code, corps } = await api('POST', '/api/questions', {
      texte: 'Parlez-moi d’un bug difficile que vous avez corrigé.',
      reponse: '**Contexte** : course critique sous FreeRTOS…',
      categorie: 'technique',
      entreprise: null,
      typesEntretien: ['rh', 'technique', 'technique'],
    });
    expect(code).toBe(200);
    idQ = corps.question.id;
    expect(idQ).toMatch(/^q-[0-9a-f]{8}$/);
    // Ordre canonique, sans doublon.
    expect(corps.question.typesEntretien).toEqual(['technique', 'rh']);
    expect(corps.questions).toHaveLength(1);
  });

  it('refuse une question vide, une catégorie ou un type inconnu, un champ inconnu', async () => {
    for (const corps of [
      { texte: ' ', categorie: 'technique' },
      { texte: 'Q', categorie: 'piege' },
      { texte: 'Q', categorie: 'technique', typesEntretien: ['dejeuner'] },
      { texte: 'Q', categorie: 'technique', posees: [] },
    ]) {
      expect((await api('POST', '/api/questions', corps)).code).toBe(400);
    }
  });

  it('coche « posée » pour un entretien, puis la décoche', async () => {
    const r = await api('PATCH', `/api/suivi/${ID_OFFRE}`, { entretien: { action: 'enregistrer', entretien: { date: '2026-12-15', heure: null, type: 'technique', lieu: '', interlocuteurs: '', preparation: '', compteRendu: '' } } });
    expect(r.code).toBe(200);
    idEntretien = depot.donnees.offres.find((o) => o.id === ID_OFFRE)!.suivi.entretiens[0].id;
    let m = await api('PUT', `/api/questions/${idQ}/posee`, { offre: ID_OFFRE, entretien: idEntretien, posee: true });
    expect(m.code).toBe(200);
    expect(m.corps.question.posees).toEqual([{ offre: ID_OFFRE, entretien: idEntretien }]);
    m = await api('PUT', `/api/questions/${idQ}/posee`, { offre: ID_OFFRE, entretien: idEntretien, posee: true });
    expect(m.corps.question.posees).toHaveLength(1);
    m = await api('PUT', `/api/questions/${idQ}/posee`, { offre: ID_OFFRE, entretien: idEntretien, posee: false });
    expect(m.corps.question.posees).toEqual([]);
    expect((await api('PUT', `/api/questions/${idQ}/posee`, { offre: '../x', entretien: idEntretien, posee: true })).code).toBe(400);
  });

  it('modifie et supprime ; garde les entretiens cochés à la modification', async () => {
    await api('PUT', `/api/questions/${idQ}/posee`, { offre: ID_OFFRE, entretien: idEntretien, posee: true });
    const m = await api('PUT', `/api/questions/${idQ}`, { texte: 'Un bug difficile ?', reponse: '', categorie: 'projets', entreprise: 'Cortex Mobilité', typesEntretien: [] });
    expect(m.code).toBe(200);
    expect(m.corps.question).toMatchObject({ texte: 'Un bug difficile ?', categorie: 'projets', entreprise: 'Cortex Mobilité', posees: [{ offre: ID_OFFRE }] });
    const fichier = JSON.parse(readFileSync(join(tmp, 'data', 'questions.json'), 'utf8'));
    expect(fichier.questions[0].texte).toBe('Un bug difficile ?');
    expect((await api('DELETE', `/api/questions/${idQ}`)).corps.questions).toEqual([]);
    expect((await api('DELETE', `/api/questions/${idQ}`)).code).toBe(404);
  });
});

describe('géocodage hors ligne', () => {
  let v: Villes;
  beforeAll(() => {
    ecrireVilles(join(tmp, 'geo-unitaire'));
    v = new Villes(join(tmp, 'geo-unitaire', 'villes.tsv.gz'));
  });
  const place = (lieu: string | null) => v.localiser(lieu).position?.nom ?? null;

  it('place une ville au centre, arrondissement, département ou pays compris', () => {
    expect(v.localiser('Massy').position).toMatchObject({ nom: 'Massy', pays: 'FR', lat: 48.7269, origine: 'ville' });
    expect(place('Paris 13e')).toBe('Paris');
    expect(place('Gennevilliers (92)')).toBe('Gennevilliers');
    expect(place('Paris (75)')).toBe('Paris');
    expect(place('Massy (92)')).toBeNull();
    expect(place('Saint-Denis (93)')).toBe('Saint-Denis');
    expect(v.localiser('Saint-Denis, France').position?.pays).toBe('FR');
    expect(place('Toulouse - hybride')).toBe('Toulouse');
    expect(place('Londres, Royaume-Uni')).toBe('London');
    expect(place('Munich')).toBe('Munich');
  });

  it('une ville bien plus peuplée que ses homonymes l’emporte (Paris), sinon le lieu reste à placer', () => {
    expect(v.localiser('Paris').position?.pays).toBe('FR');
    const sd = v.localiser('Saint-Denis');
    expect(sd).toMatchObject({ position: null, motif: 'ambigu' });
    expect(sd.candidats.map((c) => c.pays)).toEqual(['RE', 'FR']);
    expect(v.localiser('Valence').motif).toBe('ambigu');
    expect(place('Valence (26)')).toBe('Valence');
  });

  it('ne devine rien : vague, plusieurs lieux, inconnu, absent', () => {
    expect(v.localiser('Télétravail').motif).toBe('vague');
    expect(v.localiser('Île-de-France').motif).toBe('vague');
    expect(v.localiser('Full remote (France)').motif).toBe('vague');
    expect(v.localiser('Paris ou Toulouse').motif).toBe('ambigu');
    expect(v.localiser('Sophia Antipolis').motif).toBe('inconnu');
    expect(v.localiser('').motif).toBe('absent');
    expect(v.localiser(null).motif).toBe('absent');
  });

  it('cherche par début de nom, la plus peuplée d’abord', () => {
    expect(v.chercher('sain').map((x) => x.pays)).toEqual(['RE', 'FR']);
    expect(v.chercher('PARIS')[0].pays).toBe('FR');
    expect(v.chercher('p')).toEqual([]);
  });

  it('distance à vol d’oiseau (haversine)', () => {
    expect(Math.round(distanceKm({ lat: 48.8534, lon: 2.3488 }, { lat: 43.6043, lon: 1.4437 }))).toBe(588);
    expect(distanceKm({ lat: 10, lon: 10 }, { lat: 10, lon: 10 })).toBe(0);
  });

  it('sans fichier de villes : rien n’est placé automatiquement', () => {
    const sans = new Villes(join(tmp, 'absent.tsv.gz'));
    expect(sans.disponible).toBe(false);
    expect(sans.localiser('Paris').position).toBeNull();
  });
});

let lieuMassy = '';
describe('carte', () => {
  it('liste les lieux des offres, placés ou non, sans point de départ au début', async () => {
    const { code, corps } = await api('GET', '/api/carte');
    expect(code).toBe(200);
    expect(corps.villesDisponibles).toBe(true);
    expect(corps.depart).toBeNull();
    const massy = corps.lieux.find((l: { position: { nom: string } | null }) => l.position?.nom === 'Massy');
    expect(massy.position).toMatchObject({ nom: 'Massy', origine: 'ville' });
    expect(massy.offres.length).toBeGreaterThan(0);
    lieuMassy = massy.lieu;
  });

  it('enregistre le point de départ et refuse des coordonnées invalides', async () => {
    const r = await api('PUT', '/api/carte/depart', { nom: 'Paris', lat: 48.8534, lon: 2.3488 });
    expect(r.code).toBe(200);
    expect(r.corps.depart).toEqual({ nom: 'Paris', lat: 48.8534, lon: 2.3488 });
    expect((await api('PUT', '/api/carte/depart', { nom: 'X', lat: 91, lon: 0 })).code).toBe(400);
    expect((await api('PUT', '/api/carte/depart', { nom: 'X', lat: '48', lon: 0 })).code).toBe(400);
  });

  it('place un lieu à la main, puis revient au placement automatique', async () => {
    let r = await api('PUT', '/api/carte/placement', { lieu: lieuMassy.toUpperCase(), position: { nom: 'Massy (bureaux)', pays: 'FR', lat: 48.73, lon: 2.27 } });
    expect(r.code).toBe(200);
    let massy = r.corps.lieux.find((l: { lieu: string }) => l.lieu === lieuMassy);
    expect(massy.position).toMatchObject({ nom: 'Massy (bureaux)', origine: 'manuel' });
    r = await api('PUT', '/api/carte/placement', { lieu: lieuMassy, position: null });
    massy = r.corps.lieux.find((l: { lieu: string }) => l.lieu === lieuMassy);
    expect(massy.position.origine).toBe('ville');
    expect((await api('PUT', '/api/carte/placement', { lieu: 'Massy', position: { nom: 'X', pays: 'France', lat: 1, lon: 1 } })).code).toBe(400);
    const fichier = JSON.parse(readFileSync(join(tmp, 'data', 'carte.json'), 'utf8'));
    expect(fichier.carte.depart.nom).toBe('Paris');
  });

  it('recherche de villes pour le point de départ', async () => {
    const r = await api('GET', '/api/carte/villes?q=toul');
    expect(r.corps.villes[0]).toMatchObject({ nom: 'Toulouse', pays: 'FR' });
  });
});
