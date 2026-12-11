// rally's service worker: keeps a copy of the app itself on the phone, so opening it never waits on the network.
//
//  - pages (the HTML): answered from the saved copy at once, while a fresh copy is fetched in the background for
//    next time. no saved copy yet: the network, and if that fails, the saved home page.
//  - the app's code, fonts and pictures that ship with it: saved the first time and then always read from the phone
//    (their file names change whenever their contents do, so a saved one is never out of date).
//  - photos people posted (from storage): saved as they're seen, newest 300 kept.
//  - everything else (the database, sign-in, payments, anything that isn't a plain GET) is left alone.
const SHELL = "rally-shell-v3", IMG = "rally-img-v1", IMG_MAX = 300;
// the app's own two-part pages, which are not short links
const KNOWN = /^\/(e|o|v|i|g|u|event|org|task|chat|post|recap|service|flyer|board|bid|egg|vote|plan|moment|quest|interest|incoming|visit|clubs|apply|organize|schools)\//;
const STATIC = /^\/(_expo\/|assets\/|fonts\/|demo\/|site\/|tour\/)|\.(png|jpg|jpeg|webp|svg|ico|ttf|woff2?)$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("rally-") && k !== SHELL && k !== IMG) await caches.delete(k);
  await self.clients.claim();
})()));

// a freshly fetched page names the code it needs: save that too, so the next open has all of it
async function savePage(key, res) {
  if (!res || !res.ok || res.redirected || !(res.headers.get("content-type") || "").includes("text/html")) return;
  const cache = await caches.open(SHELL);
  const text = await res.clone().text();
  const files = [...new Set(text.match(/\/_expo\/static\/[^"'\s)]+\.(?:js|css)/g) || [])];
  // the code first, the page second: a saved page must never point at code that isn't on the phone yet
  for (const f of files) { if (!(await cache.match(f))) { const r = await fetch(f); if (!r.ok) return; await cache.put(f, r); } }
  await cache.put(key, res.clone());
  // code from versions before this one is no longer needed
  const live = new Set(files);
  if (key === "/") {
    for (const req of await cache.keys()) { const p = new URL(req.url).pathname; if (p.startsWith("/_expo/static/js/") && p.includes("/entry-") && !live.has(p)) await cache.delete(req); }
    // and any other saved page still pointing at code that's gone (it'll be saved again, fresh, next time it's opened)
    for (const req of await cache.keys()) { const p = new URL(req.url).pathname; if (p === "/" || p.startsWith("/_expo/") || STATIC.test(p)) continue; const r = await cache.match(req); if (r && !(await codeIsHere(cache, r))) await cache.delete(req); }
  }
}

async function codeIsHere(cache, res) {
  const text = await res.clone().text();
  const files = [...new Set(text.match(/\/_expo\/static\/[^"'\s)]+\.(?:js|css)/g) || [])];
  for (const f of files) if (!(await cache.match(f))) return false;
  return true;
}

async function page(e) {
  const url = new URL(e.request.url);
  // every event (or org, or profile) is the same page with a different id in the address: keep one copy, not one each
  const key = url.pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, "_id_");
  const cache = await caches.open(SHELL);
  // a club's short link (/rpi/ski, /rpi/ski/e/abc) is a redirect on the server: always ask the network
  if (/^\/[a-z0-9-]+\/[a-z0-9_.-]+(\/e\/[a-z0-9_-]+)?\/?$/i.test(url.pathname) && !KNOWN.test(url.pathname)) return fetch(e.request);
  let saved = await cache.match(key);
  // a saved page is only any good if the code it names is saved too. after an update the old code is cleared out,
  // and a page still pointing at it would leave the app stuck on its opening screen: skip it and use the network
  if (saved && !(await codeIsHere(cache, saved))) { await cache.delete(key); saved = null; }
  const fresh = fetch(e.request).then((res) => { e.waitUntil(savePage(key, res.clone()).catch(() => {})); return res; });
  // the newest page if it comes quickly (so opening the app right after an update doesn't load the old one and then
  // reload into the new one, which played the opening twice); the saved copy if the network is slow or gone
  if (saved) {
    e.waitUntil(fresh.catch(() => {}));
    const quick = await Promise.race([fresh.then((r) => (r.ok ? r : null)).catch(() => null), new Promise((r) => setTimeout(() => r(null), 1200))]);
    return quick ? quick.clone() : saved;
  }
  try { return await fresh; } catch (err) { const home = await cache.match("/"); if (home) return home; throw err; }
}

async function fromPhone(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()).catch(() => {});
  return res;
}

async function photo(req) {
  const cache = await caches.open(IMG);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  // asked for properly (not as an "opaque" picture), so the saved copy is its real size and can be checked
  let res;
  try { res = await fetch(req.url, { mode: "cors", credentials: "omit" }); } catch (_) { return fetch(req); }
  if (res.ok) {
    cache.put(req.url, res.clone()).then(async () => { const keys = await cache.keys(); for (let i = 0; i < keys.length - IMG_MAX; i++) await cache.delete(keys[i]); }).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    // Sprints (the to-do app) has its own worker and offline copy
    if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js" || url.pathname.startsWith("/sprints")) return;
    if (req.mode === "navigate") { if (!url.searchParams.has("code") && !url.hash.includes("access_token")) e.respondWith(page(e)); return; }
    if (STATIC.test(url.pathname)) e.respondWith(fromPhone(req, SHELL));
    return;
  }
  // public photos in storage (never anything signed or private)
  if (url.hostname.endsWith(".supabase.co") && url.pathname.includes("/storage/v1/object/public/") && req.destination === "image") e.respondWith(photo(req));
});

// the app found a newer version while open: take the page it fetched as the saved copy, so the reload lands on it
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "page" && typeof e.data.html === "string") {
    e.waitUntil(savePage(e.data.path || "/", new Response(e.data.html, { headers: { "content-type": "text/html; charset=utf-8" } })).then(() => e.ports[0] && e.ports[0].postMessage("ok")).catch(() => e.ports[0] && e.ports[0].postMessage("ok")));
  }
});
