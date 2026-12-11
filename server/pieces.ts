// Coffre à pièces annexes (/data/pieces.json + /data/pieces/<id>.<ext>), jamais dans le dépôt Git.
// Liste blanche stricte vérifiée par les octets d'en-tête (magic bytes) : PDF, PNG, JPEG, WebP, ZIP.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CATEGORIES_PIECE,
  EXTENSIONS_PIECE,
  type CategoriePiece,
  type ChampsPieceAnnexe,
  type ExtensionPiece,
  type PieceAnnexe,
} from '../shared/types.ts';
import { StockJson } from './stockage.ts';
import { ErreurSuivi } from './suivi.ts';

export const FICHIER_PIECES = 'pieces.json';
export const DOSSIER_PIECES = 'pieces';
export const TAILLE_MAX_PIECE = 15 * 1024 * 1024;
const MAX_PIECES = 100;
const MAX_OFFRES_PAR_PIECE = 50;
export const RE_ID_PIECE = /^p-[0-9a-f]{12}$/;
const RE_ID_OFFRE = /^[^\s\x00-\x1f\x7f]{1,200}$/;

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const estCategorie = (v: unknown): v is CategoriePiece => typeof v === 'string' && (CATEGORIES_PIECE as readonly string[]).includes(v);
const estExtension = (v: unknown): v is ExtensionPiece => typeof v === 'string' && (EXTENSIONS_PIECE as readonly string[]).includes(v);

const MIME_PAR_EXT: Record<ExtensionPiece, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  zip: 'application/zip',
};

/** Détecte le format réel d'un fichier d'après ses octets d'en-tête (jamais d'après son nom). */
export function detecterFormatPiece(contenu: Buffer): { extension: ExtensionPiece; mime: string } | null {
  if (contenu.length < 4) return null;
  // PDF : %PDF-
  if (contenu.length >= 5 && contenu.subarray(0, 5).toString('latin1') === '%PDF-') {
    return { extension: 'pdf', mime: MIME_PAR_EXT.pdf };
  }
  // PNG : 89 50 4E 47 0D 0A 1A 0A
  if (
    contenu.length >= 8 &&
    contenu[0] === 0x89 &&
    contenu[1] === 0x50 &&
    contenu[2] === 0x4e &&
    contenu[3] === 0x47 &&
    contenu[4] === 0x0d &&
    contenu[5] === 0x0a &&
    contenu[6] === 0x1a &&
    contenu[7] === 0x0a
  ) {
    return { extension: 'png', mime: MIME_PAR_EXT.png };
  }
  // JPEG : FF D8 FF
  if (contenu[0] === 0xff && contenu[1] === 0xd8 && contenu[2] === 0xff) {
    return { extension: 'jpg', mime: MIME_PAR_EXT.jpg };
  }
  // WebP : RIFF....WEBP
  if (
    contenu.length >= 12 &&
    contenu.subarray(0, 4).toString('latin1') === 'RIFF' &&
    contenu.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return { extension: 'webp', mime: MIME_PAR_EXT.webp };
  }
  // ZIP : PK\x03\x04 ou PK\x05\x06 (archive vide)
  if (
    contenu[0] === 0x50 &&
    contenu[1] === 0x4b &&
    ((contenu[2] === 0x03 && contenu[3] === 0x04) || (contenu[2] === 0x05 && contenu[3] === 0x06))
  ) {
    return { extension: 'zip', mime: MIME_PAR_EXT.zip };
  }
  return null;
}

export function validerContenuPiece(contenu: unknown): { extension: ExtensionPiece; mime: string; taille: number } {
  if (!Buffer.isBuffer(contenu) || contenu.length === 0) throw new ErreurSuivi(400, 'Fichier attendu.');
  if (contenu.length > TAILLE_MAX_PIECE) throw new ErreurSuivi(400, 'Fichier trop volumineux (15 Mo au plus).');
  const format = detecterFormatPiece(contenu);
  if (!format) throw new ErreurSuivi(400, 'Format non pris en charge. Formats acceptés : PDF, PNG, JPEG, WebP et ZIP.');
  return { ...format, taille: contenu.length };
}

function nomPropre(nom: unknown, ext: ExtensionPiece): string {
  const n = typeof nom === 'string' ? nom.split(/[/\\]/).pop()!.replace(/[\x00-\x1f\x7f]+/g, '').trim() : '';
  return (n || `piece.${ext}`).slice(0, 120);
}

export function validerChampsPiece(brut: unknown, titreSecours?: string): ChampsPieceAnnexe {
  const o = estObjet(brut) ? brut : {};
  const brutTitre = typeof o.titre === 'string' ? o.titre.replace(/[\x00-\x1f\x7f]+/g, ' ').trim() : '';
  const titre = brutTitre || (titreSecours ? titreSecours.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, 120) : '');
  if (!titre) throw new ErreurSuivi(400, 'Titre obligatoire.');
  if (titre.length > 120) throw new ErreurSuivi(400, 'Titre trop long (120 caractères au plus).');
  const cat = o.categorie === undefined || o.categorie === '' ? 'autre' : o.categorie;
  if (!estCategorie(cat)) throw new ErreurSuivi(400, 'Catégorie de pièce inconnue.');
  const notes = o.notes === undefined || o.notes === null ? '' : typeof o.notes === 'string' ? o.notes : null;
  if (notes === null) throw new ErreurSuivi(400, 'Notes : texte attendu.');
  if (notes.length > 5000) throw new ErreurSuivi(400, 'Notes trop longues (5 000 caractères au plus).');
  return { titre, categorie: cat, notes };
}

function validerOffres(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ErreurSuivi(400, 'Liste d’offres invalide.');
  const res: string[] = [];
  const vues = new Set<string>();
  for (const id of v) {
    if (typeof id !== 'string' || !RE_ID_OFFRE.test(id)) throw new ErreurSuivi(400, 'Identifiant d’offre invalide.');
    if (!vues.has(id)) {
      vues.add(id);
      res.push(id);
    }
    if (res.length > MAX_OFFRES_PAR_PIECE) throw new ErreurSuivi(400, `${MAX_OFFRES_PAR_PIECE} offres liées au plus par pièce.`);
  }
  return res;
}

const relirePieces = (brut: unknown): PieceAnnexe[] => {
  if (!Array.isArray(brut)) throw new Error('liste attendue');
  if (brut.length > MAX_PIECES) throw new Error(`plus de ${MAX_PIECES} pièces`);
  const ids = new Set<string>();
  return brut.map((x, i) => {
    if (!estObjet(x) || typeof x.id !== 'string' || !RE_ID_PIECE.test(x.id)) throw new Error(`pièce ${i + 1} invalide`);
    if (ids.has(x.id)) throw new Error(`pièce ${x.id} en double`);
    ids.add(x.id);
    if (!estExtension(x.extension)) throw new Error(`extension de pièce ${i + 1} invalide`);
    if (typeof x.nomFichier !== 'string' || !x.nomFichier.trim()) throw new Error(`nom de fichier de pièce ${i + 1} invalide`);
    if (typeof x.taille !== 'number' || x.taille < 1 || x.taille > TAILLE_MAX_PIECE) throw new Error(`taille de pièce ${i + 1} invalide`);
    const champs = validerChampsPiece(x);
    return {
      id: x.id,
      ...champs,
      nomFichier: x.nomFichier.slice(0, 120),
      extension: x.extension,
      mime: MIME_PAR_EXT[x.extension],
      taille: x.taille,
      offres: validerOffres(x.offres),
      ajouteeLe: typeof x.ajouteeLe === 'string' ? x.ajouteeLe : '',
      modifieeLe: typeof x.modifieeLe === 'string' ? x.modifieeLe : '',
    };
  });
};

const trier = (liste: PieceAnnexe[]) =>
  [...liste].sort((a, b) => b.ajouteeLe.localeCompare(a.ajouteeLe) || a.titre.localeCompare(b.titre, 'fr'));

export class Pieces extends StockJson<PieceAnnexe[]> {
  private dossierRacine: string;

  constructor(dossier: string) {
    super(dossier, FICHIER_PIECES, 'pieces', () => [], relirePieces, 'pièces masquées et non modifiables');
    this.dossierRacine = dossier;
  }

  private get dossierPieces(): string {
    return join(this.dossierRacine, DOSSIER_PIECES);
  }

  get pieces(): PieceAnnexe[] {
    return trier(this.donnees);
  }

  /** Importe un fichier vérifié (magic bytes), écrit dans /data/pieces/<id>.<ext>, puis l'ajoute à pieces.json. */
  ajouterFichier(champsBruts: unknown, nomFichier: unknown, contenu: unknown, offresBrutes?: unknown): PieceAnnexe {
    const { extension, mime, taille } = validerContenuPiece(contenu);
    const nom = nomPropre(nomFichier, extension);
    const titreSecours = nom.replace(/\.[a-z0-9]{1,5}$/i, '') || nom;
    const champs = validerChampsPiece(champsBruts, titreSecours);
    const offres = validerOffres(offresBrutes);

    // Vérifie la lisibilité (423 si corrompu) et le quota avant d'écrire le fichier binaire.
    const liste = this.modifiables();
    if (liste.length >= MAX_PIECES) throw new ErreurSuivi(400, `${MAX_PIECES} pièces au plus.`);

    const maintenant = new Date().toISOString();
    const piece: PieceAnnexe = {
      id: `p-${randomBytes(6).toString('hex')}`,
      ...champs,
      nomFichier: nom,
      extension,
      mime,
      taille,
      offres,
      ajouteeLe: maintenant,
      modifieeLe: maintenant,
    };

    mkdirSync(this.dossierPieces, { recursive: true, mode: 0o700 });
    const cible = join(this.dossierPieces, `${piece.id}.${piece.extension}`);
    const tmp = `${cible}.${process.pid}.tmp`;
    writeFileSync(tmp, contenu as Buffer, { mode: 0o600 });
    renameSync(tmp, cible);

    try {
      this.ecrire([...liste, piece]);
      return piece;
    } catch (e) {
      rmSync(cible, { force: true });
      throw e;
    }
  }

  modifierMeta(id: string, corps: unknown): PieceAnnexe {
    const liste = this.modifiables();
    const i = liste.findIndex((x) => x.id === id);
    if (i < 0) throw new ErreurSuivi(404, 'Pièce introuvable.');
    const champs = validerChampsPiece(corps);
    const modifiee: PieceAnnexe = { ...liste[i], ...champs, modifieeLe: new Date().toISOString() };
    this.ecrire(liste.map((x, k) => (k === i ? modifiee : x)));
    return modifiee;
  }

  lier(id: string, offreId: unknown, lie: unknown): PieceAnnexe {
    if (typeof offreId !== 'string' || !RE_ID_OFFRE.test(offreId)) throw new ErreurSuivi(400, 'Identifiant d’offre invalide.');
    if (typeof lie !== 'boolean') throw new ErreurSuivi(400, 'Champ « lie » booléen attendu.');
    const liste = this.modifiables();
    const i = liste.findIndex((x) => x.id === id);
    if (i < 0) throw new ErreurSuivi(404, 'Pièce introuvable.');
    const p = liste[i];
    const a = p.offres.includes(offreId);
    let offres = p.offres;
    if (lie && !a) {
      if (p.offres.length >= MAX_OFFRES_PAR_PIECE) throw new ErreurSuivi(400, `${MAX_OFFRES_PAR_PIECE} offres liées au plus par pièce.`);
      offres = [...p.offres, offreId];
    } else if (!lie && a) {
      offres = p.offres.filter((x) => x !== offreId);
    } else {
      return p;
    }
    const modifiee: PieceAnnexe = { ...p, offres, modifieeLe: new Date().toISOString() };
    this.ecrire(liste.map((x, k) => (k === i ? modifiee : x)));
    return modifiee;
  }

  supprimer(id: string): void {
    const liste = this.modifiables();
    const retiree = liste.find((x) => x.id === id);
    if (!retiree) throw new ErreurSuivi(404, 'Pièce introuvable.');
    this.ecrire(liste.filter((x) => x.id !== id));
    const chemin = join(this.dossierPieces, `${retiree.id}.${retiree.extension}`);
    rmSync(chemin, { force: true });
  }

  /** Chemin sur disque d'une pièce, uniquement si son ID est valide et le fichier existe. */
  fichierPiece(id: string): { chemin: string; piece: PieceAnnexe } | null {
    if (!RE_ID_PIECE.test(id)) return null;
    const piece = this.donnees.find((x) => x.id === id);
    if (!piece) return null;
    const chemin = join(this.dossierPieces, `${piece.id}.${piece.extension}`);
    return existsSync(chemin) ? { chemin, piece } : null;
  }
}
