"""Geçmiş veriden öğrenen yön modeli (lojistik regresyon, varlık grubu ve vade başına).

Neden: elle ağırlıklandırılmış teknik skor geçmişte "hep yükselir" kuralını bile geçemedi (kısa vadede %49).
Model, aynı indikatörlerden türetilen ve oynaklığa göre ölçeklenen özelliklerle sonraki `fwd` mumda fiyatın
yükselme olasılığını tahmin eder. Ağırlıklar haftalık olarak research/train.py ile yeniden öğrenilir ve
model/weights.json'a yazılır; aynı dosya sitedeki canlı analizde (analiz.js) de kullanılır.

Sinyal kuralı: olasılık 0.5'ten en az `t` uzaksa ve o yöndeki sinyaller ileriye doğru yürüyen testte
(model test dönemini hiç görmeden) hem %50'yi hem de "hep o yön" kuralını geçtiyse Long/Short; aksi halde Bekle.
"""
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd

from . import extras as ex
from . import indicators as ind
from . import markets as mk
from .signals import score_series

LOOKS = {"1h": (1, 6, 24, 72, 168, 500), "1d": (1, 5, 20, 60, 120, 250), "1wk": (1, 4, 13, 26, 52, 104)}
CLIP = 10.0
WEIGHTS_FILE = Path(__file__).resolve().parents[1] / "model" / "weights.json"


def feature_names(interval: str, market: str | None = None, ext=()) -> list[str]:
    """Temel teknik özellikler; piyasa verilirse o piyasanın bağlam özellikleri (analysis/markets.py), ext verilirse
    ek değişken aileleri de (analysis/extras.py: göreli güç, piyasa genişliği, istatistiksel rejim)."""
    base = ([f"mom_{k}" for k in LOOKS[interval]] + ["ema_20", "ema_50", "ema_200", "rsi14", "rsi2", "macd", "bb",
                                                     "vol_ratio", "dd", "range", "score"])
    return base + (mk.context_names(market) if market else []) + ex.names(ext)


def group_of(symbol: str) -> str:
    """Model grubu = piyasa (kripto, ABD, BIST, emtia, döviz): her piyasa ayrı eğitilir."""
    return mk.market_of(symbol)


def features(df: pd.DataFrame, interval: str) -> pd.DataFrame:
    """Yalnızca o muma kadarki veriyle hesaplanır (analiz.js modelFeatures ile birebir aynı)."""
    c, h, l = df["Close"], df["High"], df["Low"]
    lr = np.log(c).diff()
    vol = lr.rolling(20, min_periods=20).std()
    looks = LOOKS[interval]
    f = pd.DataFrame(index=df.index)
    for k in looks:
        f[f"mom_{k}"] = np.log(c / c.shift(k)) / (vol * math.sqrt(k))
    for n in (20, 50, 200):
        f[f"ema_{n}"] = np.log(c / ind.ema(c, n)) / vol
    f["rsi14"] = (ind.rsi(c, 14) - 50) / 50
    f["rsi2"] = (ind.rsi(c, 2) - 50) / 50
    _, _, hist = ind.macd(c)
    f["macd"] = hist / (c * vol)
    lo, _, up = ind.bollinger(c)
    f["bb"] = ((c - lo) / (up - lo)).clip(-1, 2)
    f["vol_ratio"] = np.log(vol / lr.rolling(120, min_periods=60).std())
    f["dd"] = np.log(c / c.rolling(looks[-2], min_periods=20).max()) / vol
    f["range"] = np.log(h / l) / vol
    f["score"] = score_series(df) / 100
    return f.replace([np.inf, -np.inf], np.nan)[feature_names(interval)]


def with_context(f: pd.DataFrame, interval: str, market: str, ctx: pd.DataFrame | None) -> pd.DataFrame:
    """Temel özelliklere piyasa bağlamını ekler (her mumda o ana kadar bilinen bağlam). rel = kendi momentum − öncü."""
    names = mk.context_names(market)
    out = f.copy()
    a = mk.align(ctx, f.index) if ctx is not None else pd.DataFrame(index=f.index)
    for n in names:
        if n == "rel":
            continue
        out[n] = a[n] if n in a else np.nan
    if "rel" in names:
        out["rel"] = out[f"mom_{LOOKS[interval][2]}"] - out["lead_mom"]
    return out[feature_names(interval, market)]


def context_row(f_last: dict, interval: str, market: str, ctx_values: dict | None) -> list:
    """Canlı tahmin için tek satır: son mumun temel özellikleri + bağlamın son değerleri (analiz.js ile aynı)."""
    ctx_values = ctx_values or {}
    row = dict(f_last)
    for n in mk.context_names(market):
        if n != "rel":
            row[n] = ctx_values.get(n)
    if "rel" in mk.context_names(market):
        own, lead = row.get(f"mom_{LOOKS[interval][2]}"), row.get("lead_mom")
        row["rel"] = None if own is None or lead is None or (isinstance(own, float) and math.isnan(own)) else own - lead
    return [row.get(n) for n in feature_names(interval, market)]


# ---------------------------------------------------------------- eğitim
def fit(X: np.ndarray, y: np.ndarray, C: float = 0.05) -> dict:
    from sklearn.linear_model import LogisticRegression

    X = np.clip(X, -CLIP, CLIP)
    mean, std = X.mean(axis=0), X.std(axis=0)
    std[std == 0] = 1.0
    m = LogisticRegression(C=C, max_iter=1000)
    m.fit((X - mean) / std, y)
    return {"mean": mean.tolist(), "std": std.tolist(), "coef": m.coef_[0].tolist(), "b": float(m.intercept_[0])}


def prob(params: dict, x) -> float | None:
    """Tek satır için yükseliş olasılığı. Eksik özellik eğitim ortalamasıyla doldurulur (ölçeklenmiş 0)."""
    z = params["b"]
    seen = 0
    for v, mu, sd, w in zip(x, params["mean"], params["std"], params["coef"]):
        if v is None or (isinstance(v, float) and math.isnan(v)):
            continue
        seen += 1
        z += w * (max(-CLIP, min(CLIP, float(v))) - mu) / sd
    if seen < len(params["coef"]) / 2:
        return None
    return 1 / (1 + math.exp(-z))


def predict_series(params: dict, X: np.ndarray) -> np.ndarray:
    Xs = (np.clip(X, -CLIP, CLIP) - np.array(params["mean"])) / np.array(params["std"])
    Xs = np.where(np.isnan(Xs), 0.0, Xs)
    return 1 / (1 + np.exp(-(Xs @ np.array(params["coef"]) + params["b"])))


# ---------------------------------------------------------------- sinyal
def load_weights(path: Path = WEIGHTS_FILE) -> dict | None:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def decide(hmodel: dict, group: str, p: float | None) -> dict:
    """p -> {signal, p, hit, base, n}. hit/base: o grup ve yönde ileriye dönük testteki isabet ve 'hep o yön' oranı."""
    g = hmodel["groups"].get(group) or hmodel["groups"].get("all")
    if p is None or g is None:
        return {"signal": "wait", "p": None}
    out = {"p": round(p, 4), "signal": "wait", "group": group if group in hmodel["groups"] else "all"}
    if g.get("qhi") is not None and g.get("qlo") is not None:
        # göreli kural: olasılık, modelin son dönemdeki tahminlerinin üst/alt dilimindeyse (research/train.py)
        side = "long" if p >= g["qhi"] else "short" if p <= g["qlo"] else None
        out["mid"] = round((g["qlo"] + g["qhi"]) / 2, 4)  # yön gücü bu orta noktaya göre ölçülür (run.py edge)
    else:
        t = g.get("t", hmodel["t"])  # grup kendi eşiğini taşıyabilir (research/train.py)
        side = "long" if p >= 0.5 + t else "short" if p <= 0.5 - t else None
    if side:
        st = g["stats"][side]
        out.update({"hit": st["hit"], "base": st["base"], "n": st["n"]})
        if st["ok"]:
            out["signal"] = side
        else:
            out["unreliable"] = side
    return out


# ---------------------------------------------------------------- Borsa İstanbul: model USD fiyatla çalışır
# TL fiyatlar enflasyonla neredeyse hep yükseldiği için model BIST'i (.IS) dolar bazında öğrenir ve tahmin eder;
# böylece "yükseliş" yalnızca enflasyon değil, gerçek değer artışı demektir. Ekranda fiyatlar TL kalır.
FX_SYMBOL = "TRY=X"


def needs_usd(symbol: str) -> bool:
    return str(symbol).upper().endswith(".IS")


def to_usd(df: pd.DataFrame, fx: pd.DataFrame | None) -> pd.DataFrame | None:
    """TL mumları USD'ye çevirir: her mum, o mumun zamanında bilinen son USD/TRY kapanışına bölünür
    (geleceğe bakmaz; kurdan önceki mumlar atılır). analiz.js toUsd ile aynı."""
    if fx is None or fx.empty or df is None or df.empty:
        return None
    rate = fx["Close"].reindex(fx.index.union(df.index)).sort_index().ffill().reindex(df.index)
    out = df.copy()
    for col in ("Open", "High", "Low", "Close"):
        if col in out:
            out[col] = df[col] / rate
    return out[rate.notna()]


def apply(weights: dict | None, horizon: str, symbol: str, df: pd.DataFrame, fx: pd.DataFrame | None = None,
          ctx_values: dict | None = None) -> dict | None:
    if not weights or horizon not in weights.get("horizons", {}):
        return None
    hm = weights["horizons"][horizon]
    usd = needs_usd(symbol)
    if usd:
        df = to_usd(df, fx)
        if df is None or len(df) < 30:
            return None  # kur yoksa TL fiyatla yanlış tahmin yapmaktansa model sinyali verilmez
    interval = hm["interval"]
    f = features(df, interval)
    g = group_of(symbol)
    grp = hm["groups"].get(g) or hm["groups"].get("all") or {}
    params = grp.get("params")
    if not params:
        return None
    row = {k: (None if pd.isna(v) else float(v)) for k, v in f.iloc[-1].items()}
    own = g in hm["groups"]
    cv = (ctx_values or {}).get(g) or {}
    if own and grp.get("market"):  # piyasaya özel formül: bağlam özellikleriyle
        row = dict(zip(feature_names(interval, g), context_row(row, interval, g, cv)))
    row.update(extra_row(df, interval, grp.get("ext") if own else (), cv, row))
    names = grp.get("feats") or feature_names(interval)
    out = decide(hm, g, prob(params, [row.get(n) for n in names]))
    if usd:
        out["usd"] = True
    return out


def extra_row(df: pd.DataFrame, interval: str, ext, cv: dict, row: dict) -> dict:
    """Son mum için ek değişkenler (analysis/extras.py). xs/brd piyasa geneli olduğundan bağlamdan (run.py) gelir."""
    out = {}
    ext = ext or ()
    if "stat" in ext:
        st = ex.stat_frame(df, LOOKS[interval]).iloc[-1]
        out.update({k: (None if pd.isna(v) else float(v)) for k, v in st.items()})
    if "brd" in ext:
        out.update({k: cv.get(k) for k in ex.BRD})
    if "xs" in ext:
        ks, kl = ex.xs_keys(LOOKS[interval])
        out["x_rank"] = ex.rank_in(cv.get("xs"), row.get(ks))
        out["x_rankl"] = ex.rank_in(cv.get("xsl"), row.get(kl))
    return out


def last_moms(df: pd.DataFrame, interval: str) -> tuple[float | None, float | None]:
    """Göreli sıra için son mumdaki kısa ve uzun momentum (features() ile aynı tanım, daha hızlı)."""
    looks = LOOKS[interval]
    c = df["Close"]
    lr = np.log(c).diff()
    vol = lr.rolling(20, min_periods=20).std()
    out = []
    for k in (looks[2], looks[4]):
        v = (np.log(c / c.shift(k)) / (vol * math.sqrt(k))).iloc[-1] if len(c) > k else np.nan
        out.append(None if pd.isna(v) or not np.isfinite(v) else float(v))
    return out[0], out[1]
