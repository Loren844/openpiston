// Planisphère en SVG (v6) : frontières Natural Earth servies par OpenPiston, projection Equal Earth.
// Ni tuiles ni rues : les pays, les noms des villes pour se repérer, le point de départ, des cercles de distance
// et les offres. Les villes affichées dépendent du zoom : les plus peuplées d'abord, sans chevauchement.
import { geoCircle, geoEqualEarth, geoGraticule10, geoPath, type GeoPermissibleObjects } from 'd3-geo';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { PointDepart } from '@shared/types';
import { Bouton } from '@/components/ui/button';
import type { PointCarte } from '@/lib/carte';
import { REMPLISSAGE_STATUT } from '@/lib/statuts';
import { cn } from '@/lib/utils';

const L = 960;
const H = 500;
/** Zoom maximal : quelques kilomètres sur la largeur de la carte. */
const K_MAX = 1500;
/** Rayons possibles des cercles de distance, en km ; seuls ceux d'une taille lisible au zoom courant sont tracés. */
export const CERCLES = [5, 10, 25, 50, 100, 200, 500, 1000, 2000];
/** Longueurs possibles de l'échelle, en km. */
const ECHELLES = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
/** Largeur visée à l'ouverture sur le point de départ, en km. */
const LARGEUR_DEPART_KM = 900;
const MAX_ETIQUETTES = 160;

const projection = geoEqualEarth().fitExtent(
  [
    [4, 4],
    [L - 4, H - 4],
  ],
  { type: 'Sphere' },
);
const chemin = geoPath(projection);

type Vue = { k: number; x: number; y: number };
const VUE_MONDE: Vue = { k: 1, x: 0, y: 0 };

/** Kilomètres par unité du viewBox au zoom 1, autour d'un point (Equal Earth n'est pas conforme : c'est local). */
function kmParUnite(lat: number, lon: number): number {
  const a = projection([lon, lat]);
  const b = projection([lon, Math.min(89.9, lat + 0.1)]);
  const c = projection([lon + 0.1, lat]);
  if (!a || !b || !c) return 42;
  // Moyenne des échelles nord-sud et est-ouest.
  const ns = 11.12 / Math.hypot(b[0] - a[0], b[1] - a[1]);
  const eo = (11.12 * Math.cos((lat * Math.PI) / 180)) / Math.hypot(c[0] - a[0], c[1] - a[1]);
  return (ns + eo) / 2;
}

/** Zoom qui montre `km` kilomètres sur la largeur de la carte autour d'un point. */
const zoomPour = (lat: number, lon: number, km: number) => Math.min(K_MAX, Math.max(1, (kmParUnite(lat, lon) * L) / km));

/** Seuil de population des villes affichées, selon les kilomètres par unité à l'écran. */
function populationMin(kmEcran: number): number {
  if (kmEcran > 12) return 2_000_000;
  if (kmEcran > 5) return 500_000;
  if (kmEcran > 2) return 100_000;
  if (kmEcran > 0.8) return 30_000;
  if (kmEcran > 0.3) return 8_000;
  return 0;
}

type Villes = { noms: string[]; x: Float32Array; y: Float32Array; population: Uint32Array };
let villesEnCache: Promise<Villes> | null = null;
/** Noms de villes de la carte (fichier préparé à la construction), projetés une fois pour toutes. */
function chargerVilles(): Promise<Villes> {
  villesEnCache ??= fetch('/carte/villes.tsv')
    .then((r) => {
      if (!r.ok) throw new Error(`villes indisponibles (${r.status})`);
      return r.text();
    })
    .then((t) => {
      const lignes = t.split('\n').filter(Boolean);
      const v: Villes = { noms: [], x: new Float32Array(lignes.length), y: new Float32Array(lignes.length), population: new Uint32Array(lignes.length) };
      let n = 0;
      for (const l of lignes) {
        const [nom, lat, lon, pop] = l.split('\t');
        const p = projection([Number(lon), Number(lat)]);
        if (!nom || !p) continue;
        v.noms.push(nom);
        v.x[n] = p[0];
        v.y[n] = p[1];
        v.population[n] = Number(pop) || 0;
        n++;
      }
      return v;
    })
    .catch((e) => {
      villesEnCache = null;
      throw e;
    });
  return villesEnCache;
}

/** Vue centrée sur un point, au zoom `k`. */
function vueSur(lat: number, lon: number, k: number): Vue {
  const [px, py] = projection([lon, lat]) ?? [L / 2, H / 2];
  return { k, x: L / 2 - px * k, y: H / 2 - py * k };
}

let paysEnCache: Promise<GeoPermissibleObjects> | null = null;
function chargerPays(): Promise<GeoPermissibleObjects> {
  paysEnCache ??= fetch('/carte/pays.json')
    .then((r) => {
      if (!r.ok) throw new Error(`frontières indisponibles (${r.status})`);
      return r.json() as Promise<Topology>;
    })
    .then((t) => feature(t, t.objects.countries) as unknown as GeoPermissibleObjects)
    .catch((e) => {
      paysEnCache = null;
      throw e;
    });
  return paysEnCache;
}

export function Planisphere({
  points,
  depart,
  choisi,
  onChoisir,
  onClicCarte,
  modeClic,
  bulle,
  recentrage,
}: {
  points: PointCarte[];
  depart: PointDepart | null;
  choisi: string | null;
  onChoisir: (cle: string | null) => void;
  /** Clic sur la carte (hors point) quand `modeClic` : latitude et longitude du clic. */
  onClicCarte: (lat: number, lon: number) => void;
  modeClic: string | null;
  /** Contenu de la bulle du point choisi. */
  bulle: ReactNode;
  /** Demande de recentrage sur un point (choix dans une liste) ; `n` change à chaque demande. */
  recentrage?: { cle: string; n: number };
}) {
  const [pays, setPays] = useState<GeoPermissibleObjects | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const vueDepart = (d: PointDepart) => vueSur(d.lat, d.lon, zoomPour(d.lat, d.lon, LARGEUR_DEPART_KM));
  const [vue, setVue] = useState<Vue>(() => (depart ? vueDepart(depart) : VUE_MONDE));
  const [villes, setVilles] = useState<Villes | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const glisse = useRef<{ x: number; y: number; vue: Vue; bouge: boolean } | null>(null);

  useEffect(() => {
    chargerPays().then(setPays, (e: Error) => setErreur(e.message));
    // Sans noms de villes, la carte reste utilisable : pas de message d'erreur.
    chargerVilles().then(setVilles, () => undefined);
  }, []);

  // Recentre quand le point de départ change.
  const cleDepart = depart ? `${depart.lat},${depart.lon}` : '';
  useEffect(() => {
    if (depart) setVue(vueDepart(depart));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleDepart]);

  useEffect(() => {
    const p = recentrage && points.find((x) => x.cle === recentrage.cle);
    if (p) setVue((v) => vueSur(p.position.lat, p.position.lon, Math.max(v.k, zoomPour(p.position.lat, p.position.lon, 400))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recentrage?.n]);

  const fond = useMemo(() => (pays ? chemin(pays) : null), [pays]);
  const graticule = useMemo(() => chemin(geoGraticule10()), []);
  const sphere = useMemo(() => chemin({ type: 'Sphere' }), []);
  const cercles = useMemo(
    () => (depart ? CERCLES.map((km) => ({ km, d: chemin(geoCircle().center([depart.lon, depart.lat]).radius((km / 6371) * (180 / Math.PI)).precision(1)()) })) : []),
    [depart],
  );
  // Cercles lisibles au zoom courant : rayon à l'écran entre 18 et 600 unités, quatre au plus.
  const kmDepart = depart ? kmParUnite(depart.lat, depart.lon) / vue.k : 0;
  const cerclesVisibles = cercles.filter((c) => c.km / kmDepart >= 18 && c.km / kmDepart <= 600).slice(0, 4);

  // Centre de la vue en coordonnées géographiques : échelle et densité des noms de villes.
  const centre = projection.invert?.([(L / 2 - vue.x) / vue.k, (H / 2 - vue.y) / vue.k]) ?? [0, 0];
  const kmEcran = kmParUnite(Math.max(-80, Math.min(80, centre[1])), centre[0]) / vue.k;
  const echelle = ECHELLES.find((km) => km / kmEcran >= 60) ?? ECHELLES[ECHELLES.length - 1]!;

  const ecran = (lat: number, lon: number) => {
    const [px, py] = projection([lon, lat]) ?? [0, 0];
    return { x: px * vue.k + vue.x, y: py * vue.k + vue.y };
  };
  const depEcran = depart ? ecran(depart.lat, depart.lon) : null;
  const rayon = (n: number) => 4.5 + Math.min(4, Math.sqrt(n) * 1.2);
  // Étiquettes des cercles, au nord de chacun, si elles tiennent dans la carte.
  const etiquettesCercles = depart && depEcran
    ? cerclesVisibles.flatMap((c) => {
        const p = ecran(depart.lat + (c.km / 6371) * (180 / Math.PI), depart.lon);
        return depEcran.y - p.y > 14 && p.y > 8 ? [{ km: c.km, x: p.x, y: p.y }] : [];
      })
    : [];

  // Noms de villes : les plus peuplées d'abord, sans chevauchement (grille de cases occupées). Le départ, son nom,
  // les offres et les étiquettes des cercles sont réservés d'abord : aucun nom ne passe dessous.
  const etiquettes = useMemo(() => {
    if (!villes) return [];
    const min = populationMin(kmEcran);
    const occupe = new Set<string>();
    const res: { nom: string; x: number; y: number; grande: boolean }[] = [];
    const C = 12;
    const reserver = (xa: number, ya: number, xb: number, yb: number) => {
      for (let a = Math.floor(xa / C); a <= Math.floor(xb / C); a++) for (let b = Math.floor(ya / C); b <= Math.floor(yb / C); b++) occupe.add(`${a},${b}`);
    };
    if (depEcran && depart) reserver(depEcran.x - 14, depEcran.y - 14, depEcran.x + 20 + depart.nom.length * 6.8, depEcran.y + 14);
    for (const p of points) {
      const e = ecran(p.position.lat, p.position.lon);
      const r = rayon(p.offres.length) + 3;
      reserver(e.x - r, e.y - r, e.x + r, e.y + r);
    }
    for (const c of etiquettesCercles) reserver(c.x - 20, c.y - 13, c.x + 20, c.y);
    for (let i = 0; i < villes.noms.length && res.length < MAX_ETIQUETTES; i++) {
      if (villes.population[i]! < min) break;
      const x = villes.x[i]! * vue.k + vue.x;
      const y = villes.y[i]! * vue.k + vue.y;
      if (x < 0 || x > L || y < 8 || y > H) continue;
      const nom = villes.noms[i]!;
      const grande = villes.population[i]! >= (min > 0 ? min * 8 : 200_000);
      const largeur = nom.length * (grande ? 6.6 : 5.8) + 8;
      const x0 = Math.floor((x - 3) / C), x1 = Math.floor((x + largeur) / C);
      const y0 = Math.floor((y - 10) / C), y1 = Math.floor((y + 4) / C);
      let libre = true;
      for (let a = x0; a <= x1 && libre; a++) for (let b = y0; b <= y1; b++) if (occupe.has(`${a},${b}`)) { libre = false; break; }
      if (!libre) continue;
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) occupe.add(`${a},${b}`);
      res.push({ nom, x, y, grande });
    }
    return res;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [villes, vue, kmEcran, points, depart, cerclesVisibles.length]);

  /** Coordonnées dans le viewBox d'un événement souris. */
  const versVue = (clientX: number, clientY: number) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((clientX - r.left) / r.width) * L, y: ((clientY - r.top) / r.height) * H };
  };
  const zoomer = (facteur: number, cx = L / 2, cy = H / 2) =>
    setVue((v) => {
      const k = Math.min(K_MAX, Math.max(1, v.k * facteur));
      const f = k / v.k;
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const roue = (e: WheelEvent) => {
      e.preventDefault();
      const p = versVue(e.clientX, e.clientY);
      zoomer(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    };
    el.addEventListener('wheel', roue, { passive: false });
    return () => el.removeEventListener('wheel', roue);
  }, []);

  const pointChoisi = points.find((p) => p.cle === choisi);
  const posBulle = pointChoisi ? ecran(pointChoisi.position.lat, pointChoisi.position.lon) : null;

  return (
    <div className="relative rounded-xl border border-border bg-[#e9f0f8] dark:bg-[#0d1520]">
      <svg
        ref={svg}
        viewBox={`0 0 ${L} ${H}`}
        className={cn('block h-auto w-full touch-none overflow-hidden rounded-xl select-none', modeClic ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing')}
        role="img"
        aria-label="Carte du monde : point de départ et offres placées au centre de leur ville"
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          glisse.current = { x: e.clientX, y: e.clientY, vue, bouge: false };
        }}
        onPointerMove={(e) => {
          const g = glisse.current;
          if (!g) return;
          const r = svg.current!.getBoundingClientRect();
          const dx = ((e.clientX - g.x) / r.width) * L;
          const dy = ((e.clientY - g.y) / r.height) * H;
          if (Math.abs(dx) + Math.abs(dy) > 3) g.bouge = true;
          if (g.bouge) setVue({ ...g.vue, x: g.vue.x + dx, y: g.vue.y + dy });
        }}
        onPointerUp={(e) => {
          const g = glisse.current;
          glisse.current = null;
          if (!g || g.bouge) return;
          const cible = (e.target as Element).closest('[data-point]');
          if (cible) return onChoisir(cible.getAttribute('data-point'));
          if (modeClic) {
            const p = versVue(e.clientX, e.clientY);
            const geo = projection.invert?.([(p.x - vue.x) / vue.k, (p.y - vue.y) / vue.k]);
            if (geo && Number.isFinite(geo[0]) && Math.abs(geo[1]) <= 90) onClicCarte(geo[1], geo[0]);
          } else onChoisir(null);
        }}
      >
        <g transform={`translate(${vue.x} ${vue.y}) scale(${vue.k})`}>
          <path d={sphere ?? ''} className="fill-[#dde8f4] dark:fill-[#101c2b]" />
          <path d={graticule ?? ''} fill="none" vectorEffect="non-scaling-stroke" className="stroke-[#c9d7e6] dark:stroke-[#1a2a3d]" strokeWidth={0.6} />
          {fond && <path d={fond} vectorEffect="non-scaling-stroke" className="fill-[#fbfaf7] stroke-[#b9c4d0] dark:fill-[#222b37] dark:stroke-[#4a5a70]" strokeWidth={0.6} />}
          {cerclesVisibles.map((c) => (
            <path key={c.km} d={c.d ?? ''} vectorEffect="non-scaling-stroke" className="fill-accent/[0.04] stroke-accent/60" strokeWidth={1.2} strokeDasharray="5 4" />
          ))}
        </g>
        <g className="pointer-events-none" aria-hidden>
          {etiquettes.map((e) => (
            <g key={`${e.nom}${e.x}`}>
              <circle cx={e.x} cy={e.y} r={e.grande ? 2.2 : 1.6} className="fill-[#7b8794] dark:fill-[#8a99ad]" />
              <text
                x={e.x + 4}
                y={e.y + 3.5}
                className={cn('fill-[#3d4752] dark:fill-[#c3cdd9]', e.grande ? 'text-[11px] font-semibold' : 'text-[10px]')}
                style={{ paintOrder: 'stroke' }}
                stroke="var(--surface)"
                strokeOpacity={0.85}
                strokeWidth={2.5}
              >
                {e.nom}
              </text>
            </g>
          ))}
        </g>
        {etiquettesCercles.map((c) => (
          <text key={c.km} x={c.x} y={c.y - 3} textAnchor="middle" className="pointer-events-none fill-accent text-[10px] font-medium" style={{ paintOrder: 'stroke' }} stroke="var(--surface)" strokeWidth={3}>
            {c.km} km
          </text>
        ))}
        {depEcran && (
          <g className="pointer-events-none">
            {/* Anneau autour du départ : reste visible même sous une offre de la même ville. */}
            <circle cx={depEcran.x} cy={depEcran.y} r={12} className="fill-accent/15 stroke-accent" strokeWidth={2.5} />
            <circle cx={depEcran.x} cy={depEcran.y} r={3} className="fill-accent" />
            {depart && (
              <text x={depEcran.x + 16} y={depEcran.y + 4} className="fill-accent text-[11.5px] font-semibold" style={{ paintOrder: 'stroke' }} stroke="var(--surface)" strokeWidth={3}>
                {depart.nom}
              </text>
            )}
          </g>
        )}
        {points.map((p) => {
          const { x, y } = ecran(p.position.lat, p.position.lon);
          if (x < -20 || x > L + 20 || y < -20 || y > H + 20) return null;
          return (
            <g key={p.cle} data-point={p.cle} className="cursor-pointer">
              <circle cx={x} cy={y} r={rayon(p.offres.length) + 2.5} className={cn('fill-surface', p.cle === choisi ? 'stroke-foreground' : 'stroke-transparent')} strokeWidth={1.5} />
              <circle cx={x} cy={y} r={rayon(p.offres.length)} className={REMPLISSAGE_STATUT[p.statut]} />
              {p.offres.length > 1 && (
                <text x={x} y={y + 3} textAnchor="middle" className="pointer-events-none fill-white text-[8.5px] font-semibold">
                  {p.offres.length}
                </text>
              )}
              <title>{`${p.position.nom} : ${p.offres.length} offre${p.offres.length > 1 ? 's' : ''}`}</title>
            </g>
          );
        })}
        <g className="pointer-events-none" aria-hidden transform={`translate(${L - 14 - echelle / kmEcran} ${H - 14})`}>
          <rect x={-4} y={-15} width={echelle / kmEcran + 8} height={21} rx={3} className="fill-surface/85" />
          <path d={`M0 -3 V2 H${echelle / kmEcran} V-3`} fill="none" className="stroke-foreground" strokeWidth={1.3} />
          <text x={echelle / kmEcran / 2} y={-5} textAnchor="middle" className="fill-foreground text-[10px]">
            {echelle} km
          </text>
        </g>
      </svg>

      {pointChoisi && posBulle && bulle && (
        <div
          className="absolute z-10 w-72 max-w-[calc(100%-1rem)] -translate-x-1/2 rounded-lg border border-border bg-surface p-3 text-[13px] shadow-lg"
          style={{
            left: `clamp(9.5rem, ${(posBulle.x / L) * 100}%, calc(100% - 9.5rem))`,
            ...(posBulle.y / H > 0.5 ? { bottom: `calc(${(1 - posBulle.y / H) * 100}% + 14px)` } : { top: `calc(${(posBulle.y / H) * 100}% + 14px)` }),
          }}
        >
          {bulle}
        </div>
      )}

      <div className="absolute top-2 right-2 flex flex-col gap-1">
        <Bouton taille="iconePetit" className="bg-surface" aria-label="Zoomer" onClick={() => zoomer(1.6)}>
          <Plus aria-hidden />
        </Bouton>
        <Bouton taille="iconePetit" className="bg-surface" aria-label="Dézoomer" onClick={() => zoomer(1 / 1.6)}>
          <Minus aria-hidden />
        </Bouton>
        <Bouton taille="iconePetit" className="bg-surface" aria-label="Revenir au point de départ ou au monde entier" onClick={() => setVue(depart ? vueDepart(depart) : VUE_MONDE)}>
          <RotateCcw aria-hidden />
        </Bouton>
      </div>
      {modeClic && (
        <p className="absolute top-2 left-2 rounded-md bg-surface/95 px-2.5 py-1.5 text-[12.5px] shadow-sm">
          Cliquez sur la carte pour placer <strong>{modeClic}</strong>.
        </p>
      )}
      {(erreur || !pays) && (
        <p className="absolute bottom-2 left-2 rounded-md bg-surface/95 px-2.5 py-1.5 text-[12px] text-muted">{erreur ? `Carte indisponible : ${erreur}` : 'Chargement des frontières…'}</p>
      )}
    </div>
  );
}
