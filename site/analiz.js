/* Piyasa Analiz — tarayıcıda çalışan analiz motoru.
 * analysis/indicators.py ve analysis/signals.py ile birebir aynı hesabı yapar
 * (tests/test_js_parity.py bunu doğrular). Coin verisi Binance'in herkese açık
 * piyasa verisinden gelir; anahtar gerektirmez. */
(function (root) {
  "use strict";

  const isNum = (v) => typeof v === "number" && !Number.isNaN(v);

  // pandas ewm(adjust=False, min_periods=mp): baştaki NaN'lar atlanır.
  function ewm(x, alpha, mp) {
    const out = new Array(x.length).fill(NaN);
    let y = NaN, cnt = 0;
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      if (isNum(v)) {
        y = cnt === 0 ? v : alpha * v + (1 - alpha) * y;
        cnt++;
      }
      if (cnt >= mp) out[i] = y;
    }
    return out;
  }

  const ema = (x, n) => ewm(x, 2 / (n + 1), n);

  function rsi(close, n = 14) {
    const d = close.map((v, i) => (i === 0 ? NaN : v - close[i - 1]));
    const g = ewm(d.map((v) => (isNum(v) ? Math.max(v, 0) : NaN)), 1 / n, n);
    const l = ewm(d.map((v) => (isNum(v) ? -Math.min(v, 0) : NaN)), 1 / n, n);
    return g.map((gv, i) => (!isNum(gv) ? NaN : l[i] === 0 ? 100 : 100 - 100 / (1 + gv / l[i])));
  }

  function macd(close, fast = 12, slow = 26, signal = 9) {
    const f = ema(close, fast), s = ema(close, slow);
    const line = f.map((v, i) => v - s[i]);
    const sig = ewm(line, 2 / (signal + 1), signal);
    return { line, signal: sig, hist: line.map((v, i) => v - sig[i]) };
  }

  function bollinger(close, n = 20, k = 2) {
    const lo = [], mid = [], up = [];
    for (let i = 0; i < close.length; i++) {
      if (i < n - 1) { lo.push(NaN); mid.push(NaN); up.push(NaN); continue; }
      const w = close.slice(i - n + 1, i + 1);
      const m = w.reduce((a, b) => a + b, 0) / n;
      const sd = Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / n);
      lo.push(m - k * sd); mid.push(m); up.push(m + k * sd);
    }
    return { lo, mid, up };
  }

  function atr(high, low, close, n = 14) {
    const tr = high.map((h, i) => {
      const hl = h - low[i];
      if (i === 0) return hl;
      const pc = close[i - 1];
      return Math.max(hl, Math.abs(h - pc), Math.abs(low[i] - pc));
    });
    return ewm(tr, 1 / n, n);
  }

  // Python'un round() fonksiyonu gibi: tam .5'te çift sayıya yuvarlar.
  function pyRound(x) {
    const r = Math.round(x);
    return Math.abs(x % 1) === 0.5 ? 2 * Math.round(x / 2) : r;
  }
  const num = (x, nd = 2) => (isNum(x) ? Number(x.toFixed(nd)) : null);
  const clip = (x) => Math.max(-1, Math.min(1, x));
  const last = (a, k = 1) => a[a.length - k];

  const WEIGHTS = { trend: 0.35, macd: 0.25, rsi: 0.15, momentum: 0.15, bollinger: 0.1 };
  const MIN_BARS = 60;

  const LABELS = ["strong_down", "down", "neutral", "up", "strong_up"];
  function labelFor(score) {
    if (score >= 50) return "strong_up";
    if (score >= 15) return "up";
    if (score > -15) return "neutral";
    if (score > -50) return "down";
    return "strong_down";
  }

  // pandas rolling(n) (min_periods = n): pencerede NaN varsa NaN
  function rolling(x, n, fn) {
    const out = new Array(x.length).fill(NaN);
    for (let i = n - 1; i < x.length; i++) {
      const w = x.slice(i - n + 1, i + 1);
      if (w.every(isNum)) out[i] = fn(w);
    }
    return out;
  }
  const rMean = (x, n) => rolling(x, n, (w) => w.reduce((a, b) => a + b, 0) / n);
  const rMax = (x, n) => rolling(x, n, (w) => Math.max(...w));
  const rMin = (x, n) => rolling(x, n, (w) => Math.min(...w));
  const shift = (x, k) => x.map((v, i) => (i < k ? NaN : x[i - k]));
  const sgn = (v) => (isNum(v) ? Math.sign(v) : NaN);

  function stochastic(h, l, c, n = 14, k = 3, d = 3) {
    const hh = rMax(h, n), ll = rMin(l, n);
    const raw = c.map((v, i) => (!isNum(hh[i]) ? NaN : hh[i] > ll[i] ? 100 * (v - ll[i]) / (hh[i] - ll[i]) : 50));
    const kk = rMean(raw, k);
    return { k: kk, d: rMean(kk, d) };
  }
  function adx(h, l, c, n = 14) {
    const up = h.map((v, i) => (i === 0 ? NaN : v - h[i - 1])), dn = l.map((v, i) => (i === 0 ? NaN : -(v - l[i - 1])));
    const pdm = up.map((u, i) => (!isNum(u) ? NaN : u > dn[i] && u > 0 ? u : 0));
    const mdm = dn.map((d, i) => (!isNum(d) ? NaN : d > up[i] && d > 0 ? d : 0));
    const a = atr(h, l, c, n), sm = (x) => ewm(x, 1 / n, n);
    const sp = sm(pdm), sn = sm(mdm);
    const pdi = sp.map((v, i) => 100 * v / a[i]), mdi = sn.map((v, i) => 100 * v / a[i]);
    const dx = pdi.map((p, i) => { const s = p + mdi[i]; return !isNum(s) ? NaN : s > 0 ? 100 * Math.abs(p - mdi[i]) / s : 0; });
    return { adx: sm(dx), pdi, mdi };
  }
  function cci(h, l, c, n = 20) {
    const tp = c.map((v, i) => (h[i] + l[i] + v) / 3), out = new Array(c.length).fill(NaN);
    for (let i = n - 1; i < c.length; i++) {
      let acc = 0;
      for (let j = i - n + 1; j <= i; j++) acc = acc + tp[j];
      const m = acc / n;
      acc = 0;
      for (let j = i - n + 1; j <= i; j++) acc = acc + Math.abs(tp[j] - m);
      const md = acc / n;
      out[i] = md > 0 ? (tp[i] - m) / (0.015 * md) : 0;
    }
    return out;
  }
  function ichimoku(h, l) {
    const mid = (k) => { const a = rMax(h, k), b = rMin(l, k); return a.map((v, i) => (v + b[i]) / 2); };
    const tk = mid(9), kj = mid(26);
    return { tk, kj, sa: shift(tk.map((v, i) => (v + kj[i]) / 2), 26), sb: shift(mid(52), 26) };
  }

  // Her mum için tüm bileşenler (analysis/signals.py components_frame ile aynı). NaN: veri yetmiyor.
  const COMPONENTS = ["trend", "macd", "rsi", "momentum", "bollinger", "stoch", "adx", "cci", "donchian", "ichimoku", "sma"];
  function components(bars) {
    const c = bars.close, h = bars.high, l = bars.low, n = c.length;
    const e20 = ema(c, 20), e50 = ema(c, 50), e200 = ema(c, 200), r = rsi(c), hist = macd(c).hist;
    const bb = bollinger(c), a = atr(h, l, c), st = stochastic(h, l, c), ax = adx(h, l, c), cc = cci(h, l, c);
    const hh = rMax(h, 20), ll = rMin(l, 20), ic = ichimoku(h, l), m50 = rMean(c, 50), m200 = rMean(c, 200);
    const out = {}; COMPONENTS.forEach((k) => { out[k] = new Array(n).fill(NaN); });
    for (let i = 0; i < n; i++) {
      if (isNum(e50[i]) && isNum(e20[i])) {
        const has = isNum(e200[i]);
        out.trend[i] = (Math.sign(c[i] - e50[i]) + Math.sign(e20[i] - e50[i]) + (has ? Math.sign(c[i] - e200[i]) : 0)) / (has ? 3 : 2);
      }
      if (isNum(hist[i])) out.macd[i] = (hist[i] > 0 ? 0.6 : -0.6) + (hist[i] > hist[i - 3] ? 0.4 : -0.4);
      if (isNum(r[i])) out.rsi[i] = clip((r[i] - 50) / 25 - (r[i] >= 75 ? 0.6 : 0) + (r[i] <= 25 ? 0.6 : 0));
      const ap = a[i] / c[i];
      if (ap > 0) { const m = (c[i] / c[i - 20] - 1) / (4 * ap); if (isNum(m)) out.momentum[i] = clip(m); }
      else out.momentum[i] = 0;  // pandas .where(atr_pct > 0, 0.0)
      if (isNum(bb.lo[i])) { const pb = bb.up[i] > bb.lo[i] ? (c[i] - bb.lo[i]) / (bb.up[i] - bb.lo[i]) : 0.5; out.bollinger[i] = pb > 1 ? -1 : pb < 0 ? 1 : 0; }
      const k = st.k[i], d = st.d[i];
      if (isNum(d)) out.stoch[i] = clip(0.5 * (k - 50) / 50 + 0.5 * (k - d) / 20 - (k >= 80 ? 0.6 : 0) + (k <= 20 ? 0.6 : 0));
      if (isNum(ax.adx[i])) { const s = ax.pdi[i] + ax.mdi[i]; out.adx[i] = (s > 0 ? (ax.pdi[i] - ax.mdi[i]) / s : 0) * Math.min(ax.adx[i] / 25, 1); }
      if (isNum(cc[i])) out.cci[i] = clip(cc[i] / 200);
      if (isNum(hh[i])) out.donchian[i] = hh[i] > ll[i] ? 2 * (c[i] - ll[i]) / (hh[i] - ll[i]) - 1 : 0;
      if (isNum(ic.sb[i]) && isNum(ic.kj[i])) {
        const top = Math.max(ic.sa[i], ic.sb[i]), bot = Math.min(ic.sa[i], ic.sb[i]);
        const cl = c[i] > top ? 1 : c[i] < bot ? -1 : 0;
        out.ichimoku[i] = (cl + Math.sign(ic.tk[i] - ic.kj[i])) / 2;
      }
      if (isNum(m200[i])) out.sma[i] = (Math.sign(m50[i] - m200[i]) + Math.sign(c[i] - m200[i])) / 2;
    }
    return { out, e20, e50, e200, r, hist, bb, a, st, ax, cc, ic, m50, m200 };
  }
  // Görünüm: onaylı sinyal yoksa da yönü ve nedenini söyleyen kademeli etiket (analysis/outlook.py ile aynı kurallar)
  const LEAN_TH = 15, STRONG_TH = 50;
  const sgn1 = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
  function horizonView(h) {
    const m = h.model || {};
    if (m.signal === "long" || m.signal === "short") return { view: m.signal, why: "model_ok" };
    if (!h.model && (h.signal === "long" || h.signal === "short")) return { view: h.signal, why: "score", votes: 0 };
    const c = h.combined || 0, tech = h.score || 0, news = h.news, bt = h.backtest || {};
    const rev = bt.ic != null && bt.ic <= -0.05;
    let votes = 0, modelBad = false;
    const parts = [];
    if (m.unreliable) {
      if (m.hit != null && m.base != null && m.hit >= m.base) { votes += m.unreliable === "long" ? 1 : -1; parts.push("model_" + m.unreliable); }
      else modelBad = true;
    }
    if (Math.abs(c) >= LEAN_TH && !rev) { votes += sgn1(c) * (Math.abs(c) >= STRONG_TH ? 2 : 1); parts.push("score_" + (c > 0 ? "up" : "down")); }
    const view = votes >= 1 ? "lean_long" : votes <= -1 ? "lean_short" : "wait";
    let why;
    if (view !== "wait") why = "lean";
    else if (news != null && Math.abs(tech) >= 25 && Math.abs(news) >= 15 && sgn1(tech) !== sgn1(news)) why = "conflict_tn";
    else if (parts.length >= 2) why = "conflict_model";
    else if (Math.abs(c) >= LEAN_TH && rev) why = "reversed";
    else if (modelBad) why = "model_bad";
    else why = "weak";
    return { view, why, votes };
  }
  function assetView(signal, horizons, weights) {
    if (signal === "long" || signal === "short") return signal;
    let tot = 0, s = 0;
    for (const k of Object.keys(horizons)) {
      const h = horizons[k]; if (!h || !h.view) continue;
      const w = weights[k] != null ? weights[k] : 1; tot += w;
      s += w * (h.view === "long" || h.view === "lean_long" ? 1 : h.view === "short" || h.view === "lean_short" ? -1 : 0);
    }
    if (!tot) return "wait";
    const r = s / tot;
    return r >= 0.3 ? "lean_long" : r <= -0.3 ? "lean_short" : "wait";
  }
  // Piyasa ve vadeye göre seçilmiş indikatör kombinasyonları (data/combos.json, research/combos.py)
  let COMBOS = null;
  function setCombos(c) { COMBOS = c && c.markets ? c.markets : c || null; }
  function combosFor(symbol, horizon) {
    const m = COMBOS && COMBOS[groupOf(symbol)], x = m && m[horizon];
    return (x && x.weights) || null;
  }
  const usedWeights = (w) => COMPONENTS.filter((k) => (w || WEIGHTS)[k]).map((k) => [k, +(w || WEIGHTS)[k]]);

  // bars: { high: [], low: [], close: [] } eskiden yeniye. weights: piyasa ve vadeye göre seçilmiş kombinasyon (yoksa WEIGHTS)
  function analyze(bars, weights) {
    const c = bars.close, h = bars.high, l = bars.low;
    if (c.length < MIN_BARS) throw new Error(`insufficient:${c.length}`);
    const C = components(bars), i = c.length - 1, price = c[i];
    const parts = {}; COMPONENTS.forEach((k) => { const v = C.out[k][i]; parts[k] = isNum(v) ? v : 0; });
    const used = usedWeights(weights);
    const e20 = C.e20[i], e50 = C.e50[i], e200 = C.e200[i], r = C.r[i], hn = C.hist[i], hp = C.hist[i - 3];
    const lo = C.bb.lo[i], up = C.bb.up[i], a = C.a[i], sk = C.st.k[i], sd = C.st.d[i];
    const ax = C.ax.adx[i], pdi = C.ax.pdi[i], mdi = C.ax.mdi[i], cc = C.cc[i];
    const nd = price >= 1 ? 2 : 8; // küçük fiyatlı coinler (ör. PEPE) 0,00 görünmesin
    const roc = price / last(c, 21) - 1, atrPct = a / price;
    const why = (name) => {
      if (name === "trend") {
        const o = [{ k: price > e50 ? "p_above_ema50" : "p_below_ema50" }, { k: e20 > e50 ? "ema20_above_ema50" : "ema20_below_ema50" }];
        if (isNum(e200)) o.push({ k: price > e200 ? "p_above_ema200" : "p_below_ema200" });
        return o;
      }
      if (name === "macd") return [{ k: (hn > 0 ? "macd_pos_" : "macd_neg_") + (hn > hp ? "up" : "down") }];
      if (name === "rsi") {
        const rv = { rsi: pyRound(r) };
        if (r >= 75) return [{ k: "rsi_overbought", v: rv }];
        if (r <= 25) return [{ k: "rsi_oversold", v: rv }];
        return [{ k: r > 55 ? "rsi_bull" : r < 45 ? "rsi_bear" : "rsi_neutral", v: rv }];
      }
      if (name === "momentum") return [{ k: parts.momentum >= 0.25 ? "mom_up" : parts.momentum <= -0.25 ? "mom_down" : "mom_flat", v: { roc: pyRound(1000 * roc) / 10 } }];
      if (name === "bollinger") { const pb = up > lo ? (price - lo) / (up - lo) : 0.5; return [{ k: pb > 1 ? "bb_above" : pb < 0 ? "bb_below" : "bb_inside" }]; }
      if (name === "stoch") {
        if (!isNum(sd)) return [];
        const v = { k: pyRound(sk) };
        return [{ k: sk >= 80 ? "stoch_overbought" : sk <= 20 ? "stoch_oversold" : sk > sd ? "stoch_up" : "stoch_down", v }];
      }
      if (name === "adx") { if (!isNum(ax)) return []; return [{ k: ax < 20 ? "adx_weak" : pdi > mdi ? "adx_up" : "adx_down", v: { adx: pyRound(ax) } }]; }
      if (name === "cci") { if (!isNum(cc)) return []; return [{ k: cc >= 100 ? "cci_high" : cc <= -100 ? "cci_low" : "cci_mid", v: { cci: pyRound(cc) } }]; }
      if (name === "donchian") { const x = parts.donchian; return [{ k: x >= 0.6 ? "don_top" : x <= -0.6 ? "don_bottom" : "don_mid" }]; }
      if (name === "ichimoku") {
        if (!isNum(C.out.ichimoku[i])) return [];
        const sa = C.ic.sa[i], sb = C.ic.sb[i];
        return [{ k: price > Math.max(sa, sb) ? "ichi_above" : price < Math.min(sa, sb) ? "ichi_below" : "ichi_inside" }, { k: C.ic.tk[i] > C.ic.kj[i] ? "ichi_tk_up" : "ichi_tk_down" }];
      }
      if (name === "sma") { if (!isNum(C.out.sma[i])) return []; return [{ k: C.m50[i] > C.m200[i] ? "sma_golden" : "sma_death" }]; }
      return [];
    };
    const reasons = [], other = [], names = new Set(used.map((x) => x[0]));
    used.map((x, j) => [x, j]).sort((p, q) => q[0][1] - p[0][1] || p[1] - q[1]).forEach(([[name]]) => reasons.push(...why(name)));
    COMPONENTS.forEach((name) => { if (!names.has(name)) other.push(...why(name)); });
    const score = pyRound(100 * used.reduce((acc, [k, w]) => acc + w * parts[k], 0));
    const comps = {}, usedOut = {};
    for (const k in parts) comps[k] = num(parts[k]);
    used.forEach(([k, w]) => { usedOut[k] = num(w, 3); });
    return {
      score, label: labelFor(score), reasons, other, components: comps, used: usedOut,
      indicators: {
        rsi: num(r, 1), macd_hist: num(hn, 4), ema20: num(e20, nd), ema50: num(e50, nd), ema200: num(e200, nd),
        atr_pct: num(100 * atrPct), roc20_pct: num(100 * roc), stoch_k: num(sk, 1), adx: num(ax, 1), cci: num(cc, 0),
      },
      levels: { support: num(Math.min(...l.slice(-20)), nd), resistance: num(Math.max(...h.slice(-20)), nd) },
    };
  }

  // Her mumun skoru (analysis/signals.py score_series ile aynı). İlk MIN_BARS-1 mum NaN.
  function scoreSeries(bars, weights) {
    const C = components(bars).out, n = bars.close.length, used = usedWeights(weights);
    const out = new Array(n).fill(NaN);
    for (let i = MIN_BARS - 1; i < n; i++) {
      let raw = 0;
      for (const [k, w] of used) raw = raw + w * (isNum(C[k][i]) ? C[k][i] : 0);
      out[i] = pyRound(100 * raw);
    }
    return out;
  }

  const r1 = (x, nd) => Number(x.toFixed(nd));
  // analysis/backtest.py summarize() ile aynı özet
  function backtest(bars, fwd, weights) {
    const s = scoreSeries(bars, weights), c = bars.close, sm = [];
    for (let i = 0; i + fwd < c.length; i++) if (isNum(s[i])) sm.push([s[i], c[i + fwd] / c[i] - 1]);
    if (sm.length < 30) return null;
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const rets = sm.map((x) => x[1]);
    const buckets = {};
    for (const lab of LABELS) {
      const g = sm.filter((x) => labelFor(x[0]) === lab).map((x) => x[1]);
      if (g.length) buckets[lab] = { n: g.length, mean: r1(100 * mean(g), 3), up: r1(100 * g.filter((v) => v > 0).length / g.length, 1) };
    }
    const sig = sm.filter((x) => Math.abs(x[0]) >= 15);
    const hit = sig.length ? sig.filter((x) => Math.sign(x[0]) === Math.sign(x[1])).length / sig.length : null;
    return {
      n: sm.length, base: { mean: r1(100 * mean(rets), 3), up: r1(100 * rets.filter((v) => v > 0).length / rets.length, 1) },
      buckets, hit: hit === null ? null : r1(100 * hit, 1), ic: r1(spearman(sm.map((x) => x[0]), rets), 3),
    };
  }

  function ranks(a) {  // ortalama sıra (pandas rank)
    const idx = a.map((v, i) => i).sort((x, y) => a[x] - a[y]);
    const out = new Array(a.length);
    for (let i = 0; i < idx.length;) {
      let j = i;
      while (j + 1 < idx.length && a[idx[j + 1]] === a[idx[i]]) j++;
      for (let k = i; k <= j; k++) out[idx[k]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return out;
  }
  function spearman(x, y) {
    const rx = ranks(x), ry = ranks(y), n = x.length;
    const mx = rx.reduce((a, b) => a + b, 0) / n, my = ry.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { sxy += (rx[i] - mx) * (ry[i] - my); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - my) ** 2; }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
  }

  // ---- Öğrenen model (analysis/model.py ile birebir aynı özellikler ve olasılık) ----
  const LOOKS = { "1h": [1, 6, 24, 72, 168, 500], "1d": [1, 5, 20, 60, 120, 250], "1wk": [1, 4, 13, 26, 52, 104] };
  const CLIP = 10;
  // pandas rolling(n, min_periods).std() (ddof=1): penceredeki NaN olmayan değerlerle
  function rollStd(x, n, mp) {
    const out = new Array(x.length).fill(NaN);
    for (let i = 0; i < x.length; i++) {
      let cnt = 0, sum = 0;
      for (let j = Math.max(0, i - n + 1); j <= i; j++) if (isNum(x[j])) { cnt++; sum += x[j]; }
      if (cnt < mp || cnt < 2) continue;
      const m = sum / cnt;
      let ss = 0;
      for (let j = Math.max(0, i - n + 1); j <= i; j++) if (isNum(x[j])) ss += (x[j] - m) ** 2;
      out[i] = Math.sqrt(ss / (cnt - 1));
    }
    return out;
  }
  function rollMax(x, n, mp) {
    const out = new Array(x.length).fill(NaN);
    for (let i = 0; i < x.length; i++) {
      let cnt = 0, m = -Infinity;
      for (let j = Math.max(0, i - n + 1); j <= i; j++) if (isNum(x[j])) { cnt++; if (x[j] > m) m = x[j]; }
      if (cnt >= mp) out[i] = m;
    }
    return out;
  }
  const fin = (v) => (isNum(v) && Number.isFinite(v) ? v : NaN);
  function rollMin(x, n, mp) {
    const out = new Array(x.length).fill(NaN);
    for (let i = 0; i < x.length; i++) {
      let cnt = 0, m = Infinity;
      for (let j = Math.max(0, i - n + 1); j <= i; j++) if (isNum(x[j])) { cnt++; if (x[j] < m) m = x[j]; }
      if (cnt >= mp) out[i] = m;
    }
    return out;
  }
  function rollMean(x, n, mp) {
    const out = new Array(x.length).fill(NaN);
    for (let i = 0; i < x.length; i++) {
      let cnt = 0, sum = 0;
      for (let j = Math.max(0, i - n + 1); j <= i; j++) if (isNum(x[j])) { cnt++; sum += x[j]; }
      if (cnt >= mp && cnt > 0) out[i] = sum / cnt;
    }
    return out;
  }
  // pandas rolling(n, min_periods=mp).skew(): düzeltilmiş örneklem çarpıklığı
  function rollSkew(x, n, mp) {
    const out = new Array(x.length).fill(NaN);
    for (let i = 0; i < x.length; i++) {
      const w = [];
      for (let j = Math.max(0, i - n + 1); j <= i; j++) if (isNum(x[j])) w.push(x[j]);
      const k = w.length;
      if (k < mp || k < 3) continue;
      const m = w.reduce((a, b) => a + b, 0) / k;
      let m2 = 0, m3 = 0;
      for (const v of w) { const d = v - m; m2 += d * d; m3 += d * d * d; }
      m2 /= k; m3 /= k;
      if (!(m2 > 0)) continue;
      out[i] = (Math.sqrt(k * (k - 1)) / (k - 2)) * m3 / Math.pow(m2, 1.5);
    }
    return out;
  }
  // pandas x.rolling(n, min_periods=mp).corr(y): iki seride de dolu olan çiftlerle Pearson korelasyonu
  function rollCorr(x, y, n, mp) {
    const out = new Array(x.length).fill(NaN);
    for (let i = 0; i < x.length; i++) {
      const a = [], b = [];
      for (let j = Math.max(0, i - n + 1); j <= i; j++) if (isNum(x[j]) && isNum(y[j])) { a.push(x[j]); b.push(y[j]); }
      const k = a.length;
      if (k < mp || k < 2) continue;
      const ma = a.reduce((s, v) => s + v, 0) / k, mb = b.reduce((s, v) => s + v, 0) / k;
      let sab = 0, saa = 0, sbb = 0;
      for (let q = 0; q < k; q++) { const da = a[q] - ma, db = b[q] - mb; sab += da * db; saa += da * da; sbb += db * db; }
      out[i] = fin(sab / Math.sqrt(saa * sbb));
    }
    return out;
  }
  // Ek değişkenler (analysis/extras.py): istatistiksel rejim — çarpıklık, otokorelasyon, trend verimliliği,
  // en büyük hareket, dipten uzaklık, oynaklığın oynaklığı. extras.stat_frame ile birebir aynı.
  const STAT_NAMES = ["s_skew", "s_ac1", "s_er", "s_max", "s_low", "s_vv"];
  function statFeatures(bars, interval) {
    const c = bars.close, looks = LOOKS[interval];
    const lr = c.map((v, i) => (i === 0 ? NaN : Math.log(v) - Math.log(c[i - 1])));
    const lr1 = lr.map((_, i) => (i === 0 ? NaN : lr[i - 1]));
    const vol = rollStd(lr, 20, 20);
    const sk = rollSkew(lr, 60, 40), ac = rollCorr(lr, lr1, 60, 40);
    const absr = lr.map((v) => (isNum(v) ? Math.abs(v) : NaN));
    const sabs = absr.map((_, i) => { if (i < 19) return NaN; let s = 0; for (let j = i - 19; j <= i; j++) { if (!isNum(absr[j])) return NaN; s += absr[j]; } return s; });
    const mx = rollMax(lr, 20, 20), mn = rollMin(c, looks[looks.length - 2], 20);
    const vsd = rollStd(vol, 60, 40), vmu = rollMean(vol, 60, 40);
    return {
      s_skew: sk.map((v) => (isNum(v) ? Math.max(-5, Math.min(5, v)) : NaN)),
      s_ac1: ac,
      s_er: c.map((v, i) => (i < 20 ? NaN : fin(Math.abs(Math.log(v / c[i - 20])) / sabs[i]))),
      s_max: mx.map((v, i) => fin(v / vol[i])),
      s_low: c.map((v, i) => fin(Math.log(v / mn[i]) / vol[i])),
      s_vv: vsd.map((v, i) => fin(v / vmu[i])),
    };
  }
  // Göreli sıra: v'nin piyasadaki sıralı momentum listesindeki yüzdelik yeri − 0.5 (extras.rank_in ile aynı)
  function rankIn(sorted, v) {
    if (!Array.isArray(sorted) || !sorted.length || !isNum(v) || !Number.isFinite(v)) return NaN;
    v = Number(v.toFixed(6));
    let lt = 0, eq = 0, n = sorted.length;
    for (const x of sorted) { if (x < v) lt++; else if (x === v) eq++; }
    if (eq === 0) { n += 1; eq = 1; }
    return (lt + (eq + 1) / 2) / n - 0.5;
  }
  function featureNames(interval) {
    return LOOKS[interval].map((k) => "mom_" + k).concat(["ema_20", "ema_50", "ema_200", "rsi14", "rsi2", "macd", "bb", "vol_ratio", "dd", "range", "score"]);
  }
  // Her özellik için tüm seri (satır = mum); yalnızca o muma kadarki veri kullanılır.
  function modelFeatures(bars, interval) {
    const c = bars.close, h = bars.high, l = bars.low, n = c.length, looks = LOOKS[interval];
    const lr = c.map((v, i) => (i === 0 ? NaN : Math.log(v) - Math.log(c[i - 1])));
    const vol = rollStd(lr, 20, 20), vol120 = rollStd(lr, 120, 60);
    const f = {};
    for (const k of looks) f["mom_" + k] = c.map((v, i) => (i < k ? NaN : fin(Math.log(v / c[i - k]) / (vol[i] * Math.sqrt(k)))));
    for (const m of [20, 50, 200]) { const e = ema(c, m); f["ema_" + m] = c.map((v, i) => fin(Math.log(v / e[i]) / vol[i])); }
    const r14 = rsi(c, 14), r2 = rsi(c, 2);
    f.rsi14 = r14.map((v) => fin((v - 50) / 50));
    f.rsi2 = r2.map((v) => fin((v - 50) / 50));
    const hist = macd(c).hist;
    f.macd = c.map((v, i) => fin(hist[i] / (v * vol[i])));
    const bb = bollinger(c);
    f.bb = c.map((v, i) => { const x = (v - bb.lo[i]) / (bb.up[i] - bb.lo[i]); return isNum(x) && Number.isFinite(x) ? Math.max(-1, Math.min(2, x)) : NaN; });
    f.vol_ratio = vol.map((v, i) => fin(Math.log(v / vol120[i])));
    const mx = rollMax(c, looks[looks.length - 2], 20);
    f.dd = c.map((v, i) => fin(Math.log(v / mx[i]) / vol[i]));
    f.range = c.map((v, i) => fin(Math.log(h[i] / l[i]) / vol[i]));
    const sc = scoreSeries(bars);
    f.score = sc.map((v) => (isNum(v) ? v / 100 : NaN));
    return featureNames(interval).map((name) => f[name]);
  }
  // Model grubu = piyasa (analysis/markets.py market_of ile aynı): her piyasa kendi formülüyle eğitilir
  function groupOf(symbol) {
    const s = String(symbol).toUpperCase();
    if (/-USD$|USDT$/.test(s)) return "crypto";
    if (/=X$/.test(s)) return "fx";
    if (/=F$/.test(s)) return "commodity";
    if (/\.IS$/.test(s)) return "bist";
    return "us";
  }
  // Piyasa bağlamı (öncü momentumu, son şok, kur...) model.json "context" alanından; analysis/model.py context_row ile aynı
  const CTX_NAMES = { crypto: ["lead"], us: ["lead"], bist: ["lead", "try", "glob"], commodity: ["usd", "risk"], fx: ["usd", "risk"] };
  function contextNames(market) {
    const out = [];
    for (const n of CTX_NAMES[market] || []) {
      out.push(n + "_mom", n + "_mom_s");
      if (n === "lead") out.push("lead_shock", "rel");
      if (n === "glob") out.push("glob_r1");
    }
    return out;
  }
  function modelProb(params, x) {
    let z = params.b, seen = 0;
    x.forEach((v, i) => {
      if (!isNum(v)) return;
      seen++;
      z += params.coef[i] * (Math.max(-CLIP, Math.min(CLIP, v)) - params.mean[i]) / params.std[i];
    });
    if (seen < params.coef.length / 2) return null;
    return 1 / (1 + Math.exp(-z));
  }
  function modelDecide(hm, group, p) {
    const g = hm.groups[group] || hm.groups.all;
    if (p == null || !g) return { signal: "wait", p: null };
    const out = { p: Number(p.toFixed(4)), signal: "wait", group: hm.groups[group] ? group : "all" };
    let side;
    if (g.qhi != null && g.qlo != null) {
      // göreli kural: olasılık modelin son dönemdeki tahminlerinin üst/alt diliminde mi (research/train.py)
      side = p >= g.qhi ? "long" : p <= g.qlo ? "short" : null;
      out.mid = Number(((g.qlo + g.qhi) / 2).toFixed(4));
    } else {
      const th = g.t != null ? g.t : hm.t;  // grup kendi eşiğini taşıyabilir
      side = p >= 0.5 + th ? "long" : p <= 0.5 - th ? "short" : null;
    }
    if (side) {
      const st = g.stats[side];
      Object.assign(out, { hit: st.hit, base: st.base, n: st.n });
      if (st.ok) out.signal = side; else out.unreliable = side;
    }
    return out;
  }
  let MODEL = null;
  const setModel = (m) => { MODEL = m && m.horizons ? m : null; };
  // Borsa İstanbul (.IS): model USD fiyatla çalışır (analysis/model.py to_usd ile aynı). Her mum, o mumun
  // zamanında bilinen son USD/TRY kapanışına bölünür; kurdan önceki mumlar atılır.
  const needsUsd = (symbol) => /\.IS$/i.test(String(symbol));
  function toUsd(bars, fx) {
    if (!bars || !fx || !fx.times || !fx.times.length) return null;
    const out = { dates: [], times: [], high: [], low: [], close: [] };
    let j = -1;
    bars.times.forEach((t, i) => {
      while (j + 1 < fx.times.length && fx.times[j + 1] <= t) j++;
      if (j < 0) return;
      const r = fx.close[j];
      out.dates.push(bars.dates[i]); out.times.push(t);
      out.high.push(bars.high[i] / r); out.low.push(bars.low[i] / r); out.close.push(bars.close[i] / r);
    });
    return out;
  }
  function modelApply(horizon, symbol, bars, fx) {
    if (!MODEL || !MODEL.horizons[horizon]) return null;
    const hm = MODEL.horizons[horizon], g = groupOf(symbol);
    const grp = hm.groups[g] || hm.groups.all;
    if (!grp) return null;
    const usd = needsUsd(symbol);
    if (usd) { bars = toUsd(bars, fx); if (!bars || bars.close.length < 30) return null; }
    const cols = modelFeatures(bars, hm.interval), last = bars.close.length - 1;
    const row = {};
    featureNames(hm.interval).forEach((n, i) => { row[n] = cols[i][last]; });
    const ctx = (MODEL.context && MODEL.context[horizon] && MODEL.context[horizon][g]) || {};
    if (hm.groups[g] && grp.market) {
      for (const n of contextNames(g)) if (n !== "rel") row[n] = isNum(ctx[n]) ? ctx[n] : NaN;
      const own = row["mom_" + LOOKS[hm.interval][2]];
      row.rel = isNum(own) && !Number.isNaN(own) && isNum(row.lead_mom) && !Number.isNaN(row.lead_mom) ? own - row.lead_mom : NaN;
    }
    // Ek değişkenler (analysis/model.py extra_row ile aynı): istatistiksel rejim kendi mumlarından,
    // piyasa genişliği ve göreli sıra model.json bağlamından (run.py)
    const ext = (hm.groups[g] && grp.ext) || [];
    if (ext.includes("stat")) { const st = statFeatures(bars, hm.interval); for (const k of STAT_NAMES) row[k] = st[k][last]; }
    if (ext.includes("brd")) for (const k of ["b_pos", "b_mean", "b_disp"]) row[k] = isNum(ctx[k]) ? ctx[k] : NaN;
    if (ext.includes("xs")) {
      const lk = LOOKS[hm.interval];
      row.x_rank = rankIn(ctx.xs, row["mom_" + lk[2]]);
      row.x_rankl = rankIn(ctx.xsl, row["mom_" + lk[4]]);
    }
    const names = grp.feats || featureNames(hm.interval);
    const out = modelDecide(hm, g, modelProb(grp.params, names.map((n) => (n in row ? row[n] : NaN))));
    if (usd) out.usd = true;
    return out;
  }

  // ---- Canlı veri: coin için Binance, hisse/endeks için Yahoo (Cloudflare köprüsü üzerinden) ----
  // [anahtar, Binance aralığı, Yahoo aralığı, backtest ileri bakış (mum)] — config.py HORIZONS ile aynı
  const HORIZONS = [["kisa", "1h", "1h", 24], ["orta", "1d", "1d", 20], ["uzun", "1w", "1wk", 12]];
  const GROUPS = { CRYPTOCURRENCY: "crypto", EQUITY: "stock", ETF: "etf", INDEX: "index", FUTURE: "commodity", CURRENCY: "fx", MUTUALFUND: "fund" };
  const notFound = (msg = "not_found") => Object.assign(new Error(msg), { notFound: true });
  const HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];

  async function klines(pair, interval) {
    let lastErr;
    for (const host of HOSTS) {
      try {
        const r = await fetch(`${host}/api/v3/klines?symbol=${pair}&interval=${interval}&limit=1000`);
        if (r.status === 400) throw notFound();
        if (!r.ok) throw new Error("HTTP " + r.status);
        const rows = await r.json();
        // Son mum henüz kapanmamış olabilir; Yahoo da açık mumu döndürdüğü için aynen tutuyoruz.
        return {
          dates: rows.map((k) => new Date(k[0]).toISOString().slice(0, 10)),
          times: rows.map((k) => k[0]),
          high: rows.map((k) => +k[2]), low: rows.map((k) => +k[3]), close: rows.map((k) => +k[4]),
        };
      } catch (e) {
        if (e.notFound) throw e;
        lastErr = e;
      }
    }
    throw lastErr;
  }

  // "sol", "SOL-USD", "solusdt" -> { base: "SOL", pair: "SOLUSDT" }
  function cryptoPair(input) {
    const s = String(input).trim().toUpperCase().replace(/[\s/]/g, "");
    const base = s.replace(/-?(USDT|USDC|USD)$/, "");
    if (!/^[A-Z0-9]{2,15}$/.test(base)) return null;
    return { base, pair: base + "USDT" };
  }

  // results: her vade için {bars} veya {error}. Günlük veri şart (fiyat ve grafik ondan).
  function buildAsset(base, results) {
    const { fx: _fx, ...baseInfo } = base;  // kur mumları yalnız model içindir, varlığa yazılmaz
    const daily = results[1];
    if (daily.error) throw daily.error;
    const horizons = {};
    HORIZONS.forEach(([key, , , fwd], i) => {
      const r = results[i];
      try {
        if (r.error) throw r.error;
        const w = combosFor(base.symbol, key);
        const a = analyze(r.bars, w);
        a.backtest = backtest(r.bars, fwd, w);
        const fx = base.fx && base.fx[i] && base.fx[i].bars;
        const m = modelApply(key, base.symbol, r.bars, fx);
        if (m) a.model = m;
        a.bars = r.bars.close.length;
        horizons[key] = a;
      } catch (e) { horizons[key] = { error: e.message }; }
    });
    const d = daily.bars, c = d.close, n = 250, nd = last(c) >= 1 ? 2 : 8;
    const e50 = ema(c, 50), e200 = ema(c, 200);
    const cut = (a) => a.slice(-n).map((v) => num(v, nd));
    const hourly = results[0].bars || null;
    return {
      ...baseInfo, live: true,
      price: num(last(c), nd),
      change_pct: num(100 * (last(c) / last(c, 2) - 1)),
      horizons,
      hourly: hourly && hourly.times ? { times: hourly.times, close: hourly.close } : null,
      chart: { dates: d.dates.slice(-n), close: cut(c), ema50: cut(e50), ema200: cut(e200) },
    };
  }

  const settle = (p) => p.then((bars) => ({ bars }), (error) => ({ error }));

  async function analyzeCrypto(input) {
    const p = cryptoPair(input);
    if (!p) throw notFound("invalid_symbol");
    const results = await Promise.all(HORIZONS.map(([, iv]) => settle(klines(p.pair, iv))));
    return buildAsset({ symbol: p.pair, name: p.base + " / USDT", group: "crypto", source: "binance" }, results);
  }

  // Yahoo chart yanıtını mum verisine çevirir. yfinance'in auto_adjust=True davranışıyla aynı:
  // O/Y/D değerleri (düzeltilmiş kapanış / kapanış) oranıyla çarpılır, eksik satırlar atılır.
  function parseYahoo(json) {
    const res = json && json.chart && json.chart.result && json.chart.result[0];
    if (!res || !res.timestamp) throw notFound();
    const q = res.indicators.quote[0];
    const adj = res.indicators.adjclose && res.indicators.adjclose[0] && res.indicators.adjclose[0].adjclose;
    const off = (res.meta && res.meta.gmtoffset) || 0;
    const out = { dates: [], times: [], high: [], low: [], close: [], meta: res.meta || {} };
    res.timestamp.forEach((t, i) => {
      let h = q.high[i], l = q.low[i], c = q.close[i];
      const o = q.open[i];
      // Boş (null) değerler çarpımda 0'a dönüşmesin diye ham değerler önce kontrol edilir.
      if (![o, h, l, c].every(isNum) || (adj && !isNum(adj[i]))) return;
      if (adj) {
        const ratio = adj[i] / c;
        h *= ratio; l *= ratio; c = adj[i];
      }
      out.dates.push(new Date((t + off) * 1000).toISOString().slice(0, 10));
      out.times.push(t * 1000);
      out.high.push(h); out.low.push(l); out.close.push(c);
    });
    return out;
  }

  let bridge = (root && root.PIYASA_KOPRU) || "";
  const setBridge = (url) => { bridge = String(url || "").replace(/\/$/, ""); };
  const hasBridge = () => !!bridge;

  async function yahooBars(symbol, interval) {
    const r = await fetch(`${bridge}/chart?symbol=${encodeURIComponent(symbol)}&interval=${interval}`);
    if (r.status === 404 || r.status === 400) throw notFound();
    if (!r.ok) throw new Error("bridge_error " + r.status);
    return parseYahoo(await r.json());
  }

  // Canlı fiyat: köprünün saatlik verisinin meta bilgisindeki son fiyat (köprü bunu 2 dk önbellekte tutar)
  async function quote(symbol) {
    if (!bridge) throw new Error("no_bridge");
    const r = await fetch(`${bridge}/chart?symbol=${encodeURIComponent(symbol)}&interval=1h`);
    if (!r.ok) throw new Error("bridge_error " + r.status);
    const j = await r.json();
    const m = j && j.chart && j.chart.result && j.chart.result[0] && j.chart.result[0].meta;
    return m && isNum(m.regularMarketPrice) ? m.regularMarketPrice : null;
  }

  async function analyzeStock(input) {
    if (!bridge) throw new Error("no_bridge");
    const symbol = String(input).trim().toUpperCase();
    const usd = needsUsd(symbol);
    const [results, fx] = await Promise.all([
      Promise.all(HORIZONS.map(([, , iv]) => settle(yahooBars(symbol, iv)))),
      usd ? Promise.all(HORIZONS.map(([, , iv]) => settle(yahooBars("TRY=X", iv)))) : null,
    ]);
    const daily = results[1];
    const meta = (daily.bars && daily.bars.meta) || {};
    return buildAsset(
      { symbol, name: meta.shortName || meta.longName || symbol, group: GROUPS[meta.instrumentType] || "stock", currency: meta.currency || "", source: "yahoo", fx },
      results,
    );
  }

  // ---------------------------------------------------------------- grafik verisi (mum: açılış/yüksek/düşük/kapanış)
  // Varlık sayfasındaki grafik için seçilen zaman aralığına göre mum verisi.
  // [süre (ms), Binance mum aralığı, köprü (Yahoo) aralığı]
  const DAY = 864e5;
  const OHLC_RANGES = { "1d": [DAY, "15m", "1h"], "1w": [7 * DAY, "1h", "1h"], "1m": [30 * DAY, "4h", "1h"],
    "3m": [92 * DAY, "1d", "1d"], "1y": [366 * DAY, "1d", "1d"], "5y": [5 * 366 * DAY, "1w", "1wk"] };
  const BN_MS = { "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": DAY, "1w": 7 * DAY };
  async function ohlcBinance(pair, iv, limit) {
    let lastErr;
    for (const host of HOSTS) {
      try {
        const r = await fetch(`${host}/api/v3/klines?symbol=${pair}&interval=${iv}&limit=${limit}`);
        if (r.status === 400) throw notFound();
        if (!r.ok) throw new Error("HTTP " + r.status);
        const rows = await r.json();
        if (!rows.length) throw notFound();
        return { t: rows.map((k) => k[0]), o: rows.map((k) => +k[1]), h: rows.map((k) => +k[2]), l: rows.map((k) => +k[3]), c: rows.map((k) => +k[4]), v: rows.map((k) => +k[5]) };
      } catch (e) { if (e.notFound) throw e; lastErr = e; }
    }
    throw lastErr;
  }
  // Yahoo yanıtı → mum verisi (düzeltilmiş kapanış oranı açılış/yüksek/düşüğe de uygulanır)
  function parseOHLC(json) {
    const res = json && json.chart && json.chart.result && json.chart.result[0];
    if (!res || !res.timestamp) throw notFound();
    const q = res.indicators.quote[0];
    const adj = res.indicators.adjclose && res.indicators.adjclose[0] && res.indicators.adjclose[0].adjclose;
    const out = { t: [], o: [], h: [], l: [], c: [], v: [] };
    res.timestamp.forEach((ts, i) => {
      const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
      if (![o, h, l, c].every(isNum)) return;
      const k = adj && isNum(adj[i]) ? adj[i] / c : 1;
      out.t.push(ts * 1000); out.o.push(o * k); out.h.push(h * k); out.l.push(l * k); out.c.push(c * k);
      out.v.push(q.volume && isNum(q.volume[i]) ? q.volume[i] : 0);
    });
    if (!out.t.length) throw notFound();
    return out;
  }
  async function ohlc(symbol, range) {
    const spec = OHLC_RANGES[range];
    if (!spec) throw new Error("bad_range");
    const [span, bi, yi] = spec;
    let bars = null, intraday;
    const p = /-USD$/.test(symbol) ? cryptoPair(symbol.replace(/\d+-USD$/, "-USD")) : null;
    if (p) {
      try {
        bars = await ohlcBinance(p.pair, bi, Math.min(1000, Math.ceil(span / BN_MS[bi]) + 200));
        intraday = BN_MS[bi] < DAY;
      } catch (e) { bars = null; }
    }
    if (!bars) {
      if (!bridge) throw new Error("no_bridge");
      const r = await fetch(`${bridge}/chart?symbol=${encodeURIComponent(symbol)}&interval=${yi}`);
      if (!r.ok) throw new Error("bridge_error " + r.status);
      bars = parseOHLC(await r.json());
      intraday = yi === "1h";
    }
    // Ortalamalar tüm geçmiş üzerinden hesaplanır, sonra seçilen süre kesilir
    const e50 = ema(bars.c, 50), e200 = ema(bars.c, 200), ind = indicators(bars.c);
    const end = bars.t[bars.t.length - 1];
    let from = bars.t.findIndex((x) => x > end - span);
    if (from < 0) from = 0;
    from = Math.min(from, Math.max(0, bars.t.length - 2));
    const cut = (a) => a.slice(from);
    const fix = (a) => cut(a).map((v) => (isNum(v) ? v : null));
    const indCut = {}; for (const k in ind) indCut[k] = fix(ind[k]);
    return { t: cut(bars.t), o: cut(bars.o), h: cut(bars.h), l: cut(bars.l), c: cut(bars.c), v: bars.v ? cut(bars.v) : null, ema50: fix(e50), ema200: fix(e200), ...indCut, intraday, range };
  }

  // Grafik göstergeleri: Bollinger (20, 2), RSI (14), MACD (12, 26, 9)
  function indicators(c) {
    const bb = bollinger(c), m = macd(c);
    return { bbU: bb.up, bbM: bb.mid, bbL: bb.lo, rsi: rsi(c), macd: m.line, macdSig: m.signal, macdHist: m.hist };
  }
  // Mum aralığına göre veri: her mum seçilen süreyi temsil eder (15dk, 1sa, 4sa, 1G, 1H)
  const IV_MS = { "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": DAY, "1w": 7 * DAY };
  // Saatlik mumları gün içinde 4'erli gruplar (köprüde 4 saatlik aralık yok)
  function group4h(b) {
    const out = { t: [], o: [], h: [], l: [], c: [], v: [] };
    let day = null, k = 0;
    for (let i = 0; i < b.t.length; i++) {
      const d = new Date(b.t[i]).toISOString().slice(0, 10);
      if (d !== day || k === 4) { day = d; k = 0; out.t.push(b.t[i]); out.o.push(b.o[i]); out.h.push(b.h[i]); out.l.push(b.l[i]); out.c.push(b.c[i]); out.v.push(b.v ? b.v[i] : 0); }
      else { const j = out.t.length - 1; out.h[j] = Math.max(out.h[j], b.h[i]); out.l[j] = Math.min(out.l[j], b.l[i]); out.c[j] = b.c[i]; out.v[j] += b.v ? b.v[i] : 0; }
      k++;
    }
    return out;
  }
  async function candles(symbol, iv) {
    if (!IV_MS[iv]) throw new Error("bad_interval");
    let bars = null, src = "yahoo";
    const p = /-USD$/.test(symbol) ? cryptoPair(symbol.replace(/\d+-USD$/, "-USD")) : null;
    if (p) { try { bars = await ohlcBinance(p.pair, iv, 1000); src = "binance"; } catch (e) { bars = null; } }
    if (!bars) {
      if (iv === "15m") throw new Error("unsupported");
      if (!bridge) throw new Error("no_bridge");
      const yi = { "1h": "1h", "4h": "1h", "1d": "1d", "1w": "1wk" }[iv];
      const r = await fetch(`${bridge}/chart?symbol=${encodeURIComponent(symbol)}&interval=${yi}`);
      if (!r.ok) throw new Error("bridge_error " + r.status);
      bars = parseOHLC(await r.json());
      if (iv === "4h") bars = group4h(bars);
    }
    const fix = (a) => a.map((v) => (isNum(v) ? v : null));
    const ind = indicators(bars.c); for (const k in ind) ind[k] = fix(ind[k]);
    return { ...bars, ema50: fix(ema(bars.c, 50)), ema200: fix(ema(bars.c, 200)), ...ind, iv, ms: IV_MS[iv], src, intraday: IV_MS[iv] < DAY };
  }

  const api = { ewm, ema, rsi, macd, bollinger, atr, analyze, scoreSeries, components, COMPONENTS, setCombos, combosFor, horizonView, assetView, backtest, labelFor, LABELS,
    modelFeatures, statFeatures, rankIn, modelProb, modelDecide, modelApply, setModel, groupOf, toUsd, needsUsd, featureNames, pyRound, cryptoPair, analyzeCrypto, analyzeStock, parseYahoo, setBridge, hasBridge, quote, ohlc, parseOHLC, OHLC_RANGES, candles, group4h, indicators };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Analiz = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
