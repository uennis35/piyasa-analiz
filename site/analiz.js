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

  // bars: { high: [], low: [], close: [] } eskiden yeniye
  function analyze(bars) {
    const c = bars.close, h = bars.high, l = bars.low;
    if (c.length < MIN_BARS) throw new Error(`insufficient:${c.length}`);
    const price = last(c);
    const e20 = last(ema(c, 20)), e50 = last(ema(c, 50)), e200 = last(ema(c, 200));
    const r = last(rsi(c));
    const hist = macd(c).hist;
    const bb = bollinger(c);
    const lo = last(bb.lo), up = last(bb.up);
    const a = last(atr(h, l, c));
    const reasons = [], parts = {};
    const nd = price >= 1 ? 2 : 8; // küçük fiyatlı coinler (ör. PEPE) 0,00 görünmesin

    const t = [Math.sign(price - e50), Math.sign(e20 - e50)];
    if (isNum(e200)) t.push(Math.sign(price - e200));
    parts.trend = t.reduce((s, v) => s + v, 0) / t.length;
    reasons.push({ k: price > e50 ? "p_above_ema50" : "p_below_ema50" });
    reasons.push({ k: e20 > e50 ? "ema20_above_ema50" : "ema20_below_ema50" });
    if (isNum(e200)) reasons.push({ k: price > e200 ? "p_above_ema200" : "p_below_ema200" });

    const hn = last(hist), hp = last(hist, 4);
    parts.macd = (hn > 0 ? 0.6 : -0.6) + (hn > hp ? 0.4 : -0.4);
    reasons.push({ k: (hn > 0 ? "macd_pos_" : "macd_neg_") + (hn > hp ? "up" : "down") });

    let s = (r - 50) / 25;
    const rv = { rsi: pyRound(r) };
    if (r >= 75) { s -= 0.6; reasons.push({ k: "rsi_overbought", v: rv }); }
    else if (r <= 25) { s += 0.6; reasons.push({ k: "rsi_oversold", v: rv }); }
    else reasons.push({ k: r > 55 ? "rsi_bull" : r < 45 ? "rsi_bear" : "rsi_neutral", v: rv });
    parts.rsi = clip(s);

    const roc = price / last(c, 21) - 1;
    const atrPct = a / price;
    parts.momentum = atrPct > 0 ? clip(roc / (4 * atrPct)) : 0;

    const pctB = up > lo ? (price - lo) / (up - lo) : 0.5;
    parts.bollinger = pctB > 1 ? -1 : pctB < 0 ? 1 : 0;
    if (pctB > 1) reasons.push({ k: "bb_above" });
    else if (pctB < 0) reasons.push({ k: "bb_below" });

    const score = pyRound(100 * Object.keys(WEIGHTS).reduce((acc, k) => acc + WEIGHTS[k] * parts[k], 0));
    const comps = {};
    for (const k in parts) comps[k] = num(parts[k]);
    return {
      score, label: labelFor(score), reasons, components: comps,
      indicators: {
        rsi: num(r, 1), macd_hist: num(hn, 4), ema20: num(e20, nd), ema50: num(e50, nd), ema200: num(e200, nd),
        atr_pct: num(100 * atrPct), roc20_pct: num(100 * roc),
      },
      levels: { support: num(Math.min(...l.slice(-20)), nd), resistance: num(Math.max(...h.slice(-20)), nd) },
    };
  }

  // Her mumun skoru (analysis/signals.py score_series ile aynı). İlk MIN_BARS-1 mum NaN.
  function scoreSeries(bars) {
    const c = bars.close, h = bars.high, l = bars.low, n = c.length;
    const e20 = ema(c, 20), e50 = ema(c, 50), e200 = ema(c, 200), r = rsi(c), hist = macd(c).hist;
    const bb = bollinger(c), a = atr(h, l, c);
    const out = new Array(n).fill(NaN);
    for (let i = MIN_BARS - 1; i < n; i++) {
      const t = [Math.sign(c[i] - e50[i]), Math.sign(e20[i] - e50[i])];
      if (isNum(e200[i])) t.push(Math.sign(c[i] - e200[i]));
      const trend = t.reduce((x, y) => x + y, 0) / t.length;
      const hp = hist[i - 3];
      const m = (hist[i] > 0 ? 0.6 : -0.6) + (hist[i] > hp ? 0.4 : -0.4);
      const rs = clip((r[i] - 50) / 25 - (r[i] >= 75 ? 0.6 : 0) + (r[i] <= 25 ? 0.6 : 0));
      const ap = a[i] / c[i];
      const mom = ap > 0 ? clip((c[i] / c[i - 20] - 1) / (4 * ap)) : 0;
      const pb = bb.up[i] > bb.lo[i] ? (c[i] - bb.lo[i]) / (bb.up[i] - bb.lo[i]) : 0.5;
      const bo = pb > 1 ? -1 : pb < 0 ? 1 : 0;
      const raw = 100 * (WEIGHTS.trend * trend + WEIGHTS.macd * m + WEIGHTS.rsi * rs + WEIGHTS.momentum * mom + WEIGHTS.bollinger * bo);
      out[i] = pyRound(raw);
    }
    return out;
  }

  const r1 = (x, nd) => Number(x.toFixed(nd));
  // analysis/backtest.py summarize() ile aynı özet
  function backtest(bars, fwd) {
    const s = scoreSeries(bars), c = bars.close, sm = [];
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
  function groupOf(symbol) {
    const s = String(symbol).toUpperCase();
    if (/-USD$|USDT$/.test(s)) return "crypto";
    if (/=X$/.test(s)) return "fx";
    if (/=F$/.test(s)) return "commodity";
    if (s.startsWith("^") || s === "XU100.IS") return "index";
    return "stock";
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
    const side = p >= 0.5 + hm.t ? "long" : p <= 0.5 - hm.t ? "short" : null;
    if (side) {
      const st = g.stats[side];
      Object.assign(out, { hit: st.hit, base: st.base, n: st.n });
      if (st.ok) out.signal = side; else out.unreliable = side;
    }
    return out;
  }
  let MODEL = null;
  const setModel = (m) => { MODEL = m && m.horizons ? m : null; };
  function modelApply(horizon, symbol, bars) {
    if (!MODEL || !MODEL.horizons[horizon]) return null;
    const hm = MODEL.horizons[horizon], g = groupOf(symbol);
    const grp = hm.groups[g] || hm.groups.all;
    if (!grp) return null;
    const cols = modelFeatures(bars, hm.interval), last = bars.close.length - 1;
    return modelDecide(hm, g, modelProb(grp.params, cols.map((col) => col[last])));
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
    const daily = results[1];
    if (daily.error) throw daily.error;
    const horizons = {};
    HORIZONS.forEach(([key, , , fwd], i) => {
      const r = results[i];
      try {
        if (r.error) throw r.error;
        const a = analyze(r.bars);
        a.backtest = backtest(r.bars, fwd);
        const m = modelApply(key, base.symbol, r.bars);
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
      ...base, live: true,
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
    const results = await Promise.all(HORIZONS.map(([, , iv]) => settle(yahooBars(symbol, iv))));
    const daily = results[1];
    const meta = (daily.bars && daily.bars.meta) || {};
    return buildAsset(
      { symbol, name: meta.shortName || meta.longName || symbol, group: GROUPS[meta.instrumentType] || "stock", currency: meta.currency || "", source: "yahoo" },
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
        return { t: rows.map((k) => k[0]), o: rows.map((k) => +k[1]), h: rows.map((k) => +k[2]), l: rows.map((k) => +k[3]), c: rows.map((k) => +k[4]) };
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
    const out = { t: [], o: [], h: [], l: [], c: [] };
    res.timestamp.forEach((ts, i) => {
      const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
      if (![o, h, l, c].every(isNum)) return;
      const k = adj && isNum(adj[i]) ? adj[i] / c : 1;
      out.t.push(ts * 1000); out.o.push(o * k); out.h.push(h * k); out.l.push(l * k); out.c.push(c * k);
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
    const e50 = ema(bars.c, 50), e200 = ema(bars.c, 200);
    const end = bars.t[bars.t.length - 1];
    let from = bars.t.findIndex((x) => x > end - span);
    if (from < 0) from = 0;
    from = Math.min(from, Math.max(0, bars.t.length - 2));
    const cut = (a) => a.slice(from);
    const fix = (a) => cut(a).map((v) => (isNum(v) ? v : null));
    return { t: cut(bars.t), o: cut(bars.o), h: cut(bars.h), l: cut(bars.l), c: cut(bars.c), ema50: fix(e50), ema200: fix(e200), intraday, range };
  }

  // Mum aralığına göre veri: her mum seçilen süreyi temsil eder (15dk, 1sa, 4sa, 1G, 1H)
  const IV_MS = { "15m": 9e5, "1h": 36e5, "4h": 144e5, "1d": DAY, "1w": 7 * DAY };
  // Saatlik mumları gün içinde 4'erli gruplar (köprüde 4 saatlik aralık yok)
  function group4h(b) {
    const out = { t: [], o: [], h: [], l: [], c: [] };
    let day = null, k = 0;
    for (let i = 0; i < b.t.length; i++) {
      const d = new Date(b.t[i]).toISOString().slice(0, 10);
      if (d !== day || k === 4) { day = d; k = 0; out.t.push(b.t[i]); out.o.push(b.o[i]); out.h.push(b.h[i]); out.l.push(b.l[i]); out.c.push(b.c[i]); }
      else { const j = out.t.length - 1; out.h[j] = Math.max(out.h[j], b.h[i]); out.l[j] = Math.min(out.l[j], b.l[i]); out.c[j] = b.c[i]; }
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
    return { ...bars, ema50: fix(ema(bars.c, 50)), ema200: fix(ema(bars.c, 200)), iv, ms: IV_MS[iv], src, intraday: IV_MS[iv] < DAY };
  }

  const api = { ewm, ema, rsi, macd, bollinger, atr, analyze, scoreSeries, backtest, labelFor, LABELS,
    modelFeatures, modelProb, modelDecide, modelApply, setModel, groupOf, featureNames, pyRound, cryptoPair, analyzeCrypto, analyzeStock, parseYahoo, setBridge, hasBridge, quote, ohlc, parseOHLC, OHLC_RANGES, candles, group4h };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Analiz = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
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

  // bars: { high: [], low: [], close: [] } eskiden yeniye
  function analyze(bars) {
    const c = bars.close, h = bars.high, l = bars.low;
    if (c.length < MIN_BARS) throw new Error(`insufficient:${c.length}`);
    const price = last(c);
    const e20 = last(ema(c, 20)), e50 = last(ema(c, 50)), e200 = last(ema(c, 200));
    const r = last(rsi(c));
    const hist = macd(c).hist;
    const bb = bollinger(c);
    const lo = last(bb.lo), up = last(bb.up);
    const a = last(atr(h, l, c));
    const reasons = [], parts = {};
    const nd = price >= 1 ? 2 : 8; // küçük fiyatlı coinler (ör. PEPE) 0,00 görünmesin

    const t = [Math.sign(price - e50), Math.sign(e20 - e50)];
    if (isNum(e200)) t.push(Math.sign(price - e200));
    parts.trend = t.reduce((s, v) => s + v, 0) / t.length;
    reasons.push({ k: price > e50 ? "p_above_ema50" : "p_below_ema50" });
    reasons.push({ k: e20 > e50 ? "ema20_above_ema50" : "ema20_below_ema50" });
    if (isNum(e200)) reasons.push({ k: price > e200 ? "p_above_ema200" : "p_below_ema200" });

    const hn = last(hist), hp = last(hist, 4);
    parts.macd = (hn > 0 ? 0.6 : -0.6) + (hn > hp ? 0.4 : -0.4);
    reasons.push({ k: (hn > 0 ? "macd_pos_" : "macd_neg_") + (hn > hp ? "up" : "down") });

    let s = (r - 50) / 25;
    const rv = { rsi: pyRound(r) };
    if (r >= 75) { s -= 0.6; reasons.push({ k: "rsi_overbought", v: rv }); }
    else if (r <= 25) { s += 0.6; reasons.push({ k: "rsi_oversold", v: rv }); }
    else reasons.push({ k: r > 55 ? "rsi_bull" : r < 45 ? "rsi_bear" : "rsi_neutral", v: rv });
    parts.rsi = clip(s);

    const roc = price / last(c, 21) - 1;
    const atrPct = a / price;
    parts.momentum = atrPct > 0 ? clip(roc / (4 * atrPct)) : 0;

    const pctB = up > lo ? (price - lo) / (up - lo) : 0.5;
    parts.bollinger = pctB > 1 ? -1 : pctB < 0 ? 1 : 0;
    if (pctB > 1) reasons.push({ k: "bb_above" });
    else if (pctB < 0) reasons.push({ k: "bb_below" });

    const score = pyRound(100 * Object.keys(WEIGHTS).reduce((acc, k) => acc + WEIGHTS[k] * parts[k], 0));
    const comps = {};
    for (const k in parts) comps[k] = num(parts[k]);
    return {
      score, label: labelFor(score), reasons, components: comps,
      indicators: {
        rsi: num(r, 1), macd_hist: num(hn, 4), ema20: num(e20, nd), ema50: num(e50, nd), ema200: num(e200, nd),
        atr_pct: num(100 * atrPct), roc20_pct: num(100 * roc),
      },
      levels: { support: num(Math.min(...l.slice(-20)), nd), resistance: num(Math.max(...h.slice(-20)), nd) },
    };
  }

  // Her mumun skoru (analysis/signals.py score_series ile aynı). İlk MIN_BARS-1 mum NaN.
  function scoreSeries(bars) {
    const c = bars.close, h = bars.high, l = bars.low, n = c.length;
    const e20 = ema(c, 20), e50 = ema(c, 50), e200 = ema(c, 200), r = rsi(c), hist = macd(c).hist;
    const bb = bollinger(c), a = atr(h, l, c);
    const out = new Array(n).fill(NaN);
    for (let i = MIN_BARS - 1; i < n; i++) {
      const t = [Math.sign(c[i] - e50[i]), Math.sign(e20[i] - e50[i])];
      if (isNum(e200[i])) t.push(Math.sign(c[i] - e200[i]));
      const trend = t.reduce((x, y) => x + y, 0) / t.length;
      const hp = hist[i - 3];
      const m = (hist[i] > 0 ? 0.6 : -0.6) + (hist[i] > hp ? 0.4 : -0.4);
      const rs = clip((r[i] - 50) / 25 - (r[i] >= 75 ? 0.6 : 0) + (r[i] <= 25 ? 0.6 : 0));
      const ap = a[i] / c[i];
      const mom = ap > 0 ? clip((c[i] / c[i - 20] - 1) / (4 * ap)) : 0;
      const pb = bb.up[i] > bb.lo[i] ? (c[i] - bb.lo[i]) / (bb.up[i] - bb.lo[i]) : 0.5;
      const bo = pb > 1 ? -1 : pb < 0 ? 1 : 0;
      const raw = 100 * (WEIGHTS.trend * trend + WEIGHTS.macd * m + WEIGHTS.rsi * rs + WEIGHTS.momentum * mom + WEIGHTS.bollinger * bo);
      out[i] = pyRound(raw);
    }
    return out;
  }

  const r1 = (x, nd) => Number(x.toFixed(nd));
  // analysis/backtest.py summarize() ile aynı özet
  function backtest(bars, fwd) {
    const s = scoreSeries(bars), c = bars.close, sm = [];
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
  function groupOf(symbol) {
    const s = String(symbol).toUpperCase();
    if (/-USD$|USDT$/.test(s)) return "crypto";
    if (/=X$/.test(s)) return "fx";
    if (/=F$/.test(s)) return "commodity";
    if (s.startsWith("^") || s === "XU100.IS") return "index";
    return "stock";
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
    const side = p >= 0.5 + hm.t ? "long" : p <= 0.5 - hm.t ? "short" : null;
    if (side) {
      const st = g.stats[side];
      Object.assign(out, { hit: st.hit, base: st.base, n: st.n });
      if (st.ok) out.signal = side; else out.unreliable = side;
    }
    return out;
  }
  let MODEL = null;
  const setModel = (m) => { MODEL = m && m.horizons ? m : null; };
  function modelApply(horizon, symbol, bars) {
    if (!MODEL || !MODEL.horizons[horizon]) return null;
    const hm = MODEL.horizons[horizon], g = groupOf(symbol);
    const grp = hm.groups[g] || hm.groups.all;
    if (!grp) return null;
    const cols = modelFeatures(bars, hm.interval), last = bars.close.length - 1;
    return modelDecide(hm, g, modelProb(grp.params, cols.map((col) => col[last])));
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
    const daily = results[1];
    if (daily.error) throw daily.error;
    const horizons = {};
    HORIZONS.forEach(([key, , , fwd], i) => {
      const r = results[i];
      try {
        if (r.error) throw r.error;
        const a = analyze(r.bars);
        a.backtest = backtest(r.bars, fwd);
        const m = modelApply(key, base.symbol, r.bars);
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
      ...base, live: true,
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
    const results = await Promise.all(HORIZONS.map(([, , iv]) => settle(yahooBars(symbol, iv))));
    const daily = results[1];
    const meta = (daily.bars && daily.bars.meta) || {};
    return buildAsset(
      { symbol, name: meta.shortName || meta.longName || symbol, group: GROUPS[meta.instrumentType] || "stock", currency: meta.currency || "", source: "yahoo" },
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
        return { t: rows.map((k) => k[0]), o: rows.map((k) => +k[1]), h: rows.map((k) => +k[2]), l: rows.map((k) => +k[3]), c: rows.map((k) => +k[4]) };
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
    const out = { t: [], o: [], h: [], l: [], c: [] };
    res.timestamp.forEach((ts, i) => {
      const o = q.open[i], h = q.high[i], l = q.low[i], c = q.close[i];
      if (![o, h, l, c].every(isNum)) return;
      const k = adj && isNum(adj[i]) ? adj[i] / c : 1;
      out.t.push(ts * 1000); out.o.push(o * k); out.h.push(h * k); out.l.push(l * k); out.c.push(c * k);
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
    const e50 = ema(bars.c, 50), e200 = ema(bars.c, 200);
    const end = bars.t[bars.t.length - 1];
    let from = bars.t.findIndex((x) => x > end - span);
    if (from < 0) from = 0;
    from = Math.min(from, Math.max(0, bars.t.length - 2));
    const cut = (a) => a.slice(from);
    const fix = (a) => cut(a).map((v) => (isNum(v) ? v : null));
    return { t: cut(bars.t), o: cut(bars.o), h: cut(bars.h), l: cut(bars.l), c: cut(bars.c), ema50: fix(e50), ema200: fix(e200), intraday, range };
  }

  const api = { ewm, ema, rsi, macd, bollinger, atr, analyze, scoreSeries, backtest, labelFor, LABELS,
    modelFeatures, modelProb, modelDecide, modelApply, setModel, groupOf, featureNames, pyRound, cryptoPair, analyzeCrypto, analyzeStock, parseYahoo, setBridge, hasBridge, quote, ohlc, parseOHLC, OHLC_RANGES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Analiz = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
