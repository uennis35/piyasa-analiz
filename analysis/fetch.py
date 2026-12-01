"""Fiyat verisi: Yahoo Finance (ücretsiz, anahtar gerektirmez) veya çevrimdışı demo verisi."""
import zlib

import numpy as np
import pandas as pd

COLS = ["Open", "High", "Low", "Close"]
CHUNK = 40


def _utc(df: pd.DataFrame) -> pd.DataFrame:
    idx = df.index
    df.index = idx.tz_convert("UTC") if idx.tz is not None else idx.tz_localize("UTC")
    return df


def fetch(symbol: str, period: str, interval: str) -> pd.DataFrame:
    """Tek sembol; isim ve tür bilgisiyle (izleme listesine eklerken kullanılır)."""
    import yfinance as yf

    t = yf.Ticker(symbol)
    df = t.history(period=period, interval=interval, auto_adjust=True)
    if df is None or df.empty:
        raise RuntimeError(f"no data for {symbol} ({interval})")
    out = _utc(df[COLS].dropna())
    # Yalnızca düz metin alanlar: metadata içindeki tablolar (tradingPeriods) pandas işlemlerini bozar.
    try:
        meta = t.history_metadata or {}
    except Exception:
        meta = {}
    out.attrs["meta"] = {k: meta[k] for k in ("shortName", "longName", "instrumentType") if isinstance(meta.get(k), str)}
    return out


def fetch_many(symbols: list[str], period: str, interval: str) -> dict[str, pd.DataFrame]:
    """Birçok sembolü toplu indirir. Verisi gelmeyen semboller sonuçta yer almaz."""
    import yfinance as yf

    out = {}
    for i in range(0, len(symbols), CHUNK):
        chunk = symbols[i:i + CHUNK]
        try:
            raw = yf.download(chunk, period=period, interval=interval, auto_adjust=True, group_by="ticker",
                              threads=True, progress=False)
        except Exception:
            continue
        if raw is None or raw.empty:
            continue
        for s in chunk:
            try:
                df = raw[s][COLS] if isinstance(raw.columns, pd.MultiIndex) else raw[COLS]
            except KeyError:
                continue
            df = df.dropna()
            if len(df):
                out[s] = _utc(df.copy())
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


def demo_many(symbols: list[str], period: str, interval: str) -> dict[str, pd.DataFrame]:
    return {s: demo(s, period, interval) for s in symbols}
