// Offres ajoutées à la main dans le dashboard (candidature spontanée, salon, réseau…), dans /data/offres.json.
// Elles sont suivies comme celles du dépôt, mais le dépôt n'est jamais modifié.
// Même sûreté que suivi.json : écriture atomique, fichier illisible jamais écrasé (lecture seule).
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { OffreManuelle } from '../shared/types.ts';
import { validerUrlCv } from './infos.ts';
import { ErreurSuivi, dateValide } from './suivi.ts';

export const FICHIER_OFFRES = 'offres.json';
const MAX_OFFRES = 500;
const TEXTE_MAX = 50_000;
const RE_ID = /^m-[0-9a-f]{10}$/;

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function ligne(v: unknown, nom: string, max: number, obligatoire: boolean): string | null {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) {
    if (obligatoire) throw new ErreurSuivi(400, `${nom} obligatoire.`);
    return null;
  }
  if (typeof v !== 'string') throw new ErreurSuivi(400, `${nom} : texte attendu.`);
  const t = v.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
  if (t.length > max) throw new ErreurSuivi(400, `${nom} trop long (${max} caractères au plus).`);
  return t;
}

/** Champs saisis, validés. `id` et `ajouteeLe` sont gérés ici, jamais par le client. */
export function validerChamps(brut: unknown): Omit<OffreManuelle, 'id' | 'ajouteeLe'> {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  const autorises = new Set(['poste', 'entreprise', 'lieu', 'contrat', 'url', 'origine', 'publiee', 'texteAnnonce']);
  for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  const publiee = brut.publiee === undefined || brut.publiee === null || brut.publiee === '' ? null : brut.publiee;
  if (publiee !== null && !dateValide(publiee)) throw new ErreurSuivi(400, 'Date de publication invalide : attendu AAAA-MM-JJ.');
  let url: string | null = null;
  if (typeof brut.url === 'string' && brut.url.trim()) {
    try {
      url = validerUrlCv(brut.url);
    } catch (e) {
      throw new ErreurSuivi(400, `Lien de l’annonce : ${(e as Error).message.replace(/^Adresse du CV/, 'adresse')}`);
    }
  } else if (brut.url !== undefined && brut.url !== null && brut.url !== '') {
    throw new ErreurSuivi(400, 'Lien de l’annonce invalide.');
  }
  let texteAnnonce: string | null = null;
  if (brut.texteAnnonce !== undefined && brut.texteAnnonce !== null) {
    if (typeof brut.texteAnnonce !== 'string') throw new ErreurSuivi(400, 'Texte de l’annonce : texte attendu.');
    if (brut.texteAnnonce.length > TEXTE_MAX) throw new ErreurSuivi(400, `Texte de l’annonce trop long (${TEXTE_MAX} caractères au plus).`);
    texteAnnonce = brut.texteAnnonce.trim() || null;
  }
  return {
    poste: ligne(brut.poste, 'Poste', 200, true)!,
    entreprise: ligne(brut.entreprise, 'Entreprise', 200, true)!,
    lieu: ligne(brut.lieu, 'Lieu', 120, false),
    contrat: ligne(brut.contrat, 'Contrat', 60, false),
    origine: ligne(brut.origine, 'Origine', 80, false),
    url,
    publiee: publiee as string | null,
    texteAnnonce,
  };
}

function relire(brut: unknown): OffreManuelle[] {
  if (!estObjet(brut) || !Array.isArray(brut.offres)) throw new Error('clé « offres » absente');
  return brut.offres.map((o, i) => {
    if (!estObjet(o) || typeof o.id !== 'string' || !RE_ID.test(o.id) || typeof o.ajouteeLe !== 'string') throw new Error(`offre ${i + 1} invalide`);
    try {
      const { id, ajouteeLe, ...champs } = o;
      return { id, ajouteeLe, ...validerChamps(champs) } as OffreManuelle;
    } catch (e) {
      throw new Error(`offre ${i + 1} : ${(e as Error).message}`);
    }
  });
}

export class OffresManuelles {
  private liste: OffreManuelle[] = [];
  private empreinte = '';
  erreur: string | null = null;

  constructor(private dossier: string) {
    this.charger();
  }

  get chemin(): string {
    return join(this.dossier, FICHIER_OFFRES);
  }

  /** Relit le fichier s'il a changé sur disque. Renvoie true si le contenu a changé. */
  charger(): boolean {
    if (!existsSync(this.chemin)) {
      const change = this.empreinte !== '' || this.erreur !== null;
      this.liste = [];
      this.empreinte = '';
      this.erreur = null;
      return change;
    }
    const st = statSync(this.chemin);
    const empreinte = `${st.mtimeMs}:${st.size}`;
    if (empreinte === this.empreinte) return false;
    this.empreinte = empreinte;
    try {
      this.liste = relire(JSON.parse(readFileSync(this.chemin, 'utf8')));
      this.erreur = null;
    } catch (e) {
      this.liste = [];
      this.erreur = `${FICHIER_OFFRES} illisible (${(e as Error).message}) : offres ajoutées à la main masquées et non modifiables tant qu’il n’est pas corrigé.`;
    }
    return true;
  }

  /** Relit le fichier sans tenir compte de l'empreinte (après une restauration). */
  recharger(): void {
    this.empreinte = '';
    this.charger();
  }

  get offres(): OffreManuelle[] {
    return this.liste;
  }

  private ecrire(liste: OffreManuelle[]): void {
    mkdirSync(this.dossier, { recursive: true });
    const tmp = `${this.chemin}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 1, offres: liste }, null, 2) + '\n', { mode: 0o600 });
    renameSync(tmp, this.chemin);
    this.liste = liste;
    const st = statSync(this.chemin);
    this.empreinte = `${st.mtimeMs}:${st.size}`;
  }

  private modifiable(): void {
    this.charger();
    if (this.erreur) throw new ErreurSuivi(423, this.erreur);
  }

  ajouter(brut: unknown, maintenant = new Date()): OffreManuelle {
    this.modifiable();
    if (this.liste.length >= MAX_OFFRES) throw new ErreurSuivi(400, `${MAX_OFFRES} offres ajoutées à la main au plus.`);
    const o: OffreManuelle = { id: `m-${randomBytes(5).toString('hex')}`, ...validerChamps(brut), ajouteeLe: maintenant.toISOString() };
    this.ecrire([...this.liste, o]);
    return o;
  }

  modifier(id: string, brut: unknown): OffreManuelle {
    this.modifiable();
    const i = this.liste.findIndex((o) => o.id === id);
    if (i === -1) throw new ErreurSuivi(404, 'Offre ajoutée à la main introuvable.');
    const o: OffreManuelle = { ...this.liste[i], ...validerChamps(brut) };
    this.ecrire(this.liste.map((x, k) => (k === i ? o : x)));
    return o;
  }

  supprimer(id: string): void {
    this.modifiable();
    if (!this.liste.some((o) => o.id === id)) throw new ErreurSuivi(404, 'Offre ajoutée à la main introuvable.');
    this.ecrire(this.liste.filter((o) => o.id !== id));
  }
}
