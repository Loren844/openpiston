// Tests des améliorations rapides : checklist configurable, sources de veille manuelle et sauvegarde/restauration.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CHECKLIST } from '../../shared/types.ts';
import { creerApp } from '../app.ts';
import { validerChecklist } from '../checklist.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { validerSourceVeille } from '../sources-veille.ts';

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

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-amelio-'));
  cpSync(EXEMPLE, join(tmp, 'depot'), { recursive: true });
  depot = new Depot(join(tmp, 'depot'), join(tmp, 'data'));
  await depot.recharger();
  app = creerApp(
    lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: join(tmp, 'data'), OPENPISTON_WEB_DIR: join(tmp, 'web') }),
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

describe('checklist configurable', () => {
  it('valide les points et refuse les cas invalides', () => {
    expect(() => validerChecklist([])).toThrow(/au moins un point/i);
    expect(() => validerChecklist([{ libelle: '   ' }])).toThrow(/obligatoire/i);
    const points = validerChecklist([{ libelle: 'CV relu', aide: 'Vérifier les dates' }, { libelle: 'Lettre relue' }]);
    expect(points).toHaveLength(2);
    expect(points[0].id).toMatch(/^cv-relu/);
    expect(points[1].id).toMatch(/^lettre-relue/);
  });

  it('renvoie la checklist par défaut puis enregistre, bloque/autorise candidature_faite et réinitialise', async () => {
    const init = await api('GET', '/api/checklist');
    expect(init.code).toBe(200);
    expect(init.corps.personnalisee).toBe(false);
    expect(init.corps.points).toHaveLength(CHECKLIST.length);

    const maj = await api('PUT', '/api/checklist', {
      points: [
        { id: 'cv_ok', libelle: 'CV vérifié', aide: 'Dernière version' },
        { id: 'portfolio_ok', libelle: 'Lien portfolio vérifié' },
      ],
    });
    expect(maj.code).toBe(200);
    expect(maj.corps.personnalisee).toBe(true);
    expect(maj.corps.points.map((p: { id: string }) => p.id)).toEqual(['cv_ok', 'portfolio_ok']);

    const offreId = depot.donnees.offres.find((o) => o.statut === 'nouvelle')!.id;
    // Impossible de passer à candidature_faite sans cocher la checklist personnalisée.
    const refuse = await api('PATCH', `/api/suivi/${offreId}`, { statut: 'candidature_faite', checklist: { cv_ok: true } });
    expect(refuse.code).toBe(409);

    // Une fois les deux points cochés, la transition passe.
    const ok = await api('PATCH', `/api/suivi/${offreId}`, {
      statut: 'candidature_faite',
      checklist: { cv_ok: true, portfolio_ok: true },
    });
    expect(ok.code).toBe(200);
    expect(ok.corps.offre.statut).toBe('candidature_faite');
    expect(ok.corps.offre.suivi.checklist).toEqual({ cv_ok: true, portfolio_ok: true });

    // Réinitialisation vers la liste par défaut.
    const reset = await api('DELETE', '/api/checklist');
    expect(reset.code).toBe(200);
    expect(reset.corps.personnalisee).toBe(false);
    expect(reset.corps.points).toHaveLength(CHECKLIST.length);
  });
});

describe('sources de veille manuelle', () => {
  it('valide les champs et rejette les URL non http(s)', () => {
    expect(() => validerSourceVeille({ nom: '', url: 'https://exemple.fr' })).toThrow(/obligatoire/i);
    expect(() => validerSourceVeille({ nom: 'Test', url: 'javascript:alert(1)' })).toThrow(/http/i);
    expect(validerSourceVeille({ nom: 'APEC', url: 'https://www.apec.fr/candidat.html', notes: 'Hebdo' })).toEqual({
      nom: 'APEC',
      url: 'https://www.apec.fr/candidat.html',
      notes: 'Hebdo',
      vueLe: null,
    });
  });

  it('crée, modifie, marque comme consultée, sauvegarde/restaure et supprime une source', async () => {
    const cree = await api('POST', '/api/sources-veille', {
      nom: 'WTTJ — Rust Paris',
      url: 'https://www.welcometothejungle.com/fr/jobs?query=rust',
      notes: 'À vérifier le mardi',
    });
    expect(cree.code).toBe(200);
    const id = cree.corps.source.id as string;
    expect(cree.corps.source.vueLe).toBeNull();

    const modif = await api('PUT', `/api/sources-veille/${id}`, {
      nom: 'WTTJ — Rust & C++',
      url: 'https://www.welcometothejungle.com/fr/jobs?query=rust',
      notes: 'Vérifier 2 fois par semaine',
    });
    expect(modif.code).toBe(200);
    expect(modif.corps.source.nom).toBe('WTTJ — Rust & C++');

    const vue = await api('POST', `/api/sources-veille/${id}/vue`, {});
    expect(vue.code).toBe(200);
    expect(vue.corps.source.vueLe).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Vérifie que sauvegarde + restauration incluent checklist.json et sources.json.
    await api('PUT', '/api/checklist', { points: [{ id: 'point_1', libelle: 'Point unique' }] });
    const zipRes = await app.inject({ method: 'GET', url: '/api/sauvegarde', headers: { cookie } });
    expect(zipRes.statusCode).toBe(200);
    const archive = zipRes.rawPayload;

    // On supprime la source et réinitialise la checklist, puis on restaure l'archive.
    expect((await api('DELETE', `/api/sources-veille/${id}`)).code).toBe(200);
    expect((await api('DELETE', '/api/checklist')).code).toBe(200);
    expect((await api('GET', '/api/sources-veille')).corps.sources).toHaveLength(0);

    const rest = await app.inject({
      method: 'POST',
      url: '/api/restauration',
      headers: { cookie, 'content-type': 'application/zip' },
      payload: archive,
    });
    expect(rest.statusCode).toBe(200);
    expect((await api('GET', '/api/sources-veille')).corps.sources).toHaveLength(1);
    expect((await api('GET', '/api/checklist')).corps.personnalisee).toBe(true);
    expect((await api('GET', '/api/checklist')).corps.points[0].id).toBe('point_1');
  });

  it('passe en lecture seule (423) si sources.json est corrompu sans l’écraser', async () => {
    const chemin = join(tmp, 'data', 'sources.json');
    writeFileSync(chemin, '{json casse', 'utf8');
    depot.sourcesVeille.recharger();
    const res = await api('POST', '/api/sources-veille', { nom: 'Autre', url: 'https://exemple.fr' });
    expect(res.code).toBe(423);
    expect(readFileSync(chemin, 'utf8')).toBe('{json casse');
  });
});
