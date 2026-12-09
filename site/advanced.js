/* Gelişmiş (Advanced) grafik modu: ek indikatörler, çizim araçları ve TradingView sekmesi.
   app.js'ten önce yüklenir; app.js'teki chartView() bu nesnenin kancalarını çağırır. Basit (Simple) modda hiçbiri devreye girmez. */
"use strict";
const ADV = (() => {
  const S = { mode: null, tool: null, draft: null, sel: -1, ctx: null, clearArm: false };
  const mode = () => { if (S.mode == null) S.mode = store.get("tmode") === "adv" ? "adv" : "simple"; return S.mode; };
  const isAdv = () => mode() === "adv";
  const NS = "http://www.w3.org/2000/svg";
  const sv = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const DRAW_C = "#b45cff";

  // ---------------------------------------------------------------- indikatör hesapları (dizi uzunluğu = mum sayısı, eksik değer null)
  const nul = (n) => new Array(n).fill(null);
  function sma(a, n) { const o = nul(a.length); let s = 0, c = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v == null) { s = 0; c = 0; continue; } s += v; c++; if (c > n) { s -= a[i - n]; c = n; } if (c === n) o[i] = s / n; } return o; }
  function ema(a, n) { const o = nul(a.length), k = 2 / (n + 1); let e = null, c = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v == null) continue; e = e == null ? v : v * k + e * (1 - k); c++; if (c >= n) o[i] = e; } return o; }
  function rma(a, n) { const o = nul(a.length); let e = null, c = 0, s = 0; for (let i = 0; i < a.length; i++) { const v = a[i]; if (v == null) continue; c++; if (e == null) { s += v; if (c === n) { e = s / n; o[i] = e; } } else { e = (e * (n - 1) + v) / n; o[i] = e; } } return o; }
  const hh = (a, i, n) => { let m = -Infinity; for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.max(m, a[j]); return m; };
  const ll = (a, i, n) => { let m = Infinity; for (let j = Math.max(0, i - n + 1); j <= i; j++) m = Math.min(m, a[j]); return m; };
  function hlc(b) { const c = b.c, n = c.length; return { h: b.h || c, l: b.l || c, c, v: b.v && b.v.some((x) => x > 0) ? b.v : null, n }; }
  function trueRange({ h, l, c, n }) { const o = new Array(n); for (let i = 0; i < n; i++) o[i] = i ? Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1])) : h[i] - l[i]; return o; }
  function rsiArr(c, n = 14) {
    const g = nul(c.length), d = nul(c.length);
    for (let i = 1; i < c.length; i++) { const ch = c[i] - c[i - 1]; g[i] = Math.max(0, ch); d[i] = Math.max(0, -ch); }
    const ag = rma(g, n), ad = rma(d, n);
    return ag.map((v, i) => (v == null || ad[i] == null ? null : ad[i] === 0 ? 100 : 100 - 100 / (1 + v / ad[i])));
  }
  const CALC = {
    sma: (b) => { const c = b.c; return { sma20: sma(c, 20), sma50: sma(c, 50), sma200: sma(c, 200) }; },
    ema921: (b) => ({ ema9: ema(b.c, 9), ema21: ema(b.c, 21) }),
    vwma: (b) => { const { c, v, n } = hlc(b); if (!v) return null; const o = nul(n); let pv = 0, vv = 0; for (let i = 0; i < n; i++) { pv += c[i] * (v[i] || 0); vv += v[i] || 0; if (i >= 20) { pv -= c[i - 20] * (v[i - 20] || 0); vv -= v[i - 20] || 0; } if (i >= 19 && vv > 0) o[i] = pv / vv; } return { vwma: o }; },
    ichi: (b) => {
      const { h, l, n } = hlc(b), mid = (p, i) => (hh(h, i, p) + ll(l, i, p)) / 2;
      const ten = nul(n), kij = nul(n), sa = nul(n), sb = nul(n);
      for (let i = 0; i < n; i++) {
        if (i >= 8) ten[i] = mid(9, i);
        if (i >= 25) kij[i] = mid(26, i);
        const j = i - 26;  // bulut 26 mum ileri kaydırılır
        if (j >= 25) sa[i] = (mid(9, j) + mid(26, j)) / 2;
        if (j >= 51) sb[i] = mid(52, j);
      }
      return { ichT: ten, ichK: kij, ichA: sa, ichB: sb };
    },
    psar: (b) => {
      const { h, l, n } = hlc(b), o = nul(n); if (n < 3) return { psar: o };
      let up = h[1] >= h[0], af = 0.02, ep = up ? h[1] : l[1], sar = up ? l[0] : h[0];
      for (let i = 1; i < n; i++) {
        sar = sar + af * (ep - sar);
        if (up) { sar = Math.min(sar, l[i - 1], i > 1 ? l[i - 2] : l[i - 1]); if (l[i] < sar) { up = false; sar = ep; ep = l[i]; af = 0.02; } else if (h[i] > ep) { ep = h[i]; af = Math.min(0.2, af + 0.02); } }
        else { sar = Math.max(sar, h[i - 1], i > 1 ? h[i - 2] : h[i - 1]); if (h[i] > sar) { up = true; sar = ep; ep = h[i]; af = 0.02; } else if (l[i] < ep) { ep = l[i]; af = Math.min(0.2, af + 0.02); } }
        o[i] = sar;
      }
      return { psar: o };
    },
    st: (b) => {
      const x = hlc(b), { h, l, c, n } = x, atr = rma(trueRange(x), 10), line = nul(n), dir = nul(n);
      let fu = null, fl = null, d = 1;
      for (let i = 0; i < n; i++) {
        if (atr[i] == null) continue;
        const m = (h[i] + l[i]) / 2, bu = m + 3 * atr[i], bl = m - 3 * atr[i];
        fu = fu == null || bu < fu || c[i - 1] > fu ? bu : fu;
        fl = fl == null || bl > fl || c[i - 1] < fl ? bl : fl;
        if (d === 1 && c[i] < fl) d = -1; else if (d === -1 && c[i] > fu) d = 1;
        line[i] = d === 1 ? fl : fu; dir[i] = d;
      }
      return { st: line, stDir: dir };
    },
    kc: (b) => { const x = hlc(b), m = ema(x.c, 20), atr = rma(trueRange(x), 10); return { kcM: m, kcU: m.map((v, i) => (v == null || atr[i] == null ? null : v + 2 * atr[i])), kcL: m.map((v, i) => (v == null || atr[i] == null ? null : v - 2 * atr[i])) }; },
    dc: (b) => { const { h, l, n } = hlc(b), u = nul(n), d = nul(n), m = nul(n); for (let i = 19; i < n; i++) { u[i] = hh(h, i, 20); d[i] = ll(l, i, 20); m[i] = (u[i] + d[i]) / 2; } return { dcU: u, dcM: m, dcL: d }; },
    // alt paneller
    stoch: (b) => { const { h, l, c, n } = hlc(b), k = nul(n); for (let i = 13; i < n; i++) { const H = hh(h, i, 14), Lo = ll(l, i, 14); k[i] = H > Lo ? 100 * (c[i] - Lo) / (H - Lo) : 50; } const K = sma(k, 3); return { stK: K, stD: sma(K, 3) }; },
    stochrsi: (b) => { const r = rsiArr(b.c), n = r.length, k = nul(n); for (let i = 0; i < n; i++) { if (r[i] == null || i < 13 || r[i - 13] == null) continue; let H = -Infinity, Lo = Infinity; for (let j = i - 13; j <= i; j++) { H = Math.max(H, r[j]); Lo = Math.min(Lo, r[j]); } k[i] = H > Lo ? 100 * (r[i] - Lo) / (H - Lo) : 50; } const K = sma(k, 3); return { srK: K, srD: sma(K, 3) }; },
    atr: (b) => ({ atr: rma(trueRange(hlc(b)), 14) }),
    adx: (b) => {
      const x = hlc(b), { h, l, n } = x, pdm = nul(n), mdm = nul(n);
      for (let i = 1; i < n; i++) { const up = h[i] - h[i - 1], dn = l[i - 1] - l[i]; pdm[i] = up > dn && up > 0 ? up : 0; mdm[i] = dn > up && dn > 0 ? dn : 0; }
      const tr = trueRange(x); tr[0] = null;
      const atr = rma(tr, 14), p = rma(pdm, 14), m = rma(mdm, 14);
      const pdi = p.map((v, i) => (v == null || !atr[i] ? null : 100 * v / atr[i])), mdi = m.map((v, i) => (v == null || !atr[i] ? null : 100 * v / atr[i]));
      const dx = pdi.map((v, i) => (v == null || mdi[i] == null || v + mdi[i] === 0 ? null : 100 * Math.abs(v - mdi[i]) / (v + mdi[i])));
      return { adx: rma(dx, 14), pdi, mdi };
    },
    cci: (b) => { const { h, l, c, n } = hlc(b), tp = c.map((v, i) => (h[i] + l[i] + v) / 3), m = sma(tp, 20), o = nul(n); for (let i = 19; i < n; i++) { let md = 0; for (let j = i - 19; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= 20; o[i] = md ? (tp[i] - m[i]) / (0.015 * md) : 0; } return { cci: o }; },
    willr: (b) => { const { h, l, c, n } = hlc(b), o = nul(n); for (let i = 13; i < n; i++) { const H = hh(h, i, 14), Lo = ll(l, i, 14); o[i] = H > Lo ? -100 * (H - c[i]) / (H - Lo) : -50; } return { willr: o }; },
    mfi: (b) => { const { h, l, c, v, n } = hlc(b); if (!v) return null; const tp = c.map((x, i) => (h[i] + l[i] + x) / 3), o = nul(n); for (let i = 14; i < n; i++) { let p = 0, m = 0; for (let j = i - 13; j <= i; j++) { const f = tp[j] * (v[j] || 0); if (tp[j] > tp[j - 1]) p += f; else if (tp[j] < tp[j - 1]) m += f; } o[i] = m === 0 ? 100 : 100 - 100 / (1 + p / m); } return { mfi: o }; },
    obv: (b) => { const { c, v, n } = hlc(b); if (!v) return null; const o = new Array(n); let s = 0; for (let i = 0; i < n; i++) { if (i) s += c[i] > c[i - 1] ? v[i] || 0 : c[i] < c[i - 1] ? -(v[i] || 0) : 0; o[i] = s; } return { obv: o }; },
    roc: (b) => ({ roc: b.c.map((v, i) => (i >= 12 && b.c[i - 12] ? 100 * (v / b.c[i - 12] - 1) : null)) }),
  };
  function calc(bars, k) {
    if (!bars._adv) Object.defineProperty(bars, "_adv", { value: {}, enumerable: false, writable: true });
    if (!(k in bars._adv)) { let r = null; try { r = CALC[k](bars); } catch (e) { r = null; } bars._adv[k] = r; if (r) Object.assign(bars, r); }
    return bars._adv[k];
  }
  // Fiyatın üstüne çizilenler: [anahtar, düğme adı, çizgiler [alan, ad, renk, kalınlık, özel?]]
  const OVL = [
    ["sma", "SMA 20/50/200", [["sma20", "SMA 20", "--s6", 1.3], ["sma50", "SMA 50", "--s7", 1.3], ["sma200", "SMA 200", "--s9", 1.3]]],
    ["ema921", "EMA 9/21", [["ema9", "EMA 9", "--s8", 1.3], ["ema21", "EMA 21", "--s6", 1.3]]],
    ["vwma", "VWMA 20", [["vwma", "VWMA 20", "--s7", 1.5]]],
    ["kc", "Keltner", [["kcU", "KC ↑", "--s7", 1], ["kcM", "KC", "--s7", 1], ["kcL", "KC ↓", "--s7", 1]]],
    ["dc", "Donchian", [["dcU", "DC ↑", "--s8", 1], ["dcM", "DC", "--s8", 1], ["dcL", "DC ↓", "--s8", 1]]],
    ["ichi", "Ichimoku", [["ichT", "Tenkan", "--s7", 1.1], ["ichK", "Kijun", "--s6", 1.1], ["ichA", "Senkou A", "--s3", 1, 1], ["ichB", "Senkou B", "--s2", 1, 1]]],
    ["psar", "Parabolic SAR", [["psar", "SAR", "--s4", 0, 1]]],
    ["st", "Supertrend", [["st", "Supertrend", "--s3", 0, 1]]],
  ];
  // Alt paneller
  const SUB = {
    stoch: { name: "Stochastic", label: "Stoch 14·3·3", lines: [["stK", "%K", "--s1"], ["stD", "%D", "--s2"]], range: [0, 100], levels: [20, 80] },
    stochrsi: { name: "Stoch RSI", label: "Stoch RSI 14", lines: [["srK", "%K", "--s1"], ["srD", "%D", "--s2"]], range: [0, 100], levels: [20, 80] },
    atr: { name: "ATR", label: "ATR 14", lines: [["atr", "ATR", "--s7"]] },
    adx: { name: "ADX / DMI", label: "ADX 14", lines: [["adx", "ADX", "--s4"], ["pdi", "+DI", "--s3"], ["mdi", "−DI", "--s2"]], levels: [25], min0: true },
    cci: { name: "CCI", label: "CCI 20", lines: [["cci", "CCI", "--s7"]], levels: [-100, 100], zero: true },
    willr: { name: "Williams %R", label: "Williams %R 14", lines: [["willr", "%R", "--s6"]], range: [-100, 0], levels: [-80, -20] },
    mfi: { name: "MFI", label: "MFI 14", lines: [["mfi", "MFI", "--s8"]], range: [0, 100], levels: [20, 80] },
    obv: { name: "OBV", label: "OBV", lines: [["obv", "OBV", "--s1"]] },
    roc: { name: "ROC", label: "ROC 12", lines: [["roc", "ROC", "--s5"]], zero: true },
  };
  const on = (k) => isAdv() && CHART.ind.has(k);

  // ---------------------------------------------------------------- chartView kancaları
  function addLines(lines, bars) {
    if (!isAdv()) return;
    for (const [k, , ls] of OVL) if (on(k) && calc(bars, k)) ls.forEach((x) => lines.push(x));
  }
  function subKinds(bars) {
    if (!isAdv()) return [];
    return Object.keys(SUB).filter((k) => on(k) && calc(bars, k));
  }
  function drawOverlays(g, c) {
    if (!isAdv()) return;
    const { bars, s, e, x, y, bw } = c, N = bars.t.length;
    if (on("ichi") && bars.ichA) {  // bulut: A > B yeşil, değilse kırmızı
      let up = "", dn = "";
      for (let i = Math.max(1, s - 1); i < Math.min(N, e + 1); i++) {
        const a0 = bars.ichA[i - 1], b0 = bars.ichB[i - 1], a1 = bars.ichA[i], b1 = bars.ichB[i];
        if ([a0, b0, a1, b1].some((v) => v == null)) continue;
        const p = `M${x(i - 1).toFixed(1)} ${y(a0).toFixed(1)}L${x(i).toFixed(1)} ${y(a1).toFixed(1)}L${x(i).toFixed(1)} ${y(b1).toFixed(1)}L${x(i - 1).toFixed(1)} ${y(b0).toFixed(1)}Z`;
        if (a1 >= b1) up += p; else dn += p;
      }
      g.append(sv("path", { d: up, fill: "var(--up)", opacity: 0.1 }), sv("path", { d: dn, fill: "var(--down)", opacity: 0.1 }));
      for (const [k, col] of [["ichA", "--s3"], ["ichB", "--s2"]]) g.append(sv("path", { d: c.pathOf(bars[k], y), fill: "none", stroke: `var(${col})`, "stroke-width": 1, opacity: 0.8 }));
    }
    if (on("psar") && bars.psar) {
      let d = ""; const r = Math.max(1.2, Math.min(2.6, bw / 3));
      for (let i = s; i < e; i++) { const v = bars.psar[i]; if (v == null) continue; const cx = x(i), cy = y(v); d += `M${(cx - r).toFixed(1)} ${cy.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; }
      g.append(sv("path", { d, fill: "var(--s4)" }));
    }
    if (on("st") && bars.st) {
      let u = "", dd = "";
      for (let i = Math.max(1, s); i < Math.min(N, e + 1); i++) {
        const v0 = bars.st[i - 1], v1 = bars.st[i]; if (v0 == null || v1 == null || bars.stDir[i] !== bars.stDir[i - 1]) continue;
        const seg = `M${x(i - 1).toFixed(1)} ${y(v0).toFixed(1)}L${x(i).toFixed(1)} ${y(v1).toFixed(1)}`;
        if (bars.stDir[i] > 0) u += seg; else dd += seg;
      }
      g.append(sv("path", { d: u, fill: "none", stroke: "var(--up)", "stroke-width": 1.8 }), sv("path", { d: dd, fill: "none", stroke: "var(--down)", "stroke-width": 1.8 }));
    }
  }
  function drawSub(kind, c) {
    const sp = SUB[kind], { svg, g, L, W, R, top, SH, s, e, bars, pathOf } = c;
    const lab = sv("text", { x: L + 4, y: top + 11, class: "lbl" }); lab.textContent = sp.label; svg.append(lab);
    let lo, hi;
    if (sp.range) [lo, hi] = sp.range;
    else {
      lo = Infinity; hi = -Infinity;
      for (const [k] of sp.lines) for (let i = s; i < e; i++) { const v = bars[k][i]; if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
      if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
      if (sp.zero) { const m = Math.max(Math.abs(lo), Math.abs(hi)) || 1; lo = -m; hi = m; }
      if (sp.min0) { lo = 0; hi = Math.max(hi, 50); }
      const p = (hi - lo) * 0.08 || 1; if (!sp.min0) lo -= p; hi += p;
    }
    const yy = (v) => top + 4 + (1 - (v - lo) / (hi - lo)) * (SH - 8);
    const lv = (sp.levels || []).concat(sp.zero ? [0] : []);
    lv.forEach((v) => {
      if (v < lo || v > hi) return;
      svg.append(sv("line", { x1: L, x2: W - R, y1: yy(v), y2: yy(v), stroke: "var(--grid)", "stroke-dasharray": v === 0 ? "none" : "3 3" }));
      const tx = sv("text", { x: W - R + 6, y: yy(v) + 4 }); tx.textContent = v; svg.append(tx);
    });
    if (!sp.levels && !sp.zero) {
      [lo + (hi - lo) * 0.15, hi - (hi - lo) * 0.15].forEach((v) => { const tx = sv("text", { x: W - R + 6, y: yy(v) + 4 }); tx.textContent = compactNum(v); svg.append(tx); });
    }
    sp.lines.forEach(([k, , col], j) => { const d = pathOf(bars[k], yy); if (d) g.append(sv("path", { d, fill: "none", stroke: `var(${col})`, "stroke-width": j ? 1.2 : 1.5 })); });
  }
  function hoverRows(tip, subs, bars, i, row) {
    for (const k of subs) { const sp = SUB[k]; if (!sp) continue; for (const [f, nm, col] of sp.lines) { const v = bars[f] && bars[f][i]; if (v != null) tip.append(row(nm, Math.abs(v) >= 1e5 ? compactNum(v) : nf(v, 2), col)); } }
  }

  // ---------------------------------------------------------------- çizimler (zaman + fiyat olarak saklanır; aralık/mum değişse de yerinde kalır)
  const TOOLS = [
    ["trend", 2, '<path d="M4 19L20 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="4" cy="19" r="2" fill="currentColor"/><circle cx="20" cy="5" r="2" fill="currentColor"/>'],
    ["ray", 2, '<path d="M4 18L21 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="4" cy="18" r="2" fill="currentColor"/><path d="M18 5l3 1-1 3" fill="none" stroke="currentColor" stroke-width="1.6"/>'],
    ["hline", 1, '<path d="M3 12h18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="2" fill="currentColor"/>'],
    ["vline", 1, '<path d="M12 3v18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="2" fill="currentColor"/>'],
    ["rect", 2, '<rect x="4" y="6" width="16" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/>'],
    ["fib", 2, '<path d="M3 5h18M3 9.5h18M3 13h18M3 19h18" stroke="currentColor" stroke-width="1.5"/><path d="M5 19L19 5" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2"/>'],
    ["channel", 3, '<path d="M3 15L15 5M9 20L21 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'],
    ["text", 1, '<path d="M5 6h14M12 6v13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'],
    ["measure", 2, '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'],
  ];
  const NPTS = Object.fromEntries(TOOLS.map(([k, n]) => [k, n]));
  const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
  const keyOf = (a) => "draw:" + String((a && (a.watchKey || a.symbol)) || "").toUpperCase();
  function load(a) { try { const v = JSON.parse(store.get(keyOf(a)) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function save(a, list) { if (list.length) store.set(keyOf(a), JSON.stringify(list.slice(-200))); else store.set(keyOf(a), "[]"); }
  // zaman <-> kesirli mum sırası (uçlarda ortalama aralıkla uzatılır)
  function idxOfT(bars, tm) {
    const T = bars.t, n = T.length; if (n < 2) return 0;
    const dt = (T[n - 1] - T[0]) / (n - 1) || 1;
    if (tm <= T[0]) return (tm - T[0]) / dt;
    if (tm >= T[n - 1]) return n - 1 + (tm - T[n - 1]) / dt;
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= tm) lo = m; else hi = m; }
    return lo + (tm - T[lo]) / ((T[hi] - T[lo]) || 1);
  }
  function tOfIdx(bars, ix) {
    const T = bars.t, n = T.length, dt = (T[n - 1] - T[0]) / Math.max(1, n - 1) || 1;
    if (ix <= 0) return T[0] + ix * dt;
    if (ix >= n - 1) return T[n - 1] + (ix - n + 1) * dt;
    const i = Math.floor(ix); return T[i] + (ix - i) * (T[i + 1] - T[i]);
  }
  function drawDrawings(svg, geo, st) {
    if (!isAdv() || !geo) return;
    const { L, W, R, T, PH, x, y, lo, hi } = geo, bars = st.bars, list = load(st.a);
    const X = (tm) => x(idxOfT(bars, tm)), Y = y;
    const cp = sv("clipPath", { id: "chClipP" }); cp.append(sv("rect", { x: L, y: T, width: W - L - R, height: PH }));
    svg.querySelector("defs").append(cp);
    const gD = sv("g", { "clip-path": "url(#chClipP)", class: "drw" }), gL = sv("g", { class: "drw-lbl" });
    const all = list.map((d, i) => [d, i]);
    if (S.draft && S.ctx && S.ctx.st === st) all.push([S.draft, -2]);
    for (const [d, di] of all) {
      const sel = di === S.sel, col = DRAW_C, sw = sel ? 2.4 : 1.6;
      const grp = sv("g", { "data-di": di }), P = d.p.map(([tm, v]) => [X(tm), Y(v)]);
      const hit = (el) => { const h = el.cloneNode(); h.setAttribute("stroke", "transparent"); h.setAttribute("stroke-width", 14); h.setAttribute("fill", "none"); h.classList.add("hit"); grp.append(h); };
      const line = (x1, y1, x2, y2, extra = {}) => { const l = sv("line", { x1, y1, x2, y2, stroke: col, "stroke-width": sw, ...extra }); grp.append(l); hit(l); return l; };
      const tag = (txt, yy, fill = col) => { const r = sv("rect", { x: W - R + 2, y: yy - 9, width: R - 4, height: 18, rx: 4, fill }); const tx = sv("text", { x: W - R + 6, y: yy + 4, class: "lasttag" }); tx.textContent = txt; gL.append(r, tx); };
      const fmt = (v) => (Math.abs(v) >= 1000 ? nf(v, 0) : fmtP(v));
      if (d.k === "trend") line(P[0][0], P[0][1], P[1][0], P[1][1]);
      else if (d.k === "ray") { const [[x1, y1], [x2, y2]] = P, dx = x2 - x1 || 1e-6, k = (W - x1) / dx; line(x1, y1, x1 + dx * Math.max(k, 1), y1 + (y2 - y1) * Math.max(k, 1)); }
      else if (d.k === "hline") { line(L, P[0][1], W - R, P[0][1]); tag(fmt(d.p[0][1]), P[0][1]); }
      else if (d.k === "vline") line(P[0][0], T, P[0][0], T + PH);
      else if (d.k === "rect") { const [[x1, y1], [x2, y2]] = P, r = sv("rect", { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1), fill: col, "fill-opacity": 0.1, stroke: col, "stroke-width": sw }); grp.append(r); hit(r); }
      else if (d.k === "fib") {
        const [[x1], [x2]] = P, v0 = d.p[0][1], v1 = d.p[1][1], xa = Math.min(x1, x2), xb = W - R;
        FIB.forEach((f) => { const v = v1 - (v1 - v0) * f, yy = Y(v); line(xa, yy, xb, yy, { "stroke-width": f === 0.5 || f === 0.618 ? sw : 1, opacity: 0.85 }); const tx = sv("text", { x: xa + 4, y: yy - 3, class: "drw-t" }); tx.textContent = f + " (" + fmt(v) + ")"; grp.append(tx); });
        line(x1, Y(v0), x2, Y(v1), { "stroke-dasharray": "3 3", "stroke-width": 1 });
      } else if (d.k === "channel") {
        const [[x1, y1], [x2, y2]] = P; line(x1, y1, x2, y2);
        if (P[2]) { const off = P[2][1] - (y1 + (y2 - y1) * ((P[2][0] - x1) / ((x2 - x1) || 1e-6))); line(x1, y1 + off, x2, y2 + off); grp.append(sv("path", { d: `M${x1} ${y1}L${x2} ${y2}L${x2} ${y2 + off}L${x1} ${y1 + off}Z`, fill: col, "fill-opacity": 0.08 })); }
      } else if (d.k === "text") {
        const tx = sv("text", { x: P[0][0], y: P[0][1], class: "drw-t drw-big" }); tx.textContent = d.txt || ""; grp.append(tx);
        const bb = sv("rect", { x: P[0][0] - 4, y: P[0][1] - 18, width: Math.max(30, (d.txt || "").length * 8 + 8), height: 24, fill: "transparent", class: "hit" }); grp.append(bb);
      } else if (d.k === "measure") {
        const [[x1, y1], [x2, y2]] = P;
        {
          const v0 = d.p[0][1], v1 = d.p[1][1], ch = v0 ? 100 * (v1 / v0 - 1) : 0, upc = v1 >= v0, cc = upc ? "var(--up)" : "var(--down)";
          const r = sv("rect", { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1), fill: cc, "fill-opacity": 0.12, stroke: cc, "stroke-width": 1 }); grp.append(r); hit(r);
          const nb = Math.round(Math.abs(idxOfT(bars, d.p[1][0]) - idxOfT(bars, d.p[0][0])));
          const tx = sv("text", { x: (x1 + x2) / 2, y: Math.min(y1, y2) - 6, "text-anchor": "middle", class: "drw-t drw-big" }); tx.textContent = (ch > 0 ? "+" : "") + nf(ch, 2) + "% · " + nb + " " + t("adv_bars"); tx.style.fill = cc; grp.append(tx);
        }
      }
      if (sel || di === -2) P.forEach(([px, py]) => grp.append(sv("circle", { cx: px, cy: py, r: 4.5, fill: "var(--surface)", stroke: col, "stroke-width": 2 })));
      gD.append(grp);
    }
    void lo; void hi;
    svg.append(gD, gL);
  }
  // İşaretçi olayları: araç seçiliyken kaydırma yerine çizim yapılır. true dönerse chartView olayı kullanmaz.
  function point(ev, c) { const p = c.toSvg(ev), { geo, st } = c; const ix = st.s + (p.px - geo.L) / geo.step - 0.5; return { tm: tOfIdx(st.bars, ix), v: geo.lo + (1 - (p.py - geo.T) / geo.PH) * (geo.hi - geo.lo), px: p.px, py: p.py }; }
  function finish(c) {
    const d = S.draft; S.draft = null;
    if (d) { const list = load(c.st.a); list.push({ k: d.k, p: d.p, ...(d.txt ? { txt: d.txt } : {}) }); save(c.st.a, list); }
    setTool(null); c.req();
  }
  function onPointer(ev, phase, c) {
    if (!isAdv() || !c.geo) return false;
    S.ctx = c;
    if (!S.tool) {
      if (phase !== "down") return false;
      const hitEl = ev.target.closest && ev.target.closest("[data-di]");
      const di = hitEl ? +hitEl.getAttribute("data-di") : -1;
      if (di >= 0) { S.sel = di; syncBar(); c.req(); return true; }
      if (S.sel >= 0) { S.sel = -1; syncBar(); c.req(); }
      return false;
    }
    const p = point(ev, c);
    if (phase === "down") {
      ev.preventDefault();
      try { c.svg.setPointerCapture(ev.pointerId); } catch (e) { /* yok */ }
      const need = NPTS[S.tool];
      if (need === 1) {
        if (S.tool === "text") { textInput(c, p); return true; }
        S.draft = { k: S.tool, p: [[p.tm, p.v]] }; finish(c); return true;
      }
      if (!S.draft) { S.draft = { k: S.tool, p: [[p.tm, p.v], [p.tm, p.v]], at: [p.px, p.py] }; c.req(); return true; }
      // tık-tık modu veya kanalın üçüncü noktası
      S.draft.p[S.draft.p.length - 1] = [p.tm, p.v];
      if (S.draft.p.length >= need) finish(c); else { S.draft.p.push([p.tm, p.v]); c.req(); }
      return true;
    }
    if (phase === "move") {
      if (S.draft) { S.draft.p[S.draft.p.length - 1] = [p.tm, p.v]; c.req(); }
      return true;
    }
    if (phase === "up" && S.draft) {
      const moved = S.draft.at && Math.hypot(p.px - S.draft.at[0], p.py - S.draft.at[1]) > 8;
      if (moved) {  // sürükleyerek çizildi
        S.draft.at = null;
        if (S.draft.p.length >= NPTS[S.draft.k]) finish(c); else { S.draft.p.push([p.tm, p.v]); c.req(); }
      }
      return true;
    }
    return true;
  }
  function textInput(c, p) {
    const wrap = c.svg.parentNode, r = c.svg.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    const inp = el("input", "drw-input"); inp.type = "text"; inp.maxLength = 60; inp.placeholder = t("adv_text_ph");
    inp.style.left = (r.left - wr.left + (p.px / c.geo.W) * r.width) + "px";
    inp.style.top = (r.top - wr.top + (p.py / c.geo.H) * r.height - 16) + "px";
    let done = false;
    const commit = (ok) => {
      if (done) return; done = true;
      const txt = inp.value.trim(); inp.remove();
      if (ok && txt) { S.draft = { k: "text", p: [[p.tm, p.v]], txt }; finish(c); } else { setTool(null); c.req(); }
    };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") commit(true); else if (e.key === "Escape") commit(false); e.stopPropagation(); });
    inp.addEventListener("blur", () => commit(true));
    wrap.append(inp); setTimeout(() => inp.focus(), 0);
  }

  // ---------------------------------------------------------------- arayüz: mod anahtarı, ek indikatörler, çizim çubuğu, TradingView
  const BARS = new Set();
  function setTool(k) {
    S.tool = k; S.draft = null; if (k) S.sel = -1;
    document.querySelectorAll(".ch-svg").forEach((s) => s.classList.toggle("drawing", !!k));
    syncBar();
  }
  function syncBar() {
    BARS.forEach((b) => {
      if (!b.isConnected) { if (b._seen) BARS.delete(b); } else b._seen = true;
      b.querySelectorAll("button[data-tool]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.tool === (S.tool || "")));
      const del = b.querySelector(".drw-del"); if (del) del.disabled = S.sel < 0;
      const clr = b.querySelector(".drw-clr"); if (clr) { clr.textContent = S.clearArm ? t("adv_clear_sure") : t("adv_clear"); clr.classList.toggle("arm", S.clearArm); }
    });
  }
  const repaint = () => { if (CHART.st && CHART.st.paint) CHART.st.paint(); };
  function modeSwitch() {
    const b = el("button", "mode-sw"); b.type = "button"; b.setAttribute("role", "switch");
    const sync = () => {
      b.setAttribute("aria-checked", isAdv()); b.title = isAdv() ? t("adv_mode_tip") : t("simple_mode_tip");
      document.querySelectorAll(".chart-panel").forEach((p) => p.classList.toggle("adv", isAdv()));
    };
    b.append(el("span", "ms-l", "Simple"), el("span", "ms-r", "Advanced"));
    b.onclick = () => {
      S.mode = isAdv() ? "simple" : "adv"; store.set("tmode", S.mode);
      if (!isAdv()) { setTool(null); S.sel = -1; showSrc(null, "own"); }
      document.querySelectorAll(".mode-sw").forEach((x) => x._sync && x._sync());
      repaint();
    };
    b._sync = sync; sync();
    return b;
  }
  function chips() {
    const box = el("div", "adv-only adv-ind");
    const mk = (k, lab) => {
      const b = el("button", "chip", lab); b.type = "button"; b.dataset.k = k; b.setAttribute("aria-pressed", CHART.ind.has(k));
      b.onclick = () => { if (CHART.ind.has(k)) CHART.ind.delete(k); else CHART.ind.add(k); b.setAttribute("aria-pressed", CHART.ind.has(k)); store.set("cind", JSON.stringify([...CHART.ind])); repaint(); };
      return b;
    };
    const r1 = el("div", "adv-row"); r1.append(el("span", "adv-h", t("adv_overlays")));
    OVL.forEach(([k, lab]) => r1.append(mk(k, lab)));
    const r2 = el("div", "adv-row"); r2.append(el("span", "adv-h", t("adv_panels")));
    Object.entries(SUB).forEach(([k, sp]) => r2.append(mk(k, sp.name)));
    box.append(r1, r2);
    return box;
  }
  function drawBar(a) {
    const bar = el("div", "adv-only drw-bar"); bar.setAttribute("role", "toolbar"); bar.setAttribute("aria-label", t("adv_draw"));
    const cur = el("button", "drw-b"); cur.type = "button"; cur.dataset.tool = ""; cur.title = t("adv_t_cursor"); cur.setAttribute("aria-label", cur.title);
    cur.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 3l12 9-5.5 1.2L15.5 20l-2.6 1.1-2.6-6.6L6 18z" fill="currentColor"/></svg>';
    cur.onclick = () => setTool(null);
    bar.append(cur);
    TOOLS.forEach(([k, , icon]) => {
      const b = el("button", "drw-b"); b.type = "button"; b.dataset.tool = k; b.title = t("adv_t_" + k); b.setAttribute("aria-label", b.title);
      b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' + icon + "</svg>";
      b.onclick = () => setTool(S.tool === k ? null : k);
      bar.append(b);
    });
    const sep = el("span", "drw-sep"); bar.append(sep);
    const undo = el("button", "drw-b"); undo.type = "button"; undo.title = t("adv_undo"); undo.setAttribute("aria-label", undo.title);
    undo.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 7H4V2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4.5 7A8 8 0 1 1 6 17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    undo.onclick = () => { const l = load(a); l.pop(); save(a, l); S.sel = -1; syncBar(); repaint(); };
    const del = el("button", "drw-b drw-del"); del.type = "button"; del.title = t("adv_delete"); del.setAttribute("aria-label", del.title);
    del.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    del.onclick = () => { if (S.sel < 0) return; const l = load(a); l.splice(S.sel, 1); save(a, l); S.sel = -1; syncBar(); repaint(); };
    const clr = el("button", "drw-clr"); clr.type = "button";
    clr.onclick = () => {
      if (!S.clearArm) { S.clearArm = true; syncBar(); setTimeout(() => { S.clearArm = false; syncBar(); }, 3000); return; }
      S.clearArm = false; save(a, []); S.sel = -1; syncBar(); repaint();
    };
    bar.append(undo, del, clr);
    BARS.add(bar); syncBar();
    return bar;
  }
  // Yahoo/sitedeki sembol -> TradingView sembolü (karşılığı yoksa null)
  function tvSymbol(a) {
    const s = String((a && a.symbol) || "").toUpperCase();
    if (!s || /\.TF$/.test(s)) return null;
    if (/-USD$/.test(s)) return "BINANCE:" + s.replace(/-USD$/, "") + "USDT";
    if (/\.IS$/.test(s)) return "BIST:" + s.replace(/\.IS$/, "");
    const M = { "^GSPC": "SP:SPX", "^NDX": "NASDAQ:NDX", "^IXIC": "NASDAQ:IXIC", "^DJI": "DJ:DJI", "^RUT": "TVC:RUT", "^VIX": "TVC:VIX", "^GDAXI": "XETR:DAX", "^FTSE": "TVC:UKX", "^N225": "TVC:NI225",
      "GC=F": "TVC:GOLD", "SI=F": "TVC:SILVER", "CL=F": "TVC:USOIL", "BZ=F": "TVC:UKOIL", "NG=F": "NYMEX:NG1!", "HG=F": "COMEX:HG1!", "PL=F": "TVC:PLATINUM", "PA=F": "TVC:PALLADIUM", "ZW=F": "CBOT:ZW1!", "ZC=F": "CBOT:ZC1!" };
    if (M[s]) return M[s];
    const fx = s.match(/^([A-Z]{3})([A-Z]{3})?=X$/); if (fx) return "FX_IDC:" + (fx[2] ? fx[1] + fx[2] : "USD" + fx[1]);
    if (/^[A-Z]{1,5}(-[A-Z])?$/.test(s)) return s.replace("-", ".");
    return null;
  }
  const TV_LOC = { en: "en", tr: "tr", es: "es", de: "de_DE", fr: "fr", it: "it", zh: "zh_CN" };
  function tvMount(box, sym) {
    if (box.dataset.sym === sym && box.childNodes.length) return;
    box.dataset.sym = sym; box.replaceChildren();
    const dark = document.documentElement.dataset.theme === "dark";
    const c = el("div", "tradingview-widget-container"), w = el("div", "tradingview-widget-container__widget");
    const cp = el("div", "tradingview-widget-copyright"), ln = el("a", "", sym + " · TradingView");
    ln.href = "https://www.tradingview.com/"; ln.target = "_blank"; ln.rel = "noopener nofollow";
    cp.append(ln);
    const sc = document.createElement("script");
    sc.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js"; sc.async = true;
    sc.textContent = JSON.stringify({ autosize: true, symbol: sym, interval: "D", timezone: "Etc/UTC", theme: dark ? "dark" : "light", style: "1", locale: TV_LOC[I18N.lang] || "en",
      allow_symbol_change: false, hide_side_toolbar: false, withdateranges: true, save_image: false, calendar: false, details: false, support_host: "https://www.tradingview.com",
      backgroundColor: dark ? "#0b0b0c" : "#ffffff", gridColor: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)" });
    c.append(w, cp, sc); box.append(c);
  }
  function showSrc(p, src) {
    document.querySelectorAll(".chart-panel").forEach((pp) => {
      if (p && pp !== p) return;
      const tv = pp.querySelector(".tv-box"), sw = pp.querySelector(".src-sw");
      pp.classList.toggle("tv-on", src === "tv" && !!tv);
      if (sw) sw.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === src));
      if (src === "tv" && tv) tvMount(tv, tv.dataset.want);
    });
  }
  // Grafik paneline Advanced öğelerini ekler. opts: { head: başlık araç kutusu, after: hangi öğeden sonra, wrap }
  function mount(panel, a, opts) {
    panel.classList.toggle("adv", isAdv());
    const sw = modeSwitch();
    (opts.tools || opts.head).prepend(sw);
    const extra = el("div", "adv-only adv-box");
    const tvs = tvSymbol(a);
    if (tvs) {
      const src = el("div", "seg src-sw adv-only"); src.setAttribute("role", "group");
      [["own", "Worthvvhile"], ["tv", "TradingView"]].forEach(([k, lab]) => { const b = el("button", "", lab); b.type = "button"; b.dataset.k = k; b.setAttribute("aria-pressed", k === "own"); b.onclick = () => showSrc(panel, k); src.append(b); });
      extra.append(src);
    }
    extra.append(drawBar(a), chips());
    (opts.after || opts.head).after(extra);
    if (tvs) {
      const tv = el("div", "tv-box adv-only"); tv.dataset.want = tvs;
      const note = el("p", "muted tv-note adv-only", t("adv_tv_note"));
      opts.wrap.after(tv, note);
    }
  }
  document.addEventListener("keydown", (e) => {
    if (!isAdv() || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || "")) return;
    if (e.key === "Escape" && (S.tool || S.sel >= 0)) { setTool(null); S.sel = -1; syncBar(); repaint(); }
    if ((e.key === "Delete" || e.key === "Backspace") && S.sel >= 0 && CHART.st) { const l = load(CHART.st.a); l.splice(S.sel, 1); save(CHART.st.a, l); S.sel = -1; syncBar(); repaint(); e.preventDefault(); }
  });
  return { isAdv, addLines, subKinds, drawOverlays, drawSub, hoverRows, drawDrawings, onPointer, mount, tvSymbol, active: () => isAdv() && !!S.tool, SUB, CALC, idxOfT, tOfIdx, _S: S };
})();
