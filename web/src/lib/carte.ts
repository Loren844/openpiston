// Carte (v6) : regroupement des offres par point, distances au point de départ. Fonctions pures.
import { distanceKm } from '@shared/geo';
import type { EtatCarte, LieuCarte, Offre, Position, Statut } from '@shared/types';

/** Le statut le plus avancé d'un point donne sa couleur (une offre reçue avant un entretien, etc.). */
const PRIORITE: Statut[] = ['offre', 'entretien', 'candidature_faite', 'a_postuler', 'retenue', 'nouvelle', 'refus', 'ecartee'];

export function statutDominant(statuts: Statut[]): Statut {
  return PRIORITE.find((s) => statuts.includes(s)) ?? 'nouvelle';
}

export interface PointCarte {
  cle: string;
  lieux: string[];
  position: Position;
  offres: Offre[];
  statut: Statut;
  /** Distance au point de départ en km, null sans point de départ. */
  distance: number | null;
}

/** Un point par position (plusieurs façons d'écrire un même lieu se rejoignent), offres écartées masquées au besoin. */
export function pointsCarte(etat: EtatCarte, offres: Offre[], avecEcartees = false): PointCarte[] {
  const parId = new Map(offres.map((o) => [o.id, o]));
  const points = new Map<string, PointCarte>();
  for (const l of etat.lieux) {
    if (!l.position) continue;
    const liste = l.offres.map((id) => parId.get(id)).filter((o): o is Offre => !!o && (avecEcartees || o.statut !== 'ecartee'));
    if (!liste.length) continue;
    const cle = `${l.position.lat.toFixed(3)},${l.position.lon.toFixed(3)}`;
    const p = points.get(cle);
    if (p) {
      p.offres.push(...liste);
      if (l.lieu) p.lieux.push(l.lieu);
    } else {
      points.set(cle, { cle, lieux: l.lieu ? [l.lieu] : [], position: l.position, offres: liste, statut: 'nouvelle', distance: etat.depart ? distanceKm(etat.depart, l.position) : null });
    }
  }
  return [...points.values()]
    .map((p) => ({ ...p, statut: statutDominant(p.offres.map((o) => o.statut)) }))
    .sort((a, b) => (a.distance ?? 0) - (b.distance ?? 0) || a.position.nom.localeCompare(b.position.nom, 'fr'));
}

/** Distance de chaque offre placée au point de départ (km) ; absente si l'offre n'est pas placée. */
export function distancesParOffre(etat: EtatCarte | undefined): Map<string, number> {
  const res = new Map<string, number>();
  if (!etat?.depart) return res;
  for (const l of etat.lieux) if (l.position) for (const id of l.offres) res.set(id, distanceKm(etat.depart, l.position));
  return res;
}

/** Lieux à placer : sans position, avec un texte (un lieu absent ne peut pas être placé). */
export const lieuxAPlacer = (etat: EtatCarte): LieuCarte[] => etat.lieux.filter((l) => !l.position && l.lieu).sort((a, b) => b.offres.length - a.offres.length);

/** « 55 km », « 1 240 km », « moins de 1 km ». */
export function formatDistance(km: number): string {
  if (km < 1) return 'moins de 1 km';
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(km < 10 ? Math.round(km * 10) / 10 : Math.round(km))} km`;
}

export const MOTIFS: Record<NonNullable<LieuCarte['motif']>, string> = {
  absent: 'lieu non indiqué',
  vague: 'lieu trop vague (télétravail, région…)',
  inconnu: 'ville introuvable dans les données embarquées',
  ambigu: 'plusieurs villes possibles',
};
