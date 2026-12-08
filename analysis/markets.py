"""Piyasalar ve piyasa bağlamı: her piyasa kendi formülüyle analiz edilir.

Neden: Borsa İstanbul, ABD borsası, kripto, emtia ve döviz aynı kurallarla hareket etmez. Örneğin BIST'te dolar/TL
ve endeksin kendisi hisseleri sürükler, kriptoda Bitcoin, ABD'de S&P 500. Model bu yüzden her piyasa için ayrı
eğitilir ve her piyasanın kendi "bağlam" özellikleri vardır (research/study.py bunları geçmiş veriyle ölçer):

  lead_*   piyasanın öncüsünün (endeks/BTC) momentumu ve son şokun yönü
  rel      varlığın öncüye göre göreli gücü
  try_*    (BIST) dolar/TL momentumu
  glob_*   (BIST) S&P 500 momentumu (tarih çalışması: ABD'nin günlük hareketi ertesi gün BIST'e güçlü geçiyor)
  usd_*    (emtia, döviz) doların genel gücü (EUR/USD'nin tersi)
  risk_*   (emtia, döviz) risk iştahı (S&P 500 momentumu)

Bağlam yalnızca o muma kadar bilinen verilerle hesaplanır (geleceğe bakmaz). Canlı analizde (analiz.js) bağlamın son
değerleri model.json'daki "context" alanından okunur, böylece tarayıcı da aynı formülü kullanır.
"""
import math

import numpy as np
import pandas as pd

MARKETS = ("crypto", "us", "bist", "commodity", "fx")


def market_of(symbol: str) -> str:
    s = str(symbol).upper()
    if s.endswith("-USD") or s.endswith("USDT"):
        return "crypto"
    if s.endswith("=X"):
        return "fx"
    if s.endswith("=F"):
        return "commodity"
    if s.endswith(".IS"):
        return "bist"
    return "us"


# Her piyasanın bağlam kaynakları: (ad, sembol, işaret). "lead" öncü varlıktır; şok ve göreli güç ondan hesaplanır.
CONTEXT = {
    "crypto": [("lead", "BTC-USD", 1)],
    "us": [("lead", "^GSPC", 1)],
    "bist": [("lead", "XU100.IS", 1), ("try", "TRY=X", 1), ("glob", "^GSPC", 1)],  # ABD dünkü hareketi BIST'i ertesi gün sürükler
    "commodity": [("usd", "EURUSD=X", -1), ("risk", "^GSPC", 1)],
    "fx": [("usd", "EURUSD=X", -1), ("risk", "^GSPC", 1)],
}
SHOCK_Z = 3.0      # şok: o günkü getiri, son 60 mumun oynaklığının 3 katından büyükse
SHOCK_WIN = 60


def context_symbols() -> set[str]:
    return {s for items in CONTEXT.values() for _, s, _ in items}


def context_names(market: str) -> list[str]:
    out = []
    for name, _, _ in CONTEXT.get(market, []):
        out += [f"{name}_mom", f"{name}_mom_s"]
        if name == "lead":
            out += ["lead_shock", "rel"]
        if name == "glob":
            out += ["glob_r1"]
    return out


def _mom(c: pd.Series, k: int) -> pd.Series:
    lr = np.log(c).diff()
    vol = lr.rolling(20, min_periods=20).std()
    return np.log(c / c.shift(k)) / (vol * math.sqrt(k))


def shocks(c: pd.Series) -> pd.Series:
    """Her mum için şok yönü: +1 / -1 (o mum bir şoktu) ya da 0. Oynaklık önceki mumlardan (geleceğe bakmaz)."""
    lr = np.log(c).diff()
    sd = lr.rolling(SHOCK_WIN, min_periods=30).std().shift(1)
    z = lr / sd
    return np.sign(z).where(z.abs() >= SHOCK_Z, 0.0).fillna(0.0)


def _shock_decay(c: pd.Series, half: int) -> pd.Series:
    """Son şokun yönü, aradan geçen mum sayısıyla sönerek: yön × 0.5^(geçen mum / half)."""
    s = shocks(c).to_numpy()
    out = np.zeros(len(s))
    last, since = 0.0, 10 ** 6
    for i, v in enumerate(s):
        if v != 0:
            last, since = v, 0
        else:
            since += 1
        out[i] = last * 0.5 ** (since / half) if last else 0.0
    return pd.Series(out, index=c.index)


def context_frame(market: str, interval: str, prices: dict, looks: tuple, to_usd=None) -> pd.DataFrame | None:
    """Piyasanın bağlam özellikleri, öncü varlıkların kendi zaman damgalarında. prices: sembol -> OHLC DataFrame."""
    k_long, k_short = looks[2], looks[1]
    cols = {}
    for name, sym, sign in CONTEXT.get(market, []):
        df = prices.get(sym)
        if df is None or len(df) < 30:
            continue
        if sym.endswith(".IS") and to_usd is not None:
            df = to_usd(df, prices.get("TRY=X"))
            if df is None or len(df) < 30:
                continue
        c = df["Close"]
        cols[f"{name}_mom"] = sign * _mom(c, k_long)
        cols[f"{name}_mom_s"] = sign * _mom(c, k_short)
        if name == "lead":
            cols["lead_shock"] = _shock_decay(c, k_short)
        if name == "glob":  # son mumun hareketi (ertesi gün geçişi)
            cols["glob_r1"] = sign * _mom(c, 1)
    if not cols:
        return None
    f = pd.DataFrame(cols).sort_index()
    return f.replace([np.inf, -np.inf], np.nan).ffill()


def align(ctx: pd.DataFrame, index: pd.DatetimeIndex) -> pd.DataFrame:
    """Bağlamı varlığın mumlarına hizalar: her mumda o ana kadar bilinen son bağlam değeri."""
    u = ctx.reindex(ctx.index.union(index)).sort_index().ffill()
    return u.reindex(index)


def last_values(ctx: pd.DataFrame | None) -> dict:
    """Canlı tahmin için bağlamın son değerleri (JSON'a yazılır)."""
    if ctx is None or ctx.empty:
        return {}
    row = ctx.iloc[-1]
    out = {k: (None if pd.isna(v) else round(float(v), 6)) for k, v in row.items()}
    out["_t"] = ctx.index[-1].isoformat()
    return out
