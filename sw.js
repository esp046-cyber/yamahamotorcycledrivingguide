/* Service Worker — November 2026 Yamaha 120-180cc Driving Guide
   Strategy: versioned precache, cache-first for static assets,
   network-first for navigations with offline fallback. */
const VERSION = 'v1.2.0';
const CACHE = 'ymg-static-' + VERSION;

const PRECACHE = [
  './',
  './index.html',
  './offline.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/features.js',
  './css/features.css',
  './favicon.ico',
  './favicon.svg',
  './apple-touch-icon.png',
  './icons/favicon-16x16.png',
  './icons/favicon-32x32.png',
  './icons/icon-72.png',
  './icons/icon-96.png',
  './icons/icon-128.png',
  './icons/icon-144.png',
  './icons/icon-152.png',
  './icons/icon-192.png',
  './icons/icon-384.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/icon-monochrome-192.png',
  './icons/shortcut-checklist.png',
  './icons/shortcut-models.png',
  './icons/shortcut-safety.png',
  './icons/shortcut-scenarios.png',
  './images/hero-banner.svg',
  './images/diagrams/braking-balance.svg',
  './images/diagrams/cornering-line.svg',
  './images/diagrams/tclocs-bike.svg'
];

const toURL = (p) => new URL(p, self.registration.scope).toString();

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async (cache) => {
        const results = await Promise.allSettled(PRECACHE.map((p) => cache.add(toURL(p))));
        const core = ['./', './index.html', './offline.html', './css/styles.css', './js/app.js'];
        const failedCore = results.some((r, i) => r.status === 'rejected' && core.includes(PRECACHE[i]));
        if (failedCore) throw new Error('core files failed to cache');
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('ymg-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach((c) => c.postMessage({ type: 'SW_UPDATED', version: VERSION }));
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'GET_VERSION' && event.source) event.source.postMessage({ type: 'SW_VERSION', version: VERSION });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: network-first, fall back to cached app shell, then offline page.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          const cache = await caches.open(CACHE);
          cache.put(req, fresh.clone());
        }
        return fresh;
      } catch (err) {
        const cache = await caches.open(CACHE);
        return (await cache.match(req, { ignoreSearch: true }))
          || (await cache.match(toURL('./index.html')))
          || (await cache.match(toURL('./offline.html')))
          || new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })());
    return;
  }

  // Static assets: cache-first, refresh in the background when missing.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.destination === 'image') {
        const icon = await cache.match(toURL('./icons/icon-192.png'));
        if (icon) return icon;
      }
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
