"""Veriyi çeker, analiz eder, site/data/latest.json dosyasını yazar.

    python run.py          # gerçek veri (Yahoo Finance)
    python run.py --demo   # internet gerektirmeyen sahte veriyle deneme
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from analysis import fetch, indicators as ind
from analysis.signals import analyze
from config import ASSETS, HORIZONS

OUT = Path(__file__).parent / "site" / "data" / "latest.json"
CHART_BARS = 250


def build_asset(asset: dict, get) -> dict:
    horizons, daily = {}, None
    for key, h in HORIZONS.items():
        df = get(asset["symbol"], h["period"], h["interval"])
        if h["interval"] == "1d":
            daily = df
        horizons[key] = {"name": h["label"], "desc": h["desc"], **analyze(df)}
    c = daily["Close"]
    tail = slice(-CHART_BARS, None)

    def series(s):
        return [None if v != v else round(float(v), 2) for v in s.iloc[tail]]

    return {
        **asset,
        "price": round(float(c.iloc[-1]), 2),
        "change_pct": round(100 * (float(c.iloc[-1]) / float(c.iloc[-2]) - 1), 2),
        "horizons": horizons,
        "chart": {
            "dates": [d.strftime("%Y-%m-%d") for d in c.index[tail]],
            "close": series(c),
            "ema50": series(ind.ema(c, 50)),
            "ema200": series(ind.ema(c, 200)),
        },
    }


def main() -> int:
    is_demo = "--demo" in sys.argv
    get = fetch.demo if is_demo else fetch.fetch
    assets, errors = [], []
    for a in ASSETS:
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
            {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "demo": is_demo, "errors": errors, "assets": assets},
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    print(f"yazıldı: {OUT} ({len(assets)} varlık)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
