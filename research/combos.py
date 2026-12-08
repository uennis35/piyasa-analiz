"""İndikatör kombinasyonu seçimi: her piyasa ve vade için geçmişte en tutarlı sonucu veren indikatörler.

    python -m research.combos DATA_DIR [OUT_JSON]

Tüm indikatörler (EMA trendi, MACD, RSI, momentum, Bollinger, stokastik, ADX, CCI, Donchian, Ichimoku, SMA 50/200)
her mumda -1..+1 arası bir bileşen verir (analysis/signals.py). Her piyasa ve vade için:

  1. Veri zamana göre ikiye bölünür: ilk %70 seçim (eğitim), son %30 doğrulama (seçimde hiç kullanılmaz). Arada ileri
     bakış süresi kadar boşluk bırakılır, böylece eğitimin hedef getirisi doğrulamaya taşmaz.
  2. Eğitim döneminde ileriye doğru seçim: her adımda skoru (seçili bileşenlerin eşit ağırlıklı ortalaması) sonraki
     getiriyle en güçlü sıra korelasyonuna (IC) taşıyan indikatör eklenir; kazanç gürültü düzeyinin altına inince durulur.
  3. Seçilen kombinasyon doğrulama döneminde eski sabit karışımdan (WEIGHTS) daha iyi ve pozitif IC veriyorsa
     kullanılır; değilse eski karışım kalır (seçim dürüstçe geri çevrilir).

BIST fiyatları USD'ye çevrilir. Sonuç model/combos.json: site hem saatlik analizde (run.py) hem tarayıcıdaki canlı
analizde (site/analiz.js) aynı ağırlıkları kullanır; analiz metni de kullanılan indikatörlerden yazılır.
"""
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from analysis import markets as mk
from analysis.signals import COMPONENTS, WEIGHTS, components_frame
from research.evaluate import SETUP, load
from research.study import usd_prices

HZ = {"kisa": "1h", "orta": "1d", "uzun": "1wk"}
BAR = {"1h": pd.Timedelta(hours=1), "1d": pd.Timedelta(days=1), "1wk": pd.Timedelta(weeks=1)}
TRAIN_FRAC = 0.7
MAX_PICK = 5
MIN_GAIN = 0.002     # bir indikatör IC'yi bundan az artırıyorsa eklenmez
MIN_ROWS = 2000


def r4(x):
    return None if x is None or not math.isfinite(x) else round(float(x), 4)


def frame(prices: dict, market: str, interval: str) -> pd.DataFrame | None:
    fwd, _, start = SETUP[interval]
    rows = []
    for s, df in prices.items():
        if mk.market_of(s) != market or len(df) < 300:
            continue
        f = components_frame(df)
        f["ret"] = df["Close"].shift(-fwd) / df["Close"] - 1
        f["symbol"] = s
        f = f[f.index >= pd.Timestamp(start, tz="UTC")]
        rows.append(f.dropna(subset=["ret"]))
    if not rows:
        return None
    d = pd.concat(rows).sort_index()
    d[list(COMPONENTS)] = d[list(COMPONENTS)].fillna(0.0)
    return d


def ic(score: np.ndarray, ret_rank: np.ndarray) -> float | None:
    if len(score) < 30:
        return None
    sr = pd.Series(score).rank().to_numpy()
    if sr.std() == 0:
        return 0.0
    return float(np.corrcoef(sr, ret_rank)[0, 1])


def combo_score(d: pd.DataFrame, weights: dict) -> np.ndarray:
    out = np.zeros(len(d))
    for k in COMPONENTS:
        if weights.get(k):
            out = out + weights[k] * d[k].to_numpy()
    return out


def equal(ks) -> dict:
    return {k: round(1 / len(ks), 4) for k in ks}


def years_positive(d: pd.DataFrame, weights: dict) -> float | None:
    """Kombinasyonun IC'sinin pozitif olduğu yılların oranı (tutarlılık)."""
    vals = []
    for _, g in d.groupby(d.index.year):
        if len(g) >= 200:
            v = ic(combo_score(g, weights), g["ret"].rank().to_numpy())
            if v is not None:
                vals.append(v > 0)
    return round(sum(vals) / len(vals), 2) if vals else None


def select(d: pd.DataFrame, interval: str) -> dict | None:
    if d is None or len(d) < MIN_ROWS:
        return None
    times = d.index.unique().sort_values()
    cut = times[int(len(times) * TRAIN_FRAC)]
    gap = SETUP[interval][0] * BAR[interval]
    tr, te = d[d.index < cut], d[d.index >= cut + gap]
    if len(tr) < MIN_ROWS // 2 or len(te) < 300:
        return None
    rtr, rte = tr["ret"].rank().to_numpy(), te["ret"].rank().to_numpy()

    single = {}
    for k in COMPONENTS:
        single[k] = {"ic_train": r4(ic(tr[k].to_numpy(), rtr)), "ic_test": r4(ic(te[k].to_numpy(), rte)),
                     "years_pos": years_positive(d, {k: 1.0})}

    picked, best = [], -1.0
    while len(picked) < MAX_PICK:
        cand = []
        for k in COMPONENTS:
            if k in picked:
                continue
            v = ic(combo_score(tr, equal(picked + [k])), rtr)
            if v is not None:
                cand.append((v, k))
        if not cand:
            break
        v, k = max(cand)
        if picked and v - best < MIN_GAIN:
            break
        picked.append(k)
        best = v

    w_new = equal(picked)
    new_tr, new_te = ic(combo_score(tr, w_new), rtr), ic(combo_score(te, w_new), rte)
    old_tr, old_te = ic(combo_score(tr, WEIGHTS), rtr), ic(combo_score(te, WEIGHTS), rte)
    chosen = new_te is not None and new_te > 0 and (old_te is None or new_te > old_te)
    w = w_new if chosen else dict(WEIGHTS)
    return {"weights": w, "chosen": bool(chosen), "picked": picked,
            "ic_train": r4(new_tr), "ic_test": r4(new_te), "default_ic_train": r4(old_tr), "default_ic_test": r4(old_te),
            "years_pos": years_positive(d, w), "default_years_pos": years_positive(d, WEIGHTS),
            "n": int(len(d)), "assets": int(d["symbol"].nunique()), "test_from": str(cut.date()), "single": single}


def run(data_dir: str) -> dict:
    out = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "components": list(COMPONENTS),
           "default": WEIGHTS, "markets": {}}
    for h, iv in HZ.items():
        prices = usd_prices(load(data_dir, iv))
        for m in mk.MARKETS:
            res = select(frame(prices, m, iv), iv)
            if res:
                out["markets"].setdefault(m, {})[h] = res
    return out


def main(data_dir: str, out: str = "model/combos.json") -> int:
    res = run(data_dir)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for m, hz in res["markets"].items():
        for h, r in hz.items():
            print(m, h, "seçildi" if r["chosen"] else "eski karışım", r["picked"], "IC test", r["ic_test"], "eski", r["default_ic_test"],
                  "yıl+", r["years_pos"])
    print("->", out)
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
