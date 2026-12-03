/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.9.0 | December 3, 2026, 03:15 PM | [New Feature / Fix] Bumped Service Worker cache key to rstf2026-shell-v290 for mm/dd/yyyy hh:mm am/pm chat timestamps, mascot stickers, optimistic retry delivery, @Myna AI trigger, and hashtag removal.
 * v2.8.0 | December 3, 2026, 02:55 PM | [New Feature / Fix] Bumped Service Worker cache key to rstf2026-shell-v280 for Exhibit Approval & Owner Edit workflow, Maps route-planner grid, and loading spinners.
 * v2.7.5 | December 3, 2026, 02:20 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v275 for the RSTFApp.onReady initialization fix and Google Maps Live iframe & GPS updates.
 * v2.7.4 | December 3, 2026, 02:14 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v274 after removing the atom SVG from the RSTF header wordmarks.
 * v2.7.2 | December 3, 2026, 01:37 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v272 so all browsers fetch data.js with the live Google Apps Script Web App URL.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v290';
const CORE_PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css',
  './data.js',
  './app.js',
  './features.js',
  './manifest.webmanifest',
  './LOGO%20(WITH%20SEALS).webp',
  './Tarpaulin.webp',
  './mascot/Myna_Main_Page.webp',
  './mascot/Myna_Waving_Hand.webp'
];

const FULL_OFFLINE_URLS = [
  ...CORE_PRECACHE_URLS,
  './icons/icon-192.png',
  './icons/icon-512.png',
  './mascot/Myna_Happy.webp',
  './mascot/Myna_Chat.webp',
  './mascot/Myna_Help.webp',
  './mascot/Myna_Shopping.webp',
  './mascot/Myna_winner.webp',
  './mascot/Myna_and_Friend_Building.webp',
  './mascot/Myna_playing_with_friend.webp',
  './mascot/Myna_Sad.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_PRECACHE_URLS)).then(() => self.skipWaiting())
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

  const isStaticAsset = /\.(css|js|webp|png|jpg|jpeg|svg|woff2)$/i.test(url.pathname);
  if (isStaticAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const netFetch = fetch(req)
          .then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || netFetch;
      })
    );
    return;
  }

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

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CACHE_ALL') {
    event.waitUntil(
      caches.open(CACHE_NAME)
        .then((cache) => cache.addAll(FULL_OFFLINE_URLS))
        .catch(() => {})
    );
  }
});
