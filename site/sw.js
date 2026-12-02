/* Uygulama kabuğu çevrimdışı açılsın; veriler her zaman önce ağdan (yoksa son kaydedilen). */
const VERSION = "pa-v4";
const SHELL = ["./", "index.html", "app.js", "analiz.js", "i18n.js", "extras.js", "manifest.webmanifest", "icon.svg", "icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return; // Binance, köprü vb. dokunulmaz
  // Ağ önce: güncel veri/kod; ağ yoksa önbellek
  e.respondWith(
    // "no-cache": tarayıcı önbelleği sunucuya sorulmadan kullanılmaz (yeni sürümler hemen gelir; değişmeyen dosya 304)
    (e.request.mode === "navigate" ? fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }) : fetch(e.request, { cache: "no-cache" })).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match("index.html")))
  );
});
