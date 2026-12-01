// tests/test_worker.py tarafından çağrılır. Worker'ı sahte Yahoo ve sahte önbellekle dener.
import worker from "../worker/yahoo-kopru.mjs";
import assert from "node:assert/strict";

const store = new Map();
globalThis.caches = { default: { match: async (k) => store.get(k.url)?.clone(), put: async (k, r) => { store.set(k.url, r); } } };
let calls = [];
globalThis.fetch = async (url) => {
  calls.push(url);
  if (url.includes("/YOKBOYLE")) return new Response('{"chart":{"result":null,"error":{"code":"Not Found"}}}', { status: 404 });
  if (url.includes("/BOZUK") && url.startsWith("https://query1")) return new Response("busy", { status: 503 });
  return new Response(JSON.stringify({ chart: { result: [{ meta: { shortName: "Apple Inc." }, timestamp: [1, 2] }] } }), { status: 200 });
};
const ctx = { waitUntil: (p) => p };
const get = (path, origin = "https://uennis35.github.io") =>
  worker.fetch(new Request("https://kopru.example" + path, { headers: { Origin: origin } }), {}, ctx);

let r = await get("/chart?symbol=aapl&interval=1d");
assert.equal(r.status, 200);
assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://uennis35.github.io");
assert.equal((await r.json()).chart.result[0].meta.shortName, "Apple Inc.");
assert.ok(calls[0].includes("/v8/finance/chart/AAPL?range=2y&interval=1d"));

await new Promise((res) => setTimeout(res, 10));
calls = [];
r = await get("/chart?symbol=AAPL&interval=1d");
assert.equal(r.status, 200);
assert.equal(calls.length, 0, "ikinci istek önbellekten gelmeli");

r = await get("/chart?symbol=AAPL&interval=1d", "https://kotu-site.example");
assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://uennis35.github.io", "başka siteye izin verilmemeli");

for (const bad of ["/chart?symbol=AA PL&interval=1d", "/chart?symbol=AAPL&interval=5m", "/chart?symbol=../../x&interval=1d", "/chart?interval=1d"]) {
  r = await get(bad);
  assert.equal(r.status, 400, bad);
}
calls = [];
r = await get("/chart?symbol=YOKBOYLE&interval=1h");
assert.equal(r.status, 404);
assert.equal(calls.length, 1, "404'te ikinci sunucu denenmemeli");

calls = [];
r = await get("/chart?symbol=BOZUK&interval=1wk");
assert.equal(r.status, 200, "query1 çökünce query2 denenmeli");
assert.equal(calls.length, 2);

r = await worker.fetch(new Request("https://kopru.example/chart?symbol=AAPL&interval=1d", { method: "POST" }), {}, ctx);
assert.equal(r.status, 405);
r = await worker.fetch(new Request("https://kopru.example/chart?symbol=AAPL&interval=1d", { method: "OPTIONS", headers: { Origin: "https://uennis35.github.io" } }), {}, ctx);
assert.equal(r.status, 204);
console.log("ok");
