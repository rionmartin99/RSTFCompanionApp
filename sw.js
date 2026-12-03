/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.3.0 | December 3, 2026, 09:48 AM | [New Feature] Added PWA offline shell Service Worker (rstf2026-shell-v230) with network-first updates and cache fallback for phone installation via GitHub Pages or HTTPS.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v230';
const PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css',
  './data.js',
  './app.js',
  './features.js',
  './manifest.webmanifest',
  './LOGO%20(WITH%20SEALS).png',
  './Tarpaulin.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rstf2026-shell-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/admin.html')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
