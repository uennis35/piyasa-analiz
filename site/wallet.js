/* Cüzdan bağlama (yalnızca okuma): herkese açık bir kripto cüzdan adresi yapıştırılır, bakiyeler zincirden anlık
   okunur ve portföye "cüzdan" kalemleri olarak eklenir. Elle ekleme aynen kalır; cüzdan kalemleri ayrı tutulur.
   Desteklenen zincirler: Bitcoin (mempool.space), Ethereum ve BNB Chain (publicnode RPC: ana coin + seçili tokenlar),
   Tron (TronGrid: TRX + USDT), Solana (yalnız SOL). Fiyatı sitede olmayan tokenlar Binance fiyatından değerlenir.
   Hiçbir anahtar, şifre ya da gizli kelime istenmez; gizli anahtara benzeyen girişler reddedilir.
   Borsa hesapları (ör. Binance hesabı) ve aracı kurumlar adresle okunamaz: oradaki varlıklar elle eklenir. */
"use strict";

const WAL_TXT = {
  en: {
    wal_title: "Link a wallet (read-only)", wal_intro: "Paste a public wallet address and its balances are read live from the blockchain and added to your portfolio. Manual entries stay as they are.",
    wal_ph: "Public address (bc1…, 0x…, T…, Solana)", wal_label: "Name (optional)", wal_link: "Link wallet", wal_linking: "Reading balances…",
    wal_chains: "Supported: Bitcoin, Ethereum and BNB Chain (coin + major tokens), Tron (TRX + USDT), Solana (SOL).",
    wal_secret: "Only a public address. Never enter a recovery phrase or private key anywhere: this site never asks for them.",
    wal_exch: "Exchange accounts (e.g. a Binance account) and brokerage accounts can't be read from an address, so add those holdings manually.",
    wal_e_secret: "This looks like a recovery phrase or private key. Don't paste it here or anywhere else; if you shared it, move your funds to a new wallet.",
    wal_e_bad: "Not a recognised address.", wal_e_fail: "Couldn't read this wallet right now. Try again in a moment.", wal_e_empty: "No supported assets with a balance were found at this address.",
    wal_done: "{n} assets linked.", wal_list: "Linked wallets", wal_refresh: "Refresh", wal_remove: "Remove", wal_updated: "Updated {t}",
    wal_badge: "Wallet", wal_cost_note: "Wallet assets: the purchase price is unknown, so profit/loss is counted from the price when the wallet was linked.",
    wal_skipped: "Without a price, not added: {list}",
  },
  tr: {
    wal_title: "Cüzdan bağla (yalnızca okuma)", wal_intro: "Herkese açık bir cüzdan adresi yapıştır; bakiyeler blokzincirden anlık okunur ve portföyüne eklenir. Elle eklediklerin olduğu gibi kalır.",
    wal_ph: "Herkese açık adres (bc1…, 0x…, T…, Solana)", wal_label: "Ad (isteğe bağlı)", wal_link: "Cüzdanı bağla", wal_linking: "Bakiyeler okunuyor…",
    wal_chains: "Desteklenenler: Bitcoin, Ethereum ve BNB Chain (coin + büyük tokenlar), Tron (TRX + USDT), Solana (SOL).",
    wal_secret: "Yalnızca herkese açık adres. Kurtarma kelimelerini veya gizli anahtarı hiçbir yere girme: bu site bunları asla istemez.",
    wal_exch: "Borsa hesapları (ör. Binance hesabı) ve aracı kurum hesapları adresten okunamaz; oradaki varlıkları elle ekle.",
    wal_e_secret: "Bu bir kurtarma ifadesine veya gizli anahtara benziyor. Buraya ya da başka bir yere yapıştırma; paylaştıysan fonlarını yeni bir cüzdana taşı.",
    wal_e_bad: "Tanınan bir adres değil.", wal_e_fail: "Bu cüzdan şu an okunamadı. Birazdan tekrar dene.", wal_e_empty: "Bu adreste bakiyesi olan desteklenen bir varlık bulunamadı.",
    wal_done: "{n} varlık bağlandı.", wal_list: "Bağlı cüzdanlar", wal_refresh: "Yenile", wal_remove: "Kaldır", wal_updated: "Güncellendi: {t}",
    wal_badge: "Cüzdan", wal_cost_note: "Cüzdan varlıkları: alış fiyatı bilinmediği için kâr/zarar, cüzdanın bağlandığı andaki fiyattan hesaplanır.",
    wal_skipped: "Fiyatı bulunamadığı için eklenmedi: {list}",
  },
  es: {
    wal_title: "Vincular una cartera (solo lectura)", wal_intro: "Pega una dirección pública y sus saldos se leen en vivo de la blockchain y se añaden a tu portafolio. Las entradas manuales se mantienen.",
    wal_ph: "Dirección pública (bc1…, 0x…, T…, Solana)", wal_label: "Nombre (opcional)", wal_link: "Vincular cartera", wal_linking: "Leyendo saldos…",
    wal_chains: "Compatibles: Bitcoin, Ethereum y BNB Chain (moneda + tokens principales), Tron (TRX + USDT), Solana (SOL).",
    wal_secret: "Solo una dirección pública. Nunca introduzcas una frase de recuperación ni una clave privada: este sitio nunca las pide.",
    wal_exch: "Las cuentas de exchange (p. ej. Binance) y de bróker no se pueden leer desde una dirección; añade esos activos a mano.",
    wal_e_secret: "Esto parece una frase de recuperación o una clave privada. No la pegues aquí ni en ningún sitio; si la compartiste, mueve tus fondos a una cartera nueva.",
    wal_e_bad: "No es una dirección reconocida.", wal_e_fail: "No se pudo leer esta cartera ahora. Inténtalo en un momento.", wal_e_empty: "No se encontraron activos compatibles con saldo en esta dirección.",
    wal_done: "{n} activos vinculados.", wal_list: "Carteras vinculadas", wal_refresh: "Actualizar", wal_remove: "Quitar", wal_updated: "Actualizado {t}",
    wal_badge: "Cartera", wal_cost_note: "Activos de cartera: se desconoce el precio de compra, así que la ganancia/pérdida se cuenta desde el precio al vincular la cartera.",
    wal_skipped: "Sin precio, no añadidos: {list}",
  },
  de: {
    wal_title: "Wallet verknüpfen (nur lesen)", wal_intro: "Füge eine öffentliche Wallet-Adresse ein: Die Guthaben werden live aus der Blockchain gelesen und deinem Portfolio hinzugefügt. Manuelle Einträge bleiben erhalten.",
    wal_ph: "Öffentliche Adresse (bc1…, 0x…, T…, Solana)", wal_label: "Name (optional)", wal_link: "Wallet verknüpfen", wal_linking: "Guthaben werden gelesen…",
    wal_chains: "Unterstützt: Bitcoin, Ethereum und BNB Chain (Coin + wichtige Token), Tron (TRX + USDT), Solana (SOL).",
    wal_secret: "Nur eine öffentliche Adresse. Gib niemals eine Wiederherstellungsphrase oder einen privaten Schlüssel ein: Diese Seite fragt nie danach.",
    wal_exch: "Börsenkonten (z. B. ein Binance-Konto) und Depots lassen sich nicht über eine Adresse lesen; diese Bestände bitte manuell eintragen.",
    wal_e_secret: "Das sieht nach einer Wiederherstellungsphrase oder einem privaten Schlüssel aus. Nirgends einfügen; falls geteilt, Guthaben auf eine neue Wallet übertragen.",
    wal_e_bad: "Keine erkannte Adresse.", wal_e_fail: "Diese Wallet konnte gerade nicht gelesen werden. Bitte gleich erneut versuchen.", wal_e_empty: "An dieser Adresse wurden keine unterstützten Werte mit Guthaben gefunden.",
    wal_done: "{n} Werte verknüpft.", wal_list: "Verknüpfte Wallets", wal_refresh: "Aktualisieren", wal_remove: "Entfernen", wal_updated: "Aktualisiert {t}",
    wal_badge: "Wallet", wal_cost_note: "Wallet-Werte: Der Kaufpreis ist unbekannt, daher zählt Gewinn/Verlust ab dem Kurs beim Verknüpfen.",
    wal_skipped: "Ohne Kurs, nicht hinzugefügt: {list}",
  },
  fr: {
    wal_title: "Lier un portefeuille (lecture seule)", wal_intro: "Collez une adresse publique : ses soldes sont lus en direct sur la blockchain et ajoutés à votre portefeuille. Les saisies manuelles restent telles quelles.",
    wal_ph: "Adresse publique (bc1…, 0x…, T…, Solana)", wal_label: "Nom (facultatif)", wal_link: "Lier le portefeuille", wal_linking: "Lecture des soldes…",
    wal_chains: "Pris en charge : Bitcoin, Ethereum et BNB Chain (monnaie + principaux jetons), Tron (TRX + USDT), Solana (SOL).",
    wal_secret: "Uniquement une adresse publique. Ne saisissez jamais de phrase de récupération ni de clé privée : ce site ne les demande jamais.",
    wal_exch: "Les comptes d'exchange (ex. Binance) et de courtage ne se lisent pas depuis une adresse ; ajoutez ces avoirs à la main.",
    wal_e_secret: "Cela ressemble à une phrase de récupération ou à une clé privée. Ne la collez nulle part ; si vous l'avez partagée, transférez vos fonds vers un nouveau portefeuille.",
    wal_e_bad: "Adresse non reconnue.", wal_e_fail: "Impossible de lire ce portefeuille pour l'instant. Réessayez dans un moment.", wal_e_empty: "Aucun actif pris en charge avec un solde à cette adresse.",
    wal_done: "{n} actifs liés.", wal_list: "Portefeuilles liés", wal_refresh: "Actualiser", wal_remove: "Retirer", wal_updated: "Mis à jour {t}",
    wal_badge: "Portefeuille", wal_cost_note: "Actifs de portefeuille : le prix d'achat est inconnu, le gain/la perte est donc compté depuis le prix au moment de la liaison.",
    wal_skipped: "Sans prix, non ajoutés : {list}",
  },
  it: {
    wal_title: "Collega un wallet (sola lettura)", wal_intro: "Incolla un indirizzo pubblico: i saldi vengono letti in tempo reale dalla blockchain e aggiunti al portafoglio. Le voci manuali restano come sono.",
    wal_ph: "Indirizzo pubblico (bc1…, 0x…, T…, Solana)", wal_label: "Nome (facoltativo)", wal_link: "Collega wallet", wal_linking: "Lettura dei saldi…",
    wal_chains: "Supportati: Bitcoin, Ethereum e BNB Chain (moneta + token principali), Tron (TRX + USDT), Solana (SOL).",
    wal_secret: "Solo un indirizzo pubblico. Non inserire mai una frase di recupero o una chiave privata: questo sito non le chiede mai.",
    wal_exch: "I conti exchange (es. Binance) e quelli di intermediazione non si leggono da un indirizzo; aggiungi quei titoli a mano.",
    wal_e_secret: "Sembra una frase di recupero o una chiave privata. Non incollarla qui né altrove; se l'hai condivisa, sposta i fondi su un nuovo wallet.",
    wal_e_bad: "Indirizzo non riconosciuto.", wal_e_fail: "Impossibile leggere il wallet ora. Riprova tra poco.", wal_e_empty: "Nessun asset supportato con saldo trovato a questo indirizzo.",
    wal_done: "{n} asset collegati.", wal_list: "Wallet collegati", wal_refresh: "Aggiorna", wal_remove: "Rimuovi", wal_updated: "Aggiornato {t}",
    wal_badge: "Wallet", wal_cost_note: "Asset del wallet: il prezzo d'acquisto non è noto, quindi il profitto/perdita parte dal prezzo al collegamento.",
    wal_skipped: "Senza prezzo, non aggiunti: {list}",
  },
  zh: {
    wal_title: "关联钱包（只读）", wal_intro: "粘贴一个公开钱包地址，余额会从区块链实时读取并加入你的投资组合。手动添加的记录保持不变。",
    wal_ph: "公开地址（bc1…、0x…、T…、Solana）", wal_label: "名称（可选）", wal_link: "关联钱包", wal_linking: "正在读取余额…",
    wal_chains: "支持：比特币、以太坊和 BNB Chain（主币 + 主要代币）、波场（TRX + USDT）、Solana（SOL）。",
    wal_secret: "只需公开地址。切勿在任何地方输入助记词或私钥：本站绝不会索要。",
    wal_exch: "交易所账户（如币安账户）和券商账户无法通过地址读取，请手动添加这些资产。",
    wal_e_secret: "这看起来像助记词或私钥。请不要粘贴到这里或任何地方；如果已经泄露，请把资金转移到新钱包。",
    wal_e_bad: "无法识别的地址。", wal_e_fail: "暂时无法读取该钱包，请稍后再试。", wal_e_empty: "该地址没有找到有余额的受支持资产。",
    wal_done: "已关联 {n} 项资产。", wal_list: "已关联的钱包", wal_refresh: "刷新", wal_remove: "移除", wal_updated: "更新于 {t}",
    wal_badge: "钱包", wal_cost_note: "钱包资产：买入价未知，因此盈亏从关联钱包时的价格开始计算。",
    wal_skipped: "因无价格未添加：{list}",
  },
};
for (const [l, d] of Object.entries(WAL_TXT)) if (I18N.LANGS[l]) Object.assign(I18N.LANGS[l][2], d);

// ---------------------------------------------------------------- zincirler ve tokenlar
// s: sitedeki sembol (fiyat buradan), n: ad, d: ondalık, st: sabit coin (1 USD), bn: Binance fiyat çifti (sitede yoksa)
const WAL_EVM = {
  eth: { rpc: "https://ethereum-rpc.publicnode.com", coin: { s: "ETH-USD", n: "Ethereum", d: 18 }, tokens: [
    ["0xdAC17F958D2ee523a2206206994597C13D831ec7", { s: "USDT-USD", n: "Tether (USDT)", d: 6, st: 1 }],
    ["0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", { s: "USDC-USD", n: "USD Coin (USDC)", d: 6, st: 1 }],
    ["0x6B175474E89094C44Da98b954EedeAC495271d0F", { s: "DAI-USD", n: "Dai (DAI)", d: 18, st: 1 }],
    ["0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", { s: "ETH-USD", n: "Ethereum", d: 18 }],
    ["0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", { s: "BTC-USD", n: "Bitcoin", d: 8 }],
    ["0x514910771AF9Ca656af840dff83E8264EcF986CA", { s: "LINK-USD", n: "Chainlink", d: 18, bn: "LINKUSDT" }],
    ["0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984", { s: "UNI-USD", n: "Uniswap", d: 18, bn: "UNIUSDT" }],
    ["0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE", { s: "SHIB-USD", n: "Shiba Inu", d: 18, bn: "SHIBUSDT" }],
    ["0x6982508145454Ce325dDbE47a25d4ec3d2311933", { s: "PEPE-USD", n: "Pepe", d: 18, bn: "PEPEUSDT" }],
  ] },
  bsc: { rpc: "https://bsc-rpc.publicnode.com", coin: { s: "BNB-USD", n: "BNB", d: 18 }, tokens: [
    ["0x55d398326f99059fF775485246999027B3197955", { s: "USDT-USD", n: "Tether (USDT)", d: 18, st: 1 }],
    ["0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", { s: "USDC-USD", n: "USD Coin (USDC)", d: 18, st: 1 }],
    ["0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", { s: "BNB-USD", n: "BNB", d: 18 }],
    ["0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", { s: "BTC-USD", n: "Bitcoin", d: 18 }],
    ["0x2170Ed0880ac9A755fd29B2688956BD959F933F8", { s: "ETH-USD", n: "Ethereum", d: 18 }],
    ["0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE", { s: "XRP-USD", n: "XRP", d: 18 }],
  ] },
};
const WAL_TRON_USDT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const WAL_BN = { "TRX-USD": "TRXUSDT", "SOL-USD": "SOLUSDT", "BNB-USD": "BNBUSDT", "ETH-USD": "ETHUSDT", "BTC-USD": "BTCUSDT", "XRP-USD": "XRPUSDT" };
const WAL_STABLE = new Set(["USDT-USD", "USDC-USD", "DAI-USD"]);

// Gizli bilgiye benzeyen girişleri yakala (kurtarma kelimeleri, özel anahtar)
function walLooksSecret(v) {
  const words = v.trim().split(/\s+/);
  if (words.length >= 12 && words.every((w) => /^[a-z]+$/i.test(w))) return true;
  if (/^(0x)?[0-9a-f]{64}$/i.test(v.trim())) return true;            // EVM / Tron özel anahtarı
  if (/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(v.trim())) return true;   // Solana özel anahtarı (base58, 64 bayt)
  if (/^[5KL][1-9A-HJ-NP-Za-km-z]{50,51}$/.test(v.trim())) return true; // Bitcoin WIF
  return false;
}
function walChain(a) {
  if (/^(bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(a)) return "btc";
  if (/^0x[0-9a-fA-F]{40}$/.test(a)) return "evm";
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a)) return "tron";
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return "sol";
  return null;
}
const walFetchJson = async (url, opt) => { const r = await fetch(url, opt); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
const walRpc = (url, body) => walFetchJson(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const walUnits = (hex, d) => { if (!hex || hex === "0x") return 0; const v = BigInt(hex); return Number(v / 10n ** BigInt(Math.max(0, d - 8))) / 10 ** Math.min(d, 8); };

async function walEvm(addr) {
  const out = [];
  const pad = addr.toLowerCase().replace(/^0x/, "").padStart(64, "0");
  await Promise.all(Object.values(WAL_EVM).map(async (net) => {
    const calls = [{ jsonrpc: "2.0", id: 0, method: "eth_getBalance", params: [addr, "latest"] }]
      .concat(net.tokens.map(([ca], i) => ({ jsonrpc: "2.0", id: i + 1, method: "eth_call", params: [{ to: ca, data: "0x70a08231" + pad }, "latest"] })));
    const res = await walRpc(net.rpc, calls);
    const by = {}; (Array.isArray(res) ? res : []).forEach((x) => { by[x.id] = x.result; });
    const q0 = walUnits(by[0], net.coin.d); if (q0 > 0) out.push({ ...net.coin, q: q0 });
    net.tokens.forEach(([, tk], i) => { const q = walUnits(by[i + 1], tk.d); if (q > 0) out.push({ ...tk, q }); });
  }));
  return out;
}
async function walBtc(addr) {
  const j = await walFetchJson("https://mempool.space/api/address/" + encodeURIComponent(addr));
  const s = (x) => (x ? x.funded_txo_sum - x.spent_txo_sum : 0);
  const q = (s(j.chain_stats) + s(j.mempool_stats)) / 1e8;
  return q > 0 ? [{ s: "BTC-USD", n: "Bitcoin", q }] : [];
}
async function walTron(addr) {
  const j = await walFetchJson("https://api.trongrid.io/v1/accounts/" + encodeURIComponent(addr));
  const a = j && j.data && j.data[0]; if (!a) return [];
  const out = [];
  if (a.balance > 0) out.push({ s: "TRX-USD", n: "TRON", q: a.balance / 1e6 });
  (a.trc20 || []).forEach((o) => { if (o[WAL_TRON_USDT]) { const q = Number(o[WAL_TRON_USDT]) / 1e6; if (q > 0) out.push({ s: "USDT-USD", n: "Tether (USDT)", q, st: 1 }); } });
  return out;
}
async function walSol(addr) {
  const j = await walRpc("https://solana-rpc.publicnode.com", { jsonrpc: "2.0", id: 1, method: "getBalance", params: [addr] });
  const q = j && j.result ? j.result.value / 1e9 : 0;
  return q > 0 ? [{ s: "SOL-USD", n: "Solana", q }] : [];
}
async function walRead(addr) {
  const ch = walChain(addr);
  const list = ch === "btc" ? await walBtc(addr) : ch === "evm" ? await walEvm(addr) : ch === "tron" ? await walTron(addr) : ch === "sol" ? await walSol(addr) : null;
  if (!list) throw new Error("bad");
  const agg = {};  // aynı varlık birden çok zincirde olabilir (ör. USDT): topla
  list.forEach((x) => { if (agg[x.s]) agg[x.s].q += x.q; else agg[x.s] = { ...x }; });
  return { chain: ch, holdings: Object.values(agg) };
}

// ---------------------------------------------------------------- fiyatlar
const WPX = {};
async function walPrices(holdings) {
  holdings.forEach((h) => { if (WAL_STABLE.has(h.s)) WPX[h.s] = 1; });
  const need = holdings.filter((h) => curPrice(h.s) == null && WPX[h.s] == null).map((h) => h.bn || WAL_BN[h.s]).filter(Boolean);
  if (!need.length) return;
  try {
    const j = await walFetchJson("https://api.binance.com/api/v3/ticker/price?symbols=" + encodeURIComponent(JSON.stringify([...new Set(need)])));
    const back = {}; holdings.forEach((h) => { const p = h.bn || WAL_BN[h.s]; if (p) back[p] = h.s; });
    (j || []).forEach((x) => { if (back[x.symbol]) WPX[back[x.symbol]] = +x.price; });
  } catch (e) { /* fiyat yoksa o token eklenmez */ }
}
const walPrice = (s) => { const p = curPrice(s); return p != null ? p : WAL_STABLE.has(s) ? 1 : WPX[s] != null ? WPX[s] : null; };
// Sitede fiyatı olmayan cüzdan tokenları: son okunan fiyat (it.px) yeni fiyat gelene kadar kullanılır
pfPrice = function (it) { const p = walPrice(it.s); return p != null ? p : it.px != null ? it.px : null; };  // eslint-disable-line no-global-assign

// ---------------------------------------------------------------- portföy kayıtları
// Cüzdan kalemi: { s, n, g: "crypto", q, c (bağlandığı andaki fiyat), d, w: adres }
const walMeta = () => { try { return JSON.parse(store.get("pfw")) || {}; } catch (e) { return {}; } };
const walSetMeta = (m) => store.set("pfw", JSON.stringify(m));
function walList() {
  const m = walMeta();
  getPf().forEach((it) => { if (it.w && !m[it.w]) m[it.w] = { chain: walChain(it.w) }; });
  return m;
}
function walApply(addr, holdings) {
  const old = getPf(), keep = old.filter((x) => x.w !== addr), prev = {};
  old.filter((x) => x.w === addr).forEach((x) => { prev[x.s] = x; });
  const added = [], skipped = [];
  holdings.forEach((h) => {
    const p = walPrice(h.s), o = prev[h.s];
    if (p == null && !o) { skipped.push(h.n); return; }
    const it = { s: h.s, n: h.n, g: "crypto", q: +h.q.toPrecision(12), c: o ? o.c : p, d: o ? o.d : pfToday(), w: addr };
    if (curPrice(h.s) == null && p != null) it.px = p; else if (curPrice(h.s) == null && o && o.px != null) it.px = o.px;
    added.push(it);
  });
  setPf(keep.concat(added));
  return { added, skipped };
}
async function walSync(addr, label) {
  const { chain, holdings } = await walRead(addr);
  await walPrices(holdings);
  const r = walApply(addr, holdings);
  const m = walMeta(); m[addr] = { ...(m[addr] || {}), chain, at: Date.now(), ...(label ? { label } : {}) }; walSetMeta(m);
  return r;
}
function walRemove(addr) {
  setPf(getPf().filter((x) => x.w !== addr));
  const m = walMeta(); delete m[addr]; walSetMeta(m);
}
// Sayfa açıldığında eski bakiyeleri sessizce yenile (90 sn'den eskiyse)
let WAL_BUSY = false;
const WAL_TRIED = {};  // başarısız denemeler de 90 sn bekler (sayfa yeniden çizildikçe istek yağmuru olmasın)
async function walAutoRefresh() {
  if (WAL_BUSY) return;
  const now = Date.now(), m = walList();
  const stale = Object.keys(m).filter((a) => (!m[a].at || now - m[a].at > 90000) && !(WAL_TRIED[a] > now - 90000));
  stale.forEach((a) => { WAL_TRIED[a] = now; });
  if (!stale.length) return;
  WAL_BUSY = true;
  let changed = false;
  for (const a of stale) {
    const before = JSON.stringify(getPf().filter((x) => x.w === a).map((x) => [x.s, x.q]));
    try { await walSync(a); } catch (e) { continue; }
    if (JSON.stringify(getPf().filter((x) => x.w === a).map((x) => [x.s, x.q])) !== before) changed = true;
  }
  WAL_BUSY = false;
  if (changed && location.hash === "#/portfoy") renderPortfolio();
  else if (typeof pfRefresh === "function") pfRefresh();
}
const walShort = (a) => (a.length > 16 ? a.slice(0, 8) + "…" + a.slice(-6) : a);
const WAL_CHAIN_NAME = { btc: "Bitcoin", evm: "Ethereum · BNB Chain", tron: "Tron", sol: "Solana" };

// ---------------------------------------------------------------- arayüz
function walPanel() {
  const p = el("section", "panel wal-panel");
  p.append(el("h2", "", t("wal_title")), el("p", "muted", t("wal_intro")));
  const f = el("form", "wal-form");
  const ia = el("input"); ia.placeholder = t("wal_ph"); ia.autocomplete = "off"; ia.spellcheck = false; ia.required = true; ia.setAttribute("aria-label", t("wal_ph"));
  const il = el("input"); il.placeholder = t("wal_label"); il.maxLength = 30; il.setAttribute("aria-label", t("wal_label"));
  const btn = el("button", "btn primary", t("wal_link")); btn.type = "submit";
  const msg = el("p", "acc-msg"); msg.setAttribute("role", "alert");
  f.append(ia, il, btn);
  f.onsubmit = async (e) => {
    e.preventDefault(); msg.className = "acc-msg"; msg.textContent = "";
    const v = ia.value.trim();
    if (walLooksSecret(v)) { ia.value = ""; msg.replaceChildren(ico("warn"), " " + t("wal_e_secret")); msg.className = "acc-msg err"; return; }
    if (!walChain(v)) { msg.textContent = t("wal_e_bad"); msg.className = "acc-msg err"; return; }
    btn.disabled = true; msg.textContent = t("wal_linking");
    try {
      const r = await walSync(v, il.value.trim());
      if (!r.added.length) { msg.textContent = t("wal_e_empty") + (r.skipped.length ? " " + t("wal_skipped", { list: r.skipped.join(", ") }) : ""); msg.className = "acc-msg err"; btn.disabled = false; return; }
      toast(t("wal_done", { n: r.added.length }));
      renderPortfolio();
    } catch (err) { msg.textContent = t("wal_e_fail"); msg.className = "acc-msg err"; btn.disabled = false; }
  };
  p.append(f, msg);
  const m = walList(), addrs = Object.keys(m);
  if (addrs.length) {
    const h = el("h3", "", t("wal_list")), ul = el("ul", "wal-list");
    addrs.forEach((a) => {
      const li = el("li"), info = el("div", "wal-info"), items = getPf().filter((x) => x.w === a);
      info.append(el("b", "", m[a].label || walShort(a)), el("span", "muted", (m[a].label ? walShort(a) + " · " : "") + (WAL_CHAIN_NAME[m[a].chain || walChain(a)] || "")),
        el("span", "muted", items.map((x) => String(x.n).replace(/ \(.*\)$/, "") + " " + nf(x.q, x.q < 1 ? 6 : 2)).join(" · ") + (m[a].at ? " · " + t("wal_updated", { t: ago(new Date(m[a].at).toISOString()) }) : "")));
      const rb = el("button", "btn", t("wal_refresh")); rb.type = "button";
      rb.onclick = async () => { rb.disabled = true; try { await walSync(a); renderPortfolio(); } catch (e) { rb.disabled = false; toast(t("wal_e_fail")); } };
      const xb = el("button", "linkbtn", t("wal_remove")); xb.type = "button";
      xb.onclick = () => { walRemove(a); renderPortfolio(); };
      const act = el("div", "wal-act"); act.append(rb, xb);
      li.append(info, act); ul.append(li);
    });
    p.append(h, ul, el("p", "muted wal-note", t("wal_cost_note")));
  }
  p.append(el("p", "muted wal-note", t("wal_chains") + " " + t("wal_exch")), el("p", "wal-secret", ico("lock"), " " + t("wal_secret")));
  return p;
}
// Cüzdan kalemlerinde düzenle düğmesi yerine "Cüzdan" rozeti (miktar zincirden gelir)
function walDecorateTable(v) {
  v.querySelectorAll("tr[data-pf]").forEach((tr) => {
    const k = tr.dataset.pf, at = k.indexOf("@"); if (at < 0) return;
    const td = tr.lastElementChild; if (!td) return;
    const b = el("span", "wal-badge", t("wal_badge")); b.title = k.slice(at + 1);
    td.replaceChildren(b);
  });
}
const WAL_RENDER0 = renderPortfolio;
renderPortfolio = function () {  // eslint-disable-line no-global-assign
  WAL_RENDER0();
  const v = $("view"); if (!v || location.hash !== "#/portfoy") return;
  walDecorateTable(v);
  const tab = typeof PFM_TAB !== "undefined" ? PFM_TAB : "spot";
  if (tab === "margin") return;
  const panel = walPanel(), add = v.querySelector(".pfx-add"), note = [...v.querySelectorAll(".pf-note")].at(-1);
  if (add) add.after(panel); else if (note) note.before(panel); else v.append(panel);
  walAutoRefresh();
};
