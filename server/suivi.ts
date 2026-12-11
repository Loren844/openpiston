// Suivi saisi dans le dashboard (statuts, dates, relances, notes, checklist, rattachements manuels),
// stocké dans /data/suivi.json, hors du dépôt. Le dépôt n'est jamais modifié.
//
// Sûreté des données :
// - écriture atomique (fichier temporaire puis renommage) ;
// - copie quotidienne dans /data/sauvegardes (30 dernières conservées) ;
// - fichier illisible : rien n'est écrasé, le suivi passe en lecture seule et l'erreur s'affiche ;
// - modifié à la main pendant que le conteneur tourne : relu avant chaque écriture.
import { randomBytes } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CHECKLIST,
  LIBELLES_ENTRETIEN,
  LIBELLES_MOTIF_CLOTURE,
  LIBELLES_STATUT_TEST,
  LIBELLES_TEST,
  MOTIFS_CLOTURE,
  STATUTS,
  STATUTS_TEST,
  TYPES_ENTRETIEN,
  TYPES_TEST,
  suiviVide,
  type Entretien,
  type EvenementSuivi,
  type JeuDeDonnees,
  type MotifCloture,
  type Offre,
  type PackageOffre,
  type PatchSuivi,
  type PointChecklist,
  type Rattachement,
  type Statut,
  type StatutTest,
  type SuiviOffre,
  type TestTechnique,
  type TypeTest,
} from '../shared/types.ts';
import { estGenerique } from './parse/documents.ts';

export const FICHIER_SUIVI = 'suivi.json';
const VERSION_FORMAT = 1;
const NOTES_MAX = 20_000;
const DETAIL_CLOTURE_MAX = 300;
const HISTORIQUE_MAX = 300;
const SAUVEGARDES_GARDEES = 30;
const RE_ID_CHECKLIST = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const ENTRETIENS_MAX = 30;
const TESTS_MAX = 20;
const TEXTE_ENTRETIEN_MAX = 20_000;
const RE_ID_ENTRETIEN = /^e-[0-9a-f]{8}$/;
const RE_ID_TEST = /^x-[0-9a-f]{8}$/;
const RE_HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ErreurSuivi extends Error {
  constructor(
    public code: 400 | 404 | 409 | 423 | 500,
    message: string,
  ) {
    super(message);
  }
}

/** Étape atteinte : 0 vue, 1 retenue, 2 candidature envoyée, 3 entretien, 4 offre. */
export function etape(s: Statut): number {
  switch (s) {
    case 'nouvelle':
    case 'ecartee':
      return 0;
    case 'retenue':
    case 'a_postuler':
      return 1;
    case 'candidature_faite':
    case 'refus':
      return 2;
    case 'entretien':
      return 3;
    case 'offre':
      return 4;
  }
}

/** Date locale du jour (AAAA-MM-JJ), dans le fuseau du conteneur (TZ). */
export function aujourdhui(maintenant = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${maintenant.getFullYear()}-${p(maintenant.getMonth() + 1)}-${p(maintenant.getDate())}`;
}

export function dateValide(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const estStatut = (v: unknown): v is Statut => typeof v === 'string' && (STATUTS as readonly string[]).includes(v);
const estMotifCloture = (v: unknown): v is MotifCloture => typeof v === 'string' && (MOTIFS_CLOTURE as readonly string[]).includes(v);
const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Relit une entrée du fichier en ne gardant que ce qui est valide (un champ abîmé n'emporte pas le reste). */
function normaliserEntree(brut: unknown): SuiviOffre {
  const s = suiviVide();
  if (!estObjet(brut)) return s;
  if (estStatut(brut.statut)) s.statut = brut.statut;
  if (dateValide(brut.dateCandidature)) s.dateCandidature = brut.dateCandidature;
  if (dateValide(brut.relance)) s.relance = brut.relance;
  if (estMotifCloture(brut.motifCloture)) s.motifCloture = brut.motifCloture;
  if (typeof brut.detailCloture === 'string') {
    const d = brut.detailCloture.replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, DETAIL_CLOTURE_MAX);
    if (d) s.detailCloture = d;
  }
  if (typeof brut.notes === 'string') s.notes = brut.notes.slice(0, NOTES_MAX);
  if (estObjet(brut.checklist)) {
    for (const [k, v] of Object.entries(brut.checklist)) if (RE_ID_CHECKLIST.test(k) && v === true) s.checklist[k] = true;
  }
  if (Array.isArray(brut.historique)) {
    s.historique = brut.historique
      .filter((e): e is EvenementSuivi => estObjet(e) && typeof e.date === 'string' && typeof e.type === 'string')
      .slice(-HISTORIQUE_MAX);
  }
  if (estObjet(brut.rattachements)) {
    for (const t of ['cv', 'lettre'] as const) {
      const v = brut.rattachements[t];
      if (v === null || typeof v === 'string') s.rattachements[t] = v;
    }
  }
  if (Array.isArray(brut.entretiens)) {
    for (const e of brut.entretiens) {
      try {
        if (estObjet(e) && typeof e.id === 'string' && RE_ID_ENTRETIEN.test(e.id)) s.entretiens.push({ id: e.id, ...validerEntretien(e) });
      } catch {
        /* entretien abîmé : ignoré, les autres sont gardés */
      }
    }
    s.entretiens = trierEntretiens(s.entretiens).slice(-ENTRETIENS_MAX);
  }
  if (Array.isArray(brut.tests)) {
    for (const t of brut.tests) {
      try {
        if (estObjet(t) && typeof t.id === 'string' && RE_ID_TEST.test(t.id)) s.tests.push({ id: t.id, ...validerTestTechnique(t) });
      } catch {
        /* test abîmé : ignoré, les autres sont gardés */
      }
    }
    s.tests = trierTests(s.tests).slice(-TESTS_MAX);
  }
  if (brut.package !== undefined && brut.package !== null) {
    try {
      const pkg = validerPackage(brut.package);
      if (pkg) s.package = pkg;
    } catch {
      /* package abîmé : ignoré, le reste est gardé */
    }
  }
  if (typeof brut.misAJour === 'string') s.misAJour = brut.misAJour;
  return s;
}

function trierEntretiens(liste: Entretien[]): Entretien[] {
  return [...liste].sort((a, b) => `${a.date} ${a.heure ?? ''}`.localeCompare(`${b.date} ${b.heure ?? ''}`));
}

function trierTests(liste: TestTechnique[]): TestTechnique[] {
  return [...liste].sort((a, b) => (a.echeance ?? '9999-99-99').localeCompare(b.echeance ?? '9999-99-99') || a.titre.localeCompare(b.titre, 'fr'));
}

function texteEntretien(v: unknown, nom: string, max: number, uneLigne: boolean): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new ErreurSuivi(400, `${nom} : texte attendu.`);
  const t = uneLigne ? v.replace(/[\x00-\x1f\x7f]+/g, ' ').trim() : v;
  if (t.length > max) throw new ErreurSuivi(400, `${nom} trop long (${max} caractères au plus).`);
  return t;
}

const RE_ID_CONTACT = /^c-[0-9a-f]{10}$/;
const MAX_CONTACTS_ENTRETIEN = 20;

/** Champs d'un entretien, validés (sans l'id). */
export function validerEntretien(brut: unknown): Omit<Entretien, 'id'> {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Entretien invalide.');
  if (!dateValide(brut.date)) throw new ErreurSuivi(400, 'Date de l’entretien invalide : attendu AAAA-MM-JJ.');
  const heure = brut.heure === undefined || brut.heure === null || brut.heure === '' ? null : brut.heure;
  if (heure !== null && (typeof heure !== 'string' || !RE_HEURE.test(heure))) throw new ErreurSuivi(400, 'Heure invalide : attendu HH:MM.');
  if (typeof brut.type !== 'string' || !(TYPES_ENTRETIEN as readonly string[]).includes(brut.type)) throw new ErreurSuivi(400, 'Type d’entretien inconnu.');
  let contactIds: string[] | undefined;
  if (brut.contactIds !== undefined && brut.contactIds !== null) {
    if (!Array.isArray(brut.contactIds)) throw new ErreurSuivi(400, 'Contacts de l’entretien : liste attendue.');
    const propres: string[] = [];
    const vus = new Set<string>();
    for (const cid of brut.contactIds) {
      if (typeof cid !== 'string' || !RE_ID_CONTACT.test(cid)) throw new ErreurSuivi(400, 'Identifiant de contact invalide.');
      if (!vus.has(cid)) {
        vus.add(cid);
        propres.push(cid);
      }
    }
    if (propres.length > MAX_CONTACTS_ENTRETIEN) throw new ErreurSuivi(400, `${MAX_CONTACTS_ENTRETIEN} contacts au plus par entretien.`);
    if (propres.length > 0) contactIds = propres;
  }
  return {
    date: brut.date,
    heure: heure as string | null,
    type: brut.type as Entretien['type'],
    lieu: texteEntretien(brut.lieu, 'Lieu', 300, true),
    interlocuteurs: texteEntretien(brut.interlocuteurs, 'Interlocuteurs', 300, true),
    ...(contactIds ? { contactIds } : {}),
    preparation: texteEntretien(brut.preparation, 'Préparation', TEXTE_ENTRETIEN_MAX, false),
    compteRendu: texteEntretien(brut.compteRendu, 'Compte rendu', TEXTE_ENTRETIEN_MAX, false),
  };
}

/** Champs d'un test technique / étude de cas, validés (sans l'id). */
export function validerTestTechnique(brut: unknown): Omit<TestTechnique, 'id'> {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Test technique invalide.');
  const titre = texteEntretien(brut.titre, 'Titre du test', 140, true);
  if (!titre) throw new ErreurSuivi(400, 'Titre du test obligatoire.');
  if (typeof brut.type !== 'string' || !(TYPES_TEST as readonly string[]).includes(brut.type)) throw new ErreurSuivi(400, 'Type de test inconnu.');
  if (typeof brut.statut !== 'string' || !(STATUTS_TEST as readonly string[]).includes(brut.statut)) throw new ErreurSuivi(400, 'Statut de test inconnu.');
  const echeance = brut.echeance === undefined || brut.echeance === null || brut.echeance === '' ? null : brut.echeance;
  if (echeance !== null && !dateValide(echeance)) throw new ErreurSuivi(400, 'Date limite invalide : attendu AAAA-MM-JJ.');
  const lien = texteEntretien(brut.lien, 'Lien', 500, true);
  if (lien && /^\s*(javascript|data|vbscript):/i.test(lien)) throw new ErreurSuivi(400, 'Lien refusé.');
  return {
    titre,
    type: brut.type as TypeTest,
    statut: brut.statut as StatutTest,
    echeance: echeance as string | null,
    lien,
    notes: texteEntretien(brut.notes, 'Notes du test', TEXTE_ENTRETIEN_MAX, false),
  };
}

/** Valide le bloc Conditions & package. Retourne null si tous les champs sont vides. */
export function validerPackage(brut: unknown): PackageOffre | null {
  if (brut === null || brut === undefined) return null;
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Conditions & package invalides.');
  let fixeBrutAnnuel: number | null = null;
  if (brut.fixeBrutAnnuel !== undefined && brut.fixeBrutAnnuel !== null && brut.fixeBrutAnnuel !== '') {
    if (typeof brut.fixeBrutAnnuel !== 'number' || !Number.isInteger(brut.fixeBrutAnnuel) || brut.fixeBrutAnnuel < 0 || brut.fixeBrutAnnuel > 2_000_000) {
      throw new ErreurSuivi(400, 'Salaire fixe brut annuel invalide (entier entre 0 et 2 000 000 €).');
    }
    fixeBrutAnnuel = brut.fixeBrutAnnuel;
  }
  const dateDebut = brut.dateDebut === undefined || brut.dateDebut === null || brut.dateDebut === '' ? null : brut.dateDebut;
  if (dateDebut !== null && !dateValide(dateDebut)) throw new ErreurSuivi(400, 'Date de début invalide : attendu AAAA-MM-JJ.');
  const dateLimiteReponse = brut.dateLimiteReponse === undefined || brut.dateLimiteReponse === null || brut.dateLimiteReponse === '' ? null : brut.dateLimiteReponse;
  if (dateLimiteReponse !== null && !dateValide(dateLimiteReponse)) throw new ErreurSuivi(400, 'Date limite de réponse invalide : attendu AAAA-MM-JJ.');
  const pkg: PackageOffre = {
    fixeBrutAnnuel,
    variable: texteEntretien(brut.variable, 'Variable / bonus', 200, true),
    interessement: texteEntretien(brut.interessement, 'Intéressement / participation', 200, true),
    avantages: texteEntretien(brut.avantages, 'Avantages', 500, false),
    teletravailConfirme: texteEntretien(brut.teletravailConfirme, 'Télétravail confirmé', 200, true),
    dateDebut: dateDebut as string | null,
    dateLimiteReponse: dateLimiteReponse as string | null,
    notesNegociation: texteEntretien(brut.notesNegociation, 'Notes de négociation', 10_000, false),
  };
  const vide =
    pkg.fixeBrutAnnuel === null &&
    !pkg.variable &&
    !pkg.interessement &&
    !pkg.avantages.trim() &&
    !pkg.teletravailConfirme &&
    pkg.dateDebut === null &&
    pkg.dateLimiteReponse === null &&
    !pkg.notesNegociation.trim();
  return vide ? null : pkg;
}

const quand = (e: Pick<Entretien, 'date' | 'heure'>) => (e.heure ? `${e.date} à ${e.heure}` : e.date);

function entreeVide(s: SuiviOffre): boolean {
  return (
    s.statut === null &&
    s.dateCandidature === null &&
    s.relance === null &&
    !s.motifCloture &&
    !s.detailCloture &&
    s.notes === '' &&
    Object.keys(s.checklist).length === 0 &&
    s.historique.length === 0 &&
    Object.keys(s.rattachements).length === 0 &&
    s.entretiens.length === 0 &&
    s.tests.length === 0 &&
    !s.package
  );
}

export function checklistComplete(s: SuiviOffre, points: PointChecklist[] = CHECKLIST): boolean {
  return points.every((c) => s.checklist[c.id] === true);
}

export class Suivi {
  private offres = new Map<string, SuiviOffre>();
  /** Empreinte du fichier sur disque (date de modification + taille) pour détecter une édition à la main. */
  private empreinte = '';
  private _version = 0;
  erreur: string | null = null;

  constructor(private dossier: string) {
    this.charger();
  }

  get chemin(): string {
    return join(this.dossier, FICHIER_SUIVI);
  }

  get version(): number {
    return this._version;
  }

  get lectureSeule(): boolean {
    return this.erreur !== null;
  }

  get nbSuivies(): number {
    return this.offres.size;
  }

  /** Relit le fichier s'il a changé sur disque (ou au premier appel). */
  charger(): void {
    if (!existsSync(this.chemin)) {
      if (this.empreinte !== '' || this.erreur) this._version++;
      this.offres.clear();
      this.empreinte = '';
      this.erreur = null;
      return;
    }
    const st = statSync(this.chemin);
    const empreinte = `${st.mtimeMs}:${st.size}`;
    if (empreinte === this.empreinte && this.erreur === null) return;
    this.empreinte = empreinte;
    this._version++;
    try {
      const brut: unknown = JSON.parse(readFileSync(this.chemin, 'utf8'));
      if (!estObjet(brut) || !estObjet(brut.offres)) throw new Error('clé « offres » absente');
      this.offres.clear();
      for (const [id, e] of Object.entries(brut.offres)) this.offres.set(id, normaliserEntree(e));
      this.erreur = null;
    } catch (e) {
      // On n'écrase jamais un fichier qu'on n'a pas su lire : il contient peut-être des semaines de suivi.
      this.erreur = `${FICHIER_SUIVI} illisible (${(e as Error).message}) : suivi en lecture seule. Corrigez ou restaurez une copie de ${join(this.dossier, 'sauvegardes')}, puis rechargez.`;
    }
  }

  /** Relit le fichier sans tenir compte de l'empreinte (après une restauration). */
  recharger(): void {
    this.empreinte = '';
    this.erreur = null;
    this._version++;
    this.charger();
  }

  get(id: string): SuiviOffre {
    return this.offres.get(id) ?? suiviVide();
  }

  ids(): string[] {
    return [...this.offres.keys()];
  }

  /** Contenu exporté (identique au fichier). */
  exporter(): string {
    const offres: Record<string, SuiviOffre> = {};
    for (const [id, s] of [...this.offres].sort(([a], [b]) => a.localeCompare(b))) offres[id] = s;
    return JSON.stringify({ version: VERSION_FORMAT, offres }, null, 2) + '\n';
  }

  private ecrire(): void {
    mkdirSync(this.dossier, { recursive: true });
    if (existsSync(this.chemin)) this.sauvegarder();
    const tmp = `${this.chemin}.${process.pid}.tmp`;
    writeFileSync(tmp, this.exporter(), { mode: 0o600 });
    renameSync(tmp, this.chemin);
    const st = statSync(this.chemin);
    this.empreinte = `${st.mtimeMs}:${st.size}`;
    this._version++;
  }

  /** Une copie par jour, avant la première écriture du jour ; les plus anciennes sont supprimées. */
  private sauvegarder(): void {
    const dossier = join(this.dossier, 'sauvegardes');
    mkdirSync(dossier, { recursive: true });
    const cible = join(dossier, `suivi-${aujourdhui()}.json`);
    if (!existsSync(cible)) copyFileSync(this.chemin, cible);
    const copies = readdirSync(dossier)
      .filter((f) => /^suivi-\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort();
    for (const f of copies.slice(0, Math.max(0, copies.length - SAUVEGARDES_GARDEES))) rmSync(join(dossier, f), { force: true });
  }

  /** Oublie le suivi d'une offre (offre ajoutée à la main supprimée). */
  supprimer(id: string): void {
    this.charger();
    if (this.lectureSeule) throw new ErreurSuivi(423, this.erreur!);
    if (!this.offres.delete(id)) return;
    this.ecrire();
  }

  /**
   * Applique une modification à l'offre `offre` (telle que lue dans le dépôt, avant fusion) et enregistre.
   * `documents` : ids des documents existants, pour valider un rattachement manuel.
   */
  appliquer(offre: Offre, patch: unknown, documents: Map<string, 'cv' | 'lettre'>, maintenant = new Date(), points: PointChecklist[] = CHECKLIST): SuiviOffre {
    this.charger();
    if (this.lectureSeule) throw new ErreurSuivi(423, this.erreur!);
    const p = validerPatch(patch, documents, points);
    const avant = this.get(offre.id);
    const s: SuiviOffre = structuredClone(avant);
    const horodatage = maintenant.toISOString();
    const jour = aujourdhui(maintenant);
    const evenements: EvenementSuivi[] = [];

    if (p.notes !== undefined) s.notes = p.notes;
    if (p.checklist) {
      for (const [k, v] of Object.entries(p.checklist)) {
        if (v) s.checklist[k] = true;
        else delete s.checklist[k];
      }
    }

    if (p.statut !== undefined) {
      const effectifAvant = avant.statut ?? offre.statutLu;
      const effectifApres = p.statut ?? offre.statutLu;
      if (p.statut === 'candidature_faite' && etape(effectifAvant) < 2 && !checklistComplete(s, points)) {
        throw new ErreurSuivi(409, 'Cochez toute la checklist de vérification avant d’indiquer la candidature comme faite.');
      }
      if (p.statut !== avant.statut) {
        s.statut = p.statut;
        if (effectifApres !== effectifAvant || p.statut === null) {
          evenements.push({
            date: horodatage,
            type: 'statut',
            de: effectifAvant,
            vers: effectifApres,
            ...(p.statut === null ? { texte: 'retour au statut du dépôt' } : {}),
          });
        }
        // Candidature envoyée maintenant : la date du jour, sauf si une date est fournie.
        if (etape(effectifApres) >= 2 && etape(effectifAvant) < 2 && p.dateCandidature === undefined && !s.dateCandidature) {
          s.dateCandidature = jour;
        }
        // Retour avant l'envoi (correction) : la date de candidature n'a plus de sens.
        if (etape(effectifApres) < 2 && p.dateCandidature === undefined) s.dateCandidature = null;
        // Quitte « refus » sans motif fourni : on nettoie le motif de clôture.
        if (effectifApres !== 'refus' && p.motifCloture === undefined && p.detailCloture === undefined) {
          delete s.motifCloture;
          delete s.detailCloture;
        }
      }
    }

    if (p.dateCandidature !== undefined) {
      if (p.dateCandidature && p.dateCandidature > jour) throw new ErreurSuivi(400, 'La date de candidature ne peut pas être dans le futur.');
      s.dateCandidature = p.dateCandidature;
    }
    if (s.dateCandidature !== avant.dateCandidature) {
      const texte = s.dateCandidature ? `envoyée le ${s.dateCandidature}` : 'date de candidature effacée';
      // Passage à « candidature faite » : la date accompagne le changement de statut au lieu d'un second événement.
      const changement = evenements.find((e) => e.type === 'statut' && e.vers && etape(e.vers) >= 2 && s.dateCandidature);
      if (changement) changement.texte = texte;
      else evenements.push({ date: horodatage, type: 'candidature', texte: s.dateCandidature ? `candidature envoyée le ${s.dateCandidature}` : texte });
    }

    if (p.motifCloture !== undefined) {
      if (p.motifCloture) s.motifCloture = p.motifCloture;
      else delete s.motifCloture;
    }
    if (p.detailCloture !== undefined) {
      if (p.detailCloture) s.detailCloture = p.detailCloture;
      else delete s.detailCloture;
    }
    if (s.motifCloture && s.motifCloture !== avant.motifCloture) {
      const texteMotif = `motif : ${LIBELLES_MOTIF_CLOTURE[s.motifCloture].toLowerCase()}`;
      const changementRefus = evenements.find((e) => e.type === 'statut' && e.vers === 'refus');
      if (changementRefus) changementRefus.texte = changementRefus.texte ? `${changementRefus.texte} · ${texteMotif}` : texteMotif;
    }

    if (p.relanceFaite) {
      evenements.push({ date: horodatage, type: 'relance_faite', texte: avant.relance ? `relance prévue le ${avant.relance}, faite le ${jour}` : `relance faite le ${jour}` });
      s.relance = null;
    }
    if (p.relance !== undefined && p.relance !== s.relance) {
      s.relance = p.relance;
      evenements.push({ date: horodatage, type: 'relance_prevue', texte: p.relance ? `relance prévue le ${p.relance}` : 'relance annulée' });
    }

    if (p.rattachement) {
      const { type, mode, documentId } = p.rattachement;
      const nouveau = mode === 'auto' ? undefined : mode === 'aucun' ? null : documentId!;
      if (nouveau !== s.rattachements[type]) {
        if (nouveau === undefined) delete s.rattachements[type];
        else s.rattachements[type] = nouveau;
        const libelle = type === 'cv' ? 'CV' : 'lettre';
        evenements.push({
          date: horodatage,
          type: 'rattachement',
          texte: mode === 'auto' ? `${libelle} : rattachement automatique` : mode === 'aucun' ? `${libelle} : aucun document` : `${libelle} : ${documentId}`,
        });
      }
    }

    if (p.entretien) {
      if (p.entretien.action === 'supprimer') {
        const id = p.entretien.id;
        const e = s.entretiens.find((x) => x.id === id);
        if (!e) throw new ErreurSuivi(404, 'Entretien introuvable : la page n’est peut-être plus à jour.');
        s.entretiens = s.entretiens.filter((x) => x.id !== id);
        evenements.push({ date: horodatage, type: 'entretien', texte: `entretien du ${quand(e)} supprimé` });
      } else {
        const { id, ...champs } = p.entretien.entretien;
        const existant = id ? s.entretiens.find((x) => x.id === id) : undefined;
        if (id && !existant) throw new ErreurSuivi(404, 'Entretien introuvable : la page n’est peut-être plus à jour.');
        if (existant) {
          const { id: _id, ...avantChamps } = existant;
          if (JSON.stringify(avantChamps) !== JSON.stringify({ ...avantChamps, ...champs })) {
            Object.assign(existant, champs);
            evenements.push({ date: horodatage, type: 'entretien', texte: `entretien du ${quand(champs)} modifié` });
          }
        } else {
          if (s.entretiens.length >= ENTRETIENS_MAX) throw new ErreurSuivi(400, `${ENTRETIENS_MAX} entretiens au plus par offre.`);
          s.entretiens.push({ id: `e-${randomBytes(4).toString('hex')}`, ...champs });
          evenements.push({ date: horodatage, type: 'entretien', texte: `entretien (${LIBELLES_ENTRETIEN[champs.type].toLowerCase()}) prévu le ${quand(champs)}` });
          // Un entretien après une candidature envoyée : le statut passe à « entretien ». Rien n'est déduit
          // avant l'envoi (on ne connaît pas la date de candidature).
          const effectif = s.statut ?? offre.statutLu;
          if (effectif === 'candidature_faite' && p.statut === undefined) {
            s.statut = 'entretien';
            evenements.push({ date: horodatage, type: 'statut', de: effectif, vers: 'entretien' });
          }
        }
        s.entretiens = trierEntretiens(s.entretiens);
      }
    }

    if (p.test) {
      if (p.test.action === 'supprimer') {
        const id = p.test.id;
        const t = s.tests.find((x) => x.id === id);
        if (!t) throw new ErreurSuivi(404, 'Test technique introuvable : la page n’est peut-être plus à jour.');
        s.tests = s.tests.filter((x) => x.id !== id);
        evenements.push({ date: horodatage, type: 'test', texte: `test « ${t.titre} » supprimé` });
      } else {
        const { id, ...champs } = p.test.test;
        const existant = id ? s.tests.find((x) => x.id === id) : undefined;
        if (id && !existant) throw new ErreurSuivi(404, 'Test technique introuvable : la page n’est peut-être plus à jour.');
        if (existant) {
          const { id: _id, ...avantChamps } = existant;
          if (JSON.stringify(avantChamps) !== JSON.stringify({ ...avantChamps, ...champs })) {
            const statutChange = existant.statut !== champs.statut;
            Object.assign(existant, champs);
            evenements.push({
              date: horodatage,
              type: 'test',
              texte: statutChange
                ? `test « ${champs.titre} » : ${LIBELLES_STATUT_TEST[champs.statut].toLowerCase()}`
                : `test « ${champs.titre} » modifié`,
            });
          }
        } else {
          if (s.tests.length >= TESTS_MAX) throw new ErreurSuivi(400, `${TESTS_MAX} tests techniques au plus par offre.`);
          s.tests.push({ id: `x-${randomBytes(4).toString('hex')}`, ...champs });
          evenements.push({
            date: horodatage,
            type: 'test',
            texte: `test (${LIBELLES_TEST[champs.type].toLowerCase()}) « ${champs.titre} » ajouté${champs.echeance ? ` · échéance ${champs.echeance}` : ''}`,
          });
        }
        s.tests = trierTests(s.tests);
      }
    }

    if (p.package !== undefined) {
      const avantPkg = JSON.stringify(s.package ?? null);
      const apresPkg = JSON.stringify(p.package ?? null);
      if (avantPkg !== apresPkg) {
        if (p.package) {
          s.package = p.package;
          evenements.push({
            date: horodatage,
            type: 'package',
            texte: p.package.fixeBrutAnnuel !== null ? `conditions & package enregistrés (${p.package.fixeBrutAnnuel} € brut/an)` : 'conditions & package mis à jour',
          });
        } else {
          delete s.package;
          evenements.push({ date: horodatage, type: 'package', texte: 'conditions & package effacés' });
        }
      }
    }

    s.historique = [...s.historique, ...evenements].slice(-HISTORIQUE_MAX);
    const change = JSON.stringify({ ...s, misAJour: null }) !== JSON.stringify({ ...avant, misAJour: null });
    if (!change) return avant;
    s.misAJour = horodatage;
    if (entreeVide(s)) this.offres.delete(offre.id);
    else this.offres.set(offre.id, s);
    this.ecrire();
    return s;
  }
}

/** Valide le corps d'une requête de modification. Tout champ inconnu ou mal formé est refusé (400). */
export function validerPatch(brut: unknown, documents: Map<string, 'cv' | 'lettre'>, points: PointChecklist[] = CHECKLIST): PatchSuivi {
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Corps de requête invalide.');
  const autorises = new Set(['statut', 'dateCandidature', 'relance', 'relanceFaite', 'motifCloture', 'detailCloture', 'notes', 'checklist', 'rattachement', 'entretien', 'test', 'package']);
  for (const k of Object.keys(brut)) if (!autorises.has(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  const p: PatchSuivi = {};
  if ('statut' in brut) {
    if (brut.statut !== null && !estStatut(brut.statut)) throw new ErreurSuivi(400, 'Statut inconnu.');
    p.statut = brut.statut as Statut | null;
  }
  for (const champ of ['dateCandidature', 'relance'] as const) {
    if (champ in brut) {
      const v = brut[champ];
      if (v !== null && !dateValide(v)) throw new ErreurSuivi(400, `Date invalide (${champ}) : attendu AAAA-MM-JJ.`);
      p[champ] = v as string | null;
    }
  }
  if ('relanceFaite' in brut) {
    if (brut.relanceFaite !== true) throw new ErreurSuivi(400, 'relanceFaite doit valoir true.');
    p.relanceFaite = true;
  }
  if ('motifCloture' in brut) {
    if (brut.motifCloture !== null && !estMotifCloture(brut.motifCloture)) throw new ErreurSuivi(400, 'Motif de clôture inconnu.');
    p.motifCloture = brut.motifCloture as MotifCloture | null;
  }
  if ('detailCloture' in brut) {
    if (typeof brut.detailCloture !== 'string') throw new ErreurSuivi(400, 'Le détail de clôture doit être du texte.');
    const d = brut.detailCloture.replace(/[\x00-\x1f\x7f]+/g, ' ').trim();
    if (d.length > DETAIL_CLOTURE_MAX) throw new ErreurSuivi(400, `Détail de clôture trop long (${DETAIL_CLOTURE_MAX} caractères au plus).`);
    p.detailCloture = d;
  }
  if ('notes' in brut) {
    if (typeof brut.notes !== 'string') throw new ErreurSuivi(400, 'Les notes doivent être du texte.');
    if (brut.notes.length > NOTES_MAX) throw new ErreurSuivi(400, `Notes trop longues (${NOTES_MAX} caractères au plus).`);
    p.notes = brut.notes;
  }
  if ('checklist' in brut) {
    if (!estObjet(brut.checklist)) throw new ErreurSuivi(400, 'Checklist invalide.');
    const idsChecklist = new Set(points.map((c) => c.id));
    for (const [k, v] of Object.entries(brut.checklist)) {
      if (!idsChecklist.has(k) || typeof v !== 'boolean') throw new ErreurSuivi(400, `Point de checklist invalide : ${k}.`);
    }
    p.checklist = brut.checklist as Record<string, boolean>;
  }
  if ('rattachement' in brut) {
    const r = brut.rattachement;
    if (!estObjet(r) || (r.type !== 'cv' && r.type !== 'lettre') || !['auto', 'aucun', 'document'].includes(r.mode as string)) {
      throw new ErreurSuivi(400, 'Rattachement invalide.');
    }
    if (r.mode === 'document') {
      if (typeof r.documentId !== 'string' || documents.get(r.documentId) !== r.type) {
        throw new ErreurSuivi(400, `Document introuvable parmi les ${r.type === 'cv' ? 'CV' : 'lettres'}.`);
      }
    }
    p.rattachement = { type: r.type, mode: r.mode as 'auto' | 'aucun' | 'document', ...(r.mode === 'document' ? { documentId: r.documentId as string } : {}) };
  }
  if ('entretien' in brut) {
    const e = brut.entretien;
    if (!estObjet(e)) throw new ErreurSuivi(400, 'Entretien invalide.');
    if (e.action === 'supprimer') {
      if (typeof e.id !== 'string' || !RE_ID_ENTRETIEN.test(e.id)) throw new ErreurSuivi(400, 'Entretien invalide.');
      p.entretien = { action: 'supprimer', id: e.id };
    } else if (e.action === 'enregistrer' && estObjet(e.entretien)) {
      const id = e.entretien.id;
      if (id !== undefined && (typeof id !== 'string' || !RE_ID_ENTRETIEN.test(id))) throw new ErreurSuivi(400, 'Entretien invalide.');
      p.entretien = { action: 'enregistrer', entretien: { ...validerEntretien(e.entretien), ...(id ? { id } : {}) } };
    } else {
      throw new ErreurSuivi(400, 'Entretien : action « enregistrer » ou « supprimer » attendue.');
    }
  }
  if ('test' in brut) {
    const t = brut.test;
    if (!estObjet(t)) throw new ErreurSuivi(400, 'Test technique invalide.');
    if (t.action === 'supprimer') {
      if (typeof t.id !== 'string' || !RE_ID_TEST.test(t.id)) throw new ErreurSuivi(400, 'Test technique invalide.');
      p.test = { action: 'supprimer', id: t.id };
    } else if (t.action === 'enregistrer' && estObjet(t.test)) {
      const id = t.test.id;
      if (id !== undefined && (typeof id !== 'string' || !RE_ID_TEST.test(id))) throw new ErreurSuivi(400, 'Test technique invalide.');
      p.test = { action: 'enregistrer', test: { ...validerTestTechnique(t.test), ...(id ? { id } : {}) } };
    } else {
      throw new ErreurSuivi(400, 'Test technique : action « enregistrer » ou « supprimer » attendue.');
    }
  }
  if ('package' in brut) {
    p.package = validerPackage(brut.package);
  }
  return p;
}

/**
 * Jeu de données vu par l'interface : le dépôt, avec le suivi par-dessus.
 * Le statut du suivi prime sur celui du dépôt ; les rattachements manuels remplacent les automatiques.
 */
export function fusionner(jeu: JeuDeDonnees, suivi: Suivi): JeuDeDonnees {
  suivi.charger();
  const docs = new Map(jeu.documents.map((d) => [d.id, d]));
  const avertissements = [...jeu.avertissements];
  if (suivi.erreur) avertissements.unshift({ fichier: FICHIER_SUIVI, message: suivi.erreur });

  const offres = jeu.offres.map((o): Offre => {
    const s = suivi.get(o.id);
    const r: Record<'cv' | 'lettre', Rattachement | null> = { cv: o.cv, lettre: o.lettre };
    for (const t of ['cv', 'lettre'] as const) {
      const choix = s.rattachements[t];
      if (choix === undefined) continue;
      if (choix === null) r[t] = null;
      else if (docs.get(choix)?.type === t) r[t] = { documentId: choix, score: 1, confiance: 'manuel' };
      else avertissements.push({ fichier: FICHIER_SUIVI, message: `Document rattaché à la main introuvable (${choix}) pour « ${o.poste ?? o.id} » : rattachement automatique utilisé.` });
    }
    return { ...o, statut: s.statut ?? o.statutLu, cv: r.cv, lettre: r.lettre, suivi: s };
  });

  const ids = new Set(offres.map((o) => o.id));
  const orphelins = suivi.ids().filter((id) => !ids.has(id));
  if (orphelins.length) {
    avertissements.push({
      fichier: FICHIER_SUIVI,
      message: `${orphelins.length} offre(s) suivie(s) absente(s) du dépôt (ID renommé ou ligne retirée) : ${orphelins.slice(0, 5).join(', ')}${orphelins.length > 5 ? '…' : ''}. Le suivi est conservé.`,
    });
  }

  const rattaches = new Set(offres.flatMap((o) => [o.cv?.documentId, o.lettre?.documentId]).filter(Boolean));
  return {
    ...jeu,
    offres,
    avertissements,
    documentsNonRattaches: jeu.documents.filter((d) => !rattaches.has(d.id) && !estGenerique(d)).map((d) => d.id),
    etatSuivi: { lectureSeule: suivi.lectureSeule, erreur: suivi.erreur, nbSuivies: suivi.nbSuivies },
  };
}
