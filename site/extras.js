/* Kişisel izleme listesi, ada göre arama (yazarken öneriler) ve geri tuşu. app.js'ten sonra yüklenir. */
"use strict";

// ---------------------------------------------------------------- yardımcılar
const TR_MAP = { ı: "i", İ: "i", ş: "s", Ş: "s", ğ: "g", Ğ: "g", ü: "u", Ü: "u", ö: "o", Ö: "o", ç: "c", Ç: "c" };
function normText(s) {
  return String(s || "").replace(/[ıİşŞğĞüÜöÖçÇ]/g, (c) => TR_MAP[c]).normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}
const bareSym = (s) => String(s).toUpperCase().replace(/-USD$|\.IS$|=X$|=F$/, "").replace(/^\^/, "");
const isCryptoSym = (s) => /-USD$|USDT$/i.test(s);
const cryptoKey = (s) => String(s).toUpperCase().replace(/USDT$/, "").replace(/-USD$/, "") + "-USD";
function knownSummary(sym) {
  if (!LATEST) return null;
  const all = Object.values(LATEST.sections).flat().concat(LATEST.rank.coins.buy, LATEST.rank.coins.sell, LATEST.rank.stocks.buy, LATEST.rank.stocks.sell);
  const S = String(sym).toUpperCase();
  return all.find((a) => a.symbol.toUpperCase() === S) || null;
}

// ---------------------------------------------------------------- arama rehberi
let DIR = null, DIR_LOADING = null;
const KIND_LABEL = { s: "g_stock", e: "g_etf", c: "g_crypto", b: "BIST", i: "g_index", f: "g_commodity", x: "g_fx" };
function dirItem(row) {
  const [s, n, k, r, al] = row;
  return { s, n, k, r, al: al || [], ns: normText(n), bs: bareSym(s), nal: (al || []).map(normText) };
}
function baseDir() {
  const rows = [];
  if (LATEST) {
    for (const a of Object.values(LATEST.sections).flat()) rows.push([a.symbol, a.name, a.group === "crypto" ? "c" : a.group === "fx" ? "x" : a.group === "commodity" ? "f" : a.group === "index" ? "i" : "s", 10]);
  }
  return rows;
}
function loadDir() {
  if (DIR_LOADING) return DIR_LOADING;
  DIR = baseDir().map(dirItem);
  // "no-cache": tarayıcı kopyası sunucuya sorularak kullanılır (dosya değişmediyse hızlı 304); eski hata yanıtı takılı kalmaz
  DIR_LOADING = fetch("symbols.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !j.items) { DIR_LOADING = null; return; }
    const seen = new Set(), out = [];
    for (const row of j.items.concat(baseDir())) { if (!seen.has(row[0])) { seen.add(row[0]); out.push(dirItem(row)); } }
    DIR = out;
  }).catch(() => { DIR_LOADING = null; });
  return DIR_LOADING || Promise.resolve();
}
// Eşleşme puanı: sembol tam > takma ad tam > sembol başı > ad başı > kelime başları > içinde geçer > harf sırası
function matchScore(q, it) {
  const qn = normText(q), qs = q.trim().toUpperCase().replace(/\s+/g, "");
  if (!qn) return 0;
  const qb = bareSym(qs);
  if (it.s.toUpperCase() === qs || it.bs === qb) return 1000;
  if (it.nal.includes(qn)) return 950;
  if (it.ns === qn) return 940;
  if (it.bs.startsWith(qb) && qb.length >= 1) return 820 - Math.min(40, (it.bs.length - qb.length) * 8);
  if (it.ns.startsWith(qn)) return 780 - Math.min(60, it.ns.length - qn.length);
  if (it.nal.some((a) => a.startsWith(qn))) return 760;
  const words = it.ns.split(" "), qw = qn.split(" ");
  if (qw.every((w) => words.some((x) => x.startsWith(w)))) return 680 - Math.min(60, it.ns.length - qn.length);
  const compact = it.ns.replace(/ /g, ""), qc = qn.replace(/ /g, "");
  if (qc.length >= 3 && compact.includes(qc)) return 560;
  if (qc.length >= 4) {  // harf sırası (ör. "taketwo" ~ "take two interactive"); bir kelimenin başından başlamalı
    const starts = new Set(); let pos = 0;
    for (const w of words) { starts.add(pos); pos += w.length; }
    for (const st of starts) {
      if (compact[st] !== qc[0]) continue;
      let i = 1, gaps = 0, last = st;
      for (let j = st + 1; j < compact.length && i < qc.length; j++) if (compact[j] === qc[i]) { gaps += j - last - 1; last = j; i++; }
      if (i === qc.length && gaps <= Math.floor(qc.length / 2)) return 400 - gaps * 5;
    }
  }
  return 0;
}
function suggest(q, n = 8) {
  if (!DIR) return [];
  const res = [];
  for (const it of DIR) { const sc = matchScore(q, it); if (sc > 0) res.push([sc, it]); }
  // Yakın puanlar (25 puanlık dilim) içinde daha bilinen varlık öne: "nvidia" -> NVDA
  res.sort((a, b) => Math.round(b[0] / 25) - Math.round(a[0] / 25) || a[1].r - b[1].r || b[0] - a[0] || a[1].n.length - b[1].n.length);
  return res.slice(0, n);
}
function bestMatch(q) {
  const s = suggest(q, 1)[0];
  return s && s[0] >= 680 ? s[1] : null;
}
function openItem(it) {
  const known = knownSummary(it.s);
  $("q").value = "";
  hideSuggest();
  location.hash = known ? "#/a/" + known.file : "#/s/" + encodeURIComponent(it.s);
}

// ---------------------------------------------------------------- öneri listesi arayüzü
let SUG = [], SUG_I = -1;
function hideSuggest() { const ul = $("suggest"); if (ul) { ul.hidden = true; ul.replaceChildren(); } SUG = []; SUG_I = -1; }
function renderSuggest() {
  const ul = $("suggest"), q = $("q").value;
  if (!q.trim()) return hideSuggest();
  SUG = suggest(q).map((x) => x[1]);
  ul.replaceChildren();
  if (!SUG.length) { const li = el("li", "muted", t("search_none", { q: q.trim() })); ul.append(li); ul.hidden = false; return; }
  SUG.forEach((it, i) => {
    const li = el("li", i === SUG_I ? "on" : "");
    li.setAttribute("role", "option");
    const k = KIND_LABEL[it.k] || "";
    const st = starButton({ symbol: it.s, name: it.n, watchKey: isCryptoSym(it.s) ? cryptoKey(it.s) : it.s });
    const nmw = el("span", "nmw"); nmw.append(st, el("span", "nm", it.n));
    li.append(nmw, el("span", "muted", it.s + (k ? " · " + (k.startsWith("g_") ? t(k) : k) : "")));
    li.addEventListener("mousedown", (e) => { e.preventDefault(); openItem(it); });
    ul.append(li);
  });
  ul.hidden = false;
}
(function setupSearch() {
  const q = $("q");
  q.setAttribute("role", "combobox");
  q.setAttribute("aria-controls", "suggest");
  q.addEventListener("focus", () => { loadDir().then(() => { if (document.activeElement === q) renderSuggest(); }); });
  q.addEventListener("input", () => { SUG_I = -1; loadDir(); renderSuggest(); if (DIR_LOADING) DIR_LOADING.then(() => { if (document.activeElement === q) renderSuggest(); }); });
  q.addEventListener("blur", () => setTimeout(hideSuggest, 150));
  q.addEventListener("keydown", (e) => {
    if (!SUG.length) return;
    if (e.key === "ArrowDown") { SUG_I = (SUG_I + 1) % SUG.length; renderSuggest(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { SUG_I = (SUG_I - 1 + SUG.length) % SUG.length; renderSuggest(); e.preventDefault(); }
    else if (e.key === "Escape") hideSuggest();
    else if (e.key === "Enter" && SUG_I >= 0) { e.preventDefault(); openItem(SUG[SUG_I]); }
  });
})();

// ---------------------------------------------------------------- canlı açılış (#/s/SEMBOL)
const LIVEC = {};  // oturum içi önbellek: sembol -> {at, a}
async function liveData(sym) {
  const c = LIVEC[sym];
  if (c && Date.now() - c.at < 5 * 60 * 1000) return c.a;
  let a = null, err = null;
  if (isCryptoSym(sym)) { try { a = await Analiz.analyzeCrypto(cryptoKey(sym).replace(/-USD$/, "")); } catch (e) { err = e; } }
  if (!a && Analiz.hasBridge()) { try { a = await Analiz.analyzeStock(sym); } catch (e) { err = e; } }
  if (!a) throw err || new Error("no_bridge");
  const d = DIR && DIR.find((x) => x.s === sym);
  if (d) a.name = d.n;  // rehberdeki tam ad (Yahoo kısa adları kesik gelebilir)
  a.name = String(a.name || sym).replace(/[\s,.;:-]+$/, "");
  a.watchKey = isCryptoSym(sym) ? cryptoKey(sym) : sym;
  enrich(a);
  LIVEC[sym] = { at: Date.now(), a };
  return a;
}
function goLive(a) {
  const key = a.source === "binance" ? cryptoKey(a.symbol) : a.symbol;
  a.watchKey = key;
  LIVEC[key] = { at: Date.now(), a };
  location.hash = "#/s/" + encodeURIComponent(key);
}
async function openSymbol(sym) {
  const known = knownSummary(sym);
  if (known) { location.replace("#/a/" + known.file); return; }
  const v = $("view");
  v.replaceChildren(el("p", "muted", t("loading_live")));
  await loadDir();
  try {
    const a = await liveData(sym);
    if (location.hash !== "#/s/" + encodeURIComponent(sym)) return;  // bu arada başka sayfaya geçildi
    CURRENT = a;
    renderAsset(a);
  } catch (e) {
    v.replaceChildren(el("div", "banner", t("live_failed", { err: e.message || e })));
  }
}

// ---------------------------------------------------------------- kişisel izleme listesi
const WKEY = "mywatch";
function getWatch() { try { const w = JSON.parse(store.get(WKEY) || "[]"); return Array.isArray(w) ? w : []; } catch (e) { return []; } }
function setWatch(w) { store.set(WKEY, JSON.stringify(w)); }
const watchKeyOf = (a) => a.watchKey || (a.source === "binance" ? cryptoKey(a.symbol) : a.symbol);
const isWatched = (key) => getWatch().some((x) => x.s === key);
function toggleWatch(key, name) {
  const w = getWatch();
  const i = w.findIndex((x) => x.s === key);
  if (i >= 0) w.splice(i, 1); else w.unshift({ s: key, n: name });
  setWatch(w);
  return i < 0;
}
function starButton(a) {
  const key = watchKeyOf(a);
  const b = el("button", "star", "");
  b.type = "button";
  const paint = () => {
    const on = isWatched(key);
    b.textContent = on ? "★" : "☆";
    b.classList.toggle("on", on);
    b.title = t(on ? "watch_remove" : "watch_add");
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-pressed", on);
  };
  b.dataset.wkey = key; b._paint = paint;
  // Kartın/satırın içindeyken tıklama sayfayı açmasın, arama kutusu odağını kaybetmesin
  b.addEventListener("mousedown", (e) => { e.preventDefault(); e.stopPropagation(); });
  b.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    toggleWatch(key, String(a.name || key).replace(/[\s,.;:-]+$/, ""));
    document.querySelectorAll(".star").forEach((s) => { if (s.dataset.wkey === key && s._paint) s._paint(); });
    const panel = $("mywatch");
    if (panel) panel.replaceWith(myWatchPanel());
  };
  paint();
  return b;
}
function myWatchPanel() {
  const w = getWatch();
  const p = el("section", "panel"), head = el("div", "panel-head");
  p.id = "mywatch";
  head.append(el("h2", "", t("sec_mywatch")));
  p.append(head);
  if (!w.length) { p.append(el("p", "muted", t("watch_empty"))); return p; }
  const cards = el("div", "cards");
  for (const it of w) {
    const known = knownSummary(it.s);
    const wrap = el("div", "wcard");
    const x = el("button", "wx", "✕"); x.type = "button"; x.title = t("watch_remove"); x.setAttribute("aria-label", t("watch_remove") + ": " + it.n);
    x.onclick = (e) => { e.preventDefault(); toggleWatch(it.s, it.n); wrap.remove(); if (!getWatch().length) renderHome(); };
    const bell = bellButton(it);
    if (known) { wrap.append(card(known), bell, x); cards.append(wrap); continue; }
    const c = el("a", "card"); c.href = "#/s/" + encodeURIComponent(it.s);
    const top = el("div", "top"); top.append(el("strong", "", String(it.n || it.s).replace(/[\s,.;:-]+$/, "")));
    const price = el("div", "price num", "…"), info = el("div", "minis muted", t("loading_live"));
    c.append(top, el("div", "muted", it.s), price, info);
    wrap.append(c, bell, x); cards.append(wrap);
    queueLive(it.s, (a) => {
      top.append(pill(a.signal));
      price.textContent = money(a.price, it.s, a.group) + " ";
      const chg = chgSpan(a.change_pct); chg.style.fontSize = "13px";
      price.append(chg);
      markLive(price, { symbol: it.s, price: a.price, change_pct: a.change_pct, group: a.group }, "price");
      info.replaceChildren();
      if (HZ.some((k) => a.horizons[k] && a.horizons[k].model && a.horizons[k].model.p != null)) info.append(miniHead());
      for (const k of HZ) {
        const h = a.horizons[k], r = el("div"); r.append(el("span", "muted", t("h_" + k)));
        if (h && h.model && h.model.p != null) r.append(probSpan(k, h.model.p, h.signal));
        else r.append(h && h.score != null ? sigSpan(h.combined) : el("span", "muted", "–"));
        info.append(r);
      }
    }, () => { info.textContent = "–"; price.textContent = "–"; });
  }
  p.append(cards);
  return p;
}
// Canlı kart verisi aynı anda en fazla 2 istekle yüklenir
const LQ = []; let LQ_RUN = 0;
function queueLive(sym, ok, fail) { LQ.push([sym, ok, fail]); pumpLive(); }
function pumpLive() {
  while (LQ_RUN < 2 && LQ.length) {
    const [sym, ok, fail] = LQ.shift();
    LQ_RUN++;
    liveData(sym).then(ok, fail).finally(() => { LQ_RUN--; pumpLive(); });
  }
}

// ---------------------------------------------------------------- geri tuşu
const NAV = [];
let NAV_BACK = false;
function trackNav() {
  menuText();
  const h = location.hash || "#/";
  if (NAV_BACK) NAV_BACK = false;
  else if (NAV[NAV.length - 1] !== h) NAV.push(h);
  const b = $("backBtn");
  if (b) { b.hidden = h === "#/" || h === ""; b.replaceChildren("←", el("span", "bl", " " + t("back_btn"))); b.title = t("back_btn"); }
}
(function setupBack() {
  const b = $("backBtn");
  if (b) b.onclick = () => {
    NAV.pop();
    const prev = NAV.length ? NAV[NAV.length - 1] : "#/";
    if (!NAV.length) NAV.push("#/");
    if (prev === (location.hash || "#/")) return;
    NAV_BACK = true;
    location.hash = prev;
  };
  addEventListener("hashchange", trackNav);
  trackNav();
})();

// ---------------------------------------------------------------- kategoriler menüsü (☰)
function menuText() {
  const btn = $("menuBtn"), list = $("drawerList");
  if (!btn || !list) return;
  btn.title = t("menu_open"); btn.setAttribute("aria-label", t("menu_open"));
  $("drawerTitle").textContent = t("menu_title");
  $("drawerClose").setAttribute("aria-label", t("menu_close"));
  list.replaceChildren();
  for (const sec of ["crypto", "us", "bist", "commodities", "fx"]) {
    const li = el("li"), a = el("a", "", t("sec_" + sec));
    a.href = "#/m/" + sec; a.onclick = () => setMenu(false);
    if (location.hash === "#/m/" + sec) a.setAttribute("aria-current", "page");
    li.append(a); list.append(li);
  }
  const li = el("li", "sep"), a = el("a", "", t("track_title"));
  a.href = "#/sicil"; a.onclick = () => setMenu(false);
  if (location.hash === "#/sicil") a.setAttribute("aria-current", "page");
  li.append(a); list.append(li);
}
function setMenu(open) {
  const d = $("drawer"), s = $("scrim"), btn = $("menuBtn");
  btn.setAttribute("aria-expanded", open);
  if (open) {
    d.hidden = s.hidden = false;
    requestAnimationFrame(() => { d.classList.add("on"); s.classList.add("on"); });
    const first = d.querySelector("li a"); if (first) first.focus();
  } else {
    d.classList.remove("on"); s.classList.remove("on");
    setTimeout(() => { if (!d.classList.contains("on")) d.hidden = s.hidden = true; }, 230);
  }
}
(function setupMenu() {
  if (!$("menuBtn")) return;
  menuText();
  $("menuBtn").onclick = () => setMenu($("drawer").hidden);
  $("drawerClose").onclick = () => { setMenu(false); $("menuBtn").focus(); };
  $("scrim").onclick = () => setMenu(false);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("drawer").hidden) { setMenu(false); $("menuBtn").focus(); } });
})();

// ---------------------------------------------------------------- O harfi geçişi
// İleri: logodaki O küçülüp ekranın ortasına gelir, sonra yuvarlak kalarak büyür; açılan sayfa O'nun
// deliğinden görünür ve delik ekranı tamamen kaplayınca O kaybolur.
// Geri: O büyük hâlinden küçülerek ortaya, oradan logodaki yerine döner; ardından önceki sayfa açılır.
const O_PATH = "M204 128C183 124 164 108 156 89C147 65 153 37 171 19C206 -16 264 -1 279 46C282 56 282 73 280 82C270 115 236 136 204 128ZM232 98C261 85 261 45 232 31C224 27 210 27 201 31C178 42 173 73 191 91C202 102 218 105 232 98Z";
const O_HOLE = { cx: 64.9, cy: 64.9, r: 36.8 };  // deliğin merkezi ve yarıçapı (130 birimlik kutuda)
let OZ_BUSY = false;
const reduceMotion = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
const mtx = (m) => `matrix(${m.s}, 0, 0, ${m.s}, ${m.tx}, ${m.ty})`;
function oKeys() {
  const logo = document.querySelector(".logobar .logo");
  const L = logo.getBoundingClientRect(), s0 = L.height / 130, w = innerWidth, h = innerHeight;
  const at = (s) => ({ s, tx: w / 2 - O_HOLE.cx * s, ty: h / 2 - O_HOLE.cy * s });  // delik ekranın ortasında
  const R = Math.hypot(w, h) / 2 + 6;  // deliğin ekranın tamamını kaplaması için gereken yarıçap
  return { k0: { s: s0, tx: L.left + (152 / 1054) * L.width, ty: L.top }, k1: at(s0 * 0.72), k2: at(R / O_HOLE.r), R, w, h };
}
function oMake() {
  const o = el("div", "ozoom");
  o.innerHTML = '<svg viewBox="152 0 130 130" aria-hidden="true"><path fill="currentColor" d="' + O_PATH + '"/></svg>';
  document.body.append(o);
  return o;
}
// Sekme arka plandayken tarayıcı kare çizmez: rAF ve animasyon sonu hiç gelmeyebilir; zamanlayıcı yedeği ile beklenir
const twoFrames = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
const waitAnim = (anim) => Promise.race([anim.finished, new Promise((r) => setTimeout(r, (anim.effect.getTiming().duration || 0) + 60))]).catch(() => {});
function viewCircle(view, w, h) {
  const V = view.getBoundingClientRect(), cx = w / 2 - V.left, cy = h / 2 - V.top;
  return (r) => `circle(${r}px at ${cx}px ${cy}px)`;
}
async function oZoom(href) {
  if (OZ_BUSY) return;
  if (reduceMotion() || !document.querySelector(".logobar .logo") || !Element.prototype.animate) { location.hash = href; return; }
  OZ_BUSY = true;
  const view = $("view"), foot = document.querySelector("footer");
  const K = oKeys(), o = oMake();
  // 1) küçülüp ortaya gel (eski içerik söner)
  const fadeFoot = foot && foot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: "ease-in", fill: "forwards" });
  view.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: "ease-in", fill: "forwards" });
  await waitAnim(o.animate([{ transform: mtx(K.k0) }, { transform: mtx(K.k1) }],
    { duration: 340, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" }));
  // 2) yeni sayfa açılır, yalnızca O'nun deliğinden görünür; O yuvarlak kalarak büyür
  OZ_BUSY = "nav";
  location.hash = href;
  await twoFrames();
  view.getAnimations().forEach((a) => a.cancel());
  const circ = viewCircle(view, K.w, K.h);
  const opts = { duration: 640, easing: "cubic-bezier(.7, 0, .2, 1)", fill: "forwards" };
  const clip = view.animate([{ clipPath: circ(O_HOLE.r * K.k1.s) }, { clipPath: circ(K.R) }], opts);
  // büyürken giderek saydamlaşır: kenarlarda halka kalmadan "büyüyüp yok olur"
  await waitAnim(o.animate([{ transform: mtx(K.k1), opacity: 1 }, { opacity: 1, offset: 0.35 }, { transform: mtx(K.k2), opacity: 0 }], opts));
  clip.cancel();
  if (fadeFoot) fadeFoot.cancel();
  o.remove();
  OZ_BUSY = false;
}
async function oUnzoom(go, already) {
  if (OZ_BUSY) return;
  const home = !already && (location.hash || "#/") === "#/";
  if (home || reduceMotion() || !document.querySelector(".logobar .logo") || !Element.prototype.animate) { go(); return; }
  OZ_BUSY = true;
  const view = $("view"), foot = document.querySelector("footer");
  const K = oKeys(), o = oMake();
  const circ = viewCircle(view, K.w, K.h);
  // 1) büyük O küçülerek ortaya gelir; sayfa onun deliğiyle birlikte daralır
  const fadeFoot = foot && foot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: "ease-out", fill: "forwards" });
  const opts = { duration: 560, easing: "cubic-bezier(.6, 0, .3, 1)", fill: "forwards" };
  const clip = view.animate([{ clipPath: circ(K.R) }, { clipPath: circ(O_HOLE.r * K.k1.s) }], opts);
  await waitAnim(o.animate([{ transform: mtx(K.k2), opacity: 0 }, { opacity: 1, offset: 0.65 }, { transform: mtx(K.k1), opacity: 1 }], opts));
  // 2) O logodaki yerine döner
  view.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: "ease-out", fill: "forwards" });
  await waitAnim(o.animate([{ transform: mtx(K.k1) }, { transform: mtx(K.k0) }],
    { duration: 360, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" }));
  // 3) önceki sayfa
  OZ_BUSY = "nav";
  go();
  await twoFrames();
  clip.cancel();
  view.getAnimations().forEach((a) => a.cancel());
  view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
  if (fadeFoot) fadeFoot.cancel();
  o.remove();
  OZ_BUSY = false;
}
(function setupOZoom() {
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const back = e.target.closest && e.target.closest("#view a.back");
    if (back) { e.preventDefault(); oUnzoom(() => { location.hash = back.getAttribute("href") || "#/"; }); return; }
    const a = e.target.closest && e.target.closest("a[href^='#/a/'], a[href^='#/s/'], a[href^='#/m/'], a[href='#/sicil']");
    if (!a || !(a.closest("#view") || a.closest("#drawer"))) return;
    const href = a.getAttribute("href");
    if (href === location.hash) return;
    e.preventDefault();
    if (a.closest("#drawer")) setMenu(false);
    oZoom(href);
  });
  // Tarayıcının/telefonun geri tuşu: adres değişir değişmez yeni sayfa çizilmez; önce O küçülüp logoya döner
  window.interceptRoute = (h) => {
    if (OZ_BUSY || reduceMotion()) return false;
    h = h || "#/";
    const n = NAV.length, from = NAV[n - 1];
    if (n < 2 || NAV[n - 2] !== h || from === "#/" || from === h) return false;
    NAV.pop(); NAV_BACK = true;
    oUnzoom(() => route(), true);
    return true;
  };
  // Üstteki ← Geri: önce O küçülüp logoya döner, sonra önceki sayfaya gidilir
  document.addEventListener("click", (e) => {
    const b = $("backBtn");
    if (!b || !b.contains(e.target) || typeof b.onclick !== "function") return;
    e.stopPropagation(); e.preventDefault();
    oUnzoom(() => b.onclick());
  }, true);
})();

// ---------------------------------------------------------------- canlı fiyatlar
// Sayfa yenilenmez; ekrandaki fiyat ve günlük değişimler yerinde güncellenir.
// Kripto: 2 sn'de bir Binance (istek kullanıcının kendi tarayıcısından gider, kotası bize yük olmaz).
// Diğerleri: dakikada bir, yalnızca ekranda görünenler (Cloudflare köprüsü; ücretsiz kota korunur).
// Saatlik analiz yenilendiyse 5 dk'da bir kontrol edilip sessizce yeniden çizilir. Sekme gizliyken durur.
function markLive(node, a, kind) {
  if (!node || !a || a.price == null || a.change_pct == null) return;
  node.dataset.live = String(a.symbol).toUpperCase();
  node.dataset.kind = kind;
  node.dataset.grp = a.group || "";
  node.dataset.ref = a.price / (1 + a.change_pct / 100);  // dünkü kapanış
  const p = LIVE_PX[node.dataset.live];
  if (p != null) paintLive(node, p, null);
}
const LIVE_PX = {}, BAD_PAIRS = new Set();
function binancePair(sym) {
  if (!/-USD$/.test(sym)) return null;
  const base = sym.replace(/-USD$/, "").replace(/\d+$/, "");
  return /^[A-Z0-9]{2,15}$/.test(base) ? base + "USDT" : null;
}
function paintLive(n, price, old) {
  const ref = +n.dataset.ref, chg = ref ? Math.round(10000 * (price / ref - 1)) / 100 : null;
  const chgEl = n.dataset.kind === "price" ? n.querySelector(".num") : n;
  if (n.dataset.kind === "price" && n.firstChild && n.firstChild.nodeType === 3) n.firstChild.nodeValue = money(price, n.dataset.live, n.dataset.grp) + " ";
  if (chgEl && chg != null) { chgEl.textContent = pct(chg); chgEl.className = "num " + (chg > 0 ? "up" : chg < 0 ? "down" : "muted"); }
  if (old != null && old !== price) {
    n.classList.remove("tick-up", "tick-down");
    void n.offsetWidth;  // aynı sınıf tekrar eklenince animasyon yeniden başlasın
    n.classList.add(price > old ? "tick-up" : "tick-down");
  }
}
function applyLive(sym, price) {
  if (!(price > 0)) return;
  const old = LIVE_PX[sym]; LIVE_PX[sym] = price;
  document.querySelectorAll("[data-live]").forEach((n) => { if (n.dataset.live === sym) paintLive(n, price, old); });
  checkAlerts(sym, price);
  if (typeof chartLive === "function") chartLive(sym, price);
}
const liveSyms = (filter) => [...new Set([...document.querySelectorAll("[data-live]")].filter(filter).map((n) => n.dataset.live))];
const inView = (n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
const BN = "https://data-api.binance.vision/api/v3/ticker/price";
async function pollCrypto() {
  const pairs = {};
  liveSyms(() => true).forEach((s) => { const p = binancePair(s); if (p && !BAD_PAIRS.has(p)) pairs[p] = s; });
  const list = Object.keys(pairs);
  if (!list.length) return;
  const r = await fetch(BN + "?symbols=" + encodeURIComponent(JSON.stringify(list)));
  if (r.status === 400) {  // listede Binance'te olmayan bir çift var: bulup bir daha sorma
    for (const p of list) { const q = await fetch(BN + "?symbol=" + p); if (q.status === 400) BAD_PAIRS.add(p); }
    return;
  }
  if (!r.ok) return;
  (await r.json()).forEach((x) => applyLive(pairs[x.symbol], +x.price));
}
async function pollOthers() {
  if (!Analiz.hasBridge || !Analiz.hasBridge() || !Analiz.quote) return;
  const syms = liveSyms((n) => !binancePair(n.dataset.live) && inView(n)).slice(0, 20);
  for (let i = 0; i < syms.length; i += 3) {
    await Promise.all(syms.slice(i, i + 3).map(async (s) => { try { applyLive(s, await Analiz.quote(s)); } catch (e) { /* sonraki turda tekrar */ } }));
  }
}
async function pollData() {
  const l = await fetch("data/latest.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
  if (!l || !LATEST || l.generated_at === LATEST.generated_at) return;
  watchSignalChanges(l);
  LATEST = l;
  const h = location.hash || "#/";
  if ((h === "#/" || h.startsWith("#/m/")) && !OZ_BUSY && !document.querySelector("dialog[open]")) {
    const y = scrollY; route(); scrollTo(0, y);
  }
}
function every(ms, fn, always) {
  let busy = false;
  setInterval(async () => {
    if (busy || (!always && document.visibilityState !== "visible")) return;
    busy = true;
    try { await fn(); } catch (e) { /* ağ hatası: sonraki turda tekrar */ }
    busy = false;
  }, ms);
}
every(2000, pollCrypto);
every(60000, pollOthers);
every(300000, pollData, true);  // izleme listesi sinyal bildirimleri sekme arka plandayken de çalışsın
setTimeout(() => { if (document.visibilityState === "visible") pollOthers().catch(() => {}); }, 4000);

// ---------------------------------------------------------------- açılır-kapanır bölümler yumuşak açılsın
// Sitedeki tüm <details> öğeleri (ör. "Model ne kadar isabetli?") yükseklik + saydamlık geçişiyle açılıp kapanır.
document.addEventListener("click", (e) => {
  const sum = e.target.closest && e.target.closest("summary");
  const d = sum && sum.parentElement;
  if (!d || d.tagName !== "DETAILS" || sum !== d.querySelector(":scope > summary") || reduceMotion() || !d.animate) return;
  e.preventDefault();
  if (d.dataset.anim) return;
  d.dataset.anim = "1";
  const opening = !d.open;
  const from = d.offsetHeight;
  if (opening) d.open = true;
  else { d.open = false; }
  const to = d.offsetHeight;
  if (!opening) d.open = true;  // kapanış bitene kadar içerik görünür kalsın
  d.style.overflow = "hidden";
  const kids = [...d.children].filter((c) => c !== sum);
  kids.forEach((c) => c.animate([{ opacity: opening ? 0 : 1 }, { opacity: opening ? 1 : 0 }], { duration: 300, easing: "ease", fill: "forwards" }));
  const a = d.animate([{ height: from + "px" }, { height: to + "px" }], { duration: 340, easing: "cubic-bezier(.4, 0, .2, 1)" });
  let fin = false;
  const end = () => {
    if (fin) return; fin = true;
    if (!opening) d.open = false;
    d.style.overflow = "";
    kids.forEach((c) => c.getAnimations().forEach((x) => x.cancel()));
    delete d.dataset.anim;
  };
  a.onfinish = end; setTimeout(end, 420);
});

// ---------------------------------------------------------------- izleme listesi uyarıları
// 🔔 ile fiyat hedefi konur; hedef geçilince bildirim (izin verildiyse) ve sayfada kısa uyarı gösterilir.
// İzlenen bir varlığın sinyali değişince de haber verilir. Site açıkken (arka planda bile) çalışır.
// Uyarılar varlığın kendi para biriminde tutulur (kur oynasa da hedef değişmesin)
function nativeMoney(v, sym) { const c = nativeCcy(sym, null); return (c ? CCY_SYM[c] : "") + fmtP(v); }
function curPrice(sym) {
  if (LIVE_PX[sym] != null) return LIVE_PX[sym];
  const k = knownSummary(sym);
  if (k) return k.price;
  return LIVEC[sym] && LIVEC[sym].a ? LIVEC[sym].a.price : null;
}
function setWatchItem(key, patch) {
  const w = getWatch(), it = w.find((x) => x.s === key);
  if (!it) return;
  Object.assign(it, patch);
  if (patch.alert === null) delete it.alert;
  setWatch(w);
}
function refreshWatchPanel() { const p = $("mywatch"); if (p) p.replaceWith(myWatchPanel()); }
function toast(msg) {
  let box = $("toasts");
  if (!box) { box = el("div", "toasts"); box.id = "toasts"; box.setAttribute("aria-live", "polite"); document.body.append(box); }
  const tt = el("div", "toast", msg);
  box.append(tt);
  if (tt.animate) tt.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "ease-out" });
  setTimeout(() => {
    if (!tt.animate) return tt.remove();
    tt.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: "forwards" }).onfinish = () => tt.remove();
    setTimeout(() => tt.remove(), 450);
  }, 7000);
}
function notify(body) {
  toast(body);
  try { if ("Notification" in window && Notification.permission === "granted") new Notification("Worthvvhile", { body, icon: "icon-192.png", tag: body }); } catch (e) { /* bazı tarayıcılar yalnızca service worker üzerinden izin verir */ }
}
async function askNotify() {
  if (!("Notification" in window)) return false;
  if (Notification.permission !== "default") return Notification.permission === "granted";
  try { return (await Notification.requestPermission()) === "granted"; } catch (e) { return false; }
}
// Zil simgesi (vektör): boşken çizgi, uyarı kuruluyken dolu
const BELL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5a6 6 0 0 1 12 0c0 5.2 1.6 7.3 2.4 8H3.6c.8-.7 2.4-2.8 2.4-8Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/></svg>';
function bellButton(it) {
  const on = !!it.alert;
  const b = el("button", "wb" + (on ? " on" : "")); b.type = "button";
  b.innerHTML = BELL_SVG;
  b.title = on ? t("alert_on", { target: nativeMoney(it.alert.t, it.s) }) : t("alert_set");
  b.setAttribute("aria-label", b.title + ": " + it.n);
  b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); openAlert(it); };
  return b;
}
function openAlert(it) {
  const d = el("dialog", "guide-dlg");
  const x = el("button", "btn x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("menu_close")); x.onclick = () => closeDialog(d);
  const cur = curPrice(it.s);
  const form = el("form", "alert-form");
  const inp = el("input"); inp.type = "number"; inp.step = "any"; inp.min = "0"; inp.required = true; inp.inputMode = "decimal";
  inp.value = it.alert ? it.alert.t : cur != null ? cur : "";
  inp.setAttribute("aria-label", t("alert_target"));
  const save = el("button", "btn primary", t("alert_save")); save.type = "submit";
  const row = el("div", "alert-row"); row.append(inp, save);
  form.append(el("p", "muted", t("alert_prompt", { price: cur != null ? nativeMoney(cur, it.s) : "–" })), row);
  if (it.alert) {
    const clr = el("button", "linkbtn", t("alert_clear")); clr.type = "button";
    clr.onclick = () => { setWatchItem(it.s, { alert: null }); closeDialog(d); refreshWatchPanel(); };
    form.append(clr);
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const target = parseFloat(String(inp.value).replace(",", "."));
    if (!(target > 0)) return;
    const now = curPrice(it.s);
    setWatchItem(it.s, { alert: { t: target, d: now != null && target < now ? -1 : 1 } });
    closeDialog(d); refreshWatchPanel();
    if (!(await askNotify())) toast(t("alert_denied"));
  };
  d.append(x, el("h2", "", t("alert_set") + " · " + String(it.n || it.s).replace(/[\s,.;:-]+$/, "")), form);
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });
  d.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(d); });
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  if (d.animate) d.animate([{ opacity: 0, transform: "translateY(10px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2, .8, .2, 1)" });
  setTimeout(() => inp.select(), 50);
}
function checkAlerts(sym, price) {
  const w = getWatch();
  let hit = false;
  for (const it of w) {
    if (it.s !== sym || !it.alert) continue;
    const a = it.alert;
    if ((a.d > 0 && price >= a.t) || (a.d < 0 && price <= a.t)) {
      notify(t("alert_hit", { name: String(it.n || it.s).replace(/[\s,.;:-]+$/, ""), price: nativeMoney(price, it.s), target: nativeMoney(a.t, it.s) }));
      delete it.alert; hit = true;
    }
  }
  if (hit) { setWatch(w); refreshWatchPanel(); }
}
function findSummary(l, sym) {
  const all = Object.values(l.sections || {}).flat().concat(...Object.values(l.more || {}));
  return all.find((a) => a.symbol === sym) || null;
}
function watchSignalChanges(next) {
  for (const it of getWatch()) {
    const a = knownSummary(it.s), b = findSummary(next, it.s);
    if (a && b && a.signal !== b.signal) {
      notify(t("sig_changed", { name: String(it.n || it.s).replace(/[\s,.;:-]+$/, ""), from: t("sig_" + a.signal), to: t("sig_" + b.signal) }));
    }
  }
}
// Hedefi olan varlıklar sekme arka plandayken de dakikada bir kontrol edilir
async function pollAlerts() {
  const syms = getWatch().filter((it) => it.alert).map((it) => it.s);
  if (!syms.length) return;
  const pairs = {};
  syms.forEach((s) => { const p = binancePair(s); if (p && !BAD_PAIRS.has(p)) pairs[p] = s; });
  if (Object.keys(pairs).length) {
    const r = await fetch(BN + "?symbols=" + encodeURIComponent(JSON.stringify(Object.keys(pairs))));
    if (r.ok) (await r.json()).forEach((x) => applyLive(pairs[x.symbol], +x.price));
  }
  for (const s of syms.filter((s) => !binancePair(s))) { try { applyLive(s, await Analiz.quote(s)); } catch (e) { /* sonra */ } }
}
every(60000, pollAlerts, true);

// ---------------------------------------------------------------- para birimi seçimi (sağ üst)
(function setupCurrency() {
  const sel = $("ccy");
  if (!sel) return;
  Object.keys(CCY_SYM).forEach((c) => { const o = el("option", "", CCY_SYM[c].trim() + " " + c); o.value = c; sel.append(o); });
  sel.value = CCY;
  sel.setAttribute("aria-label", t("currency")); sel.title = t("currency");
  sel.onchange = () => {
    CCY = sel.value; store.set("ccy", CCY);
    const y = scrollY; renderAll(); scrollTo(0, y);
  };
})();

// ---------------------------------------------------------------- slot kaydırma (ana sayfa ve pazar sayfaları)
// İçerik, ekranın ortasındaki yatay bir silindirin üzerindeymiş gibi hafifçe kıvrılır: ortadan uzaklaşan
// bölüm biraz yatar, küçülür ve soluklaşır; ortadaki bölüm tam boyda kalır ve hafif bir gölgeyle öne çıkar.
const SLOT = { on: false, items: [], raf: 0, focus: [] };
function slotPage() { const h = location.hash || "#/"; return h === "#/" || h === "#" || h.startsWith("#/m/"); }
function slotCollect() {
  const v = $("view"), out = [];
  for (const c of v.children) {
    if (c.classList.contains("cards")) out.push(...c.children);
    else if (c.id !== "loading") out.push(c);
  }
  return out;
}
function slotClear() {
  const v = $("view");
  v.classList.remove("slotting");
  v.querySelectorAll(".slot").forEach((e) => { e.classList.remove("slot", "slot-focus"); e.style.removeProperty("--rx"); e.style.removeProperty("--sc"); e.style.removeProperty("--op"); });
  SLOT.items = []; SLOT.focus = [];
}
function slotFrame() {
  SLOT.raf = 0;
  if (!SLOT.on) return;
  const vh = innerHeight, mid = vh / 2, span = vh * 0.75, rows = [];
  let bestC = null, bestD = vh * 0.35;
  for (const e of SLOT.items) {
    const r = e.getBoundingClientRect();
    if (r.bottom < -vh * 0.5 || r.top > vh * 1.5) { rows.push(null); continue; }
    const c = (r.top + r.bottom) / 2, k = Math.min(1, vh / Math.max(1, r.height));
    // Uzun bölümlerde (ör. ekrandan yüksek paneller) merkez yerine görünen kısmın ortası kullanılır
    const vis = r.height > vh ? (Math.max(r.top, 0) + Math.min(r.bottom, vh)) / 2 : c;
    const d = Math.max(-1, Math.min(1, (vis - mid) / span)), a = Math.abs(d);
    const ease = a * a * (3 - 2 * a);  // ortada yumuşak, kenarlara doğru belirgin
    const ok = r.height < vh * 0.9;
    rows.push([e, (-d * 9 * k).toFixed(2) + "deg", (1 - 0.045 * ease).toFixed(4), (1 - 0.3 * ease).toFixed(3), vis, ok]);
    const dc = Math.abs(vis - mid);
    if (dc < bestD && ok) { bestD = dc; bestC = vis; }
  }
  for (const w of rows) {
    if (!w) continue;
    w[0].style.setProperty("--rx", w[1]); w[0].style.setProperty("--sc", w[2]); w[0].style.setProperty("--op", w[3]);
  }
  // Ortadaki satırın tamamı (yan yana kartlar) birlikte öne çıkar
  const next = bestC == null ? [] : rows.filter((w) => w && w[5] && Math.abs(w[4] - bestC) < 8).map((w) => w[0]);
  SLOT.focus.forEach((e) => { if (!next.includes(e)) e.classList.remove("slot-focus"); });
  next.forEach((e) => e.classList.add("slot-focus"));
  SLOT.focus = next;
}
function slotKick() { if (SLOT.on && !SLOT.raf) SLOT.raf = requestAnimationFrame(slotFrame); }
function slotSync() {
  const want = slotPage() && !reduceMotion() && !!$("view");
  if (!want) { if (SLOT.on) { SLOT.on = false; slotClear(); } return; }
  SLOT.on = true;
  const v = $("view");
  SLOT.items.forEach((e) => { if (!v.contains(e)) e.classList.remove("slot", "slot-focus"); });
  SLOT.items = slotCollect();
  SLOT.items.forEach((e) => e.classList.add("slot"));
  SLOT.focus = SLOT.focus.filter((e) => v.contains(e));
  v.classList.add("slotting");
  slotKick();
}
(function setupSlot() {
  const v = $("view");
  if (!v) return;
  addEventListener("scroll", slotKick, { passive: true });
  addEventListener("resize", slotKick);
  addEventListener("hashchange", () => setTimeout(slotSync, 0));
  new MutationObserver(() => slotSync()).observe(v, { childList: true, subtree: false });
  if (window.ResizeObserver) new ResizeObserver(slotKick).observe(v);
  if (window.matchMedia) matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", slotSync);
  slotSync();
})();

// ---------------------------------------------------------------- ayarlar menüsü (sağ üst dişli)
(function setupSettings() {
  const btn = $("setBtn"), pop = $("setPop");
  if (!btn || !pop) return;
  let timer = 0;
  const isOpen = () => btn.getAttribute("aria-expanded") === "true";
  function show(on) {
    if (on === isOpen()) return;
    btn.setAttribute("aria-expanded", on);
    clearTimeout(timer);
    if (on) { pop.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => pop.classList.add("open"))); }
    else { pop.classList.remove("open"); timer = setTimeout(() => { if (!isOpen()) pop.hidden = true; }, reduceMotion() ? 0 : 230); }
  }
  btn.addEventListener("click", (e) => { e.stopPropagation(); show(!isOpen()); });
  document.addEventListener("click", (e) => { if (isOpen() && !pop.contains(e.target) && !btn.contains(e.target)) show(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) { show(false); btn.focus(); } });
  addEventListener("hashchange", () => show(false));
})();
