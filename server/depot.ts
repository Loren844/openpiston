// Accès au clone local du dépôt : clone initial, lecture, relecture automatique, `git pull`.
// Le dashboard ne modifie jamais les fichiers du dépôt (hors clone, synchronisation et éditeur de CV et de lettres,
// qui fait des commits locaux). Il ne pousse jamais rien de lui-même.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { watch, type FSWatcher } from 'chokidar';
import type { JeuDeDonnees, MetaDepot } from '../shared/types.ts';
import { construireJeu, type Lecteur } from './parse/index.ts';
import { GRANDS_GROUPES_PAR_DEFAUT, validerListes, type ListesEntreprises } from './parse/entreprises.ts';
import { Suivi, fusionner } from './suivi.ts';
import { Contacts } from './contacts.ts';
import { OffresManuelles } from './manuelles.ts';
import { Questions } from './questions.ts';
import { Carte } from './carte.ts';
import { Calendrier } from './calendrier.ts';
import { Checklist, FICHIER_CHECKLIST } from './checklist.ts';
import { SourcesVeille } from './sources-veille.ts';
import { Modeles } from './modeles.ts';
import { Pieces } from './pieces.ts';
import { Mails, type ConfigImapStockee } from './mails.ts';
import { FICHIER_FICHES_ENTREPRISES, FichesEntreprises, appliquerEntreprises } from './fiches-entreprises.ts';

const DOSSIERS = ['offres', 'cv', 'lettres'];
const TAILLE_MAX = 4 * 1024 * 1024;
/** Fichier présent à la racine du jeu de données d'exemple. */
export const MARQUEUR_EXEMPLE = 'EXEMPLE-DONNEES-FICTIVES.md';

const AIDE_ENTREPRISES =
  'Grands groupes (badge « grand groupe ») et cibles prioritaires (badge « cible prioritaire »). Entrées { "nom": "…", "alias": ["…"] }. Modifiable dans la page Profil ou ici ; relu automatiquement.';

export class LecteurFs implements Lecteur {
  constructor(private racine: string) {}

  lister(): string[] {
    const res: string[] = [];
    for (const f of this.lireDossier('')) res.push(f);
    for (const d of DOSSIERS) for (const f of this.lireDossier(d)) res.push(`${d}/${f}`);
    return res;
  }

  private lireDossier(d: string): string[] {
    const chemin = join(this.racine, d);
    if (!existsSync(chemin)) return [];
    return readdirSync(chemin, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name);
  }

  lire(chemin: string): string | null {
    const abs = this.resoudre(chemin);
    if (!abs) return null;
    try {
      if (statSync(abs).size > TAILLE_MAX) return null;
      return readFileSync(abs, 'utf8');
    } catch {
      return null;
    }
  }

  /** Chemin absolu d'un fichier du dépôt, ou null s'il sort du dépôt (lien symbolique, `..`). */
  resoudre(chemin: string): string | null {
    try {
      const racine = realpathSync(this.racine);
      const abs = realpathSync(join(racine, chemin));
      const rel = relative(racine, abs);
      if (rel.startsWith('..') || rel.split(sep).includes('..')) return null;
      return abs;
    } catch {
      return null;
    }
  }
}

/**
 * Assistant d'identification de git, écrit en ligne (exécuté par `sh -c`, aucun fichier) : il lit le jeton dans
 * l'environnement au moment où git le demande. Le jeton n'est ainsi jamais écrit sur disque, ni dans la
 * configuration, ni sur une ligne de commande, et cela fonctionne avec un /tmp monté en `noexec`.
 */
export const ASSISTANT_IDENTIFIANTS = '!f() { test "$1" = get || return 0; echo username=x-access-token; echo "password=$GIT_TOKEN"; }; f';

/** Environnement de git : dépôt d'un autre propriétaire accepté, jeton fourni à la demande s'il existe. */
export function environnementGit(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const config: [string, string][] = [
    // Le dépôt monté appartient souvent à un autre utilisateur que celui du conteneur.
    ['safe.directory', '*'],
  ];
  if (base.GIT_TOKEN) {
    // Valeur vide d'abord : ignore tout autre assistant configuré ailleurs.
    config.push(['credential.helper', ''], ['credential.helper', ASSISTANT_IDENTIFIANTS]);
  }
  const env: NodeJS.ProcessEnv = { ...base, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: String(config.length) };
  delete env.GIT_ASKPASS;
  config.forEach(([cle, valeur], i) => {
    env[`GIT_CONFIG_KEY_${i}`] = cle;
    env[`GIT_CONFIG_VALUE_${i}`] = valeur;
  });
  return env;
}

/** Identité des commits faits par le dashboard (éditeur, rebase des commits locaux). */
export interface IdentiteGit {
  nom: string;
  email: string;
}
let identite: IdentiteGit = { nom: 'OpenPiston (éditeur du dashboard)', email: 'openpiston@localhost' };
export function definirIdentiteGit(i: IdentiteGit) {
  identite = i;
}

export interface SortieGit {
  code: number;
  sortie: string;
  /** Sortie standard seule (non mélangée aux messages d'erreur). */
  stdout: string;
}

export function executerGit(depot: string, args: string[], delaiMs = 60_000): Promise<SortieGit> {
  const env = {
    ...environnementGit(process.env),
    GIT_AUTHOR_NAME: identite.nom,
    GIT_AUTHOR_EMAIL: identite.email,
    GIT_COMMITTER_NAME: identite.nom,
    GIT_COMMITTER_EMAIL: identite.email,
    // Jamais d'éditeur interactif (rebase, commit).
    GIT_EDITOR: 'true',
  };
  return new Promise((resolve) => {
    execFile('git', ['-C', depot, ...args], { timeout: delaiMs, env, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      resolve({ code, sortie: `${stdout}${stderr}`.trim(), stdout });
    });
  });
}

export class Depot {
  private jeu: JeuDeDonnees;
  private version = 0;
  private surveillant: FSWatcher | null = null;
  private minuterie: NodeJS.Timeout | null = null;
  private synchroEnCours = false;
  private dernierCommit: MetaDepot['dernierCommit'] = null;
  private estGit = false;
  readonly lecteur: LecteurFs;
  /** Saisies du dashboard, dans le dossier de données (jamais dans le dépôt). */
  readonly suivi: Suivi;
  /** Offres ajoutées à la main (/data/offres.json). */
  readonly manuelles: OffresManuelles;
  /** Contacts et réseau (/data/contacts.json). */
  readonly contacts: Contacts;
  /** Catégories, tags et notes par entreprise (/data/fiches-entreprises.json). */
  readonly fichesEntreprises: FichesEntreprises;
  /** Banque de questions d'entretien (/data/questions.json). */
  readonly questions: Questions;
  /** Point de départ et lieux placés à la main (/data/carte.json). */
  readonly carte: Carte;
  /** Jeton de l'abonnement calendrier (/data/calendrier.json, exclu des sauvegardes). */
  readonly calendrier: Calendrier;
  /** Checklist avant envoi configurable (/data/checklist.json). */
  readonly checklist: Checklist;
  /** Répertoire de sources de veille manuelle (/data/sources.json). */
  readonly sourcesVeille: SourcesVeille;
  /** Bibliothèque de modèles de messages et réponses ATS (/data/modeles.json). */
  readonly modeles: Modeles;
  /** Coffre à pièces annexes (/data/pieces.json + /data/pieces/). */
  readonly pieces: Pieces;
  /** Boîte de réception IMAP lecture seule (/data/mails.json + /data/imap.json). */
  readonly mails: Mails;
  private erreurClone: string | null = null;
  /** Conflit lors de la dernière synchronisation (vos commits locaux contre ceux du dépôt), ou null. */
  conflit: string | null = null;
  private file: Promise<unknown> = Promise.resolve();

  constructor(
    private racine: string,
    private dossierDonnees: string,
    private polling = false,
    /** Dépôt à cloner si le dossier ne contient pas encore de clone. */
    private distant: { url: string; branche: string } | null = null,
    configImapEnv: ConfigImapStockee | null = null,
  ) {
    this.lecteur = new LecteurFs(racine);
    this.suivi = new Suivi(dossierDonnees);
    this.manuelles = new OffresManuelles(dossierDonnees);
    this.contacts = new Contacts(dossierDonnees);
    this.fichesEntreprises = new FichesEntreprises(dossierDonnees);
    this.questions = new Questions(dossierDonnees);
    this.carte = new Carte(dossierDonnees);
    this.calendrier = new Calendrier(dossierDonnees);
    this.checklist = new Checklist(dossierDonnees);
    this.sourcesVeille = new SourcesVeille(dossierDonnees);
    this.modeles = new Modeles(dossierDonnees);
    this.pieces = new Pieces(dossierDonnees);
    this.mails = new Mails(dossierDonnees, configImapEnv);
    this.jeu = this.lire();
  }

  /** Données du dépôt seules, sans le suivi. */
  get donneesDepot(): JeuDeDonnees {
    return this.jeu;
  }

  /** Données du dépôt avec le suivi par-dessus (ce que voit l'interface). */
  get donnees(): JeuDeDonnees {
    const jeu = fusionner(this.jeu, this.suivi);
    const fiches = this.fichesEntreprises;
    const checklist = this.checklist.points;
    const avertissements = [...jeu.avertissements];
    if (fiches.erreur) avertissements.unshift({ fichier: FICHIER_FICHES_ENTREPRISES, message: fiches.erreur });
    if (this.checklist.erreur) avertissements.unshift({ fichier: FICHIER_CHECKLIST, message: this.checklist.erreur });
    return { ...jeu, offres: appliquerEntreprises(jeu.offres, fiches.fiches), checklist, avertissements };
  }

  /** Dossier du clone. */
  get dossier(): string {
    return this.racine;
  }

  get git(): boolean {
    return this.estGit;
  }

  /** Exécute `fn` seul : une synchronisation et un enregistrement ne se chevauchent jamais. */
  exclusif<T>(fn: () => Promise<T>): Promise<T> {
    const suite = this.file.then(fn, fn);
    this.file = suite.catch(() => {});
    return suite;
  }

  /** Exécute git dans le clone ; la sortie est masquée (jeton). */
  async commandeGit(args: string[], delaiMs?: number): Promise<SortieGit> {
    const r = await executerGit(this.racine, args, delaiMs);
    return { ...r, sortie: this.masquer(r.sortie) };
  }

  /** Nombre de commits en avance (locaux) et en retard (distants) sur la branche suivie, ou null sans branche suivie. */
  async ecart(): Promise<{ avance: number; retard: number } | null> {
    const r = await executerGit(this.racine, ['rev-list', '--left-right', '--count', 'HEAD...@{u}'], 10_000);
    if (r.code !== 0) return null;
    const [avance, retard] = r.stdout.trim().split(/\s+/).map(Number);
    return { avance: avance || 0, retard: retard || 0 };
  }

  get mode(): 'depot' | 'exemple' {
    return existsSync(join(this.racine, MARQUEUR_EXEMPLE)) ? 'exemple' : 'depot';
  }

  meta(): MetaDepot {
    this.suivi.charger(); // détecte une modification de suivi.json faite à la main
    if (this.manuelles.charger()) this.jeu = this.lire(); // idem pour offres.json
    return {
      version: this.jeu.version,
      luLe: this.jeu.luLe,
      mode: this.mode,
      dernierCommit: this.dernierCommit,
      synchronisationPossible: this.estGit || this.distant !== null,
      versionSuivi: this.suivi.version,
    };
  }

  /**
   * Grands groupes et cibles prioritaires : `/data/entreprises.json`, créé au premier démarrage (grands groupes
   * par défaut, aucune cible). Un fichier d'avant la 5.0 reçoit la clé `ciblesPrioritaires`, vide.
   */
  listesEntreprises(): { listes: ListesEntreprises; erreur: string | null } {
    const chemin = join(this.dossierDonnees, 'entreprises.json');
    try {
      if (!existsSync(chemin)) this.ecrireEntreprises({ grandsGroupes: GRANDS_GROUPES_PAR_DEFAUT, ciblesPrioritaires: [] });
      const brut = JSON.parse(readFileSync(chemin, 'utf8'));
      const { listes, migrer } = validerListes(brut);
      if (migrer) this.ecrireEntreprises(listes, brut as Record<string, unknown>);
      return { listes, erreur: null };
    } catch (e) {
      return {
        listes: { grandsGroupes: GRANDS_GROUPES_PAR_DEFAUT, ciblesPrioritaires: [] },
        erreur: `entreprises.json illisible (${(e as Error).message}) : liste par défaut utilisée, aucune cible prioritaire.`,
      };
    }
  }

  /** Écrit `entreprises.json` (atomique), en gardant les autres clés d'un fichier existant. */
  ecrireEntreprises(listes: ListesEntreprises, existant: Record<string, unknown> = {}): void {
    mkdirSync(this.dossierDonnees, { recursive: true });
    const chemin = join(this.dossierDonnees, 'entreprises.json');
    const contenu = {
      ...existant,
      _aide: AIDE_ENTREPRISES,
      grandsGroupes: listes.grandsGroupes,
      ciblesPrioritaires: listes.ciblesPrioritaires,
    };
    const temporaire = `${chemin}.${process.pid}.tmp`;
    writeFileSync(temporaire, JSON.stringify(contenu, null, 2) + '\n', { mode: 0o600 });
    renameSync(temporaire, chemin);
  }

  /** Remplace les deux listes (page Profil) et relit les offres. */
  modifierEntreprises(listes: ListesEntreprises): ListesEntreprises {
    const chemin = join(this.dossierDonnees, 'entreprises.json');
    let existant: Record<string, unknown> = {};
    try {
      const brut: unknown = JSON.parse(readFileSync(chemin, 'utf8'));
      if (brut && typeof brut === 'object' && !Array.isArray(brut)) existant = brut as Record<string, unknown>;
    } catch {
      // fichier absent ou illisible : il est remplacé
    }
    this.ecrireEntreprises(listes, existant);
    this.jeu = this.lire();
    return listes;
  }

  private lire(): JeuDeDonnees {
    this.version++;
    const { listes, erreur } = this.listesEntreprises();
    try {
      this.manuelles.charger();
      const jeu = construireJeu(this.lecteur, listes, this.version, this.manuelles.offres);
      if (this.manuelles.erreur) jeu.avertissements.unshift({ fichier: 'offres.json', message: this.manuelles.erreur });
      if (erreur) jeu.avertissements.unshift({ fichier: 'entreprises.json', message: erreur });
      if (this.erreurClone) jeu.avertissements.unshift({ fichier: '(clone)', message: this.erreurClone });
      if (!existsSync(this.racine)) jeu.avertissements.unshift({ fichier: this.racine, message: 'Dossier du dépôt introuvable.' });
      return jeu;
    } catch (e) {
      // Ne jamais planter sur un fichier mal formé : on garde les données précédentes.
      const precedent = this.jeu;
      const message = `Lecture du dépôt impossible : ${(e as Error).message}`;
      if (precedent) return { ...precedent, avertissements: [{ fichier: '(dépôt)', message }, ...precedent.avertissements] };
      return { offres: [], documents: [], documentsNonRattaches: [], avertissements: [{ fichier: '(dépôt)', message }], profilPresent: false, etatSuivi: { lectureSeule: false, erreur: null, nbSuivies: 0 }, luLe: new Date().toISOString(), version: this.version };
    }
  }

  /** Reconstruit les données après un changement des offres ajoutées à la main (sans relire git). */
  relireManuelles(): void {
    this.jeu = this.lire();
  }

  async recharger(): Promise<void> {
    this.jeu = this.lire();
    await this.lireCommit();
  }

  private async lireCommit() {
    if (!existsSync(join(this.racine, '.git'))) {
      this.estGit = false;
      this.dernierCommit = null;
      return;
    }
    const r = await executerGit(this.racine, ['log', '-1', '--format=%H%x1f%cI%x1f%s'], 10_000);
    this.estGit = r.code === 0;
    if (r.code === 0 && r.sortie) {
      const [hash, date, message] = r.sortie.split('\x1f');
      this.dernierCommit = { hash: hash.slice(0, 10), date, message };
    }
  }

  surveiller(): void {
    void this.surveillant?.close();
    const relire = () => {
      if (this.minuterie) clearTimeout(this.minuterie);
      this.minuterie = setTimeout(() => void this.recharger(), 400);
    };
    const cibles = [...DOSSIERS.map((d) => join(this.racine, d)), join(this.racine, 'profil.md'), join(this.dossierDonnees, 'entreprises.json')];
    this.surveillant = watch(cibles, {
      ignoreInitial: true,
      depth: 1,
      usePolling: this.polling,
      interval: 2000,
      ignored: (p: string) => p.includes(`${sep}.git`) || /\.(aux|log|out|swp|tmp)$/.test(p),
    });
    this.surveillant.on('all', relire);
  }

  async fermer() {
    await this.surveillant?.close();
    if (this.minuterie) clearTimeout(this.minuterie);
  }

  /** On n'affiche jamais une sortie qui contiendrait le jeton. */
  private masquer(sortie: string): string {
    return process.env.GIT_TOKEN ? sortie.split(process.env.GIT_TOKEN).join('***') : sortie;
  }

  private dejaClone(): boolean {
    return existsSync(join(this.racine, '.git'));
  }

  /** Un `.git` sans aucun commit, seul dans le dossier, est le reste d'un clone interrompu : on le retire. */
  private async nettoyerCloneInterrompu(): Promise<void> {
    if (!this.dejaClone()) return;
    const contenu = readdirSync(this.racine).filter((f) => f !== 'lost+found');
    if (contenu.length !== 1) return;
    const r = await executerGit(this.racine, ['rev-parse', '--verify', 'HEAD'], 10_000);
    if (r.code !== 0) rmSync(join(this.racine, '.git'), { recursive: true, force: true });
  }

  /**
   * Clone le dépôt distant si le dossier n'en contient pas encore. Ne touche jamais à un dossier
   * non vide qui ne serait pas un clone.
   */
  async cloner(): Promise<{ ok: boolean; message: string }> {
    if (!this.distant) return { ok: false, message: 'Aucun dépôt distant configuré (OPENPISTON_GIT_URL).' };
    mkdirSync(this.racine, { recursive: true });
    await this.nettoyerCloneInterrompu();
    if (this.dejaClone()) return { ok: true, message: 'Dépôt déjà cloné.' };
    const contenu = readdirSync(this.racine).filter((f) => f !== 'lost+found');
    let r: { code: number; sortie: string };
    if (contenu.length > 0) {
      r = { code: 1, sortie: `Le dossier ${this.racine} n’est pas vide et n’est pas un clone Git : rien n’a été cloné. Videz-le ou montez un dossier vide.` };
    } else {
      r = await executerGit(this.racine, ['clone', '--branch', this.distant.branche, '--', this.distant.url, '.'], 5 * 60_000);
      r.sortie = this.masquer(r.sortie);
    }
    this.erreurClone = r.code === 0 ? null : `Clone de ${this.distant.url} impossible : ${r.sortie || 'erreur inconnue'}`;
    await this.recharger();
    if (r.code === 0 && this.surveillant) this.surveiller();
    return { ok: r.code === 0, message: r.code === 0 ? 'Dépôt cloné.' : (this.erreurClone ?? '') };
  }

  /**
   * Récupère le dépôt distant. Sans commit local : avance rapide. Avec des commits faits par l'éditeur : ils sont
   * replacés après ceux du dépôt (rebase) ; en cas de conflit, rien ne change et le conflit est signalé.
   * Ne pousse jamais. Refuse si une synchronisation est déjà en cours.
   */
  async synchroniser(): Promise<{ ok: boolean; message: string }> {
    if (this.synchroEnCours) return { ok: false, message: 'Une synchronisation est déjà en cours.' };
    if (this.distant) await this.nettoyerCloneInterrompu();
    if (!this.dejaClone() && this.distant) {
      this.synchroEnCours = true;
      try {
        return await this.cloner();
      } finally {
        this.synchroEnCours = false;
      }
    }
    if (!this.estGit) return { ok: false, message: 'Ce dossier n’est pas un dépôt Git : synchronisation impossible.' };
    this.synchroEnCours = true;
    try {
      return await this.exclusif(async () => {
        const r = await this.recuperer();
        await this.recharger();
        return r;
      });
    } finally {
      this.synchroEnCours = false;
    }
  }

  private async recuperer(): Promise<{ ok: boolean; message: string }> {
    const f = await this.commandeGit(['fetch', '--quiet']);
    if (f.code !== 0) return { ok: false, message: f.sortie || 'Échec de git fetch.' };
    const e = await this.ecart();
    if (!e) return { ok: false, message: 'La branche locale ne suit aucune branche distante : synchronisation impossible.' };
    const locaux = e.avance > 0 ? ` ${e.avance} commit(s) local(aux) pas encore sur GitHub.` : '';
    if (e.retard === 0) {
      this.conflit = null;
      return { ok: true, message: `Déjà à jour.${locaux}` };
    }
    if (e.avance === 0) {
      const m = await this.commandeGit(['merge', '--ff-only', '@{u}']);
      if (m.code === 0) this.conflit = null;
      return { ok: m.code === 0, message: m.code === 0 ? `${e.retard} commit(s) récupéré(s).` : m.sortie || 'Échec de la mise à jour.' };
    }
    const r = await this.commandeGit(['rebase', '@{u}'], 120_000);
    if (r.code === 0) {
      this.conflit = null;
      return { ok: true, message: `${e.retard} commit(s) récupéré(s) ; vos ${e.avance} commit(s) local(aux) sont replacés après.` };
    }
    const fichiers = (await this.commandeGit(['diff', '--name-only', '--diff-filter=U'])).stdout.trim().split('\n').filter(Boolean);
    await this.commandeGit(['rebase', '--abort']);
    this.conflit =
      `Vos modifications locales et celles du dépôt touchent ${fichiers.length ? fichiers.join(', ') : 'les mêmes fichiers'}. ` +
      'Rien n’a été changé. Téléchargez le patch si vous voulez garder vos modifications, abandonnez vos commits locaux ' +
      '(une copie est aussi gardée sur le serveur), synchronisez, puis refaites-les dans l’éditeur.';
    return { ok: false, message: this.conflit };
  }
}
