"""Veriyi çeker, analiz eder, site/data/latest.json dosyasını yazar.

    python run.py                 # gerçek veri (Yahoo Finance)
    python run.py --demo          # internet gerektirmeyen sahte veriyle deneme
    python run.py --add AAPL      # izleme listesine sembol ekle (önce analiz edilebildiği kontrol edilir)
    python run.py --remove AAPL   # izleme listesinden çıkar
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from analysis import fetch, indicators as ind
from analysis.signals import analyze
from config import ASSETS, HORIZONS

ROOT = Path(__file__).parent
OUT = ROOT / "site" / "data" / "latest.json"
WATCHLIST = ROOT / "watchlist.json"
CHART_BARS = 250
MAX_WATCHLIST = 30
GROUPS = {"CRYPTOCURRENCY": "Kripto", "EQUITY": "Hisse", "ETF": "ETF", "INDEX": "Endeks", "FUTURE": "Vadeli", "CURRENCY": "Döviz"}


def build_asset(asset: dict, get) -> dict:
    horizons, daily = {}, None
    for key, h in HORIZONS.items():
        base = {"name": h["label"], "desc": h["desc"]}
        try:
            df = get(asset["symbol"], h["period"], h["interval"])
            if h["interval"] == "1d":
                daily = df
            horizons[key] = {**base, **analyze(df)}
        except Exception as e:  # tek vade bozulursa diğerleri gösterilsin
            if h["interval"] == "1d":
                raise
            horizons[key] = {**base, "error": str(e)}
    c = daily["Close"]
    nd = 2 if float(c.iloc[-1]) >= 1 else 8
    tail = slice(-CHART_BARS, None)

    def series(s):
        return [None if v != v else round(float(v), nd) for v in s.iloc[tail]]

    meta = daily.attrs.get("meta", {})
    return {
        **asset,
        "name": asset.get("name") or meta.get("shortName") or meta.get("longName") or asset["symbol"],
        "group": asset.get("group") or GROUPS.get(meta.get("instrumentType"), "Hisse"),
        "price": round(float(c.iloc[-1]), nd),
        "change_pct": round(100 * (float(c.iloc[-1]) / float(c.iloc[-2]) - 1), 2),
        "horizons": horizons,
        "chart": {
            "dates": [d.strftime("%Y-%m-%d") for d in c.index[tail]],
            "close": series(c),
            "ema50": series(ind.ema(c, 50)),
            "ema200": series(ind.ema(c, 200)),
        },
    }


def norm(symbol: str) -> str:
    return symbol.strip().upper()


def load_watchlist() -> list:
    return json.loads(WATCHLIST.read_text(encoding="utf-8")) if WATCHLIST.exists() else []


def update_watchlist(watch: list, add: str | None, remove: str | None, get) -> list:
    """Yeni listeyi döndürür. Eklenecek sembol analiz edilemiyorsa ValueError fırlatır."""
    watch = list(watch)
    if remove:
        r = norm(remove)
        watch = [w for w in watch if w["symbol"] != r]
    if add:
        s = norm(add)
        if any(a["symbol"] == s for a in ASSETS + watch):
            return watch
        if len(watch) >= MAX_WATCHLIST:
            raise ValueError(f"İzleme listesi dolu (en fazla {MAX_WATCHLIST}). Önce birini çıkar.")
        try:
            built = build_asset({"symbol": s, "name": None, "group": None}, get)
        except Exception as e:
            raise ValueError(
                f"'{s}' için veri bulunamadı ({e}). Yahoo Finance sembolünü kullan: "
                "AAPL, TSLA, NVDA · BIST için THYAO.IS · coin için SOL-USD"
            ) from e
        watch.append({"symbol": s, "name": built["name"], "group": built["group"]})
    return watch


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--demo", action="store_true")
    ap.add_argument("--add", default="")
    ap.add_argument("--remove", default="")
    args = ap.parse_args()
    get = fetch.demo if args.demo else fetch.fetch

    watch = load_watchlist()
    if args.add.strip() or args.remove.strip():
        try:
            watch = update_watchlist(watch, args.add.strip() or None, args.remove.strip() or None, get)
        except ValueError as e:
            print(f"HATA: {e}")
            return 2
        WATCHLIST.write_text(json.dumps(watch, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"izleme listesi: {[w['symbol'] for w in watch]}")

    assets, errors = [], []
    for a in ASSETS + [{**w, "user": True} for w in watch]:
        try:
            assets.append(build_asset(a, get))
            print(f"ok   {a['symbol']}")
        except Exception as e:  # bir sembol bozulursa diğerleri devam etsin
            errors.append(f"{a['symbol']}: {e}")
            print(f"HATA {a['symbol']}: {e}")
    if not assets:
        print("Hiç veri alınamadı; site güncellenmedi.")
        return 1
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "demo": args.demo, "errors": errors, "assets": assets},
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    print(f"yazıldı: {OUT} ({len(assets)} varlık)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
