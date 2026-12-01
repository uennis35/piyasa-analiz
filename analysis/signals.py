"""İndikatörleri -100..+100 arası tek bir skora çevirir.

Gerekçeler dile bağlı değildir: {"k": kod, "v": {...}} biçiminde döner, site bunları seçilen dile çevirir.
analyze(): son mum için ayrıntılı analiz. score_series(): her mum için skor (backtest). İkisi aynı skoru verir.
"""
import math

import numpy as np
import pandas as pd

from . import indicators as ind

WEIGHTS = {"trend": 0.35, "macd": 0.25, "rsi": 0.15, "momentum": 0.15, "bollinger": 0.10}
MIN_BARS = 60
LABELS = ("strong_down", "down", "neutral", "up", "strong_up")


def label_for(score: float) -> str:
    if score >= 50:
        return "strong_up"
    if score >= 15:
        return "up"
    if score > -15:
        return "neutral"
    if score > -50:
        return "down"
    return "strong_down"


def _clip(x: float) -> float:
    return float(max(-1.0, min(1.0, x)))


def _num(x, nd=2):
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), nd)


def analyze(df: pd.DataFrame) -> dict:
    """df: Open/High/Low/Close sütunlu, eskiden yeniye sıralı mum verisi."""
    if len(df) < MIN_BARS:
        raise ValueError(f"insufficient:{len(df)}")
    c, h, l = df["Close"], df["High"], df["Low"]
    price = float(c.iloc[-1])

    e20, e50, e200 = ind.ema(c, 20).iloc[-1], ind.ema(c, 50).iloc[-1], ind.ema(c, 200).iloc[-1]
    r = float(ind.rsi(c).iloc[-1])
    _, _, hist = ind.macd(c)
    lo, mid, up = (x.iloc[-1] for x in ind.bollinger(c))
    a = float(ind.atr(h, l, c).iloc[-1])
    reasons, parts = [], {}
    nd = 2 if price >= 1 else 8  # küçük fiyatlı coinler (ör. PEPE) 0,00 görünmesin

    t = [np.sign(price - e50), np.sign(e20 - e50)]
    if not math.isnan(e200):
        t.append(np.sign(price - e200))
    parts["trend"] = float(np.mean(t))
    reasons.append({"k": "p_above_ema50" if price > e50 else "p_below_ema50"})
    reasons.append({"k": "ema20_above_ema50" if e20 > e50 else "ema20_below_ema50"})
    if not math.isnan(e200):
        reasons.append({"k": "p_above_ema200" if price > e200 else "p_below_ema200"})

    hn, hp = float(hist.iloc[-1]), float(hist.iloc[-4])
    parts["macd"] = (0.6 if hn > 0 else -0.6) + (0.4 if hn > hp else -0.4)
    reasons.append({"k": ("macd_pos_" if hn > 0 else "macd_neg_") + ("up" if hn > hp else "down")})

    s = (r - 50) / 25
    rv = {"rsi": round(r)}
    if r >= 75:
        s -= 0.6
        reasons.append({"k": "rsi_overbought", "v": rv})
    elif r <= 25:
        s += 0.6
        reasons.append({"k": "rsi_oversold", "v": rv})
    else:
        reasons.append({"k": "rsi_bull" if r > 55 else "rsi_bear" if r < 45 else "rsi_neutral", "v": rv})
    parts["rsi"] = _clip(s)

    roc = price / float(c.iloc[-21]) - 1
    atr_pct = a / price
    parts["momentum"] = _clip(roc / (4 * atr_pct)) if atr_pct > 0 else 0.0

    pct_b = (price - lo) / (up - lo) if up > lo else 0.5
    parts["bollinger"] = -1.0 if pct_b > 1 else 1.0 if pct_b < 0 else 0.0
    if pct_b > 1:
        reasons.append({"k": "bb_above"})
    elif pct_b < 0:
        reasons.append({"k": "bb_below"})

    score = round(100 * sum(WEIGHTS[k] * parts[k] for k in WEIGHTS))
    return {
        "score": int(score),
        "label": label_for(score),
        "reasons": reasons,
        "components": {k: round(v, 2) for k, v in parts.items()},
        "indicators": {
            "rsi": _num(r, 1),
            "macd_hist": _num(hn, 4),
            "ema20": _num(e20, nd),
            "ema50": _num(e50, nd),
            "ema200": _num(e200, nd),
            "atr_pct": _num(100 * atr_pct),
            "roc20_pct": _num(100 * roc),
        },
        "levels": {"support": _num(l.iloc[-20:].min(), nd), "resistance": _num(h.iloc[-20:].max(), nd)},
    }


def score_series(df: pd.DataFrame) -> pd.Series:
    """Her mumun skoru, yalnızca o muma kadarki veriyle (tüm indikatörler nedensel). İlk MIN_BARS mum NaN.

    score_series(df).iloc[-1] == analyze(df)["score"] (testle doğrulanır).
    """
    c, h, l = df["Close"], df["High"], df["Low"]
    e20, e50, e200 = ind.ema(c, 20), ind.ema(c, 50), ind.ema(c, 200)
    r = ind.rsi(c)
    _, _, hist = ind.macd(c)
    lo, _, up = ind.bollinger(c)
    a = ind.atr(h, l, c)

    s1, s2, s3 = np.sign(c - e50), np.sign(e20 - e50), np.sign(c - e200)
    has200 = e200.notna()
    trend = ((s1 + s2 + s3.fillna(0)) / np.where(has200, 3, 2)).where(e50.notna() & e20.notna())

    hp = hist.shift(3)
    macd = np.where(hist > 0, 0.6, -0.6) + np.where(hist > hp, 0.4, -0.4)
    macd = pd.Series(macd, index=c.index).where(hist.notna())

    rs = (r - 50) / 25 - np.where(r >= 75, 0.6, 0) + np.where(r <= 25, 0.6, 0)
    rsi = rs.clip(-1, 1)

    roc = c / c.shift(20) - 1
    atr_pct = a / c
    mom = (roc / (4 * atr_pct)).clip(-1, 1).where(atr_pct > 0, 0.0)

    width_ok = up > lo
    pct_b = ((c - lo) / (up - lo)).where(width_ok, 0.5)
    boll = pd.Series(np.where(pct_b > 1, -1.0, np.where(pct_b < 0, 1.0, 0.0)), index=c.index).where(lo.notna())

    raw = 100 * (WEIGHTS["trend"] * trend + WEIGHTS["macd"] * macd + WEIGHTS["rsi"] * rsi
                 + WEIGHTS["momentum"] * mom + WEIGHTS["bollinger"] * boll)
    out = raw.round()  # pandas round: yarımda çifte yuvarlar, Python round ile aynı
    out.iloc[:MIN_BARS - 1] = np.nan
    return out
