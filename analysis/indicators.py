"""Teknik indikatörler. Hepsi pandas Series alır, Series döndürür."""
import pandas as pd


def ema(s: pd.Series, n: int) -> pd.Series:
    return s.ewm(span=n, adjust=False, min_periods=n).mean()


def rsi(close: pd.Series, n: int = 14) -> pd.Series:
    """Wilder RSI."""
    d = close.diff()
    gain = d.clip(lower=0).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    loss = (-d.clip(upper=0)).ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    out = 100 - 100 / (1 + gain / loss)
    return out.where(loss != 0, 100.0).where(gain.notna())


def macd(close: pd.Series, fast: int = 12, slow: int = 26, signal: int = 9):
    line = ema(close, fast) - ema(close, slow)
    sig = line.ewm(span=signal, adjust=False, min_periods=signal).mean()
    return line, sig, line - sig


def bollinger(close: pd.Series, n: int = 20, k: float = 2.0):
    mid = close.rolling(n).mean()
    sd = close.rolling(n).std(ddof=0)
    return mid - k * sd, mid, mid + k * sd


def atr(high: pd.Series, low: pd.Series, close: pd.Series, n: int = 14) -> pd.Series:
    pc = close.shift(1)
    tr = pd.concat([high - low, (high - pc).abs(), (low - pc).abs()], axis=1).max(axis=1)
    return tr.ewm(alpha=1 / n, adjust=False, min_periods=n).mean()


def stochastic(high: pd.Series, low: pd.Series, close: pd.Series, n: int = 14, k: int = 3, d: int = 3):
    """Yavaş stokastik: %K (n mumluk aralıkta fiyatın yeri, k mumluk ortalama) ve %D (%K'nin d mumluk ortalaması)."""
    hh, ll = high.rolling(n).max(), low.rolling(n).min()
    raw = (100 * (close - ll) / (hh - ll)).where(hh > ll, 50.0).where(hh.notna())
    kk = raw.rolling(k).mean()
    return kk, kk.rolling(d).mean()


def adx(high: pd.Series, low: pd.Series, close: pd.Series, n: int = 14):
    """Wilder ADX ve yön göstergeleri (+DI, -DI)."""
    up, dn = high.diff(), -low.diff()
    pdm = up.where((up > dn) & (up > 0), 0.0).where(up.notna())
    mdm = dn.where((dn > up) & (dn > 0), 0.0).where(dn.notna())
    a = atr(high, low, close, n)
    sm = lambda x: x.ewm(alpha=1 / n, adjust=False, min_periods=n).mean()
    pdi, mdi = 100 * sm(pdm) / a, 100 * sm(mdm) / a
    s = pdi + mdi
    dx = (100 * (pdi - mdi).abs() / s).where(s > 0, 0.0).where(s.notna())
    return sm(dx), pdi, mdi


def cci(high: pd.Series, low: pd.Series, close: pd.Series, n: int = 20) -> pd.Series:
    """Emtia Kanal Endeksi: tipik fiyatın ortalamasından sapması / ortalama mutlak sapma."""
    import numpy as np
    tp = (high + low + close) / 3
    v = tp.to_numpy(dtype=float)
    out = np.full(len(v), np.nan)
    if len(v) >= n:
        w = np.lib.stride_tricks.sliding_window_view(v, n)
        # toplamlar soldan sağa (site/analiz.js ile bit bit aynı sonuç için numpy'nin ikili toplamı kullanılmaz)
        acc = np.zeros(w.shape[0])
        for j in range(n):
            acc = acc + w[:, j]
        m = acc / n
        acc = np.zeros(w.shape[0])
        for j in range(n):
            acc = acc + np.abs(w[:, j] - m)
        md = acc / n
        dev = v[n - 1:] - m
        with np.errstate(divide="ignore", invalid="ignore"):
            out[n - 1:] = np.where(md > 0, dev / (0.015 * md), 0.0)
    return pd.Series(out, index=close.index)


def donchian(high: pd.Series, low: pd.Series, n: int = 20):
    return high.rolling(n).max(), low.rolling(n).min()


def ichimoku(high: pd.Series, low: pd.Series):
    """Tenkan (9), Kijun (26) ve bugüne düşen bulut (26 mum önce hesaplanan Senkou A / B)."""
    mid = lambda k: (high.rolling(k).max() + low.rolling(k).min()) / 2
    tenkan, kijun = mid(9), mid(26)
    return tenkan, kijun, ((tenkan + kijun) / 2).shift(26), mid(52).shift(26)
