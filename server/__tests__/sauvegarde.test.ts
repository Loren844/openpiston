// v4 : sauvegarde et restauration de /data en .zip.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { crc32, creerSauvegarde, creerZip, lireZip, MANIFESTE, restaurerSauvegarde } from '../sauvegarde.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');

let tmp: string;
let data: string;
let depot: Depot;
let app: FastifyInstance;
let cookie: string;

const api = async <T = any>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown, headers: Record<string, string> = {}) => {
  const r = await app.inject({ method, url, payload: payload as object, headers: { cookie, ...headers } });
  return { code: r.statusCode, corps: (r.headers['content-type']?.toString().includes('json') ? r.json() : r.rawPayload) as T, r };
};
const restaurer = (zip: Buffer) => api('POST', '/api/restauration', zip, { 'content-type': 'application/zip' });
const manifeste = (fichiers: string[]) => ({ nom: MANIFESTE, contenu: Buffer.from(JSON.stringify({ format: 'openpiston-sauvegarde', version: 1, creeeLe: '2026-12-01T10:00:00.000Z', fichiers })) });

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-sauvegarde-'));
  data = join(tmp, 'data');
  cpSync(EXEMPLE, join(tmp, 'depot'), { recursive: true });
  depot = new Depot(join(tmp, 'depot'), data);
  await depot.recharger();
  app = creerApp(lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: data, OPENPISTON_WEB_DIR: join(tmp, 'web') }), depot);
  await app.ready();
  const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
  cookie = `openpiston_session=${r.cookies[0].value}`;
});

afterAll(async () => {
  await app.close();
  await depot.fermer();
  rmSync(tmp, { recursive: true, force: true });
});

describe('zip', () => {
  it('CRC-32 standard et aller-retour écriture/lecture (stocké et compressé, noms UTF-8)', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926);
    const entrees = [
      { nom: 'a.json', contenu: Buffer.from('{"x":1}') },
      { nom: 'dossier/élément.txt', contenu: Buffer.from('é'.repeat(5000)) },
      { nom: 'vide.txt', contenu: Buffer.alloc(0) },
    ];
    const lu = lireZip(creerZip(entrees), () => 1e6);
    expect([...lu.keys()]).toEqual(['a.json', 'dossier/élément.txt', 'vide.txt']);
    for (const e of entrees) expect(lu.get(e.nom)!.equals(e.contenu)).toBe(true);
  });

  it('refuse un fichier qui n’est pas un zip, un contenu abîmé, une entrée trop grosse ou chiffrée', () => {
    expect(() => lireZip(Buffer.from('pas un zip du tout, vraiment pas'))).toThrow(/pas un zip/);
    const zip = creerZip([{ nom: 'a.txt', contenu: Buffer.from('bonjour bonjour bonjour bonjour') }]);
    const abime = Buffer.from(zip);
    abime[40] ^= 0xff; // dans les données compressées
    expect(() => lireZip(abime)).toThrow(/abîmé|décompression/);
    // « Bombe » : 30 Mo de zéros compressés en quelques ko, plafond à 20 Mo.
    const bombe = creerZip([{ nom: 'suivi.json', contenu: Buffer.alloc(30 * 1024 * 1024) }]);
    expect(bombe.length).toBeLessThan(100_000);
    expect(() => lireZip(bombe)).toThrow(/trop gros/);
    const chiffre = Buffer.from(zip);
    const central = chiffre.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    chiffre.writeUInt16LE(chiffre.readUInt16LE(central + 8) | 1, central + 8);
    expect(() => lireZip(chiffre)).toThrow(/chiffré/);
  });
});

// Toujours la même offre du dépôt : `offres[0]` dépend de la date du jour (une offre ajoutée à la main aujourd'hui
// passe devant les fiches quand elles sont plus anciennes).
const offreDuDepot = () => depot.donnees.offres.filter((o) => o.provenance !== 'manuelle').map((o) => o.id).sort()[0];

describe('sauvegarde et restauration', () => {
  it('l’export contient le manifeste, le suivi, les offres à la main, les infos et les CV importés', async () => {
    const id = offreDuDepot();
    expect((await api('PATCH', `/api/suivi/${id}`, { notes: 'Note à sauvegarder' })).code).toBe(200);
    expect((await api('POST', '/api/offres', { poste: 'Ingé firmware', entreprise: 'Acme' })).code).toBe(200);
    expect((await api('POST', '/api/profil/cv/fichier?libelle=CV%20salon&nom=cv.pdf', PDF, { 'content-type': 'application/pdf' })).code).toBe(200);

    const r = await api<Buffer>('GET', '/api/sauvegarde');
    expect(r.code).toBe(200);
    expect(r.r.headers['content-type']).toBe('application/zip');
    expect(r.r.headers['content-disposition']).toMatch(/^attachment; filename="openpiston-sauvegarde-\d{4}-\d{2}-\d{2}\.zip"$/);
    const lu = lireZip(r.corps, () => 1e8);
    const noms = [...lu.keys()];
    expect(noms).toEqual(expect.arrayContaining([MANIFESTE, 'suivi.json', 'offres.json', 'infos.json', 'entreprises.json']));
    expect(noms.filter((n) => /^cv\/[0-9a-f]{16}\.pdf$/.test(n))).toHaveLength(1);
    expect(noms.some((n) => n.startsWith('sauvegardes/'))).toBe(false);
    expect(JSON.parse(lu.get(MANIFESTE)!.toString())).toMatchObject({ format: 'openpiston-sauvegarde', version: 1 });
    expect(lu.get('suivi.json')!.toString()).toContain('Note à sauvegarder');

    const etat = await api('GET', '/api/sauvegarde/etat');
    expect(etat.corps).toMatchObject({ offresManuelles: 1, cvImportes: 1 });
    expect(etat.corps.fichiers.map((f: { nom: string }) => f.nom)).toContain('suivi.json');
  });

  it('restaure l’état sauvegardé, supprime ce qui n’y était pas et garde une copie de l’état d’avant', async () => {
    const zip = (await api<Buffer>('GET', '/api/sauvegarde')).corps;
    const id = offreDuDepot();
    // Changements après la sauvegarde.
    await api('PATCH', `/api/suivi/${id}`, { notes: 'Note écrite après' });
    await api('POST', '/api/offres', { poste: 'Deuxième', entreprise: 'Beta' });
    const cv = (await api('GET', '/api/profil')).corps.cvs.find((c: { origine: string }) => c.origine === 'fichier');
    expect((await api('DELETE', `/api/profil/cv/${cv.id}`)).code).toBe(200);
    expect(depot.donnees.offres.filter((o) => o.provenance === 'manuelle')).toHaveLength(2);
    const versionAvant = depot.suivi.version;

    const r = await restaurer(zip);
    expect(r.code).toBe(200);
    expect(r.corps.restaures).toEqual(expect.arrayContaining(['suivi.json', 'offres.json', 'infos.json', `cv/${cv.id}.pdf`]));
    expect(r.corps.copieAvant).toMatch(/^avant-restauration-\d{4}-\d{2}-\d{2}-\d{6}\.zip$/);
    expect(r.corps.versionSuivi).toBeGreaterThan(versionAvant);

    expect(depot.donnees.offres.find((o) => o.id === id)!.suivi.notes).toBe('Note à sauvegarder');
    expect(depot.donnees.offres.filter((o) => o.provenance === 'manuelle').map((o) => o.poste)).toEqual(['Ingé firmware']);
    expect(existsSync(join(data, 'cv', `${cv.id}.pdf`))).toBe(true);
    expect((await api('GET', `/api/profil/cv/${cv.id}/pdf`)).code).toBe(200);
    // La copie d'avant contient bien l'état d'avant, et se télécharge.
    const copie = await api<Buffer>('GET', `/api/sauvegarde/copies/${r.corps.copieAvant}`);
    expect(copie.code).toBe(200);
    const avant = lireZip(copie.corps, () => 1e8);
    expect(avant.get('suivi.json')!.toString()).toContain('Note écrite après');
    expect(JSON.parse(avant.get('offres.json')!.toString()).offres).toHaveLength(2);
    // Aucun dossier temporaire laissé dans /data.
    expect(readdirSync(data).filter((f) => f.startsWith('.'))).toEqual([]);

    // Un fichier absent de la sauvegarde est supprimé (sauvegarde faite avant toute offre à la main).
    const sansOffres = creerZip([manifeste(['suivi.json']), { nom: 'suivi.json', contenu: Buffer.from('{"version":1,"offres":{}}') }]);
    const r2 = await restaurer(sansOffres);
    expect(r2.code).toBe(200);
    expect(r2.corps.supprimes).toEqual(expect.arrayContaining(['offres.json', 'infos.json', `cv/${cv.id}.pdf`]));
    expect(depot.donnees.offres.some((o) => o.provenance === 'manuelle')).toBe(false);
    expect(existsSync(join(data, 'cv', `${cv.id}.pdf`))).toBe(false);
    // On revient en arrière avec la copie automatique.
    const retour = await restaurer((await api<Buffer>('GET', `/api/sauvegarde/copies/${r2.corps.copieAvant}`)).corps);
    expect(retour.code).toBe(200);
    expect(depot.donnees.offres.filter((o) => o.provenance === 'manuelle')).toHaveLength(1);
  });

  it('refuse sans rien toucher : zip étranger, JSON invalide, PDF qui n’en est pas un, sauvegarde incomplète', async () => {
    const avant = readFileSync(join(data, 'suivi.json'));
    const copiesAvant = readdirSync(join(data, 'sauvegardes')).length;
    const cas: [Buffer, RegExp][] = [
      [creerZip([{ nom: 'suivi.json', contenu: Buffer.from('{}') }]), /pas une sauvegarde OpenPiston/],
      [creerZip([manifeste(['suivi.json']), { nom: 'suivi.json', contenu: Buffer.from('{"offres": ') }]), /JSON invalide/],
      [creerZip([manifeste(['suivi.json']), { nom: 'suivi.json', contenu: Buffer.from('{"version":1}') }]), /suivi\.json illisible/],
      [creerZip([manifeste([]), { nom: 'cv/0123456789abcdef.pdf', contenu: Buffer.from('<html>') }]), /n’est pas un PDF/],
      [creerZip([manifeste(['suivi.json', 'offres.json']), { nom: 'suivi.json', contenu: Buffer.from('{"version":1,"offres":{}}') }]), /incomplète/],
      [creerZip([{ ...manifeste([]), contenu: Buffer.from('{"format":"autre","version":1}') }]), /format de sauvegarde inconnu/],
      [Buffer.from('PK pas vraiment un zip'), /pas un zip/],
    ];
    for (const [zip, attendu] of cas) {
      const r = await restaurer(zip);
      expect(r.code, String(attendu)).toBe(400);
      expect(r.corps.erreur).toMatch(attendu);
    }
    expect(readFileSync(join(data, 'suivi.json')).equals(avant)).toBe(true);
    expect(readdirSync(join(data, 'sauvegardes'))).toHaveLength(copiesAvant);
    expect(readdirSync(data).filter((f) => f.startsWith('.'))).toEqual([]);
  });

  it('n’écrit jamais hors de la liste des fichiers connus (chemins piégés ignorés)', () => {
    const dossier = join(tmp, 'piege', 'data');
    const zip = creerZip([
      manifeste([]),
      { nom: '../evade.json', contenu: Buffer.from('{}') },
      { nom: '/tmp/absolu.json', contenu: Buffer.from('{}') },
      { nom: 'cv/../../evade.pdf', contenu: PDF },
      { nom: 'sauvegardes/suivi-2026-01-01.json', contenu: Buffer.from('{}') },
      { nom: 'cv/0123456789abcdef.pdf', contenu: PDF },
    ]);
    const r = restaurerSauvegarde(dossier, zip);
    expect(r.ignores).toEqual(['../evade.json', '/tmp/absolu.json', 'cv/../../evade.pdf', 'sauvegardes/suivi-2026-01-01.json']);
    expect(r.restaures).toEqual(['cv/0123456789abcdef.pdf']);
    expect(existsSync(join(tmp, 'piege', 'evade.json'))).toBe(false);
    expect(existsSync(join(tmp, 'evade.pdf'))).toBe(false);
    expect(existsSync(join(dossier, 'sauvegardes', 'suivi-2026-01-01.json'))).toBe(false);
    // Copie d'avant créée même pour un /data vide, et relisible.
    expect(lireZip(readFileSync(join(dossier, 'sauvegardes', r.copieAvant))).has(MANIFESTE)).toBe(true);
    expect(lireZip(creerSauvegarde(dossier), () => 1e8).has('cv/0123456789abcdef.pdf')).toBe(true);
  });

  it('protège les routes : session, type de contenu, nom de copie', async () => {
    const zip = (await api<Buffer>('GET', '/api/sauvegarde')).corps;
    expect((await app.inject({ method: 'GET', url: '/api/sauvegarde' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/restauration', payload: zip, headers: { 'content-type': 'application/zip' } })).statusCode).toBe(401);
    expect((await api('POST', '/api/restauration', zip, { 'content-type': 'application/octet-stream' })).code).toBe(415);
    for (const nom of ['..%2Fsuivi.json', 'suivi.json', 'avant-restauration-x.zip', '%2Fetc%2Fpasswd']) {
      expect((await api('GET', `/api/sauvegarde/copies/${nom}`)).code).toBe(404);
    }
  });
});
