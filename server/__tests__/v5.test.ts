// v5 : cibles prioritaires configurables, contacts.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';
const ID_NERD = '2026-11-05_nintendo-nerd_software-engineer-low-level';

let tmp: string;
let depot: Depot;
let app: FastifyInstance;
let cookie: string;

const api = async <T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: { cookie } });
  return { code: r.statusCode, corps: (r.headers['content-type']?.toString().includes('json') ? r.json() : r.body) as T, r };
};
const offre = (id: string) => depot.donnees.offres.find((o) => o.id === id)!;

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-v5-'));
  cpSync(EXEMPLE, join(tmp, 'depot'), { recursive: true });
  depot = new Depot(join(tmp, 'depot'), join(tmp, 'data'));
  await depot.recharger();
  app = creerApp(lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: join(tmp, 'data'), OPENPISTON_WEB_DIR: join(tmp, 'web') }), depot);
  await app.ready();
  const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
  cookie = `openpiston_session=${r.cookies[0].value}`;
});

afterAll(async () => {
  await app.close();
  await depot.fermer();
  rmSync(tmp, { recursive: true, force: true });
});

describe('cibles prioritaires', () => {
  it('une nouvelle installation n’a aucune cible', async () => {
    const { corps } = await api('GET', '/api/entreprises');
    expect(corps.listes.ciblesPrioritaires).toEqual([]);
    expect(corps.listes.grandsGroupes.length).toBeGreaterThan(5);
    expect(offre(ID_NERD).classification.cible).toBeNull();
    const fichier = JSON.parse(readFileSync(join(tmp, 'data', 'entreprises.json'), 'utf8'));
    expect(fichier.ciblesPrioritaires).toEqual([]);
  });

  it('enregistre les listes de la page Profil et reclasse les offres', async () => {
    const { code, corps } = await api('PUT', '/api/entreprises', {
      grandsGroupes: [{ nom: 'Safran' }],
      ciblesPrioritaires: [{ nom: 'Nintendo NERD', alias: ['Nintendo European Research & Development'] }],
    });
    expect(code).toBe(200);
    expect(corps.listes.ciblesPrioritaires[0].nom).toBe('Nintendo NERD');
    expect(offre(ID_NERD).classification.cible).toBe('Nintendo NERD');
    expect(offre('2026-10-22_safran_ingenieur-systemes-embarques-junior').classification.type).toBe('grand_groupe');
    const fichier = JSON.parse(readFileSync(join(tmp, 'data', 'entreprises.json'), 'utf8'));
    expect(fichier.grandsGroupes).toEqual([{ nom: 'Safran', alias: [] }]);
  });

  it('refuse une saisie mal formée sans rien changer', async () => {
    const avant = readFileSync(join(tmp, 'data', 'entreprises.json'), 'utf8');
    const { code, corps } = await api('PUT', '/api/entreprises', { grandsGroupes: 'Safran' });
    expect(code).toBe(400);
    expect(corps.erreur).toMatch(/grandsGroupes/);
    expect(readFileSync(join(tmp, 'data', 'entreprises.json'), 'utf8')).toBe(avant);
  });

  it('un entreprises.json d’avant la 5.0 garde la cible Nintendo NERD, et la clé est ajoutée', async () => {
    const data = join(tmp, 'data-ancienne');
    mkdirSync(data, { recursive: true });
    writeFileSync(join(data, 'entreprises.json'), JSON.stringify({ _aide: 'ancien', grandsGroupes: ['Thales'], perso: 1 }));
    const ancien = new Depot(join(tmp, 'depot'), data);
    await ancien.recharger();
    expect(ancien.donnees.offres.find((o) => o.id === ID_NERD)!.classification.cible).toBe('Nintendo NERD');
    const fichier = JSON.parse(readFileSync(join(data, 'entreprises.json'), 'utf8'));
    expect(fichier).toMatchObject({ grandsGroupes: [{ nom: 'Thales', alias: [] }], ciblesPrioritaires: [{ nom: 'Nintendo NERD', alias: ['Nintendo'] }], perso: 1 });
    await ancien.fermer();
  });

  it('un entreprises.json illisible n’est pas écrasé', async () => {
    const data = join(tmp, 'data-illisible');
    mkdirSync(data, { recursive: true });
    writeFileSync(join(data, 'entreprises.json'), '{ pas du json');
    const d = new Depot(join(tmp, 'depot'), data);
    await d.recharger();
    expect(d.donnees.avertissements[0]).toMatchObject({ fichier: 'entreprises.json' });
    expect(readFileSync(join(data, 'entreprises.json'), 'utf8')).toBe('{ pas du json');
    await d.fermer();
  });
});
