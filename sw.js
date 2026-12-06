/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.14.12 | December 6, 2026, 07:16 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v21412 and ?v=2.14.12 asset URLs after fixing the renderEventsView() crash that blocked Fair Info & Exhibits rendering.
 * v2.14.11 | December 6, 2026, 07:05 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v21411 and ?v=2.14.11 asset URLs so marked-read notifications persist across page refreshes.
 * v2.14.10 | December 6, 2026, 06:43 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v21410 and ?v=2.14.10 asset URLs for deleted notice filtering and per-notification read tracking.
 * v2.14.8 | December 6, 2026, 06:10 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v2148 and ?v=2.14.8 asset URLs for human-readable Schedule date and time formatting.
 * v2.14.7 | December 6, 2026, 04:38 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v2147 and ?v=2.14.7 asset URLs for Focal Person signature alignment closer to the name.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v21412';
const CORE_PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=2.14.12',
  './data.js?v=2.14.12',
  './app.js?v=2.14.12',
  './features.js?v=2.14.12',
  './manifest.webmanifest',
  './LOGO%20(WITH%20SEALS).webp',
  './Tarpaulin.webp',
  './mascot/Myna_Main_Page.webp',
  './mascot/Myna_Waving_Hand.webp',
  './mascot/Myna_Chat.webp'
];

const FULL_OFFLINE_URLS = [
  ...CORE_PRECACHE_URLS,
  './icons/icon-192.png',
  './icons/icon-512.png',
  './mascot/Myna_Happy.webp',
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

  const isImmutableMedia = /\.(webp|png|jpg|jpeg|svg|woff2)$/i.test(url.pathname);
  if (isImmutableMedia) {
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
