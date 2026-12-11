// Suivi : règles de statut, checklist, relances, rattachements, robustesse du fichier, API.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CHECKLIST, type Offre } from '../../shared/types.ts';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { ErreurSuivi, Suivi, aujourdhui, validerPatch } from '../suivi.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';
const TOUT_COCHE = Object.fromEntries(CHECKLIST.map((c) => [c.id, true]));

let tmp: string;
let depot: Depot;
let docs: Map<string, 'cv' | 'lettre'>;
const offre = (debutPoste: string): Offre => depot.donneesDepot.offres.find((o) => o.poste?.startsWith(debutPoste))!;
const effectif = (id: string) => depot.donnees.offres.find((o) => o.id === id)!;

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-suivi-'));
  cpSync(EXEMPLE, join(tmp, 'depot'), { recursive: true });
  depot = new Depot(join(tmp, 'depot'), join(tmp, 'data'));
  await depot.recharger();
  docs = new Map(depot.donneesDepot.documents.map((d) => [d.id, d.type]));
});

afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('validation des modifications', () => {
  const v = (p: unknown) => () => validerPatch(p, docs);
  it('refuse champs inconnus, statuts inconnus, dates mal formées', () => {
    expect(v({ envoyer: true })).toThrow(/Champ inconnu/);
    expect(v({ statut: 'envoyee' })).toThrow(/Statut inconnu/);
    expect(v({ relance: '20/12/2026' })).toThrow(/AAAA-MM-JJ/);
    expect(v({ relance: '2026-02-30' })).toThrow(/Date invalide/);
    expect(v({ checklist: { inconnu: true } })).toThrow(/checklist/);
    expect(v({ notes: 'x'.repeat(20_001) })).toThrow(/trop longues/);
    expect(v({ rattachement: { type: 'cv', mode: 'document', documentId: 'inexistant' } })).toThrow(/introuvable/);
    expect(v(null)).toThrow(/invalide/);
  });
  it('refuse de rattacher une lettre comme CV', () => {
    const lettre = depot.donneesDepot.documents.find((d) => d.type === 'lettre')!;
    expect(v({ rattachement: { type: 'cv', mode: 'document', documentId: lettre.id } })).toThrow(/introuvable parmi les CV/);
  });
});

describe('statuts et candidature', () => {
  it('le statut du suivi prime sur celui du dépôt, et on peut revenir à celui du dépôt', () => {
    const o = offre('Ingénieur BSP Linux'); // « retenue » dans le dépôt
    expect(o.statutLu).toBe('retenue');
    depot.suivi.appliquer(o, { statut: 'a_postuler' }, docs);
    expect(effectif(o.id).statut).toBe('a_postuler');
    expect(effectif(o.id).statutLu).toBe('retenue');
    depot.suivi.appliquer(o, { statut: null }, docs);
    expect(effectif(o.id).statut).toBe('retenue');
    const h = effectif(o.id).suivi.historique;
    expect(h.map((e) => [e.de, e.vers])).toEqual([
      ['retenue', 'a_postuler'],
      ['a_postuler', 'retenue'],
    ]);
  });

  it('« candidature faite » exige la checklist complète', () => {
    const o = offre('Ingénieur firmware drones');
    expect(() => depot.suivi.appliquer(o, { statut: 'candidature_faite' }, docs)).toThrow(ErreurSuivi);
    depot.suivi.appliquer(o, { checklist: { entreprise: true, relecture: true } }, docs);
    expect(() => depot.suivi.appliquer(o, { statut: 'candidature_faite' }, docs)).toThrow(/checklist/);
    expect(effectif(o.id).statut).toBe('nouvelle');
    // Checklist complétée et statut dans la même requête : accepté, date du jour posée.
    depot.suivi.appliquer(o, { checklist: TOUT_COCHE, statut: 'candidature_faite' }, docs);
    expect(effectif(o.id).statut).toBe('candidature_faite');
    expect(effectif(o.id).suivi.dateCandidature).toBe(aujourdhui());
    // Un seul événement : le changement de statut porte la date d'envoi.
    expect(effectif(o.id).suivi.historique.at(-1)).toMatchObject({ type: 'statut', vers: 'candidature_faite', texte: `envoyée le ${aujourdhui()}` });
  });

  it('une étape après l’envoi (entretien, refus) ne redemande pas la checklist', () => {
    const o = offre('Ingénieur firmware drones');
    depot.suivi.appliquer(o, { statut: 'entretien' }, docs);
    depot.suivi.appliquer(o, { statut: 'candidature_faite' }, docs); // correction
    expect(effectif(o.id).statut).toBe('candidature_faite');
  });

  it('revenir avant l’envoi efface la date de candidature ; une date future est refusée', () => {
    const o = offre('Ingénieur firmware drones');
    expect(() => depot.suivi.appliquer(o, { dateCandidature: '2099-01-01' }, docs)).toThrow(/futur/);
    depot.suivi.appliquer(o, { dateCandidature: '2026-12-01' }, docs);
    expect(effectif(o.id).suivi.dateCandidature).toBe('2026-12-01');
    depot.suivi.appliquer(o, { statut: 'a_postuler' }, docs);
    expect(effectif(o.id).suivi.dateCandidature).toBeNull();
  });

  it('une candidature déjà faite dans le dépôt peut passer en entretien sans checklist', () => {
    const o = offre('Ingénieur logiciel embarqué automobile'); // « candidature faite » dans le dépôt
    depot.suivi.appliquer(o, { statut: 'entretien' }, docs);
    expect(effectif(o.id).statut).toBe('entretien');
    expect(effectif(o.id).suivi.dateCandidature).toBeNull(); // le dépôt ne donne pas la date : rien d'inventé
  });
});

describe('relances, notes, rattachements', () => {
  it('relance prévue puis faite, tracée dans l’historique', () => {
    const o = offre('Ingénieur systèmes embarqués junior');
    depot.suivi.appliquer(o, { relance: '2026-12-20' }, docs);
    expect(effectif(o.id).suivi.relance).toBe('2026-12-20');
    depot.suivi.appliquer(o, { relanceFaite: true }, docs);
    const s = effectif(o.id).suivi;
    expect(s.relance).toBeNull();
    expect(s.historique.map((e) => e.type)).toEqual(['relance_prevue', 'relance_faite']);
  });

  it('notes enregistrées telles quelles ; une modification identique n’écrit rien', () => {
    const o = offre('Ingénieur systèmes embarqués junior');
    depot.suivi.appliquer(o, { notes: 'Contact : RH, appel le 15.\n**Important**' }, docs);
    const v = depot.suivi.version;
    depot.suivi.appliquer(o, { notes: 'Contact : RH, appel le 15.\n**Important**' }, docs);
    expect(depot.suivi.version).toBe(v);
    expect(effectif(o.id).suivi.notes).toBe('Contact : RH, appel le 15.\n**Important**');
  });

  it('rattachement manuel, détachement, retour à l’automatique ; documents non rattachés recalculés', () => {
    const o = offre('Développeur C++ simulation'); // aucun document
    const globex = depot.donneesDepot.documents.find((d) => d.nom.includes('globex'))!;
    expect(depot.donnees.documentsNonRattaches).toContain(globex.id);
    depot.suivi.appliquer(o, { rattachement: { type: 'lettre', mode: 'document', documentId: globex.id } }, docs);
    expect(effectif(o.id).lettre).toEqual({ documentId: globex.id, score: 1, confiance: 'manuel' });
    expect(depot.donnees.documentsNonRattaches).not.toContain(globex.id);

    const rt = offre('Ingénieur logiciel temps réel');
    const cvAuto = rt.cv!.documentId;
    depot.suivi.appliquer(rt, { rattachement: { type: 'cv', mode: 'aucun' } }, docs);
    expect(effectif(rt.id).cv).toBeNull();
    expect(depot.donnees.documentsNonRattaches).toContain(cvAuto);
    depot.suivi.appliquer(rt, { rattachement: { type: 'cv', mode: 'auto' } }, docs);
    expect(effectif(rt.id).cv?.documentId).toBe(cvAuto);
  });
});

describe('fichier suivi.json', () => {
  const chemin = () => join(tmp, 'data', 'suivi.json');

  it('écrit un JSON lisible, avec une sauvegarde du jour', () => {
    const contenu = JSON.parse(readFileSync(chemin(), 'utf8'));
    expect(contenu.version).toBe(1);
    expect(Object.keys(contenu.offres).length).toBeGreaterThan(2);
    expect(readdirSync(join(tmp, 'data', 'sauvegardes'))).toEqual([`suivi-${aujourdhui()}.json`]);
    expect(readdirSync(join(tmp, 'data')).some((f) => f.endsWith('.tmp'))).toBe(false);
  });

  it('relit une modification faite à la main', () => {
    const contenu = JSON.parse(readFileSync(chemin(), 'utf8'));
    const o = offre('Ingénieur BSP Linux');
    contenu.offres[o.id] = { statut: 'offre', notes: 'modifié à la main' };
    writeFileSync(chemin(), JSON.stringify(contenu));
    expect(effectif(o.id).statut).toBe('offre');
  });

  it('fichier illisible : lecture seule, rien n’est écrasé, erreur affichée', () => {
    const casse = '{ "offres": { pas du json';
    writeFileSync(chemin(), casse);
    const o = offre('Ingénieur BSP Linux');
    expect(depot.donnees.etatSuivi.lectureSeule).toBe(true);
    expect(depot.donnees.avertissements[0].message).toMatch(/suivi.json illisible/);
    expect(() => depot.suivi.appliquer(o, { notes: 'x' }, docs)).toThrow(expect.objectContaining({ code: 423 }));
    expect(readFileSync(chemin(), 'utf8')).toBe(casse);
  });

  it('un champ abîmé n’emporte pas le reste ; une offre disparue garde son suivi', () => {
    const o = offre('Ingénieur BSP Linux');
    writeFileSync(
      chemin(),
      JSON.stringify({ version: 1, offres: { [o.id]: { statut: 'inconnu', relance: 'demain', notes: 'gardée' }, 'id-disparu': { notes: 'ancienne offre' } } }),
    );
    const e = effectif(o.id);
    expect(e.statut).toBe('retenue');
    expect(e.suivi).toMatchObject({ statut: null, relance: null, notes: 'gardée' });
    expect(depot.donnees.avertissements.some((a) => /absente\(s\) du dépôt.*id-disparu/.test(a.message))).toBe(true);
    expect(new Suivi(join(tmp, 'data')).ids()).toContain('id-disparu');
  });
});

describe('API du suivi', () => {
  let app: FastifyInstance;
  let cookie: string;
  beforeEach(async () => {
    rmSync(join(tmp, 'data', 'suivi.json'), { force: true });
    if (app) return;
    const config = lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: join(tmp, 'data'), OPENPISTON_WEB_DIR: join(tmp, 'web') });
    app = creerApp(config, depot);
    await app.ready();
    const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
    cookie = `openpiston_session=${r.cookies[0].value}`;
  });
  afterAll(async () => app?.close());

  it('exige la session et refuse une autre origine', async () => {
    const o = offre('Ingénieur BSP Linux');
    expect((await app.inject({ method: 'PATCH', url: `/api/suivi/${o.id}`, payload: { notes: 'x' } })).statusCode).toBe(401);
    const r = await app.inject({ method: 'PATCH', url: `/api/suivi/${o.id}`, payload: { notes: 'x' }, headers: { cookie, origin: 'http://ailleurs.example' } });
    expect(r.statusCode).toBe(403);
  });

  it('modifie, renvoie l’offre fusionnée, incrémente la version du suivi', async () => {
    const o = offre('Ingénieur BSP Linux');
    const v = (await app.inject({ url: '/api/meta', headers: { cookie } })).json().versionSuivi;
    const r = await app.inject({ method: 'PATCH', url: `/api/suivi/${o.id}`, payload: { statut: 'a_postuler', relance: '2026-12-24' }, headers: { cookie } });
    expect(r.statusCode).toBe(200);
    expect(r.json().offre).toMatchObject({ id: o.id, statut: 'a_postuler', statutLu: 'retenue', suivi: { relance: '2026-12-24' } });
    expect((await app.inject({ url: '/api/meta', headers: { cookie } })).json().versionSuivi).toBeGreaterThan(v);
    const donnees = (await app.inject({ url: '/api/donnees', headers: { cookie } })).json();
    expect(donnees.offres.find((x: Offre) => x.id === o.id).statut).toBe('a_postuler');
  });

  it('codes d’erreur : 400 invalide, 404 offre inconnue, 409 checklist incomplète', async () => {
    const o = offre('Ingénieur BSP Linux');
    expect((await app.inject({ method: 'PATCH', url: `/api/suivi/${o.id}`, payload: { statut: 'x' }, headers: { cookie } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'PATCH', url: '/api/suivi/inconnue', payload: { notes: 'x' }, headers: { cookie } })).statusCode).toBe(404);
    const r = await app.inject({ method: 'PATCH', url: `/api/suivi/${o.id}`, payload: { statut: 'candidature_faite' }, headers: { cookie } });
    expect(r.statusCode).toBe(409);
    expect(r.json().erreur).toMatch(/checklist/);
  });

  it('exporte le suivi en JSON ; le dépôt n’est jamais modifié', async () => {
    const avant = readFileSync(join(tmp, 'depot', 'offres', 'envoyees.md'), 'utf8');
    const o = offre('Ingénieur BSP Linux');
    await app.inject({ method: 'PATCH', url: `/api/suivi/${o.id}`, payload: { notes: 'exportée' }, headers: { cookie } });
    const r = await app.inject({ url: '/api/suivi/export', headers: { cookie } });
    expect(r.headers['content-disposition']).toMatch(/attachment; filename="suivi-/);
    expect(r.json().offres[o.id].notes).toBe('exportée');
    expect(readFileSync(join(tmp, 'depot', 'offres', 'envoyees.md'), 'utf8')).toBe(avant);
    expect(existsSync(join(tmp, 'depot', 'suivi.json'))).toBe(false);
  });

  it('valide et persiste les contacts liés à un entretien (contactIds)', async () => {
    const o = offre('Ingénieur BSP Linux');
    const bad = await app.inject({
      method: 'PATCH',
      url: `/api/suivi/${o.id}`,
      payload: {
        entretien: {
          action: 'enregistrer',
          entretien: { date: '2026-12-20', heure: '14:00', type: 'visio', lieu: 'https://visio.example', interlocuteurs: '', contactIds: ['mauvais'], preparation: '', compteRendu: '' },
        },
      },
      headers: { cookie },
    });
    expect(bad.statusCode).toBe(400);

    const ok = await app.inject({
      method: 'PATCH',
      url: `/api/suivi/${o.id}`,
      payload: {
        entretien: {
          action: 'enregistrer',
          entretien: {
            date: '2026-12-20',
            heure: '14:00',
            type: 'visio',
            lieu: 'https://visio.example',
            interlocuteurs: 'Alex',
            contactIds: ['c-0123456789', 'c-0123456789', 'c-abcdef0123'],
            preparation: '',
            compteRendu: '',
          },
        },
      },
      headers: { cookie },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().offre.suivi.entretiens[0].contactIds).toEqual(['c-0123456789', 'c-abcdef0123']);
  });

  it('valide, persiste et nettoie le motif de clôture (refus / ghosting)', async () => {
    const o = offre('Ingénieur BSP Linux');
    const bad = await app.inject({
      method: 'PATCH',
      url: `/api/suivi/${o.id}`,
      payload: { statut: 'refus', motifCloture: 'invente' },
      headers: { cookie },
    });
    expect(bad.statusCode).toBe(400);

    const clos = await app.inject({
      method: 'PATCH',
      url: `/api/suivi/${o.id}`,
      payload: { statut: 'refus', motifCloture: 'sans_reponse', detailCloture: '  Aucune nouvelle après 3 semaines  ' },
      headers: { cookie },
    });
    expect(clos.statusCode).toBe(200);
    expect(clos.json().offre.suivi.motifCloture).toBe('sans_reponse');
    expect(clos.json().offre.suivi.detailCloture).toBe('Aucune nouvelle après 3 semaines');
    expect(clos.json().offre.suivi.historique.at(-1)?.texte).toMatch(/sans réponse/i);

    // Repasser en entretien efface le motif de clôture.
    const reouvert = await app.inject({
      method: 'PATCH',
      url: `/api/suivi/${o.id}`,
      payload: { statut: 'entretien' },
      headers: { cookie },
    });
    expect(reouvert.statusCode).toBe(200);
    expect(reouvert.json().offre.suivi.motifCloture).toBeUndefined();
    expect(reouvert.json().offre.suivi.detailCloture).toBeUndefined();
  });
});
