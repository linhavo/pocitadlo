// Serves the app from the cache, so it opens without a signal, and refreshes the cache for the next start.
const CACHE = 'skore';
const FILES = ['./', 'style.css', 'app.js', 'game.js', 'manifest.webmanifest', 'icons/icon-192.png'];

const refresh = async () => (await caches.open(CACHE)).addAll(FILES.map((url) => new Request(url, { cache: 'no-cache' })));

self.addEventListener('install', (event) => event.waitUntil(refresh()));

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // One refresh per start replaces all files together, so the cache never mixes versions.
  if (event.request.mode === 'navigate') event.waitUntil(refresh().catch(() => {}));
  event.respondWith(caches.match(event.request, { ignoreSearch: true }).then((hit) => hit ?? fetch(event.request)));
});
