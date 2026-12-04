// Sprints works offline: the page is saved the first time it opens and refreshed whenever there's a connection.
const C = "sprints-v1";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(["/sprints/"])).catch(() => {})); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || !u.pathname.startsWith("/sprints")) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) caches.open(C).then((c) => c.put(e.request, r.clone())); return r; }).catch(() => caches.match(e.request).then((m) => m || caches.match("/sprints/"))));
});
