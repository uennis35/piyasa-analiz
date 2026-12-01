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

  function labelFor(score) {
    if (score >= 50) return "Güçlü Yükseliş";
    if (score >= 15) return "Yükseliş";
    if (score > -15) return "Nötr";
    if (score > -50) return "Düşüş";
    return "Güçlü Düşüş";
  }

  // bars: { high: [], low: [], close: [] } eskiden yeniye
  function analyze(bars) {
    const c = bars.close, h = bars.high, l = bars.low;
    if (c.length < MIN_BARS) throw new Error(`yetersiz veri: ${c.length} mum (en az ${MIN_BARS})`);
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
    reasons.push("Fiyat EMA50'nin " + (price > e50 ? "üzerinde" : "altında"));
    reasons.push("EMA20, EMA50'nin " + (e20 > e50 ? "üzerinde (yukarı eğilim)" : "altında (aşağı eğilim)"));
    if (isNum(e200)) reasons.push("Fiyat EMA200'ün " + (price > e200 ? "üzerinde" : "altında"));

    const hn = last(hist), hp = last(hist, 4);
    parts.macd = (hn > 0 ? 0.6 : -0.6) + (hn > hp ? 0.4 : -0.4);
    reasons.push("MACD histogramı " + (hn > 0 ? "pozitif" : "negatif") + (hn > hp ? ", güçleniyor" : ", zayıflıyor"));

    let s = (r - 50) / 25;
    if (r >= 75) { s -= 0.6; reasons.push(`RSI ${r.toFixed(0)}: aşırı alım bölgesi, geri çekilme riski`); }
    else if (r <= 25) { s += 0.6; reasons.push(`RSI ${r.toFixed(0)}: aşırı satım bölgesi, tepki ihtimali`); }
    else reasons.push(`RSI ${r.toFixed(0)}: ` + (r > 55 ? "momentum alıcılarda" : r < 45 ? "momentum satıcılarda" : "dengede"));
    parts.rsi = clip(s);

    const roc = price / last(c, 21) - 1;
    const atrPct = a / price;
    parts.momentum = atrPct > 0 ? clip(roc / (4 * atrPct)) : 0;

    const pctB = up > lo ? (price - lo) / (up - lo) : 0.5;
    parts.bollinger = pctB > 1 ? -1 : pctB < 0 ? 1 : 0;
    if (pctB > 1) reasons.push("Fiyat üst Bollinger bandının dışında (aşırı uzama)");
    else if (pctB < 0) reasons.push("Fiyat alt Bollinger bandının dışında (aşırı satış)");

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

  // ---- Canlı veri: coin için Binance, hisse/endeks için Yahoo (Cloudflare köprüsü üzerinden) ----
  // [anahtar, ad, açıklama, Binance aralığı, Yahoo aralığı]
  const HORIZONS = [
    ["kisa", "Kısa vade", "günler · 1 saatlik mumlar", "1h", "1h"],
    ["orta", "Orta vade", "haftalar · günlük mumlar", "1d", "1d"],
    ["uzun", "Uzun vade", "aylar · haftalık mumlar", "1w", "1wk"],
  ];
  const GROUPS = { CRYPTOCURRENCY: "Kripto", EQUITY: "Hisse", ETF: "ETF", INDEX: "Endeks", FUTURE: "Vadeli", CURRENCY: "Döviz", MUTUALFUND: "Fon" };
  const notFound = (msg = "bulunamadı") => Object.assign(new Error(msg), { notFound: true });
  const HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];

  async function klines(pair, interval) {
    let lastErr;
    for (const host of HOSTS) {
      try {
        const r = await fetch(`${host}/api/v3/klines?symbol=${pair}&interval=${interval}&limit=1000`);
        if (r.status === 400) throw Object.assign(new Error("bulunamadı"), { notFound: true });
        if (!r.ok) throw new Error("HTTP " + r.status);
        const rows = await r.json();
        // Son mum henüz kapanmamış olabilir; Yahoo da açık mumu döndürdüğü için aynen tutuyoruz.
        return {
          dates: rows.map((k) => new Date(k[0]).toISOString().slice(0, 10)),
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
    HORIZONS.forEach(([key, name, desc], i) => {
      const r = results[i];
      try {
        if (r.error) throw r.error;
        horizons[key] = { name, desc, ...analyze(r.bars) };
      } catch (e) { horizons[key] = { name, desc, error: e.message }; }
    });
    const d = daily.bars, c = d.close, n = 250, nd = last(c) >= 1 ? 2 : 8;
    const e50 = ema(c, 50), e200 = ema(c, 200);
    const cut = (a) => a.slice(-n).map((v) => num(v, nd));
    return {
      ...base, live: true,
      price: num(last(c), nd),
      change_pct: num(100 * (last(c) / last(c, 2) - 1)),
      horizons,
      chart: { dates: d.dates.slice(-n), close: cut(c), ema50: cut(e50), ema200: cut(e200) },
    };
  }

  const settle = (p) => p.then((bars) => ({ bars }), (error) => ({ error }));

  async function analyzeCrypto(input) {
    const p = cryptoPair(input);
    if (!p) throw notFound("geçersiz sembol");
    const results = await Promise.all(HORIZONS.map(([, , , iv]) => settle(klines(p.pair, iv))));
    return buildAsset({ symbol: p.pair, name: p.base + " / USDT", group: "Kripto" }, results);
  }

  // Yahoo chart yanıtını mum verisine çevirir. yfinance'in auto_adjust=True davranışıyla aynı:
  // O/Y/D değerleri (düzeltilmiş kapanış / kapanış) oranıyla çarpılır, eksik satırlar atılır.
  function parseYahoo(json) {
    const res = json && json.chart && json.chart.result && json.chart.result[0];
    if (!res || !res.timestamp) throw notFound();
    const q = res.indicators.quote[0];
    const adj = res.indicators.adjclose && res.indicators.adjclose[0] && res.indicators.adjclose[0].adjclose;
    const off = (res.meta && res.meta.gmtoffset) || 0;
    const out = { dates: [], high: [], low: [], close: [], meta: res.meta || {} };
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
    if (!r.ok) throw new Error("köprü hatası " + r.status);
    return parseYahoo(await r.json());
  }

  async function analyzeStock(input) {
    if (!bridge) throw new Error("köprü ayarlı değil");
    const symbol = String(input).trim().toUpperCase();
    const results = await Promise.all(HORIZONS.map(([, , , , iv]) => settle(yahooBars(symbol, iv))));
    const daily = results[1];
    const meta = (daily.bars && daily.bars.meta) || {};
    return buildAsset(
      { symbol, name: meta.shortName || meta.longName || symbol, group: GROUPS[meta.instrumentType] || "Hisse", currency: meta.currency || "" },
      results,
    );
  }

  const api = { ewm, ema, rsi, macd, bollinger, atr, analyze, labelFor, pyRound, cryptoPair, analyzeCrypto, analyzeStock, parseYahoo, setBridge, hasBridge };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Analiz = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
