// Contacts et réseau (v5), dans /data/contacts.json : personnes rencontrées, recruteurs, échanges notés.
// OpenPiston n'écrit à personne : il garde ce que vous avez fait ailleurs. Le dépôt n'est jamais modifié.
// Même sûreté que suivi.json : écriture atomique, fichier illisible jamais écrasé (lecture seule).
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TYPES_ECHANGE, type ChampsContact, type Contact, type Echange, type TypeEchange } from '../shared/types.ts';
import { validerUrlCv } from './infos.ts';
import { ErreurSuivi, dateValide } from './suivi.ts';

export const FICHIER_CONTACTS = 'contacts.json';
const MAX_CONTACTS = 1000;
const MAX_ECHANGES = 200;
const MAX_OFFRES_LIEES = 50;
const NOTES_MAX = 20_000;
const RESUME_MAX = 5_000;
const RE_ID = /^c-[0-9a-f]{10}$/;
const RE_ID_ECHANGE = /^e-[0-9a-f]{8}$/;
/** Même forme que les ID d'offre servis par l'API (journal, fiche, hash ou offre manuelle). */
const RE_ID_OFFRE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,130}$/;
const RE_EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function ligne(v: unknown, nom: string, max: number, obligatoire = false): string | null {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) {
    if (obligatoire) throw new ErreurSuivi(400, `${nom} obligatoire.`);
    return null;
  }
  if (typeof v !== 'string') throw new ErreurSuivi(400, `${nom} : texte attendu.`);
  const t = v.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
  if (t.length > max) throw new ErreurSuivi(400, `${nom} trop long (${max} caractères au plus).`);
  return t;
}

function texte(v: unknown, nom: string, max: number): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new ErreurSuivi(400, `${nom} : texte attendu.`);
  if (v.length > max) throw new ErreurSuivi(400, `${nom} trop long (${max} caractères au plus).`);
  return v.replace(/\r\n?/g, '\n').trim();
}

function date(v: unknown, nom: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  if (!dateValide(v)) throw new ErreurSuivi(400, `${nom} invalide : attendu AAAA-MM-JJ.`);
  return v;
}

/** Champs saisis, validés. `id`, les échanges et les dates d'ajout/modification sont gérés ici. */
export function validerContact(brut: unknown): ChampsContact {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  const autorises = new Set(['nom', 'entreprise', 'role', 'email', 'telephone', 'lien', 'origine', 'notes', 'offres', 'aRecontacter']);
  for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  const email = ligne(brut.email, 'E-mail', 200);
  if (email && !RE_EMAIL.test(email)) throw new ErreurSuivi(400, 'E-mail invalide.');
  const telephone = ligne(brut.telephone, 'Téléphone', 40);
  if (telephone && !/^[+()\d][\d .()+-]{3,}$/.test(telephone)) throw new ErreurSuivi(400, 'Téléphone invalide.');
  let lien: string | null = null;
  if (typeof brut.lien === 'string' && brut.lien.trim()) {
    try {
      lien = validerUrlCv(brut.lien);
    } catch (e) {
      throw new ErreurSuivi(400, `Lien : ${(e as Error).message.replace(/^Adresse du CV/, 'adresse')}`);
    }
  } else if (brut.lien !== undefined && brut.lien !== null && brut.lien !== '') {
    throw new ErreurSuivi(400, 'Lien invalide.');
  }
  let offres: string[] = [];
  if (brut.offres !== undefined && brut.offres !== null) {
    if (!Array.isArray(brut.offres) || brut.offres.length > MAX_OFFRES_LIEES) throw new ErreurSuivi(400, `Offres liées : ${MAX_OFFRES_LIEES} au plus.`);
    if (!brut.offres.every((o) => typeof o === 'string' && RE_ID_OFFRE.test(o))) throw new ErreurSuivi(400, 'Offres liées : identifiant invalide.');
    offres = [...new Set(brut.offres as string[])];
  }
  return {
    nom: ligne(brut.nom, 'Nom', 120, true)!,
    entreprise: ligne(brut.entreprise, 'Entreprise', 200),
    role: ligne(brut.role, 'Fonction', 120),
    email,
    telephone,
    lien,
    origine: ligne(brut.origine, 'Origine', 120),
    notes: texte(brut.notes, 'Notes', NOTES_MAX),
    offres,
    aRecontacter: date(brut.aRecontacter, 'Date de prise de contact'),
  };
}

export function validerEchange(brut: unknown): Omit<Echange, 'id'> {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  for (const k of Object.keys(brut)) if (!['date', 'type', 'resume'].includes(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  const d = date(brut.date, 'Date');
  if (!d) throw new ErreurSuivi(400, 'Date obligatoire.');
  if (typeof brut.type !== 'string' || !(TYPES_ECHANGE as readonly string[]).includes(brut.type)) throw new ErreurSuivi(400, 'Type d’échange invalide.');
  return { date: d, type: brut.type as TypeEchange, resume: texte(brut.resume, 'Résumé', RESUME_MAX) };
}

function relire(brut: unknown): Contact[] {
  if (!estObjet(brut) || !Array.isArray(brut.contacts)) throw new Error('clé « contacts » absente');
  return brut.contacts.map((c, i) => {
    if (!estObjet(c) || typeof c.id !== 'string' || !RE_ID.test(c.id) || typeof c.ajouteLe !== 'string' || typeof c.modifieLe !== 'string' || !Array.isArray(c.echanges)) {
      throw new Error(`contact ${i + 1} invalide`);
    }
    try {
      const { id, ajouteLe, modifieLe, echanges, ...champs } = c;
      const lus = (echanges as unknown[]).map((e) => {
        if (!estObjet(e) || typeof e.id !== 'string' || !RE_ID_ECHANGE.test(e.id)) throw new Error('échange invalide');
        const { id: idEchange, ...reste } = e;
        return { id: idEchange, ...validerEchange(reste) } as Echange;
      });
      return { id, ...validerContact(champs), echanges: lus, ajouteLe, modifieLe } as Contact;
    } catch (e) {
      throw new Error(`contact ${i + 1} : ${(e as Error).message}`);
    }
  });
}

const parDate = (a: Echange, b: Echange) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id);

export class Contacts {
  private liste: Contact[] = [];
  private empreinte = '';
  erreur: string | null = null;

  constructor(private dossier: string) {
    this.charger();
  }

  get chemin(): string {
    return join(this.dossier, FICHIER_CONTACTS);
  }

  /** Relit le fichier s'il a changé sur disque. */
  charger(): void {
    if (!existsSync(this.chemin)) {
      this.liste = [];
      this.empreinte = '';
      this.erreur = null;
      return;
    }
    const st = statSync(this.chemin);
    const empreinte = `${st.mtimeMs}:${st.size}`;
    if (empreinte === this.empreinte) return;
    this.empreinte = empreinte;
    try {
      this.liste = relire(JSON.parse(readFileSync(this.chemin, 'utf8')));
      this.erreur = null;
    } catch (e) {
      this.liste = [];
      this.erreur = `${FICHIER_CONTACTS} illisible (${(e as Error).message}) : contacts masqués et non modifiables tant qu’il n’est pas corrigé.`;
    }
  }

  /** Relit le fichier sans tenir compte de l'empreinte (après une restauration). */
  recharger(): void {
    this.empreinte = '';
    this.charger();
  }

  get contacts(): Contact[] {
    this.charger();
    return this.liste;
  }

  private ecrire(liste: Contact[]): void {
    mkdirSync(this.dossier, { recursive: true });
    const tmp = `${this.chemin}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 1, contacts: liste }, null, 2) + '\n', { mode: 0o600 });
    renameSync(tmp, this.chemin);
    this.liste = liste;
    const st = statSync(this.chemin);
    this.empreinte = `${st.mtimeMs}:${st.size}`;
  }

  private trouver(id: string): number {
    this.charger();
    if (this.erreur) throw new ErreurSuivi(423, this.erreur);
    const i = this.liste.findIndex((c) => c.id === id);
    if (i === -1) throw new ErreurSuivi(404, 'Contact introuvable.');
    return i;
  }

  private remplacer(i: number, c: Contact, maintenant: Date): Contact {
    const nouveau = { ...c, modifieLe: maintenant.toISOString() };
    this.ecrire(this.liste.map((x, k) => (k === i ? nouveau : x)));
    return nouveau;
  }

  ajouter(brut: unknown, maintenant = new Date()): Contact {
    this.charger();
    if (this.erreur) throw new ErreurSuivi(423, this.erreur);
    if (this.liste.length >= MAX_CONTACTS) throw new ErreurSuivi(400, `${MAX_CONTACTS} contacts au plus.`);
    const quand = maintenant.toISOString();
    const c: Contact = { id: `c-${randomBytes(5).toString('hex')}`, ...validerContact(brut), echanges: [], ajouteLe: quand, modifieLe: quand };
    this.ecrire([...this.liste, c]);
    return c;
  }

  modifier(id: string, brut: unknown, maintenant = new Date()): Contact {
    const i = this.trouver(id);
    return this.remplacer(i, { ...this.liste[i], ...validerContact(brut) }, maintenant);
  }

  supprimer(id: string): void {
    this.trouver(id);
    this.ecrire(this.liste.filter((c) => c.id !== id));
  }

  /** Lie ou délie une offre (depuis la page de l'offre). */
  lier(id: string, offre: unknown, lie: unknown, maintenant = new Date()): Contact {
    const i = this.trouver(id);
    if (typeof offre !== 'string' || !RE_ID_OFFRE.test(offre) || typeof lie !== 'boolean') throw new ErreurSuivi(400, 'Lien avec l’offre invalide.');
    const c = this.liste[i];
    const offres = lie ? [...new Set([...c.offres, offre])] : c.offres.filter((o) => o !== offre);
    if (offres.length > MAX_OFFRES_LIEES) throw new ErreurSuivi(400, `Offres liées : ${MAX_OFFRES_LIEES} au plus.`);
    return this.remplacer(i, { ...c, offres }, maintenant);
  }

  /**
   * Note un échange. Avec `fait` (bouton « Fait » d'une prise de contact prévue), la date prévue est effacée.
   */
  ajouterEchange(id: string, brut: unknown, maintenant = new Date()): Contact {
    const i = this.trouver(id);
    const c = this.liste[i];
    if (c.echanges.length >= MAX_ECHANGES) throw new ErreurSuivi(400, `${MAX_ECHANGES} échanges au plus par contact.`);
    const corps = estObjet(brut) ? brut : {};
    const { fait, ...reste } = corps;
    const e: Echange = { id: `e-${randomBytes(4).toString('hex')}`, ...validerEchange(reste) };
    return this.remplacer(i, { ...c, echanges: [...c.echanges, e].sort(parDate), aRecontacter: fait === true ? null : c.aRecontacter }, maintenant);
  }

  supprimerEchange(id: string, idEchange: string, maintenant = new Date()): Contact {
    const i = this.trouver(id);
    const c = this.liste[i];
    if (!c.echanges.some((e) => e.id === idEchange)) throw new ErreurSuivi(404, 'Échange introuvable.');
    return this.remplacer(i, { ...c, echanges: c.echanges.filter((e) => e.id !== idEchange) }, maintenant);
  }
}
