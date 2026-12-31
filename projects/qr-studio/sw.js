/* QR Studio Service Worker — Offline-First App Shell */
const CACHE_NAME = 'qr-studio-v2';
const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './qr-encoders.js',
  './script.js',
  './quickutils-core.css',
  './quickutils-core.js',
  './manifest.json',
];

const CDN_ASSETS = [
  'https://unpkg.com/qr-code-styling@1.9.2/lib/qr-code-styling.js',
  'https://cdn.jsdelivr.net/npm/lucide@0.469.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await cache.addAll(CORE_ASSETS);
      // Best-effort cache for pinned CDN dependencies
      await Promise.allSettled(CDN_ASSETS.map(url => cache.add(url)));
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(resp => {
        if (resp && resp.status === 200 && (event.request.url.startsWith(self.location.origin) || CDN_ASSETS.includes(event.request.url))) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        }
        return resp;
      }).catch(() => cached);
    })
  );
});
