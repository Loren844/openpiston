// v4 : offres ajoutées à la main, entretiens, agenda .ics.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { suiviVide, type Offre } from '../../shared/types.ts';
import { echapperIcs, genererIcs, plierIcs } from '../agenda.ts';
import { controler, datesEcrites, nombrePages, texteDuTex, type SourceControles } from '../controles.ts';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { validerChamps } from '../manuelles.ts';
import { validerPatch } from '../suivi.ts';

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
const offre = (id: string) => depot.donnees.offres.find((o) => o.id === id)!;

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-v4-'));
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

describe('offres ajoutées à la main', () => {
  it('valide les champs : poste et entreprise obligatoires, lien http(s), date AAAA-MM-JJ', () => {
    expect(validerChamps({ poste: ' Ingé firmware ', entreprise: 'Acme', url: 'acme.example.com/jobs/1', publiee: '' })).toMatchObject({
      poste: 'Ingé firmware',
      url: 'https://acme.example.com/jobs/1',
      publiee: null,
      lieu: null,
    });
    expect(() => validerChamps({ entreprise: 'Acme' })).toThrow(/Poste obligatoire/);
    expect(() => validerChamps({ poste: 'x', entreprise: 'y', url: 'javascript:alert(1)' })).toThrow(/Lien/);
    expect(() => validerChamps({ poste: 'x', entreprise: 'y', publiee: '12/12/2026' })).toThrow(/AAAA-MM-JJ/);
    expect(() => validerChamps({ poste: 'x', entreprise: 'y', id: 'm-0000000000' })).toThrow(/Champ inconnu/);
  });

  it('ajoute une offre, suivie et analysée comme celles du dépôt, sans toucher au dépôt', async () => {
    const avant = readFileSync(join(tmp, 'depot', 'offres', 'envoyees.md'), 'utf8');
    expect((await api('PUT', '/api/entreprises', { grandsGroupes: [{ nom: 'Orbitane' }], ciblesPrioritaires: [] })).code).toBe(200);
    const r = await api<{ offre: Offre }>('POST', '/api/offres', {
      poste: 'Ingénieur firmware',
      entreprise: 'Orbitane',
      lieu: 'Vélizy (78)',
      contrat: 'CDI',
      origine: 'Salon',
      texteAnnonce: 'Poste junior. Salaire : 42 k€ brut annuel. Expérience : débutant accepté.',
    });
    expect(r.code).toBe(200);
    const o = r.corps.offre;
    expect(o).toMatchObject({ provenance: 'manuelle', statut: 'retenue', ville: 'Vélizy', manuelle: { origine: 'Salon' } });
    expect(o.id).toMatch(/^m-[0-9a-f]{10}$/);
    expect(o.classification.type).toBe('grand_groupe');
    expect(o.salaire.texte).toMatch(/42 k€/);
    expect(readFileSync(join(tmp, 'depot', 'offres', 'envoyees.md'), 'utf8')).toBe(avant);
    expect(JSON.parse(readFileSync(join(tmp, 'data', 'offres.json'), 'utf8')).offres).toHaveLength(1);
    // Suivi comme une autre offre.
    const s = await api('PATCH', `/api/suivi/${o.id}`, { statut: 'a_postuler', notes: 'Vue au salon' });
    expect(s.code).toBe(200);
    expect(offre(o.id).suivi.notes).toBe('Vue au salon');
  });

  it('modifie et supprime ; le suivi part avec l’offre', async () => {
    const id = depot.manuelles.offres[0].id;
    const m = await api<{ offre: Offre }>('PUT', `/api/offres/${id}`, { poste: 'Ingénieur firmware senior', entreprise: 'Orbitane', url: 'https://orbitane.example.com/o/1' });
    expect(m.code).toBe(200);
    expect(m.corps.offre).toMatchObject({ poste: 'Ingénieur firmware senior', lieu: null, sources: [{ origine: 'saisie', url: 'https://orbitane.example.com/o/1' }] });
    expect((await api('PUT', '/api/offres/m-0000000000', { poste: 'x', entreprise: 'y' })).code).toBe(404);
    // Une offre du dépôt ne se supprime pas ici.
    const duDepot = depot.donnees.offres.find((o) => o.provenance === 'envoyee')!;
    expect((await api('DELETE', `/api/offres/${duDepot.id}`)).code).toBe(404);
    expect((await api('DELETE', `/api/offres/${id}`)).code).toBe(200);
    expect(depot.donnees.offres.some((o) => o.id === id)).toBe(false);
    expect(depot.suivi.ids()).not.toContain(id);
  });

  it('signale une offre ajoutée qui existe déjà dans le dépôt (même lien)', async () => {
    const r = await api<{ offre: Offre }>('POST', '/api/offres', { poste: 'Doublon', entreprise: 'Aérolys', url: 'https://www.linkedin.com/jobs/view/9000000009?trk=x' });
    expect(depot.donnees.avertissements.some((a) => a.fichier === 'offres.json' && /même lien/.test(a.message))).toBe(true);
    await api('DELETE', `/api/offres/${r.corps.offre.id}`);
  });

  it('fichier illisible : masqué, rien n’est écrasé, erreur affichée', async () => {
    writeFileSync(join(tmp, 'data', 'offres.json'), '{ cassé');
    depot.relireManuelles();
    expect((await api('POST', '/api/offres', { poste: 'x', entreprise: 'y' })).code).toBe(423);
    expect(readFileSync(join(tmp, 'data', 'offres.json'), 'utf8')).toBe('{ cassé');
    expect(depot.donnees.avertissements[0]).toMatchObject({ fichier: 'offres.json' });
    rmSync(join(tmp, 'data', 'offres.json'));
    depot.relireManuelles();
  });
});

describe('entretiens', () => {
  const docs = () => new Map(depot.donneesDepot.documents.map((d) => [d.id, d.type] as const));
  const ENT = { date: '2026-12-15', heure: '14:30', type: 'visio', lieu: 'https://visio.example/abc', interlocuteurs: 'Mme Exemple (RH)', preparation: '- Projet CHIP-8', compteRendu: '' };

  it('valide date, heure et type', () => {
    const v = (e: unknown) => () => validerPatch({ entretien: { action: 'enregistrer', entretien: e } }, docs());
    expect(v({ ...ENT, date: '15/12/2026' })).toThrow(/AAAA-MM-JJ/);
    expect(v({ ...ENT, heure: '25:00' })).toThrow(/HH:MM/);
    expect(v({ ...ENT, type: 'dejeuner' })).toThrow(/Type/);
    expect(v({ ...ENT, interlocuteurs: 'x'.repeat(301) })).toThrow(/trop long/);
    expect(() => validerPatch({ entretien: { action: 'supprimer', id: '../x' } }, docs())).toThrow(/invalide/);
  });

  it('ajouter après une candidature envoyée passe le statut à « entretien » ; modifier, supprimer', async () => {
    const o = depot.donneesDepot.offres.find((x) => x.statutLu === 'candidature_faite')!;
    const r = await api<{ offre: Offre }>('PATCH', `/api/suivi/${o.id}`, { entretien: { action: 'enregistrer', entretien: ENT } });
    expect(r.code).toBe(200);
    const e = r.corps.offre.suivi.entretiens[0];
    expect(e).toMatchObject({ ...ENT });
    expect(e.id).toMatch(/^e-[0-9a-f]{8}$/);
    expect(r.corps.offre.statut).toBe('entretien');
    expect(r.corps.offre.suivi.historique.map((h) => h.texte ?? `${h.de} → ${h.vers}`)).toEqual(['entretien (visio) prévu le 2026-12-15 à 14:30', 'candidature_faite → entretien']);
    // Un deuxième entretien, plus tôt : la liste reste triée.
    const r2 = await api<{ offre: Offre }>('PATCH', `/api/suivi/${o.id}`, { entretien: { action: 'enregistrer', entretien: { ...ENT, date: '2026-12-10', heure: null, type: 'telephone' } } });
    expect(r2.corps.offre.suivi.entretiens.map((x) => x.date)).toEqual(['2026-12-10', '2026-12-15']);
    // Compte rendu ajouté ; une modification identique n'ajoute rien à l'historique.
    const avecCr = { ...ENT, id: e.id, compteRendu: 'Bien passé.' };
    const r3 = await api<{ offre: Offre }>('PATCH', `/api/suivi/${o.id}`, { entretien: { action: 'enregistrer', entretien: avecCr } });
    expect(r3.corps.offre.suivi.entretiens[1].compteRendu).toBe('Bien passé.');
    const n = r3.corps.offre.suivi.historique.length;
    const r4 = await api<{ offre: Offre }>('PATCH', `/api/suivi/${o.id}`, { entretien: { action: 'enregistrer', entretien: avecCr } });
    expect(r4.corps.offre.suivi.historique).toHaveLength(n);
    expect((await api('PATCH', `/api/suivi/${o.id}`, { entretien: { action: 'enregistrer', entretien: { ...ENT, id: 'e-00000000' } } })).code).toBe(404);
    const r5 = await api<{ offre: Offre }>('PATCH', `/api/suivi/${o.id}`, { entretien: { action: 'supprimer', id: e.id } });
    expect(r5.corps.offre.suivi.entretiens).toHaveLength(1);
    expect(r5.corps.offre.suivi.historique.at(-1)?.texte).toBe('entretien du 2026-12-15 à 14:30 supprimé');
  });

  it('avant l’envoi, un entretien ne change pas le statut (rien n’est deviné)', async () => {
    const o = depot.donneesDepot.offres.find((x) => x.statutLu === 'retenue')!;
    const r = await api<{ offre: Offre }>('PATCH', `/api/suivi/${o.id}`, { entretien: { action: 'enregistrer', entretien: ENT } });
    expect(r.corps.offre.statut).toBe('retenue');
    expect(r.corps.offre.suivi.dateCandidature).toBeNull();
  });

  it('un entretien abîmé dans suivi.json est ignoré, les autres sont gardés', () => {
    const o = depot.donneesDepot.offres.find((x) => x.statutLu === 'retenue')!;
    const brut = JSON.parse(readFileSync(join(tmp, 'data', 'suivi.json'), 'utf8'));
    brut.offres[o.id].entretiens.push({ id: 'e-12345678', date: 'demain', type: 'visio' });
    writeFileSync(join(tmp, 'data', 'suivi.json'), JSON.stringify(brut));
    expect(offre(o.id).suivi.entretiens).toHaveLength(1);
    expect(depot.suivi.erreur).toBeNull();
  });
});

describe('agenda .ics', () => {
  it('échappe et plie les lignes selon la RFC 5545', () => {
    expect(echapperIcs('a, b; c\\d\ne')).toBe('a\\, b\\; c\\\\d\\ne');
    const longue = `SUMMARY:${'é'.repeat(60)}`;
    const pliee = plierIcs(longue);
    expect(pliee.split('\r\n ').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(pliee.replace(/\r\n /g, '')).toBe(longue);
  });

  it('exporte entretiens et relances à venir, avec des identifiants stables', () => {
    const base = { ...depot.donnees.offres[0], poste: 'Ingé, firmware', entreprise: 'Acme' } as Offre;
    const o: Offre = {
      ...base,
      suivi: {
        ...suiviVide(),
        relance: '2026-12-20',
        entretiens: [
          { id: 'e-00000001', date: '2026-12-15', heure: '09:05', type: 'technique', lieu: 'Paris; 13e', interlocuteurs: 'M. X', preparation: '', compteRendu: '' },
          { id: 'e-00000002', date: '2026-12-16', heure: null, type: 'rh', lieu: '', interlocuteurs: '', preparation: '', compteRendu: '' },
          { id: 'e-00000003', date: '2026-10-01', heure: null, type: 'rh', lieu: '', interlocuteurs: '', preparation: '', compteRendu: '' },
        ],
      },
    };
    const ecartee: Offre = { ...base, id: 'offre-ecartee', statut: 'ecartee', suivi: { ...suiviVide(), relance: '2026-12-22' } };
    const ics = genererIcs([o, ecartee], '2026-11-09', new Date('2026-12-09T10:00:00Z'));
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain(`UID:${o.id}.e-00000001@openpiston`);
    expect(ics).toContain('DTSTART:20261215T090500\r\nDURATION:PT1H');
    expect(ics).toContain('LOCATION:Paris\\; 13e');
    expect(ics).toContain('SUMMARY:Entretien technique — Ingé\\, firmware — Acme');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261216\r\nDTEND;VALUE=DATE:20261217');
    expect(ics).toContain(`UID:${o.id}.relance@openpiston`);
    expect(ics).not.toContain('e-00000003'); // trop ancien
    expect(ics).not.toContain('offre-ecartee.relance'); // offre écartée
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  });

  it('se télécharge depuis l’API', async () => {
    const r = await api('GET', '/api/agenda.ics');
    expect(r.code).toBe(200);
    expect(r.r.headers['content-type']).toMatch(/text\/calendar/);
    expect(r.r.headers['content-disposition']).toMatch(/attachment; filename="openpiston-agenda-/);
    expect(r.r.body).toContain('Entretien visio');
    expect(existsSync(join(tmp, 'depot', 'agenda.ics'))).toBe(false);
  });
});


describe('contrôles avant envoi', () => {
  const PROFIL = '# P\n## Identité et contact\n- E-mail : camille@exemple.fr. Téléphone : 06 11 22 33 44.\n## Expériences\n- Stage chez Brisebois Électronique.';
  const doc = (id: string, type: 'cv' | 'lettre', tex = true) => ({ id, type, nom: id, dossier: type === 'cv' ? 'cv' : 'lettres', tex: tex ? `${id}.tex` : null, pdf: `${id}.pdf`, autres: [], date: null, jetons: [] }) as const;
  const LETTRE_OK = '\\documentclass{letter}\\begin{document}Paris, le 5 décembre 2026\\\\Madame, Monsieur, je souhaite rejoindre Orbitane Avionique.\\end{document}';
  const CV_OK = '\\documentclass{article}\\begin{document}Camille — camille@exemple.fr — 06.11.22.33.44 % commentaire XXX\\end{document}';
  const PDF_1 = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Pages /Count 1 >> endobj 2 0 obj << /Type /Page >> endobj');
  const source = (fichiers: Record<string, string | Buffer>, dates: Record<string, string> = {}): SourceControles => ({
    lireTexte: (c) => (typeof fichiers[c] === 'string' ? (fichiers[c] as string) : null),
    lireBinaire: (c) => (fichiers[c] instanceof Buffer ? (fichiers[c] as Buffer) : null),
    dateFichier: async (c) => dates[c] ?? '2026-12-01T10:00:00Z',
  });
  const base = { ...({} as Offre), id: 'o', entreprise: 'Orbitane Avionique', cv: { documentId: 'cv', score: 1, confiance: 'auto' }, lettre: { documentId: 'l', score: 1, confiance: 'auto' } } as Offre;
  const docs = [doc('cv', 'cv'), doc('l', 'lettre')];
  const lancer = (f: Record<string, string | Buffer>, autres: string[] = [], dates: Record<string, string> = {}, o: Offre = base) =>
    controler(o, docs as never, autres, PROFIL, source(f, dates), '2026-12-09');

  it('tout va bien : uniquement des contrôles passés', async () => {
    const r = await lancer({ 'cv.tex': CV_OK, 'l.tex': LETTRE_OK, 'cv.pdf': PDF_1, 'l.pdf': PDF_1 }, ['Avelor', 'Brisebois Électronique']);
    expect(r.filter((c) => c.niveau !== 'ok')).toEqual([]);
    expect(r.map((c) => c.message)).toContain('La lettre cite « Orbitane Avionique ».');
  });

  it('lettre d’une autre candidature, entreprise absente, texte à compléter, date ancienne', async () => {
    const lettre = '\\begin{document}Paris, le 2 novembre 2026. Je souhaite rejoindre Avelor pour [Poste]. \\end{document}';
    const r = await lancer({ 'cv.tex': CV_OK, 'l.tex': lettre, 'cv.pdf': PDF_1, 'l.pdf': PDF_1 }, ['Avelor', 'Brisebois Électronique']);
    const m = r.map((c) => `${c.niveau}: ${c.message}`);
    expect(m).toContain('erreur: La lettre cite « Avelor », entreprise d’une autre de vos offres : reste d’une autre candidature ?');
    expect(m).toContain('attention: La lettre ne cite pas « Orbitane Avionique ».');
    expect(m.some((x) => /^erreur: Texte à compléter dans la lettre : \[Poste\]/.test(x))).toBe(true);
    expect(m).toContain('attention: La lettre est datée du 02/11/2026 : mettez la date du jour.');
    // Une expérience de profil.md (Brisebois) n'est pas une autre candidature.
    expect(m.join(' ')).not.toContain('Brisebois');
    expect(r[0].niveau).toBe('erreur');
  });

  it('PDF plus ancien que le .tex, CV de deux pages, coordonnées absentes, commentaires ignorés', async () => {
    const pdf2 = Buffer.from('%PDF-1.4\n<< /Type /Page >> << /Type /Page >> << /Type /Pages >>');
    const cv = '\\begin{document}Camille — autre@exemple.fr\\end{document}';
    const r = await lancer({ 'cv.tex': cv, 'l.tex': LETTRE_OK, 'cv.pdf': pdf2, 'l.pdf': PDF_1 }, [], { 'cv.tex': '2026-12-08T10:00:00Z', 'cv.pdf': '2026-12-01T10:00:00Z' });
    const m = r.map((c) => c.message);
    expect(m).toContain('Le .tex du CV a été modifié après son PDF : le PDF n’est peut-être pas à jour. Recompilez-le dans l’éditeur.');
    expect(m).toContain('Le CV fait 2 pages.');
    expect(m).toContain('Aucune adresse e-mail de profil.md n’apparaît sur le CV : coordonnées à jour ?');
    expect(m).toContain('Le téléphone de profil.md n’apparaît pas sur le CV.');
    expect(m.join(' ')).not.toContain('XXX');
  });

  it('sans CV : erreur ; sans lettre : simple information', async () => {
    const r = await lancer({}, [], {}, { ...base, cv: null, lettre: null });
    expect(r.map((c) => c.niveau)).toEqual(['erreur', 'info']);
  });

  it('compte les pages d’un vrai PDF compressé (ObjStm)', () => {
    const pdf = readFileSync(join(EXEMPLE, 'cv', 'cv-fr-2026-10.pdf'));
    expect(nombrePages(pdf)).toBe(1);
  });

  it('lit les dates écrites et le texte d’un .tex', () => {
    expect(datesEcrites('Paris, le 1er décembre 2026 et le 15 Août 2027')).toEqual(['2026-12-01', '2027-08-15']);
    expect(texteDuTex('Bonjour % caché\n\\textbf{Orbitane} 50\\% \\\\ fin').replace(/\s+/g, ' ').trim()).toBe('Bonjour Orbitane 50% fin');
  });

  it('API : contrôles d’une offre de l’exemple', async () => {
    const o = depot.donnees.offres.find((x) => x.cv && x.lettre)!;
    const r = await api<{ controles: { niveau: string; message: string }[] }>('GET', `/api/offres/${o.id}/controles`);
    expect(r.code).toBe(200);
    expect(r.corps.controles.length).toBeGreaterThan(2);
    expect((await api('GET', '/api/offres/inconnue/controles')).code).toBe(404);
  });
});
