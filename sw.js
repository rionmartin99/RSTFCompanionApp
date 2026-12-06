/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.14.5 | December 6, 2026, 01:49 PM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v2145 and ?v=2.14.5 asset URLs for Movsikel ride-hailing card in Maps & Navigation.
 * v2.14.4 | December 6, 2026, 01:39 PM | [Fix / New Feature] Bumped Service Worker cache key to rstf2026-shell-v2144 and ?v=2.14.4 asset URLs for Regional Technical Working Group label update and larger underlay Focal Person signature.
 * v2.14.3 | December 6, 2026, 01:56 AM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v2143 and ?v=2.14.3 asset URLs for persistent notification read-state digest.
 * v2.14.2 | December 6, 2026, 01:30 AM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v2142 and ?v=2.14.2 asset URLs for Recovery Answer display in registration review.
 * v2.14.1 | December 6, 2026, 01:26 AM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v2141 and ?v=2.14.1 asset URLs for matching ID weave pattern and Student Participant preview Focal Person fix.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v2145';
const CORE_PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=2.14.5',
  './data.js?v=2.14.5',
  './app.js?v=2.14.5',
  './features.js?v=2.14.5',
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
