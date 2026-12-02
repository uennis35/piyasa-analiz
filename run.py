"""Fiyat verisini çeker, analiz eder ve sitenin veri dosyalarını yazar.

    python run.py                 # gerçek veri (Yahoo Finance)
    python run.py --demo          # internet gerektirmeyen sahte veriyle deneme
    python run.py --add AAPL      # izleme listesine sembol ekle (önce analiz edilebildiği kontrol edilir)
    python run.py --remove AAPL   # izleme listesinden çıkar

Yazılan dosyalar (site/data/):
    latest.json          bölüm özetleri, ana ekran sıralaması (5 alım / 5 satım), döviz çapraz kurları, geçmiş başarı
    assets/<sembol>.json  varlık sayfası: vade analizleri, backtest, grafik, birleşik skor ve sinyal
    sentiment.json       korku & açgözlülük endeksleri
    news.json            (news.run yazar) burada haber anındaki fiyat tepkisi eklenir
Önce `python -m news.run` çalışırsa haber skoru teknik skorla birleştirilir; çalışmazsa yalnızca teknik skor kullanılır.
"""
import argparse
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from analysis import backtest, events, fetch, indicators as ind, info, model
from analysis.signals import analyze, label_for, score_series
from config import COMMODITY_TARGET, HORIZONS, RANK_UNIVERSE, RANK_WEIGHTS, SECTION_NEWS_TARGET, SECTIONS

ROOT = Path(__file__).parent
DATA = ROOT / "site" / "data"
WATCHLIST = ROOT / "watchlist.json"
CHART_BARS = 250
SPARK_DAYS = 30
MAX_WATCHLIST = 30
TOP_N = 5
SIGNAL_TH = 15
# Birleşik skor = teknik·w + haber·(1-w). Uzun vadede haberin payı küçük: haber etkisi zamanla söner.
TECH_WEIGHT = {"kisa": 0.7, "orta": 0.75, "uzun": 0.9}
GROUPS = {"CRYPTOCURRENCY": "crypto", "EQUITY": "stock", "ETF": "etf", "INDEX": "index", "FUTURE": "commodity",
          "CURRENCY": "fx"}
OLD_GROUPS = {"Kripto": "crypto", "Hisse": "stock", "ETF": "etf", "Endeks": "index", "Vadeli": "commodity", "Döviz": "fx"}
FX_CCY = ("USD", "EUR", "GBP", "TRY", "JPY", "CHF")
# 1 birim para kaç USD eder: (sembol, ters mi)
FX_USD = {"EUR": ("EURUSD=X", False), "GBP": ("GBPUSD=X", False), "TRY": ("TRY=X", True), "JPY": ("JPY=X", True),
          "CHF": ("CHF=X", True)}


def safe(symbol: str) -> str:
    return re.sub(r"[^A-Za-z0-9-]", "_", symbol)


def nd_for(price: float) -> int:
    return 2 if price >= 1 else 8


def news_target(symbol: str, section: str | None) -> str | None:
    if symbol in COMMODITY_TARGET:
        return COMMODITY_TARGET[symbol]
    if section:
        return SECTION_NEWS_TARGET.get(section)
    if symbol.endswith("-USD"):
        return "crypto"
    if symbol.endswith(".IS"):
        return "bist"
    if symbol.endswith("=X"):
        return None
    if symbol.endswith("=F"):
        return None
    return "us"


def combine(tech: int, news: int | None, horizon: str) -> int:
    if news is None:
        return tech
    w = TECH_WEIGHT[horizon]
    return int(round(w * tech + (1 - w) * news))


def signal_for(score: float) -> str:
    return "long" if score >= SIGNAL_TH else "short" if score <= -SIGNAL_TH else "wait"


# ---------------------------------------------------------------- varlık
def overall_signal(horizons: dict) -> tuple[str, float | None]:
    """Model sinyallerinden genel yön: en az bir vadede güvenilir sinyal olmalı, vadeler çelişmemeli.
    edge: vade ağırlıklı (olasılık − 0,5), yüzde puan."""
    ms = {k: v["model"] for k, v in horizons.items() if v.get("model") and v["model"].get("p") is not None}
    if not ms:
        return "wait", None
    wsum = sum(RANK_WEIGHTS[k] for k in ms)
    edge = round(100 * sum(RANK_WEIGHTS[k] * (m["p"] - 0.5) for k, m in ms.items()) / wsum, 1)
    sigs = {m["signal"] for m in ms.values()}
    if "long" in sigs and "short" not in sigs and edge > 0:
        return "long", edge
    if "short" in sigs and "long" not in sigs and edge < 0:
        return "short", edge
    return "wait", edge


def build_asset(asset: dict, frames: dict, news_scores: dict | None, with_backtest: bool = True,
                weights: dict | None = None) -> dict:
    """frames: vade -> DataFrame (günlük zorunlu). Dönen sözlük varlık sayfasının tamamıdır.
    weights verilirse (model/weights.json) sinyal öğrenen modelden gelir; yoksa eski skor eşiği kullanılır."""
    daily = frames.get("orta")
    if daily is None or len(daily) < 2:
        raise ValueError("no daily data")
    target = news_target(asset["symbol"], asset.get("section"))
    ns = (news_scores or {}).get(target) if target else None
    horizons = {}
    for key, h in HORIZONS.items():
        df = frames.get(key)
        if df is None:
            horizons[key] = {"error": "no_data"}
            continue
        try:
            a = analyze(df)
        except Exception as e:  # tek vade bozulursa diğerleri gösterilsin
            horizons[key] = {"error": str(e)}
            continue
        news = ns[key]["score"] if ns and ns[key]["count"] else None
        comb = combine(a["score"], news, key)
        a.update({"news": news, "combined": comb, "combined_label": label_for(comb), "signal": signal_for(comb),
                  "bars": len(df), "interval": h["interval"], "last_bar": df.index[-1].isoformat()})
        try:
            m = model.apply(weights, key, asset["symbol"], df)
        except Exception:
            m = None
        if m:
            a["model"] = m
            a["signal"] = m["signal"]
        if with_backtest:
            try:
                summ = backtest.summarize(backtest.samples(df, h["fwd"]))
            except Exception:
                summ = None
            a["backtest"] = summ and {**summ, "fwd": h["fwd"], "interval": h["interval"]}
            a["evidence"] = backtest.evidence(summ, a["score"])
        horizons[key] = a
    ok = {k: v for k, v in horizons.items() if "score" in v}
    if not ok:
        raise ValueError("no horizon could be analysed")
    wsum = sum(RANK_WEIGHTS[k] for k in ok)
    composite = int(round(sum(RANK_WEIGHTS[k] * v["combined"] for k, v in ok.items()) / wsum))
    if weights:
        signal, edge = overall_signal(ok)
    else:
        signal, edge = signal_for(composite), None

    c = daily["Close"]
    price = float(c.iloc[-1])
    nd = nd_for(price)
    tail = slice(-CHART_BARS, None)

    def series(s):
        return [None if v != v else round(float(v), nd) for v in s.iloc[tail]]

    meta = daily.attrs.get("meta", {})
    group = asset.get("group") or GROUPS.get(meta.get("instrumentType"), "stock")
    return {
        "symbol": asset["symbol"],
        "name": asset.get("name") or meta.get("shortName") or meta.get("longName") or asset["symbol"],
        "section": asset.get("section"),
        "group": OLD_GROUPS.get(group, group),
        "user": bool(asset.get("user")),
        "news_target": target,
        "price": round(price, nd),
        "change_pct": round(100 * (price / float(c.iloc[-2]) - 1), 2),
        "composite": composite,
        "composite_label": label_for(composite),
        "signal": signal,
        "edge": edge,
        "model_group": model.group_of(asset["symbol"]),
        "horizons": horizons,
        "chart": {
            "dates": [d.strftime("%Y-%m-%d") for d in c.index[tail]],
            "close": series(c),
            "ema50": series(ind.ema(c, 50)),
            "ema200": series(ind.ema(c, 200)),
        },
    }


def summary(a: dict) -> dict:
    """latest.json'daki kısa özet."""
    return {
        **{k: a[k] for k in ("symbol", "name", "section", "group", "user", "price", "change_pct", "composite",
                             "composite_label", "signal", "news_target")},
        "edge": a.get("edge"),
        "file": safe(a["symbol"]),
        "h": {k: ({"t": v["score"], "c": v["combined"], "s": v["signal"],
                   "p": (v.get("model") or {}).get("p")} if "score" in v else None) for k, v in a["horizons"].items()},
        # kartlardaki mini grafik: son 30 günlük kapanış
        "spark": [v for v in ((a.get("chart") or {}).get("close") or [])[-SPARK_DAYS:] if v is not None],
    }


def rank(assets: list[dict], universe: list[str]) -> dict:
    """Her liste her zaman doludur (en fazla TOP_N, havuz küçükse yarısı).
    Önce güvenilir sinyali olanlar (alım için Long, satım için Short) model avantajına (edge) göre;
    yer kalırsa o yöne en çok eğilimli diğer varlıklar ("lean": sinyalleri Bekle olarak gösterilir).
    Model yoksa aynı mantık birleşik skorla."""
    uni = set(universe)
    pool = [a for a in assets if a["symbol"] in uni]
    by_model = any(a.get("edge") is not None for a in pool)

    def score(a):
        v = a.get("edge") if by_model else a.get("composite")
        return 0.0 if v is None else float(v)

    n_side = min(TOP_N, len(pool) // 2)
    pick = lambda a, why: {**summary(a), "pick": why}  # noqa: E731
    buy, used = [], set()
    for a in sorted((a for a in pool if by_model and a["signal"] == "long"), key=score, reverse=True)[:TOP_N]:
        buy.append(pick(a, "signal")); used.add(a["symbol"])
    # yer kalırsa: önce ters sinyali olmayanlar, gerekirse (hepsi tek yöne bakıyorsa) diğerleri; hepsi eğilime göre
    rest = sorted((a for a in pool if a["symbol"] not in used), key=lambda a: (by_model and a["signal"] == "short", -score(a)))
    for a in rest:
        if len(buy) >= n_side:
            break
        buy.append(pick(a, "lean")); used.add(a["symbol"])
    sell = []
    for a in sorted((a for a in pool if by_model and a["signal"] == "short" and a["symbol"] not in used), key=score)[:TOP_N]:
        sell.append(pick(a, "signal")); used.add(a["symbol"])
    rest = sorted((a for a in pool if a["symbol"] not in used), key=lambda a: (by_model and a["signal"] == "long", score(a)))
    for a in rest:
        if len(sell) >= n_side:
            break
        sell.append(pick(a, "lean")); used.add(a["symbol"])
    return {"buy": buy, "sell": sell, "scanned": len(pool), "by": "model" if by_model else "score"}


def market_extra(by_sym: dict, sections: dict) -> dict:
    """Piyasa sayfalarına: her saat taranıp bölümde olmayan coin ve hisseler (BIST: .IS, diğerleri ABD)."""
    shown = {a["symbol"] for items in sections.values() for a in items}
    out = {"crypto": [], "us": [], "bist": []}
    for kind in ("coins", "stocks"):
        for s, _ in RANK_UNIVERSE[kind]:
            if s in by_sym and s not in shown:
                sec = "crypto" if kind == "coins" else ("bist" if s.endswith(".IS") else "us")
                out[sec].append(summary(by_sym[s]))
    return out


def fx_matrix(daily: dict) -> dict | None:
    usd = {"USD": (1.0, 1.0)}
    for ccy, (sym, inv) in FX_USD.items():
        df = daily.get(sym)
        if df is None or len(df) < 2:
            continue
        now, prev = float(df["Close"].iloc[-1]), float(df["Close"].iloc[-2])
        usd[ccy] = (1 / now, 1 / prev) if inv else (now, prev)
    ccys = [c for c in FX_CCY if c in usd]
    if len(ccys) < 2:
        return None
    rates = {a: {b: round(usd[a][0] / usd[b][0], 6) for b in ccys if b != a} for a in ccys}
    chg = {a: {b: round(100 * ((usd[a][0] / usd[b][0]) / (usd[a][1] / usd[b][1]) - 1), 2) for b in ccys if b != a} for a in ccys}
    return {"ccys": ccys, "rates": rates, "change_pct": chg}


def performance(assets: list[dict]) -> dict:
    """Tüm varlıklar üzerinde vade başına geçmiş başarı (ağırlıksız ortalamalar)."""
    out = {}
    for k in HORIZONS:
        bts = [a["horizons"][k].get("backtest") for a in assets if "score" in a["horizons"].get(k, {})]
        bts = [b for b in bts if b]
        hits = [b["hit"] for b in bts if b["hit"] is not None]
        if not bts:
            continue
        buckets = {}
        for b in bts:
            for lab, v in b["buckets"].items():
                x = buckets.setdefault(lab, {"n": 0, "sum": 0.0, "up": 0.0})
                x["n"] += v["n"]
                x["sum"] += v["mean"] * v["n"]
                x["up"] += v["up"] * v["n"]
        out[k] = {
            "assets": len(bts),
            "samples": sum(b["n"] for b in bts),
            "hit": round(sum(hits) / len(hits), 1) if hits else None,
            "ic": round(sum(b["ic"] for b in bts) / len(bts), 3),
            "beat_base": sum(1 for b in bts if b["hit"] is not None and b["hit"] > max(b["base"]["up"], 100 - b["base"]["up"])),
            "buckets": {lab: {"n": v["n"], "mean": round(v["sum"] / v["n"], 3), "up": round(v["up"] / v["n"], 1)}
                        for lab, v in buckets.items()},
            "fwd": HORIZONS[k]["fwd"],
            "interval": HORIZONS[k]["interval"],
        }
    return out


def model_summary(weights: dict | None) -> dict | None:
    """Ana sayfadaki "model ne kadar isabetli" tablosu: vade ve grup başına ileriye dönük test sonuçları."""
    if not weights:
        return None
    return {"trained_at": weights["trained_at"],
            "horizons": {k: {"interval": h["interval"], "fwd": h["fwd"], "t": h["t"],
                             "groups": {g: {**v["stats"], "assets": v["assets"]} for g, v in h["groups"].items()}}
                         for k, h in weights["horizons"].items()}}


# ---------------------------------------------------------------- haber ve duyarlılık
def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def attach_events(news: dict, hourly: dict) -> dict:
    closes = {s: df["Close"] for s, df in hourly.items()}
    scores = {}
    for it in news.get("items", []):
        sym = events.pick_symbol(it, closes)
        if sym and sym not in scores:
            scores[sym] = score_series(hourly[sym])
        try:
            ev = events.event_for(it, closes, scores)
        except Exception:
            ev = None
        it["event"] = ev
    # Uyuşma oranı için 24 saat sonrası gerekir; güncel haberler çok yeni olduğundan son 30 günlük haber geçmişi kullanılır
    hist = [it for it in load_history(NEWS_HISTORY) if it.get("impacts")]
    for it in hist:
        try:
            it["event"] = events.event_for(it, closes, {})
        except Exception:
            it["event"] = None
    news["reactions"] = events.reaction_stats(hist + news.get("items", []), unique=True)
    return news


NEWS_HISTORY = Path(os.environ.get("NEWS_HISTORY", Path(__file__).resolve().parent / ".cache" / "news_history.jsonl"))


def load_history(path: Path) -> list[dict]:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    out = []
    for line in lines:
        try:
            out.append(json.loads(line))
        except ValueError:
            continue
    return out


UA = "piyasa-analiz/1.0 (+https://github.com/uennis35/piyasa-analiz)"


def _get(url: str, timeout: int = 15, accept: str = "application/json") -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8")


def fg_label(v: float) -> str:
    """Korku & açgözlülük bandı (CNN/alternative.me ile aynı eşikler)."""
    return "Extreme Fear" if v < 25 else "Fear" if v < 45 else "Neutral" if v <= 55 else "Greed" if v <= 75 else "Extreme Greed"


def parse_feargreedmeter(html: str) -> dict:
    """feargreedmeter.com ana sayfasındaki Next.js verisinden hisse endeksi; olmazsa meta açıklamasından."""
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    if m:
        try:
            latest = json.loads(m.group(1))["props"]["pageProps"]["data"]["fgi"]["latest"]
            v = int(round(float(latest["now"])))
            prev = latest.get("previous_close")
            return {"value": v, "label": fg_label(v), "prev": int(round(float(prev))) if prev is not None else None,
                    "week": latest.get("one_week_ago"), "month": latest.get("one_month_ago"), "source": "feargreedmeter.com"}
        except (KeyError, TypeError, ValueError):
            pass
    m = re.search(r"currently at (\d+)", html)
    if not m:
        raise ValueError("feargreedmeter: value not found")
    v = int(m.group(1))
    return {"value": v, "label": fg_label(v), "prev": None, "source": "feargreedmeter.com"}


def sentiment(now: datetime, get=_get) -> dict:
    """Kripto: CoinMarketCap anahtarsız açık API (yedek alternative.me). Hisse: feargreedmeter.com."""
    out = {"generated_at": now.isoformat(timespec="seconds")}
    try:
        d = json.loads(get("https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest"))["data"]
        v = int(round(float(d["value"])))
        out["crypto"] = {"value": v, "label": str(d.get("value_classification") or fg_label(v)), "prev": None, "source": "CoinMarketCap"}
        try:
            h = json.loads(get("https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/historical?limit=2"))["data"]
            if len(h) > 1:
                out["crypto"]["prev"] = int(round(float(h[1]["value"])))
        except Exception:
            pass
    except Exception as e:
        out["crypto_error"] = f"CoinMarketCap: {type(e).__name__}"
        try:
            d = json.loads(get("https://api.alternative.me/fng/?limit=2"))["data"]
            out["crypto"] = {"value": int(d[0]["value"]), "label": d[0]["value_classification"],
                             "prev": int(d[1]["value"]) if len(d) > 1 else None, "source": "alternative.me"}
        except Exception as e2:
            out["crypto_error"] += f"; alternative.me: {type(e2).__name__}"
    try:
        out["stocks"] = parse_feargreedmeter(get("https://feargreedmeter.com/", accept="text/html"))
    except Exception as e:
        out["stocks_error"] = f"feargreedmeter: {type(e).__name__}"
    return out


# ---------------------------------------------------------------- izleme listesi
def norm(symbol: str) -> str:
    return symbol.strip().upper()


def load_watchlist() -> list:
    return json.loads(WATCHLIST.read_text(encoding="utf-8")) if WATCHLIST.exists() else []


def section_symbols() -> set:
    return {s for items in SECTIONS.values() for s, _ in items}


def update_watchlist(watch: list, add: str | None, remove: str | None, get) -> list:
    """Yeni listeyi döndürür. Eklenecek sembol analiz edilemiyorsa ValueError fırlatır."""
    watch = list(watch)
    if remove:
        r = norm(remove)
        watch = [w for w in watch if w["symbol"] != r]
    if add:
        s = norm(add)
        if s in section_symbols() or any(w["symbol"] == s for w in watch):
            return watch
        if len(watch) >= MAX_WATCHLIST:
            raise ValueError(f"Watchlist is full (max {MAX_WATCHLIST}). Remove one first.")
        try:
            frames = {k: get(s, h["period"], h["interval"]) for k, h in HORIZONS.items() if k == "orta"}
            built = build_asset({"symbol": s}, frames, None, with_backtest=False)
        except Exception as e:
            raise ValueError(
                f"No data for '{s}' ({e}). Use the Yahoo Finance symbol: AAPL, TSLA, NVDA · THYAO.IS for BIST · SOL-USD for coins"
            ) from e
        watch.append({"symbol": s, "name": built["name"], "group": built["group"]})
    return watch


# ---------------------------------------------------------------- ana akış
def all_assets(watch: list) -> list[dict]:
    seen, out = set(), []
    for sec, items in SECTIONS.items():
        for sym, name in items:
            out.append({"symbol": sym, "name": name, "section": sec, "group": {"crypto": "crypto", "us": "index",
                        "bist": "stock", "commodities": "commodity", "fx": "fx"}[sec]})
            seen.add(sym)
    for w in watch:
        if w["symbol"] not in seen:
            out.append({**w, "section": None, "user": True})
            seen.add(w["symbol"])
    for kind, items in RANK_UNIVERSE.items():
        for sym, name in items:
            if sym not in seen:
                out.append({"symbol": sym, "name": name, "section": None,
                            "group": "crypto" if kind == "coins" else "stock", "rank_only": True})
                seen.add(sym)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--add", default="")
    ap.add_argument("--remove", default="")
    args = ap.parse_args()
    now = datetime.now(timezone.utc)

    watch = load_watchlist()
    if args.add.strip() or args.remove.strip():
        try:
            watch = update_watchlist(watch, args.add.strip() or None, args.remove.strip() or None,
                                     fetch.demo if args.demo else fetch.fetch)
        except ValueError as e:
            print(f"HATA: {e}")
            return 2
        WATCHLIST.write_text(json.dumps(watch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"izleme listesi: {[w['symbol'] for w in watch]}")

    specs = all_assets(watch)
    symbols = [a["symbol"] for a in specs]
    many = fetch.demo_many if args.demo else fetch.fetch_many
    data = {k: many(symbols, h["period"], h["interval"]) for k, h in HORIZONS.items()}
    print("indirilen:", {k: len(v) for k, v in data.items()}, "/", len(symbols))

    news = load_json(DATA / "news.json")
    news_scores = news.get("scores") if news else None
    weights = model.load_weights()
    print("model:", weights["trained_at"] if weights else "yok (eski skor eşiği kullanılıyor)")

    assets, errors = [], []
    (DATA / "assets").mkdir(parents=True, exist_ok=True)
    for spec in specs:
        sym = spec["symbol"]
        try:
            a = build_asset(spec, {k: data[k].get(sym) for k in HORIZONS}, news_scores, weights=weights)
        except Exception as e:  # bir sembol bozulursa diğerleri devam etsin
            errors.append(f"{sym}: {e}")
            print(f"HATA {sym}: {e}")
            continue
        a["generated_at"] = now.isoformat(timespec="seconds")
        a["demo"] = args.demo
        (DATA / "assets" / f"{safe(sym)}.json").write_text(json.dumps(a, ensure_ascii=False), encoding="utf-8")
        assets.append(a)
    if not assets:
        print("Hiç veri alınamadı; site güncellenmedi.")
        return 1

    by_sym = {a["symbol"]: a for a in assets}
    sections = {sec: [summary(by_sym[s]) for s, _ in items if s in by_sym] for sec, items in SECTIONS.items()}
    sections["watch"] = [summary(by_sym[w["symbol"]]) for w in watch if w["symbol"] in by_sym]
    latest = {
        "generated_at": now.isoformat(timespec="seconds"),
        "demo": args.demo,
        "errors": errors,
        "sections": sections,
        "more": market_extra(by_sym, sections),
        "rank": {
            "coins": rank(assets, [s for s, _ in RANK_UNIVERSE["coins"]]),
            "stocks": rank(assets, [s for s, _ in RANK_UNIVERSE["stocks"]]),
        },
        "fx": fx_matrix(data["orta"]),
        "performance": performance(assets),
        "model": model_summary(weights),
        "news_used": bool(news_scores),
        "settings": {"tech_weight": TECH_WEIGHT, "rank_weights": RANK_WEIGHTS, "signal_threshold": SIGNAL_TH,
                     "horizons": {k: {"interval": h["interval"], "period": h["period"], "fwd": h["fwd"]} for k, h in HORIZONS.items()}},
    }
    (DATA / "latest.json").write_text(json.dumps(latest, ensure_ascii=False), encoding="utf-8")
    if weights:  # sitedeki canlı analiz aynı modeli kullanır
        (DATA / "model.json").write_text(json.dumps(weights, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    if news:
        try:
            (DATA / "news.json").write_text(json.dumps(attach_events(news, data["kisa"]), ensure_ascii=False), encoding="utf-8")
        except Exception as e:
            print("uyarı: haber tepkisi hesaplanamadı:", e)
    if not args.demo:
        (DATA / "sentiment.json").write_text(json.dumps(sentiment(now), ensure_ascii=False), encoding="utf-8")
        try:  # bilgi kartı (piyasa değeri, arz, hacim…); bozulsa da analiz yayınlanır
            facts = info.update([a["symbol"] for a in assets], ROOT / ".cache" / "info.json", now)
            (DATA / "info.json").write_text(json.dumps(facts, ensure_ascii=False), encoding="utf-8")
            print("bilgi kartı:", len(facts["items"]), "varlık")
        except Exception as e:
            print("uyarı: bilgi kartı güncellenemedi:", e)
    print(f"yazıldı: {len(assets)} varlık, {len(errors)} hata")
    return 0


if __name__ == "__main__":
    sys.exit(main())
"""Fiyat verisini çeker, analiz eder ve sitenin veri dosyalarını yazar.

    python run.py                 # gerçek veri (Yahoo Finance)
    python run.py --demo          # internet gerektirmeyen sahte veriyle deneme
    python run.py --add AAPL      # izleme listesine sembol ekle (önce analiz edilebildiği kontrol edilir)
    python run.py --remove AAPL   # izleme listesinden çıkar

Yazılan dosyalar (site/data/):
    latest.json          bölüm özetleri, ana ekran sıralaması (5 alım / 5 satım), döviz çapraz kurları, geçmiş başarı
    assets/<sembol>.json  varlık sayfası: vade analizleri, backtest, grafik, birleşik skor ve sinyal
    sentiment.json       korku & açgözlülük endeksleri
    news.json            (news.run yazar) burada haber anındaki fiyat tepkisi eklenir
Önce `python -m news.run` çalışırsa haber skoru teknik skorla birleştirilir; çalışmazsa yalnızca teknik skor kullanılır.
"""
import argparse
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from analysis import backtest, events, fetch, indicators as ind, model
from analysis.signals import analyze, label_for, score_series
from config import COMMODITY_TARGET, HORIZONS, RANK_UNIVERSE, RANK_WEIGHTS, SECTION_NEWS_TARGET, SECTIONS

ROOT = Path(__file__).parent
DATA = ROOT / "site" / "data"
WATCHLIST = ROOT / "watchlist.json"
CHART_BARS = 250
SPARK_DAYS = 30
MAX_WATCHLIST = 30
TOP_N = 5
SIGNAL_TH = 15
# Birleşik skor = teknik·w + haber·(1-w). Uzun vadede haberin payı küçük: haber etkisi zamanla söner.
TECH_WEIGHT = {"kisa": 0.7, "orta": 0.75, "uzun": 0.9}
GROUPS = {"CRYPTOCURRENCY": "crypto", "EQUITY": "stock", "ETF": "etf", "INDEX": "index", "FUTURE": "commodity",
          "CURRENCY": "fx"}
OLD_GROUPS = {"Kripto": "crypto", "Hisse": "stock", "ETF": "etf", "Endeks": "index", "Vadeli": "commodity", "Döviz": "fx"}
FX_CCY = ("USD", "EUR", "GBP", "TRY", "JPY", "CHF")
# 1 birim para kaç USD eder: (sembol, ters mi)
FX_USD = {"EUR": ("EURUSD=X", False), "GBP": ("GBPUSD=X", False), "TRY": ("TRY=X", True), "JPY": ("JPY=X", True),
          "CHF": ("CHF=X", True)}


def safe(symbol: str) -> str:
    return re.sub(r"[^A-Za-z0-9-]", "_", symbol)


def nd_for(price: float) -> int:
    return 2 if price >= 1 else 8


def news_target(symbol: str, section: str | None) -> str | None:
    if symbol in COMMODITY_TARGET:
        return COMMODITY_TARGET[symbol]
    if section:
        return SECTION_NEWS_TARGET.get(section)
    if symbol.endswith("-USD"):
        return "crypto"
    if symbol.endswith(".IS"):
        return "bist"
    if symbol.endswith("=X"):
        return None
    if symbol.endswith("=F"):
        return None
    return "us"


def combine(tech: int, news: int | None, horizon: str) -> int:
    if news is None:
        return tech
    w = TECH_WEIGHT[horizon]
    return int(round(w * tech + (1 - w) * news))


def signal_for(score: float) -> str:
    return "long" if score >= SIGNAL_TH else "short" if score <= -SIGNAL_TH else "wait"


# ---------------------------------------------------------------- varlık
def overall_signal(horizons: dict) -> tuple[str, float | None]:
    """Model sinyallerinden genel yön: en az bir vadede güvenilir sinyal olmalı, vadeler çelişmemeli.
    edge: vade ağırlıklı (olasılık − 0,5), yüzde puan."""
    ms = {k: v["model"] for k, v in horizons.items() if v.get("model") and v["model"].get("p") is not None}
    if not ms:
        return "wait", None
    wsum = sum(RANK_WEIGHTS[k] for k in ms)
    edge = round(100 * sum(RANK_WEIGHTS[k] * (m["p"] - 0.5) for k, m in ms.items()) / wsum, 1)
    sigs = {m["signal"] for m in ms.values()}
    if "long" in sigs and "short" not in sigs and edge > 0:
        return "long", edge
    if "short" in sigs and "long" not in sigs and edge < 0:
        return "short", edge
    return "wait", edge


def build_asset(asset: dict, frames: dict, news_scores: dict | None, with_backtest: bool = True,
                weights: dict | None = None) -> dict:
    """frames: vade -> DataFrame (günlük zorunlu). Dönen sözlük varlık sayfasının tamamıdır.
    weights verilirse (model/weights.json) sinyal öğrenen modelden gelir; yoksa eski skor eşiği kullanılır."""
    daily = frames.get("orta")
    if daily is None or len(daily) < 2:
        raise ValueError("no daily data")
    target = news_target(asset["symbol"], asset.get("section"))
    ns = (news_scores or {}).get(target) if target else None
    horizons = {}
    for key, h in HORIZONS.items():
        df = frames.get(key)
        if df is None:
            horizons[key] = {"error": "no_data"}
            continue
        try:
            a = analyze(df)
        except Exception as e:  # tek vade bozulursa diğerleri gösterilsin
            horizons[key] = {"error": str(e)}
            continue
        news = ns[key]["score"] if ns and ns[key]["count"] else None
        comb = combine(a["score"], news, key)
        a.update({"news": news, "combined": comb, "combined_label": label_for(comb), "signal": signal_for(comb),
                  "bars": len(df), "interval": h["interval"], "last_bar": df.index[-1].isoformat()})
        try:
            m = model.apply(weights, key, asset["symbol"], df)
        except Exception:
            m = None
        if m:
            a["model"] = m
            a["signal"] = m["signal"]
        if with_backtest:
            try:
                summ = backtest.summarize(backtest.samples(df, h["fwd"]))
            except Exception:
                summ = None
            a["backtest"] = summ and {**summ, "fwd": h["fwd"], "interval": h["interval"]}
            a["evidence"] = backtest.evidence(summ, a["score"])
        horizons[key] = a
    ok = {k: v for k, v in horizons.items() if "score" in v}
    if not ok:
        raise ValueError("no horizon could be analysed")
    wsum = sum(RANK_WEIGHTS[k] for k in ok)
    composite = int(round(sum(RANK_WEIGHTS[k] * v["combined"] for k, v in ok.items()) / wsum))
    if weights:
        signal, edge = overall_signal(ok)
    else:
        signal, edge = signal_for(composite), None

    c = daily["Close"]
    price = float(c.iloc[-1])
    nd = nd_for(price)
    tail = slice(-CHART_BARS, None)

    def series(s):
        return [None if v != v else round(float(v), nd) for v in s.iloc[tail]]

    meta = daily.attrs.get("meta", {})
    group = asset.get("group") or GROUPS.get(meta.get("instrumentType"), "stock")
    return {
        "symbol": asset["symbol"],
        "name": asset.get("name") or meta.get("shortName") or meta.get("longName") or asset["symbol"],
        "section": asset.get("section"),
        "group": OLD_GROUPS.get(group, group),
        "user": bool(asset.get("user")),
        "news_target": target,
        "price": round(price, nd),
        "change_pct": round(100 * (price / float(c.iloc[-2]) - 1), 2),
        "composite": composite,
        "composite_label": label_for(composite),
        "signal": signal,
        "edge": edge,
        "model_group": model.group_of(asset["symbol"]),
        "horizons": horizons,
        "chart": {
            "dates": [d.strftime("%Y-%m-%d") for d in c.index[tail]],
            "close": series(c),
            "ema50": series(ind.ema(c, 50)),
            "ema200": series(ind.ema(c, 200)),
        },
    }


def summary(a: dict) -> dict:
    """latest.json'daki kısa özet."""
    return {
        **{k: a[k] for k in ("symbol", "name", "section", "group", "user", "price", "change_pct", "composite",
                             "composite_label", "signal", "news_target")},
        "edge": a.get("edge"),
        "file": safe(a["symbol"]),
        "h": {k: ({"t": v["score"], "c": v["combined"], "s": v["signal"],
                   "p": (v.get("model") or {}).get("p")} if "score" in v else None) for k, v in a["horizons"].items()},
        # kartlardaki mini grafik: son 30 günlük kapanış
        "spark": [v for v in ((a.get("chart") or {}).get("close") or [])[-SPARK_DAYS:] if v is not None],
    }


def rank(assets: list[dict], universe: list[str]) -> dict:
    """Her liste her zaman doludur (en fazla TOP_N, havuz küçükse yarısı).
    Önce güvenilir sinyali olanlar (alım için Long, satım için Short) model avantajına (edge) göre;
    yer kalırsa o yöne en çok eğilimli diğer varlıklar ("lean": sinyalleri Bekle olarak gösterilir).
    Model yoksa aynı mantık birleşik skorla."""
    uni = set(universe)
    pool = [a for a in assets if a["symbol"] in uni]
    by_model = any(a.get("edge") is not None for a in pool)

    def score(a):
        v = a.get("edge") if by_model else a.get("composite")
        return 0.0 if v is None else float(v)

    n_side = min(TOP_N, len(pool) // 2)
    pick = lambda a, why: {**summary(a), "pick": why}  # noqa: E731
    buy, used = [], set()
    for a in sorted((a for a in pool if by_model and a["signal"] == "long"), key=score, reverse=True)[:TOP_N]:
        buy.append(pick(a, "signal")); used.add(a["symbol"])
    # yer kalırsa: önce ters sinyali olmayanlar, gerekirse (hepsi tek yöne bakıyorsa) diğerleri; hepsi eğilime göre
    rest = sorted((a for a in pool if a["symbol"] not in used), key=lambda a: (by_model and a["signal"] == "short", -score(a)))
    for a in rest:
        if len(buy) >= n_side:
            break
        buy.append(pick(a, "lean")); used.add(a["symbol"])
    sell = []
    for a in sorted((a for a in pool if by_model and a["signal"] == "short" and a["symbol"] not in used), key=score)[:TOP_N]:
        sell.append(pick(a, "signal")); used.add(a["symbol"])
    rest = sorted((a for a in pool if a["symbol"] not in used), key=lambda a: (by_model and a["signal"] == "long", score(a)))
    for a in rest:
        if len(sell) >= n_side:
            break
        sell.append(pick(a, "lean")); used.add(a["symbol"])
    return {"buy": buy, "sell": sell, "scanned": len(pool), "by": "model" if by_model else "score"}


def market_extra(by_sym: dict, sections: dict) -> dict:
    """Piyasa sayfalarına: her saat taranıp bölümde olmayan coin ve hisseler (BIST: .IS, diğerleri ABD)."""
    shown = {a["symbol"] for items in sections.values() for a in items}
    out = {"crypto": [], "us": [], "bist": []}
    for kind in ("coins", "stocks"):
        for s, _ in RANK_UNIVERSE[kind]:
            if s in by_sym and s not in shown:
                sec = "crypto" if kind == "coins" else ("bist" if s.endswith(".IS") else "us")
                out[sec].append(summary(by_sym[s]))
    return out


def fx_matrix(daily: dict) -> dict | None:
    usd = {"USD": (1.0, 1.0)}
    for ccy, (sym, inv) in FX_USD.items():
        df = daily.get(sym)
        if df is None or len(df) < 2:
            continue
        now, prev = float(df["Close"].iloc[-1]), float(df["Close"].iloc[-2])
        usd[ccy] = (1 / now, 1 / prev) if inv else (now, prev)
    ccys = [c for c in FX_CCY if c in usd]
    if len(ccys) < 2:
        return None
    rates = {a: {b: round(usd[a][0] / usd[b][0], 6) for b in ccys if b != a} for a in ccys}
    chg = {a: {b: round(100 * ((usd[a][0] / usd[b][0]) / (usd[a][1] / usd[b][1]) - 1), 2) for b in ccys if b != a} for a in ccys}
    return {"ccys": ccys, "rates": rates, "change_pct": chg}


def performance(assets: list[dict]) -> dict:
    """Tüm varlıklar üzerinde vade başına geçmiş başarı (ağırlıksız ortalamalar)."""
    out = {}
    for k in HORIZONS:
        bts = [a["horizons"][k].get("backtest") for a in assets if "score" in a["horizons"].get(k, {})]
        bts = [b for b in bts if b]
        hits = [b["hit"] for b in bts if b["hit"] is not None]
        if not bts:
            continue
        buckets = {}
        for b in bts:
            for lab, v in b["buckets"].items():
                x = buckets.setdefault(lab, {"n": 0, "sum": 0.0, "up": 0.0})
                x["n"] += v["n"]
                x["sum"] += v["mean"] * v["n"]
                x["up"] += v["up"] * v["n"]
        out[k] = {
            "assets": len(bts),
            "samples": sum(b["n"] for b in bts),
            "hit": round(sum(hits) / len(hits), 1) if hits else None,
            "ic": round(sum(b["ic"] for b in bts) / len(bts), 3),
            "beat_base": sum(1 for b in bts if b["hit"] is not None and b["hit"] > max(b["base"]["up"], 100 - b["base"]["up"])),
            "buckets": {lab: {"n": v["n"], "mean": round(v["sum"] / v["n"], 3), "up": round(v["up"] / v["n"], 1)}
                        for lab, v in buckets.items()},
            "fwd": HORIZONS[k]["fwd"],
            "interval": HORIZONS[k]["interval"],
        }
    return out


def model_summary(weights: dict | None) -> dict | None:
    """Ana sayfadaki "model ne kadar isabetli" tablosu: vade ve grup başına ileriye dönük test sonuçları."""
    if not weights:
        return None
    return {"trained_at": weights["trained_at"],
            "horizons": {k: {"interval": h["interval"], "fwd": h["fwd"], "t": h["t"],
                             "groups": {g: {**v["stats"], "assets": v["assets"]} for g, v in h["groups"].items()}}
                         for k, h in weights["horizons"].items()}}


# ---------------------------------------------------------------- haber ve duyarlılık
def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def attach_events(news: dict, hourly: dict) -> dict:
    closes = {s: df["Close"] for s, df in hourly.items()}
    scores = {}
    for it in news.get("items", []):
        sym = events.pick_symbol(it, closes)
        if sym and sym not in scores:
            scores[sym] = score_series(hourly[sym])
        try:
            ev = events.event_for(it, closes, scores)
        except Exception:
            ev = None
        it["event"] = ev
    # Uyuşma oranı için 24 saat sonrası gerekir; güncel haberler çok yeni olduğundan son 30 günlük haber geçmişi kullanılır
    hist = [it for it in load_history(NEWS_HISTORY) if it.get("impacts")]
    for it in hist:
        try:
            it["event"] = events.event_for(it, closes, {})
        except Exception:
            it["event"] = None
    news["reactions"] = events.reaction_stats(hist + news.get("items", []), unique=True)
    return news


NEWS_HISTORY = Path(os.environ.get("NEWS_HISTORY", Path(__file__).resolve().parent / ".cache" / "news_history.jsonl"))


def load_history(path: Path) -> list[dict]:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    out = []
    for line in lines:
        try:
            out.append(json.loads(line))
        except ValueError:
            continue
    return out


UA = "piyasa-analiz/1.0 (+https://github.com/uennis35/piyasa-analiz)"


def _get(url: str, timeout: int = 15, accept: str = "application/json") -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8")


def fg_label(v: float) -> str:
    """Korku & açgözlülük bandı (CNN/alternative.me ile aynı eşikler)."""
    return "Extreme Fear" if v < 25 else "Fear" if v < 45 else "Neutral" if v <= 55 else "Greed" if v <= 75 else "Extreme Greed"


def parse_feargreedmeter(html: str) -> dict:
    """feargreedmeter.com ana sayfasındaki Next.js verisinden hisse endeksi; olmazsa meta açıklamasından."""
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    if m:
        try:
            latest = json.loads(m.group(1))["props"]["pageProps"]["data"]["fgi"]["latest"]
            v = int(round(float(latest["now"])))
            prev = latest.get("previous_close")
            return {"value": v, "label": fg_label(v), "prev": int(round(float(prev))) if prev is not None else None,
                    "week": latest.get("one_week_ago"), "month": latest.get("one_month_ago"), "source": "feargreedmeter.com"}
        except (KeyError, TypeError, ValueError):
            pass
    m = re.search(r"currently at (\d+)", html)
    if not m:
        raise ValueError("feargreedmeter: value not found")
    v = int(m.group(1))
    return {"value": v, "label": fg_label(v), "prev": None, "source": "feargreedmeter.com"}


def sentiment(now: datetime, get=_get) -> dict:
    """Kripto: CoinMarketCap anahtarsız açık API (yedek alternative.me). Hisse: feargreedmeter.com."""
    out = {"generated_at": now.isoformat(timespec="seconds")}
    try:
        d = json.loads(get("https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest"))["data"]
        v = int(round(float(d["value"])))
        out["crypto"] = {"value": v, "label": str(d.get("value_classification") or fg_label(v)), "prev": None, "source": "CoinMarketCap"}
        try:
            h = json.loads(get("https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/historical?limit=2"))["data"]
            if len(h) > 1:
                out["crypto"]["prev"] = int(round(float(h[1]["value"])))
        except Exception:
            pass
    except Exception as e:
        out["crypto_error"] = f"CoinMarketCap: {type(e).__name__}"
        try:
            d = json.loads(get("https://api.alternative.me/fng/?limit=2"))["data"]
            out["crypto"] = {"value": int(d[0]["value"]), "label": d[0]["value_classification"],
                             "prev": int(d[1]["value"]) if len(d) > 1 else None, "source": "alternative.me"}
        except Exception as e2:
            out["crypto_error"] += f"; alternative.me: {type(e2).__name__}"
    try:
        out["stocks"] = parse_feargreedmeter(get("https://feargreedmeter.com/", accept="text/html"))
    except Exception as e:
        out["stocks_error"] = f"feargreedmeter: {type(e).__name__}"
    return out


# ---------------------------------------------------------------- izleme listesi
def norm(symbol: str) -> str:
    return symbol.strip().upper()


def load_watchlist() -> list:
    return json.loads(WATCHLIST.read_text(encoding="utf-8")) if WATCHLIST.exists() else []


def section_symbols() -> set:
    return {s for items in SECTIONS.values() for s, _ in items}


def update_watchlist(watch: list, add: str | None, remove: str | None, get) -> list:
    """Yeni listeyi döndürür. Eklenecek sembol analiz edilemiyorsa ValueError fırlatır."""
    watch = list(watch)
    if remove:
        r = norm(remove)
        watch = [w for w in watch if w["symbol"] != r]
    if add:
        s = norm(add)
        if s in section_symbols() or any(w["symbol"] == s for w in watch):
            return watch
        if len(watch) >= MAX_WATCHLIST:
            raise ValueError(f"Watchlist is full (max {MAX_WATCHLIST}). Remove one first.")
        try:
            frames = {k: get(s, h["period"], h["interval"]) for k, h in HORIZONS.items() if k == "orta"}
            built = build_asset({"symbol": s}, frames, None, with_backtest=False)
        except Exception as e:
            raise ValueError(
                f"No data for '{s}' ({e}). Use the Yahoo Finance symbol: AAPL, TSLA, NVDA · THYAO.IS for BIST · SOL-USD for coins"
            ) from e
        watch.append({"symbol": s, "name": built["name"], "group": built["group"]})
    return watch


# ---------------------------------------------------------------- ana akış
def all_assets(watch: list) -> list[dict]:
    seen, out = set(), []
    for sec, items in SECTIONS.items():
        for sym, name in items:
            out.append({"symbol": sym, "name": name, "section": sec, "group": {"crypto": "crypto", "us": "index",
                        "bist": "stock", "commodities": "commodity", "fx": "fx"}[sec]})
            seen.add(sym)
    for w in watch:
        if w["symbol"] not in seen:
            out.append({**w, "section": None, "user": True})
            seen.add(w["symbol"])
    for kind, items in RANK_UNIVERSE.items():
        for sym, name in items:
            if sym not in seen:
                out.append({"symbol": sym, "name": name, "section": None,
                            "group": "crypto" if kind == "coins" else "stock", "rank_only": True})
                seen.add(sym)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--add", default="")
    ap.add_argument("--remove", default="")
    args = ap.parse_args()
    now = datetime.now(timezone.utc)

    watch = load_watchlist()
    if args.add.strip() or args.remove.strip():
        try:
            watch = update_watchlist(watch, args.add.strip() or None, args.remove.strip() or None,
                                     fetch.demo if args.demo else fetch.fetch)
        except ValueError as e:
            print(f"HATA: {e}")
            return 2
        WATCHLIST.write_text(json.dumps(watch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"izleme listesi: {[w['symbol'] for w in watch]}")

    specs = all_assets(watch)
    symbols = [a["symbol"] for a in specs]
    many = fetch.demo_many if args.demo else fetch.fetch_many
    data = {k: many(symbols, h["period"], h["interval"]) for k, h in HORIZONS.items()}
    print("indirilen:", {k: len(v) for k, v in data.items()}, "/", len(symbols))

    news = load_json(DATA / "news.json")
    news_scores = news.get("scores") if news else None
    weights = model.load_weights()
    print("model:", weights["trained_at"] if weights else "yok (eski skor eşiği kullanılıyor)")

    assets, errors = [], []
    (DATA / "assets").mkdir(parents=True, exist_ok=True)
    for spec in specs:
        sym = spec["symbol"]
        try:
            a = build_asset(spec, {k: data[k].get(sym) for k in HORIZONS}, news_scores, weights=weights)
        except Exception as e:  # bir sembol bozulursa diğerleri devam etsin
            errors.append(f"{sym}: {e}")
            print(f"HATA {sym}: {e}")
            continue
        a["generated_at"] = now.isoformat(timespec="seconds")
        a["demo"] = args.demo
        (DATA / "assets" / f"{safe(sym)}.json").write_text(json.dumps(a, ensure_ascii=False), encoding="utf-8")
        assets.append(a)
    if not assets:
        print("Hiç veri alınamadı; site güncellenmedi.")
        return 1

    by_sym = {a["symbol"]: a for a in assets}
    sections = {sec: [summary(by_sym[s]) for s, _ in items if s in by_sym] for sec, items in SECTIONS.items()}
    sections["watch"] = [summary(by_sym[w["symbol"]]) for w in watch if w["symbol"] in by_sym]
    latest = {
        "generated_at": now.isoformat(timespec="seconds"),
        "demo": args.demo,
        "errors": errors,
        "sections": sections,
        "more": market_extra(by_sym, sections),
        "rank": {
            "coins": rank(assets, [s for s, _ in RANK_UNIVERSE["coins"]]),
            "stocks": rank(assets, [s for s, _ in RANK_UNIVERSE["stocks"]]),
        },
        "fx": fx_matrix(data["orta"]),
        "performance": performance(assets),
        "model": model_summary(weights),
        "news_used": bool(news_scores),
        "settings": {"tech_weight": TECH_WEIGHT, "rank_weights": RANK_WEIGHTS, "signal_threshold": SIGNAL_TH,
                     "horizons": {k: {"interval": h["interval"], "period": h["period"], "fwd": h["fwd"]} for k, h in HORIZONS.items()}},
    }
    (DATA / "latest.json").write_text(json.dumps(latest, ensure_ascii=False), encoding="utf-8")
    if weights:  # sitedeki canlı analiz aynı modeli kullanır
        (DATA / "model.json").write_text(json.dumps(weights, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    if news:
        try:
            (DATA / "news.json").write_text(json.dumps(attach_events(news, data["kisa"]), ensure_ascii=False), encoding="utf-8")
        except Exception as e:
            print("uyarı: haber tepkisi hesaplanamadı:", e)
    if not args.demo:
        (DATA / "sentiment.json").write_text(json.dumps(sentiment(now), ensure_ascii=False), encoding="utf-8")
    print(f"yazıldı: {len(assets)} varlık, {len(errors)} hata")
    return 0


if __name__ == "__main__":
    sys.exit(main())
