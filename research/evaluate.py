"""Yön tahmininin doğruluğunu dürüstçe ölçer (ileriye doğru yürüyen test, geleceğe bakmadan).

    python -m research.evaluate DATA_DIR [1d|1h|1wk]

Her test bloğu için model yalnızca o bloktan ÖNCEKİ verilerle eğitilir. Karşılaştırma ölçütü %50 değil,
"eğitim döneminde çoğunluk hangi yöndeyse hep onu tahmin et" kuralıdır (boğa piyasasında bu tek başına %55+ verir).
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from analysis import extras as ex
from analysis import markets as mk
from analysis.model import FX_SYMBOL, LOOKS, features as _features, group_of, needs_usd, to_usd, with_context

# vade -> (ileri bakış mum sayısı, test bloğu, en eski tarih)
SETUP = {"1d": (20, "YS", "2012-01-01"), "1h": (24, "QS", "2024-01-01"), "1wk": (12, "YS", "2008-01-01")}
GROUPS = ("crypto", "stock", "index", "commodity", "fx")


def load(data_dir: str, interval: str) -> dict[str, pd.DataFrame]:
    d = pd.read_csv(Path(data_dir) / f"{interval}.csv.gz")
    d["time"] = pd.to_datetime(d["time"], utc=True)
    out = {}
    for s, g in d.groupby("symbol"):
        g = g.set_index("time").sort_index()
        g = g[~g.index.duplicated(keep="last")]
        g = g.rename(columns=str.capitalize)[["Open", "High", "Low", "Close", "Volume"]]
        out[s] = g[(g["Close"] > 0)]
    return out


def dataset(prices: dict, interval: str, context: bool = False, extras: bool = False) -> pd.DataFrame:
    """context=True: her varlığa kendi piyasasının bağlam özellikleri de eklenir (analysis/markets.py).
    extras=True: ek değişken aileleri de (analysis/extras.py: istatistiksel rejim, göreli güç, piyasa genişliği)."""
    fwd, _, start = SETUP[interval]
    rows = []
    fx = prices.get(FX_SYMBOL)
    ctx = {m: mk.context_frame(m, interval, prices, LOOKS[interval], to_usd) for m in mk.MARKETS} if context else {}
    for s, df in prices.items():
        if needs_usd(s):  # BIST: özellikler ve hedef getiri USD fiyattan (bkz. analysis/model.py)
            df = to_usd(df, fx)
            if df is None:
                continue
        if len(df) < 300:
            continue
        f = _features(df, interval)
        if context:
            f = with_context(f, interval, group_of(s), ctx.get(group_of(s)))
        if extras:
            f = f.join(ex.stat_frame(df, LOOKS[interval]))
        f["ret"] = df["Close"].shift(-fwd) / df["Close"] - 1
        f["symbol"] = s
        f["group"] = group_of(s)
        f = f[f.index >= pd.Timestamp(start, tz="UTC")]
        rows.append(f)
    out = pd.concat(rows).sort_index(kind="stable")
    if extras:  # göreli sıra ve genişlik, hedefi henüz bilinmeyen son mumlar dahil tüm varlıklar arasında
        out = ex.add_cross_section(out, LOOKS[interval])
    return out.dropna(subset=["ret"])


def walk_forward(data: pd.DataFrame, interval: str, model_fn, feats: list[str], by_group=True):
    """Her blok için önceki tüm verilerle eğit, blokta tahmin et. Döndürür: test satırları + p (yükseliş olasılığı)."""
    fwd, freq, _ = SETUP[interval]
    data = data.dropna(subset=feats)
    blocks = pd.date_range(data.index.min().normalize(), data.index.max(), freq=freq, tz="UTC")
    out = []
    keys = GROUPS if by_group else (None,)
    for b0, b1 in zip(blocks[2:-1], blocks[3:]):
        for g in keys:
            d = data if g is None else data[data["group"] == g]
            # eğitimde hedefi bloğun başlangıcından önce kesinleşen satırlar (fwd mum boşluk) kullanılır
            train = d[d.index < b0 - pd.Timedelta(0)]
            train = train.iloc[: max(0, len(train) - fwd * train["symbol"].nunique())]
            test = d[(d.index >= b0) & (d.index < b1)]
            if len(train) < 2000 or test.empty:
                continue
            y = (train["ret"] > 0).astype(int)
            p = model_fn(train[feats].values, y.values, test[feats].values)
            t = test[["symbol", "group", "ret"]].copy()
            t["p"] = p
            t["base_up"] = y.mean()
            out.append(t)
    return pd.concat(out)


def report(res: pd.DataFrame, name: str, fwd: int) -> dict:
    up = res["ret"] > 0
    pred = res["p"] > 0.5
    acc = float((pred == up).mean())
    naive = float(((res["base_up"] > 0.5) == up).mean())  # eğitim çoğunluğunu tahmin et
    conf = (res["p"] - 0.5).abs()
    out = {"model": name, "n": len(res), "acc": round(100 * acc, 2), "naive": round(100 * naive, 2),
           "edge": round(100 * (acc - naive), 2)}
    for q in (0.7, 0.9):
        m = conf >= conf.quantile(q)
        out[f"acc_top{int(round(100 * (1 - q)))}"] = round(100 * float((pred[m] == up[m]).mean()), 2)
    # bağımsızlığa yakın alt örnek: her fwd mumda bir
    sub = res.groupby("symbol", group_keys=False).apply(lambda g: g.iloc[::fwd])
    out["acc_nonoverlap"] = round(100 * float(((sub["p"] > 0.5) == (sub["ret"] > 0)).mean()), 2)
    out["n_nonoverlap"] = len(sub)
    out["mean_ret_long"] = round(100 * float(res.loc[pred, "ret"].mean()), 3)
    out["mean_ret_short"] = round(100 * float(res.loc[~pred, "ret"].mean()), 3)
    return out


# ---------------------------------------------------------------- modeller
def features(df, interval):
    return _features(df, interval)


def m_score(Xtr, ytr, Xte, col=None):
    return 0.5 + 0.5 * np.clip(Xte[:, -1], -1, 1)  # son sütun = mevcut skor


def m_logit(Xtr, ytr, Xte):
    from sklearn.linear_model import LogisticRegression
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    m = make_pipeline(StandardScaler(), LogisticRegression(C=0.05, max_iter=500))
    m.fit(np.clip(Xtr, -10, 10), ytr)
    return m.predict_proba(np.clip(Xte, -10, 10))[:, 1]


def m_gbm(Xtr, ytr, Xte):
    from sklearn.ensemble import HistGradientBoostingClassifier

    m = HistGradientBoostingClassifier(max_depth=3, learning_rate=0.05, max_iter=150, min_samples_leaf=500,
                                       l2_regularization=1.0, random_state=0)
    if len(Xtr) > 300_000:
        idx = np.random.default_rng(0).choice(len(Xtr), 300_000, replace=False)
        Xtr, ytr = Xtr[idx], ytr[idx]
    m.fit(Xtr, ytr)
    return m.predict_proba(Xte)[:, 1]


def main(data_dir: str, interval: str = "1d") -> int:
    prices = load(data_dir, interval)
    data = dataset(prices, interval)
    fwd = SETUP[interval][0]
    feats = [c for c in data.columns if c not in ("ret", "symbol", "group")]
    print(interval, len(data), "satır", data["symbol"].nunique(), "varlık")
    results = [report(walk_forward(data, interval, m_score, feats), "current_score", fwd)]
    results.append(report(walk_forward(data, interval, m_logit, feats), "logistic", fwd))
    results.append(report(walk_forward(data, interval, m_gbm, feats), "gbm", fwd))
    print(pd.DataFrame(results).to_string(index=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
