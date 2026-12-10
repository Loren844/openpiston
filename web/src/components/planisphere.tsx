// Planisphère en SVG (v6) : frontières Natural Earth servies par OpenPiston, projection Equal Earth.
// Ni tuiles ni rues : juste les pays, le point de départ, des cercles de distance et les offres.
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
const K_MAX = 80;
/** Rayons des cercles de distance, en km. */
export const CERCLES = [50, 200, 1000];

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
  const [vue, setVue] = useState<Vue>(() => (depart ? vueSur(depart.lat, depart.lon, 6) : VUE_MONDE));
  const svg = useRef<SVGSVGElement>(null);
  const glisse = useRef<{ x: number; y: number; vue: Vue; bouge: boolean } | null>(null);

  useEffect(() => {
    chargerPays().then(setPays, (e: Error) => setErreur(e.message));
  }, []);

  // Recentre quand le point de départ change.
  const cleDepart = depart ? `${depart.lat},${depart.lon}` : '';
  useEffect(() => {
    if (depart) setVue((v) => vueSur(depart.lat, depart.lon, Math.max(v.k, 6)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleDepart]);

  useEffect(() => {
    const p = recentrage && points.find((x) => x.cle === recentrage.cle);
    if (p) setVue((v) => vueSur(p.position.lat, p.position.lon, Math.max(v.k, 12)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recentrage?.n]);

  const fond = useMemo(() => (pays ? chemin(pays) : null), [pays]);
  const graticule = useMemo(() => chemin(geoGraticule10()), []);
  const sphere = useMemo(() => chemin({ type: 'Sphere' }), []);
  const cercles = useMemo(
    () => (depart ? CERCLES.map((km) => ({ km, d: chemin(geoCircle().center([depart.lon, depart.lat]).radius((km / 6371) * (180 / Math.PI)).precision(2)()) })) : []),
    [depart],
  );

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

  const ecran = (lat: number, lon: number) => {
    const [px, py] = projection([lon, lat]) ?? [0, 0];
    return { x: px * vue.k + vue.x, y: py * vue.k + vue.y };
  };
  const pointChoisi = points.find((p) => p.cle === choisi);
  const posBulle = pointChoisi ? ecran(pointChoisi.position.lat, pointChoisi.position.lon) : null;
  const depEcran = depart ? ecran(depart.lat, depart.lon) : null;
  const rayon = (n: number) => 4.5 + Math.min(4, Math.sqrt(n) * 1.2);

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
          {cercles.map((c) => (
            <path key={c.km} d={c.d ?? ''} vectorEffect="non-scaling-stroke" className="fill-accent/[0.04] stroke-accent/60" strokeWidth={1.2} strokeDasharray="5 4" />
          ))}
        </g>
        {depart &&
          cercles.map((c) => {
            // Étiquette au nord du cercle.
            const p = ecran(depart.lat + (c.km / 6371) * (180 / Math.PI), depart.lon);
            return depEcran && depEcran.y - p.y > 14 && p.y > 8 ? (
              <text key={c.km} x={p.x} y={p.y - 3} textAnchor="middle" className="fill-accent text-[10px] font-medium" style={{ paintOrder: 'stroke' }} stroke="var(--surface)" strokeWidth={3}>
                {c.km} km
              </text>
            ) : null;
          })}
        {depEcran && (
          <g className="pointer-events-none">
            {/* Anneau autour du départ : reste visible même sous une offre de la même ville. */}
            <circle cx={depEcran.x} cy={depEcran.y} r={12} className="fill-accent/15 stroke-accent" strokeWidth={2.5} />
            <circle cx={depEcran.x} cy={depEcran.y} r={3} className="fill-accent" />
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
        <Bouton taille="iconePetit" className="bg-surface" aria-label="Revenir au point de départ ou au monde entier" onClick={() => setVue(depart ? vueSur(depart.lat, depart.lon, 6) : VUE_MONDE)}>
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
