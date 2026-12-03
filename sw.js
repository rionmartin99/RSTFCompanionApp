/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.6.4 | December 3, 2026, 12:48 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v264 for role-restricted exhibit submission (Coach & Student Participant only).
 * v2.6.3 | December 3, 2026, 12:40 PM | [Fix / New Feature] Bumped Service Worker cache key to rstf2026-shell-v263 for box-free white-outlined Info Hub partner logos.
 * v2.6.2 | December 3, 2026, 12:36 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v262 for Info Hub Myna alignment and non-scrolling subnav grid.
 * v2.6.1 | December 3, 2026, 12:27 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v261 for left-of-title Myna stickers and 3-tap peel updates.
 * v2.6.0 | December 3, 2026, 12:17 PM | [New Feature] Bumped cache key to rstf2026-shell-v260, added Myna mascot sticker PNGs to PRECACHE_URLS, and added on-demand CACHE_ALL message handler for user-triggered offline caching.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v264';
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
  './icons/icon-512.png',
  './mascot/Myna_Main_Page.png',
  './mascot/Myna_Waving_Hand.png',
  './mascot/Myna_Happy.png',
  './mascot/Myna_Chat.png',
  './mascot/Myna_Help.png',
  './mascot/Myna_Shopping.png',
  './mascot/Myna_winner.png',
  './mascot/Myna_and_Friend_Building.png',
  './mascot/Myna_playing_with_friend.png',
  './mascot/Myna_Sad.png'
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

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CACHE_ALL') {
    event.waitUntil(
      caches.open(CACHE_NAME)
        .then((cache) => cache.addAll(PRECACHE_URLS))
        .catch(() => {})
    );
  }
});
