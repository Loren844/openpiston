// Page Profil : coordonnées lues dans profil.md, liens ajoutés à la main (/data/infos.json), CV de base.
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { decrire, validerLiens, validerUrlCv } from '../infos.ts';
import { ajouterContact, extraireInfos, remplacerContact } from '../parse/contacts.ts';
import type { ProfilComplet } from '../../shared/types.ts';

const PROFIL = `# Profil de Sam Fictif

## Identité et contact
- Sam Fictif. Basé à Lyon.
- E-mail perso : sam.fictif@example.com ✅ (README GitHub). E-mail du CV : contact@sam-fictif.fr ✅.
- Téléphone : 06 12 34 56 78.
- LinkedIn : linkedin.com/in/sam-fictif ✅ lu le 7 déc. 2026 (audit : \`linkedin/audit-2026-12-07.md\`). GitHub : github.com/samfictif ✅.
- Site : sam-fictif.fr ✅ (portfolio).

## Sources de veille
- https://www.welcometothejungle.com/fr/jobs, https://fr.indeed.com
`;

describe('coordonnées de profil.md', () => {
  it('lit e-mails, téléphone, LinkedIn, GitHub et site de la section de contact seulement', () => {
    const infos = extraireInfos(PROFIL);
    expect(infos.map((i) => [i.type, i.valeur])).toEqual([
      ['email', 'sam.fictif@example.com'],
      ['email', 'contact@sam-fictif.fr'],
      ['telephone', '06 12 34 56 78'],
      ['linkedin', 'linkedin.com/in/sam-fictif'],
      ['github', 'github.com/samfictif'],
      ['site', 'sam-fictif.fr'],
    ]);
    expect(infos.find((i) => i.type === 'linkedin')?.url).toBe('https://linkedin.com/in/sam-fictif');
    expect(infos.find((i) => i.type === 'telephone')?.url).toBe('tel:0612345678');
    expect(infos.every((i) => i.origine === 'profil')).toBe(true);
  });

  it('sans section de contact : seulement e-mails et profils, pas les sites cités', () => {
    const infos = extraireInfos('# Profil\nVoir github.com/samfictif et https://fr.indeed.com/emplois. Mail : a@b.fr');
    expect(infos.map((i) => i.type)).toEqual(['email', 'github']);
  });

  it('ne trouve rien quand il n’y a rien', () => {
    expect(extraireInfos('# Profil\nRien ici.')).toEqual([]);
  });

  it('lit aussi les lignes « Libellé : valeur » de la section de contact, sans les marques ✅', () => {
    const md = '## Contact\n- Sam Fictif, Lyon.\n- Langues : français, anglais C1 ✅ (CV).\n- **Permis** : B\n\n## Objectif\n- Contrat : CDI.';
    expect(extraireInfos(md).map((i) => [i.type, i.libelle, i.valeur, i.brut])).toEqual([
      ['autre', 'Langues', 'français, anglais C1', 'français, anglais C1'],
      ['autre', 'Permis', 'B', 'B'],
    ]);
    expect(remplacerContact(md, 'français, anglais C1', 'français, anglais C2')).toContain('- Langues : français, anglais C2 ✅ (CV).');
  });

  it('garde le texte exact de chaque coordonnée', () => {
    const md = '## Contact\n- Site : https://sam-fictif.fr/cv. GitHub : github.com/samfictif ✅.';
    expect(extraireInfos(md).map((i) => i.brut)).toEqual(['https://sam-fictif.fr/cv', 'github.com/samfictif']);
  });
});

describe('modifier les coordonnées de profil.md', () => {
  it('remplace le texte exact dans la section de contact seulement, en mot entier', () => {
    const md = PROFIL + '\n## Notes\n- Ancien site : sam-fictif.fr\n';
    const res = remplacerContact(md, 'sam-fictif.fr', 'sam.dev');
    // « contact@sam-fictif.fr » (dans une adresse) et la section Notes ne changent pas.
    expect(res).toContain('E-mail du CV : contact@sam-fictif.fr ✅.');
    expect(res).toContain('- Site : sam.dev ✅ (portfolio).');
    expect(res).toContain('- Ancien site : sam-fictif.fr\n');
    expect(res.length).toBe(md.length - 'sam-fictif.fr'.length + 'sam.dev'.length);
  });

  it('refuse une valeur présente plusieurs fois dans la section de contact', () => {
    const md = '## Contact\n- Permis : B\n- Catégorie : B\n';
    expect(() => remplacerContact(md, 'B', 'C')).toThrow(/2 fois/);
  });

  it('remplace un e-mail suivi d’un point et garde le reste de la ligne', () => {
    const res = remplacerContact(PROFIL, 'contact@sam-fictif.fr', 'cv@sam.dev');
    expect(res).toContain('E-mail du CV : cv@sam.dev ✅.');
  });

  it('refuse une valeur absente, vide ou sur plusieurs lignes', () => {
    expect(() => remplacerContact(PROFIL, 'absent@x.fr', 'a@b.fr')).toThrow(/plus dans/);
    expect(() => remplacerContact(PROFIL, 'sam-fictif.fr', '  ')).toThrow(/obligatoire/);
    expect(() => remplacerContact(PROFIL, 'sam-fictif.fr', 'a\n# Titre')).toThrow(/une seule ligne/);
    expect(() => remplacerContact(PROFIL, 'sam-fictif.fr', 'javascript:alert(1)')).toThrow(/refusée/);
  });

  it('ajoute une ligne à la fin de la section de contact', () => {
    const res = ajouterContact(PROFIL, 'Permis', 'Permis B');
    expect(res).toContain('- Site : sam-fictif.fr ✅ (portfolio).\n- Permis : Permis B\n\n## Sources de veille');
    expect(ajouterContact('# P\n## Contact\nMail : a@b.fr', 'Tél', '06 00 00 00 00')).toBe('# P\n## Contact\nMail : a@b.fr\n\n- Tél : 06 00 00 00 00\n');
    expect(() => ajouterContact('# Profil\nRien.', 'a', 'b')).toThrow(/section/);
  });
});

describe('lien vers un CV', () => {
  it('n’accepte que http(s), sans identifiants', () => {
    expect(validerUrlCv('moi.fr/cv.pdf')).toBe('https://moi.fr/cv.pdf');
    expect(validerUrlCv('https://drive.example.com/file/d/abc/view?usp=sharing')).toBe('https://drive.example.com/file/d/abc/view?usp=sharing');
    for (const v of ['javascript:alert(1)', 'file:///etc/passwd', 'ftp://moi.fr/cv.pdf', 'https://moi:secret@moi.fr/cv.pdf', 'localhost', 'https://a b.fr', '']) {
      expect(() => validerUrlCv(v), v).toThrow();
    }
  });
});

describe('liens ajoutés à la main', () => {
  it('reconnaît le type de chaque valeur', () => {
    expect(decrire({ libelle: 'Portfolio', valeur: 'mon-site.dev/projets' })).toMatchObject({ type: 'site', url: 'https://mon-site.dev/projets' });
    expect(decrire({ libelle: 'Pro', valeur: 'moi@exemple.fr' })).toMatchObject({ type: 'email', url: 'mailto:moi@exemple.fr' });
    expect(decrire({ libelle: 'Tél', valeur: '+33 6 00 00 00 00' })).toMatchObject({ type: 'telephone', url: 'tel:+33600000000' });
    expect(decrire({ libelle: 'Permis', valeur: 'Permis B' })).toMatchObject({ type: 'autre', url: null });
  });
  it('refuse les entrées invalides et les adresses javascript:', () => {
    expect(() => validerLiens({ liens: [{ libelle: 'x', valeur: 'javascript:alert(1)' }] })).toThrow(/refusée/);
    expect(() => validerLiens({ liens: [{ libelle: '', valeur: 'a' }] })).toThrow(/obligatoires/);
    expect(() => validerLiens({ liens: 'non' })).toThrow();
    expect(() => validerLiens({ liens: Array.from({ length: 31 }, () => ({ libelle: 'a', valeur: 'b' })) })).toThrow(/30/);
  });
});

describe('API du profil', () => {
  let tmp: string;
  let app: FastifyInstance;
  let cookie: string;
  beforeAll(async () => {
    tmp = mkdtempSync(join(tmpdir(), 'openpiston-profil-'));
    cpSync(join(import.meta.dirname, '..', '..', 'exemple', 'depot'), join(tmp, 'depot'), { recursive: true });
    const depot = new Depot(join(tmp, 'depot'), join(tmp, 'data'));
    await depot.recharger();
    const MDP = 'mot-de-passe-de-test';
    app = creerApp(lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: join(tmp, 'data'), OPENPISTON_WEB_DIR: join(tmp, 'web') }), depot);
    await app.ready();
    const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
    cookie = `openpiston_session=${r.cookies[0].value}`;
  });
  afterAll(async () => {
    await app.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  it('renvoie le profil, les coordonnées et le CV de base', async () => {
    const r = (await app.inject({ url: '/api/profil', headers: { cookie } })).json();
    expect(r.markdown).toMatch(/Camille Exemple/);
    expect(r.infos.map((i: { type: string }) => i.type)).toEqual(['email', 'telephone', 'linkedin', 'github', 'site']);
    expect(r.cvBase).toMatchObject({ nom: 'cv-fr-2026-10', pdf: true });
  });

  it('enregistre les liens ajoutés dans /data/infos.json, jamais dans le dépôt', async () => {
    const avant = readFileSync(join(tmp, 'depot', 'profil.md'), 'utf8');
    const r = await app.inject({ method: 'PUT', url: '/api/profil/liens', headers: { cookie }, payload: { liens: [{ libelle: 'Permis', valeur: 'Permis B' }] } });
    expect(r.statusCode).toBe(200);
    expect(r.json().infos.at(-1)).toMatchObject({ libelle: 'Permis', origine: 'ajout' });
    expect(JSON.parse(readFileSync(join(tmp, 'data', 'infos.json'), 'utf8')).liens).toEqual([{ libelle: 'Permis', valeur: 'Permis B' }]);
    expect(readFileSync(join(tmp, 'depot', 'profil.md'), 'utf8')).toBe(avant);
    expect((await app.inject({ method: 'PUT', url: '/api/profil/liens', headers: { cookie }, payload: { liens: 3 } })).statusCode).toBe(400);
  });

  it('ajoute un CV par lien, sans jamais le télécharger, et le choisit comme principal', async () => {
    const fetchAvant = globalThis.fetch;
    let appels = 0;
    globalThis.fetch = (async () => {
      appels++;
      throw new Error('aucun appel externe attendu');
    }) as typeof fetch;
    try {
      const r = await app.inject({ method: 'POST', url: '/api/profil/cv', headers: { cookie }, payload: { libelle: 'CV en ligne', url: 'camille.example.com/cv.pdf' } });
      expect(r.statusCode).toBe(200);
      const p = r.json() as ProfilComplet;
      expect(p.cvs.map((c) => [c.origine, c.libelle, c.principal])).toEqual([
        ['depot', 'CV de base (dépôt)', true],
        ['lien', 'CV en ligne', false],
      ]);
      const lien = p.cvs[1];
      expect(lien).toMatchObject({ url: 'https://camille.example.com/cv.pdf', pdf: null });
      const q = (await app.inject({ method: 'PUT', url: '/api/profil/cv-principal', headers: { cookie }, payload: { id: lien.id } })).json() as ProfilComplet;
      expect(q.cvs.find((c) => c.principal)?.id).toBe(lien.id);
      const m = (await app.inject({ method: 'PATCH', url: `/api/profil/cv/${lien.id}`, headers: { cookie }, payload: { libelle: 'Mon site', url: 'https://camille.example.com/cv-2.pdf' } })).json() as ProfilComplet;
      expect(m.cvs[1]).toMatchObject({ libelle: 'Mon site', url: 'https://camille.example.com/cv-2.pdf', principal: true });
      expect((await app.inject({ method: 'POST', url: '/api/profil/cv', headers: { cookie }, payload: { libelle: 'x', url: 'javascript:alert(1)' } })).statusCode).toBe(400);
      // Supprimé : le CV du dépôt redevient principal.
      const s = (await app.inject({ method: 'DELETE', url: `/api/profil/cv/${lien.id}`, headers: { cookie } })).json() as ProfilComplet;
      expect(s.cvs.map((c) => [c.origine, c.principal])).toEqual([['depot', true]]);
      expect(appels).toBe(0);
    } finally {
      globalThis.fetch = fetchAvant;
    }
  });

  it('importe un PDF dans /data/cv, le sert, refuse ce qui n’est pas un PDF', async () => {
    const pdf = Buffer.from('%PDF-1.4\n% CV importé\n%%EOF\n');
    const r = await app.inject({ method: 'POST', url: '/api/profil/cv/fichier?libelle=CV%20anglais&nom=cv-en.pdf', headers: { cookie, 'content-type': 'application/pdf' }, payload: pdf });
    expect(r.statusCode).toBe(200);
    const cv = (r.json() as ProfilComplet).cvs.find((c) => c.origine === 'fichier')!;
    expect(cv).toMatchObject({ libelle: 'CV anglais', detail: 'cv-en.pdf' });
    const servi = await app.inject({ url: cv.pdf!, headers: { cookie } });
    expect(servi.statusCode).toBe(200);
    expect(servi.headers['content-type']).toBe('application/pdf');
    expect(servi.rawPayload).toEqual(pdf);
    expect(readdirSync(join(tmp, 'data', 'cv'))).toEqual([`${cv.id}.pdf`]);
    expect((await app.inject({ url: cv.pdf!.replace(cv.id, '../infos'), headers: { cookie } })).statusCode).toBe(404);
    expect((await app.inject({ url: cv.pdf! })).statusCode).toBe(401);
    const ko = await app.inject({ method: 'POST', url: '/api/profil/cv/fichier?nom=x.pdf', headers: { cookie, 'content-type': 'application/pdf' }, payload: Buffer.from('<html>pas un pdf') });
    expect(ko.statusCode).toBe(400);
    const gros = await app.inject({ method: 'POST', url: '/api/profil/cv/fichier?nom=x.pdf', headers: { cookie, 'content-type': 'application/pdf' }, payload: Buffer.concat([pdf, Buffer.alloc(11 * 1024 * 1024)]) });
    expect(gros.statusCode).toBe(413);
    // Supprimé : le fichier part aussi.
    await app.inject({ method: 'DELETE', url: `/api/profil/cv/${cv.id}`, headers: { cookie } });
    expect(existsSync(join(tmp, 'data', 'cv', `${cv.id}.pdf`))).toBe(false);
  });

  it('fichier illisible : lecture seule, rien n’est écrasé', async () => {
    writeFileSync(join(tmp, 'data', 'infos.json'), '{ cassé');
    expect((await app.inject({ url: '/api/profil', headers: { cookie } })).json().lectureSeule).toBe(true);
    const r = await app.inject({ method: 'PUT', url: '/api/profil/liens', headers: { cookie }, payload: { liens: [] } });
    expect(r.statusCode).toBe(423);
    const cv = await app.inject({ method: 'POST', url: '/api/profil/cv', headers: { cookie }, payload: { libelle: 'x', url: 'https://x.fr/cv.pdf' } });
    expect(cv.statusCode).toBe(423);
    const f = await app.inject({ method: 'POST', url: '/api/profil/cv/fichier?nom=x.pdf', headers: { cookie, 'content-type': 'application/pdf' }, payload: Buffer.from('%PDF-1.4') });
    expect(f.statusCode).toBe(423);
    expect(readdirSync(join(tmp, 'data', 'cv'))).toEqual([]);
    expect(readFileSync(join(tmp, 'data', 'infos.json'), 'utf8')).toBe('{ cassé');
  });

  it('sans profil.md : les liens ajoutés restent affichés', async () => {
    rmSync(join(tmp, 'depot', 'profil.md'));
    writeFileSync(join(tmp, 'data', 'infos.json'), JSON.stringify({ liens: [{ libelle: 'GitHub', valeur: 'github.com/x' }] }));
    const r = (await app.inject({ url: '/api/profil', headers: { cookie } })).json();
    expect(r.markdown).toBeNull();
    expect(r.infos).toHaveLength(1);
  });
});
