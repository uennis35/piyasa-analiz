/* Kişisel izleme listesi, ada göre arama (yazarken öneriler) ve geri tuşu. app.js'ten sonra yüklenir. */
"use strict";

// ---------------------------------------------------------------- yardımcılar
const TR_MAP = { ı: "i", İ: "i", ş: "s", Ş: "s", ğ: "g", Ğ: "g", ü: "u", Ü: "u", ö: "o", Ö: "o", ç: "c", Ç: "c" };
function normText(s) {
  return String(s || "").replace(/[ıİşŞğĞüÜöÖçÇ]/g, (c) => TR_MAP[c]).normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}
const bareSym = (s) => String(s).toUpperCase().replace(/-USD$|\.IS$|\.TF$|\.(DE|MI|AS|PA)$|=X$|=F$/, "").replace(/^\^/, "");
const isFundSym = (s) => /\.TF$/i.test(String(s || ""));  // TEFAS fonu: KOD.TF
const fundCode = (s) => String(s).toUpperCase().replace(/\.TF$/, "");
const dispSym = (s) => (isFundSym(s) ? fundCode(s) : s);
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
const KIND_LABEL = { s: "g_stock", e: "g_etf", c: "g_crypto", b: "BIST", i: "g_index", f: "g_commodity", x: "g_fx", t: "g_fund", m: "g_fund" };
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
  // TEFAS fonları ayrı gelir (köprü üzerinden); gelince rehbere eklenir ve açık öneri listesi yenilenir
  loadFunds().then((F) => {
    if (!F || !DIR || DIR.some((x) => x.k === "t")) return;
    const add = () => { for (const f of F.by.values()) DIR.push(dirItem([f[0] + ".TF", fundTitle(f[1]), "t", 5000])); };
    (DIR_LOADING || Promise.resolve()).then(() => { if (!DIR.some((x) => x.k === "t")) add(); if (document.activeElement === $("q")) renderSuggest(); });
  });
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
function hideSuggest() { const ul = $("suggest"); if (ul) { ul.hidden = true; ul.replaceChildren(); } SUG = []; SUG_I = -1; $("q").setAttribute("aria-expanded", "false"); }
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
    li.append(nmw, el("span", "muted", dispSym(it.s) + (k ? " · " + (k.startsWith("g_") ? t(k) : k) : "")));
    li.addEventListener("mousedown", (e) => { e.preventDefault(); openItem(it); });
    ul.append(li);
  });
  ul.hidden = false;
  $("q").setAttribute("aria-expanded", "true");
}
(function setupSearch() {
  const q = $("q");
  q.setAttribute("role", "combobox");
  q.setAttribute("aria-controls", "suggest");
  q.setAttribute("aria-expanded", "false");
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
  if (isFundSym(sym)) return renderFund(fundCode(sym));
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
function setWatch(w) { store.set(WKEY, JSON.stringify(w)); if (typeof syncSwAlerts === "function") syncSwAlerts(); }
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
    b.replaceChildren(ico(on ? "star" : "star-o"));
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
    sideWatch();
  };
  paint();
  return b;
}
function myWatchPanel() {
  const w = getWatch();
  setTimeout(sideWatch, 0);
  const p = el("section", "panel"), head = el("div", "panel-head");
  p.id = "mywatch";
  head.append(el("h2", "", t("sec_mywatch")));
  p.append(head);
  if (!w.length) { p.append(el("p", "muted", iconText(t("watch_empty")))); return p; }
  const cards = el("div", "cards");
  for (const it of w) {
    const known = knownSummary(it.s);
    const wrap = el("div", "wcard");
    const x = el("button", "wx", ico("x")); x.type = "button"; x.title = t("watch_remove"); x.setAttribute("aria-label", t("watch_remove") + ": " + it.n);
    x.onclick = (e) => { e.preventDefault(); toggleWatch(it.s, it.n); wrap.remove(); if (!getWatch().length) renderHome(); };
    if (isFundSym(it.s)) { wrap.append(fundCard(it), x); cards.append(wrap); continue; }
    const bell = bellButton(it);
    if (known) { wrap.append(card(known), bell, x); cards.append(wrap); continue; }
    const c = el("a", "card"); c.href = "#/s/" + encodeURIComponent(it.s);
    const top = el("div", "top"); top.append(el("strong", "", String(it.n || it.s).replace(/[\s,.;:-]+$/, "")));
    const price = el("div", "price num", "…"), info = el("div", "minis muted", t("loading_live"));
    c.append(top, el("div", "muted", it.s), price, info);
    wrap.append(c, bell, x); cards.append(wrap);
    queueLive(it.s, (a) => {
      top.append(pill(a.view || a.signal));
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
  if (b) { b.hidden = h === "#/" || h === ""; b.replaceChildren(ico("back"), el("span", "bl", " " + t("back_btn"))); b.title = t("back_btn"); }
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
  // Ana sayfa en üstte (geniş ekranda menü kalıcı kenar çubuğu olduğu için her zaman görünür)
  {
    const lh = el("li", "home"), ah = el("a", "", t("nav_home"));
    ah.href = "#/"; ah.onclick = () => setMenu(false);
    if ((location.hash || "#/") === "#/") ah.setAttribute("aria-current", "page");
    lh.append(ah); list.append(lh);
  }
  for (const sec of ["crypto", "us", "bist", "commodities", "fx"]) {
    const li = el("li"), a = el("a", "", t("sec_" + sec));
    a.href = "#/m/" + sec; a.onclick = () => setMenu(false);
    if (location.hash === "#/m/" + sec) a.setAttribute("aria-current", "page");
    li.append(a); list.append(li);
  }
  for (const [h, k] of [["#/fonlar", "nav_funds"], ["#/etf", "nav_etfs"]]) {
    const li = el("li"), a = el("a", "", t(k));
    a.href = h; a.onclick = () => setMenu(false);
    if (location.hash === h) a.setAttribute("aria-current", "page");
    li.append(a); list.append(li);
  }
  const li = el("li", "sep"), a = el("a", "", t("track_title"));
  a.href = "#/sicil"; a.onclick = () => setMenu(false);
  if (location.hash === "#/sicil") a.setAttribute("aria-current", "page");
  li.append(a); list.append(li);
  const li2 = el("li"), a2 = el("a", "", t("pf_title"));
  a2.href = "#/portfoy"; a2.onclick = () => setMenu(false);
  if (location.hash === "#/portfoy") a2.setAttribute("aria-current", "page");
  li2.append(a2); list.append(li2);
  for (const [h, k] of [["#/tarayici", "nav_screener"], ["#/takvim", "nav_calendar"], ["#/arastirma", "nav_research"]]) {
    const lx = el("li"), ax = el("a", "", t(k));
    ax.href = h; ax.onclick = () => setMenu(false);
    if (location.hash === h) ax.setAttribute("aria-current", "page");
    lx.append(ax); list.append(lx);
  }
  sideWatch();
}
// Kenar çubuğundaki izleme listesi (geniş ekranda menünün altında; dar ekranda çekmecede)
function sideWatch() {
  const d = $("drawer");
  if (!d) return;
  let box = $("sideWatch");
  if (!box) { box = el("div", "side-watch"); box.id = "sideWatch"; d.append(box); }
  const w = getWatch();
  box.replaceChildren(el("h3", "", t("sec_mywatch")));
  if (!w.length) { box.append(el("p", "muted", iconText(t("watch_empty_short")))); return; }
  for (const it of w.slice(0, 12)) {
    const k = knownSummary(it.s), a = el("a");
    a.href = k && k.file ? "#/a/" + k.file : "#/s/" + encodeURIComponent(it.s);
    a.onclick = () => setMenu(false);
    a.append(el("span", "nm", String(it.n || it.s).replace(/[\s,.;:-]+$/, "")));
    if (k && k.change_pct != null) { const c = chgSpan(k.change_pct); c.classList.add("num"); a.append(c); }
    box.append(a);
  }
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
    const a = e.target.closest && e.target.closest("a[href^='#/a/'], a[href^='#/s/'], a[href^='#/m/'], a[href='#/sicil'], a[href='#/portfoy'], a[href='#/tarayici'], a[href='#/takvim'], a[href='#/arastirma'], a[href='#/fonlar'], a[href='#/etf']");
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
  if (getPf().some((x) => x.s === sym)) pfRefresh();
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
function notify(body, url) {
  toast(body);
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const opts = { body, icon: "icon-192.png", badge: "icon-192.png", tag: body, data: { url: url || "./" } };
  // Telefonlarda bildirim yalnızca service worker üzerinden gösterilebilir
  const viaSw = navigator.serviceWorker && navigator.serviceWorker.ready ? navigator.serviceWorker.ready.then((r) => r.showNotification("Worthvvhile", opts)) : Promise.reject();
  viaSw.catch(() => { try { new Notification("Worthvvhile", opts); } catch (e) { /* desteklenmiyor */ } });
}
async function askNotify() {
  if (!("Notification" in window)) return false;
  if (Notification.permission !== "default") return Notification.permission === "granted";
  try { const ok = (await Notification.requestPermission()) === "granted"; if (ok && typeof registerBgAlerts === "function") registerBgAlerts(); return ok; } catch (e) { return false; }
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
  const x = el("button", "btn x", ico("x")); x.type = "button"; x.setAttribute("aria-label", t("menu_close")); x.onclick = () => closeDialog(d);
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
      notify(t("alert_hit", { name: String(it.n || it.s).replace(/[\s,.;:-]+$/, ""), price: nativeMoney(price, it.s), target: nativeMoney(a.t, it.s) }), "./#/s/" + encodeURIComponent(it.s));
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

// ---------------------------------------------------------------- portföy (yalnızca bu tarayıcıda saklanır)
// Kayıt: { s: sembol, n: ad, g: grup, q: miktar, c: ortalama alış (varlığın kendi para biriminde) }
// Eklenme günü (yerel, YYYY-MM-DD): bugün eklenen kalemin "bugün" değişimi giriş fiyatından hesaplanır
const pfToday = () => new Date().toLocaleDateString("sv");
function getPf() { try { const v = JSON.parse(store.get("pf")); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function setPf(v) { store.set("pf", JSON.stringify(v)); }
function pfItem(sym) { return getPf().find((x) => x.s === sym && !x.w) || null; }  // elle eklenen kalem (cüzdan kalemleri ayrı)
const pfKey = (it) => (it.w ? it.s + "@" + it.w : it.s);
function pfSummary(sym) { return (LATEST && findSummary(LATEST, sym)) || knownSummary(sym); }
function pfPrice(it) { const p = curPrice(it.s); return p != null ? p : null; }
const PF_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="3.5" y="7" width="17" height="12.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12.5h17" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
function pfButton(a) {
  const b = el("button", "btn pfbtn"); b.type = "button";
  const paint = () => { const it = pfItem(a.symbol); b.innerHTML = PF_ICON; b.append(" " + (it ? t("pf_in", { qty: nf(it.q, it.q < 1 ? 6 : 2) }) : t("pf_add"))); b.classList.toggle("on", !!it); };
  paint();
  b.onclick = () => openPfDialog({ s: a.symbol, n: a.name, g: a.group }, paint);
  return b;
}
function openPfDialog(a, after) {
  const it = pfItem(a.s), ccy = nativeCcy(a.s, a.g), sym = ccy ? CCY_SYM[ccy].trim() || ccy : "";
  const d = el("dialog", "guide-dlg");
  const x = el("button", "btn x", ico("x")); x.type = "button"; x.setAttribute("aria-label", t("menu_close")); x.onclick = () => closeDialog(d);
  const form = el("form", "pf-form");
  const field = (lab, val) => { const l = el("label", "pf-field"); const i = el("input"); i.type = "number"; i.step = "any"; i.min = "0"; i.required = true; i.inputMode = "decimal"; i.value = val; l.append(el("span", "muted", lab), i); return [l, i]; };
  const cur = curPrice(a.s);
  const [lq, iq] = field(t("pf_qty"), it ? it.q : "");
  const [lc, ic] = field(t("pf_cost", { ccy: sym || "–" }), it ? it.c : cur != null ? +cur.toPrecision(8) : "");
  const save = el("button", "btn primary", t("pf_save")); save.type = "submit";
  form.append(lq, lc);
  const row = el("div", "alert-row"); row.append(save);
  if (it) { const del = el("button", "linkbtn", t("pf_remove")); del.type = "button"; del.onclick = () => { setPf(getPf().filter((y) => y.s !== a.s || y.w)); closeDialog(d); after && after(); pfRefresh(); }; row.append(del); }
  form.append(row, el("p", "muted pf-note", t("pf_note")));
  form.onsubmit = (e) => {
    e.preventDefault();
    const q = parseFloat(String(iq.value).replace(",", ".")), c = parseFloat(String(ic.value).replace(",", "."));
    if (!(q > 0) || !(c > 0)) return;
    const list = getPf().filter((y) => y.s !== a.s || y.w);
    list.push({ s: a.s, n: a.n, g: a.g, q, c, d: it ? it.d : pfToday() });
    setPf(list); closeDialog(d); after && after(); pfRefresh();
    toast(t("pf_saved"));
  };
  d.append(x, el("h2", "", (it ? t("pf_edit") : t("pf_add")) + " · " + String(a.n || a.s).replace(/[\s,.;:-]+$/, "")), form);
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });
  d.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(d); });
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  if (d.animate && !reduceMotion()) d.animate([{ opacity: 0, transform: "translateY(10px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2, .8, .2, 1)" });
  setTimeout(() => iq.focus(), 50);
}
// Toplamlar seçili para biriminde; çevrilemeyen (ör. endeks puanı) kalemler toplama girmez
function pfTotals() {
  let val = 0, cost = 0, day = 0, ok = 0;
  const rows = getPf().map((it) => {
    const p = pfPrice(it), from = nativeCcy(it.s, it.g), sm = pfSummary(it.s);
    const v = p != null ? it.q * p : null, c = it.q * it.c;
    const cv = v != null ? convert(v, from) : null, cc = convert(c, from);
    // Bugün eklendiyse dünkü kapanıştan değil, giriş fiyatından (aksi halde maliyet ≈ değerken "bugün" büyük eksi görünür)
    const chg = p == null ? null : it.d && it.d === pfToday() ? v - c : sm && sm.change_pct != null ? v - v / (1 + sm.change_pct / 100) : null;
    if (cv != null && cc != null) { val += cv; cost += cc; ok++; if (chg != null) day += convert(chg, from) || 0; }
    return { it, p, v, c, from, sm, pl: v != null ? v - c : null, plp: v != null ? 100 * (v / c - 1) : null };
  });
  return { rows, val, cost, day, ok, pl: val - cost, plp: cost ? 100 * (val / cost - 1) : null };
}
const pfMoney = (v) => (CCY_SYM[CCY] || CCY + " ") + fmtP(v);
const plClass = (x) => "num " + (x > 0 ? "up" : x < 0 ? "down" : "muted");
const plText = (v, p) => (v > 0 ? "+" : v < 0 ? "−" : "") + pfMoney(Math.abs(v)) + (p != null ? " (" + pct(Math.round(p * 100) / 100) + ")" : "");
function pfStats(T) {
  const box = el("div", "pf-stats");
  const stat = (lab, val, cls) => { const d = el("div", "stat"); d.append(el("span", "muted", lab), el("b", cls || "num", val)); return d; };
  box.append(stat(t("pf_value"), pfMoney(T.val)), stat(t("pf_invested"), pfMoney(T.cost)),
    stat(t("pf_pl"), plText(T.pl, T.plp), plClass(T.pl)), stat(t("pf_today"), plText(T.day, null), plClass(T.day)));
  box.lastChild.title = t("pf_today_tip");
  return box;
}
function pfHomePanel() {
  if (!getPf().length) return null;
  const p = el("section", "panel pf-home"); p.id = "pfHome";
  const head = el("div", "panel-head"), a = el("a", "muted", t("pf_open")); a.href = "#/portfoy";
  head.append(el("h2", "", t("pf_title")), a);
  p.append(head, pfStats(pfTotals()));
  return p;
}
function renderPortfolio() {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const h = el("div", "sec market-head"); h.append(el("h2", "", t("pf_title"))); v.append(h);
  const T = pfTotals();
  if (!T.rows.length) { const p = el("section", "panel"); p.append(el("p", "", t("pf_empty"))); v.append(p); return; }
  const sp = el("section", "panel"); sp.id = "pfStats"; sp.append(pfStats(T)); v.append(sp);
  const lp = el("section", "panel"), tb = el("table", "pf-table"), hr = el("tr");
  ["pf_col_asset", "pf_col_qty", "pf_col_cost", "pf_col_price", "pf_col_value", "pf_col_pl", ""].forEach((k) => hr.append(el("th", "", k ? t(k) : "")));
  tb.append(hr);
  T.rows.forEach((r) => {
    const tr = el("tr"); tr.dataset.pf = pfKey(r.it);
    const nm = el("td", "pf-name"), a = el("a", "", r.it.n || r.it.s); a.href = "#/s/" + encodeURIComponent(r.it.s); nm.append(a, el("small", "muted", " " + r.it.s.replace(/-USD$/, "")));
    const price = el("td", "num");
    const ps = el("span", "", money(r.p, r.it.s, r.it.g));
    if (r.sm && typeof markLive === "function") { const live = el("span", "num"); live.textContent = money(r.p, r.it.s, r.it.g) + " "; ps.replaceChildren(live); markLive(live, r.sm, "price"); }
    price.append(ps);
    const ed = el("td"), eb = el("button", "btn ic-btn", ico("edit")); eb.type = "button"; eb.title = t("pf_edit"); eb.setAttribute("aria-label", t("pf_edit"));
    eb.onclick = () => openPfDialog(r.it, () => renderPortfolio()); ed.append(eb);
    tr.append(nm, el("td", "num", nf(r.it.q, r.it.q < 1 ? 6 : 2)), el("td", "num", money(r.it.c, r.it.s, r.it.g)), price,
      el("td", "num pf-v", r.v != null ? money(r.v, r.it.s, r.it.g) : "–"), el("td", "pf-pl " + plClass(r.pl), r.plp != null ? pct(Math.round(r.plp * 100) / 100) : "–"), ed);
    tb.append(tr);
  });
  const sc = el("div", "scroll"); sc.append(tb); lp.append(sc); v.append(lp);
  v.append(el("p", "muted pf-note", t("pf_note")));
}
// Canlı fiyat geldikçe toplamları ve satırları yenile (kare başına en fazla bir kez)
let PF_RAF = 0;
function pfRefresh() {
  if (PF_RAF) return;
  PF_RAF = requestAnimationFrame(() => {
    PF_RAF = 0;
    const T = pfTotals();
    const home = $("pfHome"); if (home) { const n = pfHomePanel(); if (n) home.replaceWith(n); else home.remove(); }
    const st = $("pfStats"); if (st) st.replaceChildren(pfStats(T));
    T.rows.forEach((r) => {
      const tr = document.querySelector(`tr[data-pf="${CSS.escape(pfKey(r.it))}"]`); if (!tr) return;
      const v = tr.querySelector(".pf-v"), pl = tr.querySelector(".pf-pl");
      if (v) v.textContent = r.v != null ? money(r.v, r.it.s, r.it.g) : "–";
      if (pl) { pl.textContent = r.plp != null ? pct(Math.round(r.plp * 100) / 100) : "–"; pl.className = "pf-pl " + plClass(r.pl); }
    });
    if (location.hash === "#/portfoy" && $("pfStats") === null && getPf().length) renderPortfolio();
    if (location.hash === "#/portfoy" && !getPf().length) renderPortfolio();
  });
}

// ---------------------------------------------------------------- uygulama: yükleme ve arka plan uyarıları
// Uyarı listesini service worker'ın okuyabileceği yere yaz (bildirim metni bu dilde, fiyat yeri {price})
async function syncSwAlerts() {
  if (!("caches" in window)) return;
  try {
    const alerts = getWatch().filter((it) => it.alert).map((it) => ({ s: it.s, t: it.alert.t, d: it.alert.d,
      msg: t("alert_hit", { name: String(it.n || it.s).replace(/[\s,.;:-]+$/, ""), price: (nativeCcy(it.s, null) ? CCY_SYM[nativeCcy(it.s, null)] : "") + "{price}", target: nativeMoney(it.alert.t, it.s) }) }));
    const c = await caches.open("pa-state");
    await c.put("state/alerts.json", new Response(JSON.stringify({ alerts, bridge: window.PIYASA_KOPRU || "" }), { headers: { "Content-Type": "application/json" } }));
  } catch (e) { /* özel modda önbellek olmayabilir */ }
}
// Uygulama kapalıyken tetiklenen uyarılar sayfa açılınca listeden düşülür
async function absorbFired() {
  if (!("caches" in window)) return;
  try {
    const c = await caches.open("pa-state"), r = await c.match("state/fired.json");
    if (!r) return;
    const fired = await r.json();
    if (Array.isArray(fired) && fired.length) {
      const w = getWatch();
      fired.forEach((f) => { const it = w.find((x) => x.s === f.s); if (it && it.alert && it.alert.t === f.t) delete it.alert; });
      store.set(WKEY, JSON.stringify(w));
      if (typeof refreshWatchPanel === "function") refreshWatchPanel();
    }
    await c.delete("state/fired.json");
  } catch (e) { /* yok */ }
}
async function registerBgAlerts() {
  try {
    if (!navigator.serviceWorker) return;
    const reg = await navigator.serviceWorker.ready;
    if (!reg.periodicSync) return;
    if (navigator.permissions) {
      const st = await navigator.permissions.query({ name: "periodic-background-sync" }).catch(() => null);
      if (st && st.state === "denied") return;
    }
    await reg.periodicSync.register("pa-alerts", { minInterval: 60 * 60 * 1000 });
  } catch (e) { /* tarayıcı desteklemiyor ya da uygulama yüklü değil */ }
}
const isStandalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let INSTALL_EVT = null;
function paintInstallRow() {
  const row = $("setInstall"); if (!row) return;
  const btn = $("installBtn"), hint = $("installHint");
  $("setInstallL").textContent = t("inst_app");
  if (isStandalone()) { row.hidden = false; btn.hidden = true; hint.hidden = false; hint.textContent = t("inst_done"); return; }
  if (INSTALL_EVT) { row.hidden = false; btn.hidden = false; btn.textContent = t("inst_btn"); hint.hidden = true; return; }
  if (isIOS()) { row.hidden = false; btn.hidden = true; hint.hidden = false; hint.textContent = t("inst_ios"); return; }
  row.hidden = true;
}
(function setupApp() {
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); INSTALL_EVT = e; paintInstallRow(); });
  addEventListener("appinstalled", () => { INSTALL_EVT = null; paintInstallRow(); toast(t("inst_done")); registerBgAlerts(); });
  const btn = $("installBtn");
  if (btn) btn.onclick = async () => {
    if (!INSTALL_EVT) return;
    INSTALL_EVT.prompt();
    try { await INSTALL_EVT.userChoice; } catch (e) { /* yok */ }
    INSTALL_EVT = null; paintInstallRow();
  };
  paintInstallRow();
  absorbFired().then(syncSwAlerts);
  if ("Notification" in window && Notification.permission === "granted") registerBgAlerts();
})();

// ---------------------------------------------------------------- telefon: sürüklenebilir menü balonu
// Telefonda ☰ düğmesi yerine ekranın kenarında duran bir balon. Her yöne sürüklenebilir; bırakılınca en yakın
// kenara (sağ, sol, üst, alt) yapışır, ekranın ortasında kalmaz. Dokununca menü seçenekleri balonun yanında
// küçük baloncuklar halinde açılır. Konum tarayıcıda hatırlanır.
const FAB = { el: null, menu: null, open: false, pos: null, size: 54, m: 14 };
const fabMode = () => !!(window.matchMedia && matchMedia("(hover: none) and (pointer: coarse) and (max-width: 900px)").matches);
function fabBounds() {
  const W = innerWidth, H = innerHeight, bar = $("logobar"), top = (bar ? bar.getBoundingClientRect().bottom : 0) + 8;
  return { W, H, minX: FAB.m, maxX: W - FAB.size - FAB.m, minY: Math.max(FAB.m, top), maxY: H - FAB.size - FAB.m - 6 };
}
// Konum kenar + o kenar boyunca oran olarak saklanır: ekran dönünce de doğru yerde kalır
function fabPlace(edge, r, animate) {
  const b = fabBounds(), cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let x, y;
  if (edge === "left" || edge === "right") { x = edge === "left" ? b.minX : b.maxX; y = b.minY + cl(r, 0, 1) * (b.maxY - b.minY); }
  else { y = edge === "top" ? b.minY : b.maxY; x = b.minX + cl(r, 0, 1) * (b.maxX - b.minX); }
  FAB.pos = { edge, r, x, y };
  const el = FAB.el;
  el.classList.toggle("snap", !!animate);
  el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  el.dataset.edge = edge;
}
// Balon gibi esneme: bırakınca ya da dokununca zar bir an sünüp yerine oturur
function fabJelly(kind) {
  const sk = FAB.el && FAB.el.querySelector(".fab-skin");
  if (!sk || !sk.animate || reduceMotion()) return;
  const side = FAB.pos && (FAB.pos.edge === "left" || FAB.pos.edge === "right");
  const k = kind === "tap" ? [[0.93, 0.93], [1.05, 1.05], [0.99, 0.99]] : side ? [[0.88, 1.1], [1.06, 0.95], [0.98, 1.02]] : [[1.1, 0.88], [0.95, 1.06], [1.02, 0.98]];
  sk.animate([{ transform: "none" }, ...k.map(([a, b]) => ({ transform: `scale(${a}, ${b})` })), { transform: "none" }], { duration: kind === "tap" ? 360 : 560, easing: "ease-out" });
}
function fabSnap(x, y) {
  const b = fabBounds(), cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  x = cl(x, b.minX, b.maxX); y = cl(y, b.minY, b.maxY);
  const d = { left: x - b.minX, right: b.maxX - x, top: y - b.minY, bottom: b.maxY - y };
  const edge = Object.keys(d).reduce((a, k) => (d[k] < d[a] ? k : a), "right");
  const r = edge === "left" || edge === "right" ? (y - b.minY) / Math.max(1, b.maxY - b.minY) : (x - b.minX) / Math.max(1, b.maxX - b.minX);
  fabPlace(edge, r, true);
  setTimeout(() => fabJelly("snap"), 240);
  store.set("fabpos", JSON.stringify({ edge, r }));
  if (navigator.vibrate) try { navigator.vibrate(6); } catch (e) { /* yok */ }
}
function fabItems() {
  return [...document.querySelectorAll("#drawerList a")].map((a) => ({ href: a.getAttribute("href"), text: a.textContent, cur: a.getAttribute("aria-current") === "page" }));
}
function fabClose() {
  if (!FAB.open) return;
  FAB.open = false;
  FAB.el.setAttribute("aria-expanded", "false"); FAB.el.classList.remove("on");
  FAB.el.setAttribute("aria-label", t("menu_open"));
  const m = FAB.menu;
  m.classList.remove("on");
  const pills = [...m.querySelectorAll(".fab-pill")];
  if (reduceMotion() || !m.animate) { m.hidden = true; return; }
  pills.forEach((p, i) => p.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: p.dataset.from }], { duration: 140, delay: (pills.length - 1 - i) * 12, easing: "ease-in", fill: "forwards" }));
  setTimeout(() => { if (!FAB.open) m.hidden = true; }, 140 + pills.length * 12 + 20);
}
function fabOpen() {
  const { x, y, edge } = FAB.pos, b = fabBounds(), S = FAB.size, m = FAB.menu, items = fabItems();
  FAB.open = true;
  FAB.el.setAttribute("aria-expanded", "true"); FAB.el.classList.add("on");
  FAB.el.setAttribute("aria-label", t("menu_close"));
  const list = m.querySelector(".fab-list"); list.replaceChildren();
  items.forEach((it) => {
    const a = el("a", "fab-pill", it.text); a.href = it.href;
    if (it.cur) a.setAttribute("aria-current", "page");
    a.onclick = () => fabClose();
    a.style.setProperty("--wd", (3.2 + Math.random() * 1.2).toFixed(2) + "s"); a.style.setProperty("--wo", (-Math.random() * 4).toFixed(2) + "s");
    list.append(a);
  });
  m.hidden = false; m.classList.add("on");
  // Baloncuklar ekranın içine doğru dizilir: yan kenarda dikey sütun, üst/alt kenarda balonun üstünde/altında
  const GAP = 8, PH = 42, n = items.length, colH = n * PH + (n - 1) * GAP;
  list.style.cssText = "";
  const cx = x + S / 2, cy = y + S / 2;
  let top, alignRight;
  if (edge === "left" || edge === "right") {
    top = Math.max(b.minY - 4, Math.min(b.H - colH - FAB.m - 6, cy - colH / 2));
    alignRight = edge === "right";
    list.style.top = top + "px";
    if (alignRight) list.style.right = (b.W - x + 10) + "px"; else list.style.left = (x + S + 10) + "px";
  } else {
    top = edge === "bottom" ? y - 12 - colH : y + S + 12;
    top = Math.max(b.minY - 4, Math.min(b.H - colH - FAB.m, top));
    alignRight = false;
    list.style.top = top + "px";
    list.classList.add("center");
    const w = list.offsetWidth;  // üst/alt kenarda sütun balonun hizasında ortalanır
    list.style.left = Math.max(FAB.m, Math.min(b.W - w - FAB.m, cx - w / 2)) + "px";
  }
  if (edge === "left" || edge === "right") list.classList.remove("center");
  list.classList.toggle("right", alignRight);
  const pills = [...list.children];
  pills.forEach((p, i) => {
    const r = p.getBoundingClientRect();
    const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
    p.dataset.from = `translate(${dx.toFixed(0)}px, ${dy.toFixed(0)}px) scale(.3)`;
    if (!reduceMotion() && p.animate) p.animate([{ opacity: 0, transform: p.dataset.from }, { opacity: 1, transform: "none" }], { duration: 280, delay: i * 28, easing: "cubic-bezier(.2, .9, .25, 1.15)", fill: "backwards" });
  });
  const first = list.querySelector("[aria-current]") || list.firstChild; if (first) first.focus({ preventScroll: true });
}
(function setupFab() {
  if (!$("drawerList")) return;
  const btn = el("button", "fab"); btn.type = "button"; btn.id = "fab";
  btn.setAttribute("aria-haspopup", "true"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-label", t("menu_open"));
  btn.innerHTML = '<span class="fab-skin" aria-hidden="true"></span><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="l1" d="M4 7h16"/><path class="l2" d="M4 12h16"/><path class="l3" d="M4 17h16"/></svg>';
  const menu = el("div", "fab-menu"); menu.hidden = true;
  const scrim = el("div", "fab-scrim"); scrim.onclick = () => fabClose();
  const list = el("nav", "fab-list"); list.setAttribute("aria-label", t("menu_title"));
  menu.append(scrim, list);
  document.body.append(menu, btn);
  FAB.el = btn; FAB.menu = menu;
  let saved = null; try { saved = JSON.parse(store.get("fabpos")); } catch (e) { saved = null; }
  const restore = () => { const s = saved && saved.edge ? saved : { edge: "bottom", r: 1 }; fabPlace(s.edge, s.r, false); };
  const apply = () => {
    const on = fabMode();
    document.documentElement.classList.toggle("fab-on", on);
    btn.hidden = !on;
    if (!on) fabClose(); else if (FAB.pos) fabPlace(FAB.pos.edge, FAB.pos.r, false); else restore();
  };
  // Sürükleme: 6 pikselden az hareket dokunma sayılır
  let drag = null;
  btn.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: FAB.pos.x, oy: FAB.pos.y, moved: false };
    try { btn.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
  });
  btn.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) { drag.moved = true; fabClose(); btn.classList.remove("snap"); btn.classList.add("dragging"); }
    const b = fabBounds(), x = Math.max(4, Math.min(b.W - FAB.size - 4, drag.ox + dx)), y = Math.max(4, Math.min(b.H - FAB.size - 4, drag.oy + dy));
    FAB.pos = { ...FAB.pos, x, y };
    btn.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved; drag = null; btn.classList.remove("dragging");
    if (moved) fabSnap(FAB.pos.x, FAB.pos.y);
    else { fabJelly("tap"); if (FAB.open) fabClose(); else fabOpen(); }
  };
  btn.addEventListener("pointerup", end);
  btn.addEventListener("pointercancel", (e) => { if (drag && drag.moved) fabSnap(FAB.pos.x, FAB.pos.y); drag = null; btn.classList.remove("dragging"); });
  btn.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); FAB.open ? fabClose() : fabOpen(); } });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && FAB.open) { fabClose(); btn.focus(); } });
  addEventListener("hashchange", () => fabClose());
  let rt = 0; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { apply(); if (FAB.open) { fabClose(); } }, 120); });
  if (window.matchMedia) matchMedia("(hover: none) and (pointer: coarse) and (max-width: 900px)").addEventListener?.("change", apply);
  apply();
})();

// ---------------------------------------------------------------- TEFAS fonları (#/s/KOD.TF): arama, sayfa, izleme kartı
// Veri köprü Worker'ından gelir (TEFAS tarayıcıdan doğrudan çağrılamaz). Fonlar günde bir fiyat yayımlar.
let FUNDS = null, FUNDS_P = null;
function loadFunds() {
  if (FUNDS_P) return FUNDS_P;
  if (!window.PIYASA_KOPRU) return Promise.resolve(null);
  FUNDS_P = fetch(window.PIYASA_KOPRU + "/tefas/list").then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || !Array.isArray(j.funds) || !j.funds.length) { FUNDS_P = null; return null; }
    FUNDS = { at: j.at, kinds: j.kinds || [], cats: j.cats || [], by: new Map(j.funds.map((f) => [f[0], f])) };
    return FUNDS;
  }).catch(() => { FUNDS_P = null; return null; });
  return FUNDS_P;
}
// "AK PORTFÖY YENİ TEKNOLOJİLER" -> "Ak Portföy Yeni Teknolojiler"
const fundTitle = (s) => String(s || "").toLocaleLowerCase("tr").replace(/(^|[\s(\-/.])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase("tr")).trim();
const FUND_HIST = {};
async function fundHistory(code) {
  const c = FUND_HIST[code];
  if (c && Date.now() - c.at < 30 * 60e3) return c.d;
  const r = await fetch(window.PIYASA_KOPRU + "/tefas/fund?code=" + encodeURIComponent(code));
  if (!r.ok) throw new Error(r.status === 404 ? "not_found" : "tefas");
  const d = await r.json();
  if (!d || !Array.isArray(d.p) || !d.p.length) throw new Error("not_found");
  FUND_HIST[code] = { at: Date.now(), d };
  return d;
}
const fundChange = (d) => { const n = d.p.length; return n > 1 && d.p[n - 2] ? 100 * (d.p[n - 1] / d.p[n - 2] - 1) : null; };
// Liste gelmezse getiriler fiyat geçmişinden hesaplanır
function fundRet(d, days) {
  const ts = d.d.map((x) => Date.parse(x + "T00:00:00Z")), end = ts[ts.length - 1], target = end - days * 864e5;
  if (ts[0] > target + 7 * 864e5) return null;
  const i = ts.findIndex((x) => x >= target);
  return i < 0 || i >= ts.length - 1 ? null : 100 * (d.p[d.p.length - 1] / d.p[i] - 1);
}
function fundYtd(d) {
  const y = d.d[d.d.length - 1].slice(0, 4), i = d.d.findIndex((x) => x.slice(0, 4) === y);
  return i <= 0 ? null : 100 * (d.p[d.p.length - 1] / d.p[i - 1] - 1);
}
function emaArr(c, n) { const k = 2 / (n + 1); let e = null; return c.map((v, i) => { e = e == null ? v : v * k + e * (1 - k); return i >= n - 1 ? e : null; }); }
const FUND_RANGES = ["1m", "3m", "1y", "5y"];
const FUNDCH = { range: FUND_RANGES.includes(store.get("frange")) ? store.get("frange") : "1y" };
function fundBars(d, range) {
  const span = { "1m": 31, "3m": 92, "1y": 366, "5y": 5 * 366 }[range] * 864e5;
  const ts = d.d.map((x) => Date.parse(x + "T00:00:00Z")), end = ts[ts.length - 1];
  let from = ts.findIndex((x) => x >= end - span); if (from < 0) from = 0; from = Math.min(from, Math.max(0, ts.length - 2));
  const ind = Analiz.indicators(d.p), cut = (arr) => arr.slice(from).map((v) => (Number.isFinite(v) ? v : null)), ic = {};
  for (const k in ind) ic[k] = cut(ind[k]);
  return { t: ts.slice(from), o: null, h: null, l: null, v: null, c: d.p.slice(from), ema50: cut(emaArr(d.p, 50)), ema200: cut(emaArr(d.p, 200)), ...ic, intraday: false, range };
}
async function renderFund(code) {
  const v = $("view"), hash = "#/s/" + encodeURIComponent(code + ".TF");
  v.replaceChildren(el("p", "muted", t("fund_loading")));
  let d, F;
  try { [d, F] = await Promise.all([fundHistory(code), loadFunds()]); }
  catch (e) {
    if (location.hash === hash) { const b = el("a", "back", t("back")); b.href = "#/"; v.replaceChildren(b, el("div", "banner", t("fund_fail"))); }
    return;
  }
  if (location.hash !== hash) return;  // bu arada başka sayfaya geçildi
  const row = F && F.by.get(code), name = fundTitle((row && row[1]) || d.name || code), sym = code + ".TF";
  const a = { symbol: sym, name, watchKey: sym, group: "fund" };
  CURRENT = null;
  v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  // başlık
  const head = el("div", "ahead"), left = el("div");
  const h = el("h2", "", name); h.style.fontSize = "22px";
  h.append(starButton(a));
  const kind = row ? F.kinds[row[2]] : null, cat = row ? F.cats[row[3]] : "";
  const sub = [code, "TEFAS", kind ? t("fund_kind_" + kind) : "", cat].filter(Boolean).join(" · ");
  left.append(h, el("div", "muted", sub));
  if (row && !row[12]) left.append(el("div", "muted", t("fund_not_tefas")));
  const n = d.p.length, right = el("div"), price = el("span", "price num", money(d.p[n - 1], sym) + " ");
  price.append(chgSpan(fundChange(d)));
  const dt = new Date(d.d[n - 1] + "T00:00:00Z").toLocaleDateString(I18N.locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  right.append(price, el("div", "muted", t("fund_price_at", { date: dt })));
  head.append(left, right); v.append(head);
  // getiriler
  const rp = el("section", "panel");
  rp.append(el("h2", "", t("fund_returns")));
  const R = [["fund_r1m", 4, 31], ["fund_r3m", 5, 92], ["fund_r6m", 6, 183], ["fund_rytd", 8, null], ["fund_r1y", 7, 366], ["fund_r3y", 9, 3 * 366], ["fund_r5y", 10, 5 * 366]];
  const grid = el("div", "fret");
  for (const [k, idx, days] of R) {
    let val = row ? row[idx] : null;
    if (val == null) val = days ? fundRet(d, days) : fundYtd(d);
    const cell = el("div", "fret-c");
    const vv = el("b", "num " + (val > 0 ? "up" : val < 0 ? "down" : "muted"), val == null ? "–" : pct(Math.round(val * 100) / 100));
    cell.append(el("span", "muted", t(k)), vv);
    grid.append(cell);
  }
  rp.append(grid);
  const meta = el("div", "fret-meta");
  if (row && row[11]) { const r = el("div"); r.append(el("span", "muted", t("fund_risk") + " "), el("b", "", row[11] + " / 7")); meta.append(r); }
  if (d.rank && d.of) { const r = el("div"); r.append(el("span", "muted", t("fund_rank") + " "), el("b", "", t("fund_rank_v", { rank: d.rank, of: d.of }))); meta.append(r); }
  if (meta.childNodes.length) rp.append(meta);
  v.append(rp);
  // grafik
  const cp = el("section", "panel chart-panel"), ch = el("div", "panel-head ch-head");
  ch.append(el("h2", "", t("fund_chart", { name: code })));
  const bar = el("div", "ch-tools"), wrap = el("div", "chart-wrap");
  const draw = () => chartView(wrap, fundBars(d, FUNDCH.range), "line", a);
  const rg = segGroup(t("ch_range"), FUND_RANGES.map((r) => [r, t("rng_" + r)]), FUNDCH.range, (r) => { FUNDCH.range = r; store.set("frange", r); draw(); });
  bar.append(rg, chLockBtn()); ch.append(bar);
  cp.append(ch, wrap, el("p", "muted ch-note", t("fund_no_signal")));
  v.append(cp);
  ADV.mount(cp, a, { head: ch, tools: bar, after: ch, wrap });
  const src = el("p", "muted fund-src", t("fund_src"));
  v.append(src);
  requestAnimationFrame(draw);
}
// İzleme listesindeki fon kartı
function fundCard(it) {
  const code = fundCode(it.s), c = el("a", "card"); c.href = "#/s/" + encodeURIComponent(it.s);
  const top = el("div", "top"); top.append(el("strong", "", String(it.n || code)));
  const price = el("div", "price num", "…"), info = el("div", "minis muted", t("loading_live"));
  c.append(top, el("div", "muted", code + " · " + t("g_fund")), price, info);
  Promise.all([fundHistory(code), loadFunds()]).then(([d, F]) => {
    price.textContent = money(d.p[d.p.length - 1], it.s) + " ";
    const chg = chgSpan(fundChange(d)); chg.style.fontSize = "13px"; price.append(chg);
    const row = F && F.by.get(code);
    info.replaceChildren();
    [["fund_r1m", 4, 31], ["fund_r1y", 7, 366]].forEach(([k, idx, days]) => {
      const val = row && row[idx] != null ? row[idx] : fundRet(d, days), r = el("div");
      r.append(el("span", "muted", t(k)), el("span", "num " + (val > 0 ? "up" : val < 0 ? "down" : "muted"), val == null ? "–" : pct(Math.round(val * 100) / 100)));
      info.append(r);
    });
  }).catch(() => { price.textContent = "–"; info.textContent = t("fund_fail"); });
  return c;
}

// ---------------------------------------------------------------- Fonlar ve ETF'ler sayfaları (☰ menüsünden)
// Fonlar: TEFAS'taki tüm Türk fonları (getirilere göre sıralanır, süzülür) ve bilinen ABD yatırım fonları.
// ETF'ler: ABD'nin ve Avrupa'nın bilinen ETF'leri; fiyatlar ekrana gelince köprüden çekilir (aynı anda en fazla 6 istek).
const FL = { src: store.get("flsrc") || "tr", kind: "all", cat: "all", q: "", sort: store.get("flsort") || "r1y", shown: 60 };
const ETF_L = { src: store.get("etfsrc") || "us" };
const FL_RET = [["r1m", 4], ["r3m", 5], ["r6m", 6], ["rytd", 8], ["r1y", 7], ["r3y", 9], ["r5y", 10]];
const EU_EX = { DE: "Xetra", MI: "Milano", AS: "Amsterdam", PA: "Paris" };
const FL_PX = {};
function flRet(v) { const td = el("td", "num"); td.append(v == null ? "–" : chgSpan(Math.round(v * 100) / 100)); return td; }
function flPage(titleKey) {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const head = el("div", "sec market-head"), cnt = el("span", "muted");
  head.append(el("h2", "", t(titleKey)), cnt); v.append(head);
  return { v, cnt };
}
function flSeg(opts, cur, on) {
  const s = el("div", "seg"); s.setAttribute("role", "group");
  opts.forEach(([k, lab]) => {
    const b = el("button", "", lab); b.type = "button"; b.setAttribute("aria-pressed", k === cur);
    b.onclick = () => { s.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); on(k); };
    s.append(b);
  });
  return s;
}
function flSel(label, opts, cur, on) {
  const l = el("label", "scr-sel"), s = el("select"); l.append(el("span", "muted", label), s);
  opts.forEach(([k, lab]) => { const o = el("option", "", lab); o.value = k; if (k === cur) o.selected = true; s.append(o); });
  s.onchange = () => on(s.value);
  if (typeof bubbleSelect === "function") bubbleSelect(s);
  return l;
}
function flLink(tr, href) {
  tr.tabIndex = 0; tr.setAttribute("role", "link");
  tr.onclick = () => { location.hash = href; };
  tr.onkeydown = (e) => { if (e.key === "Enter") location.hash = href; };
}
function flName(href, name, sub) {
  const td = el("td", "scr-name fl-name"), a = el("a", "", name); a.href = href; a.onclick = (e) => e.stopPropagation();
  td.append(a, el("small", "muted", sub));
  return td;
}
function renderFunds() {
  const { v, cnt } = flPage("nav_funds");
  const top = el("div", "scr-bar"), body = el("div");
  top.append(flSeg([["tr", t("fl_tr")], ["us", t("fl_us")]], FL.src, (k) => { FL.src = k; store.set("flsrc", k); paint(); }));
  v.append(top, body);
  const paint = () => (FL.src === "us" ? quoteList(body, cnt, (it) => it.k === "m", "fl_us_note") : tefasList(body, cnt));
  paint();
}
function renderEtfs() {
  const { v, cnt } = flPage("nav_etfs");
  const top = el("div", "scr-bar"), body = el("div");
  top.append(flSeg([["us", t("fl_us")], ["eu", t("fl_eu")]], ETF_L.src, (k) => { ETF_L.src = k; store.set("etfsrc", k); paint(); }));
  v.append(top, body);
  const eu = (s) => /\.(DE|MI|AS|PA)$/.test(s);
  const paint = () => quoteList(body, cnt, ETF_L.src === "eu" ? (it) => it.k === "e" && eu(it.s) : (it) => it.k === "e" && it.r <= 30 && !eu(it.s), ETF_L.src === "eu" ? "fl_eu_note" : "fl_etf_note");
  paint();
}
function tefasList(body, cnt) {
  cnt.textContent = "";
  body.replaceChildren(el("p", "muted", t("fund_loading")));
  loadFunds().then((F) => {
    if (FL.src !== "tr" || !body.isConnected) return;
    if (!F) { body.replaceChildren(el("div", "banner", t("fund_fail"))); return; }
    const bar = el("div", "scr-bar"), inp = el("input", "fl-q");
    inp.type = "search"; inp.placeholder = t("fl_filter"); inp.value = FL.q; inp.setAttribute("aria-label", t("fl_filter"));
    const cats = F.cats.map((c, i) => [String(i), c]).filter((x) => x[1]).sort((a, b) => a[1].localeCompare(b[1], "tr"));
    bar.append(inp,
      flSel(t("fl_type"), [["all", t("fl_all")], ...F.kinds.map((k, i) => [String(i), t("fund_kind_" + k)])], FL.kind, (k) => { FL.kind = k; FL.shown = 60; draw(); }),
      flSel(t("fl_cat"), [["all", t("fl_all")], ...cats], FL.cat, (k) => { FL.cat = k; FL.shown = 60; draw(); }),
      flSel(t("scr_sort"), [...FL_RET.map(([k]) => [k, t("fund_" + k)]), ["risk", t("fund_risk")], ["name", t("scr_sort_name")]], FL.sort, (k) => { FL.sort = k; store.set("flsort", k); draw(); }));
    let tm; inp.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { FL.q = inp.value; FL.shown = 60; draw(); }, 150); };
    const panel = el("section", "panel scr-panel"), wrap = el("div", "scroll"), more = el("button", "btn fl-more");
    more.type = "button";
    panel.append(wrap, more);
    body.replaceChildren(bar, panel, el("p", "muted fl-note", t("fund_src")));
    function draw() {
      const q = normText(FL.q), idx = (FL_RET.find((x) => x[0] === FL.sort) || [])[1];
      const rows = [...F.by.values()].filter((f) => (FL.kind === "all" || String(f[2]) === FL.kind) && (FL.cat === "all" || String(f[3]) === FL.cat) && (!q || normText(f[0] + " " + f[1]).includes(q)));
      if (FL.sort === "name") rows.sort((a, b) => fundTitle(a[1]).localeCompare(fundTitle(b[1]), "tr"));
      else if (FL.sort === "risk") rows.sort((a, b) => (b[11] ?? -1) - (a[11] ?? -1));
      else rows.sort((a, b) => (b[idx] ?? -1e9) - (a[idx] ?? -1e9));
      cnt.textContent = t("fl_count", { n: rows.length });
      const col = idx != null && FL.sort !== "r1y" ? FL.sort : "r1m", ci = FL_RET.find((x) => x[0] === col)[1];
      const tb = el("table", "scr-table fl-table"), hr = el("tr");
      [["fl_fund", ""], ["fund_" + col, "num"], ["fund_r1y", "num"], ["fund_risk", "num"]].forEach(([k, c]) => hr.append(el("th", c, t(k))));
      tb.append(hr);
      rows.slice(0, FL.shown).forEach((f) => {
        const tr = el("tr"), href = "#/s/" + encodeURIComponent(f[0] + ".TF");
        flLink(tr, href);
        tr.append(flName(href, fundTitle(f[1]), f[0] + " · " + (F.cats[f[3]] || t("fund_kind_" + F.kinds[f[2]]))), flRet(f[ci]), flRet(f[7]), el("td", "num", f[11] != null ? f[11] + "/7" : "–"));
        tb.append(tr);
      });
      wrap.replaceChildren(rows.length ? tb : el("p", "muted", t("scr_empty")));
      more.hidden = rows.length <= FL.shown;
      more.textContent = t("fl_more", { n: rows.length - FL.shown });
      more.onclick = () => { FL.shown += 100; draw(); };
    }
    draw();
  });
}
// Bir sembolün son fiyatı, günlük ve 1 yıllık değişimi (günlük kapanışlardan; köprü önbelleğinden gelir)
function flQuote(sym) {
  if (FL_PX[sym]) return FL_PX[sym];
  if (!window.PIYASA_KOPRU) return Promise.resolve(null);
  FL_PX[sym] = fetch(window.PIYASA_KOPRU + "/chart?interval=1d&symbol=" + encodeURIComponent(sym)).then((r) => (r.ok ? r.json() : null)).then((j) => {
    const r = j && j.chart && j.chart.result && j.chart.result[0];
    if (!r || !r.timestamp) return null;
    const c = (r.indicators && r.indicators.quote && r.indicators.quote[0].close) || [], pts = [];
    r.timestamp.forEach((x, i) => { if (c[i] != null) pts.push([x, c[i]]); });
    if (!pts.length) return null;
    const last = pts[pts.length - 1], prev = pts.length > 1 ? pts[pts.length - 2][1] : null, yr = pts.find((p) => p[0] >= last[0] - 365 * 86400);
    return { p: last[1], d: prev ? 100 * (last[1] / prev - 1) : null, y: yr && yr !== last ? 100 * (last[1] / yr[1] - 1) : null };
  }).catch(() => null).then((q) => { if (!q) delete FL_PX[sym]; return q; });
  return FL_PX[sym];
}
function quoteList(body, cnt, pick, noteKey) {
  cnt.textContent = "";
  body.replaceChildren(el("p", "muted", t("loading_live")));
  const mine = {};
  body.dataset.tok = mine.tok = String(Math.random());
  loadDir().then(() => {
    if (body.dataset.tok !== mine.tok || !body.isConnected) return;
    const items = (DIR || []).filter(pick).sort((a, b) => a.n.localeCompare(b.n, I18N.locale));
    cnt.textContent = t("fl_count_n", { n: items.length });
    const sort = el("div", "scr-bar"), panel = el("section", "panel scr-panel"), wrap = el("div", "scroll");
    panel.append(wrap);
    body.replaceChildren(sort, panel, el("p", "muted fl-note", t(noteKey)));
    const Q = {};
    let by = "name", FILL = {};
    sort.append(flSel(t("scr_sort"), [["name", t("scr_sort_name")], ["d", t("fl_day")], ["y", t("fund_r1y")]], by, (k) => { by = k; draw(); }));
    function draw() {
      const rows = items.slice();
      FILL = {};
      if (by !== "name") rows.sort((a, b) => ((Q[b.s] && Q[b.s][by]) ?? -1e9) - ((Q[a.s] && Q[a.s][by]) ?? -1e9));
      const tb = el("table", "scr-table fl-table"), hr = el("tr");
      [["fl_name", ""], ["fl_price", "num"], ["fl_day", "num"], ["fund_r1y", "num"]].forEach(([k, c]) => hr.append(el("th", c, t(k))));
      tb.append(hr);
      rows.forEach((it) => {
        const tr = el("tr"), href = "#/s/" + encodeURIComponent(it.s), ex = it.s.match(/\.([A-Z]{2})$/);
        flLink(tr, href);
        const px = el("td", "num", "…"), d = el("td", "num", ""), y = el("td", "num", "");
        tr.append(flName(href, it.n, it.s.replace(/\.[A-Z]{2}$/, "") + (ex && EU_EX[ex[1]] ? " · " + EU_EX[ex[1]] : "")), px, d, y);
        const fill = (q) => {
          if (!q) { px.textContent = "–"; return; }
          px.textContent = money(q.p, it.s);
          d.replaceChildren(q.d == null ? "–" : chgSpan(Math.round(q.d * 100) / 100));
          y.replaceChildren(q.y == null ? "–" : chgSpan(Math.round(q.y * 100) / 100));
        };
        if (it.s in Q) fill(Q[it.s]); else FILL[it.s] = fill;
        tb.append(tr);
      });
      wrap.replaceChildren(tb);
    }
    draw();
    let i = 0;
    const next = () => {
      if (i >= items.length || body.dataset.tok !== mine.tok || !body.isConnected) return;
      const it = items[i++];
      flQuote(it.s).then((q) => {
        Q[it.s] = q;
        if (FILL[it.s]) FILL[it.s](q);
      }).finally(next);
    };
    for (let k = 0; k < 6; k++) next();
  });
}
