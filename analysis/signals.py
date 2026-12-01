"""İndikatörleri -100..+100 arası tek bir skora çevirir ve Türkçe gerekçe üretir."""
import math

import numpy as np
import pandas as pd

from . import indicators as ind

WEIGHTS = {"trend": 0.35, "macd": 0.25, "rsi": 0.15, "momentum": 0.15, "bollinger": 0.10}
MIN_BARS = 60


def label_for(score: float) -> str:
    if score >= 50:
        return "Güçlü Yükseliş"
    if score >= 15:
        return "Yükseliş"
    if score > -15:
        return "Nötr"
    if score > -50:
        return "Düşüş"
    return "Güçlü Düşüş"


def _clip(x: float) -> float:
    return float(max(-1.0, min(1.0, x)))


def _num(x, nd=2):
    return None if x is None or (isinstance(x, float) and math.isnan(x)) else round(float(x), nd)


def analyze(df: pd.DataFrame) -> dict:
    """df: Open/High/Low/Close sütunlu, eskiden yeniye sıralı mum verisi."""
    if len(df) < MIN_BARS:
        raise ValueError(f"yetersiz veri: {len(df)} mum (en az {MIN_BARS})")
    c, h, l = df["Close"], df["High"], df["Low"]
    price = float(c.iloc[-1])

    e20, e50, e200 = ind.ema(c, 20).iloc[-1], ind.ema(c, 50).iloc[-1], ind.ema(c, 200).iloc[-1]
    r = float(ind.rsi(c).iloc[-1])
    _, _, hist = ind.macd(c)
    lo, mid, up = (x.iloc[-1] for x in ind.bollinger(c))
    a = float(ind.atr(h, l, c).iloc[-1])
    reasons, parts = [], {}
    nd = 2 if price >= 1 else 8  # küçük fiyatlı coinler (ör. PEPE) 0,00 görünmesin

    # Trend
    t = [np.sign(price - e50), np.sign(e20 - e50)]
    if not math.isnan(e200):
        t.append(np.sign(price - e200))
    parts["trend"] = float(np.mean(t))
    reasons.append("Fiyat EMA50'nin " + ("üzerinde" if price > e50 else "altında"))
    reasons.append("EMA20, EMA50'nin " + ("üzerinde (yukarı eğilim)" if e20 > e50 else "altında (aşağı eğilim)"))
    if not math.isnan(e200):
        reasons.append("Fiyat EMA200'ün " + ("üzerinde" if price > e200 else "altında"))

    # MACD
    hn, hp = float(hist.iloc[-1]), float(hist.iloc[-4])
    parts["macd"] = (0.6 if hn > 0 else -0.6) + (0.4 if hn > hp else -0.4)
    reasons.append(
        "MACD histogramı " + ("pozitif" if hn > 0 else "negatif") + (", güçleniyor" if hn > hp else ", zayıflıyor")
    )

    # RSI
    s = (r - 50) / 25
    if r >= 75:
        s -= 0.6
        reasons.append(f"RSI {r:.0f}: aşırı alım bölgesi, geri çekilme riski")
    elif r <= 25:
        s += 0.6
        reasons.append(f"RSI {r:.0f}: aşırı satım bölgesi, tepki ihtimali")
    else:
        reasons.append(f"RSI {r:.0f}: " + ("momentum alıcılarda" if r > 55 else "momentum satıcılarda" if r < 45 else "dengede"))
    parts["rsi"] = _clip(s)

    # Momentum (20 mumluk getiri, oynaklığa göre ölçeklenir)
    roc = price / float(c.iloc[-21]) - 1
    atr_pct = a / price
    parts["momentum"] = _clip(roc / (4 * atr_pct)) if atr_pct > 0 else 0.0

    # Bollinger: yalnızca bant dışı uç durumlar
    pct_b = (price - lo) / (up - lo) if up > lo else 0.5
    parts["bollinger"] = -1.0 if pct_b > 1 else 1.0 if pct_b < 0 else 0.0
    if pct_b > 1:
        reasons.append("Fiyat üst Bollinger bandının dışında (aşırı uzama)")
    elif pct_b < 0:
        reasons.append("Fiyat alt Bollinger bandının dışında (aşırı satış)")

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
