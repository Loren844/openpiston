// Carte (v6), dans /data/carte.json : votre point de départ et les lieux que vous avez placés à la main.
// Le dépôt n'est jamais modifié ; aucun service externe n'est appelé.
import type { EtatCarte, LieuCarte, Offre, PointDepart, Position } from '../shared/types.ts';
import { normaliserLieu, type Villes } from './geo.ts';
import { StockJson, estObjet, ligne } from './stockage.ts';
import { ErreurSuivi } from './suivi.ts';

export const FICHIER_CARTE = 'carte.json';
const MAX_PLACEMENTS = 2000;

interface Placement {
  lieu: string;
  position: Omit<Position, 'origine'>;
}
interface DonneesCarte {
  depart: PointDepart | null;
  placements: Placement[];
}

function coordonnees(brut: Record<string, unknown>): { lat: number; lon: number } {
  const { lat, lon } = brut;
  if (typeof lat !== 'number' || typeof lon !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new ErreurSuivi(400, 'Coordonnées invalides.');
  }
  return { lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 };
}

export function validerDepart(brut: unknown): PointDepart | null {
  if (brut === null) return null;
  if (!estObjet(brut)) throw new ErreurSuivi(400, 'Point de départ invalide.');
  for (const k of Object.keys(brut)) if (!['nom', 'lat', 'lon'].includes(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  return { nom: ligne(brut.nom, 'Nom', 120, true)!, ...coordonnees(brut) };
}

export function validerPlacement(brut: unknown): Placement {
  if (!estObjet(brut) || !estObjet(brut.position)) throw new ErreurSuivi(400, 'Placement invalide.');
  const p = brut.position;
  for (const k of Object.keys(p)) if (!['nom', 'pays', 'lat', 'lon'].includes(k)) throw new ErreurSuivi(400, `Champ inconnu : ${k}.`);
  const pays = ligne(p.pays, 'Pays', 2);
  if (pays && !/^[A-Z]{2}$/.test(pays)) throw new ErreurSuivi(400, 'Pays invalide.');
  return { lieu: ligne(brut.lieu, 'Lieu', 300, true)!, position: { nom: ligne(p.nom, 'Nom', 120, true)!, pays, ...coordonnees(p) } };
}

function relire(brut: unknown): DonneesCarte {
  if (!estObjet(brut) || !Array.isArray(brut.placements)) throw new Error('placements absents');
  const vus = new Set<string>();
  const placements = brut.placements.map((x, i) => {
    try {
      const p = validerPlacement(x);
      const k = normaliserLieu(p.lieu);
      if (vus.has(k)) throw new Error('lieu en double');
      vus.add(k);
      return p;
    } catch (e) {
      throw new Error(`placement ${i + 1} : ${(e as Error).message}`);
    }
  });
  let depart: PointDepart | null;
  try {
    depart = validerDepart(brut.depart ?? null);
  } catch (e) {
    throw new Error(`départ : ${(e as Error).message}`);
  }
  return { depart, placements };
}

export class Carte extends StockJson<DonneesCarte> {
  constructor(dossier: string) {
    super(dossier, FICHIER_CARTE, 'carte', () => ({ depart: null, placements: [] }), relire, 'point de départ et placements masqués et non modifiables');
  }

  definirDepart(brut: unknown): PointDepart | null {
    const d = this.modifiables();
    const depart = validerDepart(brut);
    this.ecrire({ ...d, depart });
    return depart;
  }

  /** Place un lieu à la main ; `position: null` retire le placement (retour au placement automatique). */
  placer(brut: unknown): void {
    const d = this.modifiables();
    if (estObjet(brut) && brut.position === null) {
      const lieu = ligne(brut.lieu, 'Lieu', 300, true)!;
      const k = normaliserLieu(lieu);
      this.ecrire({ ...d, placements: d.placements.filter((p) => normaliserLieu(p.lieu) !== k) });
      return;
    }
    const p = validerPlacement(brut);
    const k = normaliserLieu(p.lieu);
    const autres = d.placements.filter((x) => normaliserLieu(x.lieu) !== k);
    if (autres.length >= MAX_PLACEMENTS) throw new ErreurSuivi(400, `${MAX_PLACEMENTS} lieux placés au plus.`);
    this.ecrire({ ...d, placements: [...autres, p] });
  }

  /** Lieux des offres (regroupés par texte), placés à la main ou d'après la ville. */
  etat(offres: Offre[], villes: Villes): EtatCarte {
    const d = this.donnees;
    const manuels = new Map(d.placements.map((p) => [normaliserLieu(p.lieu), p]));
    const groupes = new Map<string, { lieu: string | null; offres: string[] }>();
    for (const o of offres) {
      const lieu = o.lieu?.trim() || o.ville?.trim() || null;
      const k = lieu ? normaliserLieu(lieu) : '';
      const g = groupes.get(k) ?? { lieu, offres: [] };
      g.offres.push(o.id);
      groupes.set(k, g);
    }
    const lieux: LieuCarte[] = [...groupes].map(([k, g]) => {
      const m = k ? manuels.get(k) : undefined;
      if (m) return { ...g, position: { ...m.position, origine: 'manuel' }, motif: null, candidats: [] };
      return { ...g, ...villes.localiser(g.lieu) };
    });
    return { villesDisponibles: villes.disponible, depart: d.depart, lieux, erreur: this.erreur };
  }
}
