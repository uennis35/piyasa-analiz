"""İndikatörleri -100..+100 arası tek bir skora çevirir.

Her indikatör -1..+1 arası bir "bileşen" verir (components). Skor, bileşenlerin ağırlıklı toplamıdır. Hangi
indikatörlerin hangi ağırlıkla kullanılacağı her piyasa ve vade için ayrı seçilir (research/combos.py, geçmiş veride en
tutarlı kombinasyon); seçim yoksa WEIGHTS (eski sabit karışım) kullanılır.

Gerekçeler dile bağlı değildir: {"k": kod, "v": {...}} biçiminde döner, site bunları seçilen dile çevirir.
analyze(): son mum için ayrıntılı analiz. score_series(): her mum için skor (backtest). İkisi aynı skoru verir.
"""
import math

import numpy as np
import pandas as pd

from . import indicators as ind

WEIGHTS = {"trend": 0.35, "macd": 0.25, "rsi": 0.15, "momentum": 0.15, "bollinger": 0.10}
# Tüm bileşenler (sıra önemli: skor bu sırayla toplanır, site/analiz.js de aynı sırayı kullanır)
COMPONENTS = ("trend", "macd", "rsi", "momentum", "bollinger", "stoch", "adx", "cci", "donchian", "ichimoku", "sma")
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


def components_frame(df: pd.DataFrame) -> pd.DataFrame:
    """Her mum için tüm bileşenler (-1..+1), yalnızca o muma kadarki veriyle. Veri yetmeyen yerde NaN."""
    c, h, l = df["Close"], df["High"], df["Low"]
    idx = c.index
    e20, e50, e200 = ind.ema(c, 20), ind.ema(c, 50), ind.ema(c, 200)
    out = {}
    s1, s2, s3 = np.sign(c - e50), np.sign(e20 - e50), np.sign(c - e200)
    has200 = e200.notna()
    out["trend"] = ((s1 + s2 + s3.fillna(0)) / np.where(has200, 3, 2)).where(e50.notna() & e20.notna())

    _, _, hist = ind.macd(c)
    hp = hist.shift(3)
    macd = np.where(hist > 0, 0.6, -0.6) + np.where(hist > hp, 0.4, -0.4)
    out["macd"] = pd.Series(macd, index=idx).where(hist.notna())

    r = ind.rsi(c)
    out["rsi"] = ((r - 50) / 25 - np.where(r >= 75, 0.6, 0) + np.where(r <= 25, 0.6, 0)).clip(-1, 1)

    a = ind.atr(h, l, c)
    roc = c / c.shift(20) - 1
    atr_pct = a / c
    out["momentum"] = (roc / (4 * atr_pct)).clip(-1, 1).where(atr_pct > 0, 0.0)

    lo, _, up = ind.bollinger(c)
    pct_b = ((c - lo) / (up - lo)).where(up > lo, 0.5)
    out["bollinger"] = pd.Series(np.where(pct_b > 1, -1.0, np.where(pct_b < 0, 1.0, 0.0)), index=idx).where(lo.notna())

    k, d = ind.stochastic(h, l, c)
    st = 0.5 * (k - 50) / 50 + 0.5 * (k - d) / 20 - np.where(k >= 80, 0.6, 0) + np.where(k <= 20, 0.6, 0)
    out["stoch"] = st.clip(-1, 1).where(d.notna())

    ax, pdi, mdi = ind.adx(h, l, c)
    sm = pdi + mdi
    out["adx"] = (((pdi - mdi) / sm).where(sm > 0, 0.0) * (ax / 25).clip(upper=1)).where(ax.notna())

    out["cci"] = (ind.cci(h, l, c) / 200).clip(-1, 1)

    hh, ll = ind.donchian(h, l)
    out["donchian"] = (2 * (c - ll) / (hh - ll) - 1).where(hh > ll, 0.0).where(hh.notna())

    tk, kj, sa, sb = ind.ichimoku(h, l)
    top, bot = np.maximum(sa, sb), np.minimum(sa, sb)
    cloud = pd.Series(np.where(c > top, 1.0, np.where(c < bot, -1.0, 0.0)), index=idx)
    out["ichimoku"] = ((cloud + np.sign(tk - kj)) / 2).where(sb.notna() & kj.notna())

    m50, m200 = c.rolling(50).mean(), c.rolling(200).mean()
    out["sma"] = ((np.sign(m50 - m200) + np.sign(c - m200)) / 2).where(m200.notna())
    return pd.DataFrame(out, index=idx)[list(COMPONENTS)]


def _weights(weights: dict | None) -> list:
    w = weights or WEIGHTS
    return [(k, float(w[k])) for k in COMPONENTS if w.get(k)]


def analyze(df: pd.DataFrame, weights: dict | None = None) -> dict:
    """df: Open/High/Low/Close sütunlu, eskiden yeniye sıralı mum verisi.
    weights: bileşen -> ağırlık (piyasa ve vadeye göre seçilmiş kombinasyon); yoksa WEIGHTS.
    Gerekçeler kullanılan indikatörlerden, ağırlığı büyük olandan küçüğe yazılır."""
    if len(df) < MIN_BARS:
        raise ValueError(f"insufficient:{len(df)}")
    c, h, l = df["Close"], df["High"], df["Low"]
    price = float(c.iloc[-1])
    comp = components_frame(df).iloc[-1]
    parts = {k: (0.0 if math.isnan(v) else float(v)) for k, v in comp.items()}
    used = _weights(weights)

    e20, e50, e200 = ind.ema(c, 20).iloc[-1], ind.ema(c, 50).iloc[-1], ind.ema(c, 200).iloc[-1]
    r = float(ind.rsi(c).iloc[-1])
    _, _, hist = ind.macd(c)
    lo, mid, up = (x.iloc[-1] for x in ind.bollinger(c))
    a = float(ind.atr(h, l, c).iloc[-1])
    sk, sd = (float(x.iloc[-1]) for x in ind.stochastic(h, l, c))
    ax, pdi, mdi = (float(x.iloc[-1]) for x in ind.adx(h, l, c))
    cc = float(ind.cci(h, l, c).iloc[-1])
    nd = 2 if price >= 1 else 8  # küçük fiyatlı coinler (ör. PEPE) 0,00 görünmesin
    hn, hp = float(hist.iloc[-1]), float(hist.iloc[-4])
    roc = price / float(c.iloc[-21]) - 1
    atr_pct = a / price

    def why(name):
        if name == "trend":
            out = [{"k": "p_above_ema50" if price > e50 else "p_below_ema50"},
                   {"k": "ema20_above_ema50" if e20 > e50 else "ema20_below_ema50"}]
            if not math.isnan(e200):
                out.append({"k": "p_above_ema200" if price > e200 else "p_below_ema200"})
            return out
        if name == "macd":
            return [{"k": ("macd_pos_" if hn > 0 else "macd_neg_") + ("up" if hn > hp else "down")}]
        if name == "rsi":
            rv = {"rsi": round(r)}
            if r >= 75:
                return [{"k": "rsi_overbought", "v": rv}]
            if r <= 25:
                return [{"k": "rsi_oversold", "v": rv}]
            return [{"k": "rsi_bull" if r > 55 else "rsi_bear" if r < 45 else "rsi_neutral", "v": rv}]
        if name == "momentum":
            v = {"roc": round(1000 * roc) / 10}
            return [{"k": "mom_up" if parts["momentum"] >= 0.25 else "mom_down" if parts["momentum"] <= -0.25 else "mom_flat", "v": v}]
        if name == "bollinger":
            pb = (price - lo) / (up - lo) if up > lo else 0.5
            return [{"k": "bb_above"}] if pb > 1 else [{"k": "bb_below"}] if pb < 0 else [{"k": "bb_inside"}]
        if name == "stoch":
            if math.isnan(sd):
                return []
            v = {"k": round(sk)}
            if sk >= 80:
                return [{"k": "stoch_overbought", "v": v}]
            if sk <= 20:
                return [{"k": "stoch_oversold", "v": v}]
            return [{"k": "stoch_up" if sk > sd else "stoch_down", "v": v}]
        if name == "adx":
            if math.isnan(ax):
                return []
            v = {"adx": round(ax)}
            if ax < 20:
                return [{"k": "adx_weak", "v": v}]
            return [{"k": "adx_up" if pdi > mdi else "adx_down", "v": v}]
        if name == "cci":
            if math.isnan(cc):
                return []
            v = {"cci": round(cc)}
            return [{"k": "cci_high" if cc >= 100 else "cci_low" if cc <= -100 else "cci_mid", "v": v}]
        if name == "donchian":
            x = parts["donchian"]
            return [{"k": "don_top" if x >= 0.6 else "don_bottom" if x <= -0.6 else "don_mid"}]
        if name == "ichimoku":
            if math.isnan(comp["ichimoku"]):
                return []
            tk, kj, sa, sb = (float(x.iloc[-1]) for x in ind.ichimoku(h, l))
            cl = "ichi_above" if price > max(sa, sb) else "ichi_below" if price < min(sa, sb) else "ichi_inside"
            return [{"k": cl}, {"k": "ichi_tk_up" if tk > kj else "ichi_tk_down"}]
        if name == "sma":
            if math.isnan(comp["sma"]):
                return []
            m50, m200 = float(c.rolling(50).mean().iloc[-1]), float(c.rolling(200).mean().iloc[-1])
            return [{"k": "sma_golden" if m50 > m200 else "sma_death"}]
        return []

    reasons, other = [], []
    for name, _w in sorted(used, key=lambda x: -x[1]):  # sıralama kararlı: eşit ağırlıkta COMPONENTS sırası
        reasons += why(name)
    names = {k for k, _ in used}
    for name in COMPONENTS:  # skora girmeyen indikatörler de gösterilir (bu piyasada geçmişte daha az tutarlı)
        if name not in names:
            other += why(name)

    score = round(100 * sum(w * parts[k] for k, w in used))
    return {
        "score": int(score),
        "label": label_for(score),
        "reasons": reasons,
        "other": other,
        "components": {k: round(v, 2) for k, v in parts.items()},
        "used": {k: round(w, 3) for k, w in used},
        "indicators": {
            "rsi": _num(r, 1),
            "macd_hist": _num(hn, 4),
            "ema20": _num(e20, nd),
            "ema50": _num(e50, nd),
            "ema200": _num(e200, nd),
            "atr_pct": _num(100 * atr_pct),
            "roc20_pct": _num(100 * roc),
            "stoch_k": _num(sk, 1),
            "adx": _num(ax, 1),
            "cci": _num(cc, 0),
        },
        "levels": {"support": _num(l.iloc[-20:].min(), nd), "resistance": _num(h.iloc[-20:].max(), nd)},
    }


def score_series(df: pd.DataFrame, weights: dict | None = None) -> pd.Series:
    """Her mumun skoru, yalnızca o muma kadarki veriyle (tüm indikatörler nedensel). İlk MIN_BARS mum NaN.

    score_series(df, w).iloc[-1] == analyze(df, w)["score"] (testle doğrulanır).
    """
    comp = components_frame(df)
    raw = None
    for k, w in _weights(weights):
        term = w * comp[k].fillna(0.0)
        raw = term if raw is None else raw + term
    out = (100 * raw).round()  # pandas round: yarımda çifte yuvarlar, Python round ile aynı
    out.iloc[:MIN_BARS - 1] = np.nan
    return out
