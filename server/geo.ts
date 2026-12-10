// Géocodage hors ligne pour la carte (v6) : les villes de GeoNames (CC BY 4.0), préparées à la construction
// dans dist/geo/villes.tsv.gz (scripts/preparer-carte.mjs). Aucun service externe n'est appelé.
// Une offre est placée au centre de sa ville. Rien n'est deviné : un lieu vague (télétravail, région),
// introuvable ou ambigu (plusieurs villes de ce nom, plusieurs lieux) reste « à placer ».
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { Position, Ville } from '../shared/types.ts';

export const FICHIER_VILLES = 'villes.tsv.gz';
/** Une ville l'emporte sur ses homonymes si elle est au moins ce nombre de fois plus peuplée que chacun d'eux. */
const DOMINANCE = 20;

export const normaliserLieu = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Noms français de villes étrangères écrites autrement dans GeoNames (sans homonyme gênant en France). */
const EXONYMES: Record<string, [string, string]> = {
  londres: ['London', 'GB'],
  bruxelles: ['Brussels', 'BE'],
  anvers: ['Antwerpen', 'BE'],
  'la haye': ['The Hague', 'NL'],
  lisbonne: ['Lisbon', 'PT'],
  barcelone: ['Barcelona', 'ES'],
  seville: ['Sevilla', 'ES'],
  venise: ['Venice', 'IT'],
  florence: ['Florence', 'IT'],
  francfort: ['Frankfurt am Main', 'DE'],
  hambourg: ['Hamburg', 'DE'],
  munich: ['Munich', 'DE'],
  copenhague: ['Copenhagen', 'DK'],
  varsovie: ['Warsaw', 'PL'],
  bucarest: ['Bucharest', 'RO'],
  athenes: ['Athens', 'GR'],
  edimbourg: ['Edinburgh', 'GB'],
  moscou: ['Moscow', 'RU'],
  pekin: ['Beijing', 'CN'],
  singapour: ['Singapore', 'SG'],
  bale: ['Basel', 'CH'],
  'le caire': ['Cairo', 'EG'],
};

/** Pays écrits dans un lieu (« Munich, Allemagne ») : servent à départager les homonymes. */
const PAYS: Record<string, string> = {
  france: 'FR', allemagne: 'DE', germany: 'DE', deutschland: 'DE', belgique: 'BE', belgium: 'BE', suisse: 'CH', switzerland: 'CH',
  luxembourg: 'LU', 'pays bas': 'NL', netherlands: 'NL', 'royaume uni': 'GB', uk: 'GB', 'united kingdom': 'GB', angleterre: 'GB',
  irlande: 'IE', ireland: 'IE', espagne: 'ES', spain: 'ES', portugal: 'PT', italie: 'IT', italy: 'IT', autriche: 'AT', austria: 'AT',
  suede: 'SE', sweden: 'SE', norvege: 'NO', norway: 'NO', danemark: 'DK', denmark: 'DK', finlande: 'FI', finland: 'FI',
  pologne: 'PL', poland: 'PL', 'republique tcheque': 'CZ', tchequie: 'CZ', 'czech republic': 'CZ', canada: 'CA', quebec: 'CA',
  'etats unis': 'US', usa: 'US', 'united states': 'US', japon: 'JP', japan: 'JP', singapour: 'SG', australie: 'AU', australia: 'AU',
  maroc: 'MA', tunisie: 'TN', algerie: 'DZ', senegal: 'SN', inde: 'IN', chine: 'CN', 'coree du sud': 'KR', bresil: 'BR', mexique: 'MX',
};

/** Lieux qui ne désignent pas une ville : jamais placés automatiquement. */
const VAGUES = /^(full )?(remote|teletravail|tele travail|a distance|hybride|france|france entiere|toute la france|europe|monde|international|ile de france|idf|region parisienne|paris et (sa )?region|nc|non (precise|indique)|a definir)( .*)?$/;

export interface Localisation {
  position: Position | null;
  /** Pourquoi le lieu n'est pas placé. */
  motif: 'absent' | 'vague' | 'inconnu' | 'ambigu' | null;
  /** Villes possibles pour un lieu ambigu, les plus peuplées d'abord. */
  candidats: Ville[];
}

export class Villes {
  private noms: string[] = [];
  private pays: string[] = [];
  private deps: string[] = [];
  private pop: number[] = [];
  private lat: number[] = [];
  private lon: number[] = [];
  private normes: string[] = [];
  private index = new Map<string, number[]>();
  readonly disponible: boolean;

  constructor(chemin: string) {
    this.disponible = existsSync(chemin);
    if (!this.disponible) return;
    const lignes = gunzipSync(readFileSync(chemin)).toString('utf8').split('\n');
    for (const l of lignes) {
      if (!l) continue;
      const [nom, pays, dep, pop, lat, lon] = l.split('\t');
      const i = this.noms.length;
      this.noms.push(nom);
      this.pays.push(pays);
      this.deps.push(dep);
      this.pop.push(Number(pop) || 0);
      this.lat.push(Number(lat));
      this.lon.push(Number(lon));
      const n = normaliserLieu(nom);
      this.normes.push(n);
      const deja = this.index.get(n);
      if (deja) deja.push(i);
      else this.index.set(n, [i]);
    }
  }

  get nombre(): number {
    return this.noms.length;
  }

  private ville(i: number): Ville {
    return { nom: this.noms[i], pays: this.pays[i], lat: this.lat[i], lon: this.lon[i], population: this.pop[i] };
  }

  /** Villes dont le nom commence par `q` (sans accents ni casse), les plus peuplées d'abord. */
  chercher(q: string, max = 8): Ville[] {
    const n = normaliserLieu(q);
    if (n.length < 2) return [];
    const res: number[] = [];
    for (let i = 0; i < this.normes.length; i++) if (this.normes[i].startsWith(n)) res.push(i);
    return res
      .sort((a, b) => Number(this.normes[b] === n) - Number(this.normes[a] === n) || this.pop[b] - this.pop[a])
      .slice(0, max)
      .map((i) => this.ville(i));
  }

  /** Candidats pour un nom de ville, filtrés par pays et département s'ils sont connus. */
  private candidats(nom: string, pays: string | null, dep: string | null): number[] {
    const exo = EXONYMES[nom];
    let ids = exo ? (this.index.get(normaliserLieu(exo[0])) ?? []).filter((i) => this.pays[i] === exo[1]) : (this.index.get(nom) ?? []);
    // « Paris 13 » ou « Lyon 3e » : l'arrondissement suit le nom.
    if (!ids.length) {
      const sans = nom.replace(/ (\d{1,2})( ?(e|er|eme|arr|arrondissement))?$/, '');
      if (sans !== nom) ids = this.index.get(sans) ?? [];
    }
    if (pays) ids = ids.filter((i) => this.pays[i] === pays);
    // Département inconnu dans GeoNames (Paris, par exemple) : la ville française reste candidate.
    if (dep) ids = ids.filter((i) => this.pays[i] === 'FR' && (this.deps[i] === dep || this.deps[i] === ''));
    return ids.sort((a, b) => this.pop[b] - this.pop[a]);
  }

  /** Position d'un lieu tel qu'écrit dans une offre (« Gennevilliers (92) », « Munich, Allemagne », « Paris 13e »). */
  localiser(lieu: string | null): Localisation {
    const vide = (motif: Localisation['motif'], candidats: Ville[] = []): Localisation => ({ position: null, motif, candidats });
    if (!lieu || !lieu.trim()) return vide('absent');
    if (!this.disponible) return vide('inconnu');
    // Département ou code postal entre parenthèses : « (92) », « (92230) », « (2A) ».
    let dep: string | null = null;
    const brut = lieu.replace(/\(([^)]*)\)/g, (_, dedans: string) => {
      const m = dedans.trim().match(/^(\d{2}|2[ab]|97\d)(\d{3})?$/i);
      if (m) {
        dep = m[1].toUpperCase().slice(0, 2);
        return ' ';
      }
      // Autre précision (« (France) », « (hybride) ») : un segment de plus.
      return `, ${dedans}, `;
    });
    const segments = brut
      .split(/[,/;|–—]| - | et | ou /i)
      .map((s) => normaliserLieu(s).replace(/^\d{5} /, '').replace(/ \d{5}$/, ''))
      .filter(Boolean);
    let pays: string | null = null;
    const villes: string[] = [];
    for (const s of segments) {
      if (PAYS[s]) pays = PAYS[s];
      else if (!VAGUES.test(s)) {
        const v = s.replace(/\b(cedex|hybride|teletravail partiel|teletravail|full remote|remote|sur site|centre ville)\b.*$/, '').trim();
        if (v) villes.push(v);
      }
    }
    if (!villes.length) return vide('vague');
    const trouvees = new Map<string, Ville[]>();
    const ambigus: Ville[] = [];
    for (const v of villes) {
      const ids = this.candidats(v, pays, dep);
      if (!ids.length) continue;
      const [premier, second] = ids;
      if (second !== undefined && this.pop[premier] < DOMINANCE * Math.max(1, this.pop[second])) {
        ambigus.push(...ids.slice(0, 5).map((i) => this.ville(i)));
        continue;
      }
      const ville = this.ville(premier);
      trouvees.set(`${ville.nom}|${ville.pays}`, [ville]);
    }
    if (trouvees.size === 1 && !ambigus.length) {
      const [[ville]] = trouvees.values();
      return { position: { nom: ville.nom, pays: ville.pays, lat: ville.lat, lon: ville.lon, origine: 'ville' }, motif: null, candidats: [] };
    }
    if (trouvees.size > 1 || ambigus.length) return vide('ambigu', [...[...trouvees.values()].flat(), ...ambigus].slice(0, 8));
    return vide('inconnu');
  }
}
