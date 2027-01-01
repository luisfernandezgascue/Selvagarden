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

// ─── Notificaciones ───
// Cada aviso que llega tiene que enseñarse: si no, el iPhone retira el permiso.
self.addEventListener('push', e => {
  let a = {};
  try { a = e.data.json(); } catch { /* sin texto: se enseña el de siempre */ }
  if (a.n > 0) self.navigator.setAppBadge?.(a.n)?.catch?.(() => {});
  e.waitUntil(self.registration.showNotification(a.titulo || 'Tus plantas te necesitan', {
    body: a.cuerpo || 'Abre Mi Selva para ver qué toca hoy.', icon: '/brand/SelvaGarden_pictograma_claro_1024.png', tag: a.tag || 'hoy', renotify: true, lang: 'es', data: { ir: a.ir || 'selva' },
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const ir = e.notification.data?.ir || 'selva';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async abiertas => {
    const app = abiertas.find(c => new URL(c.url).origin === self.location.origin);
    if (!app) return self.clients.openWindow(`/?ir=${encodeURIComponent(ir)}`);
    app.postMessage({ ir });
    return app.focus();
  }));
});
