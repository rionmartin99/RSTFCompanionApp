/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.14.0 | December 6, 2026, 12:25 AM | [New Feature / Fix] Bumped Service Worker cache key to rstf2026-shell-v2140 and ?v=2.14.0 asset URLs for Myna AI time-awareness/links, registration review, 2-try detail edits, and smooth zero-blink refresh.
 * v2.13.1 | December 5, 2026, 09:49 PM | [New Feature / Fix] Bumped Service Worker cache key to rstf2026-shell-v2131 and ?v=2.13.1 asset URLs for Download ID Card SVG button, portrait ID card PNG export, and Student Participant categories.
 * v2.12.3 | December 5, 2026, 04:18 PM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v2125 and ?v=2.12.5 asset URLs for diamond weave pattern backgrounds on sidebar brand header and mobile bottom navigation bar.
 * v2.12.2 | December 5, 2026, 04:10 PM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v2122 and ?v=2.12.2 asset URLs for diamond weave pattern backgrounds on top header, chat header, and chat composer.
 * v2.12.1 | December 5, 2026, 08:27 AM | [New Feature / Fix] Bumped Service Worker cache key to rstf2026-shell-v2121 and ?v=2.12.1 asset URLs for adaptive wayfinder pin label boxes and Admin-only pin label visibility control.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v2140';
const CORE_PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=2.14.0',
  './data.js?v=2.14.0',
  './app.js?v=2.14.0',
  './features.js?v=2.14.0',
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
