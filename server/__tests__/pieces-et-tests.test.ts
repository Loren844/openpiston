// Tests du coffre à pièces annexes (/data/pieces/) et du suivi des tests techniques (suivi.json + export .ics).
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { DOSSIER_PIECES, FICHIER_PIECES, detecterFormatPiece } from '../pieces.ts';
import { creerZip, lireZip, MANIFESTE, FORMAT_SAUVEGARDE } from '../sauvegarde.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';

const PDF_EXEMPLE = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n', 'latin1');
const PNG_EXEMPLE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const JPG_EXEMPLE = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const WEBP_EXEMPLE = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
const ZIP_EXEMPLE = creerZip([{ nom: 'readme.txt', contenu: Buffer.from('ok') }]);

let tmp: string;
let depot: Depot;
let app: FastifyInstance;
let cookie: string;

const api = async <T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: { cookie } });
  return { code: r.statusCode, corps: (r.headers['content-type']?.toString().includes('json') ? r.json() : r.body) as T, r };
};

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-pieces-tests-'));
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

describe('coffre à pièces annexes', () => {
  it('détecte les formats autorisés par magic bytes et rejette les autres', () => {
    expect(detecterFormatPiece(PDF_EXEMPLE)).toEqual({ extension: 'pdf', mime: 'application/pdf' });
    expect(detecterFormatPiece(PNG_EXEMPLE)).toEqual({ extension: 'png', mime: 'image/png' });
    expect(detecterFormatPiece(JPG_EXEMPLE)).toEqual({ extension: 'jpg', mime: 'image/jpeg' });
    expect(detecterFormatPiece(WEBP_EXEMPLE)).toEqual({ extension: 'webp', mime: 'image/webp' });
    expect(detecterFormatPiece(ZIP_EXEMPLE)).toEqual({ extension: 'zip', mime: 'application/zip' });
    expect(detecterFormatPiece(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(detecterFormatPiece(Buffer.from('#!/bin/sh\nrm -rf /'))).toBeNull();
  });

  it('importe, sert avec nosniff, lie à une offre, sauvegarde/restaure et supprime une pièce', async () => {
    // Rejette un fichier non autorisé déguisé en .pdf
    const faux = await app.inject({
      method: 'POST',
      url: '/api/pieces/fichier?titre=Faux&categorie=diplome&nom=faux.pdf',
      payload: Buffer.from('pas un pdf'),
      headers: { cookie, 'content-type': 'application/octet-stream' },
    });
    expect(faux.statusCode).toBe(400);

    const offreId = depot.donnees.offres[0].id;
    const upload = await app.inject({
      method: 'POST',
      url: `/api/pieces/fichier?titre=Dipl%C3%B4me&categorie=diplome&nom=diplome.pdf&offre=${encodeURIComponent(offreId)}`,
      payload: PDF_EXEMPLE,
      headers: { cookie, 'content-type': 'application/octet-stream' },
    });
    expect(upload.statusCode).toBe(200);
    const corpsUpload = upload.json();
    const pieceId = corpsUpload.piece.id as string;
    expect(pieceId).toMatch(/^p-[0-9a-f]{12}$/);
    expect(corpsUpload.piece.extension).toBe('pdf');
    expect(corpsUpload.piece.offres).toEqual([offreId]);

    // Téléchargement / aperçu
    const dl = await app.inject({ method: 'GET', url: `/api/pieces/${pieceId}/fichier`, headers: { cookie } });
    expect(dl.statusCode).toBe(200);
    expect(dl.headers['content-type']).toBe('application/pdf');
    expect(dl.headers['x-content-type-options']).toBe('nosniff');
    expect(dl.rawPayload.equals(PDF_EXEMPLE)).toBe(true);

    // Modification métadonnées et déliaison
    const modif = await api('PUT', `/api/pieces/${pieceId}`, { titre: 'Diplôme Ingénieur', categorie: 'diplome', notes: 'Original scanné' });
    expect(modif.code).toBe(200);
    expect(modif.corps.piece.titre).toBe('Diplôme Ingénieur');

    const delier = await api('PUT', `/api/pieces/${pieceId}/offres`, { offre: offreId, lie: false });
    expect(delier.code).toBe(200);
    expect(delier.corps.piece.offres).toEqual([]);

    // Sauvegarde zip : contient pieces.json et pieces/<id>.pdf
    const zipRes = await app.inject({ method: 'GET', url: '/api/sauvegarde', headers: { cookie } });
    expect(zipRes.statusCode).toBe(200);
    const contenuZip = lireZip(zipRes.rawPayload);
    expect(contenuZip.has(FICHIER_PIECES)).toBe(true);
    expect(contenuZip.has(`${DOSSIER_PIECES}/${pieceId}.pdf`)).toBe(true);

    // Suppression puis restauration : la pièce et son fichier binaire reviennent intacts
    const suppr = await api('DELETE', `/api/pieces/${pieceId}`);
    expect(suppr.code).toBe(200);
    expect(suppr.corps.pieces).toEqual([]);

    const rest = await app.inject({
      method: 'POST',
      url: '/api/restauration',
      payload: zipRes.rawPayload,
      headers: { cookie, 'content-type': 'application/zip' },
    });
    expect(rest.statusCode).toBe(200);

    const apres = await api('GET', '/api/pieces');
    expect(apres.code).toBe(200);
    expect(apres.corps.pieces).toHaveLength(1);
    expect(apres.corps.pieces[0].titre).toBe('Diplôme Ingénieur');

    const dlApres = await app.inject({ method: 'GET', url: `/api/pieces/${pieceId}/fichier`, headers: { cookie } });
    expect(dlApres.statusCode).toBe(200);
    expect(dlApres.rawPayload.equals(PDF_EXEMPLE)).toBe(true);

    // Refuse une restauration contenant un fichier falsifié dans pieces/
    const zipFalsifie = creerZip([
      {
        nom: MANIFESTE,
        contenu: Buffer.from(JSON.stringify({ format: FORMAT_SAUVEGARDE, version: 1, creeeLe: '2026-12-11T00:00:00Z', fichiers: [`${DOSSIER_PIECES}/${pieceId}.pdf`] })),
      },
      { nom: `${DOSSIER_PIECES}/${pieceId}.pdf`, contenu: PNG_EXEMPLE },
    ]);
    const restKo = await app.inject({
      method: 'POST',
      url: '/api/restauration',
      payload: zipFalsifie,
      headers: { cookie, 'content-type': 'application/zip' },
    });
    expect(restKo.statusCode).toBe(400);
    expect(restKo.json().erreur).toMatch(/format invalide|incohérent/i);
  });

  it('passe en lecture seule (423) si pieces.json est corrompu sans l’écraser', async () => {
    const tmp2 = mkdtempSync(join(tmpdir(), 'openpiston-pieces-corrupt-'));
    try {
      cpSync(EXEMPLE, join(tmp2, 'depot'), { recursive: true });
      const dataDir = join(tmp2, 'data');
      const d2 = new Depot(join(tmp2, 'depot'), dataDir);
      d2.pieces.ajouterFichier({ titre: 'OK', categorie: 'autre', notes: '' }, 'ok.png', PNG_EXEMPLE);
      const chemin = join(dataDir, FICHIER_PIECES);
      writeFileSync(chemin, '{ cassé', 'utf8');
      d2.pieces.recharger();

      const app2 = creerApp(
        lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp2, 'depot'), OPENPISTON_DATA: dataDir, OPENPISTON_WEB_DIR: join(tmp2, 'web') }),
        d2,
      );
      await app2.ready();
      const login = await app2.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
      const c2 = `openpiston_session=${login.cookies[0].value}`;

      const upload = await app2.inject({
        method: 'POST',
        url: '/api/pieces/fichier?titre=Test&categorie=autre&nom=test.png',
        payload: PNG_EXEMPLE,
        headers: { cookie: c2, 'content-type': 'application/octet-stream' },
      });
      expect(upload.statusCode).toBe(423);
      expect(readFileSync(chemin, 'utf8')).toBe('{ cassé');

      await app2.close();
      await d2.fermer();
    } finally {
      rmSync(tmp2, { recursive: true, force: true });
    }
  });
});

describe('tests techniques et études de cas (suivi.json + .ics)', () => {
  it('ajoute, modifie, exporte dans agenda.ics et supprime un test technique sur une offre', async () => {
    const offreId = depot.donnees.offres[0].id;

    // Validation stricte
    const bad = await api('PATCH', `/api/suivi/${offreId}`, {
      test: { action: 'enregistrer', test: { titre: '   ', type: 'maison', statut: 'a_faire', echeance: null, lien: '', notes: '' } },
    });
    expect(bad.code).toBe(400);

    const ajout = await api('PATCH', `/api/suivi/${offreId}`, {
      test: {
        action: 'enregistrer',
        test: {
          titre: 'API REST en Rust',
          type: 'maison',
          statut: 'en_cours',
          echeance: '2026-12-20',
          lien: 'https://github.com/exemple/test-rust',
          notes: 'Implémenter 3 endpoints + tests unitaires.',
        },
      },
    });
    expect(ajout.code).toBe(200);
    expect(ajout.corps.offre.suivi.tests).toHaveLength(1);
    const testId = ajout.corps.offre.suivi.tests[0].id as string;
    expect(testId).toMatch(/^x-[0-9a-f]{8}$/);

    // Vérifie l'export .ics
    const ics = await app.inject({ method: 'GET', url: '/api/agenda.ics', headers: { cookie } });
    expect(ics.statusCode).toBe(200);
    expect(ics.body).toContain(`UID:${offreId}.${testId}@openpiston`);
    expect(ics.body).toContain('DTSTART;VALUE=DATE:20261220');
    expect(ics.body).toContain('API REST en Rust');

    // Passage au statut rendu
    const maj = await api('PATCH', `/api/suivi/${offreId}`, {
      test: {
        action: 'enregistrer',
        test: {
          id: testId,
          titre: 'API REST en Rust',
          type: 'maison',
          statut: 'rendu',
          echeance: '2026-12-20',
          lien: 'https://github.com/exemple/test-rust',
          notes: 'Rendu le 18/12.',
        },
      },
    });
    expect(maj.code).toBe(200);
    expect(maj.corps.offre.suivi.tests[0].statut).toBe('rendu');

    // Suppression
    const suppr = await api('PATCH', `/api/suivi/${offreId}`, {
      test: { action: 'supprimer', id: testId },
    });
    expect(suppr.code).toBe(200);
    expect(suppr.corps.offre.suivi.tests).toEqual([]);
  });
});
