/* Green Com service worker: lets the app open when offline. Pages and assets always come fresh from the
   network when it is available; the cache is only a fallback, so design updates show up straight away. */
const CACHE = "gc-shell-v2";
const SHELL = ["offline.html", "assets/logo.png", "assets/icon-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.includes("/api/") || u.pathname.includes("/auth/")) return; // never cache data or sign-in
  if (u.pathname.includes("/assets/")) {
    e.respondWith(fetch(e.request).then(res => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return res; }).catch(() => caches.match(e.request)));
    return;
  }
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("offline.html")));
});
