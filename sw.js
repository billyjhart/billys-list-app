// Keeps the app opening without a signal. Tries the network first so updates
// arrive right away, and falls back to the saved copy when it is slow or offline.
const CACHE = 'billys-lists-v2';
const FILES = ['./', 'css/app.css', 'js/theme.js', 'js/app.js', 'js/ui.js', 'js/logic.js', 'js/config.js', 'js/store-firebase.js', 'js/store-demo.js', 'vendor/firebase.js', 'fonts/bricolage.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('billys-lists-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then((r) => {
      if (r.ok) e.waitUntil(cache.put(url.origin + url.pathname, r.clone()));
      return r;
    });
    if (!saved) return fresh;
    const slow = new Promise((ok) => setTimeout(() => ok(saved), 2500));
    return Promise.race([fresh.catch(() => saved), slow]);
  })());
});
