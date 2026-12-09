// Inventaire des CV et lettres, et rattachement approximatif aux offres par le nom de fichier.
import type { DocumentCandidature, Rattachement } from '../../shared/types.ts';
import { lireDate, joursEntre } from './dates.ts';
import { hashCourt, jetons, jetonsProches } from './texte.ts';

const MOTS_DOCUMENT = ['cv', 'lettre', 'lettres', 'lm', 'motivation', 'resume', 'brouillon', 'final', 'v1', 'v2', 'v3'];
const LANGUES = new Set(['fr', 'en', 'it', 'es', 'de']);

/**
 * Regroupe les fichiers de `cv/` et `lettres/` par nom de base (sans extension).
 * Ignore les fichiers commençant par `_` (modèles, scripts) ou `.`.
 */
export function inventorierDocuments(chemins: string[]): DocumentCandidature[] {
  const groupes = new Map<string, DocumentCandidature>();
  for (const chemin of chemins) {
    const m = chemin.match(/^(cv|lettres)\/([^/]+)\.([a-z0-9]+)$/i);
    if (!m) continue;
    const [, dossier, nom, extBrute] = m;
    if (nom.startsWith('_') || nom.startsWith('.')) continue;
    const ext = extBrute.toLowerCase();
    const cle = `${dossier}/${nom}`;
    let doc = groupes.get(cle);
    if (!doc) {
      const sansDate = nom.replace(/\d{4}-\d{1,2}-\d{1,2}/g, ' ').replace(/\b\d{4}-\d{2}\b/g, ' ');
      doc = {
        id: hashCourt(cle),
        type: dossier === 'cv' ? 'cv' : 'lettre',
        nom,
        dossier: dossier as 'cv' | 'lettres',
        tex: null,
        pdf: null,
        autres: [],
        date: lireDate(nom),
        jetons: jetons(sansDate, MOTS_DOCUMENT),
      };
      groupes.set(cle, doc);
    }
    if (ext === 'tex') doc.tex = chemin;
    else if (ext === 'pdf') doc.pdf = chemin;
    else doc.autres.push(chemin);
  }
  // Un document sans .tex ni .pdf (ex. seulement un .md) n'est pas un CV/lettre exploitable.
  return [...groupes.values()].filter((d) => d.tex || d.pdf).sort((a, b) => a.nom.localeCompare(b.nom));
}

/** Document générique (ex. `cv-fr-2026-12.pdf`) : aucun mot propre à une offre. */
export function estGenerique(doc: DocumentCandidature): boolean {
  return doc.jetons.filter((t) => !LANGUES.has(t)).length === 0;
}

export interface CibleRattachement {
  id: string;
  entreprise: string | null;
  poste: string | null;
  /** Jetons supplémentaires (nom de la fiche). */
  jetonsEnPlus: string[];
  dates: string[];
  /** Offre écartée : on prépare rarement un dossier pour elle, léger malus. */
  ecartee?: boolean;
  /** Noms exacts (ID du journal, nom de la fiche) : un document qui porte ce nom est rattaché sans calcul. */
  noms?: string[];
}

/** Score 0..1 d'un document pour une offre. 0 si l'entreprise n'apparaît pas dans le nom du document. */
export function scoreDocument(doc: DocumentCandidature, cible: CibleRattachement): number {
  const jEntreprise = jetons(cible.entreprise);
  if (jEntreprise.length === 0) return 0;
  const contient = (liste: string[], t: string) => liste.some((x) => jetonsProches(x, t));
  if (!jEntreprise.some((t) => doc.jetons.includes(t))) return 0;
  const jTitreDoc = doc.jetons.filter((t) => !jEntreprise.includes(t) && !LANGUES.has(t));
  const jOffre = [...jetons(cible.poste), ...cible.jetonsEnPlus].filter((t) => !jEntreprise.includes(t));
  // Couverture dans les deux sens : les mots du document présents dans l'offre (poids fort),
  // et les mots de l'offre présents dans le document (départage deux offres proches).
  const uniquesOffre = [...new Set(jOffre)];
  const couvDoc = jTitreDoc.length === 0 ? 0.2 : jTitreDoc.filter((t) => contient(jOffre, t)).length / jTitreDoc.length;
  const couvOffre = uniquesOffre.length === 0 ? 0 : uniquesOffre.filter((t) => contient(jTitreDoc, t)).length / uniquesOffre.length;
  const titre = 0.7 * couvDoc + 0.3 * couvOffre;
  let score = 0.25 + 0.75 * titre;
  if (cible.ecartee) score -= 0.1;
  if (doc.date && cible.dates.length) {
    const ecart = Math.min(...cible.dates.map((d) => Math.abs(joursEntre(d, doc.date!))));
    if (ecart === 0) score += 0.15;
    else if (ecart > 45) score -= 0.2;
  }
  return Math.max(0, Math.min(1, score));
}

export const SEUIL_AUTO = 0.7;
export const SEUIL_SUGGESTION = 0.45;
const MARGE_AMBIGUITE = 0.15;

/**
 * Pour chaque document : meilleure offre. `auto` si le score est haut et sans ex-æquo proche,
 * `suggestion` sinon (à confirmer). Un seul CV et une seule lettre par offre : le plus récent gagne.
 */
export function rattacherDocuments(
  documents: DocumentCandidature[],
  cibles: CibleRattachement[],
): { parOffre: Map<string, { cv: Rattachement | null; lettre: Rattachement | null }>; nonRattaches: string[] } {
  const parOffre = new Map<string, { cv: Rattachement | null; lettre: Rattachement | null }>();
  const nonRattaches: string[] = [];
  const retenus = new Map<string, DocumentCandidature>(); // `${offre}:${type}` → document

  for (const doc of documents) {
    if (estGenerique(doc)) continue;
    // Convention de nommage : le document porte exactement l'ID de l'offre.
    const exacte = cibles.find((c) => c.noms?.includes(doc.nom));
    const scores = exacte ? [{ c: exacte, s: 1 }] : cibles.map((c) => ({ c, s: scoreDocument(doc, c) })).sort((a, b) => b.s - a.s);
    const [premier, second] = scores;
    if (!premier || premier.s < SEUIL_SUGGESTION) {
      nonRattaches.push(doc.id);
      continue;
    }
    const ambigu = !exacte && second !== undefined && premier.s - second.s < MARGE_AMBIGUITE;
    const r: Rattachement = {
      documentId: doc.id,
      score: Math.round(premier.s * 100) / 100,
      confiance: exacte || (premier.s >= SEUIL_AUTO && !ambigu) ? 'auto' : 'suggestion',
    };
    const cle = `${premier.c.id}:${doc.type}`;
    const deja = retenus.get(cle);
    const entree = parOffre.get(premier.c.id) ?? { cv: null, lettre: null };
    const actuel = entree[doc.type];
    const meilleur =
      !actuel ||
      (r.confiance === 'auto' && actuel.confiance !== 'auto') ||
      (r.confiance === actuel.confiance && (doc.date ?? '') > (deja?.date ?? ''));
    if (meilleur) {
      if (actuel) nonRattaches.push(actuel.documentId);
      entree[doc.type] = r;
      retenus.set(cle, doc);
      parOffre.set(premier.c.id, entree);
    } else {
      nonRattaches.push(doc.id);
    }
  }
  return { parOffre, nonRattaches };
}
