// Synchronisation `git pull` sur un vrai dépôt Git local (sans réseau) et relecture automatique.
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Depot } from '../depot.ts';

const EXEMPLE = join(import.meta.dirname, '..', '..', 'exemple', 'depot');
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@exemple.invalid', '-c', 'init.defaultBranch=main', ...args], { cwd, stdio: 'pipe' }).toString();

let tmp: string;
let depot: Depot;
const ligne = '| 2026-12-09_nouvellecorp_offre-poussee | 2026-12-09 | Offre poussée par les agents | NouvelleCorp | Paris | CDI | 2026-12-09 | LinkedIn : https://www.linkedin.com/jobs/view/8888888888 | | |\n';

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), 'openpiston-git-'));
  // « origine » : un dépôt nu ; « agents » : le clone qui pousse ; « nas » : le clone lu par OpenPiston.
  git(tmp, 'init', '--bare', 'origine.git');
  cpSync(EXEMPLE, join(tmp, 'agents'), { recursive: true });
  git(join(tmp, 'agents'), 'init');
  git(join(tmp, 'agents'), 'add', '.');
  git(join(tmp, 'agents'), 'commit', '-m', 'Initial');
  git(join(tmp, 'agents'), 'remote', 'add', 'origin', join(tmp, 'origine.git'));
  git(join(tmp, 'agents'), 'push', '-u', 'origin', 'main');
  git(tmp, 'clone', join(tmp, 'origine.git'), 'nas');
  depot = new Depot(join(tmp, 'nas'), join(tmp, 'data'));
});

afterAll(async () => {
  await depot.fermer();
  rmSync(tmp, { recursive: true, force: true });
});

describe('synchronisation', () => {
  it('lit le dernier commit et autorise la synchronisation', async () => {
    await depot.recharger();
    const meta = depot.meta();
    expect(meta.synchronisationPossible).toBe(true);
    expect(meta.dernierCommit?.message).toBe('Initial');
    expect(meta.mode).toBe('exemple');
  });

  it('récupère un commit poussé par les agents', async () => {
    const avant = depot.donnees.offres.length;
    const journal = join(tmp, 'agents', 'offres', 'envoyees.md');
    // Ajoute la ligne à la fin du premier tableau.
    const contenu = execFileSync('cat', [journal]).toString().replace('\n\n## Écartées', `\n${ligne.trimEnd()}\n\n## Écartées`);
    execFileSync('sh', ['-c', `cat > "${journal}"`], { input: contenu });
    git(join(tmp, 'agents'), 'commit', '-am', 'Nouvelle offre');
    git(join(tmp, 'agents'), 'push');

    const r = await depot.synchroniser();
    expect(r.ok).toBe(true);
    expect(depot.donnees.offres.length).toBe(avant + 1);
    expect(depot.donnees.offres.some((o) => o.entreprise === 'NouvelleCorp')).toBe(true);
    expect(depot.meta().dernierCommit?.message).toBe('Nouvelle offre');
  });

  it('dit « déjà à jour » quand il n’y a rien de neuf', async () => {
    const r = await depot.synchroniser();
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/up to date|à jour/i);
  });

  it('refuse de fusionner un historique divergent (fast-forward seulement) sans rien casser', async () => {
    // Commit local (ce que fait l'éditeur) + commit distant concurrent.
    appendFileSync(join(tmp, 'nas', 'profil.md'), '\nModification locale.\n');
    git(join(tmp, 'nas'), 'commit', '-am', 'Local');
    appendFileSync(join(tmp, 'agents', 'profil.md'), '\nModification distante.\n');
    git(join(tmp, 'agents'), 'commit', '-am', 'Distant');
    git(join(tmp, 'agents'), 'push');
    const r = await depot.synchroniser();
    expect(r.ok).toBe(false);
    expect(depot.meta().dernierCommit?.message).toBe('Local');
    expect(depot.donnees.offres.length).toBeGreaterThan(0);
  });

  it('relit automatiquement quand un fichier change', async () => {
    depot.surveiller();
    await new Promise((r) => setTimeout(r, 300));
    const v = depot.meta().version;
    appendFileSync(join(tmp, 'nas', 'offres', 'envoyees.md'), '\n');
    for (let i = 0; i < 40 && depot.meta().version === v; i++) await new Promise((r) => setTimeout(r, 100));
    expect(depot.meta().version).toBeGreaterThan(v);
  });
});

describe('clone initial dans le conteneur', () => {
  it('clone le dépôt dans un dossier vide, puis synchronise normalement', async () => {
    const cible = join(tmp, 'volume-vide');
    mkdirSync(cible);
    const d = new Depot(cible, join(tmp, 'data-clone'), false, { url: join(tmp, 'origine.git'), branche: 'main' });
    await d.recharger();
    expect(d.donnees.offres.length).toBe(0);
    expect(d.meta().synchronisationPossible).toBe(true);
    const r = await d.cloner();
    expect(r).toMatchObject({ ok: true, message: 'Dépôt cloné.' });
    expect(existsSync(join(cible, 'offres', 'envoyees.md'))).toBe(true);
    expect(d.donnees.offres.length).toBeGreaterThan(10);
    expect(d.meta().dernierCommit).not.toBeNull();
    // Deuxième appel : rien à faire ; la synchronisation passe ensuite par git pull.
    expect((await d.cloner()).message).toBe('Dépôt déjà cloné.');
    expect((await d.synchroniser()).ok).toBe(true);
    await d.fermer();
  });

  it('le bouton Synchroniser clone aussi si le dossier est vide', async () => {
    const d = new Depot(join(tmp, 'volume-neuf'), join(tmp, 'data-clone2'), false, { url: join(tmp, 'origine.git'), branche: 'main' });
    const r = await d.synchroniser();
    expect(r.ok).toBe(true);
    expect(d.donnees.offres.length).toBeGreaterThan(10);
  });

  it('ne touche pas à un dossier non vide qui n’est pas un clone', async () => {
    const cible = join(tmp, 'volume-occupe');
    mkdirSync(cible);
    writeFileSync(join(cible, 'a-garder.txt'), 'x');
    const d = new Depot(cible, join(tmp, 'data-clone3'), false, { url: join(tmp, 'origine.git'), branche: 'main' });
    const r = await d.cloner();
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/pas vide/);
    expect(existsSync(join(cible, '.git'))).toBe(false);
    expect(d.donnees.avertissements[0]).toMatchObject({ fichier: '(clone)' });
  });

  it('signale un clone impossible sans planter (branche inexistante)', async () => {
    const d = new Depot(join(tmp, 'volume-branche'), join(tmp, 'data-clone4'), false, { url: join(tmp, 'origine.git'), branche: 'inexistante' });
    const r = await d.cloner();
    expect(r.ok).toBe(false);
    expect(d.donnees.avertissements[0].message).toMatch(/Clone de .* impossible/);
  });
});
