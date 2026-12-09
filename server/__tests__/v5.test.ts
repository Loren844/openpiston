// v5 : cibles prioritaires configurables, contacts.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../app.ts';
import { Contacts, validerContact, validerEchange } from '../contacts.ts';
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

describe('contacts', () => {
  let id = '';

  it('valide les champs : nom obligatoire, e-mail, téléphone, lien http(s), date', async () => {
    expect(validerContact({ nom: ' Alex Martin ', email: 'alex@acme.example', lien: 'linkedin.com/in/alex', telephone: '+33 6 00 00 00 00' })).toMatchObject({
      nom: 'Alex Martin',
      lien: 'https://linkedin.com/in/alex',
      entreprise: null,
      notes: '',
      offres: [],
      aRecontacter: null,
    });
    expect(() => validerContact({ email: 'a@b.fr' })).toThrow(/Nom obligatoire/);
    expect(() => validerContact({ nom: 'x', email: 'pas-un-mail' })).toThrow(/E-mail/);
    expect(() => validerContact({ nom: 'x', telephone: 'appelle-moi' })).toThrow(/Téléphone/);
    expect(() => validerContact({ nom: 'x', lien: 'javascript:alert(1)' })).toThrow(/Lien/);
    expect(() => validerContact({ nom: 'x', aRecontacter: '12/12/2026' })).toThrow(/AAAA-MM-JJ/);
    expect(() => validerContact({ nom: 'x', offres: ['../etc/passwd'] })).toThrow(/identifiant/);
    expect(() => validerContact({ nom: 'x', id: 'c-0000000000' })).toThrow(/Champ inconnu/);
    expect(() => validerEchange({ date: '2026-12-01', type: 'pigeon' })).toThrow(/Type/);
  });

  it('ajoute, modifie, lie une offre, note un échange, supprime', async () => {
    const a = await api('POST', '/api/contacts', { nom: 'Alex Martin', entreprise: 'Cortex Mobilité', role: 'Responsable logiciel', aRecontacter: '2026-12-20' });
    expect(a.code).toBe(200);
    id = a.corps.contact.id;
    expect(id).toMatch(/^c-[0-9a-f]{10}$/);
    expect(a.corps.contacts).toHaveLength(1);

    const m = await api('PUT', `/api/contacts/${id}`, { nom: 'Alex Martin', entreprise: 'Cortex Mobilité', notes: 'Rencontré au salon.', aRecontacter: '2026-12-20' });
    expect(m.corps.contact).toMatchObject({ notes: 'Rencontré au salon.', role: null });

    const l = await api('PUT', `/api/contacts/${id}/offres`, { offre: ID_NERD, lie: true });
    expect(l.corps.contact.offres).toEqual([ID_NERD]);
    await api('PUT', `/api/contacts/${id}/offres`, { offre: ID_NERD, lie: true });
    expect((await api('GET', '/api/contacts')).corps.contacts[0].offres).toEqual([ID_NERD]);

    const e1 = await api('POST', `/api/contacts/${id}/echanges`, { date: '2026-12-01', type: 'rencontre', resume: 'Salon' });
    const e2 = await api('POST', `/api/contacts/${id}/echanges`, { date: '2026-12-05', type: 'email', resume: 'Merci', fait: true });
    expect(e1.corps.contact.aRecontacter).toBe('2026-12-20');
    expect(e2.corps.contact.aRecontacter).toBeNull(); // « Fait » efface la date prévue
    expect(e2.corps.contact.echanges.map((e: { date: string }) => e.date)).toEqual(['2026-12-05', '2026-12-01']);

    const idEchange = e2.corps.contact.echanges[1].id;
    const s = await api('DELETE', `/api/contacts/${id}/echanges/${idEchange}`);
    expect(s.corps.contact.echanges).toHaveLength(1);
    expect((await api('DELETE', `/api/contacts/${id}/echanges/e-00000000`)).code).toBe(404);
    expect((await api('PUT', '/api/contacts/c-0000000000', { nom: 'x' })).code).toBe(404);

    const fichier = JSON.parse(readFileSync(join(tmp, 'data', 'contacts.json'), 'utf8'));
    expect(fichier.contacts[0]).toMatchObject({ id, nom: 'Alex Martin' });
  });

  it('exporte les prises de contact prévues dans l’agenda .ics', async () => {
    await api('PUT', `/api/contacts/${id}`, { nom: 'Alex Martin', entreprise: 'Cortex Mobilité', aRecontacter: '2099-01-15' });
    const { corps } = await api('GET', '/api/agenda.ics');
    expect(corps).toContain(`UID:${id}.recontacter@openpiston`);
    expect(corps).toContain('DTSTART;VALUE=DATE:20990115');
    expect(corps).toContain('SUMMARY:Reprendre contact — Alex Martin (Cortex Mobilité)');
  });

  it('un contacts.json illisible n’est jamais écrasé', async () => {
    const data = join(tmp, 'data-contacts');
    mkdirSync(data, { recursive: true });
    writeFileSync(join(data, 'contacts.json'), '{"contacts": "oups"}');
    const c = new Contacts(data);
    expect(c.erreur).toMatch(/illisible/);
    expect(() => c.ajouter({ nom: 'x' })).toThrow(/illisible/);
    expect(readFileSync(join(data, 'contacts.json'), 'utf8')).toBe('{"contacts": "oups"}');
  });

  it('fait partie de la sauvegarde et revient à la restauration', async () => {
    const zip = await app.inject({ method: 'GET', url: '/api/sauvegarde', headers: { cookie } });
    expect(zip.statusCode).toBe(200);
    await api('DELETE', `/api/contacts/${id}`);
    expect((await api('GET', '/api/contacts')).corps.contacts).toHaveLength(0);
    const r = await app.inject({ method: 'POST', url: '/api/restauration', payload: zip.rawPayload, headers: { cookie, 'content-type': 'application/zip' } });
    expect(r.statusCode).toBe(200);
    expect(r.json().restaures).toContain('contacts.json');
    expect((await api('GET', '/api/contacts')).corps.contacts.map((c: { id: string }) => c.id)).toEqual([id]);
  });
});
