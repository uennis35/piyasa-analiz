"""Fiyat verisi: Yahoo Finance (ücretsiz, anahtar gerekmez) veya çevrimdışı demo verisi."""
import zlib

import numpy as np
import pandas as pd

COLS = ["Open", "High", "Low", "Close"]


def fetch(symbol: str, period: str, interval: str) -> pd.DataFrame:
    import yfinance as yf

    t = yf.Ticker(symbol)
    df = t.history(period=period, interval=interval, auto_adjust=True)
    if df is None or df.empty:
        raise RuntimeError(f"{symbol} için veri gelmedi ({interval})")
    out = df[COLS].dropna()
    try:  # isim ve tür (hisse/kripto/endeks) için; bulunamazsa sorun değil
        out.attrs["meta"] = dict(t.history_metadata or {})
    except Exception:
        out.attrs["meta"] = {}
    return out


def demo(symbol: str, period: str, interval: str) -> pd.DataFrame:
    """İnternet olmadan deneme için rastgele yürüyüş verisi. Gerçek fiyat DEĞİLDİR."""
    n, freq, vol = {"1h": (1500, "h", 0.004), "1d": (500, "D", 0.02), "1wk": (520, "W", 0.045)}[interval]
    rng = np.random.default_rng(zlib.crc32(f"{symbol}{interval}".encode()))
    close = 100 * np.exp(np.cumsum(rng.normal(0.0004, vol, n)))
    spread = np.abs(rng.normal(0, vol / 2, n))
    idx = pd.date_range(end=pd.Timestamp.now(tz="UTC").floor("h"), periods=n, freq=freq)
    op = np.r_[close[0], close[:-1]]
    return pd.DataFrame(
        {"Open": op, "High": np.maximum(op, close) * (1 + spread), "Low": np.minimum(op, close) * (1 - spread), "Close": close},
        index=idx,
    )
