// tests/test_worker.py tarafından çağrılır. Hesap Worker'ını Node'un yerleşik SQLite'ı üzerinde sahte bir D1 ile dener.
import worker from "../worker/hesap.mjs";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";

// D1'in kullandığımız kadarı: prepare().bind().first()/run(), batch()
function fakeD1() {
  const db = new DatabaseSync(":memory:");
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } }; },
    _run() { db.prepare(sql).run(...args); },
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { db.exec("BEGIN"); try { list.forEach((s) => s._run()); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; } return []; }, _db: db };
}

const SITE = "https://uennis35.github.io";
const env = { DB: fakeD1() };
const ctx = { waitUntil: (p) => p };
let ipN = 0;
async function call(method, path, body, token, e = env, ip) {
  const headers = { Origin: SITE, "CF-Connecting-IP": ip || "10.0.0." + (++ipN % 250) };
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;
  const r = await worker.fetch(new Request("https://hesap.example" + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), e, ctx);
  return { status: r.status, body: await r.json(), headers: r.headers };
}

// sağlık ve CORS
let r = await call("GET", "/api/health");
assert.equal(r.status, 200); assert.equal(r.body.db, true); assert.equal(r.body.ai, false);
assert.equal(r.headers.get("Access-Control-Allow-Origin"), SITE);
r = await worker.fetch(new Request("https://hesap.example/api/login", { method: "OPTIONS", headers: { Origin: SITE } }), env, ctx);
assert.equal(r.status, 204); assert.match(r.headers.get("Access-Control-Allow-Headers"), /Authorization/);
r = await call("GET", "/api/me", null, null, { DB: undefined });
assert.equal(r.status, 503);

// kayıt
r = await call("POST", "/api/register", { username: "ab", password: "12345678" }); assert.equal(r.body.error, "bad_username");
r = await call("POST", "/api/register", { username: "utku", password: "short" }); assert.equal(r.body.error, "weak_password");
r = await call("POST", "/api/register", { username: "utku", password: "12345678", email: "not-an-email" }); assert.equal(r.body.error, "bad_email");
r = await call("POST", "/api/register", { username: "Utku_35", password: "correct horse" });
assert.equal(r.status, 201); assert.equal(r.body.username, "utku_35"); assert.equal(r.body.email, null);
const tok1 = r.body.token; assert.ok(tok1.length > 30);
r = await call("POST", "/api/register", { username: "utku_35", password: "another pass" }); assert.equal(r.body.error, "username_taken");
const row = env.DB._db.prepare("SELECT pw_hash, salt FROM users WHERE username = 'utku_35'").get();
assert.ok(!row.pw_hash.includes("correct"), "şifre düz metin saklanmamalı");
assert.ok(!env.DB._db.prepare("SELECT token_hash FROM sessions").get().token_hash.includes(tok1), "oturum anahtarı düz saklanmamalı");

// veri kaydet ve başka oturumda geri al
r = await call("GET", "/api/me", null, tok1); assert.equal(r.status, 200); assert.deepEqual(r.body.data, {});
r = await call("PUT", "/api/data", { watch: [{ s: "BTC-USD", n: "Bitcoin" }], pf: [{ s: "AAPL", n: "Apple", g: "us", q: 3, c: 190 }], junk: "x" }, tok1);
assert.equal(r.status, 200);
r = await call("POST", "/api/login", { username: "UTKU_35", password: "correct horse" });
assert.equal(r.status, 200); const tok2 = r.body.token;
assert.equal(r.body.data.watch[0].s, "BTC-USD"); assert.equal(r.body.data.pf[0].q, 3); assert.equal(r.body.data.junk, undefined);
r = await call("PUT", "/api/data", { watch: [], pf: Array(10).fill({ s: "X".repeat(8000) }) }, tok2); assert.equal(r.status, 413);

// yanlış şifre, yetkisiz istek
r = await call("POST", "/api/login", { username: "utku_35", password: "wrong pass" }); assert.equal(r.status, 401);
r = await call("POST", "/api/login", { username: "nobody", password: "wrong pass" }); assert.equal(r.status, 401);
r = await call("GET", "/api/me", null, "A".repeat(43)); assert.equal(r.status, 401);
r = await call("GET", "/api/me"); assert.equal(r.status, 401);

// giriş denemesi sınırı (aynı IP)
for (let i = 0; i < 10; i++) await call("POST", "/api/login", { username: "x" + i, password: "wrongwrong" }, null, env, "9.9.9.9");
r = await call("POST", "/api/login", { username: "utku_35", password: "correct horse" }, null, env, "9.9.9.9");
assert.equal(r.status, 429);

// e-posta ekle, şifre değiştir (diğer oturum kapanır)
r = await call("PUT", "/api/email", { email: "U@Example.com", password: "wrong" }, tok2); assert.equal(r.status, 401);
r = await call("PUT", "/api/email", { email: "U@Example.com", password: "correct horse" }, tok2); assert.equal(r.body.email, "u@example.com");
r = await call("POST", "/api/password", { old: "correct horse", password: "new password 1" }, tok2); assert.equal(r.status, 200);
r = await call("GET", "/api/me", null, tok1); assert.equal(r.status, 401, "şifre değişince diğer oturumlar kapanmalı");
r = await call("GET", "/api/me", null, tok2); assert.equal(r.status, 200);

// şifre sıfırlama: e-posta servisi yoksa kapalı; varsa bağlantı gönderilir
r = await call("POST", "/api/forgot", { email: "u@example.com" }); assert.equal(r.body.error, "mail_off");
const sent = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opt) => { sent.push({ url, body: JSON.parse(opt.body) }); return new Response("{}", { status: 200 }); };
const envMail = { ...env, RESEND_API_KEY: "test", MAIL_FROM: "W <a@b.co>" };
r = await call("POST", "/api/forgot", { email: "nobody@example.com" }, null, envMail); assert.equal(r.status, 200); assert.equal(sent.length, 0);
r = await call("POST", "/api/forgot", { email: "U@example.com" }, null, envMail); assert.equal(r.status, 200); assert.equal(sent.length, 1);
const resetTok = sent[0].body.text.match(/reset=([A-Za-z0-9_-]+)/)[1];
r = await call("POST", "/api/reset", { token: "nope", password: "brand new pass" }); assert.equal(r.body.error, "bad_token");
r = await call("POST", "/api/reset", { token: resetTok, password: "brand new pass" }); assert.equal(r.status, 200);
r = await call("POST", "/api/reset", { token: resetTok, password: "brand new pass" }); assert.equal(r.body.error, "bad_token", "bağlantı bir kez kullanılmalı");
r = await call("GET", "/api/me", null, tok2); assert.equal(r.status, 401, "sıfırlama tüm oturumları kapatmalı");
r = await call("POST", "/api/login", { username: "utku_35", password: "brand new pass" }); assert.equal(r.status, 200);
const tok3 = r.body.token;

// yapay zekâ notları: anahtar yoksa kapalı; varsa Gemini'ye gider
r = await call("POST", "/api/ai/portfolio", { items: [{ name: "Apple" }], lang: "tr" }, tok3); assert.equal(r.body.error, "ai_off");
globalThis.fetch = async (url, opt) => { sent.push({ url, body: JSON.parse(opt.body) }); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "- Not." }] } }] }), { status: 200 }); };
r = await call("POST", "/api/ai/portfolio", { items: [{ name: "Apple", symbol: "AAPL", weight: 80, pl: -5, signal: "short" }], lang: "tr" }, tok3, { ...env, GEMINI_API_KEY: "k" });
assert.equal(r.status, 200); assert.equal(r.body.text, "- Not.");
assert.match(sent.at(-1).body.contents[0].parts[0].text, /Apple \| AAPL/);
r = await call("POST", "/api/ai/portfolio", { items: [] }, tok3, { ...env, GEMINI_API_KEY: "k" }); assert.equal(r.status, 400);
// Workers AI (anahtarsız)
const seen = [];
const envAI = { ...env, AI: { run: async (model, inp) => { seen.push(model); if (model.includes("70b")) throw new Error("busy"); return { response: "- CF not." }; } } };
r = await call("GET", "/api/health", null, null, envAI); assert.equal(r.body.ai, true);
r = await call("POST", "/api/ai/portfolio", { items: [{ name: "Apple" }], lang: "tr" }, tok3, envAI);
assert.equal(r.status, 200); assert.equal(r.body.text, "- CF not."); assert.equal(seen.length, 2, "ilk model hata verince ikinciye geçmeli");
// Gemini kotası dolu (429) -> Workers AI'a düşmeli
globalThis.fetch = async () => new Response("{}", { status: 429 });
r = await call("POST", "/api/ai/portfolio", { items: [{ name: "Apple" }], lang: "tr" }, tok3, { ...envAI, GEMINI_API_KEY: "k" });
assert.equal(r.status, 200); assert.equal(r.body.text, "- CF not.");
globalThis.fetch = realFetch;
globalThis.fetch = realFetch;

// hesap silme
r = await call("DELETE", "/api/account", { password: "wrong" }, tok3); assert.equal(r.status, 401);
r = await call("DELETE", "/api/account", { password: "brand new pass" }, tok3); assert.equal(r.status, 200);
r = await call("POST", "/api/login", { username: "utku_35", password: "brand new pass" }); assert.equal(r.status, 401);
assert.equal(env.DB._db.prepare("SELECT COUNT(*) n FROM user_data").get().n, 0);

r = await call("GET", "/api/nope", null, null); assert.equal(r.status, 404);
console.log("ok");
