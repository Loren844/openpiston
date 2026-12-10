// Prépare les données de la carte, à la construction seulement (aucun accès réseau à l'exécution) :
// - web/public/carte/pays.json : frontières des pays, Natural Earth 1:50m (domaine public), via world-atlas ;
// - web/public/carte/villes.tsv : noms de villes affichés sur la carte (plus de 10 000 habitants, plus de 2000 en
//   France), triées par population décroissante : nom, latitude, longitude, population ;
// - web/public/carte/{lacs,fleuves,regions,urbain,routes,pays10}.json : couches détaillées, voir carte/natural-earth ;
// - dist/geo/villes.tsv.gz : villes de GeoNames (CC BY 4.0) de plus de 1000 habitants, via all-the-cities.
//   Une ligne par ville : nom, pays (ISO 3166-1), département (France : 2 caractères, sinon vide),
//   population, latitude, longitude.
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const racine = join(import.meta.dirname, '..');
const require = createRequire(import.meta.url);

const carte = join(racine, 'web', 'public', 'carte');
mkdirSync(carte, { recursive: true });
copyFileSync(require.resolve('world-atlas/countries-50m.json'), join(carte, 'pays.json'));

const villes = require('all-the-cities');

// Étiquettes de la carte. Les versions .gz sont servies telles quelles aux navigateurs qui les acceptent.
const etiquettes = villes
  .filter((v) => v.population >= 10000 || (v.country === 'FR' && v.population >= 2000))
  .sort((a, b) => b.population - a.population)
  .map((v) => [v.name.replace(/\s+/g, ' ').trim(), v.loc.coordinates[1].toFixed(3), v.loc.coordinates[0].toFixed(3), v.population].join('\t'))
  .filter((l) => !l.startsWith('\t'))
  .join('\n');
writeFileSync(join(carte, 'villes.tsv'), etiquettes + '\n');
writeFileSync(join(carte, 'villes.tsv.gz'), gzipSync(etiquettes + '\n', { level: 9 }));
writeFileSync(join(carte, 'pays.json.gz'), gzipSync(readFileSync(join(carte, 'pays.json')), { level: 9 }));

// Couches détaillées (Natural Earth 1:10m), versionnées déjà compressées dans carte/natural-earth : copiées telles
// quelles et décompressées à côté.
const details = join(racine, 'carte', 'natural-earth');
for (const f of readdirSync(details).filter((f) => f.endsWith('.json.gz'))) {
  const gz = readFileSync(join(details, f));
  writeFileSync(join(carte, f), gz);
  writeFileSync(join(carte, f.slice(0, -3)), gunzipSync(gz));
}
const lignes = [];
for (const v of villes) {
  const [lon, lat] = v.loc.coordinates;
  const nom = v.name.replace(/[\t\n\r]/g, ' ').trim();
  if (!nom) continue;
  const dep = v.country === 'FR' && typeof v.muni === 'string' ? v.muni.slice(0, 2) : '';
  lignes.push([nom, v.country, dep, v.population || 0, lat.toFixed(4), lon.toFixed(4)].join('\t'));
}
const geo = join(racine, 'dist', 'geo');
mkdirSync(geo, { recursive: true });
writeFileSync(join(geo, 'villes.tsv.gz'), gzipSync(lignes.join('\n') + '\n', { level: 9 }));
console.log(`carte : frontières copiées dans web/public/carte, ${lignes.length} villes dans dist/geo/villes.tsv.gz`);
