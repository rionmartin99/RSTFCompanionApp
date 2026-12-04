/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.11.0 | December 4, 2026, 10:28 AM | [New Feature / Fix] Bumped Service Worker cache key to rstf2026-shell-v2110 and ?v=2.11.0 asset URLs for auto-matched exhibit icons, "Locate Hall" removal, and gallery exclusion of exhibit photos.
 * v2.10.0 | December 4, 2026, 10:08 AM | [New Feature / Fix] Bumped Service Worker cache key to rstf2026-shell-v2100 and ?v=2.10.0 asset URLs for one-exhibit-per-account visibility, category-only exhibit previews, and author edit triggers.
 * v2.9.9 | December 4, 2026, 09:45 AM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v299 and ?v=2.9.9 asset URLs after removing Navigate to Hall button and division/school label from exhibit detail modal.
 * v2.9.8 | December 4, 2026, 09:40 AM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v298 and ?v=2.9.8 asset URLs for ordered Wayfinding pin #1 → #2 routing defaults.
 * v2.9.7 | December 4, 2026, 08:04 AM | [New Feature / Fix] Bumped Service Worker cache key to rstf2026-shell-v297 and ?v=2.9.7 asset URLs after moving + Submit Exhibit beside Featured Exhibits, styling purple header QR box, and removing redundant hero CTA buttons.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v2110';
const CORE_PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=2.11.0',
  './data.js?v=2.11.0',
  './app.js?v=2.11.0',
  './features.js?v=2.11.0',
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
