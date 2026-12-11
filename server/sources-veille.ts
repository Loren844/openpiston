// Répertoire de sources de veille manuelle (recherches enregistrées, pages carrières…), dans /data/sources.json.
// OpenPiston n'appelle jamais ces liens : il les affiche et note la date de dernière consultation.
import { randomBytes } from 'node:crypto';
import type { ChampsSourceVeille, SourceVeille } from '../shared/types.ts';
import { validerUrlCv } from './infos.ts';
import { StockJson, estObjet, ligne, texte } from './stockage.ts';
import { ErreurSuivi, aujourdhui, dateValide } from './suivi.ts';

export const FICHIER_SOURCES = 'sources.json';
const MAX_SOURCES = 200;
const NOTES_MAX = 500;
const RE_ID = /^s-[0-9a-f]{8}$/;

export function validerSourceVeille(brut: unknown): ChampsSourceVeille {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  const autorises = new Set(['nom', 'url', 'notes', 'vueLe']);
  for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  const nom = ligne(brut.nom, 'Nom', 120, true)!;
  let url: string;
  try {
    url = validerUrlCv(brut.url);
  } catch (e) {
    throw new ErreurSuivi(400, `Lien : ${(e as Error).message.replace(/^Adresse du CV/, 'adresse')}`);
  }
  const vueLe = brut.vueLe === undefined || brut.vueLe === null || brut.vueLe === '' ? null : brut.vueLe;
  if (vueLe !== null && !dateValide(vueLe)) throw new ErreurSuivi(400, 'Date de consultation invalide : attendu AAAA-MM-JJ.');
  return {
    nom,
    url,
    notes: texte(brut.notes, 'Notes', NOTES_MAX),
    vueLe: vueLe as string | null,
  };
}

function relire(brut: unknown): SourceVeille[] {
  if (!Array.isArray(brut)) throw new Error('liste attendue');
  return brut.map((s, i) => {
    if (!estObjet(s) || typeof s.id !== 'string' || !RE_ID.test(s.id) || typeof s.ajouteeLe !== 'string' || typeof s.modifieeLe !== 'string') {
      throw new Error(`source ${i + 1} invalide`);
    }
    try {
      const { id, ajouteeLe, modifieeLe, ...champs } = s;
      return { id, ...validerSourceVeille(champs), ajouteeLe, modifieeLe };
    } catch (e) {
      throw new Error(`source ${i + 1} : ${(e as Error).message}`);
    }
  });
}

export class SourcesVeille extends StockJson<SourceVeille[]> {
  constructor(dossier: string) {
    super(dossier, FICHIER_SOURCES, 'sources', () => [], relire, 'sources de veille masquées et non modifiables');
  }

  get sources(): SourceVeille[] {
    return this.donnees;
  }

  private trouver(id: string): { liste: SourceVeille[]; i: number } {
    const liste = this.modifiables();
    const i = liste.findIndex((s) => s.id === id);
    if (i === -1) throw new ErreurSuivi(404, 'Source de veille introuvable.');
    return { liste, i };
  }

  private remplacer(liste: SourceVeille[], i: number, s: SourceVeille, maintenant: Date): SourceVeille {
    const nouvelle = { ...s, modifieeLe: maintenant.toISOString() };
    this.ecrire(liste.map((x, k) => (k === i ? nouvelle : x)));
    return nouvelle;
  }

  ajouter(brut: unknown, maintenant = new Date()): SourceVeille {
    const liste = this.modifiables();
    if (liste.length >= MAX_SOURCES) throw new ErreurSuivi(400, `${MAX_SOURCES} sources de veille au plus.`);
    const quand = maintenant.toISOString();
    const s: SourceVeille = { id: `s-${randomBytes(4).toString('hex')}`, ...validerSourceVeille(brut), ajouteeLe: quand, modifieeLe: quand };
    this.ecrire([...liste, s]);
    return s;
  }

  modifier(id: string, brut: unknown, maintenant = new Date()): SourceVeille {
    const { liste, i } = this.trouver(id);
    return this.remplacer(liste, i, { ...liste[i], ...validerSourceVeille(brut) }, maintenant);
  }

  supprimer(id: string): void {
    const { liste } = this.trouver(id);
    this.ecrire(liste.filter((s) => s.id !== id));
  }

  marquerVue(id: string, maintenant = new Date()): SourceVeille {
    const { liste, i } = this.trouver(id);
    return this.remplacer(liste, i, { ...liste[i], vueLe: aujourdhui(maintenant) }, maintenant);
  }
}
