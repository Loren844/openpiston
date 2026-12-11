// Tests de la bibliothèque de modèles de messages (/data/modeles.json) : validation, CRUD, sauvegarde/restauration et lecture seule si corrompu.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { FICHIER_MODELES, validerModele } from '../modeles.ts';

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
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-modeles-'));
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

describe('bibliothèque de modèles de messages', () => {
  it('valide les champs, dédoublonne les tags et rejette les entrées invalides', () => {
    expect(() => validerModele({ titre: '   ', categorie: 'relance', contenu: 'Texte' })).toThrow(/titre/i);
    expect(() => validerModele({ titre: 'Relance', categorie: 'relance', contenu: '   ' })).toThrow(/contenu|texte/i);
    expect(() => validerModele({ titre: 'Relance', categorie: 'inconnue', contenu: 'Texte' })).toThrow(/catégorie/i);
    expect(
      validerModele({
        titre: '  Relance J+7  ',
        categorie: 'relance',
        contenu: 'Bonjour {{interlocuteur}},\n\nSuite à ma candidature chez {{entreprise}}.',
        tags: ['email', 'Email', '  suivi ', ''],
      }),
    ).toEqual({
      titre: 'Relance J+7',
      categorie: 'relance',
      contenu: 'Bonjour {{interlocuteur}},\n\nSuite à ma candidature chez {{entreprise}}.',
      tags: ['email', 'suivi'],
    });
  });

  it('crée, modifie, sauvegarde/restaure et supprime un modèle via /api/modeles', async () => {
    const init = await api('GET', '/api/modeles');
    expect(init.code).toBe(200);
    expect(init.corps.modeles).toEqual([]);
    expect(init.corps.erreur).toBeNull();

    const cree = await api('POST', '/api/modeles', {
      titre: 'Relance candidature',
      categorie: 'relance',
      contenu: 'Bonjour {{interlocuteur}}, je reviens vers vous pour {{poste}} chez {{entreprise}}.',
      tags: ['email', 'suivi'],
    });
    expect(cree.code).toBe(200);
    const id = cree.corps.modele.id as string;
    expect(id).toMatch(/^t-[0-9a-f]{8}$/);
    expect(cree.corps.modeles).toHaveLength(1);

    const modif = await api('PUT', `/api/modeles/${id}`, {
      titre: 'Relance J+10',
      categorie: 'relance',
      contenu: 'Bonjour {{interlocuteur}}, petit suivi pour {{poste}} chez {{entreprise}}.',
      tags: ['email', 'j10'],
    });
    expect(modif.code).toBe(200);
    expect(modif.corps.modele.titre).toBe('Relance J+10');
    expect(modif.corps.modele.tags).toEqual(['email', 'j10']);

    // Sauvegarde zip puis suppression puis restauration : le modèle revient intact.
    const zipRes = await app.inject({ method: 'GET', url: '/api/sauvegarde', headers: { cookie } });
    expect(zipRes.statusCode).toBe(200);
    const archive = zipRes.rawPayload;

    const suppr = await api('DELETE', `/api/modeles/${id}`);
    expect(suppr.code).toBe(200);
    expect(suppr.corps.modeles).toEqual([]);

    const rest = await app.inject({
      method: 'POST',
      url: '/api/restauration',
      payload: archive,
      headers: { cookie, 'content-type': 'application/zip' },
    });
    expect(rest.statusCode).toBe(200);

    const apres = await api('GET', '/api/modeles');
    expect(apres.code).toBe(200);
    expect(apres.corps.modeles).toHaveLength(1);
    expect(apres.corps.modeles[0].titre).toBe('Relance J+10');
  });

  it('passe en lecture seule (423) si modeles.json est corrompu sans l’écraser', async () => {
    const tmp2 = mkdtempSync(join(tmpdir(), 'openpiston-modeles-corrupt-'));
    try {
      cpSync(EXEMPLE, join(tmp2, 'depot'), { recursive: true });
      const dataDir = join(tmp2, 'data');
      const d2 = new Depot(join(tmp2, 'depot'), dataDir);
      // Crée le dossier puis corrompt modeles.json
      d2.modeles.ajouter({ titre: 'Valide', categorie: 'autre', contenu: 'Texte', tags: [] });
      const chemin = join(dataDir, FICHIER_MODELES);
      writeFileSync(chemin, '{ json cassé', 'utf8');
      d2.modeles.recharger();

      const app2 = creerApp(
        lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp2, 'depot'), OPENPISTON_DATA: dataDir, OPENPISTON_WEB_DIR: join(tmp2, 'web') }),
        d2,
      );
      await app2.ready();
      const login = await app2.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
      const c2 = `openpiston_session=${login.cookies[0].value}`;

      const get = await app2.inject({ method: 'GET', url: '/api/modeles', headers: { cookie: c2 } });
      expect(get.statusCode).toBe(200);
      expect(get.json().erreur).toMatch(/illisible/i);

      const post = await app2.inject({
        method: 'POST',
        url: '/api/modeles',
        payload: { titre: 'Test', categorie: 'autre', contenu: 'Texte', tags: [] },
        headers: { cookie: c2 },
      });
      expect(post.statusCode).toBe(423);
      expect(readFileSync(chemin, 'utf8')).toBe('{ json cassé');

      await app2.close();
      await d2.fermer();
    } finally {
      rmSync(tmp2, { recursive: true, force: true });
    }
  });
});
