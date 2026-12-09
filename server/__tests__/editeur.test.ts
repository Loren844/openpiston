// Éditeur .tex. Lecture du journal pdflatex, compilation (vraie si pdflatex est installé, sinon un
// faux pdflatex), enregistrement avec commit local, synchronisation avec des commits locaux, envoi manuel.
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { creerApp } from '../app.ts';
import { lireConfig } from '../config.ts';
import { Depot } from '../depot.ts';
import { messageCommit } from '../editeur.ts';
import { Compilateur, lireJournal, nomDeTravail } from '../latex.ts';
import type { EtatEditeur, FichierTex, ProfilComplet, ResultatCompilation, ResultatEnregistrement } from '../../shared/types.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const MDP = 'mot-de-passe-de-test';
const CV = 'cv/2026-12-03_cortex-mobilite_ingenieur-logiciel-embarque-automobile.tex';
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Agent', '-c', 'user.email=agent@exemple.invalid', '-c', 'init.defaultBranch=main', ...args], { cwd, stdio: 'pipe' }).toString();

let pdflatexReel = false;
try {
  execFileSync('pdflatex', ['--version'], { stdio: 'pipe' });
  pdflatexReel = true;
} catch {
  /* absent : seuls les tests avec le faux pdflatex tournent */
}

/** Types de polices d'un PDF (`Type1`, `Type3`…), flux compressés compris (pdfTeX range les polices dans des ObjStm). */
function typesDePolices(pdf: Buffer): string[] {
  const textes = [pdf.toString('latin1')];
  let i = 0;
  while ((i = pdf.indexOf('stream', i)) !== -1) {
    let debut = i + 6;
    if (pdf[debut] === 0x0d) debut++;
    if (pdf[debut] === 0x0a) debut++;
    const fin = pdf.indexOf('endstream', debut);
    if (fin === -1) break;
    try {
      textes.push(inflateSync(pdf.subarray(debut, fin)).toString('latin1'));
    } catch {
      /* flux non compressé ou image */
    }
    i = fin + 9;
  }
  return [...new Set(textes.flatMap((t) => [...t.matchAll(/\/Subtype\s*\/(Type[13]|TrueType)/g)].map((m) => m[1])))];
}

/** Faux pdflatex : écrit un PDF minimal, ou une erreur si le source contient \erreur. */
const FAUX = `#!/bin/sh
if [ "$1" = "--version" ]; then echo "pdfTeX faux 0.0"; exit 0; fi
for a; do f="$a"; done
n="\${f%.tex}"
if grep -q 'erreur' "$f"; then
  printf '%s\\n' "./$f:3: Undefined control sequence." "l.3 \\\\erreur" > "$n.log"; exit 1
fi
printf '%%PDF-1.4\\n%% faux\\n' > "$n.pdf"; echo "Output written" > "$n.log"
`;

describe('journal pdflatex', () => {
  it('lit une erreur avec fichier, ligne et extrait', () => {
    const j = ['(./cv.tex', './cv.tex:42: Undefined control sequence.', 'l.42 \\textbf{Ingé \\foo', '                       }', '', '! ==> Fatal error occurred, no output PDF file produced!'].join('\n');
    const r = lireJournal(j, 'cv.tex');
    expect(r.erreurs).toEqual([{ fichier: null, ligne: 42, message: 'Undefined control sequence.', extrait: '\\textbf{Ingé \\foo' }]);
  });

  it('garde le nom d’un autre fichier et lit les erreurs « ! » sans -file-line-error', () => {
    const j = ["! LaTeX Error: File `inexistant.sty' not found.", '', 'Type X to quit.', 'l.3 \\begin', '', './commun.tex:7: Missing $ inserted.', 'l.7 a_b'].join('\n');
    const r = lireJournal(j, 'cv.tex');
    expect(r.erreurs).toEqual([
      { fichier: null, ligne: 3, message: "LaTeX Error: File `inexistant.sty' not found.", extrait: '\\begin' },
      { fichier: 'commun.tex', ligne: 7, message: 'Missing $ inserted.', extrait: 'a_b' },
    ]);
  });

  it('ne garde « Emergency stop » que s’il n’y a rien de mieux', () => {
    expect(lireJournal('./x.tex:3: Emergency stop.\nl.3 x', 'x.tex').erreurs).toHaveLength(1);
    expect(lireJournal('./x.tex:2: Undefined control sequence.\nl.2 \\a\n./x.tex:3: Emergency stop.', 'x.tex').erreurs.map((e) => e.message)).toEqual(['Undefined control sequence.']);
  });

  it('lit les avertissements utiles et ignore les « Underfull »', () => {
    const j = [
      "LaTeX Warning: Reference `fig' on page 1 undefined on input line 12.",
      'Package hyperref Warning: Token not allowed in a PDF string (Unicode):',
      "(hyperref)                removing `\\\\' on input line 30.",
      'Overfull \\hbox (12.3pt too wide) in paragraph at lines 40--41',
      'Underfull \\hbox (badness 10000) in paragraph at lines 50--51',
    ].join('\n');
    const r = lireJournal(j);
    expect(r.erreurs).toEqual([]);
    expect(r.avertissements).toEqual([
      { fichier: null, ligne: 12, message: "Reference `fig' on page 1 undefined", extrait: null },
      { fichier: null, ligne: 30, message: "hyperref : Token not allowed in a PDF string (Unicode): removing `\\\\'", extrait: null },
      { fichier: null, ligne: 40, message: 'Dépassement de la marge (12.3pt too wide)', extrait: null },
    ]);
  });

  it('nomme le fichier de travail sans caractère dangereux', () => {
    expect(nomDeTravail('cv-thalès 2026.tex')).toBe('cv-thal_s_2026');
    expect(nomDeTravail('../../etc/passwd')).toBe('_.._etc_passwd');
    expect(nomDeTravail('.tex')).toBe('document');
  });

  it('message de commit sur une ligne, avec une valeur par défaut', () => {
    expect(messageCommit('  Corrige la date\nde la lettre ', 'lettres/x.tex')).toBe('Corrige la date de la lettre');
    expect(messageCommit('', 'lettres/x.tex')).toBe('Modifie lettres/x.tex depuis l’éditeur OpenPiston');
    expect(messageCommit(42, 'cv/a.tex')).toMatch(/cv\/a\.tex/);
  });
});

describe.skipIf(!pdflatexReel)('vrai pdflatex', () => {
  const c = new Compilateur(mkdtempSync(join(tmpdir(), 'openpiston-latex-')));
  afterAll(() => c.vider());

  it('compile le CV d’exemple', async () => {
    const r = await c.compiler(readFileSync(join(EXEMPLE, CV), 'utf8'), 'cv.tex', [join(EXEMPLE, 'cv')]);
    expect(r.ok).toBe(true);
    expect(c.apercu(r.apercu!)?.empreinte).toBe(r.empreinte);
    expect(readFileSync(c.apercu(r.apercu!)!.chemin).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('polices vectorielles (cm-super) : pas de police bitmap Type 3 avec \\usepackage[T1]{fontenc}', async () => {
    const r = await c.compiler(
      '\\documentclass[11pt]{article}\n\\usepackage[T1]{fontenc}\n\\usepackage[utf8]{inputenc}\n\\begin{document}\n\\textsc{Petites capitales} \\textbf{gras} \\textit{italique} é à ç\n\\end{document}\n',
      'polices.tex',
      [],
    );
    expect(r.ok).toBe(true);
    const polices = typesDePolices(readFileSync(c.apercu(r.apercu!)!.chemin));
    expect(polices).toContain('Type1');
    expect(polices).not.toContain('Type3');
  });

  it('signale une erreur avec sa ligne, sans PDF', async () => {
    const r = await c.compiler('\\documentclass{article}\n\\begin{document}\n\\inconnue\n\\end{document}\n', 'x.tex', []);
    expect(r.ok).toBe(false);
    expect(r.apercu).toBeNull();
    expect(r.erreurs[0]).toMatchObject({ ligne: 3, message: 'Undefined control sequence.' });
  });

  it('bloque \\write18, la lecture par chemin absolu et ne voit pas les secrets de l’environnement', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'openpiston-evasion-'));
    process.env.GIT_TOKEN = 'JETON-SECRET-123';
    try {
      const r1 = await c.compiler(`\\documentclass{article}\\begin{document}\\immediate\\write18{touch ${tmp}/pwned}x\\end{document}`, 'a', []);
      expect(existsSync(join(tmp, 'pwned'))).toBe(false);
      expect(r1.ok).toBe(true);
      const r2 = await c.compiler('\\documentclass{article}\\begin{document}\\input{/etc/hostname}\\end{document}', 'b', []);
      expect(r2.ok).toBe(false);
      const r3 = await c.compiler('\\documentclass{article}\\begin{document}\\input{$GIT_TOKEN}\\end{document}', 'c', []);
      expect(JSON.stringify(r3)).not.toContain('JETON-SECRET-123');
    } finally {
      delete process.env.GIT_TOKEN;
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe('API de l’éditeur (faux pdflatex, vrai git)', () => {
  let tmp: string;
  let app: FastifyInstance;
  let depot: Depot;
  let c = '';
  const nas = () => join(tmp, 'nas');

  const req = async <T = unknown>(method: 'GET' | 'POST', url: string, payload?: unknown) => {
    const r = await app.inject({ method, url, payload: payload as object, headers: { cookie: c } });
    return { code: r.statusCode, corps: (r.headers['content-type']?.toString().includes('json') ? r.json() : r.body) as T };
  };
  const ouvrir = async (chemin = CV) => (await req<FichierTex>('GET', `/api/editeur/fichier?chemin=${encodeURIComponent(chemin)}`)).corps;
  const compiler = async (source: string, chemin = CV) => (await req<ResultatCompilation>('POST', '/api/editeur/compiler', { chemin, source })).corps;
  const etat = async () => (await req<EtatEditeur>('GET', '/api/editeur/etat')).corps;

  beforeAll(async () => {
    tmp = mkdtempSync(join(tmpdir(), 'openpiston-editeur-'));
    const faux = join(tmp, 'bin', 'pdflatex');
    mkdirSync(join(tmp, 'bin'));
    writeFileSync(faux, FAUX);
    chmodSync(faux, 0o755);
    git(tmp, 'init', '--bare', 'origine.git');
    cpSync(EXEMPLE, join(tmp, 'agents'), { recursive: true });
    git(join(tmp, 'agents'), 'init');
    git(join(tmp, 'agents'), 'add', '.');
    git(join(tmp, 'agents'), 'commit', '-m', 'Initial');
    git(join(tmp, 'agents'), 'remote', 'add', 'origin', join(tmp, 'origine.git'));
    git(join(tmp, 'agents'), 'push', '-u', 'origin', 'main');
    git(tmp, 'clone', join(tmp, 'origine.git'), 'nas');
    writeFileSync(join(tmp, 'secret.tex'), 'NE DOIT PAS SORTIR');
    depot = new Depot(nas(), join(tmp, 'data'));
    await depot.recharger();
    const config = lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: nas(), OPENPISTON_DATA: join(tmp, 'data'), OPENPISTON_WEB_DIR: join(tmp, 'web'), OPENPISTON_PUSH_MANUEL: 'oui' });
    app = creerApp(config, depot, { compilateur: new Compilateur(join(tmp, 'latex'), faux) });
    await app.ready();
    const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
    c = `openpiston_session=${r.cookies.find((x) => x.name === 'openpiston_session')!.value}`;
  });

  afterAll(async () => {
    await app.close();
    await depot.fermer();
    rmSync(tmp, { recursive: true, force: true });
  });

  it('exige une session et refuse une origine étrangère', async () => {
    expect((await app.inject({ method: 'GET', url: `/api/editeur/fichier?chemin=${CV}` })).statusCode).toBe(401);
    const r = await app.inject({ method: 'POST', url: '/api/editeur/compiler', payload: { chemin: CV, source: 'x' }, headers: { cookie: c, origin: 'http://ailleurs.example' } });
    expect(r.statusCode).toBe(403);
  });

  it('n’ouvre que profil.md et les .tex de cv/ et lettres/, sans sortir du dépôt', async () => {
    for (const chemin of ['offres/envoyees.md', './profil.md', 'cv/profil.md', '../secret.tex', 'cv/../../secret.tex', 'cv/sous/x.tex', '/etc/passwd', 'cv/inexistant.tex']) {
      const r = await req('GET', `/api/editeur/fichier?chemin=${encodeURIComponent(chemin)}`);
      expect([400, 404]).toContain(r.code);
    }
    symlinkSync(join(tmp, 'secret.tex'), join(nas(), 'cv', 'lien.tex'));
    const r = await req<{ erreur: string }>('GET', '/api/editeur/fichier?chemin=cv/lien.tex');
    expect(r.code).toBe(404);
    expect(JSON.stringify(r.corps)).not.toContain('NE DOIT PAS SORTIR');
    rmSync(join(nas(), 'cv', 'lien.tex'));
  });

  it('ouvre un CV avec son empreinte, son document et son historique', async () => {
    const f = await ouvrir();
    expect(f.contenu).toContain('\\documentclass');
    expect(f.documentId).not.toBeNull();
    expect(f.type).toBe('cv');
    expect(f.pdf).toBe(CV.replace('.tex', '.pdf'));
    expect(f.enregistrable).toBe(true);
    expect(f.historique).toHaveLength(1);
    expect(f.historique[0]).toMatchObject({ message: 'Initial', local: false });
    const e = await etat();
    expect(e).toMatchObject({ compilateur: 'pdfTeX faux 0.0', git: true, branche: 'main', commitsLocaux: [], pushManuel: true, conflit: null });
  });

  it('compile et sert l’aperçu ; une erreur ne donne pas d’aperçu', async () => {
    const ok = await compiler('\\documentclass{article}\\begin{document}Bonjour\\end{document}');
    expect(ok.ok).toBe(true);
    const pdf = await app.inject({ method: 'GET', url: `/api/editeur/apercu/${ok.apercu}`, headers: { cookie: c } });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((await req('GET', '/api/editeur/apercu/../../etc')).code).toBe(404);
    const ko = await compiler('\\erreur');
    expect(ko).toMatchObject({ ok: false, apercu: null });
    expect(ko.erreurs[0]).toMatchObject({ ligne: 3, message: 'Undefined control sequence.' });
  });

  it('accepte un source plus gros que la limite générale (64 Ko)', async () => {
    const r = await compiler('%' + 'x'.repeat(200_000));
    expect(r.ok).toBe(true);
  });

  it('refuse d’enregistrer sans compilation de cette version exacte', async () => {
    const f = await ouvrir();
    const source = f.contenu.replace('\\begin{document}', '\\begin{document}\n% modifié');
    const autre = await compiler(source + '\n');
    const r = await req<{ erreur: string }>('POST', '/api/editeur/enregistrer', { chemin: CV, source, empreinteBase: f.empreinte, apercu: autre.apercu });
    expect(r.code).toBe(409);
    expect(r.corps.erreur).toMatch(/Compilez/);
  });

  it('enregistre le .tex et son PDF dans un commit local, sans pousser', async () => {
    const f = await ouvrir();
    const source = f.contenu.replace('\\begin{document}', '\\begin{document}\n% Relu le 9 décembre');
    const comp = await compiler(source);
    const r = await req<ResultatEnregistrement>('POST', '/api/editeur/enregistrer', { chemin: CV, source, empreinteBase: f.empreinte, apercu: comp.apercu, message: 'Relecture du CV Cortex' });
    expect(r.code).toBe(200);
    expect(r.corps.commit).toMatchObject({ message: 'Relecture du CV Cortex', local: true, auteur: 'OpenPiston (éditeur du dashboard)' });
    expect(r.corps.commit.fichiers).toEqual([CV, CV.replace('.tex', '.pdf')]);
    expect(readFileSync(join(nas(), CV), 'utf8')).toBe(source);
    expect(readFileSync(join(nas(), CV.replace('.tex', '.pdf')), 'utf8')).toContain('faux');
    expect(r.corps.fichier.historique[0]).toMatchObject({ message: 'Relecture du CV Cortex', local: true });
    expect(git(nas(), 'status', '--porcelain')).toBe('');
    // Rien n'est parti sur le dépôt distant.
    expect(git(join(tmp, 'origine.git'), 'log', '-1', '--format=%s')).toBe('Initial\n');
    const e = await etat();
    expect(e.commitsLocaux).toHaveLength(1);
    expect([...e.commitsLocaux[0].fichiers!].sort()).toEqual([CV.replace('.tex', '.pdf'), CV]);
  });

  it('refuse d’écraser un fichier modifié depuis son ouverture', async () => {
    const f = await ouvrir();
    writeFileSync(join(nas(), CV), f.contenu + '\n% modifié par un agent\n');
    const source = f.contenu + '\n% ma version\n';
    const comp = await compiler(source);
    const r = await req<{ erreur: string }>('POST', '/api/editeur/enregistrer', { chemin: CV, source, empreinteBase: f.empreinte, apercu: comp.apercu });
    expect(r.code).toBe(409);
    expect(r.corps.erreur).toMatch(/a changé/);
    expect(readFileSync(join(nas(), CV), 'utf8')).toContain('modifié par un agent');
    git(nas(), 'checkout', '--', CV);
  });

  it('remet les fichiers en l’état si le commit échoue', async () => {
    const f = await ouvrir();
    const pdfAvant = readFileSync(join(nas(), CV.replace('.tex', '.pdf')));
    const source = f.contenu + '\n% commit impossible\n';
    const comp = await compiler(source);
    writeFileSync(join(nas(), '.git', 'index.lock'), '');
    try {
      const r = await req<{ erreur: string }>('POST', '/api/editeur/enregistrer', { chemin: CV, source, empreinteBase: f.empreinte, apercu: comp.apercu });
      expect(r.code).toBe(409);
      expect(r.corps.erreur).toMatch(/remis en l’état/);
    } finally {
      rmSync(join(nas(), '.git', 'index.lock'));
    }
    expect(readFileSync(join(nas(), CV), 'utf8')).toBe(f.contenu);
    expect(readFileSync(join(nas(), CV.replace('.tex', '.pdf')))).toEqual(pdfAvant);
    expect(git(nas(), 'status', '--porcelain')).toBe('');
  });

  it('synchronise : les commits des agents passent avant, le commit local est gardé', async () => {
    const lettre = join(tmp, 'agents', 'lettres', '_squelette-general.tex');
    writeFileSync(lettre, readFileSync(lettre, 'utf8') + '\n% agent\n');
    git(join(tmp, 'agents'), 'commit', '-am', 'Agent lettres : squelette');
    git(join(tmp, 'agents'), 'push');
    const r = await req<{ ok: boolean; message: string }>('POST', '/api/synchroniser');
    expect(r.corps).toMatchObject({ ok: true });
    expect(r.corps.message).toMatch(/replacés après/);
    expect(git(nas(), 'log', '--format=%s', '-3').trim().split('\n')).toEqual(['Relecture du CV Cortex', 'Agent lettres : squelette', 'Initial']);
    expect((await etat()).commitsLocaux).toHaveLength(1);
  });

  it('conflit : la synchronisation ne change rien et explique quoi faire', async () => {
    const cible = join(tmp, 'agents', CV);
    writeFileSync(cible, readFileSync(cible, 'utf8').replace('\\begin{document}', '\\begin{document}\n% l’agent CV a aussi modifié'));
    git(join(tmp, 'agents'), 'commit', '-am', 'Agent CV : CV');
    git(join(tmp, 'agents'), 'push');
    const avant = git(nas(), 'rev-parse', 'HEAD');
    const r = await req<{ ok: boolean; message: string }>('POST', '/api/synchroniser');
    expect(r.corps.ok).toBe(false);
    expect(r.corps.message).toContain(CV);
    expect(git(nas(), 'rev-parse', 'HEAD')).toBe(avant);
    expect(existsSync(join(nas(), '.git', 'rebase-merge'))).toBe(false);
    expect(git(nas(), 'status', '--porcelain')).toBe('');
    expect((await etat()).conflit).toContain(CV);
  });

  it('exporte les commits locaux en patch', async () => {
    const r = await app.inject({ method: 'GET', url: '/api/editeur/patch', headers: { cookie: c } });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-disposition']).toMatch(/attachment; filename="commits-locaux-/);
    expect(r.body).toContain('Subject: [PATCH] Relecture du CV Cortex');
    expect(r.body).toContain('+% Relu le 9 décembre');
  });

  it('abandonne les commits locaux en gardant une copie, puis synchronise', async () => {
    const r = await req<{ sauvegarde: string; message: string }>('POST', '/api/editeur/abandonner');
    expect(r.code).toBe(200);
    expect(readdirSync(join(tmp, 'data', 'sauvegardes'))).toContain(r.corps.sauvegarde);
    expect(readFileSync(join(tmp, 'data', 'sauvegardes', r.corps.sauvegarde), 'utf8')).toContain('Relu le 9 décembre');
    expect((await req<{ ok: boolean }>('POST', '/api/synchroniser')).corps.ok).toBe(true);
    const e = await etat();
    expect(e).toMatchObject({ commitsLocaux: [], conflit: null });
    expect(readFileSync(join(nas(), CV), 'utf8')).toContain('l’agent CV a aussi modifié');
  });

  it('envoie sur GitHub seulement à la demande, et seulement les commits locaux', async () => {
    expect((await req<{ ok: boolean; message: string }>('POST', '/api/editeur/pousser')).corps).toEqual({ ok: true, message: 'Rien à envoyer.' });
    const f = await ouvrir();
    const source = f.contenu + '\n% à envoyer\n';
    const comp = await compiler(source);
    expect((await req('POST', '/api/editeur/enregistrer', { chemin: CV, source, empreinteBase: f.empreinte, apercu: comp.apercu })).code).toBe(200);
    expect(git(join(tmp, 'origine.git'), 'log', '-1', '--format=%s')).toBe('Agent CV : CV\n');
    const r = await req<{ ok: boolean; message: string }>('POST', '/api/editeur/pousser');
    expect(r.corps).toMatchObject({ ok: true, message: '1 commit(s) envoyé(s) sur GitHub.' });
    expect(git(join(tmp, 'origine.git'), 'log', '-1', '--format=%s')).toMatch(/depuis l’éditeur OpenPiston/);
    expect((await etat()).commitsLocaux).toEqual([]);
  });

  it('compare avec une version précédente du fichier', async () => {
    const f = await ouvrir();
    const premier = f.historique[f.historique.length - 1];
    const r = await req<{ contenu: string }>('GET', `/api/editeur/version?chemin=${encodeURIComponent(CV)}&commit=${premier.hash}`);
    expect(r.code).toBe(200);
    expect(r.corps.contenu).not.toContain('à envoyer');
    expect((await req('GET', `/api/editeur/version?chemin=${encodeURIComponent(CV)}&commit=HEAD;rm`)).code).toBe(400);
  });

  it('ouvre profil.md en Markdown et l’enregistre sans compilation, dans un commit local', async () => {
    const f = await ouvrir('profil.md');
    expect(f).toMatchObject({ type: 'profil', format: 'markdown', pdf: null, documentId: null, enregistrable: true });
    expect((await req('POST', '/api/editeur/compiler', { chemin: 'profil.md', source: f.contenu })).code).toBe(400);
    const source = f.contenu + '\n## Notes\n- Ajouté depuis l’éditeur.\n';
    const r = await req<ResultatEnregistrement>('POST', '/api/editeur/enregistrer', { chemin: 'profil.md', source, empreinteBase: f.empreinte });
    expect(r.code).toBe(200);
    expect(r.corps.commit).toMatchObject({ local: true, fichiers: ['profil.md'], message: 'Modifie profil.md depuis l’éditeur OpenPiston' });
    expect(readFileSync(join(nas(), 'profil.md'), 'utf8')).toBe(source);
    expect(git(nas(), 'status', '--porcelain')).toBe('');
    // Sans la bonne empreinte : refusé, rien n'est écrit.
    const ko = await req<{ erreur: string }>('POST', '/api/editeur/enregistrer', { chemin: 'profil.md', source: source + 'x', empreinteBase: f.empreinte });
    expect(ko.code).toBe(409);
    expect(readFileSync(join(nas(), 'profil.md'), 'utf8')).toBe(source);
  });

  it('modifie et ajoute une coordonnée de profil.md depuis la page Profil', async () => {
    const p = (await req<ProfilComplet>('GET', '/api/profil')).corps;
    expect(p).toMatchObject({ modifiable: true, raison: null });
    const github = p.infos.find((i) => i.type === 'github')!;
    expect(github.brut).toBe('github.com/camille-exemple');
    const r = await req<ProfilComplet>('POST', '/api/profil/contact', { action: 'remplacer', ancien: github.brut, nouveau: 'github.com/camille-ex', libelle: 'GitHub', empreinte: p.empreinte });
    expect(r.code).toBe(200);
    expect(r.corps.infos.find((i) => i.type === 'github')?.valeur).toBe('github.com/camille-ex');
    const md = readFileSync(join(nas(), 'profil.md'), 'utf8');
    expect(md).toContain('LinkedIn : linkedin.com/in/camille-exemple · GitHub : github.com/camille-ex.');
    expect(git(nas(), 'log', '-1', '--format=%s%n%an')).toBe('Profil : met à jour GitHub\nOpenPiston (éditeur du dashboard)\n');
    // Ancienne empreinte : refusé.
    const ko = await req<{ erreur: string }>('POST', '/api/profil/contact', { action: 'remplacer', ancien: 'github.com/camille-ex', nouveau: 'x', empreinte: p.empreinte });
    expect(ko.code).toBe(409);
    // Valeur introuvable, valeur sur plusieurs lignes : refusé.
    expect((await req('POST', '/api/profil/contact', { action: 'remplacer', ancien: 'absent@example.com', nouveau: 'x', empreinte: r.corps.empreinte })).code).toBe(409);
    expect((await req('POST', '/api/profil/contact', { action: 'remplacer', ancien: 'github.com/camille-ex', nouveau: 'a\n## Titre', empreinte: r.corps.empreinte })).code).toBe(400);

    const a = await req<ProfilComplet>('POST', '/api/profil/contact', { action: 'ajouter', libelle: 'Permis', valeur: 'Permis B', empreinte: r.corps.empreinte });
    expect(a.code).toBe(200);
    expect(readFileSync(join(nas(), 'profil.md'), 'utf8')).toContain('- Portfolio : https://portfolio.example.com\n- Permis : Permis B\n\n## Objectif');
    expect(git(nas(), 'log', '-1', '--format=%s')).toBe('Profil : ajoute Permis\n');
    expect(git(nas(), 'status', '--porcelain')).toBe('');
    expect(git(join(tmp, 'origine.git'), 'log', '-1', '--format=%s')).not.toMatch(/Profil/);
  });
});

describe('sans OPENPISTON_PUSH_MANUEL ni clone Git', () => {
  it('refuse l’envoi et l’enregistrement, mais lit le fichier', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'openpiston-editeur-ro-'));
    cpSync(EXEMPLE, join(tmp, 'depot'), { recursive: true });
    const depot = new Depot(join(tmp, 'depot'), join(tmp, 'data'));
    await depot.recharger();
    const app = creerApp(lireConfig({ OPENPISTON_PASSWORD: MDP, OPENPISTON_REPO: join(tmp, 'depot'), OPENPISTON_DATA: join(tmp, 'data') }), depot, {
      compilateur: new Compilateur(join(tmp, 'latex'), join(tmp, 'absent')),
    });
    const r = await app.inject({ method: 'POST', url: '/api/connexion', payload: { motDePasse: MDP } });
    const cookie = `openpiston_session=${r.cookies.find((x) => x.name === 'openpiston_session')!.value}`;
    const f = (await app.inject({ method: 'GET', url: `/api/editeur/fichier?chemin=${CV}`, headers: { cookie } })).json() as FichierTex;
    expect(f).toMatchObject({ enregistrable: false });
    expect(f.raison).toMatch(/pas un clone Git/);
    const comp = await app.inject({ method: 'POST', url: '/api/editeur/compiler', payload: { chemin: CV, source: 'x' }, headers: { cookie } });
    expect(comp.statusCode).toBe(503);
    expect((await app.inject({ method: 'POST', url: '/api/editeur/pousser', headers: { cookie } })).statusCode).toBe(409);
    const etat = (await app.inject({ method: 'GET', url: '/api/editeur/etat', headers: { cookie } })).json() as EtatEditeur;
    expect(etat).toMatchObject({ compilateur: null, git: false, pushManuel: false });
    // profil.md : lisible, pas modifiable sans clone Git.
    const p = (await app.inject({ method: 'GET', url: '/api/profil', headers: { cookie } })).json() as ProfilComplet;
    expect(p).toMatchObject({ modifiable: false });
    const avant = readFileSync(join(tmp, 'depot', 'profil.md'), 'utf8');
    const m = await app.inject({ method: 'POST', url: '/api/profil/contact', payload: { action: 'ajouter', libelle: 'a', valeur: 'b', empreinte: p.empreinte }, headers: { cookie } });
    expect(m.statusCode).toBe(409);
    expect(readFileSync(join(tmp, 'depot', 'profil.md'), 'utf8')).toBe(avant);
    await app.close();
    rmSync(tmp, { recursive: true, force: true });
  });
});
