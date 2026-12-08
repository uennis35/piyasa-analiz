/* Uygulama kabuğu çevrimdışı açılsın; veriler her zaman önce ağdan (yoksa son kaydedilen). */
const VERSION = "pa-v14";
const SHELL = ["./", "index.html", "app.js", "analiz.js", "i18n.js", "extras.js", "tools.js", "research.js", "wallet.js", "account.js", "portfolio.js", "manifest.webmanifest", "icon.svg", "icon-192.png"];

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

// ---------------------------------------------------------------- bildirimler ve arka planda fiyat uyarısı
// Sayfa, uyarı listesini "pa-state" önbelleğine yazar (service worker localStorage'ı okuyamaz).
// Tarayıcı izin verdiğinde (yüklü uygulama, Chrome/Edge) periyodik arka plan eşitlemesiyle kontrol edilir;
// tetiklenen uyarılar "fired" listesine yazılır ki sayfa açılınca aynı uyarı tekrar çalmasın.
const STATE = "pa-state";
const BN = "https://data-api.binance.vision/api/v3/ticker/price";
async function readJson(key, def) {
  try { const r = await (await caches.open(STATE)).match(key); return r ? await r.json() : def; } catch (e) { return def; }
}
async function writeJson(key, v) {
  const c = await caches.open(STATE);
  await c.put(key, new Response(JSON.stringify(v), { headers: { "Content-Type": "application/json" } }));
}
function pairOf(sym) {
  if (!/-USD$/.test(sym)) return null;
  const base = sym.replace(/-USD$/, "").replace(/\d+$/, "");
  return /^[A-Z0-9]{2,15}$/.test(base) ? base + "USDT" : null;
}
const fmt = (v) => (v >= 1 ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v.toPrecision(4));
async function priceOf(sym, bridge) {
  const p = pairOf(sym);
  if (p) {
    try { const r = await fetch(BN + "?symbol=" + p); if (r.ok) return +(await r.json()).price; } catch (e) { /* köprüye düş */ }
  }
  if (!bridge) return null;
  const r = await fetch(bridge + "/chart?symbol=" + encodeURIComponent(sym) + "&interval=1h");
  if (!r.ok) return null;
  const m = (((await r.json()).chart || {}).result || [])[0];
  return m && m.meta && typeof m.meta.regularMarketPrice === "number" ? m.meta.regularMarketPrice : null;
}
async function checkAlertsBg() {
  const st = await readJson("state/alerts.json", null);
  if (!st || !Array.isArray(st.alerts) || !st.alerts.length) return;
  const fired = await readJson("state/fired.json", []), keep = [];
  for (const a of st.alerts) {
    let px = null;
    try { px = await priceOf(a.s, st.bridge); } catch (e) { px = null; }
    if (px != null && ((a.d > 0 && px >= a.t) || (a.d < 0 && px <= a.t))) {
      try {
        await self.registration.showNotification("Worthvvhile", { body: String(a.msg || a.s).replace("{price}", fmt(px)), icon: "icon-192.png", badge: "icon-192.png", tag: "alert-" + a.s, data: { url: "./#/s/" + encodeURIComponent(a.s) } });
        fired.push({ s: a.s, t: a.t });
      } catch (e) { keep.push(a); }  // bildirim izni yoksa uyarı sayfada çalmak üzere kalır
    } else keep.push(a);
  }
  await writeJson("state/alerts.json", { ...st, alerts: keep });
  await writeJson("state/fired.json", fired);
}
self.addEventListener("periodicsync", (e) => { if (e.tag === "pa-alerts") e.waitUntil(checkAlertsBg()); });
self.addEventListener("message", (e) => { if (e.data === "pa-check-alerts") e.waitUntil(checkAlertsBg()); });
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && "focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
/* Uygulama kabuğu çevrimdışı açılsın; veriler her zaman önce ağdan (yoksa son kaydedilen). */
const VERSION = "pa-v13";
const SHELL = ["./", "index.html", "app.js", "analiz.js", "i18n.js", "extras.js", "tools.js", "research.js", "wallet.js", "account.js", "portfolio.js", "manifest.webmanifest", "icon.svg", "icon-192.png"];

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

// ---------------------------------------------------------------- bildirimler ve arka planda fiyat uyarısı
// Sayfa, uyarı listesini "pa-state" önbelleğine yazar (service worker localStorage'ı okuyamaz).
// Tarayıcı izin verdiğinde (yüklü uygulama, Chrome/Edge) periyodik arka plan eşitlemesiyle kontrol edilir;
// tetiklenen uyarılar "fired" listesine yazılır ki sayfa açılınca aynı uyarı tekrar çalmasın.
const STATE = "pa-state";
const BN = "https://data-api.binance.vision/api/v3/ticker/price";
async function readJson(key, def) {
  try { const r = await (await caches.open(STATE)).match(key); return r ? await r.json() : def; } catch (e) { return def; }
}
async function writeJson(key, v) {
  const c = await caches.open(STATE);
  await c.put(key, new Response(JSON.stringify(v), { headers: { "Content-Type": "application/json" } }));
}
function pairOf(sym) {
  if (!/-USD$/.test(sym)) return null;
  const base = sym.replace(/-USD$/, "").replace(/\d+$/, "");
  return /^[A-Z0-9]{2,15}$/.test(base) ? base + "USDT" : null;
}
const fmt = (v) => (v >= 1 ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v.toPrecision(4));
async function priceOf(sym, bridge) {
  const p = pairOf(sym);
  if (p) {
    try { const r = await fetch(BN + "?symbol=" + p); if (r.ok) return +(await r.json()).price; } catch (e) { /* köprüye düş */ }
  }
  if (!bridge) return null;
  const r = await fetch(bridge + "/chart?symbol=" + encodeURIComponent(sym) + "&interval=1h");
  if (!r.ok) return null;
  const m = (((await r.json()).chart || {}).result || [])[0];
  return m && m.meta && typeof m.meta.regularMarketPrice === "number" ? m.meta.regularMarketPrice : null;
}
async function checkAlertsBg() {
  const st = await readJson("state/alerts.json", null);
  if (!st || !Array.isArray(st.alerts) || !st.alerts.length) return;
  const fired = await readJson("state/fired.json", []), keep = [];
  for (const a of st.alerts) {
    let px = null;
    try { px = await priceOf(a.s, st.bridge); } catch (e) { px = null; }
    if (px != null && ((a.d > 0 && px >= a.t) || (a.d < 0 && px <= a.t))) {
      try {
        await self.registration.showNotification("Worthvvhile", { body: String(a.msg || a.s).replace("{price}", fmt(px)), icon: "icon-192.png", badge: "icon-192.png", tag: "alert-" + a.s, data: { url: "./#/s/" + encodeURIComponent(a.s) } });
        fired.push({ s: a.s, t: a.t });
      } catch (e) { keep.push(a); }  // bildirim izni yoksa uyarı sayfada çalmak üzere kalır
    } else keep.push(a);
  }
  await writeJson("state/alerts.json", { ...st, alerts: keep });
  await writeJson("state/fired.json", fired);
}
self.addEventListener("periodicsync", (e) => { if (e.tag === "pa-alerts") e.waitUntil(checkAlertsBg()); });
self.addEventListener("message", (e) => { if (e.data === "pa-check-alerts") e.waitUntil(checkAlertsBg()); });
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && "focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
