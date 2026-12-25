const CACHE = 'selva-v2';

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(['/', '/index.html']))
  );
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Las páginas de producto compartido se piden siempre al servidor (precio al día)
  const ruta = new URL(e.request.url).pathname;
  if (ruta.startsWith('/p/') || ruta.startsWith('/api/')) return;
  // Al abrir la app se pide siempre la última versión; la guardada, solo si no hay conexión
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(res => {
      if (res.ok && ruta === '/') { const copia = res.clone(); caches.open(CACHE).then(c => c.put('/', copia)); }
      return res;
    }).catch(() => caches.match('/')));
    return;
  }
  // Don't intercept Supabase API or auth calls
  if (e.request.url.includes('supabase.co') || e.request.url.includes('googleapis.com')) return;

  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(e.request);
      const networkFetch = fetch(e.request)
        .then(res => {
          if (res.ok) cache.put(e.request, res.clone());
          return res;
        })
        .catch(() => cached);
      // Return cached immediately if available, fetch in background
      return cached || networkFetch;
    })
  );
});
