// Prépare les données de la carte, à la construction seulement (aucun accès réseau à l'exécution) :
// - web/public/carte/pays.json : frontières des pays, Natural Earth 1:50m (domaine public), via world-atlas ;
// - dist/geo/villes.tsv.gz : villes de GeoNames (CC BY 4.0) de plus de 1000 habitants, via all-the-cities.
//   Une ligne par ville : nom, pays (ISO 3166-1), département (France : 2 caractères, sinon vide),
//   population, latitude, longitude.
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const racine = join(import.meta.dirname, '..');
const require = createRequire(import.meta.url);

const carte = join(racine, 'web', 'public', 'carte');
mkdirSync(carte, { recursive: true });
copyFileSync(require.resolve('world-atlas/countries-50m.json'), join(carte, 'pays.json'));

const villes = require('all-the-cities');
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
