import type { Offre } from '@shared/types';
import { ajouterJours, aujourdhui, lundi } from './format';
import { etapeAtteinte } from './statuts';

export interface Compteurs {
  vues: number;
  retenues: number;
  postulees: number;
  entretiens: number;
  offres: number;
  refus: number;
  ecartees: number;
}

export function compteurs(offres: Offre[]): Compteurs {
  const c: Compteurs = { vues: offres.length, retenues: 0, postulees: 0, entretiens: 0, offres: 0, refus: 0, ecartees: 0 };
  for (const o of offres) {
    const e = etapeAtteinte(o.statut);
    if (e >= 1) c.retenues++;
    if (e >= 2) c.postulees++;
    if (e >= 3) c.entretiens++;
    if (e >= 4) c.offres++;
    if (o.statut === 'refus') c.refus++;
    if (o.statut === 'ecartee') c.ecartees++;
  }
  return c;
}

export function entonnoir(c: Compteurs) {
  return [
    { etape: 'Vues', n: c.vues },
    { etape: 'Retenues', n: c.retenues },
    { etape: 'Postulées', n: c.postulees },
    { etape: 'Entretien', n: c.entretiens },
    { etape: 'Offre', n: c.offres },
  ];
}

/** Offres vues par semaine (date du digest), sur `nb` semaines jusqu'à aujourd'hui, semaines vides comprises. */
export function activiteParSemaine(offres: Offre[], nb = 12) {
  const fin = lundi(aujourdhui());
  const semaines = Array.from({ length: nb }, (_, i) => ajouterJours(fin, -7 * (nb - 1 - i)));
  const parSemaine = new Map(semaines.map((s) => [s, 0]));
  let horsPeriode = 0;
  let sansDate = 0;
  for (const o of offres) {
    const d = o.dateDigest ?? o.fiche?.date ?? null;
    if (!d) {
      sansDate++;
      continue;
    }
    const s = lundi(d);
    if (parSemaine.has(s)) parSemaine.set(s, parSemaine.get(s)! + 1);
    else horsPeriode++;
  }
  return { donnees: semaines.map((s) => ({ semaine: s, vues: parSemaine.get(s)! })), horsPeriode, sansDate };
}
