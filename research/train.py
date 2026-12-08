"""Yön modelini fiyat arşivinden eğitir ve model/weights.json dosyasını yazar.

    python -m research.train DATA_DIR [OUT]

Her vade (kısa=1h/24 mum, orta=1d/20 mum, uzun=1wk/12 mum) ve varlık grubu için:
  1) ileriye doğru yürüyen test: her blok yalnızca önceki verilerle eğitilen modelle tahmin edilir,
     sinyallerin isabeti ve aynı dönemde "hep o yön" kuralının isabeti kaydedilir;
  2) son model tüm verilerle eğitilir.
Bir yöndeki sinyal, testte %52'yi geçtiyse ve "hep o yön" kuralını en az MIN_EDGE puan aştıysa kullanılır (ok=True).
("Hep al" kadar isabet, piyasa zaten yükselirken sinyal sayılmaz: örn. hisselerde orta vadede %59 isabet, %60 taban.)
Grup eşiği: varsayılan eşikten (THRESHOLD) daha düşük eşikler de denenir. Daha düşük bir eşik ancak varsayılanda geçen
her yön orada da geçiyorsa ve geçen yönler "hep o yön" oranını en az LOOSEN_EDGE puan aşıyorsa seçilir; böylece
gevşetme yalnızca ileriye dönük testin desteklediği gruplarda olur (ör. emtialarda her şeyin "bekle" kalmaması için).
Sitede isabet her zaman "hep o yön" oranıyla yan yana gösterilir; böylece sinyalin piyasanın genel eğiliminden
ne kadarını aştığı (ya da aşamadığı) görülür.
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from analysis import model as M
from config import HORIZONS
from research.evaluate import SETUP, dataset, load

THRESHOLD = {"kisa": 0.05, "orta": 0.08, "uzun": 0.08}
MIN_N = 300
MIN_EDGE = 1.0
MIN_ROWS = 3000
GROUPS = ("crypto", "us", "bist", "commodity", "fx")  # her piyasa ayrı (analysis/markets.py) + "all" yedeği
LOOSER = (0.02, 0.03, 0.04, 0.05, 0.06)  # denenecek daha düşük eşikler (yalnızca varsayılandan küçük olanlar)
LOOSEN_EDGE = 1.0


def walk_forward(d: pd.DataFrame, interval: str, feats: list[str]) -> pd.DataFrame:
    fwd, freq, _ = SETUP[interval]
    d = d.dropna(subset=feats)
    blocks = pd.date_range(d.index.min().normalize(), d.index.max(), freq=freq, tz="UTC")
    out = []
    for b0, b1 in zip(blocks[2:-1], blocks[3:]):
        train = d[d.index < b0]
        train = train.iloc[: max(0, len(train) - fwd * train["symbol"].nunique())]  # hedefi henüz bilinmeyenler hariç
        test = d[(d.index >= b0) & (d.index < b1)]
        if len(train) < 2000 or test.empty:
            continue
        params = M.fit(train[feats].values, (train["ret"] > 0).astype(int).values)
        t = test[["symbol", "ret"]].copy()
        t["p"] = M.predict_series(params, test[feats].values)
        out.append(t)
    return pd.concat(out) if out else pd.DataFrame(columns=["symbol", "ret", "p"])


def side_stats(res: pd.DataFrame, t: float) -> dict:
    up = res["ret"] > 0
    out = {}
    for side, mask, correct in (("long", res["p"] >= 0.5 + t, up), ("short", res["p"] <= 0.5 - t, ~up)):
        n = int(mask.sum())
        hit = round(100 * float(correct[mask].mean()), 1) if n else None
        base = round(100 * float(correct.mean()), 1) if len(res) else None  # o yönü hep söyleseydi
        ok = bool(n >= MIN_N and hit is not None and hit >= 52 and hit >= base + MIN_EDGE)
        out[side] = {"n": n, "hit": hit, "base": base, "ok": ok}
    out["cover"] = round(100 * float(((res["p"] >= 0.5 + t) | (res["p"] <= 0.5 - t)).mean()), 1) if len(res) else 0
    out["acc_all"] = round(100 * float(((res["p"] > 0.5) == up).mean()), 1) if len(res) else None
    out["samples"] = int(len(res))
    return out


def pick_threshold(res: pd.DataFrame, t0: float) -> tuple[float, dict]:
    """En düşük kabul edilebilir eşik ve o eşikteki istatistikler; uygun yoksa varsayılan eşik."""
    base = side_stats(res, t0)
    must = [s for s in ("long", "short") if base[s]["ok"]]
    for t in sorted(x for x in LOOSER if x < t0):
        st = side_stats(res, t)
        oks = [s for s in ("long", "short") if st[s]["ok"]]
        if not oks or any(s not in oks for s in must):
            continue
        if all(st[s]["hit"] >= st[s]["base"] + LOOSEN_EDGE for s in oks):
            return t, st
    return t0, base


def logloss(res: pd.DataFrame) -> float | None:
    if res is None or res.empty:
        return None
    p = res["p"].clip(1e-6, 1 - 1e-6).to_numpy()
    y = (res["ret"] > 0).to_numpy()
    return round(float(-np.mean(y * np.log(p) + (~y) * np.log(1 - p))), 5)


def train_group(d: pd.DataFrame, interval: str, g: str, t: float) -> dict | None:
    """Bir piyasa için iki formül denenir: yalnız teknik özellikler ve teknik + piyasa bağlamı (öncü, kur, şok...).
    Aynı satırlarda ileriye doğru yürüyen testte daha iyi tahmin eden (daha düşük log kaybı) seçilir."""
    fb = M.feature_names(interval)
    fc = M.feature_names(interval, g)
    db = d.dropna(subset=fb)
    if len(db) < MIN_ROWS:
        return None
    dc = d.dropna(subset=fc)
    use_ctx, ll = False, {}
    if g != "all" and len(dc) >= MIN_ROWS:
        res_b, res_c = walk_forward(dc, interval, fb), walk_forward(dc, interval, fc)
        ll = {"base": logloss(res_b), "context": logloss(res_c)}
        use_ctx = ll["context"] is not None and ll["base"] is not None and ll["context"] < ll["base"]
    feats, dd = (fc, dc) if use_ctx else (fb, db)
    res = walk_forward(dd, interval, feats)
    params = M.fit(dd[feats].values, (dd["ret"] > 0).astype(int).values)
    gt, stats = pick_threshold(res, t)
    out = {"params": params, "stats": stats, "assets": int(dd["symbol"].nunique()), "feats": feats,
           "market": use_ctx, "logloss": ll}
    if gt != t:
        out["t"] = gt
    print(interval, g, "bağlam" if use_ctx else "yalnız teknik", ll, "t=", gt, stats)
    return out


def train_horizon(data_dir: str, horizon: str) -> dict:
    interval = HORIZONS[horizon]["interval"]
    data = dataset(load(data_dir, interval), interval, context=True)
    t = THRESHOLD[horizon]
    groups = {}
    for g in GROUPS + ("all",):
        d = data if g == "all" else data[data["group"] == g]
        res = train_group(d, interval, g, t)
        if res:
            groups[g] = res
    return {"interval": interval, "fwd": SETUP[interval][0], "t": t, "feats": M.feature_names(interval), "groups": groups}


def load_blend(path: Path) -> dict | None:
    """research/study.py çıktısından her piyasa ve vade için birleşik skordaki teknik ağırlık."""
    try:
        st = json.loads(path.read_text(encoding="utf-8"))
        return {m: {h: b["tech"] for h, b in v["blend"].items()} for m, v in st["markets"].items()}
    except (OSError, ValueError, KeyError):
        return None


def main(data_dir: str, out: str = str(M.WEIGHTS_FILE), study: str = "model/study.json") -> int:
    weights = {"trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "clip": M.CLIP,
               "horizons": {h: train_horizon(data_dir, h) for h in HORIZONS}}
    blend = load_blend(Path(study))
    if blend:
        weights["blend"] = blend
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_text(json.dumps(weights, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("yazıldı:", out)
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
