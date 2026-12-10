# Couches détaillées de la carte

Données [Natural Earth](https://www.naturalearthdata.com/) au 1:10m, **domaine public**, version 5.1.2 : lacs,
fleuves, limites des régions et départements (admin-1), zones urbaines, routes principales, et pays au 1:10m (via
[world-atlas](https://github.com/topojson/world-atlas)). Filtrées et simplifiées en TopoJSON, puis compressées.

La construction (`scripts/preparer-carte.mjs`) les copie dans l'interface ; le navigateur ne les charge qu'en
zoomant. Pour les régénérer : `node scripts/generer-natural-earth.mjs` (télécharge les sources, vérifie leur
empreinte SHA-256, utilise mapshaper).
