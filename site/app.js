/* Piyasa Analiz — site mantığı: ana ekran, varlık sayfası, canlı analiz, dil ve tema. */
"use strict";
const { t } = I18N;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* gizli mod */ } } };

const HZ = ["kisa", "orta", "uzun"];
const DEFAULTS = { tech_weight: { kisa: 0.7, orta: 0.75, uzun: 0.9 }, rank_weights: { kisa: 0.5, orta: 0.3, uzun: 0.2 }, signal_threshold: 15,
  horizons: { kisa: { interval: "1h", fwd: 24 }, orta: { interval: "1d", fwd: 20 }, uzun: { interval: "1wk", fwd: 12 } } };
const SECTIONS = ["crypto", "us", "bist", "commodities", "fx", "watch"];
const COMMODITY = { "GC=F": "metals", "SI=F": "metals", "PL=F": "metals", "PA=F": "metals", "HG=F": "metals", "BZ=F": "energy", "CL=F": "energy", "NG=F": "energy" };
const SERIES = [["close", "close", "--s1"], ["ema50", "EMA50", "--s2"], ["ema200", "EMA200", "--s3"]];
const REPO = location.hostname.endsWith("github.io") ? `https://github.com/${location.hostname.split(".")[0]}/${location.pathname.split("/")[1]}` : "https://github.com";
const REQ = REPO + "/actions/workflows/guncelle.yml";

let LATEST = null, NEWS = null, SENT = null, LIVE = [], CURRENT = null;
const settings = () => (LATEST && LATEST.settings) || DEFAULTS;

// ---------------------------------------------------------------- biçimlendirme
const nf = (v, d = 2) => v == null || Number.isNaN(v) ? "–" : Number(v).toLocaleString(I18N.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtP = (v) => v == null ? "–" : Math.abs(v) >= 1 ? nf(v) : Number(v).toLocaleString(I18N.locale, { maximumSignificantDigits: 4 });
// Görüntüleme para birimi (sağ üstte seçilir). Fiyatlar kendi para biriminden güncel kurla çevrilir;
// endeksler (puan) ve döviz kurları çevrilmez.
const CCY_SYM = { USD: "$", EUR: "€", GBP: "£", TRY: "₺", JPY: "¥", CHF: "CHF " };
let CCY = CCY_SYM[store.get("ccy")] ? store.get("ccy") : "USD";
function nativeCcy(sym, group) {
  sym = String(sym || "");
  if (group === "index" || group === "fx" || /^\^/.test(sym) || /=X$/.test(sym) || /^XU\d+\.IS$/.test(sym)) return null;
  return sym.endsWith(".IS") ? "TRY" : "USD";
}
function convert(v, from) {
  if (v == null || !from || from === CCY) return v;
  const r = LATEST && LATEST.fx && LATEST.fx.rates && LATEST.fx.rates[from] && LATEST.fx.rates[from][CCY];
  return r ? v * r : null;
}
// Fiyatı seçili para biriminde, simgesiyle yazar; kur yoksa kendi para biriminde bırakır
function money(v, sym, group) {
  const from = nativeCcy(sym, group);
  if (v == null || !from) return fmtP(v);
  const c = convert(v, from);
  return c == null ? CCY_SYM[from] + fmtP(v) : CCY_SYM[CCY] + fmtP(c);
}
const pct = (v) => v == null ? "–" : (v > 0 ? "+" : "") + nf(v) + "%";
const sgn = (v) => (v > 0 ? "+" : "") + v;
const dir = (s) => s >= 15 ? "up" : s <= -15 ? "down" : "flat";
const ICON = { up: "▲", down: "▼", flat: "■" };
const time = (iso) => new Date(iso).toLocaleString(I18N.locale, { dateStyle: "medium", timeStyle: "short" });
function ago(iso) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000));
  return m < 60 ? t("ago_m", { n: m }) : m < 48 * 60 ? t("ago_h", { n: Math.round(m / 60) }) : t("ago_d", { n: Math.round(m / 1440) });
}
const labelFor = (s) => s >= 50 ? "strong_up" : s >= 15 ? "up" : s > -15 ? "neutral" : s > -50 ? "down" : "strong_down";
const signalFor = (s) => s >= settings().signal_threshold ? "long" : s <= -settings().signal_threshold ? "short" : "wait";
const fwdText = (h) => { const x = settings().horizons[h]; return t("fwd_" + x.interval, { n: x.fwd }); };
function sigSpan(score, lab) {
  const s = el("span", "sig " + dir(score));
  s.append(el("i", "", ICON[dir(score)]), t("lab_" + (lab || labelFor(score))) + " (" + sgn(score) + ")");
  return s;
}
function newsSpan(ns) {
  const s = el("span", "sig " + dir(ns.score));
  s.append(el("i", "", ICON[dir(ns.score)]), t("nlab_" + ns.label) + " (" + sgn(ns.score) + ")");
  return s;
}
const pill = (sig) => el("span", "pill " + sig, t("sig_" + sig));
function link(text, href) { const a = el("a", "", text); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; }
// "{link}" gibi yer tutucuları DOM düğümüyle doldurur
function rich(key, vars, nodes) {
  const out = [], s = t(key, vars);
  let last = 0;
  s.replace(/\{(\w+)\}/g, (m, k, i) => { if (nodes[k]) { out.push(s.slice(last, i), nodes[k]); last = i + m.length; } return m; });
  out.push(s.slice(last));
  return out;
}

// ---------------------------------------------------------------- birleşik skor (canlı analiz ve aranan varlıklar için)
function newsTarget(sym, section) {
  if (COMMODITY[sym]) return COMMODITY[sym];
  if (section === "fx" || /=X$/.test(sym)) return null;
  if (section === "crypto" || /-USD$|USDT$/.test(sym)) return "crypto";
  if (/\.IS$/.test(sym)) return "bist";
  if (/=F$/.test(sym)) return null;
  return "us";
}
// Birleşik skorda teknik ağırlık: piyasa ve vadeye göre (research/study.py), yoksa eski sabit değer
function techW(st, sym, k) {
  const m = st.tech_weight_market && st.tech_weight_market[Analiz.groupOf(sym)];
  return m && m[k] != null ? m[k] : st.tech_weight[k];
}
function enrich(a) {
  const st = settings(), target = a.news_target !== undefined ? a.news_target : newsTarget(a.symbol, a.section);
  a.news_target = target;
  const ns = NEWS && target && NEWS.scores[target];
  let num = 0, den = 0;
  for (const k of HZ) {
    const h = a.horizons[k];
    if (!h || h.score == null) continue;
    const n = ns && ns[k] && ns[k].count ? ns[k].score : null;
    const w = techW(st, a.symbol, k);
    h.news = n;
    h.combined = n == null ? h.score : Math.round(w * h.score + (1 - w) * n);
    h.signal = signalFor(h.combined);
    if (h.backtest) h.evidence = evidence(h.backtest, h.score);
    num += st.rank_weights[k] * h.combined; den += st.rank_weights[k];
  }
  if (den) { a.composite = Math.round(num / den); a.signal = signalFor(a.composite); }
  // Model varsa sinyal ondan gelir (run.py overall_signal ile aynı kural)
  const ms = HZ.filter((k) => a.horizons[k] && a.horizons[k].model && a.horizons[k].model.p != null);
  if (ms.length) {
    let e = 0, w = 0;
    for (const k of ms) { a.horizons[k].signal = a.horizons[k].model.signal; e += st.rank_weights[k] * (a.horizons[k].model.p - 0.5); w += st.rank_weights[k]; }
    a.edge = Math.round(1000 * e / w) / 10;
    const sigs = new Set(ms.map((k) => a.horizons[k].model.signal));
    a.signal = sigs.has("long") && !sigs.has("short") && a.edge > 0 ? "long" : sigs.has("short") && !sigs.has("long") && a.edge < 0 ? "short" : "wait";
  }
  // Görünüm (Long / eğilim / bekle) ve nedeni: analysis/outlook.py ile aynı kural
  const ok = {};
  for (const k of HZ) { const h = a.horizons[k]; if (h && h.score != null) { Object.assign(h, Analiz.horizonView(h)); ok[k] = h; } }
  a.view = Analiz.assetView(a.signal, ok, st.rank_weights);
  return a;
}
function evidence(bt, score) {
  const lab = labelFor(score), b = bt && bt.buckets[lab];
  return b ? { label: lab, ...b, base: bt.base, ic: bt.ic } : null;
}

// ---------------------------------------------------------------- üst çubuk: dil, tema, korku & açgözlülük
// Logonun arkasındaki kayan şerit: harfler sırayla yeşil/kırmızı, iki eş yarı (biri bitince öbürü başlar -> kesintisiz)
function setupBand() {
  const bar = $("logobar");
  if (!bar || $("lbBand")) return;
  const band = el("div", "lb-band"), track = el("div", "lb-track");
  band.id = "lbBand"; band.setAttribute("aria-hidden", "true"); band.append(track); bar.prepend(band);
  const word = () => { const s = el("span"); [..."WORTHVVHILE"].forEach((ch, i) => s.append(el("b", i % 2 ? "r" : "g", ch))); return s; };
  const reps = Math.max(6, Math.ceil(Math.max(screen.width, innerWidth) / 260) + 1);
  for (let half = 0; half < 2; half++) for (let i = 0; i < reps; i++) track.append(word());
  const onScroll = () => bar.classList.toggle("scrolled", scrollY > 40);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
}
function setupChrome() {
  setupBand();
  const sel = $("lang");
  sel.replaceChildren(...Object.entries(I18N.LANGS).map(([k, [name]]) => { const o = el("option", "", name); o.value = k; return o; }));
  sel.value = I18N.lang;
  sel.onchange = () => { I18N.set(sel.value); store.set("lang", sel.value); renderAll(); };
  $("theme").onclick = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme !== "dark";
    const apply = () => {
      if (dark) root.dataset.theme = "dark"; else delete root.dataset.theme;
      store.set("theme", dark ? "dark" : "light");
      renderChromeText();
    };
    // Tema yumuşak geçsin: destekleyen tarayıcıda tüm sayfa çapraz solar, diğerlerinde renkler geçişle değişir
    const still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) return apply();
    if (document.startViewTransition) { document.startViewTransition(apply); return; }
    root.classList.add("theme-anim");
    apply();
    setTimeout(() => root.classList.remove("theme-anim"), 650);
  };
}
function renderChromeText() {
  document.documentElement.lang = I18N.lang;
  $("t_title").title = t("subtitle");  // logo görsel; kapsam bilgisi ipucu olarak
  const dark = document.documentElement.dataset.theme === "dark";
  $("theme").textContent = dark ? "☀ " + t("theme_light") : "☾ " + t("theme_dark");
  $("theme").setAttribute("aria-pressed", dark);
  $("lang").setAttribute("aria-label", t("language"));
  if (typeof paintInstallRow === "function") paintInstallRow();
  if ($("setTitle")) { $("setTitle").textContent = t("settings"); $("setLangL").textContent = t("language"); $("setCcyL").textContent = t("currency"); $("setBtn").setAttribute("aria-label", t("settings")); $("setBtn").title = t("settings"); }
  $("q").placeholder = t("search_ph");
  $("go").textContent = t("analyze");
  $("disclaimer").textContent = t("disclaimer");
  const cr = $("credits");
  if (cr) {
    cr.replaceChildren(t("credit_data") + " ", link("CoinGecko", "https://www.coingecko.com"), ", ", link("Binance", "https://www.binance.com"), ", ", link("Yahoo Finance", "https://finance.yahoo.com"), ", ", link("CoinMarketCap", "https://coinmarketcap.com"), ". " + t("credit_note"));
  }
  if (typeof trackNav === "function") trackNav();
  $("updated").textContent = LATEST ? t("updated", { time: time(LATEST.generated_at) }) : "";
  const fg = $("fg"); fg.replaceChildren();
  fg.title = t("fg_title");
  if (SENT) for (const [k, key] of [["crypto", "fg_crypto"], ["stocks", "fg_stocks"]]) {
    const v = SENT[k];
    if (!v) continue;
    const c = el("span", "fgchip"), bar = el("span", "fgbar"), mark = el("i");
    mark.style.left = v.value + "%"; bar.append(mark);
    const lab = t("fg_" + String(v.label).toLowerCase());
    c.append(el("span", "muted", t(key)), el("b", "", v.value), bar, el("span", "", lab));
    c.title = t("fg_title") + " · " + v.source + (v.prev != null ? " · " + v.prev : "");
    fg.append(c);
  }
  const b = $("banner"); b.replaceChildren();
  if (LATEST && LATEST.demo) b.append(el("div", "banner", t("demo")));
  if (LATEST && LATEST.errors && LATEST.errors.length) {
    const d = el("details", "banner"); d.append(el("summary", "", t("errors", { list: LATEST.errors.length })), el("div", "muted", LATEST.errors.join(" · ")));
    b.append(d);
  }
}

// ---------------------------------------------------------------- ana ekran
function renderHome() {
  const v = $("view"); v.replaceChildren();
  v.append(guidePanel());
  if (typeof pfHomePanel === "function") { const pp = pfHomePanel(); if (pp) v.append(pp); }
  if (typeof myWatchPanel === "function") v.append(myWatchPanel());
  if (!LATEST) { v.append(el("div", "banner", t("load_fail"))); return; }
  // en güçlü 5 alım / 5 satım
  const p = el("section", "panel"), head = el("div", "panel-head");
  const byModel = LATEST.rank.coins.by === "model";
  head.append(el("h2", "", t("picks_title")), el("span", "muted", t(byModel ? "picks_note_model" : "picks_note", { n: LATEST.rank.coins.scanned, m: LATEST.rank.stocks.scanned })));
  const grid = el("div", "picks");
  for (const [kind, side] of [["coins", "buy"], ["coins", "sell"], ["stocks", "buy"], ["stocks", "sell"]]) {
    const box = el("div"); box.append(el("h3", "", t(`picks_${kind}_${side}`)));
    const list = LATEST.rank[kind][side], ul = el("ul", "plist");
    if (!list.length) ul.append(el("li", "muted", t("picks_none")));
    for (const a of list) {
      const li = el("li"), aa = el("a"); aa.href = "#/a/" + a.file;
      const nm = el("span", "nm", a.name); nm.append(el("small", "", a.symbol.replace(/-USD$/, "")));
      const ch = chgSpan(a.change_pct);
      if (typeof markLive === "function") markLive(ch, a, "chg");
      aa.append(typeof starButton === "function" ? starButton(a) : el("span"), nm, ch, sigWithPill(a.composite, a.signal, a.edge, a.pick));
      if (a.pick === "lean") li.classList.add("lean");
      li.append(aa); ul.append(li);
    }
    box.append(ul); grid.append(box);
  }
  p.append(head, grid); v.append(p);

  for (const sec of SECTIONS) {
    const list = LATEST.sections[sec] || [];
    if (!list.length) continue;
    const h = el("div", "sec"); h.id = "sec-" + sec; h.append(el("h2", "", t(sec === "watch" ? "sec_ghwatch" : "sec_" + sec)));
    v.append(h);
    if (sec === "fx" && LATEST.fx) v.append(fxPanel(LATEST.fx));
    if (sec === "crypto") v.append(mcapPanel());
    const cards = el("div", "cards");
    list.forEach((a) => cards.append(card(a)));
    v.append(cards);
  }
  const fp = foldPanel(perfPanel());
  const tl = el("p", "track-link"), ta = el("a", "", t("track_link")); ta.href = "#/sicil"; tl.append(ta);
  fp.querySelector(".fold-body").prepend(tl);
  v.append(fp);
}
// Kartlardaki mini grafik: son 30 günün kapanışları (yükselişte yeşil, düşüşte kırmızı)
function sparkline(vals) {
  if (!vals || vals.length < 2) return null;
  const W = 120, H = 28, mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * W).toFixed(1)},${(H - 2 - (v - mn) / rg * (H - 4)).toFixed(1)}`).join(" ");
  const up = vals[vals.length - 1] >= vals[0];
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "spark", preserveAspectRatio: "none", "aria-hidden": "true" });
  svg.append(svgEl("polyline", { points: pts, fill: "none", stroke: up ? "var(--up)" : "var(--down)", "stroke-width": "1.6",
    "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round", "stroke-linecap": "round" }));
  return svg;
}
// Canlı sinyal sicili: modelin gerçek zamanlı sonuçları (data/track.json, saatlik güncellenir)
async function renderTrack() {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const h = el("div", "sec market-head"); h.append(el("h2", "", t("track_title"))); v.append(h);
  const note = el("p", "muted", t("track_note")); v.append(note);
  let T = null;
  try { T = await fetch("data/track.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)); } catch (e) { /* yok */ }
  if (location.hash !== "#/sicil") return;
  if (!T || !T.since) { const p = el("section", "panel"); p.append(el("p", "", t("track_empty"))); v.append(p); return; }
  note.textContent = t("track_note") + " " + t("track_since", { date: T.since });
  const HL = (k) => t("h_" + k);
  const pctOrDash = (x) => (x == null ? "–" : nf(x, 1) + "%");
  const sp = el("section", "panel"), tb = el("table"), hr = el("tr");
  [t("track_h"), t("track_done"), t("track_hit"), t("track_avg"), t("track_open")].forEach((x) => hr.append(el("th", "", x)));
  tb.append(hr);
  const row = (label, s) => {
    const tr = el("tr"); tr.append(el("td", "", label), el("td", "num", String(s.n)));
    const hit = el("td", "num"); hit.append(el("b", s.hit == null ? "muted" : s.hit >= 50 ? "up" : "down", pctOrDash(s.hit))); tr.append(hit);
    tr.append(el("td", "num " + (s.avg > 0 ? "up" : s.avg < 0 ? "down" : "muted"), s.avg == null ? "–" : pct(s.avg)), el("td", "num", String(s.open)));
    return tr;
  };
  HZ.forEach((k) => T.by_horizon[k] && tb.append(row(HL(k), T.by_horizon[k])));
  tb.append(row(t("track_total"), T.total));
  const sc = el("div", "scroll"); sc.append(tb); sp.append(sc); v.append(sp);
  const list = (title, items, done) => {
    const p = el("section", "panel"), hd = el("div", "panel-head"); hd.append(el("h2", "", title), el("span", "muted", String(items.length)));
    p.append(hd);
    if (!items.length) {
      const first = T.open.map((r) => r.due).sort()[0];
      p.append(el("p", "muted", done ? t("track_none_yet", { date: first || "–" }) : t("picks_none")));
      return p;
    }
    const ul = el("ul", "plist trk");
    items.forEach((r) => {
      const li = el("li"), a = el("a"); a.href = "#/s/" + encodeURIComponent(r.s);
      const nm = el("span", "nm", r.n); nm.append(el("small", "", r.s.replace(/-USD$/, "") + " · " + HL(r.h) + " · " + r.d));
      const px = el("span", "muted num", money(r.px, r.s, r.g) + (done ? " → " + money(r.exit, r.s, r.g) : ""));
      const res = done ? el("span", "num " + (r.hit ? "up" : "down"), (r.hit ? "✓ " : "✗ ") + pct(r.ret)) : el("span", "muted", t("track_due", { date: r.due }));
      a.append(nm, pill(r.sig), px, res); li.append(a); ul.append(li);
    });
    p.append(ul);
    return p;
  };
  v.append(list(t("track_recent"), T.recent, true), list(t("track_pending"), T.open, false));
}
// Tek piyasa görünümü (☰ menüden): yalnızca o piyasanın varlıkları
function renderMarket(sec) {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  if (!LATEST) { v.append(el("div", "banner", t("load_fail"))); return; }
  const list = LATEST.sections[sec] || [];
  const total = list.length + ((LATEST.more && LATEST.more[sec]) || []).length;
  const h = el("div", "sec market-head"); h.append(el("h2", "", t(sec === "watch" ? "sec_ghwatch" : "sec_" + sec)), el("span", "muted", t("market_count", { n: total })));
  v.append(h);
  if (sec === "fx" && LATEST.fx) v.append(fxPanel(LATEST.fx));
  if (sec === "crypto") v.append(mcapPanel());
  const more = (LATEST.more && LATEST.more[sec]) || [];
  if (!list.length && !more.length) { v.append(el("p", "muted", t("picks_none"))); return; }
  const cards = el("div", "cards");
  list.forEach((a) => cards.append(card(a)));
  v.append(cards);
  if (more.length) {
    const h2 = el("div", "sec"); h2.append(el("h2", "", t("market_more")), el("span", "muted", t("market_count", { n: more.length })));
    const c2 = el("div", "cards");
    more.forEach((a) => c2.append(card(a)));
    v.append(h2, c2);
  }
}
function sigWithPill(score, sig, edge, pick) {
  const s = el("span");
  if (edge != null && pick === "lean") { s.append(el("span", "pill wait", t("candidate")), el("span", "muted num", " " + sgn(Math.round(edge * 10) / 10))); s.title = t("lean_tip", { v: sgn(Math.round(edge * 10) / 10) }); }
  else if (edge != null) { s.append(pill(sig), el("span", "muted num", " " + nf(Math.abs(edge), 1))); s.title = t("strength_long", { v: nf(Math.abs(edge), 1) }); }
  else s.append(pill(sig), el("span", "muted num", " " + sgn(score)));
  return s;
}
// "**kalın** metin" -> <b>kalın</b> metin (çeviriler düz metin kalır)
function boldText(text) {
  const f = document.createDocumentFragment();
  text.split("**").forEach((part, i) => f.append(i % 2 ? el("b", "", part) : document.createTextNode(part)));
  return f;
}
function guidePanel() {
  const b = el("button", "btn guidebtn", "ⓘ " + t("guide_title")); b.type = "button";
  b.onclick = openGuide;
  return b;
}
function openGuide() {
  const d = el("dialog", "guide-dlg");
  const x = el("button", "btn x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("menu_close")); x.onclick = () => closeDialog(d);
  const ul = el("ul");
  for (const k of ["guide_price", "guide_signal", "guide_prob", "guide_strength", "guide_fg", "guide_use"]) { const li = el("li"); li.append(boldText(t(k, { L: t("sig_long"), S: t("sig_short"), W: t("sig_wait") }))); ul.append(li); }
  d.append(x, el("h2", "", t("guide_title")), ul, el("p", "muted", t("guide_note")));
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });  // dışına tıklayınca kapanır
  d.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(d); });  // Esc
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  if (d.animate) d.animate([{ opacity: 0, transform: "translateY(10px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2, .8, .2, 1)" });
}
// Pencere kapanırken yumuşakça söner
function closeDialog(d) {
  if (d.dataset.closing) return;
  d.dataset.closing = "1";
  if (!d.animate) return d.close();
  const a = d.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(6px) scale(.98)" }], { duration: 180, easing: "ease-in", fill: "forwards" });
  let done = false;
  const fin = () => { if (!done) { done = true; d.close(); } };
  a.onfinish = fin; setTimeout(fin, 260);
}
// Kartlardaki vade satırları: başlık + olasılık (üstüne gelince açıklama)
function miniHead() { const r = el("div", "mhead"); r.append(el("span", "", ""), el("span", "", t("chance_up"))); return r; }
function probSpan(k, p, sig) {
  const s = el("span"); s.title = t("prob_tip", { h: t("dur_" + k), p: nf(100 * p, 0) });
  s.append(el("span", "muted num", nf(100 * p, 0) + "% "), pill(sig));
  return s;
}
function chgSpan(v) { const c = el("span", "num " + (v > 0 ? "up" : v < 0 ? "down" : "muted"), pct(v)); c.title = t("chg_tip"); return c; }
function card(a) {
  const c = el("a", "card"); c.href = "#/a/" + a.file;
  const top = el("div", "top"), nm = el("strong", "", a.name);
  if (a.user) nm.append(el("span", "badge", "★"));
  if (typeof starButton === "function") nm.append(starButton(a));
  top.append(nm, pill(a.view || a.signal));
  const price = el("div", "price num", money(a.price, a.symbol, a.group) + " ");
  const chg = chgSpan(a.change_pct); chg.style.fontSize = "13px";
  price.append(chg);
  if (typeof markLive === "function") markLive(price, a, "price");
  const minis = el("div", "minis");
  if (HZ.some((k) => a.h[k] && a.h[k].p != null)) minis.append(miniHead());
  for (const k of HZ) {
    const r = el("div"); r.append(el("span", "muted", t("h_" + k)));
    const h = a.h[k];
    if (h && h.p != null) r.append(probSpan(k, h.p, h.v || h.s));
    else r.append(h ? sigSpan(h.c) : el("span", "muted", "–"));
    minis.append(r);
  }
  const sp = sparkline(a.spark);
  c.append(top, el("div", "muted", a.symbol + " · " + t("g_" + a.group)), price);
  if (sp) c.append(sp);
  c.append(minis);
  return c;
}
// ---------------------------------------------------------------- toplam kripto piyasa değeri (CoinGecko /global, saatlik toplanır)
let MCAP_P = null;
const loadMcap = () => (MCAP_P = MCAP_P || fetch("data/crypto_mcap.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const MCAP_RANGES = [["1w", 7], ["1m", 30], ["3m", 91], ["1y", 365]];
function mcapPanel() {
  const p = el("section", "panel mcap"); p.hidden = true;
  loadMcap().then((M) => {
    if (!M || !M.total || !document.body.contains(p)) return;
    const head = el("div", "panel-head"), stats = el("div", "mcap-stats");
    head.append(el("h2", "", t("mcap_title")));
    const big = el("b", "num mcap-big", compactMoney(M.total, "USD"));
    const chg = M.chg24 != null ? chgSpan(Math.round(M.chg24 * 100) / 100) : "";
    const s1 = el("div", "mcap-main"); s1.append(big, " ", chg, el("span", "muted", " " + t("mcap_chg")));
    const st = (lab, val) => { const d = el("span", "muted"); d.append(lab + " ", el("b", "num", val)); return d; };
    stats.append(s1);
    if (M.vol24 != null) stats.append(st(t("mcap_vol"), compactMoney(M.vol24, "USD")));
    if (M.btc_dom != null) stats.append(st(t("mcap_dom"), nf(M.btc_dom, 1) + "%"));
    let rng = store.get("mcapRng") || "3m";
    const box = el("div", "mcap-chart"), note = el("p", "muted mcap-note");
    const seg = segGroup(t("ch_range"), MCAP_RANGES.map(([k]) => [k, t("rng_" + k)]), rng, (k) => { rng = k; store.set("mcapRng", k); draw(); });
    head.append(seg);
    const src = el("p", "muted info-src"); src.append(t("credit_data") + " ", link("CoinGecko", "https://www.coingecko.com"), " · " + time(M.generated_at));
    const draw = () => {
      const days = (MCAP_RANGES.find((x) => x[0] === rng) || MCAP_RANGES[2])[1];
      const cut = Date.now() - days * 864e5;
      const pick = (rows) => rows.map(([d, v, e]) => ({ t: Date.parse(d), v, e: !!e })).filter((x) => x.t >= cut && x.v > 0);
      const hourly = pick((M.hourly || []).map(([d, v]) => [d, v, 0]));
      let pts = rng === "1w" && hourly.length > 24 ? hourly : pick(M.daily || []);
      if (pts.length < 8 && hourly.length > pts.length) pts = hourly;  // geçmiş henüz kuruluyorsa saatlik noktalar
      box.replaceChildren(); note.textContent = "";
      if (pts.length < 2) { box.append(el("p", "muted", t("insufficient"))); return; }
      const W = 600, H = 170, mn = Math.min(...pts.map((x) => x.v)), mx = Math.max(...pts.map((x) => x.v)), pad = (mx - mn) * 0.08 || mx * 0.01;
      const lo = mn - pad, hi = mx + pad, t0 = pts[0].t, t1 = pts[pts.length - 1].t;
      const X = (x) => ((x - t0) / (t1 - t0 || 1)) * W, Y = (v) => H - ((v - lo) / (hi - lo)) * H;
      const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img", "aria-label": t("mcap_title") });
      [0.25, 0.5, 0.75].forEach((f) => svg.append(svgEl("line", { x1: 0, x2: W, y1: H * f, y2: H * f, stroke: "var(--grid)", "stroke-width": 1, "vector-effect": "non-scaling-stroke" })));
      const line = (arr, dash) => svgEl("polyline", { points: arr.map((x) => X(x.t).toFixed(1) + "," + Y(x.v).toFixed(1)).join(" "), fill: "none", stroke: "var(--s1)", "stroke-width": 2,
        "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round", "stroke-linecap": "round", ...(dash ? { "stroke-dasharray": "4 4", opacity: 0.75 } : {}) });
      const lastEst = pts.map((x) => x.e).lastIndexOf(true);
      if (lastEst >= 0) { svg.append(line(pts.slice(0, lastEst + 2), true)); note.textContent = t("mcap_est"); }
      if (lastEst + 1 < pts.length - 1) svg.append(line(pts.slice(Math.max(0, lastEst + 1)), false));
      const cross = svgEl("line", { y1: 0, y2: H, stroke: "var(--text-3)", "stroke-width": 1, "vector-effect": "non-scaling-stroke", visibility: "hidden" });
      svg.append(cross);
      const axis = el("div", "mcap-axis num muted"); axis.append(el("span", "", compactMoney(hi, "USD")), el("span", "", compactMoney(lo, "USD")));
      const dot = el("i", "mcap-dot"), tip = el("div", "mcap-tip num"); dot.hidden = tip.hidden = true;
      const wrap = el("div", "mcap-plot"); wrap.append(svg, dot, tip, axis);
      const dfmt = (ms) => new Date(ms).toLocaleString(I18N.locale, rng === "1w" ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
      const move = (ev) => {
        const r = svg.getBoundingClientRect(), cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) / r.width * W;
        let i = 0, best = Infinity; pts.forEach((x, j) => { const d = Math.abs(X(x.t) - cx); if (d < best) { best = d; i = j; } });
        const q = pts[i], px = X(q.t) / W * r.width, py = Y(q.v) / H * r.height;
        cross.setAttribute("x1", X(q.t)); cross.setAttribute("x2", X(q.t)); cross.setAttribute("visibility", "visible");
        dot.hidden = tip.hidden = false; dot.style.left = px + "px"; dot.style.top = py + "px";
        tip.textContent = dfmt(q.t) + " · " + compactMoney(q.v, "USD") + (q.e ? " *" : "");
        tip.style.left = Math.min(Math.max(px, 70), r.width - 70) + "px";
      };
      const leave = () => { cross.setAttribute("visibility", "hidden"); dot.hidden = tip.hidden = true; };
      wrap.addEventListener("pointermove", move); wrap.addEventListener("pointerleave", leave);
      box.append(wrap);
    };
    p.replaceChildren(head, stats, box, note, src);
    p.hidden = false;
    draw();
  });
  return p;
}

function fxPanel(fx) {
  const p = el("section", "panel"), head = el("div", "panel-head");
  head.append(el("h3", "", t("fx_matrix")), el("span", "muted", t("fx_note")));
  const tb = el("table"), hr = el("tr"); hr.append(el("th", "", ""));
  fx.ccys.forEach((c) => hr.append(el("th", "", c))); tb.append(hr);
  for (const a of fx.ccys) {
    const tr = el("tr"); tr.append(el("th", "", a));
    for (const b of fx.ccys) {
      const td = el("td", "num");
      if (a === b) td.textContent = "–";
      else {
        const r = fx.rates[a][b], c = fx.change_pct[a][b];
        td.append(document.createTextNode(r >= 100 ? nf(r, 2) : r >= 1 ? nf(r, 4) : Number(r).toLocaleString(I18N.locale, { maximumSignificantDigits: 4 })));
        td.append(el("small", c > 0 ? "up" : c < 0 ? "down" : "muted", pct(c)));
      }
      tr.append(td);
    }
    tb.append(tr);
  }
  const s = el("div", "scroll"); s.append(tb);
  p.append(head, s);
  return p;
}
function modelPanel(M) {
  const p = el("section", "panel"), head = el("div", "panel-head");
  head.append(el("h2", "", t("perfm_title")), el("span", "muted", t("perfm_trained", { time: time(M.trained_at) })));
  p.append(head, el("p", "muted", t("perfm_note")));
  const cell = (st) => {
    const td = el("td", "num");
    if (!st || st.hit == null) { td.textContent = "–"; return td; }
    const b = el("b", st.ok ? (st.hit > st.base ? "up" : "") : "muted", nf(st.hit, 1) + "%");
    td.append(b, el("small", "muted", t("perfm_always") + " " + nf(st.base, 1) + "% · n=" + st.n.toLocaleString(I18N.locale) + (st.ok ? "" : " · " + t("perfm_off"))));
    return td;
  };
  for (const k of HZ) {
    const hm = M.horizons[k];
    if (!hm) continue;
    p.append(el("h3", "", t("h_" + k) + " · " + t("hd_" + k) + " · " + fwdText(k)));
    const tb = el("table"), hr = el("tr");
    [t("perfm_market"), t("perfm_long"), t("perfm_short"), t("perfm_cover")].forEach((x) => hr.append(el("th", "", x)));
    tb.append(hr);
    for (const g of ["crypto", "us", "bist", "commodity", "fx", "all"]) {
      const st = hm.groups[g];
      if (!st) continue;
      const tr = el("tr");
      tr.append(el("td", "", t("g_" + g)), cell(st.long), cell(st.short), el("td", "num", nf(st.cover, 0) + "%"));
      tb.append(tr);
    }
    const sc = el("div", "scroll"); sc.append(tb); p.append(sc);
  }
  return p;
}
// Paneli açılır-kapanır düğmeye çevirir: başlık düğme olur, içerik altında açılır (kapalı başlar)
function foldPanel(p) {
  const h2 = p.querySelector(".panel-head h2");
  const d = el("details", "panel fold");
  const s = el("summary");
  s.append(el("span", "fold-title", h2 ? h2.textContent : ""), el("span", "chev", "▾"));
  if (h2) h2.remove();
  const body = el("div", "fold-body");
  body.append(...p.childNodes);
  d.append(s, body);
  return d;
}
function perfPanel() {
  if (LATEST.model) return modelPanel(LATEST.model);
  const p = el("section", "panel"), head = el("div", "panel-head");
  head.append(el("h2", "", t("perf_title")));
  p.append(head, el("p", "muted", t("perf_note")));
  const g = el("div", "perf");
  for (const k of HZ) {
    const x = LATEST.performance && LATEST.performance[k];
    if (!x) continue;
    const b = el("div");
    b.append(el("h3", "", t("h_" + k) + " · " + t("hd_" + k)));
    const row = el("div", "perf");
    const s1 = el("div", "stat"); s1.append(el("span", "muted", t("perf_hit")), el("b", "num", x.hit == null ? "–" : nf(x.hit, 1) + "%"));
    const s2 = el("div", "stat"); s2.append(el("span", "muted", t("perf_ic")), el("b", "num", nf(x.ic, 3)));
    row.append(s1, s2);
    b.append(row, el("div", "muted", t("perf_assets", { a: x.assets, n: x.samples.toLocaleString(I18N.locale), fwd: fwdText(k) })),
      el("div", "muted", t("perf_beat", { k: x.beat_base, a: x.assets })));
    b.append(bucketChart(x.buckets));
    g.append(b);
  }
  p.append(g, el("p", "muted", t("perf_read")));
  return p;
}

// Skor bölgesine göre ortalama ileri getiri: yatay çubuklar, sıfır çizgisi ortada, değerler etiketli.
// Skor bölgelerine göre geçmiş getiri. Çubuklar tüm dönemlerin ortalamasına göre farkı gösterir:
// ortalamadan iyi = yeşil, kötü = kırmızı. (Mutlak getiriye göre boyamak, genel olarak yükselen bir varlıkta
// her bölgeyi yeşil gösterip asıl bilgiyi, yani bölgeler arasındaki farkı gizliyordu.)
function bucketChart(buckets, opt = {}) {
  const labs = ["strong_up", "up", "neutral", "down", "strong_down"].filter((l) => buckets[l]);
  const tot = labs.reduce((s, l) => s + buckets[l].n, 0) || 1;
  const base = opt.base != null ? opt.base : labs.reduce((s, l) => s + buckets[l].mean * buckets[l].n, 0) / tot;
  const W = 340, rowH = 22, H = labs.length * rowH + 6, L = 96, R = 104;
  const mx = Math.max(...labs.map((l) => Math.abs(buckets[l].mean - base)), 0.01);
  const mid = L + (W - L - R) / 2, half = (W - L - R) / 2;
  const box = el("div", "bkt");
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": t("bt_rel") });
  svg.append(svgEl("line", { x1: mid, x2: mid, y1: 0, y2: H, stroke: "var(--text-3)", "stroke-dasharray": "2 3" }));
  labs.forEach((l, i) => {
    const b = buckets[l], d = b.mean - base, y = 3 + i * rowH, w = Math.max(1.5, (Math.abs(d) / mx) * half);
    const now = opt.current === l;
    if (now) svg.append(svgEl("rect", { x: 0, y: y + 1, width: W, height: rowH - 2, rx: 4, fill: "var(--flat-bg)" }));
    const name = svgEl("text", { x: 4, y: y + 14, class: "lbl" + (now ? " now" : "") }); name.textContent = t("lab_" + l) + (now ? " ◂" : ""); svg.append(name);
    const rect = svgEl("rect", { x: d >= 0 ? mid : mid - w, y: y + 4, width: w, height: 12, rx: 3, fill: d >= 0 ? "var(--up)" : "var(--down)" });
    const tt = svgEl("title", {}); tt.textContent = `${t("lab_" + l)}: ${t("bt_avg")} ${pct(b.mean)} (${t("bt_vs_base")} ${pct(Math.round(d * 100) / 100)}) · ${t("bt_rose")} ${nf(b.up, 1)}% · n=${b.n}`;
    rect.append(tt); svg.append(rect);
    const val = svgEl("text", { x: W - 4, y: y + 14, "text-anchor": "end" }); val.textContent = pct(b.mean) + " · " + nf(b.up, 0) + "%↑"; svg.append(val);
  });
  box.append(svg, el("div", "muted bkt-base", t("bt_base", { v: pct(Math.round(base * 100) / 100) })));
  if (opt.ic != null) {
    const key = opt.ic <= -0.05 ? "bt_ic_neg" : opt.ic >= 0.05 ? "bt_ic_pos" : "bt_ic_flat";
    box.append(el("p", "bkt-read " + (key === "bt_ic_neg" ? "warn" : ""), t(key)));
  }
  return box;
}

// ---------------------------------------------------------------- varlık sayfası
async function openAsset(file) {
  const v = $("view"); v.replaceChildren(el("p", "muted", t("loading")));
  try {
    const r = await fetch("data/assets/" + encodeURIComponent(file) + ".json", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    CURRENT = await r.json();
    CURRENT.file = file;
  } catch (e) { v.replaceChildren(el("div", "banner", t("not_found"))); return; }
  renderAsset(CURRENT);
}

function renderAsset(a) {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const head = el("div", "ahead"), left = el("div");
  const h = el("h2", "", a.name); h.style.fontSize = "22px";
  if (a.live) h.append(el("span", "badge", t("live")));
  if (typeof starButton === "function") h.append(starButton(a));
  if (typeof pfButton === "function") h.append(pfButton(a));
  if (typeof shareButton === "function") h.append(shareButton(a));
  left.append(h, el("div", "muted", a.symbol + (a.group ? " · " + t("g_" + a.group) : "")));
  const right = el("div"), price = el("span", "price num", money(a.price, a.symbol, a.group) + " ");
  price.append(chgSpan(a.change_pct));
  if (typeof markLive === "function") markLive(price, a, "price");
  right.append(price, el("div", "muted", a.live_at ? t("live_at", { time: time(a.live_at), src: t(a.source === "binance" ? "src_binance_s" : "src_yahoo_s") })
    : a.generated_at ? t("updated", { time: time(a.generated_at) }) : ""));
  head.append(left, right); v.append(head);
  v.append(infoPanel(a), signalPanel(a), assetTrackPanel(a), chartPanel(a), typeof comparePanel === "function" ? comparePanel(a) : "", horizonsGrid(a), newsPanel(a), sourcesPanel(a));
  requestAnimationFrame(() => drawChart(a));
}

// ---------------------------------------------------------------- bilgi kartı: piyasa değeri, hacim, arz…
let INFO = null, INFO_P = null;
function loadInfo() {
  if (!INFO_P) INFO_P = fetch("data/info.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => (INFO = j));
  return INFO_P;
}
function compactNum(v, frac = 2) {
  return v == null ? "–" : new Intl.NumberFormat(I18N.locale, { notation: "compact", maximumFractionDigits: frac }).format(v);
}
function compactMoney(v, from) {
  if (v == null) return "–";
  const c = from ? convert(v, from) : null;
  const ccy = c != null ? CCY : from;
  const sym = ccy ? (CCY_SYM[ccy] || ccy + " ") : "";
  return sym + compactNum(c != null ? c : v);
}
const INFO_I = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 7.2v4M8 4.8v.01" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
function infoPanel(a) {
  const p = el("section", "panel info-panel"); p.hidden = true;
  loadInfo().then((j) => {
    const d = j && j.items && j.items[a.symbol];
    if (!d || !document.body.contains(p)) return;
    const coin = d.src === "coingecko", from = coin ? "USD" : d.currency || nativeCcy(a.symbol, a.group);
    const unit = coin ? " " + a.symbol.replace(/\d*-USD$/, "") : "";
    const head = el("div", "panel-head");
    const h = el("h2", "", t("info_title"));
    if (d.rank) h.append(el("span", "rankpill", "#" + d.rank));
    head.append(h);
    const rows = [];
    const add = (key, val, extra) => { if (val == null || val === "–") return; rows.push([key, val, extra]); };
    const chg = (x) => { if (x == null) return null; const s = el("span", "num " + (x > 0 ? "up" : x < 0 ? "down" : "muted"), (x > 0 ? "▲ " : x < 0 ? "▼ " : "") + nf(Math.abs(x), 2) + "%"); return s; };
    if (coin) {
      add("mcap", compactMoney(d.market_cap, from), chg(d.mcap_chg));
      add("vol24", compactMoney(d.volume, from));
      if (d.vol_mcap != null) add("vol_mcap", nf(d.vol_mcap, 2) + "%");
      add("fdv", d.fdv ? compactMoney(d.fdv, from) : null);
      if (d.circ != null) {
        const ring = d.max ? (() => { const f = Math.max(0, Math.min(1, d.circ / d.max)), r = 6, c = 2 * Math.PI * r;
          const sv = svgEl("svg", { viewBox: "0 0 16 16", width: 15, height: 15, class: "ring" });
          sv.append(svgEl("circle", { cx: 8, cy: 8, r, fill: "none", stroke: "var(--line)", "stroke-width": 2.4 }),
            svgEl("circle", { cx: 8, cy: 8, r, fill: "none", stroke: "var(--s1)", "stroke-width": 2.4, "stroke-dasharray": `${(f * c).toFixed(2)} ${c.toFixed(2)}`, transform: "rotate(-90 8 8)", "stroke-linecap": "round" }));
          const w = el("span", "ringwrap"); w.title = t("circ_of_max", { p: nf(100 * f, 1) }); w.append(sv); return w; })() : null;
        add("circ", compactNum(d.circ) + unit, ring);
      }
      add("total_sup", d.total != null ? compactNum(d.total) + unit : null);
      add("max_sup", d.max != null ? compactNum(d.max) + unit : "∞");
      add("high24", d.high24 != null ? money(d.high24, a.symbol, a.group) : null);
      add("low24", d.low24 != null ? money(d.low24, a.symbol, a.group) : null);
      if (d.ath != null) add("ath", money(d.ath, a.symbol, a.group), chg(d.ath_chg));
    } else {
      add("mcap", d.market_cap ? compactMoney(d.market_cap, from) : null);
      add("volume", d.volume != null ? compactNum(d.volume) : null);
      add("avg_vol", d.avg_volume != null ? compactNum(d.avg_volume) : null);
      add("pe", d.pe != null ? nf(d.pe, 2) : null);
      add("fwd_pe", d.fwd_pe != null ? nf(d.fwd_pe, 2) : null);
      add("eps", d.eps != null ? fmtP(d.eps) : null);
      add("div_yield", d.div_yield != null ? nf(d.div_yield, 2) + "%" : null);
      add("beta", d.beta != null ? nf(d.beta, 2) : null);
      add("high52", d.high52 != null ? money(d.high52, a.symbol, a.group) : null);
      add("low52", d.low52 != null ? money(d.low52, a.symbol, a.group) : null);
      add("shares", d.shares != null ? compactNum(d.shares) : null);
      if (d.sector) add("sector", d.sector + (d.industry ? " · " + d.industry : ""));
    }
    if (!rows.length) return;
    const dl = el("dl", "info-grid");
    rows.forEach(([key, val, extra]) => {
      const dt = el("dt", "", t("inf_" + key));
      const tip = I18N.has ? (I18N.has("tip_" + key) ? t("tip_" + key) : "") : t("tip_" + key);
      if (tip && tip !== "tip_" + key) { const i = el("span", "itip"); i.innerHTML = INFO_I; i.title = tip; i.tabIndex = 0; i.setAttribute("aria-label", tip); dt.append(i); }
      const dd = el("dd", "num"); dd.append(val); if (extra) dd.append(" ", extra);
      dl.append(dt, dd);
    });
    // CoinGecko ücretsiz planı bağlantılı "Data provided by CoinGecko" atfı istiyor
    const src = el("p", "muted info-src");
    src.append(t("credit_data") + " ", coin ? link("CoinGecko", "https://www.coingecko.com") : link("Yahoo Finance", "https://finance.yahoo.com"), " · " + time(d.at));
    p.replaceChildren(head, dl, src);
    p.hidden = false;
    p.animate && !reduceMotion() && p.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "ease-out" });
  });
  return p;
}

// ---------------------------------------------------------------- varlığın kendi sinyal sicili
let TRACK_P = null;
const loadTrack = () => (TRACK_P = TRACK_P || fetch("data/track.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
function assetTrackPanel(a) {
  const p = el("section", "panel atrack"); p.hidden = true;
  loadTrack().then((T) => {
    if (!T || !T.since || !document.body.contains(p)) return;
    const A = T.by_asset && T.by_asset[a.symbol];
    const head = el("div", "panel-head"), all = el("a", "muted", t("track_asset_all")); all.href = "#/sicil";
    head.append(el("h2", "", t("track_asset_title")), all);
    p.replaceChildren(head);
    if (!A || !A.items || !A.items.length) {
      p.append(el("p", "muted", t("track_asset_none")));
    } else {
      const sum = el("div", "atrack-sum");
      const stat = (lab, val, cls) => { const d = el("div", "stat"); d.append(el("span", "muted", lab), el("b", "num " + (cls || ""), val)); return d; };
      sum.append(stat(t("track_done"), String(A.n)),
        stat(t("track_hit"), A.hit == null ? "–" : nf(A.hit, 1) + "%", A.hit == null ? "muted" : A.hit >= 50 ? "up" : "down"),
        stat(t("track_avg"), A.avg == null ? "–" : pct(A.avg), A.avg > 0 ? "up" : A.avg < 0 ? "down" : "muted"),
        stat(t("track_open"), String(A.open)));
      const ul = el("ul", "plist trk");
      A.items.forEach((r) => {
        const li = el("li"), row = el("div", "trow");
        const nm = el("span", "nm", t("h_" + r.h)); nm.append(el("small", "", r.d));
        const done = r.exit != null;
        const px = el("span", "muted num", money(r.px, a.symbol, a.group) + (done ? " → " + money(r.exit, a.symbol, a.group) : ""));
        const res = done ? el("span", "num " + (r.hit ? "up" : "down"), (r.hit ? "✓ " : "✗ ") + pct(r.ret)) : el("span", "muted", t("track_due", { date: r.due }));
        row.append(nm, pill(r.sig), px, res); li.append(row); ul.append(li);
      });
      p.append(sum, ul);
    }
    p.hidden = false;
  });
  return p;
}

function meter(score, label) {
  const m = el("div", "meter"); m.setAttribute("role", "img"); m.setAttribute("aria-label", label + " " + sgn(score) + " (−100 … +100)");
  const dot = el("div", "dot"); dot.style.left = (50 + score / 2) + "%";
  m.append(el("div", "track"), el("div", "zone"), el("div", "mid"), dot);
  return m;
}

function signalPanel(a) {
  const p = el("section", "panel signal");
  const l = el("div");
  const V = a.view || a.signal;
  l.append(el("h3", "", t("sig_title")), el("div", "bigsig " + V, t("sig_" + V)));
  if (a.edge != null) l.append(el("div", "muted", t("strength_long", { v: nf(Math.abs(a.edge), 1) })));
  else l.append(el("div", "muted", t("overall") + ": " + t("lab_" + labelFor(a.composite)) + " (" + sgn(a.composite) + ")"), meter(a.composite, t("overall")));
  const btn = el("button", "btn primary", t("analyze_now")); btn.type = "button";
  const live = el("div", "live muted"); live.setAttribute("role", "status");
  if (a.live_at && a.live_prev) {
    const same = a.live_prev === a.signal;
    live.classList.remove("muted"); live.classList.add("live-done");
    live.textContent = "✓ " + t(same ? "live_done" : "live_changed", { time: time(a.live_at), sig: t("sig_" + a.signal), old: t("sig_" + a.live_prev) });
  }
  btn.onclick = () => analyzeNow(a, btn, live);
  l.append(btn, live);
  const r = el("div");
  const usesModel = HZ.some((k) => a.horizons[k] && a.horizons[k].model);
  r.append(el("p", "", t((usesModel || V.startsWith("lean") ? "sigm_" : "sig_") + V + "_x")));
  if (usesModel) r.append(el("p", "muted sig-legend", t("sig_legend") + " " + t("sig_legend_lean")));
  const ul = el("ul", "ev");
  for (const k of HZ) {
    const h = a.horizons[k];
    if (!h || h.score == null) continue;
    const li = el("li");
    li.append(el("b", "", t("h_" + k) + ": "), pill(h.view || h.signal), " " + t("tech") + " " + sgn(h.score) + (h.news != null ? " · " + t("news") + " " + sgn(h.news) : "") + " → " + t("combined") + " " + sgn(h.combined));
    ul.append(li);
    if (h.model) {
      ul.append(el("li", "muted", modelText(h.model)));
      const cf = conflictText(h);
      if (cf) ul.append(el("li", "conflict", cf));
    }
    // Onaylı sinyal yoksa: neden bekle / hangi yöne eğilim, ve hangi seviyeler tabloyu değiştirir
    const wt = whyText(h);
    if (wt) ul.append(el("li", "why", wt));
    if (wt && h.levels) ul.append(el("li", "muted watch", t("why_watch", { res: fmtP(h.levels.resistance), sup: fmtP(h.levels.support) })));
    if (h.model) continue;
    const e = h.evidence;
    if (e) ul.append(el("li", "muted", t("evidence", { h: t("h_" + k), lab: t("lab_" + e.label), mean: pct(e.mean), fwd: fwdText(k), up: nf(e.up, 1), bmean: pct(e.base.mean), bup: nf(e.base.up, 1) })));
  }
  r.append(ul, el("p", "muted", t("sig_disclaimer")));
  p.append(l, r);
  return p;
}

// Model etiketi ile trend skoru ters yönü gösteriyorsa kısa bir açıklama (ör. Long ama birleşik skor −52)
function conflictText(h) {
  const m = h && h.model, c = h && h.combined;
  if (!m || c == null || (m.signal === "long" ? c > -10 : m.signal === "short" ? c < 10 : true)) return "";
  const rev = h.backtest && h.backtest.ic != null && h.backtest.ic <= -0.05;  // bucketChart'taki "ters çalıştı" notuyla aynı eşik
  return t("conflict_" + m.signal) + (rev ? " " + t("conflict_rev") : "");
}

// Görünümün nedeni (analysis/outlook.py "why" kodları)
function whyText(h) {
  const v = h && h.view; if (!v || v === "long" || v === "short") return "";
  const m = h.model || {}, c = sgn(h.combined || 0), dir = (x) => t(x > 0 ? "dir_up" : "dir_down");
  const mdir = m.unreliable ? t(m.unreliable === "long" ? "dir_up" : "dir_down") : "";
  if (h.why === "lean") {
    const src = [];
    if (m.unreliable && m.hit != null && m.base != null && m.hit >= m.base) src.push(t("why_src_model", { p: nf(100 * m.p, 0), hit: nf(m.hit, 1), base: nf(m.base, 1) }));
    if (Math.abs(h.combined || 0) >= 15) src.push(t("why_src_score", { c }));
    return t("why_lean", { dir: t(v === "lean_long" ? "dir_up" : "dir_down"), src: src.join(" + ") });
  }
  if (h.why === "conflict_tn") return t("why_conflict_tn", { td: dir(h.score), t: sgn(h.score), nd: dir(h.news), n: sgn(h.news) });
  if (h.why === "conflict_model") return t("why_conflict_model", { md: mdir, sd: dir(h.combined), c });
  if (h.why === "reversed") return t("why_reversed", { c });
  if (h.why === "model_bad") return t("why_model_bad", { md: mdir, hit: nf(m.hit, 1), base: nf(m.base, 1), c });
  return t("why_weak", { c });
}
function modelText(m) {
  if (m.p == null) return t("model_flat");
  const head = t("model_p", { p: nf(100 * m.p, 0) }) + ". ";
  const usd = m.usd ? " " + t("model_usd") : "";  // BIST: model dolar bazında
  if (m.signal !== "wait") return head + t("model_hit", { hit: nf(m.hit, 1), n: m.n.toLocaleString(I18N.locale), base: nf(m.base, 1) }) + usd;
  if (m.unreliable) return head + t("model_unrel", { sig: t("sig_" + m.unreliable).toLowerCase() }) + usd;
  return head + t("model_flat") + usd;
}

async function analyzeNow(a, btn, out) {
  btn.disabled = true; out.textContent = t("analyzing");
  const sym = a.symbol;
  const isCoin = a.news_target === "crypto" || /-USD$|USDT$/.test(sym);
  try {
    let fresh = null, err = null;
    if (isCoin) { try { fresh = await Analiz.analyzeCrypto(sym); } catch (e) { err = e; } }
    if (!fresh && Analiz.hasBridge()) { try { fresh = await Analiz.analyzeStock(sym); } catch (e) { err = e; } }
    if (!fresh) throw err || new Error("no_bridge");
    const merged = enrich({ ...a, ...fresh, symbol: sym, name: a.name, group: a.group, section: a.section, news_target: a.news_target,
      generated_at: a.generated_at, live_at: new Date().toISOString(), file: a.file });
    merged.live_prev = a.signal;
    CURRENT = merged;
    renderAsset(merged);
    const sp = document.querySelector("#view .panel.signal");
    if (sp) {
      sp.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
      sp.animate && !reduceMotion() && sp.animate([{ boxShadow: "0 0 0 3px var(--up)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1400, easing: "ease-out" });
    }
  } catch (e) {
    btn.disabled = false;
    out.textContent = t("live_failed", { err: e.message || e });
  }
}

// ---------------------------------------------------------------- fiyat grafiği
// Mum modunda düğmeler mum başına süreyi seçer (15dk, 1sa, 4sa, 1G, 1H); grafik sürüklenip yakınlaştırılabilir.
// Çizgi modunda düğmeler gösterilen toplam süreyi seçer (1G … 5Y).
const CH_RANGES = ["1d", "1w", "1m", "3m", "1y", "5y"];
const CH_IVS = ["15m", "1h", "4h", "1d", "1w"];
const CHART = {
  range: CH_RANGES.includes(store.get("crange")) ? store.get("crange") : "3m",
  iv: CH_IVS.includes(store.get("civ")) ? store.get("civ") : "1d",
  type: store.get("ctype") === "line" ? "line" : "candle",
  cache: {}, seq: 0, st: null,
  ind: (() => { try { const v = JSON.parse(store.get("cind")); if (Array.isArray(v)) return new Set(v); } catch (e) { /* yok */ } return new Set(["vol", "ema"]); })(),
};
// Grafikte açılıp kapanabilen katmanlar: [anahtar, etiket anahtarı, renk]
const CH_IND = [["vol", "chip_vol", "--text-3"], ["ema", "chip_ema", "--s2"], ["bb", "chip_bb", "--s4"], ["rsi", "chip_rsi", "--s5"], ["macd", "chip_macd", "--s1"]];
const isCoin = (a) => /-USD$/.test(a.symbol || "");
function segGroup(label, items, cur, onPick, disabled) {
  const g = el("div", "seg"); g.setAttribute("role", "group"); g.setAttribute("aria-label", label);
  items.forEach(([k, text]) => {
    const b = el("button", "", text); b.type = "button"; b.dataset.k = k;
    b.setAttribute("aria-pressed", k === cur);
    if (disabled && disabled(k)) { b.disabled = true; b.title = t("ch_unavail"); }
    b.onclick = () => { if (b.getAttribute("aria-pressed") === "true") return; g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); onPick(k); };
    g.append(b);
  });
  return g;
}
function chartPanel(a) {
  const p = el("section", "panel chart-panel"), head = el("div", "panel-head ch-head");
  head.append(el("h2", "", t("chart_name", { name: a.name })));
  const bar = el("div", "ch-tools");
  const rg = segGroup(t("ch_range"), CH_RANGES.map((r) => [r, t("rng_" + r)]), CHART.range, (r) => { CHART.range = r; store.set("crange", r); drawChart(a); });
  const iv = segGroup(t("ch_interval"), CH_IVS.map((k) => [k, t("iv_" + k)]), CHART.iv, (k) => { CHART.iv = k; store.set("civ", k); drawChart(a); }, (k) => k === "15m" && !isCoin(a));
  rg.classList.add("seg-range"); iv.classList.add("seg-iv");
  const sync = () => { rg.hidden = CHART.type !== "line"; iv.hidden = CHART.type !== "candle"; };
  const ICONS = {
    candle: '<path d="M6 3v4M6 17v4M18 3v7M18 18v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><rect x="3.5" y="7" width="5" height="10" rx="1" fill="currentColor"/><rect x="15.5" y="10" width="5" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    line: '<path d="M3 17l5-6 4 3 4-7 5 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  const ty = segGroup(t("ch_type"), [["candle", ""], ["line", ""]], CHART.type, (k) => { CHART.type = k; store.set("ctype", k); sync(); drawChart(a); });
  ty.querySelectorAll("button").forEach((b) => { const lab = t(b.dataset.k === "candle" ? "ch_candle" : "ch_line"); b.classList.add("ic"); b.title = lab; b.setAttribute("aria-label", lab); b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' + ICONS[b.dataset.k] + "</svg>"; });
  sync();
  bar.append(rg, iv, ty);
  head.append(bar);
  const lg = el("div", "legend ch-chips"); lg.id = "chLegend";
  CH_IND.forEach(([k, lab, c]) => {
    const b = el("button", "chip", t(lab)); b.type = "button"; b.dataset.k = k; b.style.setProperty("--c", `var(${c})`);
    b.setAttribute("aria-pressed", CHART.ind.has(k));
    b.onclick = () => {
      if (CHART.ind.has(k)) CHART.ind.delete(k); else CHART.ind.add(k);
      b.setAttribute("aria-pressed", CHART.ind.has(k)); store.set("cind", JSON.stringify([...CHART.ind]));
      if (CHART.st && CHART.st.paint) CHART.st.paint();
    };
    lg.append(b);
  });
  const wrap = el("div", "chart-wrap"); wrap.id = "chartWrap";
  const note = el("p", "muted ch-note"); note.id = "chNote"; note.hidden = true;
  const det = el("details"); det.append(el("summary", "", t("table_30")));
  const ch = a.chart, n = ch.dates.length, tb = el("table"), hr = el("tr");
  [t("date"), t("close"), "EMA50", "EMA200"].forEach((x) => hr.append(el("th", "", x))); tb.append(hr);
  for (let i = n - 1; i >= Math.max(0, n - 30); i--) {
    const tr = el("tr"); tr.append(el("td", "", ch.dates[i]));
    SERIES.forEach(([k]) => tr.append(el("td", "num", fmtP(ch[k][i])))); tb.append(tr);
  }
  det.append(tb);
  p.append(head, lg, wrap, note, det);
  return p;
}
// Günlük kapanışlardan (varlık dosyası) yedek veri: köprü/Binance yanıt vermezse
function chartFallback(a, range) {
  const ch = a.chart, span = Analiz.OHLC_RANGES[range][0];
  const ts = ch.dates.map((d) => Date.parse(d + "T00:00:00Z")), end = ts[ts.length - 1];
  let from = ts.findIndex((x) => x > end - span); if (from < 0) from = 0; from = Math.min(from, Math.max(0, ts.length - 2));
  const cut = (k) => ch[k].slice(from);
  const ind = Analiz.indicators(ch.close); const fx = (arr) => arr.slice(from).map((v) => (Number.isFinite(v) ? v : null)); const ic = {}; for (const k in ind) ic[k] = fx(ind[k]);
  return { t: ts.slice(from), o: null, h: null, l: null, v: null, c: cut("close"), ema50: cut("ema50"), ema200: cut("ema200"), ...ic, intraday: false, range, fallback: true };
}
async function drawChart(a) {
  const wrap = $("chartWrap");
  if (!wrap) return;
  const candle = CHART.type === "candle";
  const key = a.symbol + "|" + (candle ? "c" + CHART.iv : "r" + CHART.range), my = ++CHART.seq;
  let bars = CHART.cache[key];
  if (bars && Date.now() - bars.at > (bars.intraday ? 60e3 : 600e3)) bars = null;  // eski veri yenilenir
  if (!bars) {
    wrap.classList.add("busy");
    if (!wrap.firstChild) wrap.append(el("div", "ch-empty muted", t("loading")));
    try {
      bars = candle ? await Analiz.candles(a.symbol, CHART.iv) : await Analiz.ohlc(a.symbol, CHART.range);
      bars.at = Date.now(); CHART.cache[key] = bars;
    } catch (e) { bars = chartFallback(a, candle ? "1y" : CHART.range); }
    if (my !== CHART.seq || !document.body.contains(wrap)) return;  // bu arada başka seçim yapıldı
    wrap.classList.remove("busy");
  }
  const note = $("chNote");
  if (note) { note.hidden = !bars.fallback; note.textContent = bars.fallback ? t("ch_fail") : ""; }
  chartView(wrap, bars, bars.fallback ? "line" : CHART.type, a);
}
function chTimeFmt(ms, bars, long, narrow) {
  const d = new Date(ms), loc = I18N.locale;
  const tm = () => d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  const dm = (y) => d.toLocaleDateString(loc, { day: "numeric", month: "short", year: y ? "numeric" : undefined, timeZone: bars.intraday ? undefined : "UTC" });
  if (bars.intraday) {
    if (long) return dm(true) + " " + tm();
    if (bars.iv === "15m" || bars.range === "1d") return tm();
    return narrow ? dm(false) : dm(false) + " " + tm();
  }
  if (bars.iv === "1w" || bars.range === "5y") return long ? dm(true) : d.toLocaleDateString(loc, { month: "short", year: "numeric", timeZone: "UTC" });
  return dm(long || bars.range === "1y");
}
// Grafik durumu: görünen mum aralığı [s, e), sürükleme ve yakınlaştırma
function chartView(wrap, bars, type, a) {
  if (wrap._ac) wrap._ac.abort();
  const ac = new AbortController(); wrap._ac = ac;
  const n = bars.t.length;
  if (n < 2) { wrap.replaceChildren(el("div", "ch-empty muted", t("insufficient"))); CHART.st = null; return; }
  const pan = type === "candle";
  const W0 = Math.max(320, wrap.clientWidth || 1000);
  const fit = pan ? Math.max(20, Math.min(n, Math.round((W0 - 72) / (W0 < 600 ? 8 : 9)))) : n;
  const st = { bars, type, a, s: n - fit, e: n, hover: null, fresh: true };
  CHART.st = st;
  const svg = svgEl("svg", { role: "img", class: "ch-svg" + (pan ? " pan" : ""), "aria-label": t("chart_name", { name: a.name }) });
  const tip = el("div", "tip"); tip.hidden = true;
  const kids = [svg, tip];
  if (pan) {
    const z = el("div", "ch-zoom");
    [["−", t("ch_zoom_out"), () => zoom(1.4)], ["+", t("ch_zoom_in"), () => zoom(1 / 1.4)], ["⟲", t("ch_reset"), () => { st.e = bars.t.length; st.s = Math.max(0, st.e - fit); paint(); }]]
      .forEach(([s, lab, fn]) => { const b = el("button", "", s); b.type = "button"; b.title = lab; b.setAttribute("aria-label", lab); b.onclick = fn; z.append(b); });
    kids.push(z);
  }
  wrap.replaceChildren(...kids);
  let geo = null, raf = 0;
  const req = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
  st.req = req;
  function clampView() {
    const N = bars.t.length, span = Math.max(12, Math.min(N, st.e - st.s));
    st.e = Math.max(Math.min(N, 12), Math.min(N + Math.floor(span * 0.25), st.e));  // sağda biraz boşluk bırakılabilir
    st.s = st.e - span;
    if (st.s < 0) { st.s = 0; st.e = span; }
  }
  function zoom(f, anchor) {
    const span = st.e - st.s, ns = Math.round(Math.max(12, Math.min(bars.t.length, span * f)));
    const at = anchor == null ? st.e : anchor;  // yakınlaştırmada sabit kalan nokta
    const ratio = (at - st.s) / span;
    st.s = Math.round(at - ratio * ns); st.e = st.s + ns; clampView(); req();
  }
  function paint() {
    const N = bars.t.length, on = (k) => CHART.ind.has(k);
    const W = Math.max(320, wrap.clientWidth || 1000), L = 8, R = 64, T = 12, B = 26, NT = W < 600 ? 2 : 4;
    const PH = W < 600 ? 230 : 300, SH = W < 600 ? 64 : 80, GAP = 10;
    const subs = [on("rsi") && bars.rsi ? "rsi" : null, on("macd") && bars.macd ? "macd" : null].filter(Boolean);
    const H = T + PH + subs.length * (SH + GAP) + B;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const candle = st.type === "candle" && bars.o;
    const vol = on("vol") && bars.v && bars.v.some((x) => x > 0);
    const s = Math.max(0, Math.floor(st.s)), e = Math.min(N, Math.ceil(st.e)), slots = st.e - st.s;
    const lines = [];
    if (!candle) lines.push(["c", t("close"), "--s1", 2]);
    if (on("ema")) lines.push(["ema50", "EMA50", "--s2", 1.5], ["ema200", "EMA200", "--s3", 1.5]);
    if (on("bb") && bars.bbU) lines.push(["bbU", "BB ↑", "--s4", 1], ["bbM", "BB", "--s4", 1], ["bbL", "BB ↓", "--s4", 1]);
    let lo = Infinity, hi = -Infinity;
    for (let i = s; i < e; i++) { if (candle) { lo = Math.min(lo, bars.l[i]); hi = Math.max(hi, bars.h[i]); } else { lo = Math.min(lo, bars.c[i]); hi = Math.max(hi, bars.c[i]); } }
    const rng0 = hi - lo || Math.abs(hi) * 0.01 || 1;
    lines.forEach(([k]) => { if (k === "c") return; for (let i = s; i < e; i++) { const v = bars[k][i]; if (v != null && v > lo - rng0 * 0.35 && v < hi + rng0 * 0.35) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } });
    const pad = (hi - lo) * 0.07 || 1; lo -= pad; hi += pad;
    if (vol) lo -= (hi - lo) * 0.22;  // hacim çubuklarına alttan yer aç
    const pw = W - L - R, step = pw / slots;
    const x = (i) => L + step * (i - st.s + 0.5), y = (v) => T + (1 - (v - lo) / (hi - lo)) * PH;
    const paneTop = (j) => T + PH + GAP + j * (SH + GAP);
    geo = { W, H, L, R, T, B, PH, SH, GAP, step, x, y, lo, hi, s, e, candle, lines, subs, paneTop, vol };
    svg.replaceChildren();
    const clip = svgEl("clipPath", { id: "chClip" }); clip.append(svgEl("rect", { x: L, y: T, width: pw, height: H - T - B }));
    const defs = svgEl("defs"); defs.append(clip); svg.append(defs);
    for (let i = 0; i <= 4; i++) {
      const v = lo + ((hi - lo) * i) / 4, yy = y(v);
      if (vol && i === 0) continue;
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: yy, y2: yy, stroke: "var(--grid)" }));
      const tx = svgEl("text", { x: W - R + 6, y: yy + 4 }); tx.textContent = v >= 1000 ? nf(v, 0) : fmtP(v); svg.append(tx);
    }
    const vis = e - s, nt = Math.min(NT, vis - 1), seen = new Set();
    for (let i = 0; i <= nt; i++) {
      const idx = s + Math.round((i * (vis - 1)) / Math.max(1, nt));
      if (seen.has(idx)) continue; seen.add(idx);
      const tx = svgEl("text", { x: Math.max(L, Math.min(W - R, x(idx))), y: H - 8, "text-anchor": i === 0 ? "start" : i === nt ? "end" : "middle" });
      tx.textContent = chTimeFmt(bars.t[idx], bars, false, W < 600); svg.append(tx);
    }
    const g = svgEl("g", { "clip-path": "url(#chClip)" }); svg.append(g);
    const bw = Math.max(1, Math.min(18, step * 0.66));
    if (vol) {  // hacim: fiyat panelinin alt %20'si, mumun yönüne göre renkli
      let mv = 0; for (let i = s; i < e; i++) mv = Math.max(mv, bars.v[i] || 0);
      let vu = "", vd = "";
      const base = T + PH, vh = PH * 0.18;
      for (let i = s; i < e; i++) {
        const hh = mv ? ((bars.v[i] || 0) / mv) * vh : 0; if (hh <= 0) continue;
        const r = `M${(x(i) - bw / 2).toFixed(1)} ${(base - hh).toFixed(1)}h${bw.toFixed(1)}v${hh.toFixed(1)}h${(-bw).toFixed(1)}Z`;
        const upc = bars.o ? bars.c[i] >= bars.o[i] : i === 0 || bars.c[i] >= bars.c[i - 1];
        if (upc) vu += r; else vd += r;
      }
      g.append(svgEl("path", { d: vu, fill: "var(--up)", opacity: 0.28 }), svgEl("path", { d: vd, fill: "var(--down)", opacity: 0.28 }));
    }
    if (candle) {
      let up = "", dn = "", wu = "", wd = "";
      for (let i = s; i < e; i++) {
        const o = bars.o[i], c = bars.c[i], xx = x(i);
        const top = y(Math.max(o, c)), bot = y(Math.min(o, c)), hgt = Math.max(1, bot - top);
        const wick = `M${xx.toFixed(1)} ${y(bars.h[i]).toFixed(1)}V${y(bars.l[i]).toFixed(1)}`;
        const body = `M${(xx - bw / 2).toFixed(1)} ${top.toFixed(1)}h${bw.toFixed(1)}v${hgt.toFixed(1)}h${(-bw).toFixed(1)}Z`;
        if (c >= o) { wu += wick; up += body; } else { wd += wick; dn += body; }
      }
      g.append(svgEl("path", { d: wu, stroke: "var(--up)", "stroke-width": 1, fill: "none" }), svgEl("path", { d: wd, stroke: "var(--down)", "stroke-width": 1, fill: "none" }),
        svgEl("path", { d: up, fill: "var(--up)" }), svgEl("path", { d: dn, fill: "var(--down)" }));
    }
    const pathOf = (arr, yf) => { let d = "", pen = false; for (let i = Math.max(0, s - 1); i < Math.min(N, e + 1); i++) { const v = arr[i]; if (v == null) { pen = false; continue; } d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + yf(v).toFixed(1); pen = true; } return d; };
    [...lines].reverse().forEach(([k, , c, sw]) => {
      const d = pathOf(bars[k], y);
      if (d) g.append(svgEl("path", { d, fill: "none", stroke: `var(${c})`, "stroke-width": sw, "stroke-linejoin": "round", opacity: k.startsWith("bb") ? 0.75 : candle ? 0.9 : 1, "stroke-dasharray": k === "bbM" ? "4 3" : "none" }));
    });
    // Alt paneller: RSI ve MACD (kendi ölçekleriyle)
    subs.forEach((kind, j) => {
      const top = paneTop(j), yb = top + SH;
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: top - GAP / 2, y2: top - GAP / 2, stroke: "var(--line)" }));
      const lab = svgEl("text", { x: L + 4, y: top + 11, class: "lbl" }); lab.textContent = kind === "rsi" ? "RSI 14" : "MACD 12·26·9"; svg.append(lab);
      if (kind === "rsi") {
        const ry = (v) => top + (1 - v / 100) * SH;
        [30, 70].forEach((lv) => { svg.append(svgEl("line", { x1: L, x2: W - R, y1: ry(lv), y2: ry(lv), stroke: "var(--grid)", "stroke-dasharray": "3 3" })); const tx = svgEl("text", { x: W - R + 6, y: ry(lv) + 4 }); tx.textContent = lv; svg.append(tx); });
        svg.append(svgEl("rect", { x: L, y: ry(70), width: pw, height: ry(30) - ry(70), fill: "var(--s5)", opacity: 0.05 }));
        const d = pathOf(bars.rsi, ry); if (d) g.append(svgEl("path", { d, fill: "none", stroke: "var(--s5)", "stroke-width": 1.5 }));
      } else {
        let m = 0; for (let i = s; i < e; i++) for (const k of ["macd", "macdSig", "macdHist"]) { const v = bars[k][i]; if (v != null) m = Math.max(m, Math.abs(v)); }
        m = m || 1;
        const my = (v) => top + SH / 2 - (v / m) * (SH / 2 - 4);
        svg.append(svgEl("line", { x1: L, x2: W - R, y1: my(0), y2: my(0), stroke: "var(--grid)" }));
        let hu = "", hd = "";
        for (let i = s; i < e; i++) { const v = bars.macdHist[i]; if (v == null) continue; const y0 = my(0), y1 = my(v); const r = `M${(x(i) - bw / 2).toFixed(1)} ${Math.min(y0, y1).toFixed(1)}h${bw.toFixed(1)}v${Math.max(0.5, Math.abs(y1 - y0)).toFixed(1)}h${(-bw).toFixed(1)}Z`; if (v >= 0) hu += r; else hd += r; }
        g.append(svgEl("path", { d: hu, fill: "var(--up)", opacity: 0.45 }), svgEl("path", { d: hd, fill: "var(--down)", opacity: 0.45 }));
        const d1 = pathOf(bars.macd, my), d2 = pathOf(bars.macdSig, my);
        if (d1) g.append(svgEl("path", { d: d1, fill: "none", stroke: "var(--s1)", "stroke-width": 1.5 }));
        if (d2) g.append(svgEl("path", { d: d2, fill: "none", stroke: "var(--s2)", "stroke-width": 1.2 }));
      }
      void yb;
    });
    // Son fiyat çizgisi ve etiketi
    const lastC = bars.c[N - 1];
    if (e === N && lastC > lo && lastC < hi) {
      const yy = y(lastC), upc = candle ? lastC >= bars.o[N - 1] : true;
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: yy, y2: yy, stroke: upc ? "var(--up)" : "var(--down)", "stroke-dasharray": "2 3", opacity: 0.7 }));
      const tag = svgEl("rect", { x: W - R + 2, y: yy - 9, width: R - 4, height: 18, rx: 4, fill: upc ? "var(--up)" : "var(--down)" });
      const tx = svgEl("text", { x: W - R + 6, y: yy + 4, class: "lasttag" }); tx.textContent = lastC >= 1000 ? nf(lastC, 0) : fmtP(lastC);
      svg.append(tag, tx);
    }
    if (st.fresh) { svg.classList.add("ch-in"); st.fresh = false; } else svg.classList.remove("ch-in");
    hover();
  }
  const row = (lab, val, c) => { const r = el("div", "row"), sp = el("span", c ? "" : "plain", lab); if (c) sp.style.setProperty("--c", `var(${c})`); r.append(sp, el("b", "num", val)); return r; };
  function hover() {
    svg.querySelectorAll(".hv").forEach((n) => n.remove());
    if (!st.hover || !geo) { tip.hidden = true; return; }
    const { W, H, L, R, T, B, x, y, s, e, candle, lines } = geo, { px, py } = st.hover;
    const i = Math.round(st.s + (px - L) / geo.step - 0.5);
    if (i < s || i >= e) { tip.hidden = true; return; }
    svg.append(svgEl("line", { class: "hv", x1: x(i), x2: x(i), y1: T, y2: H - B, stroke: "var(--text-3)", "stroke-dasharray": "3 3" }));
    if (py > T && py < H - B) svg.append(svgEl("line", { class: "hv", x1: L, x2: W - R, y1: py, y2: py, stroke: "var(--text-3)", "stroke-dasharray": "3 3" }));
    tip.replaceChildren(el("div", "muted", chTimeFmt(bars.t[i], bars, true)));
    if (candle) {
      const o = bars.o[i], c = bars.c[i], ch = o ? 100 * (c / o - 1) : 0;
      tip.append(row(t("ch_open"), fmtP(o)), row(t("ch_high"), fmtP(bars.h[i])), row(t("ch_low"), fmtP(bars.l[i])), row(t("close"), fmtP(c)));
      const cr = row("", pct(Math.round(ch * 100) / 100)); cr.lastChild.className = "num " + (ch > 0 ? "up" : ch < 0 ? "down" : "muted"); tip.append(cr);
    }
    lines.forEach(([k, name, c]) => {
      const v = bars[k][i];
      if (v == null || k === "bbM") return;
      if (!candle && !k.startsWith("bb")) svg.append(svgEl("circle", { class: "hv", cx: x(i), cy: y(v), r: 4, fill: `var(${c})`, stroke: "var(--surface)", "stroke-width": 2 }));
      tip.append(row(name, fmtP(v), c));
    });
    if (geo.vol && bars.v[i] != null) tip.append(row(t("chip_vol"), compactNum(bars.v[i]), "--text-3"));
    if (geo.subs.includes("rsi") && bars.rsi[i] != null) tip.append(row("RSI", nf(bars.rsi[i], 1), "--s5"));
    if (geo.subs.includes("macd") && bars.macd[i] != null) tip.append(row("MACD", fmtP(bars.macd[i]), "--s1"), row(t("chip_signal"), fmtP(bars.macdSig[i]), "--s2"));
    tip.hidden = false;
    const r = svg.getBoundingClientRect(), left = (x(i) / W) * r.width;
    tip.style.left = (left > r.width / 2 ? left - tip.offsetWidth - 12 : left + 12) + "px";
  }
  const toSvg = (ev) => { const r = svg.getBoundingClientRect(); return { px: ((ev.clientX - r.left) / r.width) * geo.W, py: ((ev.clientY - r.top) / r.height) * geo.H, r }; };
  let drag = null;
  svg.addEventListener("pointerdown", (ev) => {
    if (!pan || ev.button > 0) return;
    drag = { x: ev.clientX, s: st.s, e: st.e, id: ev.pointerId, moved: false };
  }, { signal: ac.signal });
  svg.addEventListener("pointermove", (ev) => {
    if (!geo) return;
    const p = toSvg(ev);
    if (drag && ev.pointerId === drag.id) {
      const dx = ev.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 4) { drag.moved = true; try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* yok */ } svg.classList.add("dragging"); }
      if (drag.moved) {
        const d = (dx / p.r.width) * geo.W / geo.step;
        st.s = drag.s - d; st.e = drag.e - d; clampView(); st.hover = null; req(); return;
      }
    }
    st.hover = { px: p.px, py: p.py }; hover();
  }, { signal: ac.signal });
  const end = () => { drag = null; svg.classList.remove("dragging"); };
  svg.addEventListener("pointerup", end, { signal: ac.signal });
  svg.addEventListener("pointercancel", end, { signal: ac.signal });
  svg.addEventListener("pointerleave", () => { if (!drag) { st.hover = null; hover(); } }, { signal: ac.signal });
  // Dokunmatik yüzey: iki parmakla yatay kaydırma sola-sağa taşır, sıkıştırma (ctrl+tekerlek) yakınlaştırır.
  // Düz dikey tekerlek sayfayı kaydırmaya devam eder.
  svg.addEventListener("wheel", (ev) => {
    if (!pan || !geo) return;
    if (ev.ctrlKey || ev.metaKey) {
      ev.preventDefault();
      const p = toSvg(ev);
      zoom(Math.exp(ev.deltaY * 0.01), st.s + (p.px - geo.L) / geo.step);
    } else if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) {
      ev.preventDefault();
      const d = ev.deltaX / geo.step; st.s += d; st.e += d; clampView(); req();
    }
  }, { signal: ac.signal, passive: false });
  st.paint = paint;
  paint();
}
// Canlı fiyat geldiğinde son mum güncellenir; süresi dolduysa yeni mum açılır
function chartLive(sym, price) {
  const st = CHART.st;
  if (!st || !st.bars || st.bars.fallback || !st.a || st.a.symbol !== sym || !(price > 0) || !document.body.contains($("chartWrap"))) return;
  const b = st.bars, N = b.t.length;
  if (!b.ms || !b.o) { b.c[N - 1] = price; st.req && st.req(); return; }
  const now = Date.now(), last = b.t[N - 1];
  if (now >= last + b.ms && b.src === "binance") {
    const follow = st.e >= N;
    b.t.push(last + b.ms * Math.floor((now - last) / b.ms)); b.o.push(b.c[N - 1]); b.h.push(Math.max(b.c[N - 1], price)); b.l.push(Math.min(b.c[N - 1], price)); b.c.push(price);
    for (const k of ["ema50", "ema200", "bbU", "bbM", "bbL", "rsi", "macd", "macdSig", "macdHist"]) if (b[k]) b[k].push(b[k][N - 1]);
    if (b.v) b.v.push(0);
    if (follow) { st.s += 1; st.e += 1; }
  } else {
    b.c[N - 1] = price; b.h[N - 1] = Math.max(b.h[N - 1], price); b.l[N - 1] = Math.min(b.l[N - 1], price);
  }
  st.req && st.req();
}

// Seçilmiş indikatör kombinasyonu (data/combos.json; yoksa latest.json ayarları)
let COMBOS = null;
function comboInfo(sym, k) {
  const m = Analiz.groupOf(sym);
  const all = (COMBOS && COMBOS.markets) || (LATEST && LATEST.settings && LATEST.settings.combos) || null;
  return all && all[m] && all[m][k] ? all[m][k] : null;
}
function horizonsGrid(a) {
  const box = el("div", "horizons");
  for (const k of HZ) {
    const h = a.horizons[k] || { error: "no_data" }, p = el("section", "panel h");
    p.append(el("h2", "", t("h_" + k)), el("div", "muted", t("hd_" + k)));
    if (h.score == null) { p.append(el("p", "muted", t("insufficient"))); box.append(p); continue; }
    if (h.model) { const md = el("div", "hmodel"); md.append(el("span", "muted", t("model_decision") + " "), pill(h.model.signal)); p.append(md); }
    if (h.view && h.view !== (h.model && h.model.signal)) { const ov = el("div", "hmodel"); ov.append(el("span", "muted", t("outlook") + " "), pill(h.view)); p.append(ov); }
    const v = el("div", "verdict"); if (h.model) v.append(el("span", "vlab muted", t("trend_score") + " ")); v.append(sigSpan(h.combined)); p.append(v);
    const parts = el("div", "parts");
    parts.append(el("span", "", t("tech")), sigSpan(h.score));
    const ns = NEWS && a.news_target && NEWS.scores[a.news_target] && NEWS.scores[a.news_target][k];
    if (ns && ns.count) { const s = el("span"); s.append(newsSpan(ns), el("span", "muted", " · " + ns.count)); parts.append(el("span", "", t("news")), s); }
    p.append(parts, meter(h.combined, t("combined")));
    if (h.model) {
      const mm = el("p", "muted", ""); mm.append(pill(h.model.signal), " " + modelText(h.model)); p.append(mm);
      const cf = conflictText(h); if (cf) p.append(el("p", "conflict", cf));
    }
    // Analiz metni: bu piyasa ve vadede geçmişte en tutarlı indikatör kombinasyonundan (research/combos.py)
    const used = Object.keys(h.used || {});
    const uh = el("div", "used-head"); uh.append(el("h3", "", t("used_title")));
    const chips = el("div", "used-chips");
    used.forEach((k) => chips.append(el("span", "uchip", t("ic_" + k) + (used.length > 1 ? " · " + Math.round(100 * h.used[k]) + "%" : ""))));
    uh.append(chips);
    const cmb = comboInfo(a.symbol, k);
    if (cmb) uh.append(el("p", "muted used-note", cmb.chosen ? t("used_note", { m: t("m_" + Analiz.groupOf(a.symbol)) }) : t("used_default")));
    p.append(uh);
    const ul = el("ul");
    h.reasons.forEach((r) => ul.append(el("li", "", t("r_" + r.k, r.v))));
    p.append(ul);
    if (h.other && h.other.length) {
      const d = el("details", "other-ind"), sm = el("summary", "", t("other_title")), ol = el("ul", "muted");
      h.other.forEach((r) => ol.append(el("li", "", t("r_" + r.k, r.v))));
      d.append(sm, ol); p.append(d);
    }
    const dl = el("dl"), x = h.indicators;
    [["ind_rsi", nf(x.rsi, 1)], ["ind_stochk", x.stoch_k == null ? "–" : nf(x.stoch_k, 1)], ["ind_adxv", x.adx == null ? "–" : nf(x.adx, 1)],
      ["ind_cciv", x.cci == null ? "–" : nf(x.cci, 0)], ["ind_roc", pct(x.roc20_pct)], ["ind_atr", nf(x.atr_pct) + "%"],
      ["ind_support", fmtP(h.levels.support)], ["ind_resistance", fmtP(h.levels.resistance)]]
      .forEach(([key, d]) => dl.append(el("dt", "", t(key)), el("dd", "num", d)));
    p.append(dl);
    const bt = el("div", "bt");
    bt.append(el("h3", "", t("bt_title")));
    if (h.backtest) {
      bt.append(el("div", "muted", t("bt_note", { fwd: fwdText(k) })), bucketChart(h.backtest.buckets, { base: h.backtest.base && h.backtest.base.mean, current: labelFor(h.score), ic: h.backtest.ic }),
        el("div", "muted", t("bt_stats", { hit: h.backtest.hit == null ? "–" : nf(h.backtest.hit, 1), ic: nf(h.backtest.ic, 3), n: h.backtest.n.toLocaleString(I18N.locale) })));
    } else bt.append(el("div", "muted", t("bt_none")));
    p.append(bt);
    box.append(p);
  }
  return box;
}

// ---------------------------------------------------------------- haberler
function newsSummary(target) {
  const box = el("div", "summary");
  const sc = NEWS.scores[target], th = (NEWS.themes || {})[target] || [], re = (NEWS.reactions || {})[target];
  const parts = HZ.map((k) => sc[k].count
    ? t("news_sum_h", { h: t("h_" + k) + ":", lab: t("nlab_" + sc[k].label).toLowerCase(), score: sgn(sc[k].score), n: sc[k].count })
    : t("news_sum_quiet", { h: t("h_" + k) + ":" }));
  box.append(el("p", "", t("news_sum_intro", { market: t("mk_" + target) }) + " " + parts.join(" · ")));
  if (th.length) {
    box.append(el("p", "", t("news_drivers") + " " + th.map((x) => t("theme_item", { theme: t("th_" + x.theme), dir: t(x.dir > 0 ? "dir_pos" : "dir_neg"), n: x.n })).join(", ")));
  }
  if (re && re.n >= 3) box.append(el("p", "", t("news_react", { pct: nf(re.pct, 0), n: re.n })));
  box.append(el("p", "muted", t("news_method", { method: NEWS.method === "keyword" ? t("src_kw") : NEWS.method_name }) + " · " + ago(NEWS.generated_at)));
  return box;
}

function newsItem(it, target) {
  const li = el("li"), chips = el("div");
  for (const m of it.impacts) {
    if (m.target !== target) continue;
    const d = m.direction > 0 ? "up" : "down";
    chips.append(el("span", "chip " + d, ICON[d] + " " + t("h_" + m.horizon) + (Math.abs(m.direction) > 1 ? " · " + t("strong") : "")));
  }
  (it.themes || []).forEach((x) => chips.append(el("span", "chip", t("th_" + x))));
  const a = el("a", "", it.title);
  if (/^https?:\/\//.test(it.link || "")) { a.href = it.link; a.target = "_blank"; a.rel = "noopener noreferrer"; }
  li.append(chips, a, el("div", "meta", it.source + " · " + ago(it.published)));
  if (it.why && it.method !== "keyword") li.append(el("div", "why", it.why));
  const ev = it.event;
  if (ev) {
    const e = el("div", "event");
    e.append(el("div", "", t("ev_at", { sym: ev.symbol, p: fmtP(ev.p0), pre: pct(ev.pre_pct), ts: ev.trend_score == null ? "–" : sgn(ev.trend_score) })));
    const af = ev.after || {};
    const line = el("div", "", t("ev_after", { a1: pct(af["1"]), a4: pct(af["4"]), a24: pct(af["24"]), now: pct(ev.now_pct) }) + " · ");
    line.append(el("b", ev.matched === true ? "up" : ev.matched === false ? "down" : "muted",
      t(ev.matched === true ? "ev_match" : ev.matched === false ? "ev_nomatch" : "ev_pending")));
    e.append(line);
    li.append(e);
  }
  return li;
}

function newsPanel(a) {
  const p = el("section", "panel");
  const head = el("div", "panel-head"); head.append(el("h2", "", t("news_sum_title"))); p.append(head);
  if (!NEWS || !a.news_target || !NEWS.scores[a.news_target]) { p.append(el("p", "muted", t("news_no_target"))); return p; }
  p.append(newsSummary(a.news_target));
  const h2 = el("h2", "", t("news_title")); h2.style.margin = "14px 0 4px"; p.append(h2);
  const items = NEWS.items.filter((i) => i.impacts.some((m) => m.target === a.news_target));
  const ul = el("ul", "nlist");
  if (!items.length) ul.append(el("li", "muted", t("news_empty")));
  items.slice(0, 10).forEach((i) => ul.append(newsItem(i, a.news_target)));
  p.append(ul);
  const older = items.slice(10, 20);
  if (older.length) {
    const ul2 = el("ul", "nlist"); ul2.hidden = true;
    older.forEach((i) => ul2.append(newsItem(i, a.news_target)));
    const b = el("button", "btn", t("news_older")); b.type = "button";
    b.onclick = () => { ul2.hidden = !ul2.hidden; b.textContent = t(ul2.hidden ? "news_older" : "news_hide"); };
    p.append(b, ul2);
  }
  return p;
}

// ---------------------------------------------------------------- kaynakça
function sourcesPanel(a) {
  const p = el("section", "panel sources");
  p.append(el("h2", "", t("src_title")));
  const list = (title, items) => { p.append(el("h3", "", title)); const ul = el("ul"); items.forEach((x) => { const li = el("li"); li.append(...[].concat(x)); ul.append(li); }); p.append(ul); };
  list(t("src_prices"), [[link("Yahoo Finance", "https://finance.yahoo.com/quote/" + encodeURIComponent(a.symbol)), " · ", t("src_yahoo")],
    [link("Binance", "https://www.binance.com/en/markets"), " · ", t("src_binance")], t("src_bridge")]);
  const st = settings();
  // Her vadede skora giren indikatörler ve ağırlıkları (bu piyasada seçilen kombinasyon)
  const combo = HZ.map((k) => {
    const u = (a.horizons[k] && a.horizons[k].used) || {};
    const ks = Object.keys(u);
    return ks.length ? t("src_ind_combo", { h: t("h_" + k), list: ks.map((x) => t("ic_" + x) + " " + Math.round(100 * u[x]) + "%").join(" · ") }) : null;
  }).filter(Boolean);
  list(t("src_ind"), [
    ...combo,
    t("ind_model"),
    t("src_combine", { k: Math.round(100 * techW(st, a.symbol, "kisa")), o: Math.round(100 * techW(st, a.symbol, "orta")), u: Math.round(100 * techW(st, a.symbol, "uzun")) }),
  ]);
  if (NEWS) {
    const feeds = (NEWS.feeds || []).filter((f) => !a.news_target || ({ macro: ["us", "crypto", "metals"], us: ["us"], crypto: ["crypto"], metals: ["metals"], energy: ["energy"], bist: ["bist"] }[f.topic] || []).includes(a.news_target));
    list(t("src_news"), (feeds.length ? feeds : NEWS.feeds || []).map((f) => [link(f.name, f.url)]));
    list(t("src_ai"), [NEWS.method === "keyword" ? t("src_kw") : NEWS.method_name]);
  }
  list(t("src_sent"), [[link("CoinMarketCap", "https://coinmarketcap.com/charts/fear-and-greed-index/"), " · ", link("Fear & Greed Meter", "https://feargreedmeter.com/"), " · ", link("alternative.me", "https://alternative.me/crypto/fear-and-greed-index/"), " — ", t("src_fg")]]);
  return p;
}

// ---------------------------------------------------------------- arama (anında analiz)
function say(...parts) { $("searchMsg").replaceChildren(...parts); }
const keep = (sym) => rich("s_keep", { sym }, { link: link(t("add_github"), REQ) });
function showLive(a, ...msg) {
  enrich(a);
  say(...msg);
  if (typeof goLive === "function") { goLive(a); return; }
  LIVE.push(a);
  location.hash = "#/live/" + (LIVE.length - 1);
}
function findKnown(Q) {
  if (!LATEST) return null;
  const all = Object.values(LATEST.sections).flat().concat(LATEST.rank.coins.buy, LATEST.rank.coins.sell, LATEST.rank.stocks.buy, LATEST.rank.stocks.sell);
  return all.find((a) => { const s = a.symbol.toUpperCase(); return s === Q || s === Q + "-USD" || a.name.toUpperCase() === Q; });
}
$("search").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("q").value.trim();
  if (!q) return;
  const Q = q.toUpperCase();
  const known = findKnown(Q);
  if (known) { say(); location.hash = "#/a/" + known.file; return; }
  if (typeof bestMatch === "function") {  // ada göre arama: "bitcoin", "take-two interactive"
    await loadDir();
    const best = bestMatch(q);
    if (best) { say(); openItem(best); return; }
  }
  $("go").disabled = true;
  say(t("s_analyzing", { q: Q }));
  try { await lookup(q); } finally { $("go").disabled = false; }
});
// Hem coin (Binance) hem hisse (Yahoo) olarak dener. "THYAO.IS", "^GSPC", "GC=F" doğrudan hisse/vadeli sayılır.
async function lookup(q) {
  const Q = q.trim().toUpperCase(), stockOnly = /[.^=]/.test(Q), bridge = Analiz.hasBridge();
  const [coin, stock] = await Promise.all([
    stockOnly ? Promise.resolve({ error: { notFound: true } }) : Analiz.analyzeCrypto(q).then((a) => ({ a }), (error) => ({ error })),
    bridge ? Analiz.analyzeStock(Q).then((a) => ({ a }), (error) => ({ error })) : Promise.resolve({ error: new Error("no_bridge") }),
  ]);
  if (coin.a) {
    const extra = [];
    if (stock.a) {
      const b = el("button", "linkbtn", t("s_show_as", { name: stock.a.name })); b.type = "button";
      b.onclick = () => showLive(stock.a, t("s_stock", { name: stock.a.name }), " ", ...keep(stock.a.symbol));
      extra.push(" " + t("s_also_stock") + " ", b, ".");
    }
    showLive(coin.a, t("s_coin", { name: coin.a.name }), ...extra, " ", ...keep(coin.a.name.split(" ")[0] + "-USD"));
    return;
  }
  if (stock.a) { showLive(stock.a, t("s_stock", { name: stock.a.name }), " ", ...keep(stock.a.symbol)); return; }
  if (bridge && !stockOnly && stock.error && stock.error.notFound) {  // BIST kodlarında ".IS" unutulmuş olabilir
    try { const a = await Analiz.analyzeStock(Q + ".IS"); showLive(a, t("s_bist", { name: a.name, sym: Q + ".IS" }), " ", ...keep(Q + ".IS")); return; } catch (e) { /* aşağı düş */ }
  }
  const allNotFound = coin.error && coin.error.notFound && (!bridge || (stock.error && stock.error.notFound));
  if (allNotFound) say(t("s_notfound", { q: Q }));
  else say(...rich("s_fail", { err: (stock.error || coin.error).message }, { link: link(t("add_github"), REQ) }));
}

// ---------------------------------------------------------------- yönlendirme
function route() {
  const h = location.hash;
  let m;
  if ((m = h.match(/^#\/a\/(.+)$/))) {
    const file = decodeURIComponent(m[1]);
    if (CURRENT && CURRENT.file === file) renderAsset(CURRENT); else openAsset(file);
  } else if ((m = h.match(/^#\/live\/(\d+)$/)) && LIVE[+m[1]]) { CURRENT = LIVE[+m[1]]; renderAsset(CURRENT); }
  else if ((m = h.match(/^#\/s\/(.+)$/))) openSymbol(decodeURIComponent(m[1]));
  else if ((m = h.match(/^#\/m\/([a-z]+)$/)) && SECTIONS.includes(m[1])) { CURRENT = null; renderMarket(m[1]); }
  else if (h === "#/sicil") { CURRENT = null; renderTrack(); }
  else if (h === "#/portfoy") { CURRENT = null; renderPortfolio(); }
  else if (h === "#/tarayici" && typeof renderScreener === "function") { CURRENT = null; renderScreener(); }
  else if (h === "#/arastirma" && typeof renderResearch === "function") { CURRENT = null; renderResearch(); }
  else if (h === "#/takvim" && typeof renderCalendar === "function") { CURRENT = null; renderCalendar(); }
  else if (h.startsWith("#/hesap") && typeof renderAccount === "function") { CURRENT = null; renderAccount(); }
  else { CURRENT = null; renderHome(); }
  window.scrollTo(0, 0);
}
function renderAll() {
  renderChromeText();
  if (CURRENT) { if (CURRENT.live && !CURRENT.generated_at) enrich(CURRENT); renderAsset(CURRENT); }
  else if (location.hash === "#/sicil") renderTrack();
  else if (location.hash === "#/portfoy") renderPortfolio();
  else if (location.hash === "#/tarayici" && typeof renderScreener === "function") renderScreener();
  else if (location.hash === "#/arastirma" && typeof renderResearch === "function") renderResearch();
  else if (location.hash === "#/takvim" && typeof renderCalendar === "function") renderCalendar();
  else if (location.hash.startsWith("#/hesap") && typeof renderAccount === "function") renderAccount();
  else { const m = location.hash.match(/^#\/m\/([a-z]+)$/); if (m && SECTIONS.includes(m[1])) renderMarket(m[1]); else renderHome(); }
}
addEventListener("hashchange", () => { if (!location.hash.startsWith("#/a/") || !CURRENT || CURRENT.file !== decodeURIComponent(location.hash.slice(4))) CURRENT = null; if (typeof interceptRoute === "function" && interceptRoute(location.hash)) return; route(); });
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (CHART.st && CHART.st.paint && document.body.contains($("chartWrap"))) CHART.st.paint(); else if (CURRENT) drawChart(CURRENT); }, 150); });

// ---------------------------------------------------------------- açılış
(function init() {
  const saved = store.get("lang");
  I18N.set(saved || "en");  // varsayılan dil İngilizce
  setupChrome();
  renderChromeText();
  const get = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([get("data/latest.json"), get("data/news.json"), get("data/sentiment.json")]).then(([l, n, s]) => {
    LATEST = l; NEWS = n && n.scores ? n : null; SENT = s;
    renderChromeText();
    route();
  });
  get("data/model.json").then((m) => { if (m) { Analiz.setModel(m); if (CURRENT && CURRENT.live) renderAll(); } });
  get("data/combos.json").then((c) => { if (c) { COMBOS = c; Analiz.setCombos(c); if (CURRENT && CURRENT.live) renderAll(); } });
  // CoinMarketCap sunucudan (GitHub Actions) gelen istekleri reddedebiliyor; tarayıcıdan doğrudan denenir.
  get("https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest").then((r) => {
    const d = r && r.data;
    if (!d || d.value == null) return;
    SENT = { ...(SENT || {}), crypto: { value: Math.round(d.value), label: d.value_classification, prev: null, source: "CoinMarketCap" } };
    renderChromeText();
  });
})();
/* Piyasa Analiz — site mantığı: ana ekran, varlık sayfası, canlı analiz, dil ve tema. */
"use strict";
const { t } = I18N;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* gizli mod */ } } };

const HZ = ["kisa", "orta", "uzun"];
const DEFAULTS = { tech_weight: { kisa: 0.7, orta: 0.75, uzun: 0.9 }, rank_weights: { kisa: 0.5, orta: 0.3, uzun: 0.2 }, signal_threshold: 15,
  horizons: { kisa: { interval: "1h", fwd: 24 }, orta: { interval: "1d", fwd: 20 }, uzun: { interval: "1wk", fwd: 12 } } };
const SECTIONS = ["crypto", "us", "bist", "commodities", "fx", "watch"];
const COMMODITY = { "GC=F": "metals", "SI=F": "metals", "PL=F": "metals", "PA=F": "metals", "HG=F": "metals", "BZ=F": "energy", "CL=F": "energy", "NG=F": "energy" };
const SERIES = [["close", "close", "--s1"], ["ema50", "EMA50", "--s2"], ["ema200", "EMA200", "--s3"]];
const REPO = location.hostname.endsWith("github.io") ? `https://github.com/${location.hostname.split(".")[0]}/${location.pathname.split("/")[1]}` : "https://github.com";
const REQ = REPO + "/actions/workflows/guncelle.yml";

let LATEST = null, NEWS = null, SENT = null, LIVE = [], CURRENT = null;
const settings = () => (LATEST && LATEST.settings) || DEFAULTS;

// ---------------------------------------------------------------- biçimlendirme
const nf = (v, d = 2) => v == null || Number.isNaN(v) ? "–" : Number(v).toLocaleString(I18N.locale, { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtP = (v) => v == null ? "–" : Math.abs(v) >= 1 ? nf(v) : Number(v).toLocaleString(I18N.locale, { maximumSignificantDigits: 4 });
// Görüntüleme para birimi (sağ üstte seçilir). Fiyatlar kendi para biriminden güncel kurla çevrilir;
// endeksler (puan) ve döviz kurları çevrilmez.
const CCY_SYM = { USD: "$", EUR: "€", GBP: "£", TRY: "₺", JPY: "¥", CHF: "CHF " };
let CCY = CCY_SYM[store.get("ccy")] ? store.get("ccy") : "USD";
function nativeCcy(sym, group) {
  sym = String(sym || "");
  if (group === "index" || group === "fx" || /^\^/.test(sym) || /=X$/.test(sym) || /^XU\d+\.IS$/.test(sym)) return null;
  return sym.endsWith(".IS") ? "TRY" : "USD";
}
function convert(v, from) {
  if (v == null || !from || from === CCY) return v;
  const r = LATEST && LATEST.fx && LATEST.fx.rates && LATEST.fx.rates[from] && LATEST.fx.rates[from][CCY];
  return r ? v * r : null;
}
// Fiyatı seçili para biriminde, simgesiyle yazar; kur yoksa kendi para biriminde bırakır
function money(v, sym, group) {
  const from = nativeCcy(sym, group);
  if (v == null || !from) return fmtP(v);
  const c = convert(v, from);
  return c == null ? CCY_SYM[from] + fmtP(v) : CCY_SYM[CCY] + fmtP(c);
}
const pct = (v) => v == null ? "–" : (v > 0 ? "+" : "") + nf(v) + "%";
const sgn = (v) => (v > 0 ? "+" : "") + v;
const dir = (s) => s >= 15 ? "up" : s <= -15 ? "down" : "flat";
const ICON = { up: "▲", down: "▼", flat: "■" };
const time = (iso) => new Date(iso).toLocaleString(I18N.locale, { dateStyle: "medium", timeStyle: "short" });
function ago(iso) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso)) / 60000));
  return m < 60 ? t("ago_m", { n: m }) : m < 48 * 60 ? t("ago_h", { n: Math.round(m / 60) }) : t("ago_d", { n: Math.round(m / 1440) });
}
const labelFor = (s) => s >= 50 ? "strong_up" : s >= 15 ? "up" : s > -15 ? "neutral" : s > -50 ? "down" : "strong_down";
const signalFor = (s) => s >= settings().signal_threshold ? "long" : s <= -settings().signal_threshold ? "short" : "wait";
const fwdText = (h) => { const x = settings().horizons[h]; return t("fwd_" + x.interval, { n: x.fwd }); };
function sigSpan(score, lab) {
  const s = el("span", "sig " + dir(score));
  s.append(el("i", "", ICON[dir(score)]), t("lab_" + (lab || labelFor(score))) + " (" + sgn(score) + ")");
  return s;
}
function newsSpan(ns) {
  const s = el("span", "sig " + dir(ns.score));
  s.append(el("i", "", ICON[dir(ns.score)]), t("nlab_" + ns.label) + " (" + sgn(ns.score) + ")");
  return s;
}
const pill = (sig) => el("span", "pill " + sig, t("sig_" + sig));
function link(text, href) { const a = el("a", "", text); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; return a; }
// "{link}" gibi yer tutucuları DOM düğümüyle doldurur
function rich(key, vars, nodes) {
  const out = [], s = t(key, vars);
  let last = 0;
  s.replace(/\{(\w+)\}/g, (m, k, i) => { if (nodes[k]) { out.push(s.slice(last, i), nodes[k]); last = i + m.length; } return m; });
  out.push(s.slice(last));
  return out;
}

// ---------------------------------------------------------------- birleşik skor (canlı analiz ve aranan varlıklar için)
function newsTarget(sym, section) {
  if (COMMODITY[sym]) return COMMODITY[sym];
  if (section === "fx" || /=X$/.test(sym)) return null;
  if (section === "crypto" || /-USD$|USDT$/.test(sym)) return "crypto";
  if (/\.IS$/.test(sym)) return "bist";
  if (/=F$/.test(sym)) return null;
  return "us";
}
// Birleşik skorda teknik ağırlık: piyasa ve vadeye göre (research/study.py), yoksa eski sabit değer
function techW(st, sym, k) {
  const m = st.tech_weight_market && st.tech_weight_market[Analiz.groupOf(sym)];
  return m && m[k] != null ? m[k] : st.tech_weight[k];
}
function enrich(a) {
  const st = settings(), target = a.news_target !== undefined ? a.news_target : newsTarget(a.symbol, a.section);
  a.news_target = target;
  const ns = NEWS && target && NEWS.scores[target];
  let num = 0, den = 0;
  for (const k of HZ) {
    const h = a.horizons[k];
    if (!h || h.score == null) continue;
    const n = ns && ns[k] && ns[k].count ? ns[k].score : null;
    const w = techW(st, a.symbol, k);
    h.news = n;
    h.combined = n == null ? h.score : Math.round(w * h.score + (1 - w) * n);
    h.signal = signalFor(h.combined);
    if (h.backtest) h.evidence = evidence(h.backtest, h.score);
    num += st.rank_weights[k] * h.combined; den += st.rank_weights[k];
  }
  if (den) { a.composite = Math.round(num / den); a.signal = signalFor(a.composite); }
  // Model varsa sinyal ondan gelir (run.py overall_signal ile aynı kural)
  const ms = HZ.filter((k) => a.horizons[k] && a.horizons[k].model && a.horizons[k].model.p != null);
  if (ms.length) {
    let e = 0, w = 0;
    for (const k of ms) { a.horizons[k].signal = a.horizons[k].model.signal; e += st.rank_weights[k] * (a.horizons[k].model.p - 0.5); w += st.rank_weights[k]; }
    a.edge = Math.round(1000 * e / w) / 10;
    const sigs = new Set(ms.map((k) => a.horizons[k].model.signal));
    a.signal = sigs.has("long") && !sigs.has("short") && a.edge > 0 ? "long" : sigs.has("short") && !sigs.has("long") && a.edge < 0 ? "short" : "wait";
  }
  // Görünüm (Long / eğilim / bekle) ve nedeni: analysis/outlook.py ile aynı kural
  const ok = {};
  for (const k of HZ) { const h = a.horizons[k]; if (h && h.score != null) { Object.assign(h, Analiz.horizonView(h)); ok[k] = h; } }
  a.view = Analiz.assetView(a.signal, ok, st.rank_weights);
  return a;
}
function evidence(bt, score) {
  const lab = labelFor(score), b = bt && bt.buckets[lab];
  return b ? { label: lab, ...b, base: bt.base, ic: bt.ic } : null;
}

// ---------------------------------------------------------------- üst çubuk: dil, tema, korku & açgözlülük
function setupChrome() {
  const sel = $("lang");
  sel.replaceChildren(...Object.entries(I18N.LANGS).map(([k, [name]]) => { const o = el("option", "", name); o.value = k; return o; }));
  sel.value = I18N.lang;
  sel.onchange = () => { I18N.set(sel.value); store.set("lang", sel.value); renderAll(); };
  $("theme").onclick = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme !== "dark";
    const apply = () => {
      if (dark) root.dataset.theme = "dark"; else delete root.dataset.theme;
      store.set("theme", dark ? "dark" : "light");
      renderChromeText();
    };
    // Tema yumuşak geçsin: destekleyen tarayıcıda tüm sayfa çapraz solar, diğerlerinde renkler geçişle değişir
    const still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) return apply();
    if (document.startViewTransition) { document.startViewTransition(apply); return; }
    root.classList.add("theme-anim");
    apply();
    setTimeout(() => root.classList.remove("theme-anim"), 650);
  };
}
function renderChromeText() {
  document.documentElement.lang = I18N.lang;
  $("t_title").title = t("subtitle");  // logo görsel; kapsam bilgisi ipucu olarak
  const dark = document.documentElement.dataset.theme === "dark";
  $("theme").textContent = dark ? "☀ " + t("theme_light") : "☾ " + t("theme_dark");
  $("theme").setAttribute("aria-pressed", dark);
  $("lang").setAttribute("aria-label", t("language"));
  if (typeof paintInstallRow === "function") paintInstallRow();
  if ($("setTitle")) { $("setTitle").textContent = t("settings"); $("setLangL").textContent = t("language"); $("setCcyL").textContent = t("currency"); $("setBtn").setAttribute("aria-label", t("settings")); $("setBtn").title = t("settings"); }
  $("q").placeholder = t("search_ph");
  $("go").textContent = t("analyze");
  $("disclaimer").textContent = t("disclaimer");
  const cr = $("credits");
  if (cr) {
    cr.replaceChildren(t("credit_data") + " ", link("CoinGecko", "https://www.coingecko.com"), ", ", link("Binance", "https://www.binance.com"), ", ", link("Yahoo Finance", "https://finance.yahoo.com"), ", ", link("CoinMarketCap", "https://coinmarketcap.com"), ". " + t("credit_note"));
  }
  if (typeof trackNav === "function") trackNav();
  $("updated").textContent = LATEST ? t("updated", { time: time(LATEST.generated_at) }) : "";
  const fg = $("fg"); fg.replaceChildren();
  fg.title = t("fg_title");
  if (SENT) for (const [k, key] of [["crypto", "fg_crypto"], ["stocks", "fg_stocks"]]) {
    const v = SENT[k];
    if (!v) continue;
    const c = el("span", "fgchip"), bar = el("span", "fgbar"), mark = el("i");
    mark.style.left = v.value + "%"; bar.append(mark);
    const lab = t("fg_" + String(v.label).toLowerCase());
    c.append(el("span", "muted", t(key)), el("b", "", v.value), bar, el("span", "", lab));
    c.title = t("fg_title") + " · " + v.source + (v.prev != null ? " · " + v.prev : "");
    fg.append(c);
  }
  const b = $("banner"); b.replaceChildren();
  if (LATEST && LATEST.demo) b.append(el("div", "banner", t("demo")));
  if (LATEST && LATEST.errors && LATEST.errors.length) {
    const d = el("details", "banner"); d.append(el("summary", "", t("errors", { list: LATEST.errors.length })), el("div", "muted", LATEST.errors.join(" · ")));
    b.append(d);
  }
}

// ---------------------------------------------------------------- ana ekran
function renderHome() {
  const v = $("view"); v.replaceChildren();
  v.append(guidePanel());
  if (typeof pfHomePanel === "function") { const pp = pfHomePanel(); if (pp) v.append(pp); }
  if (typeof myWatchPanel === "function") v.append(myWatchPanel());
  if (!LATEST) { v.append(el("div", "banner", t("load_fail"))); return; }
  // en güçlü 5 alım / 5 satım
  const p = el("section", "panel"), head = el("div", "panel-head");
  const byModel = LATEST.rank.coins.by === "model";
  head.append(el("h2", "", t("picks_title")), el("span", "muted", t(byModel ? "picks_note_model" : "picks_note", { n: LATEST.rank.coins.scanned, m: LATEST.rank.stocks.scanned })));
  const grid = el("div", "picks");
  for (const [kind, side] of [["coins", "buy"], ["coins", "sell"], ["stocks", "buy"], ["stocks", "sell"]]) {
    const box = el("div"); box.append(el("h3", "", t(`picks_${kind}_${side}`)));
    const list = LATEST.rank[kind][side], ul = el("ul", "plist");
    if (!list.length) ul.append(el("li", "muted", t("picks_none")));
    for (const a of list) {
      const li = el("li"), aa = el("a"); aa.href = "#/a/" + a.file;
      const nm = el("span", "nm", a.name); nm.append(el("small", "", a.symbol.replace(/-USD$/, "")));
      const ch = chgSpan(a.change_pct);
      if (typeof markLive === "function") markLive(ch, a, "chg");
      aa.append(typeof starButton === "function" ? starButton(a) : el("span"), nm, ch, sigWithPill(a.composite, a.signal, a.edge, a.pick));
      if (a.pick === "lean") li.classList.add("lean");
      li.append(aa); ul.append(li);
    }
    box.append(ul); grid.append(box);
  }
  p.append(head, grid); v.append(p);

  for (const sec of SECTIONS) {
    const list = LATEST.sections[sec] || [];
    if (!list.length) continue;
    const h = el("div", "sec"); h.id = "sec-" + sec; h.append(el("h2", "", t(sec === "watch" ? "sec_ghwatch" : "sec_" + sec)));
    v.append(h);
    if (sec === "fx" && LATEST.fx) v.append(fxPanel(LATEST.fx));
    if (sec === "crypto") v.append(mcapPanel());
    const cards = el("div", "cards");
    list.forEach((a) => cards.append(card(a)));
    v.append(cards);
  }
  const fp = foldPanel(perfPanel());
  const tl = el("p", "track-link"), ta = el("a", "", t("track_link")); ta.href = "#/sicil"; tl.append(ta);
  fp.querySelector(".fold-body").prepend(tl);
  v.append(fp);
}
// Kartlardaki mini grafik: son 30 günün kapanışları (yükselişte yeşil, düşüşte kırmızı)
function sparkline(vals) {
  if (!vals || vals.length < 2) return null;
  const W = 120, H = 28, mn = Math.min(...vals), mx = Math.max(...vals), rg = mx - mn || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1) * W).toFixed(1)},${(H - 2 - (v - mn) / rg * (H - 4)).toFixed(1)}`).join(" ");
  const up = vals[vals.length - 1] >= vals[0];
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "spark", preserveAspectRatio: "none", "aria-hidden": "true" });
  svg.append(svgEl("polyline", { points: pts, fill: "none", stroke: up ? "var(--up)" : "var(--down)", "stroke-width": "1.6",
    "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round", "stroke-linecap": "round" }));
  return svg;
}
// Canlı sinyal sicili: modelin gerçek zamanlı sonuçları (data/track.json, saatlik güncellenir)
async function renderTrack() {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const h = el("div", "sec market-head"); h.append(el("h2", "", t("track_title"))); v.append(h);
  const note = el("p", "muted", t("track_note")); v.append(note);
  let T = null;
  try { T = await fetch("data/track.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)); } catch (e) { /* yok */ }
  if (location.hash !== "#/sicil") return;
  if (!T || !T.since) { const p = el("section", "panel"); p.append(el("p", "", t("track_empty"))); v.append(p); return; }
  note.textContent = t("track_note") + " " + t("track_since", { date: T.since });
  const HL = (k) => t("h_" + k);
  const pctOrDash = (x) => (x == null ? "–" : nf(x, 1) + "%");
  const sp = el("section", "panel"), tb = el("table"), hr = el("tr");
  [t("track_h"), t("track_done"), t("track_hit"), t("track_avg"), t("track_open")].forEach((x) => hr.append(el("th", "", x)));
  tb.append(hr);
  const row = (label, s) => {
    const tr = el("tr"); tr.append(el("td", "", label), el("td", "num", String(s.n)));
    const hit = el("td", "num"); hit.append(el("b", s.hit == null ? "muted" : s.hit >= 50 ? "up" : "down", pctOrDash(s.hit))); tr.append(hit);
    tr.append(el("td", "num " + (s.avg > 0 ? "up" : s.avg < 0 ? "down" : "muted"), s.avg == null ? "–" : pct(s.avg)), el("td", "num", String(s.open)));
    return tr;
  };
  HZ.forEach((k) => T.by_horizon[k] && tb.append(row(HL(k), T.by_horizon[k])));
  tb.append(row(t("track_total"), T.total));
  const sc = el("div", "scroll"); sc.append(tb); sp.append(sc); v.append(sp);
  const list = (title, items, done) => {
    const p = el("section", "panel"), hd = el("div", "panel-head"); hd.append(el("h2", "", title), el("span", "muted", String(items.length)));
    p.append(hd);
    if (!items.length) {
      const first = T.open.map((r) => r.due).sort()[0];
      p.append(el("p", "muted", done ? t("track_none_yet", { date: first || "–" }) : t("picks_none")));
      return p;
    }
    const ul = el("ul", "plist trk");
    items.forEach((r) => {
      const li = el("li"), a = el("a"); a.href = "#/s/" + encodeURIComponent(r.s);
      const nm = el("span", "nm", r.n); nm.append(el("small", "", r.s.replace(/-USD$/, "") + " · " + HL(r.h) + " · " + r.d));
      const px = el("span", "muted num", money(r.px, r.s, r.g) + (done ? " → " + money(r.exit, r.s, r.g) : ""));
      const res = done ? el("span", "num " + (r.hit ? "up" : "down"), (r.hit ? "✓ " : "✗ ") + pct(r.ret)) : el("span", "muted", t("track_due", { date: r.due }));
      a.append(nm, pill(r.sig), px, res); li.append(a); ul.append(li);
    });
    p.append(ul);
    return p;
  };
  v.append(list(t("track_recent"), T.recent, true), list(t("track_pending"), T.open, false));
}
// Tek piyasa görünümü (☰ menüden): yalnızca o piyasanın varlıkları
function renderMarket(sec) {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  if (!LATEST) { v.append(el("div", "banner", t("load_fail"))); return; }
  const list = LATEST.sections[sec] || [];
  const total = list.length + ((LATEST.more && LATEST.more[sec]) || []).length;
  const h = el("div", "sec market-head"); h.append(el("h2", "", t(sec === "watch" ? "sec_ghwatch" : "sec_" + sec)), el("span", "muted", t("market_count", { n: total })));
  v.append(h);
  if (sec === "fx" && LATEST.fx) v.append(fxPanel(LATEST.fx));
  if (sec === "crypto") v.append(mcapPanel());
  const more = (LATEST.more && LATEST.more[sec]) || [];
  if (!list.length && !more.length) { v.append(el("p", "muted", t("picks_none"))); return; }
  const cards = el("div", "cards");
  list.forEach((a) => cards.append(card(a)));
  v.append(cards);
  if (more.length) {
    const h2 = el("div", "sec"); h2.append(el("h2", "", t("market_more")), el("span", "muted", t("market_count", { n: more.length })));
    const c2 = el("div", "cards");
    more.forEach((a) => c2.append(card(a)));
    v.append(h2, c2);
  }
}
function sigWithPill(score, sig, edge, pick) {
  const s = el("span");
  if (edge != null && pick === "lean") { s.append(el("span", "pill wait", t("candidate")), el("span", "muted num", " " + sgn(Math.round(edge * 10) / 10))); s.title = t("lean_tip", { v: sgn(Math.round(edge * 10) / 10) }); }
  else if (edge != null) { s.append(pill(sig), el("span", "muted num", " " + nf(Math.abs(edge), 1))); s.title = t("strength_long", { v: nf(Math.abs(edge), 1) }); }
  else s.append(pill(sig), el("span", "muted num", " " + sgn(score)));
  return s;
}
// "**kalın** metin" -> <b>kalın</b> metin (çeviriler düz metin kalır)
function boldText(text) {
  const f = document.createDocumentFragment();
  text.split("**").forEach((part, i) => f.append(i % 2 ? el("b", "", part) : document.createTextNode(part)));
  return f;
}
function guidePanel() {
  const b = el("button", "btn guidebtn", "ⓘ " + t("guide_title")); b.type = "button";
  b.onclick = openGuide;
  return b;
}
function openGuide() {
  const d = el("dialog", "guide-dlg");
  const x = el("button", "btn x", "✕"); x.type = "button"; x.setAttribute("aria-label", t("menu_close")); x.onclick = () => closeDialog(d);
  const ul = el("ul");
  for (const k of ["guide_price", "guide_signal", "guide_prob", "guide_strength", "guide_fg", "guide_use"]) { const li = el("li"); li.append(boldText(t(k, { L: t("sig_long"), S: t("sig_short"), W: t("sig_wait") }))); ul.append(li); }
  d.append(x, el("h2", "", t("guide_title")), ul, el("p", "muted", t("guide_note")));
  d.addEventListener("click", (e) => { if (e.target === d) closeDialog(d); });  // dışına tıklayınca kapanır
  d.addEventListener("cancel", (e) => { e.preventDefault(); closeDialog(d); });  // Esc
  d.addEventListener("close", () => d.remove());
  document.body.append(d);
  d.showModal();
  if (d.animate) d.animate([{ opacity: 0, transform: "translateY(10px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2, .8, .2, 1)" });
}
// Pencere kapanırken yumuşakça söner
function closeDialog(d) {
  if (d.dataset.closing) return;
  d.dataset.closing = "1";
  if (!d.animate) return d.close();
  const a = d.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(6px) scale(.98)" }], { duration: 180, easing: "ease-in", fill: "forwards" });
  let done = false;
  const fin = () => { if (!done) { done = true; d.close(); } };
  a.onfinish = fin; setTimeout(fin, 260);
}
// Kartlardaki vade satırları: başlık + olasılık (üstüne gelince açıklama)
function miniHead() { const r = el("div", "mhead"); r.append(el("span", "", ""), el("span", "", t("chance_up"))); return r; }
function probSpan(k, p, sig) {
  const s = el("span"); s.title = t("prob_tip", { h: t("dur_" + k), p: nf(100 * p, 0) });
  s.append(el("span", "muted num", nf(100 * p, 0) + "% "), pill(sig));
  return s;
}
function chgSpan(v) { const c = el("span", "num " + (v > 0 ? "up" : v < 0 ? "down" : "muted"), pct(v)); c.title = t("chg_tip"); return c; }
function card(a) {
  const c = el("a", "card"); c.href = "#/a/" + a.file;
  const top = el("div", "top"), nm = el("strong", "", a.name);
  if (a.user) nm.append(el("span", "badge", "★"));
  if (typeof starButton === "function") nm.append(starButton(a));
  top.append(nm, pill(a.view || a.signal));
  const price = el("div", "price num", money(a.price, a.symbol, a.group) + " ");
  const chg = chgSpan(a.change_pct); chg.style.fontSize = "13px";
  price.append(chg);
  if (typeof markLive === "function") markLive(price, a, "price");
  const minis = el("div", "minis");
  if (HZ.some((k) => a.h[k] && a.h[k].p != null)) minis.append(miniHead());
  for (const k of HZ) {
    const r = el("div"); r.append(el("span", "muted", t("h_" + k)));
    const h = a.h[k];
    if (h && h.p != null) r.append(probSpan(k, h.p, h.v || h.s));
    else r.append(h ? sigSpan(h.c) : el("span", "muted", "–"));
    minis.append(r);
  }
  const sp = sparkline(a.spark);
  c.append(top, el("div", "muted", a.symbol + " · " + t("g_" + a.group)), price);
  if (sp) c.append(sp);
  c.append(minis);
  return c;
}
// ---------------------------------------------------------------- toplam kripto piyasa değeri (CoinGecko /global, saatlik toplanır)
let MCAP_P = null;
const loadMcap = () => (MCAP_P = MCAP_P || fetch("data/crypto_mcap.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
const MCAP_RANGES = [["1w", 7], ["1m", 30], ["3m", 91], ["1y", 365]];
function mcapPanel() {
  const p = el("section", "panel mcap"); p.hidden = true;
  loadMcap().then((M) => {
    if (!M || !M.total || !document.body.contains(p)) return;
    const head = el("div", "panel-head"), stats = el("div", "mcap-stats");
    head.append(el("h2", "", t("mcap_title")));
    const big = el("b", "num mcap-big", compactMoney(M.total, "USD"));
    const chg = M.chg24 != null ? chgSpan(Math.round(M.chg24 * 100) / 100) : "";
    const s1 = el("div", "mcap-main"); s1.append(big, " ", chg, el("span", "muted", " " + t("mcap_chg")));
    const st = (lab, val) => { const d = el("span", "muted"); d.append(lab + " ", el("b", "num", val)); return d; };
    stats.append(s1);
    if (M.vol24 != null) stats.append(st(t("mcap_vol"), compactMoney(M.vol24, "USD")));
    if (M.btc_dom != null) stats.append(st(t("mcap_dom"), nf(M.btc_dom, 1) + "%"));
    let rng = store.get("mcapRng") || "3m";
    const box = el("div", "mcap-chart"), note = el("p", "muted mcap-note");
    const seg = segGroup(t("ch_range"), MCAP_RANGES.map(([k]) => [k, t("rng_" + k)]), rng, (k) => { rng = k; store.set("mcapRng", k); draw(); });
    head.append(seg);
    const src = el("p", "muted info-src"); src.append(t("credit_data") + " ", link("CoinGecko", "https://www.coingecko.com"), " · " + time(M.generated_at));
    const draw = () => {
      const days = (MCAP_RANGES.find((x) => x[0] === rng) || MCAP_RANGES[2])[1];
      const cut = Date.now() - days * 864e5;
      const pick = (rows) => rows.map(([d, v, e]) => ({ t: Date.parse(d), v, e: !!e })).filter((x) => x.t >= cut && x.v > 0);
      const hourly = pick((M.hourly || []).map(([d, v]) => [d, v, 0]));
      let pts = rng === "1w" && hourly.length > 24 ? hourly : pick(M.daily || []);
      if (pts.length < 8 && hourly.length > pts.length) pts = hourly;  // geçmiş henüz kuruluyorsa saatlik noktalar
      box.replaceChildren(); note.textContent = "";
      if (pts.length < 2) { box.append(el("p", "muted", t("insufficient"))); return; }
      const W = 600, H = 170, mn = Math.min(...pts.map((x) => x.v)), mx = Math.max(...pts.map((x) => x.v)), pad = (mx - mn) * 0.08 || mx * 0.01;
      const lo = mn - pad, hi = mx + pad, t0 = pts[0].t, t1 = pts[pts.length - 1].t;
      const X = (x) => ((x - t0) / (t1 - t0 || 1)) * W, Y = (v) => H - ((v - lo) / (hi - lo)) * H;
      const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img", "aria-label": t("mcap_title") });
      [0.25, 0.5, 0.75].forEach((f) => svg.append(svgEl("line", { x1: 0, x2: W, y1: H * f, y2: H * f, stroke: "var(--grid)", "stroke-width": 1, "vector-effect": "non-scaling-stroke" })));
      const line = (arr, dash) => svgEl("polyline", { points: arr.map((x) => X(x.t).toFixed(1) + "," + Y(x.v).toFixed(1)).join(" "), fill: "none", stroke: "var(--s1)", "stroke-width": 2,
        "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round", "stroke-linecap": "round", ...(dash ? { "stroke-dasharray": "4 4", opacity: 0.75 } : {}) });
      const lastEst = pts.map((x) => x.e).lastIndexOf(true);
      if (lastEst >= 0) { svg.append(line(pts.slice(0, lastEst + 2), true)); note.textContent = t("mcap_est"); }
      if (lastEst + 1 < pts.length - 1) svg.append(line(pts.slice(Math.max(0, lastEst + 1)), false));
      const cross = svgEl("line", { y1: 0, y2: H, stroke: "var(--text-3)", "stroke-width": 1, "vector-effect": "non-scaling-stroke", visibility: "hidden" });
      svg.append(cross);
      const axis = el("div", "mcap-axis num muted"); axis.append(el("span", "", compactMoney(hi, "USD")), el("span", "", compactMoney(lo, "USD")));
      const dot = el("i", "mcap-dot"), tip = el("div", "mcap-tip num"); dot.hidden = tip.hidden = true;
      const wrap = el("div", "mcap-plot"); wrap.append(svg, dot, tip, axis);
      const dfmt = (ms) => new Date(ms).toLocaleString(I18N.locale, rng === "1w" ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
      const move = (ev) => {
        const r = svg.getBoundingClientRect(), cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) / r.width * W;
        let i = 0, best = Infinity; pts.forEach((x, j) => { const d = Math.abs(X(x.t) - cx); if (d < best) { best = d; i = j; } });
        const q = pts[i], px = X(q.t) / W * r.width, py = Y(q.v) / H * r.height;
        cross.setAttribute("x1", X(q.t)); cross.setAttribute("x2", X(q.t)); cross.setAttribute("visibility", "visible");
        dot.hidden = tip.hidden = false; dot.style.left = px + "px"; dot.style.top = py + "px";
        tip.textContent = dfmt(q.t) + " · " + compactMoney(q.v, "USD") + (q.e ? " *" : "");
        tip.style.left = Math.min(Math.max(px, 70), r.width - 70) + "px";
      };
      const leave = () => { cross.setAttribute("visibility", "hidden"); dot.hidden = tip.hidden = true; };
      wrap.addEventListener("pointermove", move); wrap.addEventListener("pointerleave", leave);
      box.append(wrap);
    };
    p.replaceChildren(head, stats, box, note, src);
    p.hidden = false;
    draw();
  });
  return p;
}

function fxPanel(fx) {
  const p = el("section", "panel"), head = el("div", "panel-head");
  head.append(el("h3", "", t("fx_matrix")), el("span", "muted", t("fx_note")));
  const tb = el("table"), hr = el("tr"); hr.append(el("th", "", ""));
  fx.ccys.forEach((c) => hr.append(el("th", "", c))); tb.append(hr);
  for (const a of fx.ccys) {
    const tr = el("tr"); tr.append(el("th", "", a));
    for (const b of fx.ccys) {
      const td = el("td", "num");
      if (a === b) td.textContent = "–";
      else {
        const r = fx.rates[a][b], c = fx.change_pct[a][b];
        td.append(document.createTextNode(r >= 100 ? nf(r, 2) : r >= 1 ? nf(r, 4) : Number(r).toLocaleString(I18N.locale, { maximumSignificantDigits: 4 })));
        td.append(el("small", c > 0 ? "up" : c < 0 ? "down" : "muted", pct(c)));
      }
      tr.append(td);
    }
    tb.append(tr);
  }
  const s = el("div", "scroll"); s.append(tb);
  p.append(head, s);
  return p;
}
function modelPanel(M) {
  const p = el("section", "panel"), head = el("div", "panel-head");
  head.append(el("h2", "", t("perfm_title")), el("span", "muted", t("perfm_trained", { time: time(M.trained_at) })));
  p.append(head, el("p", "muted", t("perfm_note")));
  const cell = (st) => {
    const td = el("td", "num");
    if (!st || st.hit == null) { td.textContent = "–"; return td; }
    const b = el("b", st.ok ? (st.hit > st.base ? "up" : "") : "muted", nf(st.hit, 1) + "%");
    td.append(b, el("small", "muted", t("perfm_always") + " " + nf(st.base, 1) + "% · n=" + st.n.toLocaleString(I18N.locale) + (st.ok ? "" : " · " + t("perfm_off"))));
    return td;
  };
  for (const k of HZ) {
    const hm = M.horizons[k];
    if (!hm) continue;
    p.append(el("h3", "", t("h_" + k) + " · " + t("hd_" + k) + " · " + fwdText(k)));
    const tb = el("table"), hr = el("tr");
    [t("perfm_market"), t("perfm_long"), t("perfm_short"), t("perfm_cover")].forEach((x) => hr.append(el("th", "", x)));
    tb.append(hr);
    for (const g of ["crypto", "us", "bist", "commodity", "fx", "all"]) {
      const st = hm.groups[g];
      if (!st) continue;
      const tr = el("tr");
      tr.append(el("td", "", t("g_" + g)), cell(st.long), cell(st.short), el("td", "num", nf(st.cover, 0) + "%"));
      tb.append(tr);
    }
    const sc = el("div", "scroll"); sc.append(tb); p.append(sc);
  }
  return p;
}
// Paneli açılır-kapanır düğmeye çevirir: başlık düğme olur, içerik altında açılır (kapalı başlar)
function foldPanel(p) {
  const h2 = p.querySelector(".panel-head h2");
  const d = el("details", "panel fold");
  const s = el("summary");
  s.append(el("span", "fold-title", h2 ? h2.textContent : ""), el("span", "chev", "▾"));
  if (h2) h2.remove();
  const body = el("div", "fold-body");
  body.append(...p.childNodes);
  d.append(s, body);
  return d;
}
function perfPanel() {
  if (LATEST.model) return modelPanel(LATEST.model);
  const p = el("section", "panel"), head = el("div", "panel-head");
  head.append(el("h2", "", t("perf_title")));
  p.append(head, el("p", "muted", t("perf_note")));
  const g = el("div", "perf");
  for (const k of HZ) {
    const x = LATEST.performance && LATEST.performance[k];
    if (!x) continue;
    const b = el("div");
    b.append(el("h3", "", t("h_" + k) + " · " + t("hd_" + k)));
    const row = el("div", "perf");
    const s1 = el("div", "stat"); s1.append(el("span", "muted", t("perf_hit")), el("b", "num", x.hit == null ? "–" : nf(x.hit, 1) + "%"));
    const s2 = el("div", "stat"); s2.append(el("span", "muted", t("perf_ic")), el("b", "num", nf(x.ic, 3)));
    row.append(s1, s2);
    b.append(row, el("div", "muted", t("perf_assets", { a: x.assets, n: x.samples.toLocaleString(I18N.locale), fwd: fwdText(k) })),
      el("div", "muted", t("perf_beat", { k: x.beat_base, a: x.assets })));
    b.append(bucketChart(x.buckets));
    g.append(b);
  }
  p.append(g, el("p", "muted", t("perf_read")));
  return p;
}

// Skor bölgesine göre ortalama ileri getiri: yatay çubuklar, sıfır çizgisi ortada, değerler etiketli.
// Skor bölgelerine göre geçmiş getiri. Çubuklar tüm dönemlerin ortalamasına göre farkı gösterir:
// ortalamadan iyi = yeşil, kötü = kırmızı. (Mutlak getiriye göre boyamak, genel olarak yükselen bir varlıkta
// her bölgeyi yeşil gösterip asıl bilgiyi, yani bölgeler arasındaki farkı gizliyordu.)
function bucketChart(buckets, opt = {}) {
  const labs = ["strong_up", "up", "neutral", "down", "strong_down"].filter((l) => buckets[l]);
  const tot = labs.reduce((s, l) => s + buckets[l].n, 0) || 1;
  const base = opt.base != null ? opt.base : labs.reduce((s, l) => s + buckets[l].mean * buckets[l].n, 0) / tot;
  const W = 340, rowH = 22, H = labs.length * rowH + 6, L = 96, R = 104;
  const mx = Math.max(...labs.map((l) => Math.abs(buckets[l].mean - base)), 0.01);
  const mid = L + (W - L - R) / 2, half = (W - L - R) / 2;
  const box = el("div", "bkt");
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": t("bt_rel") });
  svg.append(svgEl("line", { x1: mid, x2: mid, y1: 0, y2: H, stroke: "var(--text-3)", "stroke-dasharray": "2 3" }));
  labs.forEach((l, i) => {
    const b = buckets[l], d = b.mean - base, y = 3 + i * rowH, w = Math.max(1.5, (Math.abs(d) / mx) * half);
    const now = opt.current === l;
    if (now) svg.append(svgEl("rect", { x: 0, y: y + 1, width: W, height: rowH - 2, rx: 4, fill: "var(--flat-bg)" }));
    const name = svgEl("text", { x: 4, y: y + 14, class: "lbl" + (now ? " now" : "") }); name.textContent = t("lab_" + l) + (now ? " ◂" : ""); svg.append(name);
    const rect = svgEl("rect", { x: d >= 0 ? mid : mid - w, y: y + 4, width: w, height: 12, rx: 3, fill: d >= 0 ? "var(--up)" : "var(--down)" });
    const tt = svgEl("title", {}); tt.textContent = `${t("lab_" + l)}: ${t("bt_avg")} ${pct(b.mean)} (${t("bt_vs_base")} ${pct(Math.round(d * 100) / 100)}) · ${t("bt_rose")} ${nf(b.up, 1)}% · n=${b.n}`;
    rect.append(tt); svg.append(rect);
    const val = svgEl("text", { x: W - 4, y: y + 14, "text-anchor": "end" }); val.textContent = pct(b.mean) + " · " + nf(b.up, 0) + "%↑"; svg.append(val);
  });
  box.append(svg, el("div", "muted bkt-base", t("bt_base", { v: pct(Math.round(base * 100) / 100) })));
  if (opt.ic != null) {
    const key = opt.ic <= -0.05 ? "bt_ic_neg" : opt.ic >= 0.05 ? "bt_ic_pos" : "bt_ic_flat";
    box.append(el("p", "bkt-read " + (key === "bt_ic_neg" ? "warn" : ""), t(key)));
  }
  return box;
}

// ---------------------------------------------------------------- varlık sayfası
async function openAsset(file) {
  const v = $("view"); v.replaceChildren(el("p", "muted", t("loading")));
  try {
    const r = await fetch("data/assets/" + encodeURIComponent(file) + ".json", { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    CURRENT = await r.json();
    CURRENT.file = file;
  } catch (e) { v.replaceChildren(el("div", "banner", t("not_found"))); return; }
  renderAsset(CURRENT);
}

function renderAsset(a) {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const head = el("div", "ahead"), left = el("div");
  const h = el("h2", "", a.name); h.style.fontSize = "22px";
  if (a.live) h.append(el("span", "badge", t("live")));
  if (typeof starButton === "function") h.append(starButton(a));
  if (typeof pfButton === "function") h.append(pfButton(a));
  if (typeof shareButton === "function") h.append(shareButton(a));
  left.append(h, el("div", "muted", a.symbol + (a.group ? " · " + t("g_" + a.group) : "")));
  const right = el("div"), price = el("span", "price num", money(a.price, a.symbol, a.group) + " ");
  price.append(chgSpan(a.change_pct));
  if (typeof markLive === "function") markLive(price, a, "price");
  right.append(price, el("div", "muted", a.live_at ? t("live_at", { time: time(a.live_at), src: t(a.source === "binance" ? "src_binance_s" : "src_yahoo_s") })
    : a.generated_at ? t("updated", { time: time(a.generated_at) }) : ""));
  head.append(left, right); v.append(head);
  v.append(infoPanel(a), signalPanel(a), assetTrackPanel(a), chartPanel(a), typeof comparePanel === "function" ? comparePanel(a) : "", horizonsGrid(a), newsPanel(a), sourcesPanel(a));
  requestAnimationFrame(() => drawChart(a));
}

// ---------------------------------------------------------------- bilgi kartı: piyasa değeri, hacim, arz…
let INFO = null, INFO_P = null;
function loadInfo() {
  if (!INFO_P) INFO_P = fetch("data/info.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => (INFO = j));
  return INFO_P;
}
function compactNum(v, frac = 2) {
  return v == null ? "–" : new Intl.NumberFormat(I18N.locale, { notation: "compact", maximumFractionDigits: frac }).format(v);
}
function compactMoney(v, from) {
  if (v == null) return "–";
  const c = from ? convert(v, from) : null;
  const ccy = c != null ? CCY : from;
  const sym = ccy ? (CCY_SYM[ccy] || ccy + " ") : "";
  return sym + compactNum(c != null ? c : v);
}
const INFO_I = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 7.2v4M8 4.8v.01" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
function infoPanel(a) {
  const p = el("section", "panel info-panel"); p.hidden = true;
  loadInfo().then((j) => {
    const d = j && j.items && j.items[a.symbol];
    if (!d || !document.body.contains(p)) return;
    const coin = d.src === "coingecko", from = coin ? "USD" : d.currency || nativeCcy(a.symbol, a.group);
    const unit = coin ? " " + a.symbol.replace(/\d*-USD$/, "") : "";
    const head = el("div", "panel-head");
    const h = el("h2", "", t("info_title"));
    if (d.rank) h.append(el("span", "rankpill", "#" + d.rank));
    head.append(h);
    const rows = [];
    const add = (key, val, extra) => { if (val == null || val === "–") return; rows.push([key, val, extra]); };
    const chg = (x) => { if (x == null) return null; const s = el("span", "num " + (x > 0 ? "up" : x < 0 ? "down" : "muted"), (x > 0 ? "▲ " : x < 0 ? "▼ " : "") + nf(Math.abs(x), 2) + "%"); return s; };
    if (coin) {
      add("mcap", compactMoney(d.market_cap, from), chg(d.mcap_chg));
      add("vol24", compactMoney(d.volume, from));
      if (d.vol_mcap != null) add("vol_mcap", nf(d.vol_mcap, 2) + "%");
      add("fdv", d.fdv ? compactMoney(d.fdv, from) : null);
      if (d.circ != null) {
        const ring = d.max ? (() => { const f = Math.max(0, Math.min(1, d.circ / d.max)), r = 6, c = 2 * Math.PI * r;
          const sv = svgEl("svg", { viewBox: "0 0 16 16", width: 15, height: 15, class: "ring" });
          sv.append(svgEl("circle", { cx: 8, cy: 8, r, fill: "none", stroke: "var(--line)", "stroke-width": 2.4 }),
            svgEl("circle", { cx: 8, cy: 8, r, fill: "none", stroke: "var(--s1)", "stroke-width": 2.4, "stroke-dasharray": `${(f * c).toFixed(2)} ${c.toFixed(2)}`, transform: "rotate(-90 8 8)", "stroke-linecap": "round" }));
          const w = el("span", "ringwrap"); w.title = t("circ_of_max", { p: nf(100 * f, 1) }); w.append(sv); return w; })() : null;
        add("circ", compactNum(d.circ) + unit, ring);
      }
      add("total_sup", d.total != null ? compactNum(d.total) + unit : null);
      add("max_sup", d.max != null ? compactNum(d.max) + unit : "∞");
      add("high24", d.high24 != null ? money(d.high24, a.symbol, a.group) : null);
      add("low24", d.low24 != null ? money(d.low24, a.symbol, a.group) : null);
      if (d.ath != null) add("ath", money(d.ath, a.symbol, a.group), chg(d.ath_chg));
    } else {
      add("mcap", d.market_cap ? compactMoney(d.market_cap, from) : null);
      add("volume", d.volume != null ? compactNum(d.volume) : null);
      add("avg_vol", d.avg_volume != null ? compactNum(d.avg_volume) : null);
      add("pe", d.pe != null ? nf(d.pe, 2) : null);
      add("fwd_pe", d.fwd_pe != null ? nf(d.fwd_pe, 2) : null);
      add("eps", d.eps != null ? fmtP(d.eps) : null);
      add("div_yield", d.div_yield != null ? nf(d.div_yield, 2) + "%" : null);
      add("beta", d.beta != null ? nf(d.beta, 2) : null);
      add("high52", d.high52 != null ? money(d.high52, a.symbol, a.group) : null);
      add("low52", d.low52 != null ? money(d.low52, a.symbol, a.group) : null);
      add("shares", d.shares != null ? compactNum(d.shares) : null);
      if (d.sector) add("sector", d.sector + (d.industry ? " · " + d.industry : ""));
    }
    if (!rows.length) return;
    const dl = el("dl", "info-grid");
    rows.forEach(([key, val, extra]) => {
      const dt = el("dt", "", t("inf_" + key));
      const tip = I18N.has ? (I18N.has("tip_" + key) ? t("tip_" + key) : "") : t("tip_" + key);
      if (tip && tip !== "tip_" + key) { const i = el("span", "itip"); i.innerHTML = INFO_I; i.title = tip; i.tabIndex = 0; i.setAttribute("aria-label", tip); dt.append(i); }
      const dd = el("dd", "num"); dd.append(val); if (extra) dd.append(" ", extra);
      dl.append(dt, dd);
    });
    // CoinGecko ücretsiz planı bağlantılı "Data provided by CoinGecko" atfı istiyor
    const src = el("p", "muted info-src");
    src.append(t("credit_data") + " ", coin ? link("CoinGecko", "https://www.coingecko.com") : link("Yahoo Finance", "https://finance.yahoo.com"), " · " + time(d.at));
    p.replaceChildren(head, dl, src);
    p.hidden = false;
    p.animate && !reduceMotion() && p.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "ease-out" });
  });
  return p;
}

// ---------------------------------------------------------------- varlığın kendi sinyal sicili
let TRACK_P = null;
const loadTrack = () => (TRACK_P = TRACK_P || fetch("data/track.json?t=" + Date.now(), { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
function assetTrackPanel(a) {
  const p = el("section", "panel atrack"); p.hidden = true;
  loadTrack().then((T) => {
    if (!T || !T.since || !document.body.contains(p)) return;
    const A = T.by_asset && T.by_asset[a.symbol];
    const head = el("div", "panel-head"), all = el("a", "muted", t("track_asset_all")); all.href = "#/sicil";
    head.append(el("h2", "", t("track_asset_title")), all);
    p.replaceChildren(head);
    if (!A || !A.items || !A.items.length) {
      p.append(el("p", "muted", t("track_asset_none")));
    } else {
      const sum = el("div", "atrack-sum");
      const stat = (lab, val, cls) => { const d = el("div", "stat"); d.append(el("span", "muted", lab), el("b", "num " + (cls || ""), val)); return d; };
      sum.append(stat(t("track_done"), String(A.n)),
        stat(t("track_hit"), A.hit == null ? "–" : nf(A.hit, 1) + "%", A.hit == null ? "muted" : A.hit >= 50 ? "up" : "down"),
        stat(t("track_avg"), A.avg == null ? "–" : pct(A.avg), A.avg > 0 ? "up" : A.avg < 0 ? "down" : "muted"),
        stat(t("track_open"), String(A.open)));
      const ul = el("ul", "plist trk");
      A.items.forEach((r) => {
        const li = el("li"), row = el("div", "trow");
        const nm = el("span", "nm", t("h_" + r.h)); nm.append(el("small", "", r.d));
        const done = r.exit != null;
        const px = el("span", "muted num", money(r.px, a.symbol, a.group) + (done ? " → " + money(r.exit, a.symbol, a.group) : ""));
        const res = done ? el("span", "num " + (r.hit ? "up" : "down"), (r.hit ? "✓ " : "✗ ") + pct(r.ret)) : el("span", "muted", t("track_due", { date: r.due }));
        row.append(nm, pill(r.sig), px, res); li.append(row); ul.append(li);
      });
      p.append(sum, ul);
    }
    p.hidden = false;
  });
  return p;
}

function meter(score, label) {
  const m = el("div", "meter"); m.setAttribute("role", "img"); m.setAttribute("aria-label", label + " " + sgn(score) + " (−100 … +100)");
  const dot = el("div", "dot"); dot.style.left = (50 + score / 2) + "%";
  m.append(el("div", "track"), el("div", "zone"), el("div", "mid"), dot);
  return m;
}

function signalPanel(a) {
  const p = el("section", "panel signal");
  const l = el("div");
  const V = a.view || a.signal;
  l.append(el("h3", "", t("sig_title")), el("div", "bigsig " + V, t("sig_" + V)));
  if (a.edge != null) l.append(el("div", "muted", t("strength_long", { v: nf(Math.abs(a.edge), 1) })));
  else l.append(el("div", "muted", t("overall") + ": " + t("lab_" + labelFor(a.composite)) + " (" + sgn(a.composite) + ")"), meter(a.composite, t("overall")));
  const btn = el("button", "btn primary", t("analyze_now")); btn.type = "button";
  const live = el("div", "live muted"); live.setAttribute("role", "status");
  if (a.live_at && a.live_prev) {
    const same = a.live_prev === a.signal;
    live.classList.remove("muted"); live.classList.add("live-done");
    live.textContent = "✓ " + t(same ? "live_done" : "live_changed", { time: time(a.live_at), sig: t("sig_" + a.signal), old: t("sig_" + a.live_prev) });
  }
  btn.onclick = () => analyzeNow(a, btn, live);
  l.append(btn, live);
  const r = el("div");
  const usesModel = HZ.some((k) => a.horizons[k] && a.horizons[k].model);
  r.append(el("p", "", t((usesModel || V.startsWith("lean") ? "sigm_" : "sig_") + V + "_x")));
  if (usesModel) r.append(el("p", "muted sig-legend", t("sig_legend") + " " + t("sig_legend_lean")));
  const ul = el("ul", "ev");
  for (const k of HZ) {
    const h = a.horizons[k];
    if (!h || h.score == null) continue;
    const li = el("li");
    li.append(el("b", "", t("h_" + k) + ": "), pill(h.view || h.signal), " " + t("tech") + " " + sgn(h.score) + (h.news != null ? " · " + t("news") + " " + sgn(h.news) : "") + " → " + t("combined") + " " + sgn(h.combined));
    ul.append(li);
    if (h.model) {
      ul.append(el("li", "muted", modelText(h.model)));
      const cf = conflictText(h);
      if (cf) ul.append(el("li", "conflict", cf));
    }
    // Onaylı sinyal yoksa: neden bekle / hangi yöne eğilim, ve hangi seviyeler tabloyu değiştirir
    const wt = whyText(h);
    if (wt) ul.append(el("li", "why", wt));
    if (wt && h.levels) ul.append(el("li", "muted watch", t("why_watch", { res: fmtP(h.levels.resistance), sup: fmtP(h.levels.support) })));
    if (h.model) continue;
    const e = h.evidence;
    if (e) ul.append(el("li", "muted", t("evidence", { h: t("h_" + k), lab: t("lab_" + e.label), mean: pct(e.mean), fwd: fwdText(k), up: nf(e.up, 1), bmean: pct(e.base.mean), bup: nf(e.base.up, 1) })));
  }
  r.append(ul, el("p", "muted", t("sig_disclaimer")));
  p.append(l, r);
  return p;
}

// Model etiketi ile trend skoru ters yönü gösteriyorsa kısa bir açıklama (ör. Long ama birleşik skor −52)
function conflictText(h) {
  const m = h && h.model, c = h && h.combined;
  if (!m || c == null || (m.signal === "long" ? c > -10 : m.signal === "short" ? c < 10 : true)) return "";
  const rev = h.backtest && h.backtest.ic != null && h.backtest.ic <= -0.05;  // bucketChart'taki "ters çalıştı" notuyla aynı eşik
  return t("conflict_" + m.signal) + (rev ? " " + t("conflict_rev") : "");
}

// Görünümün nedeni (analysis/outlook.py "why" kodları)
function whyText(h) {
  const v = h && h.view; if (!v || v === "long" || v === "short") return "";
  const m = h.model || {}, c = sgn(h.combined || 0), dir = (x) => t(x > 0 ? "dir_up" : "dir_down");
  const mdir = m.unreliable ? t(m.unreliable === "long" ? "dir_up" : "dir_down") : "";
  if (h.why === "lean") {
    const src = [];
    if (m.unreliable && m.hit != null && m.base != null && m.hit >= m.base) src.push(t("why_src_model", { p: nf(100 * m.p, 0), hit: nf(m.hit, 1), base: nf(m.base, 1) }));
    if (Math.abs(h.combined || 0) >= 15) src.push(t("why_src_score", { c }));
    return t("why_lean", { dir: t(v === "lean_long" ? "dir_up" : "dir_down"), src: src.join(" + ") });
  }
  if (h.why === "conflict_tn") return t("why_conflict_tn", { td: dir(h.score), t: sgn(h.score), nd: dir(h.news), n: sgn(h.news) });
  if (h.why === "conflict_model") return t("why_conflict_model", { md: mdir, sd: dir(h.combined), c });
  if (h.why === "reversed") return t("why_reversed", { c });
  if (h.why === "model_bad") return t("why_model_bad", { md: mdir, hit: nf(m.hit, 1), base: nf(m.base, 1), c });
  return t("why_weak", { c });
}
function modelText(m) {
  if (m.p == null) return t("model_flat");
  const head = t("model_p", { p: nf(100 * m.p, 0) }) + ". ";
  const usd = m.usd ? " " + t("model_usd") : "";  // BIST: model dolar bazında
  if (m.signal !== "wait") return head + t("model_hit", { hit: nf(m.hit, 1), n: m.n.toLocaleString(I18N.locale), base: nf(m.base, 1) }) + usd;
  if (m.unreliable) return head + t("model_unrel", { sig: t("sig_" + m.unreliable).toLowerCase() }) + usd;
  return head + t("model_flat") + usd;
}

async function analyzeNow(a, btn, out) {
  btn.disabled = true; out.textContent = t("analyzing");
  const sym = a.symbol;
  const isCoin = a.news_target === "crypto" || /-USD$|USDT$/.test(sym);
  try {
    let fresh = null, err = null;
    if (isCoin) { try { fresh = await Analiz.analyzeCrypto(sym); } catch (e) { err = e; } }
    if (!fresh && Analiz.hasBridge()) { try { fresh = await Analiz.analyzeStock(sym); } catch (e) { err = e; } }
    if (!fresh) throw err || new Error("no_bridge");
    const merged = enrich({ ...a, ...fresh, symbol: sym, name: a.name, group: a.group, section: a.section, news_target: a.news_target,
      generated_at: a.generated_at, live_at: new Date().toISOString(), file: a.file });
    merged.live_prev = a.signal;
    CURRENT = merged;
    renderAsset(merged);
    const sp = document.querySelector("#view .panel.signal");
    if (sp) {
      sp.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
      sp.animate && !reduceMotion() && sp.animate([{ boxShadow: "0 0 0 3px var(--up)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1400, easing: "ease-out" });
    }
  } catch (e) {
    btn.disabled = false;
    out.textContent = t("live_failed", { err: e.message || e });
  }
}

// ---------------------------------------------------------------- fiyat grafiği
// Mum modunda düğmeler mum başına süreyi seçer (15dk, 1sa, 4sa, 1G, 1H); grafik sürüklenip yakınlaştırılabilir.
// Çizgi modunda düğmeler gösterilen toplam süreyi seçer (1G … 5Y).
const CH_RANGES = ["1d", "1w", "1m", "3m", "1y", "5y"];
const CH_IVS = ["15m", "1h", "4h", "1d", "1w"];
const CHART = {
  range: CH_RANGES.includes(store.get("crange")) ? store.get("crange") : "3m",
  iv: CH_IVS.includes(store.get("civ")) ? store.get("civ") : "1d",
  type: store.get("ctype") === "line" ? "line" : "candle",
  cache: {}, seq: 0, st: null,
  ind: (() => { try { const v = JSON.parse(store.get("cind")); if (Array.isArray(v)) return new Set(v); } catch (e) { /* yok */ } return new Set(["vol", "ema"]); })(),
};
// Grafikte açılıp kapanabilen katmanlar: [anahtar, etiket anahtarı, renk]
const CH_IND = [["vol", "chip_vol", "--text-3"], ["ema", "chip_ema", "--s2"], ["bb", "chip_bb", "--s4"], ["rsi", "chip_rsi", "--s5"], ["macd", "chip_macd", "--s1"]];
const isCoin = (a) => /-USD$/.test(a.symbol || "");
function segGroup(label, items, cur, onPick, disabled) {
  const g = el("div", "seg"); g.setAttribute("role", "group"); g.setAttribute("aria-label", label);
  items.forEach(([k, text]) => {
    const b = el("button", "", text); b.type = "button"; b.dataset.k = k;
    b.setAttribute("aria-pressed", k === cur);
    if (disabled && disabled(k)) { b.disabled = true; b.title = t("ch_unavail"); }
    b.onclick = () => { if (b.getAttribute("aria-pressed") === "true") return; g.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); onPick(k); };
    g.append(b);
  });
  return g;
}
function chartPanel(a) {
  const p = el("section", "panel chart-panel"), head = el("div", "panel-head ch-head");
  head.append(el("h2", "", t("chart_name", { name: a.name })));
  const bar = el("div", "ch-tools");
  const rg = segGroup(t("ch_range"), CH_RANGES.map((r) => [r, t("rng_" + r)]), CHART.range, (r) => { CHART.range = r; store.set("crange", r); drawChart(a); });
  const iv = segGroup(t("ch_interval"), CH_IVS.map((k) => [k, t("iv_" + k)]), CHART.iv, (k) => { CHART.iv = k; store.set("civ", k); drawChart(a); }, (k) => k === "15m" && !isCoin(a));
  rg.classList.add("seg-range"); iv.classList.add("seg-iv");
  const sync = () => { rg.hidden = CHART.type !== "line"; iv.hidden = CHART.type !== "candle"; };
  const ICONS = {
    candle: '<path d="M6 3v4M6 17v4M18 3v7M18 18v3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><rect x="3.5" y="7" width="5" height="10" rx="1" fill="currentColor"/><rect x="15.5" y="10" width="5" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    line: '<path d="M3 17l5-6 4 3 4-7 5 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  const ty = segGroup(t("ch_type"), [["candle", ""], ["line", ""]], CHART.type, (k) => { CHART.type = k; store.set("ctype", k); sync(); drawChart(a); });
  ty.querySelectorAll("button").forEach((b) => { const lab = t(b.dataset.k === "candle" ? "ch_candle" : "ch_line"); b.classList.add("ic"); b.title = lab; b.setAttribute("aria-label", lab); b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' + ICONS[b.dataset.k] + "</svg>"; });
  sync();
  bar.append(rg, iv, ty);
  head.append(bar);
  const lg = el("div", "legend ch-chips"); lg.id = "chLegend";
  CH_IND.forEach(([k, lab, c]) => {
    const b = el("button", "chip", t(lab)); b.type = "button"; b.dataset.k = k; b.style.setProperty("--c", `var(${c})`);
    b.setAttribute("aria-pressed", CHART.ind.has(k));
    b.onclick = () => {
      if (CHART.ind.has(k)) CHART.ind.delete(k); else CHART.ind.add(k);
      b.setAttribute("aria-pressed", CHART.ind.has(k)); store.set("cind", JSON.stringify([...CHART.ind]));
      if (CHART.st && CHART.st.paint) CHART.st.paint();
    };
    lg.append(b);
  });
  const wrap = el("div", "chart-wrap"); wrap.id = "chartWrap";
  const note = el("p", "muted ch-note"); note.id = "chNote"; note.hidden = true;
  const det = el("details"); det.append(el("summary", "", t("table_30")));
  const ch = a.chart, n = ch.dates.length, tb = el("table"), hr = el("tr");
  [t("date"), t("close"), "EMA50", "EMA200"].forEach((x) => hr.append(el("th", "", x))); tb.append(hr);
  for (let i = n - 1; i >= Math.max(0, n - 30); i--) {
    const tr = el("tr"); tr.append(el("td", "", ch.dates[i]));
    SERIES.forEach(([k]) => tr.append(el("td", "num", fmtP(ch[k][i])))); tb.append(tr);
  }
  det.append(tb);
  p.append(head, lg, wrap, note, det);
  return p;
}
// Günlük kapanışlardan (varlık dosyası) yedek veri: köprü/Binance yanıt vermezse
function chartFallback(a, range) {
  const ch = a.chart, span = Analiz.OHLC_RANGES[range][0];
  const ts = ch.dates.map((d) => Date.parse(d + "T00:00:00Z")), end = ts[ts.length - 1];
  let from = ts.findIndex((x) => x > end - span); if (from < 0) from = 0; from = Math.min(from, Math.max(0, ts.length - 2));
  const cut = (k) => ch[k].slice(from);
  const ind = Analiz.indicators(ch.close); const fx = (arr) => arr.slice(from).map((v) => (Number.isFinite(v) ? v : null)); const ic = {}; for (const k in ind) ic[k] = fx(ind[k]);
  return { t: ts.slice(from), o: null, h: null, l: null, v: null, c: cut("close"), ema50: cut("ema50"), ema200: cut("ema200"), ...ic, intraday: false, range, fallback: true };
}
async function drawChart(a) {
  const wrap = $("chartWrap");
  if (!wrap) return;
  const candle = CHART.type === "candle";
  const key = a.symbol + "|" + (candle ? "c" + CHART.iv : "r" + CHART.range), my = ++CHART.seq;
  let bars = CHART.cache[key];
  if (bars && Date.now() - bars.at > (bars.intraday ? 60e3 : 600e3)) bars = null;  // eski veri yenilenir
  if (!bars) {
    wrap.classList.add("busy");
    if (!wrap.firstChild) wrap.append(el("div", "ch-empty muted", t("loading")));
    try {
      bars = candle ? await Analiz.candles(a.symbol, CHART.iv) : await Analiz.ohlc(a.symbol, CHART.range);
      bars.at = Date.now(); CHART.cache[key] = bars;
    } catch (e) { bars = chartFallback(a, candle ? "1y" : CHART.range); }
    if (my !== CHART.seq || !document.body.contains(wrap)) return;  // bu arada başka seçim yapıldı
    wrap.classList.remove("busy");
  }
  const note = $("chNote");
  if (note) { note.hidden = !bars.fallback; note.textContent = bars.fallback ? t("ch_fail") : ""; }
  chartView(wrap, bars, bars.fallback ? "line" : CHART.type, a);
}
function chTimeFmt(ms, bars, long, narrow) {
  const d = new Date(ms), loc = I18N.locale;
  const tm = () => d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" });
  const dm = (y) => d.toLocaleDateString(loc, { day: "numeric", month: "short", year: y ? "numeric" : undefined, timeZone: bars.intraday ? undefined : "UTC" });
  if (bars.intraday) {
    if (long) return dm(true) + " " + tm();
    if (bars.iv === "15m" || bars.range === "1d") return tm();
    return narrow ? dm(false) : dm(false) + " " + tm();
  }
  if (bars.iv === "1w" || bars.range === "5y") return long ? dm(true) : d.toLocaleDateString(loc, { month: "short", year: "numeric", timeZone: "UTC" });
  return dm(long || bars.range === "1y");
}
// Grafik durumu: görünen mum aralığı [s, e), sürükleme ve yakınlaştırma
function chartView(wrap, bars, type, a) {
  if (wrap._ac) wrap._ac.abort();
  const ac = new AbortController(); wrap._ac = ac;
  const n = bars.t.length;
  if (n < 2) { wrap.replaceChildren(el("div", "ch-empty muted", t("insufficient"))); CHART.st = null; return; }
  const pan = type === "candle";
  const W0 = Math.max(320, wrap.clientWidth || 1000);
  const fit = pan ? Math.max(20, Math.min(n, Math.round((W0 - 72) / (W0 < 600 ? 8 : 9)))) : n;
  const st = { bars, type, a, s: n - fit, e: n, hover: null, fresh: true };
  CHART.st = st;
  const svg = svgEl("svg", { role: "img", class: "ch-svg" + (pan ? " pan" : ""), "aria-label": t("chart_name", { name: a.name }) });
  const tip = el("div", "tip"); tip.hidden = true;
  const kids = [svg, tip];
  if (pan) {
    const z = el("div", "ch-zoom");
    [["−", t("ch_zoom_out"), () => zoom(1.4)], ["+", t("ch_zoom_in"), () => zoom(1 / 1.4)], ["⟲", t("ch_reset"), () => { st.e = bars.t.length; st.s = Math.max(0, st.e - fit); paint(); }]]
      .forEach(([s, lab, fn]) => { const b = el("button", "", s); b.type = "button"; b.title = lab; b.setAttribute("aria-label", lab); b.onclick = fn; z.append(b); });
    kids.push(z);
  }
  wrap.replaceChildren(...kids);
  let geo = null, raf = 0;
  const req = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
  st.req = req;
  function clampView() {
    const N = bars.t.length, span = Math.max(12, Math.min(N, st.e - st.s));
    st.e = Math.max(Math.min(N, 12), Math.min(N + Math.floor(span * 0.25), st.e));  // sağda biraz boşluk bırakılabilir
    st.s = st.e - span;
    if (st.s < 0) { st.s = 0; st.e = span; }
  }
  function zoom(f, anchor) {
    const span = st.e - st.s, ns = Math.round(Math.max(12, Math.min(bars.t.length, span * f)));
    const at = anchor == null ? st.e : anchor;  // yakınlaştırmada sabit kalan nokta
    const ratio = (at - st.s) / span;
    st.s = Math.round(at - ratio * ns); st.e = st.s + ns; clampView(); req();
  }
  function paint() {
    const N = bars.t.length, on = (k) => CHART.ind.has(k);
    const W = Math.max(320, wrap.clientWidth || 1000), L = 8, R = 64, T = 12, B = 26, NT = W < 600 ? 2 : 4;
    const PH = W < 600 ? 230 : 300, SH = W < 600 ? 64 : 80, GAP = 10;
    const subs = [on("rsi") && bars.rsi ? "rsi" : null, on("macd") && bars.macd ? "macd" : null].filter(Boolean);
    const H = T + PH + subs.length * (SH + GAP) + B;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const candle = st.type === "candle" && bars.o;
    const vol = on("vol") && bars.v && bars.v.some((x) => x > 0);
    const s = Math.max(0, Math.floor(st.s)), e = Math.min(N, Math.ceil(st.e)), slots = st.e - st.s;
    const lines = [];
    if (!candle) lines.push(["c", t("close"), "--s1", 2]);
    if (on("ema")) lines.push(["ema50", "EMA50", "--s2", 1.5], ["ema200", "EMA200", "--s3", 1.5]);
    if (on("bb") && bars.bbU) lines.push(["bbU", "BB ↑", "--s4", 1], ["bbM", "BB", "--s4", 1], ["bbL", "BB ↓", "--s4", 1]);
    let lo = Infinity, hi = -Infinity;
    for (let i = s; i < e; i++) { if (candle) { lo = Math.min(lo, bars.l[i]); hi = Math.max(hi, bars.h[i]); } else { lo = Math.min(lo, bars.c[i]); hi = Math.max(hi, bars.c[i]); } }
    const rng0 = hi - lo || Math.abs(hi) * 0.01 || 1;
    lines.forEach(([k]) => { if (k === "c") return; for (let i = s; i < e; i++) { const v = bars[k][i]; if (v != null && v > lo - rng0 * 0.35 && v < hi + rng0 * 0.35) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } });
    const pad = (hi - lo) * 0.07 || 1; lo -= pad; hi += pad;
    if (vol) lo -= (hi - lo) * 0.22;  // hacim çubuklarına alttan yer aç
    const pw = W - L - R, step = pw / slots;
    const x = (i) => L + step * (i - st.s + 0.5), y = (v) => T + (1 - (v - lo) / (hi - lo)) * PH;
    const paneTop = (j) => T + PH + GAP + j * (SH + GAP);
    geo = { W, H, L, R, T, B, PH, SH, GAP, step, x, y, lo, hi, s, e, candle, lines, subs, paneTop, vol };
    svg.replaceChildren();
    const clip = svgEl("clipPath", { id: "chClip" }); clip.append(svgEl("rect", { x: L, y: T, width: pw, height: H - T - B }));
    const defs = svgEl("defs"); defs.append(clip); svg.append(defs);
    for (let i = 0; i <= 4; i++) {
      const v = lo + ((hi - lo) * i) / 4, yy = y(v);
      if (vol && i === 0) continue;
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: yy, y2: yy, stroke: "var(--grid)" }));
      const tx = svgEl("text", { x: W - R + 6, y: yy + 4 }); tx.textContent = v >= 1000 ? nf(v, 0) : fmtP(v); svg.append(tx);
    }
    const vis = e - s, nt = Math.min(NT, vis - 1), seen = new Set();
    for (let i = 0; i <= nt; i++) {
      const idx = s + Math.round((i * (vis - 1)) / Math.max(1, nt));
      if (seen.has(idx)) continue; seen.add(idx);
      const tx = svgEl("text", { x: Math.max(L, Math.min(W - R, x(idx))), y: H - 8, "text-anchor": i === 0 ? "start" : i === nt ? "end" : "middle" });
      tx.textContent = chTimeFmt(bars.t[idx], bars, false, W < 600); svg.append(tx);
    }
    const g = svgEl("g", { "clip-path": "url(#chClip)" }); svg.append(g);
    const bw = Math.max(1, Math.min(18, step * 0.66));
    if (vol) {  // hacim: fiyat panelinin alt %20'si, mumun yönüne göre renkli
      let mv = 0; for (let i = s; i < e; i++) mv = Math.max(mv, bars.v[i] || 0);
      let vu = "", vd = "";
      const base = T + PH, vh = PH * 0.18;
      for (let i = s; i < e; i++) {
        const hh = mv ? ((bars.v[i] || 0) / mv) * vh : 0; if (hh <= 0) continue;
        const r = `M${(x(i) - bw / 2).toFixed(1)} ${(base - hh).toFixed(1)}h${bw.toFixed(1)}v${hh.toFixed(1)}h${(-bw).toFixed(1)}Z`;
        const upc = bars.o ? bars.c[i] >= bars.o[i] : i === 0 || bars.c[i] >= bars.c[i - 1];
        if (upc) vu += r; else vd += r;
      }
      g.append(svgEl("path", { d: vu, fill: "var(--up)", opacity: 0.28 }), svgEl("path", { d: vd, fill: "var(--down)", opacity: 0.28 }));
    }
    if (candle) {
      let up = "", dn = "", wu = "", wd = "";
      for (let i = s; i < e; i++) {
        const o = bars.o[i], c = bars.c[i], xx = x(i);
        const top = y(Math.max(o, c)), bot = y(Math.min(o, c)), hgt = Math.max(1, bot - top);
        const wick = `M${xx.toFixed(1)} ${y(bars.h[i]).toFixed(1)}V${y(bars.l[i]).toFixed(1)}`;
        const body = `M${(xx - bw / 2).toFixed(1)} ${top.toFixed(1)}h${bw.toFixed(1)}v${hgt.toFixed(1)}h${(-bw).toFixed(1)}Z`;
        if (c >= o) { wu += wick; up += body; } else { wd += wick; dn += body; }
      }
      g.append(svgEl("path", { d: wu, stroke: "var(--up)", "stroke-width": 1, fill: "none" }), svgEl("path", { d: wd, stroke: "var(--down)", "stroke-width": 1, fill: "none" }),
        svgEl("path", { d: up, fill: "var(--up)" }), svgEl("path", { d: dn, fill: "var(--down)" }));
    }
    const pathOf = (arr, yf) => { let d = "", pen = false; for (let i = Math.max(0, s - 1); i < Math.min(N, e + 1); i++) { const v = arr[i]; if (v == null) { pen = false; continue; } d += (pen ? "L" : "M") + x(i).toFixed(1) + " " + yf(v).toFixed(1); pen = true; } return d; };
    [...lines].reverse().forEach(([k, , c, sw]) => {
      const d = pathOf(bars[k], y);
      if (d) g.append(svgEl("path", { d, fill: "none", stroke: `var(${c})`, "stroke-width": sw, "stroke-linejoin": "round", opacity: k.startsWith("bb") ? 0.75 : candle ? 0.9 : 1, "stroke-dasharray": k === "bbM" ? "4 3" : "none" }));
    });
    // Alt paneller: RSI ve MACD (kendi ölçekleriyle)
    subs.forEach((kind, j) => {
      const top = paneTop(j), yb = top + SH;
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: top - GAP / 2, y2: top - GAP / 2, stroke: "var(--line)" }));
      const lab = svgEl("text", { x: L + 4, y: top + 11, class: "lbl" }); lab.textContent = kind === "rsi" ? "RSI 14" : "MACD 12·26·9"; svg.append(lab);
      if (kind === "rsi") {
        const ry = (v) => top + (1 - v / 100) * SH;
        [30, 70].forEach((lv) => { svg.append(svgEl("line", { x1: L, x2: W - R, y1: ry(lv), y2: ry(lv), stroke: "var(--grid)", "stroke-dasharray": "3 3" })); const tx = svgEl("text", { x: W - R + 6, y: ry(lv) + 4 }); tx.textContent = lv; svg.append(tx); });
        svg.append(svgEl("rect", { x: L, y: ry(70), width: pw, height: ry(30) - ry(70), fill: "var(--s5)", opacity: 0.05 }));
        const d = pathOf(bars.rsi, ry); if (d) g.append(svgEl("path", { d, fill: "none", stroke: "var(--s5)", "stroke-width": 1.5 }));
      } else {
        let m = 0; for (let i = s; i < e; i++) for (const k of ["macd", "macdSig", "macdHist"]) { const v = bars[k][i]; if (v != null) m = Math.max(m, Math.abs(v)); }
        m = m || 1;
        const my = (v) => top + SH / 2 - (v / m) * (SH / 2 - 4);
        svg.append(svgEl("line", { x1: L, x2: W - R, y1: my(0), y2: my(0), stroke: "var(--grid)" }));
        let hu = "", hd = "";
        for (let i = s; i < e; i++) { const v = bars.macdHist[i]; if (v == null) continue; const y0 = my(0), y1 = my(v); const r = `M${(x(i) - bw / 2).toFixed(1)} ${Math.min(y0, y1).toFixed(1)}h${bw.toFixed(1)}v${Math.max(0.5, Math.abs(y1 - y0)).toFixed(1)}h${(-bw).toFixed(1)}Z`; if (v >= 0) hu += r; else hd += r; }
        g.append(svgEl("path", { d: hu, fill: "var(--up)", opacity: 0.45 }), svgEl("path", { d: hd, fill: "var(--down)", opacity: 0.45 }));
        const d1 = pathOf(bars.macd, my), d2 = pathOf(bars.macdSig, my);
        if (d1) g.append(svgEl("path", { d: d1, fill: "none", stroke: "var(--s1)", "stroke-width": 1.5 }));
        if (d2) g.append(svgEl("path", { d: d2, fill: "none", stroke: "var(--s2)", "stroke-width": 1.2 }));
      }
      void yb;
    });
    // Son fiyat çizgisi ve etiketi
    const lastC = bars.c[N - 1];
    if (e === N && lastC > lo && lastC < hi) {
      const yy = y(lastC), upc = candle ? lastC >= bars.o[N - 1] : true;
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: yy, y2: yy, stroke: upc ? "var(--up)" : "var(--down)", "stroke-dasharray": "2 3", opacity: 0.7 }));
      const tag = svgEl("rect", { x: W - R + 2, y: yy - 9, width: R - 4, height: 18, rx: 4, fill: upc ? "var(--up)" : "var(--down)" });
      const tx = svgEl("text", { x: W - R + 6, y: yy + 4, class: "lasttag" }); tx.textContent = lastC >= 1000 ? nf(lastC, 0) : fmtP(lastC);
      svg.append(tag, tx);
    }
    if (st.fresh) { svg.classList.add("ch-in"); st.fresh = false; } else svg.classList.remove("ch-in");
    hover();
  }
  const row = (lab, val, c) => { const r = el("div", "row"), sp = el("span", c ? "" : "plain", lab); if (c) sp.style.setProperty("--c", `var(${c})`); r.append(sp, el("b", "num", val)); return r; };
  function hover() {
    svg.querySelectorAll(".hv").forEach((n) => n.remove());
    if (!st.hover || !geo) { tip.hidden = true; return; }
    const { W, H, L, R, T, B, x, y, s, e, candle, lines } = geo, { px, py } = st.hover;
    const i = Math.round(st.s + (px - L) / geo.step - 0.5);
    if (i < s || i >= e) { tip.hidden = true; return; }
    svg.append(svgEl("line", { class: "hv", x1: x(i), x2: x(i), y1: T, y2: H - B, stroke: "var(--text-3)", "stroke-dasharray": "3 3" }));
    if (py > T && py < H - B) svg.append(svgEl("line", { class: "hv", x1: L, x2: W - R, y1: py, y2: py, stroke: "var(--text-3)", "stroke-dasharray": "3 3" }));
    tip.replaceChildren(el("div", "muted", chTimeFmt(bars.t[i], bars, true)));
    if (candle) {
      const o = bars.o[i], c = bars.c[i], ch = o ? 100 * (c / o - 1) : 0;
      tip.append(row(t("ch_open"), fmtP(o)), row(t("ch_high"), fmtP(bars.h[i])), row(t("ch_low"), fmtP(bars.l[i])), row(t("close"), fmtP(c)));
      const cr = row("", pct(Math.round(ch * 100) / 100)); cr.lastChild.className = "num " + (ch > 0 ? "up" : ch < 0 ? "down" : "muted"); tip.append(cr);
    }
    lines.forEach(([k, name, c]) => {
      const v = bars[k][i];
      if (v == null || k === "bbM") return;
      if (!candle && !k.startsWith("bb")) svg.append(svgEl("circle", { class: "hv", cx: x(i), cy: y(v), r: 4, fill: `var(${c})`, stroke: "var(--surface)", "stroke-width": 2 }));
      tip.append(row(name, fmtP(v), c));
    });
    if (geo.vol && bars.v[i] != null) tip.append(row(t("chip_vol"), compactNum(bars.v[i]), "--text-3"));
    if (geo.subs.includes("rsi") && bars.rsi[i] != null) tip.append(row("RSI", nf(bars.rsi[i], 1), "--s5"));
    if (geo.subs.includes("macd") && bars.macd[i] != null) tip.append(row("MACD", fmtP(bars.macd[i]), "--s1"), row(t("chip_signal"), fmtP(bars.macdSig[i]), "--s2"));
    tip.hidden = false;
    const r = svg.getBoundingClientRect(), left = (x(i) / W) * r.width;
    tip.style.left = (left > r.width / 2 ? left - tip.offsetWidth - 12 : left + 12) + "px";
  }
  const toSvg = (ev) => { const r = svg.getBoundingClientRect(); return { px: ((ev.clientX - r.left) / r.width) * geo.W, py: ((ev.clientY - r.top) / r.height) * geo.H, r }; };
  let drag = null;
  svg.addEventListener("pointerdown", (ev) => {
    if (!pan || ev.button > 0) return;
    drag = { x: ev.clientX, s: st.s, e: st.e, id: ev.pointerId, moved: false };
  }, { signal: ac.signal });
  svg.addEventListener("pointermove", (ev) => {
    if (!geo) return;
    const p = toSvg(ev);
    if (drag && ev.pointerId === drag.id) {
      const dx = ev.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 4) { drag.moved = true; try { svg.setPointerCapture(ev.pointerId); } catch (e) { /* yok */ } svg.classList.add("dragging"); }
      if (drag.moved) {
        const d = (dx / p.r.width) * geo.W / geo.step;
        st.s = drag.s - d; st.e = drag.e - d; clampView(); st.hover = null; req(); return;
      }
    }
    st.hover = { px: p.px, py: p.py }; hover();
  }, { signal: ac.signal });
  const end = () => { drag = null; svg.classList.remove("dragging"); };
  svg.addEventListener("pointerup", end, { signal: ac.signal });
  svg.addEventListener("pointercancel", end, { signal: ac.signal });
  svg.addEventListener("pointerleave", () => { if (!drag) { st.hover = null; hover(); } }, { signal: ac.signal });
  // Dokunmatik yüzey: iki parmakla yatay kaydırma sola-sağa taşır, sıkıştırma (ctrl+tekerlek) yakınlaştırır.
  // Düz dikey tekerlek sayfayı kaydırmaya devam eder.
  svg.addEventListener("wheel", (ev) => {
    if (!pan || !geo) return;
    if (ev.ctrlKey || ev.metaKey) {
      ev.preventDefault();
      const p = toSvg(ev);
      zoom(Math.exp(ev.deltaY * 0.01), st.s + (p.px - geo.L) / geo.step);
    } else if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) {
      ev.preventDefault();
      const d = ev.deltaX / geo.step; st.s += d; st.e += d; clampView(); req();
    }
  }, { signal: ac.signal, passive: false });
  st.paint = paint;
  paint();
}
// Canlı fiyat geldiğinde son mum güncellenir; süresi dolduysa yeni mum açılır
function chartLive(sym, price) {
  const st = CHART.st;
  if (!st || !st.bars || st.bars.fallback || !st.a || st.a.symbol !== sym || !(price > 0) || !document.body.contains($("chartWrap"))) return;
  const b = st.bars, N = b.t.length;
  if (!b.ms || !b.o) { b.c[N - 1] = price; st.req && st.req(); return; }
  const now = Date.now(), last = b.t[N - 1];
  if (now >= last + b.ms && b.src === "binance") {
    const follow = st.e >= N;
    b.t.push(last + b.ms * Math.floor((now - last) / b.ms)); b.o.push(b.c[N - 1]); b.h.push(Math.max(b.c[N - 1], price)); b.l.push(Math.min(b.c[N - 1], price)); b.c.push(price);
    for (const k of ["ema50", "ema200", "bbU", "bbM", "bbL", "rsi", "macd", "macdSig", "macdHist"]) if (b[k]) b[k].push(b[k][N - 1]);
    if (b.v) b.v.push(0);
    if (follow) { st.s += 1; st.e += 1; }
  } else {
    b.c[N - 1] = price; b.h[N - 1] = Math.max(b.h[N - 1], price); b.l[N - 1] = Math.min(b.l[N - 1], price);
  }
  st.req && st.req();
}

// Seçilmiş indikatör kombinasyonu (data/combos.json; yoksa latest.json ayarları)
let COMBOS = null;
function comboInfo(sym, k) {
  const m = Analiz.groupOf(sym);
  const all = (COMBOS && COMBOS.markets) || (LATEST && LATEST.settings && LATEST.settings.combos) || null;
  return all && all[m] && all[m][k] ? all[m][k] : null;
}
function horizonsGrid(a) {
  const box = el("div", "horizons");
  for (const k of HZ) {
    const h = a.horizons[k] || { error: "no_data" }, p = el("section", "panel h");
    p.append(el("h2", "", t("h_" + k)), el("div", "muted", t("hd_" + k)));
    if (h.score == null) { p.append(el("p", "muted", t("insufficient"))); box.append(p); continue; }
    if (h.model) { const md = el("div", "hmodel"); md.append(el("span", "muted", t("model_decision") + " "), pill(h.model.signal)); p.append(md); }
    if (h.view && h.view !== (h.model && h.model.signal)) { const ov = el("div", "hmodel"); ov.append(el("span", "muted", t("outlook") + " "), pill(h.view)); p.append(ov); }
    const v = el("div", "verdict"); if (h.model) v.append(el("span", "vlab muted", t("trend_score") + " ")); v.append(sigSpan(h.combined)); p.append(v);
    const parts = el("div", "parts");
    parts.append(el("span", "", t("tech")), sigSpan(h.score));
    const ns = NEWS && a.news_target && NEWS.scores[a.news_target] && NEWS.scores[a.news_target][k];
    if (ns && ns.count) { const s = el("span"); s.append(newsSpan(ns), el("span", "muted", " · " + ns.count)); parts.append(el("span", "", t("news")), s); }
    p.append(parts, meter(h.combined, t("combined")));
    if (h.model) {
      const mm = el("p", "muted", ""); mm.append(pill(h.model.signal), " " + modelText(h.model)); p.append(mm);
      const cf = conflictText(h); if (cf) p.append(el("p", "conflict", cf));
    }
    // Analiz metni: bu piyasa ve vadede geçmişte en tutarlı indikatör kombinasyonundan (research/combos.py)
    const used = Object.keys(h.used || {});
    const uh = el("div", "used-head"); uh.append(el("h3", "", t("used_title")));
    const chips = el("div", "used-chips");
    used.forEach((k) => chips.append(el("span", "uchip", t("ic_" + k) + (used.length > 1 ? " · " + Math.round(100 * h.used[k]) + "%" : ""))));
    uh.append(chips);
    const cmb = comboInfo(a.symbol, k);
    if (cmb) uh.append(el("p", "muted used-note", cmb.chosen ? t("used_note", { m: t("m_" + Analiz.groupOf(a.symbol)) }) : t("used_default")));
    p.append(uh);
    const ul = el("ul");
    h.reasons.forEach((r) => ul.append(el("li", "", t("r_" + r.k, r.v))));
    p.append(ul);
    if (h.other && h.other.length) {
      const d = el("details", "other-ind"), sm = el("summary", "", t("other_title")), ol = el("ul", "muted");
      h.other.forEach((r) => ol.append(el("li", "", t("r_" + r.k, r.v))));
      d.append(sm, ol); p.append(d);
    }
    const dl = el("dl"), x = h.indicators;
    [["ind_rsi", nf(x.rsi, 1)], ["ind_stochk", x.stoch_k == null ? "–" : nf(x.stoch_k, 1)], ["ind_adxv", x.adx == null ? "–" : nf(x.adx, 1)],
      ["ind_cciv", x.cci == null ? "–" : nf(x.cci, 0)], ["ind_roc", pct(x.roc20_pct)], ["ind_atr", nf(x.atr_pct) + "%"],
      ["ind_support", fmtP(h.levels.support)], ["ind_resistance", fmtP(h.levels.resistance)]]
      .forEach(([key, d]) => dl.append(el("dt", "", t(key)), el("dd", "num", d)));
    p.append(dl);
    const bt = el("div", "bt");
    bt.append(el("h3", "", t("bt_title")));
    if (h.backtest) {
      bt.append(el("div", "muted", t("bt_note", { fwd: fwdText(k) })), bucketChart(h.backtest.buckets, { base: h.backtest.base && h.backtest.base.mean, current: labelFor(h.score), ic: h.backtest.ic }),
        el("div", "muted", t("bt_stats", { hit: h.backtest.hit == null ? "–" : nf(h.backtest.hit, 1), ic: nf(h.backtest.ic, 3), n: h.backtest.n.toLocaleString(I18N.locale) })));
    } else bt.append(el("div", "muted", t("bt_none")));
    p.append(bt);
    box.append(p);
  }
  return box;
}

// ---------------------------------------------------------------- haberler
function newsSummary(target) {
  const box = el("div", "summary");
  const sc = NEWS.scores[target], th = (NEWS.themes || {})[target] || [], re = (NEWS.reactions || {})[target];
  const parts = HZ.map((k) => sc[k].count
    ? t("news_sum_h", { h: t("h_" + k) + ":", lab: t("nlab_" + sc[k].label).toLowerCase(), score: sgn(sc[k].score), n: sc[k].count })
    : t("news_sum_quiet", { h: t("h_" + k) + ":" }));
  box.append(el("p", "", t("news_sum_intro", { market: t("mk_" + target) }) + " " + parts.join(" · ")));
  if (th.length) {
    box.append(el("p", "", t("news_drivers") + " " + th.map((x) => t("theme_item", { theme: t("th_" + x.theme), dir: t(x.dir > 0 ? "dir_pos" : "dir_neg"), n: x.n })).join(", ")));
  }
  if (re && re.n >= 3) box.append(el("p", "", t("news_react", { pct: nf(re.pct, 0), n: re.n })));
  box.append(el("p", "muted", t("news_method", { method: NEWS.method === "keyword" ? t("src_kw") : NEWS.method_name }) + " · " + ago(NEWS.generated_at)));
  return box;
}

function newsItem(it, target) {
  const li = el("li"), chips = el("div");
  for (const m of it.impacts) {
    if (m.target !== target) continue;
    const d = m.direction > 0 ? "up" : "down";
    chips.append(el("span", "chip " + d, ICON[d] + " " + t("h_" + m.horizon) + (Math.abs(m.direction) > 1 ? " · " + t("strong") : "")));
  }
  (it.themes || []).forEach((x) => chips.append(el("span", "chip", t("th_" + x))));
  const a = el("a", "", it.title);
  if (/^https?:\/\//.test(it.link || "")) { a.href = it.link; a.target = "_blank"; a.rel = "noopener noreferrer"; }
  li.append(chips, a, el("div", "meta", it.source + " · " + ago(it.published)));
  if (it.why && it.method !== "keyword") li.append(el("div", "why", it.why));
  const ev = it.event;
  if (ev) {
    const e = el("div", "event");
    e.append(el("div", "", t("ev_at", { sym: ev.symbol, p: fmtP(ev.p0), pre: pct(ev.pre_pct), ts: ev.trend_score == null ? "–" : sgn(ev.trend_score) })));
    const af = ev.after || {};
    const line = el("div", "", t("ev_after", { a1: pct(af["1"]), a4: pct(af["4"]), a24: pct(af["24"]), now: pct(ev.now_pct) }) + " · ");
    line.append(el("b", ev.matched === true ? "up" : ev.matched === false ? "down" : "muted",
      t(ev.matched === true ? "ev_match" : ev.matched === false ? "ev_nomatch" : "ev_pending")));
    e.append(line);
    li.append(e);
  }
  return li;
}

function newsPanel(a) {
  const p = el("section", "panel");
  const head = el("div", "panel-head"); head.append(el("h2", "", t("news_sum_title"))); p.append(head);
  if (!NEWS || !a.news_target || !NEWS.scores[a.news_target]) { p.append(el("p", "muted", t("news_no_target"))); return p; }
  p.append(newsSummary(a.news_target));
  const h2 = el("h2", "", t("news_title")); h2.style.margin = "14px 0 4px"; p.append(h2);
  const items = NEWS.items.filter((i) => i.impacts.some((m) => m.target === a.news_target));
  const ul = el("ul", "nlist");
  if (!items.length) ul.append(el("li", "muted", t("news_empty")));
  items.slice(0, 10).forEach((i) => ul.append(newsItem(i, a.news_target)));
  p.append(ul);
  const older = items.slice(10, 20);
  if (older.length) {
    const ul2 = el("ul", "nlist"); ul2.hidden = true;
    older.forEach((i) => ul2.append(newsItem(i, a.news_target)));
    const b = el("button", "btn", t("news_older")); b.type = "button";
    b.onclick = () => { ul2.hidden = !ul2.hidden; b.textContent = t(ul2.hidden ? "news_older" : "news_hide"); };
    p.append(b, ul2);
  }
  return p;
}

// ---------------------------------------------------------------- kaynakça
function sourcesPanel(a) {
  const p = el("section", "panel sources");
  p.append(el("h2", "", t("src_title")));
  const list = (title, items) => { p.append(el("h3", "", title)); const ul = el("ul"); items.forEach((x) => { const li = el("li"); li.append(...[].concat(x)); ul.append(li); }); p.append(ul); };
  list(t("src_prices"), [[link("Yahoo Finance", "https://finance.yahoo.com/quote/" + encodeURIComponent(a.symbol)), " · ", t("src_yahoo")],
    [link("Binance", "https://www.binance.com/en/markets"), " · ", t("src_binance")], t("src_bridge")]);
  const st = settings();
  // Her vadede skora giren indikatörler ve ağırlıkları (bu piyasada seçilen kombinasyon)
  const combo = HZ.map((k) => {
    const u = (a.horizons[k] && a.horizons[k].used) || {};
    const ks = Object.keys(u);
    return ks.length ? t("src_ind_combo", { h: t("h_" + k), list: ks.map((x) => t("ic_" + x) + " " + Math.round(100 * u[x]) + "%").join(" · ") }) : null;
  }).filter(Boolean);
  list(t("src_ind"), [
    ...combo,
    t("ind_model"),
    t("src_combine", { k: Math.round(100 * techW(st, a.symbol, "kisa")), o: Math.round(100 * techW(st, a.symbol, "orta")), u: Math.round(100 * techW(st, a.symbol, "uzun")) }),
  ]);
  if (NEWS) {
    const feeds = (NEWS.feeds || []).filter((f) => !a.news_target || ({ macro: ["us", "crypto", "metals"], us: ["us"], crypto: ["crypto"], metals: ["metals"], energy: ["energy"], bist: ["bist"] }[f.topic] || []).includes(a.news_target));
    list(t("src_news"), (feeds.length ? feeds : NEWS.feeds || []).map((f) => [link(f.name, f.url)]));
    list(t("src_ai"), [NEWS.method === "keyword" ? t("src_kw") : NEWS.method_name]);
  }
  list(t("src_sent"), [[link("CoinMarketCap", "https://coinmarketcap.com/charts/fear-and-greed-index/"), " · ", link("Fear & Greed Meter", "https://feargreedmeter.com/"), " · ", link("alternative.me", "https://alternative.me/crypto/fear-and-greed-index/"), " — ", t("src_fg")]]);
  return p;
}

// ---------------------------------------------------------------- arama (anında analiz)
function say(...parts) { $("searchMsg").replaceChildren(...parts); }
const keep = (sym) => rich("s_keep", { sym }, { link: link(t("add_github"), REQ) });
function showLive(a, ...msg) {
  enrich(a);
  say(...msg);
  if (typeof goLive === "function") { goLive(a); return; }
  LIVE.push(a);
  location.hash = "#/live/" + (LIVE.length - 1);
}
function findKnown(Q) {
  if (!LATEST) return null;
  const all = Object.values(LATEST.sections).flat().concat(LATEST.rank.coins.buy, LATEST.rank.coins.sell, LATEST.rank.stocks.buy, LATEST.rank.stocks.sell);
  return all.find((a) => { const s = a.symbol.toUpperCase(); return s === Q || s === Q + "-USD" || a.name.toUpperCase() === Q; });
}
$("search").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("q").value.trim();
  if (!q) return;
  const Q = q.toUpperCase();
  const known = findKnown(Q);
  if (known) { say(); location.hash = "#/a/" + known.file; return; }
  if (typeof bestMatch === "function") {  // ada göre arama: "bitcoin", "take-two interactive"
    await loadDir();
    const best = bestMatch(q);
    if (best) { say(); openItem(best); return; }
  }
  $("go").disabled = true;
  say(t("s_analyzing", { q: Q }));
  try { await lookup(q); } finally { $("go").disabled = false; }
});
// Hem coin (Binance) hem hisse (Yahoo) olarak dener. "THYAO.IS", "^GSPC", "GC=F" doğrudan hisse/vadeli sayılır.
async function lookup(q) {
  const Q = q.trim().toUpperCase(), stockOnly = /[.^=]/.test(Q), bridge = Analiz.hasBridge();
  const [coin, stock] = await Promise.all([
    stockOnly ? Promise.resolve({ error: { notFound: true } }) : Analiz.analyzeCrypto(q).then((a) => ({ a }), (error) => ({ error })),
    bridge ? Analiz.analyzeStock(Q).then((a) => ({ a }), (error) => ({ error })) : Promise.resolve({ error: new Error("no_bridge") }),
  ]);
  if (coin.a) {
    const extra = [];
    if (stock.a) {
      const b = el("button", "linkbtn", t("s_show_as", { name: stock.a.name })); b.type = "button";
      b.onclick = () => showLive(stock.a, t("s_stock", { name: stock.a.name }), " ", ...keep(stock.a.symbol));
      extra.push(" " + t("s_also_stock") + " ", b, ".");
    }
    showLive(coin.a, t("s_coin", { name: coin.a.name }), ...extra, " ", ...keep(coin.a.name.split(" ")[0] + "-USD"));
    return;
  }
  if (stock.a) { showLive(stock.a, t("s_stock", { name: stock.a.name }), " ", ...keep(stock.a.symbol)); return; }
  if (bridge && !stockOnly && stock.error && stock.error.notFound) {  // BIST kodlarında ".IS" unutulmuş olabilir
    try { const a = await Analiz.analyzeStock(Q + ".IS"); showLive(a, t("s_bist", { name: a.name, sym: Q + ".IS" }), " ", ...keep(Q + ".IS")); return; } catch (e) { /* aşağı düş */ }
  }
  const allNotFound = coin.error && coin.error.notFound && (!bridge || (stock.error && stock.error.notFound));
  if (allNotFound) say(t("s_notfound", { q: Q }));
  else say(...rich("s_fail", { err: (stock.error || coin.error).message }, { link: link(t("add_github"), REQ) }));
}

// ---------------------------------------------------------------- yönlendirme
function route() {
  const h = location.hash;
  let m;
  if ((m = h.match(/^#\/a\/(.+)$/))) {
    const file = decodeURIComponent(m[1]);
    if (CURRENT && CURRENT.file === file) renderAsset(CURRENT); else openAsset(file);
  } else if ((m = h.match(/^#\/live\/(\d+)$/)) && LIVE[+m[1]]) { CURRENT = LIVE[+m[1]]; renderAsset(CURRENT); }
  else if ((m = h.match(/^#\/s\/(.+)$/))) openSymbol(decodeURIComponent(m[1]));
  else if ((m = h.match(/^#\/m\/([a-z]+)$/)) && SECTIONS.includes(m[1])) { CURRENT = null; renderMarket(m[1]); }
  else if (h === "#/sicil") { CURRENT = null; renderTrack(); }
  else if (h === "#/portfoy") { CURRENT = null; renderPortfolio(); }
  else if (h === "#/tarayici" && typeof renderScreener === "function") { CURRENT = null; renderScreener(); }
  else if (h === "#/arastirma" && typeof renderResearch === "function") { CURRENT = null; renderResearch(); }
  else if (h === "#/takvim" && typeof renderCalendar === "function") { CURRENT = null; renderCalendar(); }
  else if (h.startsWith("#/hesap") && typeof renderAccount === "function") { CURRENT = null; renderAccount(); }
  else { CURRENT = null; renderHome(); }
  window.scrollTo(0, 0);
}
function renderAll() {
  renderChromeText();
  if (CURRENT) { if (CURRENT.live && !CURRENT.generated_at) enrich(CURRENT); renderAsset(CURRENT); }
  else if (location.hash === "#/sicil") renderTrack();
  else if (location.hash === "#/portfoy") renderPortfolio();
  else if (location.hash === "#/tarayici" && typeof renderScreener === "function") renderScreener();
  else if (location.hash === "#/arastirma" && typeof renderResearch === "function") renderResearch();
  else if (location.hash === "#/takvim" && typeof renderCalendar === "function") renderCalendar();
  else if (location.hash.startsWith("#/hesap") && typeof renderAccount === "function") renderAccount();
  else { const m = location.hash.match(/^#\/m\/([a-z]+)$/); if (m && SECTIONS.includes(m[1])) renderMarket(m[1]); else renderHome(); }
}
addEventListener("hashchange", () => { if (!location.hash.startsWith("#/a/") || !CURRENT || CURRENT.file !== decodeURIComponent(location.hash.slice(4))) CURRENT = null; if (typeof interceptRoute === "function" && interceptRoute(location.hash)) return; route(); });
let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (CHART.st && CHART.st.paint && document.body.contains($("chartWrap"))) CHART.st.paint(); else if (CURRENT) drawChart(CURRENT); }, 150); });

// ---------------------------------------------------------------- açılış
(function init() {
  const saved = store.get("lang");
  I18N.set(saved || "en");  // varsayılan dil İngilizce
  setupChrome();
  renderChromeText();
  const get = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  Promise.all([get("data/latest.json"), get("data/news.json"), get("data/sentiment.json")]).then(([l, n, s]) => {
    LATEST = l; NEWS = n && n.scores ? n : null; SENT = s;
    renderChromeText();
    route();
  });
  get("data/model.json").then((m) => { if (m) { Analiz.setModel(m); if (CURRENT && CURRENT.live) renderAll(); } });
  get("data/combos.json").then((c) => { if (c) { COMBOS = c; Analiz.setCombos(c); if (CURRENT && CURRENT.live) renderAll(); } });
  // CoinMarketCap sunucudan (GitHub Actions) gelen istekleri reddedebiliyor; tarayıcıdan doğrudan denenir.
  get("https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest").then((r) => {
    const d = r && r.data;
    if (!d || d.value == null) return;
    SENT = { ...(SENT || {}), crypto: { value: Math.round(d.value), label: d.value_classification, prev: null, source: "CoinMarketCap" } };
    renderChromeText();
  });
})();
