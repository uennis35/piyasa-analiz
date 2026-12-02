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
    li.append(el("span", "nm", it.n), el("span", "muted", it.s + (k ? " · " + (k.startsWith("g_") ? t(k) : k) : "")));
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
  b.onclick = () => { toggleWatch(key, a.name); paint(); };
  paint();
  return b;
}
function myWatchPanel() {
  const w = getWatch();
  const p = el("section", "panel"), head = el("div", "panel-head");
  head.append(el("h2", "", t("sec_mywatch")));
  p.append(head);
  if (!w.length) { p.append(el("p", "muted", t("watch_empty"))); return p; }
  const cards = el("div", "cards");
  for (const it of w) {
    const known = knownSummary(it.s);
    const wrap = el("div", "wcard");
    const x = el("button", "wx", "✕"); x.type = "button"; x.title = t("watch_remove"); x.setAttribute("aria-label", t("watch_remove") + ": " + it.n);
    x.onclick = (e) => { e.preventDefault(); toggleWatch(it.s, it.n); wrap.remove(); if (!getWatch().length) renderHome(); };
    if (known) { wrap.append(card(known), x); cards.append(wrap); continue; }
    const c = el("a", "card"); c.href = "#/s/" + encodeURIComponent(it.s);
    const top = el("div", "top"); top.append(el("strong", "", String(it.n || it.s).replace(/[\s,.;:-]+$/, "")));
    const price = el("div", "price num", "…"), info = el("div", "minis muted", t("loading_live"));
    c.append(top, el("div", "muted", it.s), price, info);
    wrap.append(c, x); cards.append(wrap);
    queueLive(it.s, (a) => {
      top.append(pill(a.signal));
      price.textContent = fmtP(a.price) + " ";
      const chg = chgSpan(a.change_pct); chg.style.fontSize = "13px";
      price.append(chg);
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
  if (b) { b.hidden = h === "#/" || h === ""; b.textContent = "← " + t("back_btn"); b.title = t("back_btn"); }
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
    a.href = "#/"; a.onclick = (e) => { e.preventDefault(); goSection(sec); };
    li.append(a); list.append(li);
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
function goSection(sec) {
  setMenu(false);
  const jump = () => {
    const h = document.getElementById("sec-" + sec);
    if (h) { h.scrollIntoView({ behavior: "smooth", block: "start" }); return true; }
    return false;
  };
  if ((location.hash || "#/") === "#/" && jump()) return;
  location.hash = "#/";
  let n = 0;
  const tryJump = () => { if (!jump() && ++n < 40) setTimeout(tryJump, 100); };
  setTimeout(tryJump, 50);
}
(function setupMenu() {
  if (!$("menuBtn")) return;
  menuText();
  $("menuBtn").onclick = () => setMenu($("drawer").hidden);
  $("drawerClose").onclick = () => { setMenu(false); $("menuBtn").focus(); };
  $("scrim").onclick = () => setMenu(false);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("drawer").hidden) { setMenu(false); $("menuBtn").focus(); } });
})();
