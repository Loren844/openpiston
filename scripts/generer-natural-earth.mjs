// Régénère carte/natural-earth/*.json.gz, les couches détaillées de la carte (à lancer à la main, rarement).
// Télécharge les fichiers Natural Earth 1:10m (domaine public) de la version 5.1.2, vérifie leur empreinte, puis
// les filtre et les simplifie avec mapshaper. Le résultat est versionné : la construction de l'image n'a besoin
// d'aucun accès réseau pour la carte.
//
//   node scripts/generer-natural-earth.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson';
const FICHIERS = {
  ne_10m_lakes: '2d036f53dedec578001c5c30c2959ee7d4eebc1306900fa4367c49929ec8f2d9',
  ne_10m_lakes_europe: 'b4dd9e7a5edd0d07b54768b5404d1ebe77f80b9d579c85fff65f90cf50369769',
  ne_10m_rivers_lake_centerlines: 'bb854a900ecbd3b408df46d5e16e3e0f974ba55993f9d8b5c26e855273c0905a',
  ne_10m_rivers_europe: '90712202ac46985812e90840df9acd5101599a9c649868d5bc55ee96c2fedd4c',
  ne_10m_admin_1_states_provinces_lines: '1a1f30ccaaf4cc9c4bde34266f0b8cbb955d3a4cf254b756912255f2ec7c75b6',
  ne_10m_urban_areas: '5136ffd816a9b28c0f295e6797b4c03eaa421be80d78b90f542db4a932dd4497',
  ne_10m_roads: '66a0c7b438e92fd124822cc5921cfa11042f48c294ade5e0f03f2c6640fd0248',
};
// Champ `z` : zoom minimal conseillé par Natural Earth ; `a` (routes) : 1 pour une autoroute ou une rocade.
const COUCHES = {
  lacs: ['ne_10m_lakes', 'ne_10m_lakes_europe', 'combine-files', '-merge-layers', 'force', '-filter-fields', 'min_zoom', '-rename-fields', 'z=min_zoom', '-simplify', '15%', 'keep-shapes'],
  fleuves: ['ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_europe', 'combine-files', '-merge-layers', 'force', '-filter-fields', 'min_zoom', '-rename-fields', 'z=min_zoom', '-simplify', '20%'],
  regions: ['ne_10m_admin_1_states_provinces_lines', '-filter-fields', 'MIN_ZOOM', '-rename-fields', 'z=MIN_ZOOM', '-simplify', '10%'],
  urbain: ['ne_10m_urban_areas', '-filter-fields', 'min_zoom', '-rename-fields', 'z=min_zoom', '-simplify', '15%', 'keep-shapes'],
  routes: ['ne_10m_roads', '-filter', 'featurecla=="Road" && type!="Track"', '-each', 'z=min_zoom, a=(type=="Major Highway"||type=="Beltway")?1:0', '-filter-fields', 'z,a', '-simplify', '15%'],
};

const racine = join(import.meta.dirname, '..');
const sortie = join(racine, 'carte', 'natural-earth');
const tmp = mkdtempSync(join(tmpdir(), 'natural-earth-'));
const mapshaper = (args) => execFileSync('npx', ['--yes', 'mapshaper@0.6.121', ...args], { stdio: 'inherit' });
try {
  for (const [nom, empreinte] of Object.entries(FICHIERS)) {
    const r = await fetch(`${SOURCE}/${nom}.geojson`);
    if (!r.ok) throw new Error(`${nom} : HTTP ${r.status}`);
    const octets = Buffer.from(await r.arrayBuffer());
    const h = createHash('sha256').update(octets).digest('hex');
    if (h !== empreinte) throw new Error(`${nom} : empreinte inattendue ${h}`);
    writeFileSync(join(tmp, `${nom}.geojson`), octets);
  }
  const ecrire = (nom, args, renommer = true) => {
    const fichier = join(tmp, `${nom}.json`);
    mapshaper(['-i', ...args, ...(renommer ? ['-rename-layers', nom] : []), '-o', fichier, 'format=topojson', 'quantization=1e5']);
    writeFileSync(join(sortie, `${nom}.json.gz`), gzipSync(readFileSync(fichier), { level: 9 }));
  };
  for (const [nom, [premier, ...reste]] of Object.entries(COUCHES)) {
    const entrees = [join(tmp, `${premier}.geojson`)];
    while (reste[0] && !reste[0].startsWith('-') && reste[0] !== 'combine-files') entrees.push(join(tmp, `${reste.shift()}.geojson`));
    ecrire(nom, [...entrees, ...reste]);
  }
  // Pays au 1:10m (côtes et frontières fines), depuis world-atlas, simplifiés ; objets `countries` et `land` gardés.
  const require = createRequire(import.meta.url);
  ecrire('pays10', [require.resolve('world-atlas/countries-10m.json'), '-simplify', '40%', 'keep-shapes'], false);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
