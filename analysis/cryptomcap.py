"""Toplam kripto piyasa değeri: CoinGecko'nun ücretsiz, anahtarsız /global uç noktası.

Her çalıştırmada (saatte bir) güncel toplam piyasa değeri, 24 saatlik hacim ve BTC hakimiyeti alınır;
günlük seriye bugünün değeri yazılır, son 8 günün saatlik değerleri ayrıca tutulur.
Geçmiş ücretsiz planda yok: seri ilk kez kurulurken en büyük 10 coinin son 365 günlük piyasa değeri toplanıp
bugünkü "toplam / ilk 10" oranıyla ölçeklenir. Bu noktalar "tahmin" olarak işaretlenir ve sitede kesikli çizilir.
Sonuçlar .cache/crypto_mcap.json'da saklanır; kaynak yanıt vermezse önceki değerler yayınlanmaya devam eder.
"""
import json
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from analysis.info import _get_json

GLOBAL_URL = "https://api.coingecko.com/api/v3/global"
TOP_URL = "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=10&page=1"
CHART_URL = "https://api.coingecko.com/api/v3/coins/{id}/market_chart?vs_currency=usd&days=365&interval=daily"
MIN_DAYS = 300  # geçmişi bundan kısa coin (yeni listelenmiş) toplama girmez
BACKFILL_RETRY = timedelta(hours=12)
HOURLY_KEEP = timedelta(days=8)
DAILY_KEEP = 800


def parse_global(j: dict) -> dict:
    d = (j or {}).get("data") or {}
    tot = (d.get("total_market_cap") or {}).get("usd")
    if not isinstance(tot, (int, float)) or tot <= 0:
        raise ValueError("global: toplam piyasa değeri yok")
    pct = d.get("market_cap_percentage") or {}
    return {"total": float(tot), "vol24": (d.get("total_volume") or {}).get("usd"),
            "chg24": d.get("market_cap_change_percentage_24h_usd"), "btc_dom": pct.get("btc"), "eth_dom": pct.get("eth")}


def backfill(total_now: float, get_json=_get_json, sleep=time.sleep) -> dict[str, float]:
    """En büyük 10 coinin günlük piyasa değeri toplamı, bugünkü toplam/ilk-10 oranıyla ölçeklenmiş -> {tarih: değer}."""
    top = get_json(TOP_URL)
    used_now, sums = 0.0, {}
    for i, c in enumerate(top):
        if i:
            sleep(6)  # ücretsiz planın dakikalık sınırını aşmamak için
        rows = get_json(CHART_URL.format(id=c["id"])).get("market_caps") or []
        day: dict[str, float] = {}
        for ms, v in rows:
            if v:
                day[datetime.fromtimestamp(ms / 1000, timezone.utc).strftime("%Y-%m-%d")] = float(v)
        if len(day) < MIN_DAYS or not c.get("market_cap"):
            continue  # eksik günleri olan coin toplamı yapay biçimde oynatmasın
        used_now += float(c["market_cap"])
        for k, v in day.items():
            sums[k] = sums.get(k, 0.0) + v
    if used_now <= 0:
        raise ValueError("ilk 10 coinin geçmişi yok")
    ratio = total_now / used_now
    return {k: round(v * ratio) for k, v in sums.items()}


def update(cache_path: Path, now: datetime | None = None, get_json=_get_json, sleep=time.sleep) -> dict | None:
    now = now or datetime.now(timezone.utc)
    try:
        cache = json.loads(cache_path.read_text(encoding="utf-8"))
    except Exception:
        cache = {}
    daily: dict[str, list] = {d: [v, e] for d, v, e in cache.get("daily", [])}
    hourly: list = cache.get("hourly", [])
    try:
        g = parse_global(get_json(GLOBAL_URL))
    except Exception as e:
        print("uyarı: CoinGecko /global yanıt vermedi:", e)
        g = None
    if g:
        today = now.strftime("%Y-%m-%d")
        real_days = sum(1 for v, e in daily.values() if not e)
        tried = cache.get("backfill_tried")
        due = not tried or now - datetime.fromisoformat(tried) > BACKFILL_RETRY
        if real_days < 30 and not any(e for _, e in daily.values()) and due:
            cache["backfill_tried"] = now.isoformat(timespec="seconds")
            try:
                for d, v in backfill(g["total"], get_json, sleep).items():
                    if d < today and d not in daily:
                        daily[d] = [v, 1]
                print("kripto piyasa değeri: geçmiş tahmini eklendi")
            except Exception as e:
                print("uyarı: kripto piyasa değeri geçmişi alınamadı:", e)
        daily[today] = [round(g["total"]), 0]
        stamp = now.replace(minute=0, second=0, microsecond=0).isoformat(timespec="minutes")
        hourly = [h for h in hourly if h[0] != stamp] + [[stamp, round(g["total"])]]
        cutoff = (now - HOURLY_KEEP).isoformat(timespec="minutes")
        hourly = [h for h in hourly if h[0] >= cutoff]
        cache.update({k: g[k] for k in ("total", "vol24", "chg24", "btc_dom", "eth_dom")})
        cache["generated_at"] = now.isoformat(timespec="seconds")
    if not cache.get("total"):
        return None
    cache["daily"] = [[d, v, e] for d, (v, e) in sorted(daily.items())][-DAILY_KEEP:]
    cache["hourly"] = hourly
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_path.write_text(json.dumps(cache, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return {k: v for k, v in cache.items() if k != "backfill_tried"}
