/*
 * ============================================================================
 * CHANGE LOG (Max 5 entries — newest on top, oldest removed when > 5)
 * v2.17.1 | December 9, 2026, 04:08 PM | [Fix] Bumped Service Worker cache key to rstf2026-shell-v2171 and updated tutorial.js and tutorial-1-access.jpg to ?v=2.17.1 for the scannable https://rstfsox.vercel.app QR code.
 * v2.17.0 | December 9, 2026, 03:45 PM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v2170, precached tutorial.js?v=2.17.0, updated styles.css/app.js/features.js to ?v=2.17.0, and added all 7 tutorial comic panel images to FULL_OFFLINE_URLS.
 * v2.16.3 | December 9, 2026, 02:11 PM | [UI / Security] Bumped Service Worker cache key to rstf2026-shell-v2163 and updated styles.css and app.js to ?v=2.16.3 for login-gated heart ratings and comic "Open App" button.
 * v2.16.2 | December 9, 2026, 02:00 PM | [UI] Bumped Service Worker cache key to rstf2026-shell-v2162 and updated styles.css and app.js to ?v=2.16.2 for the 1–5 heart Exhibit Rating UI.
 * v2.16.0 | December 8, 2026, 07:22 PM | [New Feature] Bumped Service Worker cache key to rstf2026-shell-v2160 and updated styles.css, app.js, and features.js to ?v=2.16.0 for Exhibit Star Ratings and Merch attendance gating.
 * ============================================================================
 */
const CACHE_NAME = 'rstf2026-shell-v2171';
const CORE_PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=2.17.0',
  './data.js?v=2.15.0',
  './app.js?v=2.17.0',
  './features.js?v=2.17.0',
  './tutorial.js?v=2.17.1',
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
  './mascot/Myna_Sad.webp',
  './delivery/momshies.jpg',
  './delivery/food2go.jpg',
  './delivery/quickee.jpg',
  './kidapawan-tourism.png',
  './tutorial/tutorial-1-access.jpg?v=2.17.1',
  './tutorial/tutorial-2-register.jpg',
  './tutorial/tutorial-3-nav-mobile.jpg',
  './tutorial/tutorial-3-nav-desktop.jpg',
  './tutorial/tutorial-4-exhibits.jpg',
  './tutorial/tutorial-5-chat.jpg',
  './tutorial/tutorial-6-schedule.jpg'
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
