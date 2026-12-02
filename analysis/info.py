"""Varlık bilgi kartı: piyasa değeri, hacim, arz, 52 haftalık aralık, F/K…

Kripto: CoinGecko'nun ücretsiz, anahtarsız /coins/markets uç noktası (saatte 2 istek; sitede kaynak gösterilir).
Hisse/endeks/emtia: yfinance Ticker.info (yavaş olduğu için sembol başına günde ~2 kez, sırayla yenilenir).
Sonuçlar .cache/info.json'da saklanır; bir kaynak yanıt vermezse önceki değerler kullanılmaya devam eder.
"""
import json
import re
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

CG_URL = "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page={page}"
UA = "piyasa-analiz/1.0 (+https://github.com/uennis35/piyasa-analiz)"
STOCK_TTL = timedelta(hours=12)
STOCK_PER_RUN = 20

CG_FIELDS = {
    "rank": "market_cap_rank", "market_cap": "market_cap", "mcap_chg": "market_cap_change_percentage_24h",
    "volume": "total_volume", "fdv": "fully_diluted_valuation", "circ": "circulating_supply",
    "total": "total_supply", "max": "max_supply", "high24": "high_24h", "low24": "low_24h",
    "ath": "ath", "ath_chg": "ath_change_percentage", "ath_date": "ath_date", "atl": "atl", "atl_date": "atl_date",
}
YF_FIELDS = {
    "market_cap": "marketCap", "volume": "volume", "avg_volume": "averageVolume", "pe": "trailingPE",
    "fwd_pe": "forwardPE", "eps": "trailingEps", "div_yield": "trailingAnnualDividendYield", "beta": "beta",
    "high52": "fiftyTwoWeekHigh", "low52": "fiftyTwoWeekLow", "shares": "sharesOutstanding",
    "sector": "sector", "industry": "industry", "currency": "currency", "exchange": "fullExchangeName",
}


def _num(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)) and v == v and abs(v) != float("inf"):
        return float(v) if isinstance(v, float) else v
    return None


def coin_base(symbol: str) -> str | None:
    """'BTC-USD' -> 'BTC', 'UNI7083-USD' -> 'UNI'."""
    m = re.fullmatch(r"([A-Z0-9]+?)\d*-USD", symbol)
    return m.group(1) if m else None


def _get_json(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode("utf-8"))


def parse_coingecko(rows: list[dict], bases: set[str]) -> dict[str, dict]:
    """Aynı sembolü taşıyan birden çok coin varsa piyasa değeri en büyüğü (listede ilk gelen) seçilir."""
    out = {}
    for r in rows:
        sym = str(r.get("symbol", "")).upper()
        if sym not in bases or sym in out:
            continue
        d = {}
        for k, src in CG_FIELDS.items():
            v = r.get(src)
            d[k] = v if k.endswith("_date") and isinstance(v, str) else _num(v)
        d["name"] = r.get("name")
        d["cg_id"] = r.get("id")
        if d.get("market_cap") and d.get("volume"):
            d["vol_mcap"] = round(100 * d["volume"] / d["market_cap"], 2)
        out[sym] = d
    return out


def parse_yf(info: dict) -> dict:
    d = {}
    for k, src in YF_FIELDS.items():
        v = info.get(src)
        d[k] = v if isinstance(v, str) else _num(v)
    if d.get("div_yield") is not None:
        d["div_yield"] = round(100 * d["div_yield"], 2)  # oran → yüzde
    return {k: v for k, v in d.items() if v is not None}


def _yf_info(symbol: str) -> dict:
    import yfinance as yf
    return yf.Ticker(symbol).info or {}


def update(symbols: list[str], cache_path: Path, now: datetime | None = None, get_json=_get_json, yf_info=_yf_info) -> dict:
    now = now or datetime.now(timezone.utc)
    try:
        cache = json.loads(cache_path.read_text(encoding="utf-8"))
    except Exception:
        cache = {}
    items = cache.get("items", {})

    coins = {s: coin_base(s) for s in symbols if coin_base(s)}
    if coins:
        bases, found = set(coins.values()), {}
        for page in (1, 2):
            try:
                found.update({k: v for k, v in parse_coingecko(get_json(CG_URL.format(page=page)), bases).items() if k not in found})
            except Exception as e:
                print("uyarı: CoinGecko yanıt vermedi:", e)
                break
            if bases <= set(found):
                break
        for s, b in coins.items():
            if b in found:
                items[s] = {**found[b], "src": "coingecko", "at": now.isoformat(timespec="seconds")}

    def age(s):
        try:
            return now - datetime.fromisoformat(items[s]["at"])
        except Exception:
            return timedelta.max
    others = sorted((s for s in symbols if s not in coins and age(s) > STOCK_TTL), key=age, reverse=True)
    for s in others[:STOCK_PER_RUN]:
        try:
            d = parse_yf(yf_info(s))
        except Exception as e:
            print(f"uyarı: {s} bilgi alınamadı:", e)
            continue
        if d:
            items[s] = {**d, "src": "yahoo", "at": now.isoformat(timespec="seconds")}

    keep = set(symbols)
    items = {k: v for k, v in items.items() if k in keep}
    out = {"generated_at": now.isoformat(timespec="seconds"), "items": items}
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")
    return out
