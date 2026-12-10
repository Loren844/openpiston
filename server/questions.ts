// Banque de questions d'entretien (v6), dans /data/questions.json : la question, votre réponse préparée,
// et les entretiens où elle a été posée. Le dépôt n'est jamais modifié.
import { randomBytes } from 'node:crypto';
import { CATEGORIES_QUESTION, TYPES_ENTRETIEN, type CategorieQuestion, type ChampsQuestion, type Question, type TypeEntretien } from '../shared/types.ts';
import { StockJson, estObjet, ligne, texte } from './stockage.ts';
import { ErreurSuivi } from './suivi.ts';

export const FICHIER_QUESTIONS = 'questions.json';
const MAX_QUESTIONS = 2000;
const MAX_POSEES = 200;
const REPONSE_MAX = 20_000;
const RE_ID = /^q-[0-9a-f]{8}$/;
/** Même forme que les ID d'offre servis par l'API et les ID d'entretien du suivi. */
const RE_ID_OFFRE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,130}$/;
const RE_ID_ENTRETIEN = /^e-[0-9a-f]{8}$/;

export function validerQuestion(brut: unknown): ChampsQuestion {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  const autorises = new Set(['texte', 'reponse', 'categorie', 'entreprise', 'typesEntretien']);
  for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  if (typeof brut.categorie !== 'string' || !(CATEGORIES_QUESTION as readonly string[]).includes(brut.categorie)) throw new ErreurSuivi(400, 'Catégorie invalide.');
  let types: TypeEntretien[] = [];
  if (brut.typesEntretien !== undefined && brut.typesEntretien !== null) {
    if (!Array.isArray(brut.typesEntretien) || !brut.typesEntretien.every((t) => (TYPES_ENTRETIEN as readonly unknown[]).includes(t))) {
      throw new ErreurSuivi(400, 'Types d’entretien invalides.');
    }
    types = TYPES_ENTRETIEN.filter((t) => (brut.typesEntretien as unknown[]).includes(t));
  }
  return {
    texte: ligne(brut.texte, 'Question', 500, true)!,
    reponse: texte(brut.reponse, 'Réponse', REPONSE_MAX),
    categorie: brut.categorie as CategorieQuestion,
    entreprise: ligne(brut.entreprise, 'Entreprise', 200),
    typesEntretien: types,
  };
}

function relire(brut: unknown): Question[] {
  if (!Array.isArray(brut)) throw new Error('liste attendue');
  return brut.map((q, i) => {
    if (!estObjet(q) || typeof q.id !== 'string' || !RE_ID.test(q.id) || typeof q.ajouteeLe !== 'string' || typeof q.modifieeLe !== 'string' || !Array.isArray(q.posees)) {
      throw new Error(`question ${i + 1} invalide`);
    }
    try {
      const { id, ajouteeLe, modifieeLe, posees, ...champs } = q;
      const p = (posees as unknown[]).map((x) => {
        if (!estObjet(x) || typeof x.offre !== 'string' || !RE_ID_OFFRE.test(x.offre) || typeof x.entretien !== 'string' || !RE_ID_ENTRETIEN.test(x.entretien)) {
          throw new Error('entretien lié invalide');
        }
        return { offre: x.offre, entretien: x.entretien };
      });
      return { id, ...validerQuestion(champs), posees: p, ajouteeLe, modifieeLe } as Question;
    } catch (e) {
      throw new Error(`question ${i + 1} : ${(e as Error).message}`);
    }
  });
}

export class Questions extends StockJson<Question[]> {
  constructor(dossier: string) {
    super(dossier, FICHIER_QUESTIONS, 'questions', () => [], relire, 'banque de questions masquée et non modifiable');
  }

  get questions(): Question[] {
    return this.donnees;
  }

  private trouver(id: string): { liste: Question[]; i: number } {
    const liste = this.modifiables();
    const i = liste.findIndex((q) => q.id === id);
    if (i === -1) throw new ErreurSuivi(404, 'Question introuvable.');
    return { liste, i };
  }

  private remplacer(liste: Question[], i: number, q: Question, maintenant: Date): Question {
    const nouvelle = { ...q, modifieeLe: maintenant.toISOString() };
    this.ecrire(liste.map((x, k) => (k === i ? nouvelle : x)));
    return nouvelle;
  }

  ajouter(brut: unknown, maintenant = new Date()): Question {
    const liste = this.modifiables();
    if (liste.length >= MAX_QUESTIONS) throw new ErreurSuivi(400, `${MAX_QUESTIONS} questions au plus.`);
    const quand = maintenant.toISOString();
    const q: Question = { id: `q-${randomBytes(4).toString('hex')}`, ...validerQuestion(brut), posees: [], ajouteeLe: quand, modifieeLe: quand };
    this.ecrire([...liste, q]);
    return q;
  }

  modifier(id: string, brut: unknown, maintenant = new Date()): Question {
    const { liste, i } = this.trouver(id);
    return this.remplacer(liste, i, { ...liste[i], ...validerQuestion(brut) }, maintenant);
  }

  supprimer(id: string): void {
    const { liste } = this.trouver(id);
    this.ecrire(liste.filter((q) => q.id !== id));
  }

  /** Coche ou décoche « posée » pour un entretien d'une offre. */
  marquer(id: string, brut: unknown, maintenant = new Date()): Question {
    const { liste, i } = this.trouver(id);
    if (!estObjet(brut) || typeof brut.offre !== 'string' || !RE_ID_OFFRE.test(brut.offre) || typeof brut.entretien !== 'string' || !RE_ID_ENTRETIEN.test(brut.entretien) || typeof brut.posee !== 'boolean') {
      throw new ErreurSuivi(400, 'Entretien invalide.');
    }
    const q = liste[i];
    const autres = q.posees.filter((p) => !(p.offre === brut.offre && p.entretien === brut.entretien));
    const posees = brut.posee ? [...autres, { offre: brut.offre, entretien: brut.entretien }] : autres;
    if (posees.length > MAX_POSEES) throw new ErreurSuivi(400, `${MAX_POSEES} entretiens au plus par question.`);
    return this.remplacer(liste, i, { ...q, posees }, maintenant);
  }
}
