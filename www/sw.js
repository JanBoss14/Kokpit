const V = 'kokpit-7', F = ['./', 'app.js', 'core.js', 'nav.js', 'capacitor.js', 'lib/maplibre-gl.js', 'lib/maplibre-gl-worker.js', 'lib/maplibre-gl.css', 'manifest.webmanifest', 'icon.png', 'barlow-latin-500.woff2', 'barlow-latin-700.woff2', 'barlow-latin-ext-500.woff2', 'barlow-latin-ext-700.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('kokpit-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
