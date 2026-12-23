// Keeps My 2027 working offline. Change VERSION when index.html changes and open planners offer a refresh right away.
const VERSION = 'my-2027-0ea2d19b8d';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('my-2027-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Saved copy first, so the planner opens at once; a fresh copy is fetched behind it for next time.
// Pictures from other sites go straight to the network.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = e.request.mode === 'navigate' ? 'index.html' : e.request;
  e.respondWith((async () => {
    const c = await caches.open(VERSION), saved = await c.match(key, { ignoreSearch: true });
    const fresh = fetch(key, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    if (!saved) return fresh;
    e.waitUntil(fresh.catch(() => { }));
    return saved;
  })());
});
