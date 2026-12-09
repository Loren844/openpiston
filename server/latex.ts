// Compilation pdfLaTeX isolée, pour l'éditeur de CV et de lettres.
//
// Le source est écrit dans un dossier temporaire neuf ; pdflatex y tourne avec :
// - `-no-shell-escape` : aucune commande système (\write18) ;
// - `openin_any=p` / `openout_any=p` : pas de lecture ni d'écriture par chemin absolu ou `..` ;
// - un environnement minimal : ni GIT_TOKEN ni mot de passe (kpathsea développe `$VAR` dans les noms de fichiers) ;
// - un délai maximal, et une seule compilation à la fois (machine modeste).
// Les fichiers voisins du .tex (classe, image, \input) restent trouvables par TEXINPUTS.
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MessageLatex, ResultatCompilation } from '../shared/types.ts';

export class ErreurCompilation extends Error {
  constructor(
    readonly code: 400 | 404 | 409 | 429 | 503,
    message: string,
  ) {
    super(message);
  }
}

const PASSES_MAX = 3;
const APERCUS_GARDES = 8;
const TAILLE_SOURCE_MAX = 512 * 1024;
const RELANCE = /Rerun to get|Rerun LaTeX|Label\(s\) may have changed|Please rerun LaTeX/;

export const empreinte = (texte: string) => createHash('sha256').update(texte, 'utf8').digest('hex');

/** Lit les erreurs et avertissements d'un journal pdflatex (lancé avec -file-line-error). */
export function lireJournal(journal: string, principal?: string): { erreurs: MessageLatex[]; avertissements: MessageLatex[] } {
  const lignes = journal.split(/\r?\n/);
  const erreurs: MessageLatex[] = [];
  const avertissements: MessageLatex[] = [];
  const vus = new Set<string>();
  const ajouter = (liste: MessageLatex[], m: MessageLatex) => {
    const cle = `${m.ligne}|${m.message}`;
    if (vus.has(cle)) return;
    vus.add(cle);
    liste.push(m);
  };
  /** Ligne fautive (`l.12 \foo`) et extrait, dans les lignes qui suivent un message d'erreur. */
  const contexte = (depuis: number) => {
    for (let j = depuis; j < Math.min(lignes.length, depuis + 12); j++) {
      const m = /^l\.(\d+)\s?(.*)$/.exec(lignes[j]);
      if (m) return { ligne: Number(m[1]), extrait: m[2].trim() || null };
    }
    return { ligne: null, extrait: null };
  };

  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    const fl = /^(?:\.\/)?([^:\s]+\.(?:tex|sty|cls)):(\d+): (.*)$/.exec(l);
    if (fl) {
      const ctx = contexte(i + 1);
      ajouter(erreurs, { fichier: fl[1] === principal ? null : fl[1], ligne: Number(fl[2]), message: fl[3].trim(), extrait: ctx.extrait });
      continue;
    }
    if (l.startsWith('! ')) {
      const ctx = contexte(i + 1);
      ajouter(erreurs, { fichier: null, ligne: ctx.ligne, message: l.slice(2).trim(), extrait: ctx.extrait });
      continue;
    }
    const w = /^(?:LaTeX|Package (\S+)) Warning: (.*)$/.exec(l);
    if (w) {
      // Un avertissement peut continuer sur les lignes suivantes, indentées.
      let texte = w[2];
      for (let j = i + 1; j < lignes.length && /^\(\S+\)\s|^\s{4,}\S/.test(lignes[j]); j++) texte += ` ${lignes[j].replace(/^\(\S+\)\s+/, '').trim()}`;
      const ligne = /on input line (\d+)/.exec(texte);
      ajouter(avertissements, {
        fichier: null,
        ligne: ligne ? Number(ligne[1]) : null,
        message: (w[1] ? `${w[1]} : ` : '') + texte.replace(/\s*on input line \d+\.?/, '').trim(),
        extrait: null,
      });
      continue;
    }
    const box = /^(Overfull|Underfull) \\[hv]box \(([^)]*)\).*?(?:at lines? (\d+)(?:--\d+)?)?$/.exec(l);
    if (box && box[1] === 'Overfull') {
      // Texte qui déborde de la marge : utile sur un CV. Les « Underfull » sont ignorés (bruit).
      ajouter(avertissements, { fichier: null, ligne: box[3] ? Number(box[3]) : null, message: `Dépassement de la marge (${box[2]})`, extrait: null });
    }
  }
  // Messages génériques de fin (« Emergency stop », « Fatal error ») : inutiles s'il y a une vraie erreur.
  const generique = (m: MessageLatex) => /^(Emergency stop|==> Fatal error occurred|Job aborted)/.test(m.message);
  const utiles = erreurs.filter((m) => !generique(m));
  return { erreurs: (utiles.length ? utiles : erreurs).slice(0, 30), avertissements: avertissements.slice(0, 30) };
}

/** Nom de fichier sûr pour la compilation (le nom compte pour \jobname). */
export function nomDeTravail(nom: string): string {
  const base = nom.replace(/\.tex$/i, '').replace(/[^\w.-]/g, '_').replace(/^\.+/, '');
  return (base || 'document').slice(0, 120);
}

interface Apercu {
  chemin: string;
  dossier: string;
  empreinte: string;
  creeLe: number;
}

export class Compilateur {
  private occupe = false;
  private apercus = new Map<string, Apercu>();
  private dispo: Promise<string | null> | null = null;
  private readonly racine: string;

  constructor(
    racine = join(tmpdir(), 'openpiston-latex'),
    private commande = process.env.OPENPISTON_PDFLATEX || process.env.VEILLE_PDFLATEX || 'pdflatex',
    private delaiMs = 30_000,
  ) {
    this.racine = racine;
  }

  /** Version de pdflatex, ou null s'il n'est pas installé. Mis en cache. */
  version(): Promise<string | null> {
    this.dispo ??= new Promise((resolve) => {
      execFile(this.commande, ['--version'], { timeout: 10_000, env: this.environnement(tmpdir(), []) }, (err, stdout) => {
        resolve(err ? null : (stdout.split('\n')[0]?.trim() ?? null));
      });
    });
    return this.dispo;
  }

  private environnement(dossier: string, recherche: string[]): NodeJS.ProcessEnv {
    return {
      PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin',
      HOME: dossier,
      LANG: 'C.UTF-8',
      TEXMFVAR: join(this.racine, 'texmf-var'),
      // Le dossier de travail, puis les dossiers du dépôt, puis les chemins par défaut (`:` final).
      TEXINPUTS: ['.', ...recherche].join(':') + ':',
      openin_any: 'p',
      openout_any: 'p',
      shell_escape: 'f',
      // Journal sans retour à la ligne forcé : plus simple à lire.
      max_print_line: '10000',
      error_line: '254',
      half_error_line: '238',
    };
  }

  private executer(dossier: string, nom: string, recherche: string[]): Promise<{ code: number; delai: boolean }> {
    return new Promise((resolve) => {
      execFile(
        this.commande,
        ['-no-shell-escape', '-interaction=nonstopmode', '-halt-on-error', '-file-line-error', `${nom}.tex`],
        { cwd: dossier, timeout: this.delaiMs, killSignal: 'SIGKILL', env: this.environnement(dossier, recherche), maxBuffer: 8 * 1024 * 1024 },
        (err) => {
          const e = err as (Error & { code?: unknown; killed?: boolean }) | null;
          resolve({ code: e ? (typeof e.code === 'number' ? e.code : 1) : 0, delai: !!e?.killed });
        },
      );
    });
  }

  /**
   * Compile `source`. `recherche` : dossiers absolus où chercher les fichiers inclus (celui du .tex en premier).
   * Ne lève une erreur que si la compilation ne peut pas être lancée.
   */
  async compiler(source: string, nom: string, recherche: string[]): Promise<ResultatCompilation> {
    if (Buffer.byteLength(source, 'utf8') > TAILLE_SOURCE_MAX) throw new ErreurCompilation(400, 'Source trop volumineux (512 Ko au plus).');
    const version = await this.version();
    if (!version) throw new ErreurCompilation(503, 'pdflatex n’est pas installé dans ce conteneur : compilation impossible.');
    if (this.occupe) throw new ErreurCompilation(429, 'Une compilation est déjà en cours. Réessayez dans un instant.');
    this.occupe = true;
    const debut = Date.now();
    const id = randomBytes(12).toString('hex');
    const dossier = join(this.racine, id);
    const travail = nomDeTravail(nom);
    try {
      mkdirSync(dossier, { recursive: true });
      writeFileSync(join(dossier, `${travail}.tex`), source);
      let passes = 0;
      let r = { code: 1, delai: false };
      let journal = '';
      do {
        r = await this.executer(dossier, travail, recherche);
        passes++;
        journal = existsSync(join(dossier, `${travail}.log`)) ? readFileSync(join(dossier, `${travail}.log`), 'utf8') : '';
      } while (r.code === 0 && !r.delai && passes < PASSES_MAX && RELANCE.test(journal));

      const { erreurs, avertissements } = lireJournal(journal, `${travail}.tex`);
      const pdf = join(dossier, `${travail}.pdf`);
      const ok = r.code === 0 && !r.delai && existsSync(pdf);
      if (r.delai) erreurs.unshift({ fichier: null, ligne: null, message: `Compilation interrompue après ${Math.round(this.delaiMs / 1000)} s (boucle sans fin ?).`, extrait: null });
      else if (!ok && erreurs.length === 0) erreurs.push({ fichier: null, ligne: null, message: 'La compilation a échoué sans message lisible : voir le journal.', extrait: null });

      let apercu: string | null = null;
      if (ok) {
        apercu = id;
        this.apercus.set(id, { chemin: pdf, dossier, empreinte: empreinte(source), creeLe: Date.now() });
        this.elaguer();
      } else {
        rmSync(dossier, { recursive: true, force: true });
      }
      return {
        ok,
        apercu,
        empreinte: empreinte(source),
        erreurs: ok ? [] : erreurs,
        avertissements,
        passes,
        dureeMs: Date.now() - debut,
        // La fin du journal suffit à comprendre une erreur ; il peut être long.
        journal: journal.split('\n').slice(-150).join('\n'),
        version,
      };
    } finally {
      this.occupe = false;
    }
  }

  /** PDF d'un aperçu récent, avec l'empreinte du source compilé. */
  apercu(id: string): Apercu | null {
    if (!/^[0-9a-f]{24}$/.test(id)) return null;
    const a = this.apercus.get(id);
    return a && existsSync(a.chemin) ? a : null;
  }

  private elaguer() {
    const tries = [...this.apercus.entries()].sort((a, b) => b[1].creeLe - a[1].creeLe);
    for (const [id, a] of tries.slice(APERCUS_GARDES)) {
      rmSync(a.dossier, { recursive: true, force: true });
      this.apercus.delete(id);
    }
  }

  /** Supprime tous les aperçus (arrêt du serveur, tests). */
  vider() {
    for (const a of this.apercus.values()) rmSync(a.dossier, { recursive: true, force: true });
    this.apercus.clear();
  }
}
