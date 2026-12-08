// Piyasa Analiz — Yahoo Finance köprüsü (Cloudflare Worker, ücretsiz plan).
//
// Tarayıcılar Yahoo'yu doğrudan çağıramaz (CORS izni yok). Bu Worker yalnızca
// fiyat grafiği verisini alıp siteye iletir. Başka hiçbir adrese istek yapmaz.
//
//   GET /chart?symbol=AAPL&interval=1d     (interval: 1h | 1d | 1wk)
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
    if (url.pathname !== "/chart") return json({ ok: true, kullanim: "/chart?symbol=AAPL&interval=1d" }, 200, cors);

    const symbol = (url.searchParams.get("symbol") || "").trim().toUpperCase();
    const interval = url.searchParams.get("interval") || "1d";
    if (!SYMBOL_RE.test(symbol) || !(interval in RANGES)) return json({ error: "geçersiz sembol veya aralık" }, 400, cors);

    const cache = caches.default;
    const cacheKey = new Request(`https://kopru.cache/chart/${encodeURIComponent(symbol)}/${interval}`);
    const hit = await cache.match(cacheKey);
    if (hit) return withHeaders(hit, cors);

    const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${RANGES[interval]}&interval=${interval}&includePrePost=false&events=div%2Csplits`;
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
      headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${CACHE_SECONDS[interval]}` },
    });
    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return withHeaders(response, cors);
  },
};

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

function withHeaders(response, headers) {
  const r = new Response(response.body, response);
  for (const [k, v] of Object.entries(headers)) r.headers.set(k, v);
  return r;
}
