// ══ SERVICE WORKER — AsistenciaQR ══
// Ya NO hace falta cambiar CACHE_VERSION al subir un index.html nuevo: el index.html
// revisa solo cada 3 minutos si hay una versión nueva y se recarga cuando es seguro.
// Cambia CACHE_VERSION únicamente si modificas ESTE archivo (sw.js).
const CACHE_VERSION = 'asistencia-v8'; // Versión 2026-12-11

const ARCHIVOS_ESENCIALES = [
  './index.html',
  './manifest.json',
  './logo.jpeg'
];

// ── INSTALL: cachea los archivos esenciales y se activa de inmediato ──
// (Antes esperaba un mensaje SKIP_WAITING que solo se enviaba al tocar el aviso,
// pero el aviso solo aparecía después de SKIP_WAITING: nunca se activaba.)
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(ARCHIVOS_ESENCIALES.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

// ── ACTIVATE: borra cachés viejos y avisa a las pantallas abiertas ──
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const viejos = keys.filter(k => k !== CACHE_VERSION);
    await Promise.all(viejos.map(k => caches.delete(k)));
    await self.clients.claim();
    // Solo es "actualización" si había una versión anterior (no en la primera instalación)
    if (viejos.length) {
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach(c => c.postMessage({ type: 'SW_UPDATED' }));
    }
  })());
});

// ── FETCH: red primero, caché como respaldo ──
self.addEventListener('fetch', e => {
  // Solo interceptar GET del mismo origen
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  // No interceptar Firebase, Google Fonts, CDNs — dejar pasar directo
  if (url.origin !== self.location.origin) return;

  // La página (index.html) siempre se revalida con el servidor, para no quedarse
  // con una copia vieja guardada por el navegador o por GitHub Pages.
  const esPagina = e.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  const red = esPagina
    ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(e.request);

  e.respondWith(
    red
      .then(res => {
        // Guardar copia fresca solo si la respuesta es válida
        if (res && res.ok) {
          const copia = res.clone();
          caches.open(CACHE_VERSION).then(cache => cache.put(e.request, copia));
        }
        return res;
      })
      .catch(() => caches.match(e.request)) // si no hay red, usar caché
  );
});

// ── MESSAGE: compatibilidad con el botón "Actualizar" de index.html ──
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
