// Çevrimdışı çalışma: uygulama dosyalarını önbellekte tutar.
// Yeni sürüm çıkınca VERSION'ı artır, eski önbellek silinir.
const VERSION = "soz-v5";
const FILES = [
  "./", "index.html", "manifest.webmanifest",
  "css/app.css",
  "js/db.js", "js/syllable.js", "js/rhyme.js", "js/localrhymes.js", "js/editor.js",
  "js/tracks.js", "js/player.js", "js/finder.js", "js/app.js",
  "data/kelimeler.txt",
  "images/masters.jpg", "icons/icon180.png", "icons/icon192.png", "icons/icon512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("soz-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Önce ağ, olmazsa önbellek: internet varken hep en güncel sürüm gelir.
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const cp = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, cp)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
