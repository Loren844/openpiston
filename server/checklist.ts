// Checklist avant envoi configurable, dans /data/checklist.json (jamais dans le dépôt).
// Si le fichier est absent, la liste par défaut (`CHECKLIST`) est utilisée.
import { randomBytes } from 'node:crypto';
import { existsSync, rmSync } from 'node:fs';
import { CHECKLIST, type PointChecklist } from '../shared/types.ts';
import { StockJson, estObjet, ligne } from './stockage.ts';
import { ErreurSuivi } from './suivi.ts';

export const FICHIER_CHECKLIST = 'checklist.json';
const MAX_POINTS = 20;
const RE_ID_POINT = /^[a-z0-9][a-z0-9_-]{0,39}$/;

function slugPoint(libelle: string, vus: Set<string>): string {
  const base = libelle
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  if (base && !vus.has(base)) return base;
  for (let n = 2; base && n < 100; n++) {
    const candidat = `${base}-${n}`;
    if (!vus.has(candidat)) return candidat;
  }
  return `p-${randomBytes(4).toString('hex')}`;
}

export function validerChecklist(brut: unknown): PointChecklist[] {
  if (!Array.isArray(brut)) throw new ErreurSuivi(400, 'Liste de points attendue.');
  if (brut.length === 0) throw new ErreurSuivi(400, 'La checklist doit contenir au moins un point.');
  if (brut.length > MAX_POINTS) throw new ErreurSuivi(400, `${MAX_POINTS} points au plus.`);
  const vus = new Set<string>();
  return brut.map((p, i) => {
    if (!estObjet(p)) throw new ErreurSuivi(400, `Point ${i + 1} invalide.`);
    for (const k of Object.keys(p)) if (!['id', 'libelle', 'aide'].includes(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
    const libelle = ligne(p.libelle, `Point ${i + 1} (libellé)`, 80, true)!;
    const aide = ligne(p.aide, `Point ${i + 1} (aide)`, 240) ?? '';
    let id: string;
    if (p.id !== undefined && p.id !== null && p.id !== '') {
      if (typeof p.id !== 'string' || !RE_ID_POINT.test(p.id)) throw new ErreurSuivi(400, `Point ${i + 1} : identifiant invalide.`);
      if (vus.has(p.id)) throw new ErreurSuivi(400, `Point ${i + 1} : identifiant « ${p.id} » en double.`);
      id = p.id;
    } else {
      id = slugPoint(libelle, vus);
    }
    vus.add(id);
    return { id, libelle, aide };
  });
}

function relire(brut: unknown): PointChecklist[] {
  return validerChecklist(brut);
}

export class Checklist extends StockJson<PointChecklist[] | null> {
  constructor(dossier: string) {
    super(dossier, FICHIER_CHECKLIST, 'points', () => null, relire, 'checklist par défaut utilisée, modification impossible');
  }

  /** Liste active : personnalisée si présente et valide, sinon liste par défaut. */
  get points(): PointChecklist[] {
    return this.donnees ?? CHECKLIST;
  }

  get personnalisee(): boolean {
    return this.donnees !== null;
  }

  enregistrer(brut: unknown): PointChecklist[] {
    this.modifiables();
    const corps = estObjet(brut) && 'points' in brut ? brut.points : brut;
    const points = validerChecklist(corps);
    this.ecrire(points);
    return points;
  }

  /** Supprime le fichier personnalisé pour revenir à la checklist par défaut. */
  reinitialiser(): PointChecklist[] {
    this.modifiables();
    if (existsSync(this.chemin)) rmSync(this.chemin, { force: true });
    this.recharger();
    return CHECKLIST;
  }
}
