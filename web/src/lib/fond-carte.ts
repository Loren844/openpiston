// Fond de la carte dessiné sur un <canvas> : des milliers de tracés (côtes, routes, fleuves…) qu'un SVG redessine
// trop lentement à chaque déplacement. Chaque objet est projeté une fois pour toutes en Path2D, avec sa boîte
// englobante ; à chaque image, seuls les objets visibles au zoom courant et dans la vue sont dessinés.
import { geoArea, geoPath, type GeoProjection } from 'd3-geo';

export type Objet = { p: Path2D; x0: number; y0: number; x1: number; y1: number; z: number; a: number };
type Geometrie = { type: string; coordinates: unknown };
export type Entite = { type: 'Feature'; properties: { z?: number; a?: number } | null; geometry: Geometrie | null };

/**
 * d3-geo attend des anneaux extérieurs dans le sens des aiguilles d'une montre ; un polygone dans l'autre sens
 * couvre tout le globe sauf lui-même. Les polygones dont l'aire dépasse la moitié de la sphère sont retournés.
 */
export function redresser(e: Entite): Entite {
  const g = e.geometry;
  if (!g) return e;
  const polygone = (anneaux: number[][][]) => {
    if (geoArea({ type: 'Polygon', coordinates: anneaux }) > 2 * Math.PI) for (const a of anneaux) a.reverse();
  };
  if (g.type === 'Polygon') polygone(g.coordinates as number[][][]);
  else if (g.type === 'MultiPolygon') for (const p of g.coordinates as number[][][][]) polygone(p);
  return e;
}

/** Projette des entités en objets dessinables. */
export function construire(entites: Entite[], projection: GeoProjection): Objet[] {
  const chemin = geoPath(projection);
  const res: Objet[] = [];
  for (const e of entites) {
    redresser(e);
    const d = chemin(e as never);
    if (!d) continue;
    const [[x0, y0], [x1, y1]] = chemin.bounds(e as never);
    if (![x0, y0, x1, y1].every(Number.isFinite)) continue;
    res.push({ p: new Path2D(d), x0, y0, x1, y1, z: e.properties?.z ?? 0, a: e.properties?.a ?? 0 });
  }
  return res;
}

export type Style = { remplissage?: string; trait?: string; epaisseur?: number; tirets?: number[] };

/** Fenêtre visible, en coordonnées de la projection (zoom 1). */
export type Fenetre = { x0: number; y0: number; x1: number; y1: number };

/**
 * Dessine les objets visibles d'une couche, regroupés en un seul tracé. `echelle` : pixels CSS par unité de
 * projection, pour garder des épaisseurs de trait constantes à l'écran.
 */
export function dessinerCouche(
  ctx: CanvasRenderingContext2D,
  objets: Objet[],
  fenetre: Fenetre,
  echelle: number,
  style: Style,
  garder: (o: Objet) => boolean = () => true,
) {
  const tout = new Path2D();
  let n = 0;
  for (const o of objets) {
    if (o.x1 < fenetre.x0 || o.x0 > fenetre.x1 || o.y1 < fenetre.y0 || o.y0 > fenetre.y1 || !garder(o)) continue;
    tout.addPath(o.p);
    n++;
  }
  if (!n) return;
  if (style.remplissage) {
    ctx.fillStyle = style.remplissage;
    ctx.fill(tout);
  }
  if (style.trait) {
    ctx.strokeStyle = style.trait;
    ctx.lineWidth = (style.epaisseur ?? 1) / echelle;
    ctx.setLineDash(style.tirets ? style.tirets.map((t) => t / echelle) : []);
    ctx.stroke(tout);
  }
}

export const COULEURS = {
  clair: {
    mer: '#dde8f4',
    graticule: '#c9d7e6',
    terre: '#fbfaf7',
    urbain: '#efe6d6',
    regions: '#c3cad4',
    routes: '#e2d6c2',
    autoroutes: '#eebd76',
    eau: '#a9c9e8',
    frontieres: '#a7b3c1',
  },
  sombre: {
    mer: '#101c2b',
    graticule: '#1a2a3d',
    terre: '#222b37',
    urbain: '#2d3746',
    regions: '#3b4859',
    routes: '#3d4654',
    autoroutes: '#7a6338',
    eau: '#2c4a6b',
    frontieres: '#4a5a70',
  },
};
