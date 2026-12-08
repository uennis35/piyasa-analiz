"""Araştırma için fiyat arşivi: tüm varlıkların günlük (azami), saatlik (730 gün) ve haftalık mumları.

    python -m research.snapshot OUT_DIR
Çıktı: OUT_DIR/{1d,1h,1wk}.csv.gz (uzun biçim: symbol,time,open,high,low,close,volume).
GitHub Actions'taki "Veri arsivi" iş akışı bunu çalıştırıp 'veri' dalına yazar.
"""
import sys
from pathlib import Path

import pandas as pd
import yfinance as yf

from config import BIST100, RANK_UNIVERSE, SECTIONS

PLAN = {"1d": "max", "1h": "730d", "1wk": "max"}


def symbols() -> list[str]:
    out = []
    for items in list(SECTIONS.values()) + list(RANK_UNIVERSE.values()) + [BIST100]:
        for s, _ in items:
            if s not in out:
                out.append(s)
    return out


def main(out_dir: str) -> int:
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    syms = symbols()
    for interval, period in PLAN.items():
        frames = []
        for i in range(0, len(syms), 20):
            chunk = syms[i:i + 20]
            raw = yf.download(chunk, period=period, interval=interval, auto_adjust=True, group_by="ticker",
                              threads=True, progress=False)
            for s in chunk:
                try:
                    df = raw[s][["Open", "High", "Low", "Close", "Volume"]].dropna(subset=["Close"])
                except KeyError:
                    continue
                if df.empty:
                    continue
                idx = df.index.tz_convert("UTC") if df.index.tz is not None else df.index.tz_localize("UTC")
                frames.append(pd.DataFrame({"symbol": s, "time": idx.strftime("%Y-%m-%dT%H:%M:%SZ"),
                                            "open": df["Open"].values, "high": df["High"].values, "low": df["Low"].values,
                                            "close": df["Close"].values, "volume": df["Volume"].values}))
        allf = pd.concat(frames, ignore_index=True)
        allf.to_csv(out / f"{interval}.csv.gz", index=False, float_format="%.8g")
        print(interval, allf["symbol"].nunique(), "symbols", len(allf), "rows")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "snapshot"))
