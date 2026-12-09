// Indicateurs de la page Statistiques. Fonctions pures : tout vient des offres (dépôt + suivi).
// Un indicateur sans donnée renvoie null (affiché « — »), jamais une valeur inventée.
import type { Offre, Statut } from '@shared/types';
import { ajouterJours, lundi } from './format';
import { etapeAtteinte } from './statuts';

const REPONSES: Statut[] = ['entretien', 'offre', 'refus'];

export function joursEntre(debut: string, fin: string): number {
  return Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${debut}T00:00:00Z`)) / 86_400_000);
}

export function mediane(valeurs: number[]): number | null {
  if (valeurs.length === 0) return null;
  const v = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

export function taux(n: number, total: number): number | null {
  return total === 0 ? null : n / total;
}

/** Date de la première réponse (entretien, offre ou refus) enregistrée dans l'historique. */
export function dateReponse(o: Offre): string | null {
  const e = o.suivi.historique.find((h) => h.type === 'statut' && h.vers && REPONSES.includes(h.vers));
  return e ? e.date.slice(0, 10) : null;
}

export interface Synthese {
  suivies: number;
  retenues: number;
  postulees: number;
  postuleesDatees: number;
  reponses: number;
  entretiens: number;
  offres: number;
  refus: number;
  tauxCandidature: number | null;
  tauxReponse: number | null;
  tauxEntretien: number | null;
  delaiPublicationCandidature: { mediane: number | null; n: number };
  delaiReponse: { mediane: number | null; n: number };
}

/** Synthèse sur les offres hors écartées. */
export function synthese(offres: Offre[]): Synthese {
  const actives = offres.filter((o) => o.statut !== 'ecartee');
  const retenues = actives.filter((o) => etapeAtteinte(o.statut) >= 1);
  const postulees = actives.filter((o) => etapeAtteinte(o.statut) >= 2);
  const reponses = postulees.filter((o) => REPONSES.includes(o.statut));
  const entretiens = postulees.filter((o) => etapeAtteinte(o.statut) >= 3);
  const delais = postulees
    .filter((o) => o.publiee && o.suivi.dateCandidature)
    .map((o) => joursEntre(o.publiee!, o.suivi.dateCandidature!))
    .filter((j) => j >= 0);
  const delaisReponse = postulees
    .map((o) => (o.suivi.dateCandidature && dateReponse(o) ? joursEntre(o.suivi.dateCandidature, dateReponse(o)!) : null))
    .filter((j): j is number => j !== null && j >= 0);
  return {
    suivies: actives.length,
    retenues: retenues.length,
    postulees: postulees.length,
    postuleesDatees: postulees.filter((o) => o.suivi.dateCandidature).length,
    reponses: reponses.length,
    entretiens: entretiens.length,
    offres: postulees.filter((o) => o.statut === 'offre').length,
    refus: postulees.filter((o) => o.statut === 'refus').length,
    tauxCandidature: taux(postulees.length, retenues.length),
    tauxReponse: taux(reponses.length, postulees.length),
    tauxEntretien: taux(entretiens.length, postulees.length),
    delaiPublicationCandidature: { mediane: mediane(delais), n: delais.length },
    delaiReponse: { mediane: mediane(delaisReponse), n: delaisReponse.length },
  };
}

/** Candidatures envoyées par semaine (date de candidature), semaines vides comprises. */
export function candidaturesParSemaine(offres: Offre[], jour: string, nb = 12) {
  const fin = lundi(jour);
  const semaines = Array.from({ length: nb }, (_, i) => ajouterJours(fin, -7 * (nb - 1 - i)));
  const n = new Map(semaines.map((s) => [s, 0]));
  for (const o of offres) {
    const d = o.suivi.dateCandidature;
    if (!d || etapeAtteinte(o.statut) < 2) continue;
    const s = lundi(d);
    if (n.has(s)) n.set(s, n.get(s)! + 1);
  }
  return semaines.map((s) => ({ semaine: s, candidatures: n.get(s)! }));
}

export interface LigneRepartition {
  cle: string;
  vues: number;
  postulees: number;
}

/** Répartition des offres (hors écartées) selon une ou plusieurs clés par offre ; « non indiqué » si aucune. */
export function repartition(offres: Offre[], cles: (o: Offre) => string[]): LigneRepartition[] {
  const m = new Map<string, LigneRepartition>();
  for (const o of offres) {
    if (o.statut === 'ecartee') continue;
    const ks = [...new Set(cles(o))];
    for (const k of ks.length ? ks : ['non indiqué']) {
      const l = m.get(k) ?? { cle: k, vues: 0, postulees: 0 };
      l.vues++;
      if (etapeAtteinte(o.statut) >= 2) l.postulees++;
      m.set(k, l);
    }
  }
  return [...m.values()].sort((a, b) => b.vues - a.vues || b.postulees - a.postulees || a.cle.localeCompare(b.cle));
}

export function typeEntreprise(o: Offre): string {
  if (o.classification.cible) return 'Cible prioritaire';
  return o.classification.type === 'grand_groupe' ? 'Grand groupe' : 'Non classée';
}

const TRANCHES = [
  { libelle: '0–2 j', max: 2 },
  { libelle: '3–7 j', max: 7 },
  { libelle: '8–14 j', max: 14 },
  { libelle: '15–30 j', max: 30 },
  { libelle: '> 30 j', max: Infinity },
];

/** Délai entre publication et candidature, par tranche. */
export function tranchesDelai(offres: Offre[]) {
  const n = TRANCHES.map((t) => ({ tranche: t.libelle, candidatures: 0 }));
  for (const o of offres) {
    if (etapeAtteinte(o.statut) < 2 || !o.publiee || !o.suivi.dateCandidature) continue;
    const j = joursEntre(o.publiee, o.suivi.dateCandidature);
    if (j < 0) continue;
    n[TRANCHES.findIndex((t) => j <= t.max)].candidatures++;
  }
  return n;
}
