// Éditeur de CV et de lettres : lecture d'un .tex du dépôt, compilation, enregistrement avec un commit local.
//
// Règles :
// - seuls les fichiers `cv/*.tex`, `lettres/*.tex` et `profil.md` du dépôt sont lus et écrits ;
// - profil.md (Markdown) n'a pas de PDF : il est enregistré tel quel, toujours avec un commit local ;
// - on n'enregistre que ce qui vient d'être compilé sans erreur : le .tex et son PDF partent ensemble dans un
//   seul commit, pour que le PDF affiché dans la vérification corresponde toujours au source ;
// - si le fichier a changé depuis son ouverture (synchronisation, agent), l'enregistrement est refusé ;
// - le commit reste local. L'envoi sur GitHub est un geste manuel, autorisé seulement par OPENPISTON_PUSH_MANUEL.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { CommitGit, EtatEditeur, FichierTex, ResultatEnregistrement } from '../shared/types.ts';
import type { Depot } from './depot.ts';
import { Compilateur, empreinte, ErreurCompilation } from './latex.ts';
import { ajouterContact, ErreurProfil, remplacerContact, valeurSaisie } from './parse/contacts.ts';

export { ErreurCompilation as ErreurEditeur };

const CHEMIN_TEX = /^(cv|lettres)\/[^/\\\x00-\x1f]+\.tex$/;
export const CHEMIN_PROFIL = 'profil.md';
const TAILLE_MAX = 512 * 1024;
const SEP = '\x1f';
const FORMAT_LOG = ['%H', '%cI', '%an', '%s'].join('%x1f');

function ecrireAtomique(chemin: string, contenu: string | Buffer) {
  const tmp = join(dirname(chemin), `.${basename(chemin)}.openpiston-${process.pid}.tmp`);
  writeFileSync(tmp, contenu);
  renameSync(tmp, chemin);
}

function copierAtomique(source: string, cible: string) {
  const tmp = join(dirname(cible), `.${basename(cible)}.openpiston-${process.pid}.tmp`);
  copyFileSync(source, tmp);
  renameSync(tmp, cible);
}

/** Message de commit sur une ligne, sans caractère de contrôle. */
export function messageCommit(saisi: unknown, chemin: string): string {
  const propre = typeof saisi === 'string' ? saisi.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 200) : '';
  return propre || `Modifie ${chemin} depuis l’éditeur OpenPiston`;
}

type Format = FichierTex['format'];

function lireCommits(sortie: string, locaux: Set<string>): CommitGit[] {
  return sortie
    .split('\n')
    .filter(Boolean)
    .map((l) => {
      const [hash, date, auteur, message] = l.split(SEP);
      return { hash: hash.slice(0, 10), date, auteur, message, local: locaux.has(hash) };
    });
}

export class Editeur {
  constructor(
    private depot: Depot,
    readonly compilateur: Compilateur,
    private options: { pushManuel: boolean; dossierSauvegardes: string },
  ) {}

  /** Chemin validé et résolu dans le dépôt, ou erreur 400/404. */
  private resoudre(chemin: unknown): { rel: string; abs: string; format: Format } {
    const profil = chemin === CHEMIN_PROFIL;
    if (typeof chemin !== 'string' || (!profil && !CHEMIN_TEX.test(chemin)) || chemin.split('/').includes('..')) {
      throw new ErreurCompilation(400, 'Seuls profil.md et les fichiers .tex des dossiers cv/ et lettres/ peuvent être ouverts.');
    }
    const abs = this.depot.lecteur.resoudre(chemin);
    if (!abs || !existsSync(abs) || !statSync(abs).isFile()) throw new ErreurCompilation(404, `Fichier introuvable : ${chemin}`);
    return { rel: chemin, abs, format: profil ? 'markdown' : 'latex' };
  }

  /** Hash complets des commits locaux (pas encore sur la branche suivie). */
  private async hashLocaux(): Promise<Set<string>> {
    const r = await this.depot.commandeGit(['rev-list', '@{u}..HEAD'], 10_000);
    return new Set(r.code === 0 ? r.stdout.split('\n').filter(Boolean) : []);
  }

  async etat(): Promise<EtatEditeur> {
    const git = this.depot.git;
    let commitsLocaux: CommitGit[] = [];
    let branche: string | null = null;
    if (git) {
      const b = await this.depot.commandeGit(['rev-parse', '--abbrev-ref', 'HEAD'], 10_000);
      branche = b.code === 0 ? b.stdout.trim() : null;
      const r = await this.depot.commandeGit(['log', `--format=${FORMAT_LOG}`, '--name-only', '@{u}..HEAD'], 10_000);
      if (r.code === 0) commitsLocaux = this.lireAvecFichiers(r.stdout);
    }
    return { compilateur: await this.compilateur.version(), git, branche, commitsLocaux, pushManuel: this.options.pushManuel, conflit: this.depot.conflit };
  }

  /** Sortie de `git log --name-only` : un en-tête par commit, puis ses fichiers. */
  private lireAvecFichiers(sortie: string): CommitGit[] {
    const res: CommitGit[] = [];
    for (const l of sortie.split('\n')) {
      if (l.includes(SEP)) {
        const [hash, date, auteur, message] = l.split(SEP);
        res.push({ hash: hash.slice(0, 10), date, auteur, message, local: true, fichiers: [] });
      } else if (l.trim() && res.length) res[res.length - 1].fichiers!.push(l.trim());
    }
    return res;
  }

  async lire(chemin: unknown): Promise<FichierTex> {
    const { rel, abs, format } = this.resoudre(chemin);
    if (statSync(abs).size > TAILLE_MAX) throw new ErreurCompilation(400, 'Fichier trop volumineux pour l’éditeur (512 Ko au plus).');
    const contenu = readFileSync(abs, 'utf8');
    const doc = this.depot.donneesDepot.documents.find((d) => d.tex === rel) ?? null;
    const pdf = rel.replace(/\.tex$/, '.pdf');
    let historique: CommitGit[] = [];
    if (this.depot.git) {
      const locaux = await this.hashLocaux();
      const r = await this.depot.commandeGit(['log', '-n', '8', `--format=${FORMAT_LOG}`, '--', rel], 10_000);
      if (r.code === 0) historique = lireCommits(r.stdout, locaux);
    }
    const compilateur = format === 'latex' ? await this.compilateur.version() : 'inutile';
    const raison = !this.depot.git
      ? format === 'latex'
        ? 'Le dossier du dépôt n’est pas un clone Git : vous pouvez compiler, pas enregistrer.'
        : 'Le dossier du dépôt n’est pas un clone Git : lecture seule.'
      : !compilateur
        ? 'pdflatex n’est pas installé : impossible de compiler, donc d’enregistrer.'
        : null;
    return {
      chemin: rel,
      contenu,
      empreinte: empreinte(contenu),
      documentId: doc?.id ?? null,
      type: format === 'markdown' ? 'profil' : rel.startsWith('cv/') ? 'cv' : 'lettre',
      format,
      pdf: format === 'latex' && existsSync(join(dirname(abs), basename(pdf))) ? pdf : null,
      enregistrable: raison === null,
      raison,
      historique,
    };
  }

  /** Compile un source pour le fichier `chemin` (les fichiers voisins restent accessibles). */
  async compiler(chemin: unknown, source: unknown) {
    const { rel, abs, format } = this.resoudre(chemin);
    if (format !== 'latex') throw new ErreurCompilation(400, `${rel} n’a pas besoin d’être compilé.`);
    if (typeof source !== 'string') throw new ErreurCompilation(400, 'Source manquant.');
    return this.compilateur.compiler(source, basename(rel), [dirname(abs), this.depot.dossier]);
  }

  /** Version enregistrée d'un fichier à un commit donné (pour comparer). */
  async versionAuCommit(chemin: unknown, hash: unknown): Promise<string> {
    const { rel } = this.resoudre(chemin);
    if (typeof hash !== 'string' || !/^[0-9a-f]{7,40}$/.test(hash)) throw new ErreurCompilation(400, 'Commit invalide.');
    const r = await this.depot.commandeGit(['show', `${hash}:${rel}`], 10_000);
    if (r.code !== 0) throw new ErreurCompilation(404, 'Ce fichier n’existe pas dans ce commit.');
    return r.stdout;
  }

  async enregistrer(corps: unknown): Promise<ResultatEnregistrement> {
    const c = (corps ?? {}) as Record<string, unknown>;
    const { rel, abs, format } = this.resoudre(c.chemin);
    const source = c.source;
    if (typeof source !== 'string') throw new ErreurCompilation(400, 'Source manquant.');
    if (Buffer.byteLength(source, 'utf8') > TAILLE_MAX) throw new ErreurCompilation(400, 'Source trop volumineux (512 Ko au plus).');
    if (!this.depot.git) throw new ErreurCompilation(409, 'Le dossier du dépôt n’est pas un clone Git : enregistrement impossible.');
    let pdf: string | undefined;
    if (format === 'latex') {
      const apercu = typeof c.apercu === 'string' ? this.compilateur.apercu(c.apercu) : null;
      if (!apercu || apercu.empreinte !== empreinte(source)) {
        throw new ErreurCompilation(409, 'Compilez d’abord la version à enregistrer : le .tex et son PDF sont enregistrés ensemble.');
      }
      pdf = apercu.chemin;
    }
    const commit = await this.ecrireEtCommiter({ rel, abs, empreinteBase: c.empreinteBase, message: messageCommit(c.message, rel), contenu: () => source, pdf });
    return { commit, fichier: await this.lire(rel) };
  }

  /**
   * Modifie une coordonnée de profil.md depuis la page Profil (commit local) :
   * `remplacer` change un texte exact de la section de contact, `ajouter` y ajoute une ligne.
   */
  async modifierProfil(corps: unknown): Promise<CommitGit> {
    const c = (corps ?? {}) as Record<string, unknown>;
    const { rel, abs } = this.resoudre(CHEMIN_PROFIL);
    if (!this.depot.git) throw new ErreurCompilation(409, 'Le dossier du dépôt n’est pas un clone Git : profil.md est en lecture seule.');
    const libelle = typeof c.libelle === 'string' ? c.libelle.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 40) : '';
    let transformer: (md: string) => string;
    let message: string;
    if (c.action === 'remplacer') {
      transformer = (md) => remplacerContact(md, c.ancien, c.nouveau);
      message = `Profil : met à jour ${libelle || 'une coordonnée'}`;
    } else if (c.action === 'ajouter') {
      const l = this.convertir(() => valeurSaisie(c.libelle, 'Libellé', 40));
      transformer = (md) => ajouterContact(md, c.libelle, c.valeur);
      message = `Profil : ajoute ${l}`;
    } else {
      throw new ErreurCompilation(400, 'Action attendue : « remplacer » ou « ajouter ».');
    }
    return this.ecrireEtCommiter({ rel, abs, empreinteBase: c.empreinte, message, contenu: (md) => this.convertir(() => transformer(md)) });
  }

  private convertir<T>(fn: () => T): T {
    try {
      return fn();
    } catch (e) {
      if (e instanceof ErreurProfil) throw new ErreurCompilation(e.code, e.message);
      throw e;
    }
  }

  /**
   * Écrit un fichier (et le PDF compilé d'un .tex) puis fait un commit local, sous le verrou du dépôt.
   * Refusé si le fichier a changé depuis sa lecture ; tout est remis en l'état si le commit échoue.
   */
  private ecrireEtCommiter(o: { rel: string; abs: string; empreinteBase: unknown; message: string; contenu: (actuel: string) => string; pdf?: string }): Promise<CommitGit> {
    const { rel, abs } = o;
    return this.depot.exclusif(async () => {
      const actuel = readFileSync(abs, 'utf8');
      if (empreinte(actuel) !== o.empreinteBase) {
        throw new ErreurCompilation(
          409,
          'Le fichier a changé depuis son ouverture (synchronisation ou agent). Vos modifications sont gardées dans le brouillon : rechargez pour comparer.',
        );
      }
      const source = o.contenu(actuel);
      if (actuel === source) throw new ErreurCompilation(400, 'Aucune modification à enregistrer.');
      const pdfAbs = abs.replace(/\.tex$/, '.pdf');
      const pdfRel = rel.replace(/\.tex$/, '.pdf');
      const ancienPdf = o.pdf && existsSync(pdfAbs) ? readFileSync(pdfAbs) : null;
      // Un PDF ignoré par .gitignore est écrit mais pas ajouté au commit.
      const pdfIgnore = !o.pdf || (await this.depot.commandeGit(['check-ignore', '-q', '--', pdfRel], 10_000)).code === 0;
      const chemins = pdfIgnore ? [rel] : [rel, pdfRel];

      const restaurer = async () => {
        ecrireAtomique(abs, actuel);
        if (o.pdf) {
          if (ancienPdf) ecrireAtomique(pdfAbs, ancienPdf);
          else if (existsSync(pdfAbs)) unlinkSync(pdfAbs);
        }
        await this.depot.commandeGit(['reset', '-q', '--', ...chemins], 10_000);
      };

      ecrireAtomique(abs, source);
      if (o.pdf) copierAtomique(o.pdf, pdfAbs);
      const ajout = await this.depot.commandeGit(['add', '--', ...chemins], 30_000);
      const commit = ajout.code === 0 ? await this.depot.commandeGit(['commit', '--no-verify', '-q', '-m', o.message, '--', ...chemins], 30_000) : ajout;
      if (commit.code !== 0) {
        await restaurer();
        throw new ErreurCompilation(409, `Commit impossible, fichiers remis en l’état : ${commit.sortie || 'erreur inconnue'}`);
      }
      const r = await this.depot.commandeGit(['log', '-1', `--format=${FORMAT_LOG}`], 10_000);
      await this.depot.recharger();
      const [info] = lireCommits(r.stdout, new Set([r.stdout.split(SEP)[0]]));
      return { ...info, fichiers: chemins };
    });
  }

  /** Commits locaux au format patch (`git format-patch`), pour les garder ou les appliquer ailleurs. */
  async patch(): Promise<string> {
    if (!this.depot.git) throw new ErreurCompilation(409, 'Le dossier du dépôt n’est pas un clone Git.');
    const r = await this.depot.commandeGit(['format-patch', '--stdout', '@{u}..HEAD'], 30_000);
    if (r.code !== 0) throw new ErreurCompilation(409, r.sortie || 'Export impossible.');
    return r.stdout;
  }

  /** Abandonne les commits locaux, après en avoir gardé une copie dans /data/sauvegardes. */
  async abandonner(): Promise<{ sauvegarde: string | null; message: string }> {
    return this.depot.exclusif(async () => {
      const e = await this.depot.ecart();
      if (!e) throw new ErreurCompilation(409, 'La branche locale ne suit aucune branche distante.');
      if (e.avance === 0) return { sauvegarde: null, message: 'Aucun commit local à abandonner.' };
      const patch = await this.patch();
      mkdirSync(this.options.dossierSauvegardes, { recursive: true });
      const nom = `commits-locaux-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.patch`;
      writeFileSync(join(this.options.dossierSauvegardes, nom), patch, { mode: 0o600 });
      const r = await this.depot.commandeGit(['reset', '--hard', '-q', '@{u}'], 30_000);
      if (r.code !== 0) throw new ErreurCompilation(409, r.sortie || 'Abandon impossible.');
      this.depot.conflit = null;
      await this.depot.recharger();
      return { sauvegarde: nom, message: `${e.avance} commit(s) abandonné(s). Copie gardée dans /data/sauvegardes/${nom}.` };
    });
  }

  /** Envoi manuel sur GitHub, seulement si OPENPISTON_PUSH_MANUEL=oui. Jamais appelé automatiquement. */
  async pousser(): Promise<{ ok: boolean; message: string }> {
    if (!this.options.pushManuel) throw new ErreurCompilation(409, 'L’envoi sur GitHub est désactivé (OPENPISTON_PUSH_MANUEL).');
    return this.depot.exclusif(async () => {
      const e = await this.depot.ecart();
      if (!e) throw new ErreurCompilation(409, 'La branche locale ne suit aucune branche distante.');
      if (e.avance === 0) return { ok: true, message: 'Rien à envoyer.' };
      const r = await this.depot.commandeGit(['push', '--porcelain', 'origin', 'HEAD:refs/heads/' + (await this.brancheSuivie())], 120_000);
      if (r.code !== 0) {
        const refus = /rejected|non-fast-forward|fetch first/i.test(r.sortie);
        const droits = /403|denied|not permitted|Write access/i.test(r.sortie);
        return {
          ok: false,
          message: refus
            ? 'GitHub a refusé : le dépôt a avancé entre-temps. Synchronisez, puis réessayez.'
            : droits
              ? 'GitHub a refusé l’accès : le jeton GIT_TOKEN doit avoir le droit « Contents : Read and write » sur ce dépôt.'
              : r.sortie || 'Échec de git push.',
        };
      }
      await this.depot.commandeGit(['fetch', '--quiet'], 60_000);
      await this.depot.recharger();
      return { ok: true, message: `${e.avance} commit(s) envoyé(s) sur GitHub.` };
    });
  }

  private async brancheSuivie(): Promise<string> {
    const r = await this.depot.commandeGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'], 10_000);
    const nom = r.stdout.trim().replace(/^[^/]+\//, '');
    if (r.code !== 0 || !nom) throw new ErreurCompilation(409, 'Branche distante introuvable.');
    return nom;
  }
}
