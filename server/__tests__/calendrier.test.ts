// v7.4 : abonnement calendrier par lien secret.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererIcs } from '../agenda.ts';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { fichiersSauvegardes } from '../sauvegarde.ts';
import { suiviVide, type Offre } from '../../shared/types.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';

let tmp: string;
let depot: Depot;
let app: FastifyInstance;
let cookie: string;

const api = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown, avecSession = true) =>
  app.inject({ method, url, payload: payload as object, headers: avecSession ? { cookie } : {} });

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-cal-'));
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

describe('abonnement calendrier', () => {
  it('est désactivé par défaut et sa gestion exige la session', async () => {
    expect((await api('GET', '/api/calendrier')).json()).toEqual({ chemin: null, rappels: true, erreur: null });
    expect((await api('GET', '/api/calendrier', undefined, false)).statusCode).toBe(401);
    expect((await api('POST', '/api/calendrier/jeton', undefined, false)).statusCode).toBe(401);
  });

  it('sert le flux sans session avec le bon jeton, et seulement lui', async () => {
    const { chemin } = (await api('POST', '/api/calendrier/jeton')).json();
    expect(chemin).toMatch(/^\/api\/abonnement\/[A-Za-z0-9_-]{43}\.ics$/);
    expect(statSync(join(tmp, 'data', 'calendrier.json')).mode & 0o777).toBe(0o600);

    const r = await api('GET', chemin, undefined, false);
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-type']).toMatch(/text\/calendar/);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toContain('BEGIN:VCALENDAR');
    expect(r.body).toContain('REFRESH-INTERVAL;VALUE=DURATION:PT1H');

    const faux = chemin.replace(/[A-Za-z0-9_-]{43}/, 'A'.repeat(43));
    expect((await api('GET', faux, undefined, false)).statusCode).toBe(404);
    expect((await api('GET', chemin.replace('.ics', ''), undefined, false)).statusCode).toBe(404);

    // Un nouveau lien rend l'ancien inutilisable.
    const nouveau = (await api('POST', '/api/calendrier/jeton')).json().chemin;
    expect(nouveau).not.toBe(chemin);
    expect((await api('GET', chemin, undefined, false)).statusCode).toBe(404);
    expect((await api('GET', nouveau, undefined, false)).statusCode).toBe(200);

    // Désactivé : plus rien.
    expect((await api('DELETE', '/api/calendrier/jeton')).json().chemin).toBeNull();
    expect((await api('GET', nouveau, undefined, false)).statusCode).toBe(404);
  });

  it('règle les rappels et refuse une valeur invalide', async () => {
    expect((await api('PUT', '/api/calendrier/rappels', { rappels: 'oui' })).statusCode).toBe(400);
    expect((await api('PUT', '/api/calendrier/rappels', { rappels: false })).json().rappels).toBe(false);
    expect(JSON.parse(readFileSync(join(tmp, 'data', 'calendrier.json'), 'utf8')).calendrier.rappels).toBe(false);
    await api('PUT', '/api/calendrier/rappels', { rappels: true });
  });

  it('n’entre jamais dans les sauvegardes .zip', () => {
    expect(existsSync(join(tmp, 'data', 'calendrier.json'))).toBe(true);
    expect(fichiersSauvegardes(join(tmp, 'data'))).not.toContain('calendrier.json');
  });

  it('désactive l’abonnement si le fichier est illisible', async () => {
    writeFileSync(join(tmp, 'data', 'calendrier.json'), '{ pas du json');
    expect(depot.calendrier.verifier('A'.repeat(43))).toBe(false);
    expect((await api('GET', '/api/calendrier')).json().erreur).toMatch(/illisible/);
    expect((await api('POST', '/api/calendrier/jeton')).statusCode).toBe(423);
    rmSync(join(tmp, 'data', 'calendrier.json'));
  });
});

describe('rappels dans le flux iCalendar', () => {
  const o = {
    id: 'acme_poste',
    poste: 'Poste',
    entreprise: 'Acme',
    statut: 'envoyee',
    suivi: {
      ...suiviVide(),
      relance: '2026-12-20',
      entretiens: [
        { id: 'e1', type: 'visio', date: '2026-12-18', heure: '14:30', lieu: null, interlocuteurs: null, preparation: null },
        { id: 'e2', type: 'visio', date: '2026-12-19', heure: null, lieu: null, interlocuteurs: null, preparation: null },
      ],
    },
  } as unknown as Offre;

  it('ajoute un rappel 1 h avant un entretien à heure fixe, à 9 h sinon', () => {
    const ics = genererIcs([o], '2026-12-01', new Date('2026-12-14T00:00:00Z'), [], { rappels: true });
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(3);
    expect(ics).toContain('TRIGGER:-PT1H');
    expect(ics.match(/TRIGGER:PT9H/g)).toHaveLength(2);
  });

  it('n’en ajoute aucun sans l’option (export .ics inchangé)', () => {
    const ics = genererIcs([o], '2026-12-01', new Date('2026-12-14T00:00:00Z'));
    expect(ics).not.toContain('VALARM');
    expect(ics).not.toContain('REFRESH-INTERVAL');
  });
});
