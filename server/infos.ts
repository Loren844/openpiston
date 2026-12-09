// Ce qui est ajouté à la main dans la page Profil, dans /data (jamais dans le dépôt) :
// - /data/infos.json : coordonnées et liens en plus de profil.md, sources de CV, CV principal ;
// - /data/cv/<id>.pdf : CV importés.
// Un CV « lien » n'est jamais téléchargé par OpenPiston (aucun appel à un service externe) : il est seulement
// affiché, ouvert dans un nouvel onglet par vous, ou copié.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { InfoPerso, SourceCv } from '../shared/types.ts';
import { ErreurSuivi } from './suivi.ts';

export const FICHIER_INFOS = 'infos.json';
export const DOSSIER_CV = 'cv';
export const TAILLE_MAX_CV = 10 * 1024 * 1024;
const MAX = 30;
const MAX_CV = 20;
const RE_ID = /^[0-9a-f]{16}$/;
const RE_PRINCIPAL = /^(depot:[^\s]{1,200}|[0-9a-f]{16})$/;

export interface LienPerso {
  libelle: string;
  valeur: string;
}

export interface DonneesInfos {
  liens: LienPerso[];
  cvs: SourceCv[];
  /** Id du CV principal (`depot:<document>` ou id d'une source), ou null : le CV de base du dépôt. */
  principal: string | null;
}

/** Type et adresse cliquable d'une valeur saisie (e-mail, téléphone, lien). */
export function decrire(l: LienPerso): InfoPerso {
  const v = l.valeur.trim();
  let type: InfoPerso['type'] = 'autre';
  let url: string | null = null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    type = 'email';
    url = `mailto:${v}`;
  } else if (/^\+?[\d\s.()-]{8,}$/.test(v)) {
    type = 'telephone';
    url = `tel:${v.replace(/[^\d+]/g, '')}`;
  } else if (/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(v)) {
    url = /^https?:\/\//i.test(v) ? v : `https://${v}`;
    type = /linkedin\.com\/in\//i.test(v) ? 'linkedin' : /github\.com\//i.test(v) ? 'github' : /gitlab\.com\//i.test(v) ? 'gitlab' : 'site';
  }
  return { type, libelle: l.libelle.trim(), valeur: v, url, origine: 'ajout' };
}

export function validerLiens(brut: unknown): LienPerso[] {
  if (typeof brut !== 'object' || brut === null || !Array.isArray((brut as { liens?: unknown }).liens)) {
    throw new ErreurSuivi(400, 'Corps attendu : { "liens": [{ "libelle": "…", "valeur": "…" }] }.');
  }
  const liens = (brut as { liens: unknown[] }).liens;
  if (liens.length > MAX) throw new ErreurSuivi(400, `${MAX} éléments au plus.`);
  return liens.map((l, i) => {
    const o = l as Partial<LienPerso>;
    if (typeof o?.libelle !== 'string' || typeof o?.valeur !== 'string') throw new ErreurSuivi(400, `Élément ${i + 1} invalide.`);
    const libelle = o.libelle.trim();
    const valeur = o.valeur.trim();
    if (!libelle || !valeur) throw new ErreurSuivi(400, `Élément ${i + 1} : libellé et valeur obligatoires.`);
    if (libelle.length > 40 || valeur.length > 300) throw new ErreurSuivi(400, `Élément ${i + 1} trop long.`);
    if (/^\s*(javascript|data|vbscript):/i.test(valeur)) throw new ErreurSuivi(400, `Élément ${i + 1} : adresse refusée.`);
    return { libelle, valeur };
  });
}

/** Libellé d'un CV : une ligne, 1 à 60 caractères. */
export function validerLibelleCv(v: unknown): string {
  const t = typeof v === 'string' ? v.replace(/[\x00-\x1f\x7f]+/g, ' ').trim() : '';
  if (!t) throw new ErreurSuivi(400, 'Donnez un nom à ce CV.');
  if (t.length > 60) throw new ErreurSuivi(400, 'Nom du CV trop long (60 caractères au plus).');
  return t;
}

/** Lien vers un CV : adresse http(s) complète, sans identifiant ni mot de passe. */
export function validerUrlCv(v: unknown): string {
  const t = typeof v === 'string' ? v.trim() : '';
  if (!t) throw new ErreurSuivi(400, 'Adresse du CV obligatoire.');
  if (t.length > 500 || /[\s\x00-\x1f\x7f]/.test(t)) throw new ErreurSuivi(400, 'Adresse du CV invalide.');
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
  } catch {
    throw new ErreurSuivi(400, 'Adresse du CV invalide.');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new ErreurSuivi(400, 'Seules les adresses http:// et https:// sont acceptées.');
  if (u.username || u.password) throw new ErreurSuivi(400, 'Retirez l’identifiant ou le mot de passe de l’adresse.');
  if (!u.hostname.includes('.')) throw new ErreurSuivi(400, 'Adresse du CV invalide.');
  return u.href;
}

function validerSources(brut: unknown): SourceCv[] {
  if (brut === undefined) return [];
  if (!Array.isArray(brut) || brut.length > MAX_CV) throw new Error('« cvs » invalide');
  return brut.map((c, i) => {
    const o = c as Record<string, unknown>;
    if (typeof o?.id !== 'string' || !RE_ID.test(o.id) || typeof o.ajouteLe !== 'string') throw new Error(`CV ${i + 1} invalide`);
    const libelle = validerLibelleCv(o.libelle);
    if (o.type === 'lien') return { id: o.id, type: 'lien', libelle, url: validerUrlCv(o.url), ajouteLe: o.ajouteLe };
    if (o.type === 'fichier' && typeof o.nomFichier === 'string' && typeof o.taille === 'number') {
      return { id: o.id, type: 'fichier', libelle, nomFichier: o.nomFichier.slice(0, 120), taille: o.taille, ajouteLe: o.ajouteLe };
    }
    throw new Error(`CV ${i + 1} invalide`);
  });
}

function validerFichier(brut: unknown): DonneesInfos {
  const o = brut as Record<string, unknown>;
  const liens = validerLiens(brut);
  const cvs = validerSources(o.cvs);
  const principal = o.principal ?? null;
  if (principal !== null && (typeof principal !== 'string' || !RE_PRINCIPAL.test(principal))) throw new Error('« principal » invalide');
  return { liens, cvs, principal };
}

/** Nom de fichier affiché pour un PDF importé (pas de chemin, pas de caractère de contrôle). */
function nomPropre(nom: unknown): string {
  const n = typeof nom === 'string' ? nom.split(/[/\\]/).pop()!.replace(/[\x00-\x1f\x7f]+/g, '').trim() : '';
  return (n || 'cv.pdf').slice(0, 120);
}

export class InfosPerso {
  erreur: string | null = null;
  constructor(private dossier: string) {}

  private get chemin() {
    return join(this.dossier, FICHIER_INFOS);
  }

  private get dossierCv() {
    return join(this.dossier, DOSSIER_CV);
  }

  lireTout(): DonneesInfos {
    this.erreur = null;
    if (!existsSync(this.chemin)) return { liens: [], cvs: [], principal: null };
    try {
      return validerFichier(JSON.parse(readFileSync(this.chemin, 'utf8')));
    } catch (e) {
      this.erreur = `${FICHIER_INFOS} illisible (${(e as Error).message}) : non modifiable tant qu’il n’est pas corrigé.`;
      return { liens: [], cvs: [], principal: null };
    }
  }

  lire(): LienPerso[] {
    return this.lireTout().liens;
  }

  /** Lit, modifie, réécrit atomiquement. Refusé (423) si le fichier est illisible : il n'est jamais écrasé. */
  private modifier<T>(fn: (d: DonneesInfos) => T): T {
    const d = this.lireTout();
    if (this.erreur) throw new ErreurSuivi(423, this.erreur);
    const res = fn(d);
    mkdirSync(this.dossier, { recursive: true });
    const tmp = `${this.chemin}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(d, null, 2) + '\n', { mode: 0o600 });
    renameSync(tmp, this.chemin);
    return res;
  }

  ecrire(brut: unknown): LienPerso[] {
    const liens = validerLiens(brut);
    return this.modifier((d) => (d.liens = liens));
  }

  ajouterCvLien(corps: unknown): SourceCv {
    const c = (corps ?? {}) as Record<string, unknown>;
    const source: SourceCv = { id: randomBytes(8).toString('hex'), type: 'lien', libelle: validerLibelleCv(c.libelle), url: validerUrlCv(c.url), ajouteLe: new Date().toISOString() };
    return this.modifier((d) => {
      if (d.cvs.length >= MAX_CV) throw new ErreurSuivi(400, `${MAX_CV} CV au plus.`);
      d.cvs.push(source);
      return source;
    });
  }

  /** PDF importé : vérifié (%PDF-), écrit dans /data/cv/<id>.pdf, puis référencé dans infos.json. */
  ajouterCvFichier(libelle: unknown, nomFichier: unknown, contenu: unknown): SourceCv {
    if (!Buffer.isBuffer(contenu) || contenu.length === 0) throw new ErreurSuivi(400, 'Fichier PDF attendu.');
    if (contenu.length > TAILLE_MAX_CV) throw new ErreurSuivi(400, 'PDF trop volumineux (10 Mo au plus).');
    if (contenu.subarray(0, 5).toString('latin1') !== '%PDF-') throw new ErreurSuivi(400, 'Ce fichier n’est pas un PDF.');
    const nom = nomPropre(nomFichier);
    const source: SourceCv = {
      id: randomBytes(8).toString('hex'),
      type: 'fichier',
      libelle: validerLibelleCv(typeof libelle === 'string' && libelle.trim() ? libelle : nom.replace(/\.pdf$/i, '')),
      nomFichier: nom,
      taille: contenu.length,
      ajouteLe: new Date().toISOString(),
    };
    this.lireTout();
    if (this.erreur) throw new ErreurSuivi(423, this.erreur);
    mkdirSync(this.dossierCv, { recursive: true, mode: 0o700 });
    const cible = join(this.dossierCv, `${source.id}.pdf`);
    writeFileSync(`${cible}.tmp`, contenu, { mode: 0o600 });
    renameSync(`${cible}.tmp`, cible);
    try {
      return this.modifier((d) => {
        if (d.cvs.length >= MAX_CV) throw new ErreurSuivi(400, `${MAX_CV} CV au plus.`);
        d.cvs.push(source);
        return source;
      });
    } catch (e) {
      unlinkSync(cible);
      throw e;
    }
  }

  modifierCv(id: string, corps: unknown): SourceCv {
    const c = (corps ?? {}) as Record<string, unknown>;
    return this.modifier((d) => {
      const s = d.cvs.find((x) => x.id === id);
      if (!s) throw new ErreurSuivi(404, 'CV introuvable.');
      if (c.libelle !== undefined) s.libelle = validerLibelleCv(c.libelle);
      if (c.url !== undefined) {
        if (s.type !== 'lien') throw new ErreurSuivi(400, 'Seul un CV « lien » a une adresse.');
        s.url = validerUrlCv(c.url);
      }
      return s;
    });
  }

  supprimerCv(id: string): void {
    this.modifier((d) => {
      const i = d.cvs.findIndex((x) => x.id === id);
      if (i === -1) throw new ErreurSuivi(404, 'CV introuvable.');
      d.cvs.splice(i, 1);
      if (d.principal === id) d.principal = null;
    });
    const f = this.fichierCv(id);
    if (f) unlinkSync(f);
  }

  choisirPrincipal(id: unknown): void {
    if (id !== null && (typeof id !== 'string' || !RE_PRINCIPAL.test(id))) throw new ErreurSuivi(400, 'CV inconnu.');
    this.modifier((d) => {
      if (id !== null && !id.startsWith('depot:') && !d.cvs.some((x) => x.id === id)) throw new ErreurSuivi(404, 'CV introuvable.');
      d.principal = id;
    });
  }

  /** Chemin du PDF importé, s'il existe. */
  fichierCv(id: string): string | null {
    if (!RE_ID.test(id)) return null;
    const f = join(this.dossierCv, `${id}.pdf`);
    return existsSync(f) && statSync(f).isFile() ? f : null;
  }
}
