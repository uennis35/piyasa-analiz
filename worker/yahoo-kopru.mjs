// Piyasa Analiz — Yahoo Finance köprüsü (Cloudflare Worker, ücretsiz plan).
//
// Tarayıcılar Yahoo'yu doğrudan çağıramaz (CORS izni yok). Bu Worker yalnızca
// fiyat grafiği verisini alıp siteye iletir. Ayrıca TEFAS'ın herkese açık fon
// verisini (yalnızca iki uç) ve SEC EDGAR'ın herkese açık bildirim listesini iletir.
// Başka hiçbir adrese istek yapmaz.
//
//   GET /chart?symbol=AAPL&interval=1d     (interval: 1h | 1d | 1wk)
//   GET /tefas/list                          TEFAS'taki tüm fonlar (kod, ad, tür, getiriler, risk)
//   GET /tefas/fund?code=AFT                 bir fonun son 5 yıllık günlük fiyatı
//   GET /chart?symbol=AAPL&interval=1d&range=10y   strateji testi için 10 yıllık günlük veri
//   GET /sec/filings?symbol=AAPL             SEC EDGAR'daki son bildirimler (ABD hisseleri)
//
// Yayınlamak: Cloudflare → Workers & Pages → Create → Hello World → bu kodu yapıştır → Deploy.

const ALLOWED_ORIGINS = ["https://worthvvhile.com", "https://www.worthvvhile.com", "https://uennis35.github.io"];
// run.py / config.py ile aynı periyotlar, Python ve tarayıcı aynı veriyi görsün diye.
const RANGES = { "1h": "3mo", "1d": "2y", "1wk": "10y" };
const CACHE_SECONDS = { "1h": 120, "1d": 600, "1wk": 3600 };
const SYMBOL_RE = /^[A-Z0-9.^=\-]{1,20}$/;

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      Vary: "Origin",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: "yalnızca GET" }, 405, cors);

    const url = new URL(request.url);
    if (url.pathname.startsWith("/tefas/")) return tefas(url, cors, ctx);
    if (url.pathname.startsWith("/sec/")) return sec(url, cors, ctx);
    if (url.pathname !== "/chart") return json({ ok: true, kullanim: "/chart?symbol=AAPL&interval=1d" }, 200, cors);

    const symbol = (url.searchParams.get("symbol") || "").trim().toUpperCase();
    const interval = url.searchParams.get("interval") || "1d";
    if (!SYMBOL_RE.test(symbol) || !(interval in RANGES)) return json({ error: "geçersiz sembol veya aralık" }, 400, cors);
    const long = interval === "1d" && url.searchParams.get("range") === "10y";

    const cache = caches.default;
    const cacheKey = new Request(`https://kopru.cache/chart/${encodeURIComponent(symbol)}/${interval}${long ? "/10y" : ""}`);
    const hit = await cache.match(cacheKey);
    if (hit) return withHeaders(hit, cors);

    const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${long ? "10y" : RANGES[interval]}&interval=${interval}&includePrePost=false&events=div%2Csplits`;
    let upstream;
    for (const host of ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"]) {
      upstream = await fetch(host + path, {
        headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", Accept: "application/json" },
      });
      if (upstream.ok || upstream.status === 404) break;
    }
    if (upstream.status === 404) return json({ error: "bulunamadı" }, 404, cors);
    if (!upstream.ok) return json({ error: "Yahoo yanıt vermedi (" + upstream.status + ")" }, 502, cors);

    const body = await upstream.text();
    let parsed;
    try { parsed = JSON.parse(body); } catch { return json({ error: "Yahoo geçersiz yanıt" }, 502, cors); }
    if (!parsed?.chart?.result?.[0]?.timestamp) return json({ error: "bulunamadı" }, 404, cors);

    const response = new Response(body, {
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${long ? 3600 : CACHE_SECONDS[interval]}` },
    });
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return withHeaders(response, cors);
  },
};

// ---------------------------------------------------------------- TEFAS (Türkiye fonları)
const TEFAS = "https://www.tefas.gov.tr/api/funds/";
const TEFAS_HEADERS = { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "Worthvvhile/1.0 (+https://worthvvhile.com)" };
const FUND_RE = /^[A-Z0-9]{2,5}$/;
const KINDS = ["YAT", "EMK", "BYF"];
const num = (v) => (v == null || !Number.isFinite(+v) ? null : Math.round(+v * 100) / 100);

async function tefasPost(endpoint, payload) {
  const r = await fetch(TEFAS + endpoint, { method: "POST", headers: TEFAS_HEADERS, body: JSON.stringify(payload) });
  if (!r.ok) throw new Error("TEFAS " + r.status);
  const j = await r.json();
  return (j && j.resultList) || [];
}

async function tefas(url, cors, ctx) {
  const cache = caches.default;
  let key, build, maxAge;
  if (url.pathname === "/tefas/list") {
    key = "https://kopru.cache/tefas/list/v1"; maxAge = 6 * 3600;
    build = async () => {
      const lists = await Promise.all(KINDS.map((k) => tefasPost("fonGetiriBazliBilgiGetir", {
        dil: "TR", fonTipi: k, kurucuKodu: null, sfonTurKod: null, fonTurAciklama: null, islem: 1, fonTurKod: null, fonGrubu: null,
        donemGetiri1a: "1", donemGetiri3a: "1", donemGetiri6a: "1", donemGetiri1y: "1", donemGetiriyb: "1", donemGetiri3y: "1", donemGetiri5y: "1",
        basTarih: null, bitTarih: null, calismaTipi: 2, getiriOrani: "1",
      })));
      const cats = [], funds = [];
      lists.forEach((rows, ki) => rows.forEach((r) => {
        if (!r || !FUND_RE.test(r.fonKodu || "")) return;
        let ci = cats.indexOf(r.fonTurAciklama || ""); if (ci < 0) { cats.push(r.fonTurAciklama || ""); ci = cats.length - 1; }
        funds.push([r.fonKodu, r.fonUnvan || r.fonKodu, ki, ci, num(r.getiri1a), num(r.getiri3a), num(r.getiri6a), num(r.getiri1y), num(r.getiriyb), num(r.getiri3y), num(r.getiri5y), r.riskDegeri ? +r.riskDegeri : null, r.tefasDurum ? 1 : 0]);
      }));
      if (!funds.length) throw new Error("TEFAS boş liste");
      return { at: new Date().toISOString(), kinds: KINDS, cats, funds };
    };
  } else if (url.pathname === "/tefas/fund") {
    const code = (url.searchParams.get("code") || "").trim().toUpperCase();
    if (!FUND_RE.test(code)) return json({ error: "geçersiz fon kodu" }, 400, cors);
    key = "https://kopru.cache/tefas/fund/" + code; maxAge = 3 * 3600;
    build = async () => {
      const rows = (await tefasPost("fonFiyatBilgiGetir", { fonKodu: code, dil: "TR", periyod: 60 })).filter((r) => r && r.tarih && Number.isFinite(+r.fiyat) && +r.fiyat > 0);
      if (!rows.length) return null;
      rows.sort((a, b) => (a.tarih < b.tarih ? -1 : 1));
      const last = rows[rows.length - 1];
      return { code, name: last.fonUnvan || code, rank: last.kategoriDerece ?? null, of: last.kategoriFonSay ?? null, d: rows.map((r) => r.tarih.slice(0, 10)), p: rows.map((r) => +r.fiyat) };
    };
  } else return json({ error: "bilinmeyen adres" }, 404, cors);

  const cacheKey = new Request(key);
  const hit = await cache.match(cacheKey);
  if (hit) return withHeaders(hit, cors);
  let data;
  try { data = await build(); } catch (e) { return json({ error: "TEFAS yanıt vermedi" }, 502, cors); }
  if (!data) return json({ error: "bulunamadı" }, 404, cors);
  const response = new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${maxAge}` } });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return withHeaders(response, cors);
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

function withHeaders(response, headers) {
  const r = new Response(response.body, response);
  for (const [k, v] of Object.entries(headers)) r.headers.set(k, v);
  return r;
}

// ---------------------------------------------------------------- SEC EDGAR (ABD şirket bildirimleri)
// SEC, otomatik isteklerde iletişim bilgisi içeren bir User-Agent ister ve saniyede en fazla 10 istek kabul eder;
// sonuçlar önbellekte tutulduğu için SEC'e giden istek çok azdır.
const SEC_UA = "Worthvvhile/1.0 (https://worthvvhile.com; utkuemen36@gmail.com)";
const TICKER_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;
const KEEP_FORMS = /^(10-K|10-Q|8-K|20-F|6-K|40-F|S-1|S-3|S-4|F-1|DEF 14A|SC 13D|SC 13G|13F-HR|424B\d)(\/A)?$/;

async function secTickers(cache, ctx) {
  const key = new Request("https://kopru.cache/sec/tickers/v1");
  const hit = await cache.match(key);
  if (hit) return hit.json();
  const r = await fetch("https://www.sec.gov/files/company_tickers.json", { headers: { "User-Agent": SEC_UA, Accept: "application/json" } });
  if (!r.ok) throw new Error("SEC " + r.status);
  const j = await r.json(), map = {};
  for (const k in j) { const x = j[k]; if (x && x.ticker) map[String(x.ticker).toUpperCase()] = x.cik_str; }
  ctx.waitUntil(cache.put(key, new Response(JSON.stringify(map), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" } })));
  return map;
}

async function sec(url, cors, ctx) {
  if (url.pathname !== "/sec/filings") return json({ error: "bilinmeyen adres" }, 404, cors);
  const sym = (url.searchParams.get("symbol") || "").trim().toUpperCase();
  if (!TICKER_RE.test(sym)) return json({ error: "geçersiz sembol" }, 400, cors);
  const cache = caches.default, key = new Request("https://kopru.cache/sec/filings/v1/" + sym);
  const hit = await cache.match(key);
  if (hit) return withHeaders(hit, cors);
  let data = null;
  try {
    const map = await secTickers(cache, ctx);
    const cik = map[sym] || map[sym.replace(/\./g, "-")] || map[sym.replace(/-/g, ".")];
    if (cik) {
      const r = await fetch(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, "0")}.json`, { headers: { "User-Agent": SEC_UA, Accept: "application/json" } });
      if (!r.ok) throw new Error("SEC " + r.status);
      const j = await r.json(), f = (j.filings && j.filings.recent) || {}, out = [];
      for (let i = 0; i < (f.form || []).length && out.length < 60; i++) {
        const form = f.form[i];
        if (!KEEP_FORMS.test(form)) continue;
        const acc = String(f.accessionNumber[i] || "").replace(/-/g, "");
        out.push([form, f.filingDate[i] || "", (f.reportDate && f.reportDate[i]) || "", (f.primaryDocDescription && f.primaryDocDescription[i]) || "",
          `https://www.sec.gov/Archives/edgar/data/${+cik}/${acc}/${f.primaryDocument[i] || ""}`]);
      }
      data = { symbol: sym, cik: +cik, name: j.name || "", filings: out };
    }
  } catch (e) {
    return json({ error: "SEC yanıt vermedi" }, 502, cors);
  }
  if (!data) return json({ error: "bulunamadı" }, 404, cors);
  const response = new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" } });
  ctx.waitUntil(cache.put(key, response.clone()));
  return withHeaders(response, cors);
}
