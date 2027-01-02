const SHELL_CACHE = 'zukanji-shell-v32';
const DATA_CACHE = 'zukanji-data-v6';

// Precache only the tiny core shell + Grade 1 (~20 KB compressed total).
// Additional grade chunks & stroke shards are cached lazily on demand by app.js.
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './js/animator.js',
  './js/practice.js',
  './js/recognizer.js',
  './js/romaji.js',
  './js/llm.js',
  './js/lists.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/apple-touch-icon.png',
  './data/meta.json',
  './data/chunks/g1.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  // When online, let the browser's native HTTP/1.1 stack + app.js Cache Storage handle
  // requests directly so updates are always fresh and zero SW proxy overhead occurs.
  // When offline, serve precached shell and visited data chunks from Cache Storage.
  if (!self.navigator.onLine) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        if (request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return Response.error();
      })
    );
  }
});
