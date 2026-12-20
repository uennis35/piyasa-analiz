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
Formül seçimi (her piyasa ve vade için ayrı): temel teknik özellikler ya da teknik + piyasa bağlamı, bunlara eklenen
ek değişken aileleri (analysis/extras.py: göreli güç, piyasa genişliği, istatistiksel rejim) ve düzenlileştirme gücü
(C) birlikte denenir. İleriye doğru yürüyen testte test bloklarının ortalama sıralama başarısı (AUC) en yüksek olan
seçilir; fark küçükse (SIMPLER_TOL) daha az değişkenli olan tercih edilir.
Sinyal kuralı: iki kural denenir ve testte "hep o yön"ü daha çok aşan seçilir: (a) sabit eşik (0.5 ± t), (b) göreli
kural: olasılık modelin son dönemdeki tahminlerinin üst/alt %25'indeyse. (b) piyasanın genel yönü dönemden döneme
değiştiğinde olasılıkların topluca kaymasından etkilenmez.
Anlamlılık (Aralık 2026): satır sayısı yanıltıcıdır, çünkü ardışık mumların hedefleri örtüşür ve aynı piyasadaki
varlıklar birlikte hareket eder (ör. bir günde tüm coinler birlikte düşer). Bu yüzden test sonuçları örtüşmeyen zaman
dilimlerine (fwd mum) bölünür, her dilimdeki tüm sinyaller tek gözlem sayılır ve "hep o yön"e göre üstünlüğün
t-istatistiği hesaplanır. Bir yön ancak t >= T_MIN, en az MIN_K dilim ve son üçte birlik dönemde üstünlük >= 0 ise
kullanılır. Eski ölçüt (satır bazında +1 puan) bazı grupları şans eseri geçiriyordu; canlı isabet de bu yüzden düşüyordu.
Sitede isabet her zaman "hep o yön" oranıyla yan yana gösterilir; böylece sinyalin piyasanın genel eğiliminden
ne kadarını aştığı (ya da aşamadığı) görülür.
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from analysis import extras as ex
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
CS = (0.003, 0.03)        # denenen düzenlileştirme güçleri (küçük = daha sade model)
SIMPLER_TOL = 0.003       # AUC farkı bundan küçükse daha az değişkenli formül
Q = 0.25                  # göreli kural: üst/alt dilim
QS = (0.25, 0.10)         # denenen göreli kural dilimleri (daha dar dilim = daha az ama daha seçici sinyal)
T_MIN = 2.0               # örtüşmeyen dilimlerde "hep o yön"e göre üstünlüğün en düşük t-istatistiği
MIN_K = 20                # en az bu kadar bağımsız zaman diliminde sinyal
RECENT = {"1h": pd.Timedelta(days=90), "1d": pd.Timedelta(days=365), "1wk": pd.Timedelta(days=730)}


def walk_forward(d: pd.DataFrame, interval: str, feats: list[str], C: float = 0.05) -> pd.DataFrame:
    """Her test bloğu yalnızca önceki verilerle eğitilen modelle tahmin edilir. Göreli kural için her blokta modelin
    eğitimin son dönemindeki tahminlerinden üst/alt dilim sınırları (qlo, qhi) da kaydedilir."""
    fwd, freq, _ = SETUP[interval]
    d = d.dropna(subset=feats)
    if d.empty:
        return pd.DataFrame(columns=["symbol", "ret", "p", "blk"] + [qcol(q, s) for q in QS for s in ("lo", "hi")])
    blocks = pd.date_range(d.index.min().normalize(), d.index.max(), freq=freq, tz="UTC")
    out = []
    for b0, b1 in zip(blocks[2:-1], blocks[3:]):
        train = d[d.index < b0]
        train = train.iloc[: max(0, len(train) - fwd * train["symbol"].nunique())]  # hedefi henüz bilinmeyenler hariç
        test = d[(d.index >= b0) & (d.index < b1)]
        if len(train) < 2000 or test.empty:
            continue
        params = M.fit(train[feats].values, (train["ret"] > 0).astype(int).values, C)
        t = test[["symbol", "ret"]].copy()
        t["p"] = M.predict_series(params, test[feats].values)
        t["blk"] = b0
        for q in QS:
            t[qcol(q, "lo")], t[qcol(q, "hi")] = quantiles(params, train, feats, interval, q)
        out.append(t)
    return pd.concat(out) if out else pd.DataFrame(columns=["symbol", "ret", "p", "blk"] + [qcol(q, s) for q in QS for s in ("lo", "hi")])


def qcol(q: float, side: str) -> str:
    return ("qlo" if side == "lo" else "qhi") + ("" if q == Q else str(int(round(q * 100))))


def quantiles(params: dict, d: pd.DataFrame, feats: list[str], interval: str, q: float = Q) -> tuple[float, float]:
    """Modelin son dönemdeki (RECENT) tahminlerinin alt ve üst q dilim sınırları."""
    rec = d[d.index >= d.index.max() - RECENT[interval]]
    p = M.predict_series(params, rec[feats].values)
    return float(np.quantile(p, q)), float(np.quantile(p, 1 - q))


def clustered(res: pd.DataFrame, correct: pd.Series, mask: pd.Series, base: float, fwd: int) -> dict:
    """Örtüşmeyen dilimler: test satırlarının benzersiz zaman damgaları fwd'lik dilimlere bölünür; bir dilimdeki tüm
    sinyaller (farklı varlıklar, ardışık mumlar) tek gözlem sayılır. Dönüş: dilim sayısı (k), ortalama üstünlük
    (puan), t-istatistiği ve son üçte birlik dönemdeki ortalama üstünlük."""
    if not mask.any():
        return {"k": 0, "edge": None, "tstat": None, "recent": None}
    ts = pd.Index(sorted(res.index.unique()))
    pos = pd.Series(np.arange(len(ts)) // fwd, index=ts)
    r = pd.DataFrame({"c": correct[mask].astype(float).to_numpy(), "b": pos.reindex(res.index[mask]).to_numpy()})
    g = r.groupby("b")["c"].mean() - base / 100
    k = len(g)
    sd = float(g.std(ddof=1)) if k > 1 else 0.0
    tstat = float(g.mean() / (sd / np.sqrt(k))) if k > 2 and sd > 0 else None
    third = g.iloc[int(k * 2 / 3):]
    return {"k": int(k), "edge": round(100 * float(g.mean()), 1), "tstat": None if tstat is None else round(tstat, 2),
            "recent": round(100 * float(third.mean()), 1) if len(third) else None}


def block_auc(res: pd.DataFrame) -> float | None:
    """Test bloklarındaki sıralama başarısının (AUC) ortalaması: 0.5 = yazı tura, üstü = yükselecekleri öne koyuyor."""
    from sklearn.metrics import roc_auc_score

    vals = []
    for _, g in res.groupby("blk"):
        y = (g["ret"] > 0).to_numpy()
        if len(g) >= 100 and 0 < y.mean() < 1:
            vals.append(roc_auc_score(y, g["p"].to_numpy()))
    return round(float(np.mean(vals)), 4) if vals else None


def side_stats(res: pd.DataFrame, t: float | None = None, fwd: int = 1, q: float = Q) -> dict:
    """t verilirse sabit eşik (0.5 ± t), verilmezse göreli kural (her bloğun q dilim sınırları)."""
    up = res["ret"] > 0
    if t is None:
        lm, sm = res["p"] >= res[qcol(q, "hi")], res["p"] <= res[qcol(q, "lo")]
    else:
        lm, sm = res["p"] >= 0.5 + t, res["p"] <= 0.5 - t
    out = {}
    for side, mask, correct in (("long", lm, up), ("short", sm, ~up)):
        n = int(mask.sum())
        hit = round(100 * float(correct[mask].mean()), 1) if n else None
        base = round(100 * float(correct.mean()), 1) if len(res) else None  # o yönü hep söyleseydi
        cl = clustered(res, correct, mask, base or 0.0, fwd)
        ok = bool(n >= MIN_N and hit is not None and hit >= base + MIN_EDGE and cl["k"] >= MIN_K
                  and cl["tstat"] is not None and cl["tstat"] >= T_MIN and (cl["recent"] or 0) >= 0)
        out[side] = {"n": n, "hit": hit, "base": base, "ok": ok, **cl}
    out["cover"] = round(100 * float((lm | sm).mean()), 1) if len(res) else 0
    out["acc_all"] = round(100 * float(((res["p"] > 0.5) == up).mean()), 1) if len(res) else None
    out["samples"] = int(len(res))
    return out


def edge(st: dict) -> float:
    """Kullanılabilir üstünlük: geçen yönlerde dilim bazlı üstünlüğün t-istatistiği (güvenilirlik) toplamı.
    Satır bazlı isabet × kapsama ölçütü, sinyalin çok olduğu (çoğu zaman tek bir piyasa yönü olan) dönemlere fazla
    ağırlık veriyordu."""
    return sum(st[s]["tstat"] for s in ("long", "short") if st[s]["ok"] and st[s].get("tstat") is not None)


def pick_threshold(res: pd.DataFrame, t0: float, fwd: int = 1) -> tuple[float, dict]:
    """En düşük kabul edilebilir eşik ve o eşikteki istatistikler; uygun yoksa varsayılan eşik."""
    base = side_stats(res, t0, fwd)
    must = [s for s in ("long", "short") if base[s]["ok"]]
    for t in sorted(x for x in LOOSER if x < t0):
        st = side_stats(res, t, fwd)
        oks = [s for s in ("long", "short") if st[s]["ok"]]
        if not oks or any(s not in oks for s in must):
            continue
        if all(st[s]["hit"] >= st[s]["base"] + LOOSEN_EDGE for s in oks):
            return t, st
    return t0, base


def candidates(g: str, interval: str) -> list[tuple[str, list[str], bool, tuple, float]]:
    """(ad, özellikler, bağlam mı, ek aileler, C). 'all' yedeği yalnızca temel teknik özelliklerle."""
    cores = [("base", M.feature_names(interval), False)]
    if g != "all" and M.feature_names(interval, g) != M.feature_names(interval):
        cores.append(("ctx", M.feature_names(interval, g), True))
    exts = ex.EXTS if g != "all" else ((),)
    out = []
    for cname, cf, is_ctx in cores:
        for e in exts:
            for C in CS:
                out.append(("+".join((cname,) + e), cf + ex.names(e), is_ctx, e, C))
    return out


def train_group(d: pd.DataFrame, interval: str, g: str, t: float) -> dict | None:
    """Bir piyasa için formül seçimi: aynı satırlarda tüm adaylar ileriye doğru yürüyen testle karşılaştırılır,
    en iyi sıralama başarısı (AUC) seçilir (küçük farkta daha sade olan). Sonra sinyal kuralı seçilir."""
    fb = M.feature_names(interval)
    if len(d.dropna(subset=fb)) < MIN_ROWS:
        return None
    cands = candidates(g, interval)
    allf = sorted({f for c in cands for f in c[1]})
    common = d.dropna(subset=allf)
    if len(common) < MIN_ROWS:  # ek değişkenler çok satır kaybettiriyorsa yalnızca temel adaylar
        cands = [c for c in cands if c[1] == fb]
        common = d.dropna(subset=fb)
    scored = []
    for name, feats, is_ctx, e, C in cands:
        res = walk_forward(common, interval, feats, C)
        auc = block_auc(res) if len(res) else None
        if auc is not None:
            scored.append((auc, len(feats), name, feats, is_ctx, e, C))
    if not scored:  # test blokları AUC için çok küçük: sade temel formül
        scored = [(0.5, len(fb), "base", fb, False, (), max(CS))]
    best = max(a for a, *_ in scored)
    near = [x for x in scored if x[0] >= best - SIMPLER_TOL]
    auc, _, name, feats, is_ctx, e, C = sorted(near, key=lambda x: (x[1], x[6], -x[0]))[0]
    dd = d.dropna(subset=feats)
    res = walk_forward(dd, interval, feats, C)  # seçilen formülün kendi satırlarında test istatistikleri
    params = M.fit(dd[feats].values, (dd["ret"] > 0).astype(int).values, C)
    fwd = SETUP[interval][0]
    gt, st_t = pick_threshold(res, t, fwd)
    st_qs = {q: side_stats(res, None, fwd, q) for q in QS}
    qbest = max(QS, key=lambda q: (edge(st_qs[q]), q))  # eşitlikte daha geniş dilim
    st_q = st_qs[qbest]
    out = {"params": params, "assets": int(dd["symbol"].nunique()), "feats": feats, "market": is_ctx, "ext": list(e),
           "C": C, "formula": name, "auc": block_auc(res),
           "tried": sorted(({"f": n, "C": c, "auc": a} for a, _, n, _, _, _, c in scored), key=lambda x: -x["auc"])[:6]}
    if edge(st_q) > edge(st_t):
        qlo, qhi = quantiles(params, dd, feats, interval, qbest)
        out.update({"stats": st_q, "rule": "q", "q": qbest, "qlo": round(qlo, 5), "qhi": round(qhi, 5)})
    else:
        out.update({"stats": st_t, "rule": "t"})
        if gt != t:
            out["t"] = gt
    print(interval, g, name, "C=", C, "auc=", out["auc"], "kural=", out["rule"], out["stats"], flush=True)
    return out


def train_horizon(data_dir: str, horizon: str) -> dict:
    interval = HORIZONS[horizon]["interval"]
    data = dataset(load(data_dir, interval), interval, context=True, extras=True)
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
