/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.14.22 | December 7, 2026, 09:45 AM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v21422 and ?v=2.14.22 asset URLs for the updated Issue #4 comic strip (rstf-comic-4.webp).
 * v2.14.21 | December 7, 2026, 09:28 AM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v21421, ?v=2.14.21 asset URLs, and added ./rstf-comic-2.webp through ./rstf-comic-6.webp to FULL_OFFLINE_URLS for offline comic library viewing.
 * v2.14.20 | December 7, 2026, 07:14 AM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v21420 and ?v=2.14.20 asset URLs for date-aware Automatic Schedule Tracker and hero banner cleanup.
 * v2.14.19 | December 6, 2026, 11:06 PM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v21419, ?v=2.14.19 asset URLs, and precached ./rstf-comic.webp for instant offline-ready daily comic strip viewing.
 * v2.14.18 | December 6, 2026, 10:33 PM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v21418 and ?v=2.14.18 asset URLs for per-user 1-minute silent @Myna cooldown queue and 20/day quota badge.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v21422';
const CORE_PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=2.14.22',
  './data.js?v=2.14.22',
  './app.js?v=2.14.22',
  './features.js?v=2.14.22',
  './manifest.webmanifest',
  './LOGO%20(WITH%20SEALS).webp',
  './Tarpaulin.webp',
  './rstf-comic.webp',
  './mascot/Myna_Main_Page.webp',
  './mascot/Myna_Waving_Hand.webp',
  './mascot/Myna_Chat.webp'
];

const FULL_OFFLINE_URLS = [
  ...CORE_PRECACHE_URLS,
  './rstf-comic-2.webp',
  './rstf-comic-3.webp',
  './rstf-comic-4.webp?v=2.14.22',
  './rstf-comic-5.webp',
  './rstf-comic-6.webp',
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
