import { mkdtempSync, rmSync, symlinkSync, writeFileSync, readFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { creerApp } from '../app.ts';
import { creerJeton, jetonValide, LimiteurEssais } from '../auth.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import type { JeuDeDonnees } from '../../shared/types.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';

let tmp: string;
let app: FastifyInstance;
let depot: Depot;

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-test-'));
  cpSync(EXEMPLE, join(tmp, 'depot'), { recursive: true });
  writeFileSync(join(tmp, 'secret.txt'), 'NE DOIT PAS SORTIR');
  depot = new Depot(join(tmp, 'depot'), join(tmp, 'data'));
  await depot.recharger();
  const config = lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: join(tmp, 'data'), OPENPISTON_WEB_DIR: join(tmp, 'web') });
  app = creerApp(config, depot);
  await app.ready();
});

afterAll(async () => {
  await app.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function cookie(): Promise<string> {
  const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
  expect(r.statusCode).toBe(200);
  const c = r.cookies.find((x) => x.name === 'openpiston_session')!;
  expect(c.httpOnly).toBe(true);
  expect(c.sameSite).toBe('Strict');
  return `openpiston_session=${c.value}`;
}

describe('configuration', () => {
  it('refuse de démarrer sans mot de passe (ou trop court)', () => {
    expect(() => lireConfig({})).toThrow(/OPENPISTON_PASSWORD/);
    expect(() => lireConfig({ OPENPISTON_PASSWORD: 'court' })).toThrow(/8 caractères/);
  });

  it('valide le dépôt à cloner : https, sans identifiant dans l’URL', () => {
    const base = { OPENPISTON_PASSWORD: MDP };
    expect(lireConfig(base)).toMatchObject({ urlGit: null, brancheGit: 'main', synchroMinutes: 0 });
    expect(lireConfig({ ...base, OPENPISTON_GIT_URL: 'https://github.com/x/y.git', OPENPISTON_SYNCHRO_MINUTES: '30' })).toMatchObject({
      urlGit: 'https://github.com/x/y.git',
      synchroMinutes: 30,
    });
    expect(lireConfig({ ...base, OPENPISTON_SYNCHRO_MINUTES: '1' }).synchroMinutes).toBe(5);
    expect(() => lireConfig({ ...base, OPENPISTON_GIT_URL: 'https://jeton@github.com/x/y.git' })).toThrow(/aucun identifiant/);
    expect(() => lireConfig({ ...base, OPENPISTON_GIT_URL: 'http://github.com/x/y.git' })).toThrow(/https/);
    expect(() => lireConfig({ ...base, OPENPISTON_GIT_URL: 'pas une url' })).toThrow(/valide/);
    // Envoi sur GitHub désactivé par défaut, auteur des commits.
    expect(lireConfig(base)).toMatchObject({ pushManuel: false, identiteGit: { nom: 'OpenPiston (éditeur du dashboard)', email: 'openpiston@localhost' } });
    expect(lireConfig({ ...base, OPENPISTON_PUSH_MANUEL: 'oui', OPENPISTON_GIT_NOM: 'Camille', OPENPISTON_GIT_EMAIL: 'c@exemple.invalid' })).toMatchObject({
      pushManuel: true,
      identiteGit: { nom: 'Camille', email: 'c@exemple.invalid' },
    });
    expect(lireConfig({ ...base, OPENPISTON_PUSH_MANUEL: 'non' }).pushManuel).toBe(false);
    expect(() => lireConfig({ ...base, OPENPISTON_GIT_EMAIL: 'pas un email' })).toThrow(/OPENPISTON_GIT_EMAIL/);
    expect(() => lireConfig({ ...base, OPENPISTON_GIT_BRANCHE: '--upload-pack=x' })).toThrow(/BRANCHE/);
  });

  it('accepte encore les variables de l’ancien nom (VEILLE_…), sans écraser les nouvelles', () => {
    const c = lireConfig({ VEILLE_PASSWORD: MDP, VEILLE_PUSH_MANUEL: 'oui', VEILLE_SESSION_DAYS: '365', OPENPISTON_SESSION_DAYS: '7' });
    expect(c).toMatchObject({ motDePasse: MDP, pushManuel: true, dureeSessionJours: 7 });
    expect(c.anciennesVariables).toEqual(['VEILLE_PASSWORD', 'VEILLE_PUSH_MANUEL']);
    expect(lireConfig({ OPENPISTON_PASSWORD: MDP }).anciennesVariables).toEqual([]);
  });
});

describe('jeton de session', () => {
  const secret = Buffer.alloc(32, 7);
  it('accepte un jeton valide, refuse un jeton expiré ou falsifié', () => {
    const j = creerJeton(secret, 1000, 0);
    expect(jetonValide(j, secret, 500)).toBe(true);
    expect(jetonValide(j, secret, 2000)).toBe(false);
    expect(jetonValide(j.replace(/^\d+/, '99999999999999'), secret, 500)).toBe(false);
    expect(jetonValide(j, Buffer.alloc(32, 8), 500)).toBe(false);
    expect(jetonValide('n.importe.quoi', secret)).toBe(false);
    expect(jetonValide(undefined, secret)).toBe(false);
  });
  it('limite les essais', () => {
    const l = new LimiteurEssais(2, 1000);
    l.echec('ip', 0);
    expect(l.bloque('ip', 1)).toBe(0);
    l.echec('ip', 2);
    expect(l.bloque('ip', 3)).toBeGreaterThan(0);
    expect(l.bloque('ip', 1500)).toBe(0);
  });
});

describe('API', () => {
  it('protège les données sans session', async () => {
    for (const url of ['/api/donnees', '/api/meta', '/api/profil', '/api/documents/x/pdf']) {
      expect((await app.inject({ url })).statusCode).toBe(401);
    }
    expect((await app.inject({ method: 'POST', url: '/api/synchroniser' })).statusCode).toBe(401);
  });

  it('garde la session ouverte avec le cookie de l’ancien nom (« Veille »)', async () => {
    const valeur = (await cookie()).split('=')[1];
    const r = await app.inject({ url: '/api/donnees', headers: { cookie: `veille_session=${valeur}` } });
    expect(r.statusCode).toBe(200);
    expect((await app.inject({ url: '/api/donnees', headers: { cookie: 'veille_session=faux' } })).statusCode).toBe(401);
  });

  it('refuse un mauvais mot de passe', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: 'faux' } });
    expect(r.statusCode).toBe(401);
    expect(r.cookies).toHaveLength(0);
  });

  it('refuse une requête d’une autre origine', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/connexion',
      headers: { origin: 'https://evil.example', host: 'nas.local:8080' },
      payload: { motDePasse: MDP },
    });
    expect(r.statusCode).toBe(403);
  });

  it('pose les en-têtes de sécurité', async () => {
    const r = await app.inject({ url: '/api/session' });
    expect(r.headers['content-security-policy']).toMatch(/default-src 'self'/);
    expect(r.headers['x-frame-options']).toBe('DENY');
  });

  it('sert le jeu de données d’exemple', async () => {
    const c = await cookie();
    const r = await app.inject({ url: '/api/donnees', headers: { cookie: c } });
    expect(r.statusCode).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const jeu = r.json() as JeuDeDonnees;
    expect(jeu.offres.length).toBe(15);
    const meta = (await app.inject({ url: '/api/meta', headers: { cookie: c } })).json();
    expect(meta.mode).toBe('exemple');
    expect(meta.synchronisationPossible).toBe(false);
  });

  it('sert un PDF connu et seulement lui', async () => {
    const c = await cookie();
    const doc = depot.donnees.documents.find((d) => d.pdf)!;
    const r = await app.inject({ url: `/api/documents/${doc.id}/pdf`, headers: { cookie: c } });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await app.inject({ url: '/api/documents/..%2F..%2Fsecret.txt/pdf', headers: { cookie: c } })).statusCode).toBe(404);
  });

  it('ne suit pas un lien symbolique qui sort du dépôt', async () => {
    symlinkSync(join(tmp, 'secret.txt'), join(tmp, 'depot', 'cv', 'cv-piege-fuite-2026-12-01.pdf'));
    await depot.recharger();
    // 1. Le lien n'est pas inventorié (seuls les vrais fichiers le sont).
    expect(depot.donnees.documents.find((d) => d.nom === 'cv-piege-fuite-2026-12-01')).toBeUndefined();
    // 2. Et même demandé directement, il est refusé car il sort du dépôt.
    expect(depot.lecteur.resoudre('cv/cv-piege-fuite-2026-12-01.pdf')).toBeNull();
    expect(depot.lecteur.resoudre('../secret.txt')).toBeNull();
    expect(depot.lecteur.lire('../secret.txt')).toBeNull();
  });

  it('sert profil.md', async () => {
    const c = await cookie();
    const r = await app.inject({ url: '/api/profil', headers: { cookie: c } });
    expect(r.json().markdown).toMatch(/Camille Exemple/);
  });

  it('refuse la synchronisation hors dépôt Git', async () => {
    const c = await cookie();
    const r = await app.inject({ method: 'POST', url: '/api/synchroniser', headers: { cookie: c } });
    expect(r.json()).toMatchObject({ ok: false });
  });

  it('crée entreprises.json au premier démarrage et le relit', async () => {
    const chemin = join(tmp, 'data', 'entreprises.json');
    expect(JSON.parse(readFileSync(chemin, 'utf8')).grandsGroupes.length).toBeGreaterThan(5);
    writeFileSync(chemin, JSON.stringify({ grandsGroupes: ['Voltane'] }));
    await depot.recharger();
    expect(depot.donnees.offres.find((o) => o.entreprise === 'Voltane')?.classification.type).toBe('grand_groupe');
    expect(depot.donnees.offres.find((o) => o.entreprise === 'Avelor Aéronautique')?.classification.type).toBe('non_classee');
    writeFileSync(chemin, '{ pas du json');
    await depot.recharger();
    expect(depot.donnees.avertissements[0].message).toMatch(/entreprises.json illisible/);
  });
});

describe('jeu d’exemple', () => {
  it('rattache les documents attendus et signale le non rattaché', () => {
    const jeu = depot.donnees;
    const nom = (id?: string) => jeu.documents.find((d) => d.id === id)?.nom;
    const cortexRt = jeu.offres.find((o) => o.poste?.startsWith('Ingénieur logiciel temps réel'))!;
    expect(nom(cortexRt.cv?.documentId)).toBe('2026-10-29_cortex-mobilite_ingenieur-logiciel-temps-reel');
    expect(nom(cortexRt.lettre?.documentId)).toBe('2026-10-29_cortex-mobilite_ingenieur-logiciel-temps-reel');
    expect(cortexRt.sources.map((s) => s.site)).toEqual(['Cortex Mobilité Carrières', 'LinkedIn', 'Indeed']);
    const auto = jeu.offres.find((o) => o.poste === 'Ingénieur logiciel embarqué automobile')!;
    expect(nom(auto.cv?.documentId)).toBe('2026-12-03_cortex-mobilite_ingenieur-logiciel-embarque-automobile');
    expect(nom(auto.lettre?.documentId)).toBe('2026-12-03_cortex-mobilite_ingenieur-logiciel-embarque-automobile');
    const avelor = jeu.offres.find((o) => o.entreprise === 'Avelor Aéronautique')!;
    expect(nom(avelor.lettre?.documentId)).toBe('2026-10-22_avelor_ingenieur-systemes-embarques-junior');
    expect(avelor.lettre?.score).toBe(1);
    // CV à l'ancien nommage : rattaché par rapprochement, pas par nom exact.
    expect(nom(avelor.cv?.documentId)).toBe('cv-avelor-systemes-embarques-2026-10-22');
    expect(avelor.cv?.confiance).toBe('auto');
    expect(avelor.salaire).toEqual({ texte: 'Rémunération : 42 000 € brut annuel, selon profil.', origine: 'annonce' });
    const pixelune = jeu.offres.find((o) => o.entreprise === 'Pixelune Studio')!;
    expect(pixelune.classification.cible).toBeNull(); // nouvelle installation : aucune cible prioritaire
    expect(pixelune.experience).toMatchObject({ niveau: 'alerte', annees: 3 });
    expect(jeu.documentsNonRattaches.map(nom)).toContain('2026-11-30_globex_candidature-spontanee');
    const quartz = jeu.offres.find((o) => o.entreprise === 'Atelier Quartz')!;
    expect(quartz).toMatchObject({ provenance: 'fiche', classification: { type: 'grand_groupe', origine: 'fiche' } });
  });
});
