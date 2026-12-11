// Tests du bloc Conditions & package dans /data/suivi.json (validation, enregistrement, effacement).
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { validerPackage } from '../suivi.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';

let tmp: string;
let depot: Depot;
let app: FastifyInstance;
let cookie: string;

const api = async <T = any>(method: 'GET' | 'PATCH', url: string, payload?: unknown) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: { cookie } });
  return { code: r.statusCode, corps: r.json() as T };
};

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-package-'));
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

describe('conditions et package sur une offre', () => {
  it('valide les champs et rejette les valeurs invalides', () => {
    expect(validerPackage(null)).toBeNull();
    expect(validerPackage({ fixeBrutAnnuel: null, variable: '', interessement: '', avantages: '', teletravailConfirme: '', dateDebut: null, dateLimiteReponse: null, notesNegociation: '' })).toBeNull();
    expect(() => validerPackage({ fixeBrutAnnuel: -100 })).toThrow(/fixe brut/i);
    expect(() => validerPackage({ fixeBrutAnnuel: 45000.5 })).toThrow(/fixe brut/i);
    expect(() => validerPackage({ dateDebut: '2026-99-99' })).toThrow(/date de début/i);
    expect(() => validerPackage({ dateLimiteReponse: 'demain' })).toThrow(/date limite/i);
    expect(
      validerPackage({
        fixeBrutAnnuel: 48000,
        variable: '10 %',
        interessement: '1 mois',
        avantages: '12 RTT, TR 10 €',
        teletravailConfirme: '2 j / sem',
        dateDebut: '2027-02-01',
        dateLimiteReponse: '2026-12-22',
        notesNegociation: 'Négocier la date de début.',
      }),
    ).toEqual({
      fixeBrutAnnuel: 48000,
      variable: '10 %',
      interessement: '1 mois',
      avantages: '12 RTT, TR 10 €',
      teletravailConfirme: '2 j / sem',
      dateDebut: '2027-02-01',
      dateLimiteReponse: '2026-12-22',
      notesNegociation: 'Négocier la date de début.',
    });
  });

  it('enregistre, relit après rechargement et efface le package via PATCH /api/suivi/:id', async () => {
    const offreId = depot.donnees.offres[0].id;

    const maj = await api('PATCH', `/api/suivi/${offreId}`, {
      package: {
        fixeBrutAnnuel: 52000,
        variable: '5 %',
        interessement: 'PEE abondé',
        avantages: '10 RTT, mutuelle 100 %',
        teletravailConfirme: '3 j / sem',
        dateDebut: '2027-01-15',
        dateLimiteReponse: '2026-12-24',
        notesNegociation: 'Point à confirmer : astreintes.',
      },
    });
    expect(maj.code).toBe(200);
    expect(maj.corps.offre.suivi.package.fixeBrutAnnuel).toBe(52000);
    expect(maj.corps.offre.suivi.package.teletravailConfirme).toBe('3 j / sem');

    // Persistance après rechargement disque
    depot.suivi.recharger();
    const apresReload = depot.donnees.offres.find((o) => o.id === offreId)!;
    expect(apresReload.suivi.package?.fixeBrutAnnuel).toBe(52000);

    // Effacement propre
    const efface = await api('PATCH', `/api/suivi/${offreId}`, { package: null });
    expect(efface.code).toBe(200);
    expect(efface.corps.offre.suivi.package).toBeUndefined();
  });
});
