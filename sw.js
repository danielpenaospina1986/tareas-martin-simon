// Primero la red, para que siempre salga la última versión; sin conexión, lo guardado.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || !(u.origin === location.origin || /(^|\.)gstatic\.com$|^fonts\.googleapis\.com$/.test(u.hostname))) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open("tareas").then((c) => c.put(e.request, copia))); }
    return r;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
