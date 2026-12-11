// Bibliothèque de modèles de messages et réponses courtes ATS, dans /data/modeles.json.
// OpenPiston n'envoie jamais rien : ces modèles servent uniquement à copier dans le presse-papiers.
import { randomBytes } from 'node:crypto';
import { CATEGORIES_MODELE, type CategorieModele, type ChampsModeleMessage, type ModeleMessage } from '../shared/types.ts';
import { StockJson, estObjet, ligne, texte } from './stockage.ts';
import { ErreurSuivi } from './suivi.ts';

export const FICHIER_MODELES = 'modeles.json';
const MAX_MODELES = 200;
const CONTENU_MAX = 10_000;
const MAX_TAGS = 10;
const RE_ID = /^t-[0-9a-f]{8}$/;

const estCategorie = (v: unknown): v is CategorieModele => typeof v === 'string' && (CATEGORIES_MODELE as readonly string[]).includes(v);

function normaliserCleTag(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

function nettoyerTags(brut: unknown): string[] {
  if (brut === undefined || brut === null) return [];
  if (!Array.isArray(brut)) throw new ErreurSuivi(400, 'Tags : liste attendue.');
  const vus = new Set<string>();
  const res: string[] = [];
  for (const item of brut) {
    const t = ligne(item, 'Tag', 40);
    if (!t) continue;
    const cle = normaliserCleTag(t);
    if (vus.has(cle)) continue;
    vus.add(cle);
    res.push(t);
  }
  if (res.length > MAX_TAGS) throw new ErreurSuivi(400, `${MAX_TAGS} tags au plus par modèle.`);
  return res;
}

export function validerModele(brut: unknown): ChampsModeleMessage {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  const autorises = new Set(['titre', 'categorie', 'contenu', 'tags']);
  for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  const titre = ligne(brut.titre, 'Titre', 120, true)!;
  if (!estCategorie(brut.categorie)) throw new ErreurSuivi(400, 'Catégorie de modèle inconnue.');
  const contenu = texte(brut.contenu, 'Contenu', CONTENU_MAX);
  if (!contenu) throw new ErreurSuivi(400, 'Contenu obligatoire.');
  const tags = nettoyerTags(brut.tags);
  return { titre, categorie: brut.categorie, contenu, tags };
}

function relire(brut: unknown): ModeleMessage[] {
  if (!Array.isArray(brut)) throw new Error('liste attendue');
  return brut.map((m, i) => {
    if (!estObjet(m) || typeof m.id !== 'string' || !RE_ID.test(m.id) || typeof m.ajouteLe !== 'string' || typeof m.modifieLe !== 'string') {
      throw new Error(`modèle ${i + 1} invalide`);
    }
    try {
      const { id, ajouteLe, modifieLe, ...champs } = m;
      return { id, ...validerModele(champs), ajouteLe, modifieLe };
    } catch (e) {
      throw new Error(`modèle ${i + 1} : ${(e as Error).message}`);
    }
  });
}

export class Modeles extends StockJson<ModeleMessage[]> {
  constructor(dossier: string) {
    super(dossier, FICHIER_MODELES, 'modeles', () => [], relire, 'modèles masqués et non modifiables');
  }

  get modeles(): ModeleMessage[] {
    return this.donnees;
  }

  private trouver(id: string): { liste: ModeleMessage[]; i: number } {
    const liste = this.modifiables();
    const i = liste.findIndex((m) => m.id === id);
    if (i === -1) throw new ErreurSuivi(404, 'Modèle introuvable.');
    return { liste, i };
  }

  ajouter(brut: unknown, maintenant = new Date()): ModeleMessage {
    const liste = this.modifiables();
    if (liste.length >= MAX_MODELES) throw new ErreurSuivi(400, `${MAX_MODELES} modèles au plus.`);
    const quand = maintenant.toISOString();
    const m: ModeleMessage = { id: `t-${randomBytes(4).toString('hex')}`, ...validerModele(brut), ajouteLe: quand, modifieLe: quand };
    this.ecrire([...liste, m]);
    return m;
  }

  modifier(id: string, brut: unknown, maintenant = new Date()): ModeleMessage {
    const { liste, i } = this.trouver(id);
    const modifie: ModeleMessage = { ...liste[i], ...validerModele(brut), modifieLe: maintenant.toISOString() };
    this.ecrire(liste.map((x, k) => (k === i ? modifie : x)));
    return modifie;
  }

  supprimer(id: string): void {
    const { liste } = this.trouver(id);
    this.ecrire(liste.filter((x) => x.id !== id));
  }
}
