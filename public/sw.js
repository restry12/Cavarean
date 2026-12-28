// SABERES · Service worker sencillo (auditoría dic. 2026, #23)
// Primero la red, siempre: así nunca se ve una versión vieja. Si no hay conexión, lo último guardado.
// Nunca guarda /api (datos de la persona) ni nada que no sea de este mismo sitio.
const CAJA = 'saberes-v4';
const BASICO = ['/', '/index.html', '/estilos.css', '/app.js', '/vigia.js', '/dibujos.js', '/medicion.js', '/preguntas.js', '/preguntar.js', '/libro.js', '/libro.css', '/compania.js', '/historias.js', '/comunas.js', '/certificados.js', '/efectos.js', '/mosaico.js', '/fuentes/app.css', '/privacidad.html', '/privacidad.js', '/legal.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CAJA).then((c) => c.addAll(BASICO)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CAJA).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api') || url.pathname.startsWith('/admin')) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok && r.type === 'basic') { const copia = r.clone(); caches.open(CAJA).then((c) => c.put(e.request, copia)); }
      return r;
    }).catch(async () => (await caches.match(e.request, { ignoreSearch: url.pathname === '/' })) || (e.request.mode === 'navigate' ? caches.match('/') : Response.error()))
  );
});
