// Clone authentifié par jeton, comme sur GitHub : un petit serveur Git HTTP local (git http-backend)
// exige `x-access-token:<jeton>` en Basic. Aucun fichier exécutable n'est créé (le /tmp du conteneur est noexec).
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ASSISTANT_IDENTIFIANTS, Depot, environnementGit } from '../depot.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const JETON = 'github_pat_TEST_0123456789abcdef';
const BACKEND = join(execFileSync('git', ['--exec-path']).toString().trim(), 'git-http-backend');
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@exemple.invalid', '-c', 'init.defaultBranch=main', ...args], { cwd, stdio: 'pipe' });

let tmp: string;
let serveur: Server;
let url: string;
const jetonAvant = process.env.GIT_TOKEN;

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-http-'));
  cpSync(EXEMPLE, join(tmp, 'source'), { recursive: true });
  git(join(tmp, 'source'), 'init');
  git(join(tmp, 'source'), 'add', '.');
  git(join(tmp, 'source'), 'commit', '-m', 'Initial');
  git(tmp, 'clone', '--bare', join(tmp, 'source'), join(tmp, 'racine', 'emploi.git'));

  const attendu = `Basic ${Buffer.from(`x-access-token:${JETON}`).toString('base64')}`;
  serveur = createServer((req, res) => {
    if (req.headers.authorization !== attendu) {
      res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="test"' }).end();
      return;
    }
    const [chemin, requete = ''] = (req.url ?? '').split('?');
    const cgi = spawn(BACKEND, [], {
      env: {
        GIT_PROJECT_ROOT: join(tmp, 'racine'),
        GIT_HTTP_EXPORT_ALL: '1',
        PATH_INFO: chemin,
        QUERY_STRING: requete,
        REQUEST_METHOD: req.method ?? 'GET',
        CONTENT_TYPE: req.headers['content-type'] ?? '',
        REMOTE_USER: 'x-access-token',
      },
    });
    req.pipe(cgi.stdin);
    const morceaux: Buffer[] = [];
    cgi.stdout.on('data', (m: Buffer) => morceaux.push(m));
    cgi.on('close', () => {
      const tout = Buffer.concat(morceaux);
      const fin = tout.indexOf('\r\n\r\n');
      const entetes = tout.subarray(0, fin).toString().split('\r\n');
      let code = 200;
      for (const l of entetes) {
        const [cle, ...v] = l.split(':');
        if (/^status$/i.test(cle)) code = Number(v.join(':').trim().split(' ')[0]);
        else res.setHeader(cle, v.join(':').trim());
      }
      res.writeHead(code).end(tout.subarray(fin + 4));
    });
  });
  await new Promise<void>((r) => serveur.listen(0, '127.0.0.1', r));
  const adresse = serveur.address();
  url = `http://127.0.0.1:${typeof adresse === 'object' && adresse ? adresse.port : 0}/emploi.git`;
});

afterEach(() => {
  if (jetonAvant === undefined) delete process.env.GIT_TOKEN;
  else process.env.GIT_TOKEN = jetonAvant;
});

afterAll(async () => {
  await new Promise((r) => serveur.close(r));
  rmSync(tmp, { recursive: true, force: true });
});

describe('identifiants git', () => {
  it('fournit le jeton à git sans fichier ni ligne de commande', () => {
    const env = environnementGit({ PATH: process.env.PATH, HOME: tmp, GIT_TOKEN: JETON });
    expect(Object.values(env).join('\n')).not.toMatch(new RegExp(`credential.*${JETON}`));
    expect(ASSISTANT_IDENTIFIANTS).not.toContain(JETON);
    const sortie = execFileSync('git', ['credential', 'fill'], { env, input: 'protocol=https\nhost=github.com\n\n' }).toString();
    expect(sortie).toContain('username=x-access-token');
    expect(sortie).toContain(`password=${JETON}`);
  });

  it('sans jeton, aucun assistant n’est configuré', () => {
    const env = environnementGit({ PATH: process.env.PATH });
    expect(env.GIT_CONFIG_COUNT).toBe('1');
    expect(env.GIT_CONFIG_KEY_0).toBe('safe.directory');
  });

  it('clone un dépôt privé avec le jeton', async () => {
    process.env.GIT_TOKEN = JETON;
    const d = new Depot(join(tmp, 'clone-ok'), join(tmp, 'data-ok'), false, { url, branche: 'main' });
    const r = await d.cloner();
    expect(r).toMatchObject({ ok: true, message: 'Dépôt cloné.' });
    expect(d.donnees.offres.length).toBeGreaterThan(10);
    // Le jeton n'est écrit nulle part dans le clone.
    const config = execFileSync('cat', [join(tmp, 'clone-ok', '.git', 'config')]).toString();
    expect(config).not.toContain(JETON);
    expect((await d.synchroniser()).ok).toBe(true);
  });

  it('échoue proprement avec un mauvais jeton, sans afficher le jeton, puis réussit une fois corrigé', async () => {
    process.env.GIT_TOKEN = 'mauvais-jeton-secret';
    const cible = join(tmp, 'clone-ko');
    const d = new Depot(cible, join(tmp, 'data-ko'), false, { url, branche: 'main' });
    const r = await d.cloner();
    expect(r.ok).toBe(false);
    expect(r.message).not.toContain('mauvais-jeton-secret');
    expect(existsSync(join(cible, '.git'))).toBe(false);
    expect(readdirSync(cible)).toEqual([]);

    process.env.GIT_TOKEN = JETON;
    const r2 = await d.synchroniser();
    expect(r2.ok).toBe(true);
    expect(d.donnees.offres.length).toBeGreaterThan(10);
  });

  it('retire le reste d’un clone interrompu (.git vide) avant de recommencer', async () => {
    process.env.GIT_TOKEN = JETON;
    const cible = join(tmp, 'clone-interrompu');
    git(tmp, 'init', cible); // .git sans aucun commit
    const d = new Depot(cible, join(tmp, 'data-int'), false, { url, branche: 'main' });
    const r = await d.cloner();
    expect(r.ok).toBe(true);
    expect(d.meta().dernierCommit?.message).toBe('Initial');
  });
});
