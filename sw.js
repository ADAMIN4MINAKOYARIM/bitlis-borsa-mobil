// Ana ekrana eklenebilmesi için basit hizmet çalışanı: sayfa dosyalarını önbellekte tutar, veriler her zaman ağdan gelir.
const C = "bb-v1", FILES = ["./", "index.html", "bitlis.css", "komut.js", "app.js", "backend-github.js", "icon128.png", "icon192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k))))));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
