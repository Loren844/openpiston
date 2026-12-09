// Service worker d'OpenPiston : met en cache l'interface (HTML, JS, CSS, icônes) pour l'ouvrir plus vite
// et afficher une page même hors connexion. Il ne met JAMAIS en cache /api : les offres, le suivi, les
// contacts et les documents restent sur le serveur, derrière le mot de passe.
'use strict';

const CACHE = 'openpiston-interface-v1';
const MAX_FICHIERS = 80;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const nom of await caches.keys()) if (nom !== CACHE) await caches.delete(nom);
      await self.clients.claim();
    })(),
  );
});

/** Garde le cache sous MAX_FICHIERS entrées : les plus anciennes partent d'abord (fichiers d'anciennes versions). */
async function ranger(cache) {
  const cles = await cache.keys();
  for (const r of cles.slice(0, Math.max(0, cles.length - MAX_FICHIERS))) await cache.delete(r);
}

async function garder(requete, reponse) {
  if (!reponse.ok || reponse.type !== 'basic') return;
  const cache = await caches.open(CACHE);
  await cache.put(requete, reponse);
  await ranger(cache);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return;

  // Fichiers versionnés par Vite : immuables, le cache d'abord.
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      (async () => {
        const enCache = await caches.match(req);
        if (enCache) return enCache;
        const rep = await fetch(req);
        e.waitUntil(garder(req, rep.clone()));
        return rep;
      })(),
    );
    return;
  }

  // Le reste (pages, icônes, pdf.js) : le réseau d'abord, le cache seulement s'il ne répond pas.
  // Toutes les pages de l'application sont le même index.html : on le range sous « / ».
  const cle = req.mode === 'navigate' ? new Request('/') : req;
  e.respondWith(
    (async () => {
      try {
        const rep = await fetch(req);
        e.waitUntil(garder(cle, rep.clone()));
        return rep;
      } catch (err) {
        const enCache = await caches.match(cle);
        if (enCache) return enCache;
        throw err;
      }
    })(),
  );
});
