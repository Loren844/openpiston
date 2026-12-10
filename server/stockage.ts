// Fichier JSON de /data commun aux ajouts de la v6 (fiches d'entreprise, questions, carte).
// Même sûreté que suivi.json et contacts.json : écriture atomique (fichier temporaire puis renommage, mode 600),
// relecture quand le fichier change sur disque, et un fichier illisible n'est jamais écrasé (lecture seule, 423).
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ErreurSuivi } from './suivi.ts';

export const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Ligne de texte nettoyée (caractères de contrôle remplacés), null si vide. */
export function ligne(v: unknown, nom: string, max: number, obligatoire = false): string | null {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) {
    if (obligatoire) throw new ErreurSuivi(400, `${nom} obligatoire.`);
    return null;
  }
  if (typeof v !== 'string') throw new ErreurSuivi(400, `${nom} : texte attendu.`);
  const t = v.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
  if (t.length > max) throw new ErreurSuivi(400, `${nom} trop long (${max} caractères au plus).`);
  return t;
}

/** Texte sur plusieurs lignes (Markdown), chaîne vide si absent. */
export function texte(v: unknown, nom: string, max: number): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new ErreurSuivi(400, `${nom} : texte attendu.`);
  if (v.length > max) throw new ErreurSuivi(400, `${nom} trop long (${max} caractères au plus).`);
  return v.replace(/\r\n?/g, '\n').trim();
}

/** Liste de courtes chaînes, sans doublon (casse ignorée), dans l'ordre saisi. */
export function listeCourte(v: unknown, nom: string, maxElements: number, maxLongueur: number): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ErreurSuivi(400, `${nom} : liste attendue.`);
  const vus = new Set<string>();
  const res: string[] = [];
  for (const e of v) {
    const t = ligne(e, nom, maxLongueur);
    if (!t) continue;
    const k = t.toLocaleLowerCase('fr');
    if (vus.has(k)) continue;
    vus.add(k);
    res.push(t);
  }
  if (res.length > maxElements) throw new ErreurSuivi(400, `${nom} : ${maxElements} au plus.`);
  return res;
}

export class StockJson<T> {
  private valeur: T;
  private empreinte = '';
  erreur: string | null = null;

  /**
   * @param cle nom de la clé qui porte les données dans le fichier (`{ "version": 1, "<cle>": … }`)
   * @param relire valide le contenu lu ; lève une erreur s'il est invalide
   * @param effet ce qui est masqué tant que le fichier est illisible (message d'erreur)
   */
  constructor(
    private dossier: string,
    readonly fichier: string,
    private cle: string,
    private vide: () => T,
    private relire: (brut: unknown) => T,
    private effet: string,
  ) {
    this.valeur = vide();
    this.charger();
  }

  get chemin(): string {
    return join(this.dossier, this.fichier);
  }

  /** Relit le fichier s'il a changé sur disque. */
  charger(): void {
    if (!existsSync(this.chemin)) {
      this.valeur = this.vide();
      this.empreinte = '';
      this.erreur = null;
      return;
    }
    const st = statSync(this.chemin);
    const empreinte = `${st.mtimeMs}:${st.size}`;
    if (empreinte === this.empreinte) return;
    this.empreinte = empreinte;
    try {
      const brut = JSON.parse(readFileSync(this.chemin, 'utf8'));
      if (!estObjet(brut) || !(this.cle in brut)) throw new Error(`clé « ${this.cle} » absente`);
      this.valeur = this.relire(brut[this.cle]);
      this.erreur = null;
    } catch (e) {
      this.valeur = this.vide();
      this.erreur = `${this.fichier} illisible (${(e as Error).message}) : ${this.effet} tant qu’il n’est pas corrigé.`;
    }
  }

  /** Relit le fichier sans tenir compte de l'empreinte (après une restauration). */
  recharger(): void {
    this.empreinte = '';
    this.charger();
  }

  get donnees(): T {
    this.charger();
    return this.valeur;
  }

  /** Données à modifier : refuse (423) si le fichier est illisible. */
  protected modifiables(): T {
    this.charger();
    if (this.erreur) throw new ErreurSuivi(423, this.erreur);
    return this.valeur;
  }

  protected ecrire(valeur: T): void {
    mkdirSync(this.dossier, { recursive: true });
    const tmp = `${this.chemin}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 1, [this.cle]: valeur }, null, 2) + '\n', { mode: 0o600 });
    renameSync(tmp, this.chemin);
    this.valeur = valeur;
    const st = statSync(this.chemin);
    this.empreinte = `${st.mtimeMs}:${st.size}`;
  }
}
