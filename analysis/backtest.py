"""Teknik skorun geçmişte işe yarayıp yaramadığını ölçer.

Her mumdaki skor (yalnızca o ana kadarki veriyle) ile sonraki `fwd` mumluk getiri karşılaştırılır.
Not: ardışık mumların ileri getiri pencereleri örtüşür; örnek sayısı bağımsız gözlem sayısından büyük görünür.
"""
import numpy as np
import pandas as pd

from .signals import LABELS, label_for, score_series


def samples(df: pd.DataFrame, fwd: int, weights: dict | None = None) -> pd.DataFrame:
    """Skor ve ileri getiri çiftleri (getirisi bilinmeyen son `fwd` mum hariç). weights: indikatör kombinasyonu."""
    s = score_series(df, weights)
    c = df["Close"]
    ret = c.shift(-fwd) / c - 1
    out = pd.DataFrame({"score": s, "ret": ret}).dropna()
    return out


def summarize(sm: pd.DataFrame) -> dict | None:
    if len(sm) < 30:
        return None
    labels = sm["score"].map(label_for)
    base_mean = float(sm["ret"].mean())
    base_up = float((sm["ret"] > 0).mean())
    buckets = {}
    for lab in LABELS:
        g = sm.loc[labels == lab, "ret"]
        if len(g):
            buckets[lab] = {"n": int(len(g)), "mean": round(100 * float(g.mean()), 3), "up": round(100 * float((g > 0).mean()), 1)}
    # Yön isabeti: skor > 0 iken getiri > 0, skor < 0 iken getiri < 0 (nötr bölge hariç)
    sig = sm[sm["score"].abs() >= 15]
    hit = float((np.sign(sig["score"]) == np.sign(sig["ret"])).mean()) if len(sig) else None
    ic = float(sm["score"].rank().corr(sm["ret"].rank())) if sm["score"].nunique() > 1 else 0.0
    return {
        "n": int(len(sm)),
        "base": {"mean": round(100 * base_mean, 3), "up": round(100 * base_up, 1)},
        "buckets": buckets,
        "hit": round(100 * hit, 1) if hit is not None else None,
        "ic": round(ic, 3),
    }


def evidence(summary: dict | None, score: float) -> dict | None:
    """Bugünkü skorun grubunun geçmişte ne yaptığı (sinyal kutusunda gösterilir)."""
    if not summary:
        return None
    lab = label_for(score)
    b = summary["buckets"].get(lab)
    if not b:
        return None
    return {"label": lab, **b, "base": summary["base"], "ic": summary["ic"]}
