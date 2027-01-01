// Serves the app from the cache, so it opens without a signal, and refreshes the cache for the next start.
const CACHE = 'skore';
const FILES = ['./', 'style.css', 'app.js', 'game.js', 'session.js', 'drum.js', 'image.js', 'manifest.webmanifest', 'icons/icon-192.png'];

// Long enough for a page to load all its files from the cache before a refresh replaces them.
const LOAD_MS = 3000;

const refresh = async () => (await caches.open(CACHE)).addAll(FILES.map((url) => new Request(url, { cache: 'no-cache' })));

// The app registers this worker after its own files have loaded, so an install needs no wait.
// It then takes over at once, because phones seldom close an app fully.
self.addEventListener('install', (event) => event.waitUntil(refresh().then(() => self.skipWaiting())));

const refreshAfterLoad = () => new Promise((done) => setTimeout(done, LOAD_MS)).then(refresh);

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // One refresh per start replaces all files together, or none when a download fails, so a page never mixes versions.
  if (event.request.mode === 'navigate') event.waitUntil(refreshAfterLoad().catch(() => {}));
  event.respondWith(caches.match(event.request, { ignoreSearch: true }).then((hit) => hit ?? fetch(event.request)));
});
