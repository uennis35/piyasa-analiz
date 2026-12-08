"""Tarih çalışması: büyük varlıklar olaylardan nasıl etkilendi, teknik analiz ne kadar tuttu, haber ne kadar belirleyici
oldu, bu hareketler piyasanın geri kalanına nasıl yayıldı? Sonuç her piyasa için ayrı teknik/haber dengesi verir.

    python -m research.study DATA_DIR [OUT_JSON]

Girdi: research.snapshot arşivi (1d, 1h, 1wk). BIST fiyatları USD'ye çevrilir (enflasyon "yükseliş" sayılmasın).

Ölçülenler (her şey geleceğe bakmadan, o güne kadar bilinen veriyle):
  Teknik analizin gücü   skorun sonraki getiriyle sıra korelasyonu (IC) ve isabeti, her vadenin kendi mum aralığında;
                         en büyük 20 günlük hareketin kaçını teknik skorun önceden işaret ettiği.
  Haberin (şokun) payı   şok günü: getirinin son 60 günün oynaklığının 3 katını aştığı gün. Bu günler neredeyse her
                         zaman bir habere/olaya denk gelir. Fiyat oynaklığının ne kadarının şok günlerinden geldiği ve
                         şoktan sonra fiyatın aynı yönde devam edip etmediği (devam = haberin yönü ileriye taşınır).
  Yayılma                öncü varlığın (endeks, BTC, dolar/TL...) hareketinin aynı gün ve ertesi gün diğer varlıklara ve
                         piyasanın genel ortalamasına geçişi; öncünün şok günlerinde piyasanın tepkisi.
  Olaylar                tarihi olaylarda (Lehman, COVID, FTX, kur şokları...) öncülerin ve piyasaların tepkisi.
  Denge                  her piyasa ve vade için birleşik skorda teknik ağırlık: tekniğin gücü ile haber yönünün
                         ileriye taşınma gücünün oranı, az veride eski değere doğru büzülerek.

Haber arşivi uzun olmadığı için haberin gücü şok davranışından ölçülür (dürüst bir vekil). Sitenin kendi haber
puanları news_daily arşivinde birikir; yeterli veri olunca aynı ölçüme eklenebilir.
"""
import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from analysis import markets as mk
from analysis.model import to_usd
from analysis.signals import score_series
from research.evaluate import load

# vade -> (mum aralığı, ileri bakış mum sayısı, şok sonrası takip edilen gün sayısı)
HZ = {"kisa": ("1h", 24, 1), "orta": ("1d", 20, 20), "uzun": ("1wk", 12, 60)}
PRIOR_TECH = {"kisa": 0.7, "orta": 0.75, "uzun": 0.9}  # eski sabit ağırlıklar (büzülme hedefi)
SHRINK_K = 200          # bu kadar şok olayı varken ölçülen denge ile eski değer eşit ağırlıkta
TECH_CLIP = (0.5, 0.95)
NOISE = 0.05            # IC/korelasyon ölçümlerinin gürültü düzeyi
LEADERS = {
    "crypto": ["BTC-USD", "ETH-USD", "SOL-USD"],
    "us": ["^GSPC", "^NDX", "NVDA", "AAPL", "MSFT"],
    "bist": ["XU100.IS", "GARAN.IS", "AKBNK.IS", "THYAO.IS", "ASELS.IS"],
    "commodity": ["GC=F", "BZ=F", "CL=F", "SI=F"],
    "fx": ["TRY=X", "EURUSD=X"],
}
CROSS = [("^GSPC", "BTC-USD"), ("^GSPC", "XU100.IS"), ("TRY=X", "XU100.IS"), ("BTC-USD", "ETH-USD"),
         ("^NDX", "NVDA"), ("GC=F", "SI=F"), ("BZ=F", "CL=F"), ("EURUSD=X", "GC=F"), ("^GSPC", "GC=F"), ("BTC-USD", "^NDX")]
# Tarihi olaylar: (tarih, anahtar, etkilenen piyasalar). Tarih: ilk tepki günü (hafta sonu olaylarında sonraki iş günü).
EVENTS = [
    ("2008-09-15", "lehman", ["us", "bist", "commodity", "fx"]),
    ("2010-05-06", "flash_crash", ["us"]),
    ("2011-08-08", "us_downgrade", ["us", "bist", "commodity"]),
    ("2015-08-24", "china_crash", ["us", "bist", "commodity"]),
    ("2016-06-24", "brexit", ["us", "bist", "fx", "commodity"]),
    ("2016-07-18", "tr_coup_attempt", ["bist", "fx"]),
    ("2016-11-09", "us_election_2016", ["us", "fx", "commodity"]),
    ("2018-02-05", "volmageddon", ["us"]),
    ("2018-08-10", "tr_lira_crisis", ["bist", "fx"]),
    ("2020-03-09", "oil_price_war", ["commodity", "us", "bist"]),
    ("2020-03-16", "covid_crash", ["us", "bist", "crypto", "commodity"]),
    ("2020-04-20", "wti_negative", ["commodity"]),
    ("2020-11-09", "vaccine", ["us", "bist", "commodity"]),
    ("2021-12-20", "tr_kkm", ["fx", "bist"]),
    ("2022-02-24", "ukraine_war", ["us", "bist", "commodity", "crypto"]),
    ("2022-05-09", "terra_luna", ["crypto"]),
    ("2022-11-08", "ftx", ["crypto"]),
    ("2023-03-13", "svb", ["us", "crypto"]),
    ("2023-05-29", "tr_election_2023", ["bist", "fx"]),
    ("2024-01-11", "btc_etf", ["crypto"]),
    ("2024-08-05", "yen_carry", ["us", "crypto", "bist"]),
    ("2024-11-06", "us_election_2024", ["us", "crypto"]),
    ("2025-03-19", "tr_imamoglu", ["bist", "fx"]),
    ("2025-04-03", "tariffs", ["us", "crypto", "commodity", "bist"]),
    ("2025-04-09", "tariff_pause", ["us", "crypto"]),
]


def r4(x, nd=4):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), nd)


def usd_prices(prices: dict) -> dict:
    fx = prices.get("TRY=X")
    out = {}
    for s, df in prices.items():
        if s.endswith(".IS"):
            df = to_usd(df, fx)
            if df is None:
                continue
        out[s] = df
    return out


def spearman(a: pd.Series, b: pd.Series) -> float | None:
    d = pd.concat([a, b], axis=1).dropna()
    if len(d) < 30:
        return None
    return float(d.iloc[:, 0].rank().corr(d.iloc[:, 1].rank()))


def ta_power(df: pd.DataFrame, fwd: int) -> dict:
    s = score_series(df)
    c = df["Close"]
    f = c.shift(-fwd) / c - 1
    d = pd.concat([s, f], axis=1, keys=["s", "f"]).dropna()
    strong = d[d["s"].abs() >= 15]
    hit = float((np.sign(strong["s"]) == np.sign(strong["f"])).mean()) if len(strong) else None
    # taban: aynı sayıda Long/Short sinyalini körlemesine verseydik (Long'lar yükseliş, Short'lar düşüş oranında tutardı)
    up = float((d["f"] > 0).mean()) if len(d) else None
    nl, ns = int((strong["s"] > 0).sum()), int((strong["s"] < 0).sum())
    base = (nl * up + ns * (1 - up)) / (nl + ns) if nl + ns and up is not None else None
    return {"ic": r4(spearman(d["s"], d["f"])), "hit": r4(hit), "base": r4(base), "n": int(len(strong))}


def shock_profile(df: pd.DataFrame) -> dict:
    """Günlük: şok günlerinin oynaklıktaki payı, yıllık şok sayısı, şoktan sonra devam/dönüş, tekniğin şoku öngörmesi."""
    c = df["Close"]
    lr = np.log(c).diff()
    sh = mk.shocks(c)
    var = (lr ** 2).sum()
    years = max((c.index[-1] - c.index[0]).days / 365.25, 0.1)
    out = {"shock_share": r4(float((lr[sh != 0] ** 2).sum() / var) if var > 0 else None),
           "shocks_per_year": r4((sh != 0).sum() / years, 2), "n_shocks": int((sh != 0).sum())}
    days = np.where(sh != 0)[0]
    for k, h in (("1d", 1), ("20d", 20), ("60d", 60)):
        fwd = (c.shift(-h) / c - 1).to_numpy()
        pts = [(lr.iloc[i], fwd[i]) for i in days if i + h < len(c) and np.isfinite(fwd[i])]
        if len(pts) >= 8:
            x = np.array(pts)
            signed = np.sign(x[:, 0]) * x[:, 1]
            out[f"cont_{k}"] = r4(np.corrcoef(x[:, 0], x[:, 1])[0, 1])
            out[f"drift_{k}"] = r4(signed.mean())
            out[f"drift_t_{k}"] = r4(signed.mean() / (signed.std(ddof=1) / math.sqrt(len(signed))) if signed.std(ddof=1) > 0 else None, 2)
        else:
            out[f"cont_{k}"] = out[f"drift_{k}"] = out[f"drift_t_{k}"] = None
    # en büyük 20 hareketin kaçını teknik skor önceki gün aynı yönde (|skor| ≥ 15) gösterdi?
    sc = score_series(df)
    s = sc.shift(1)
    big = lr.abs().dropna().sort_values(ascending=False).index[:20]
    ok = [(np.sign(s.loc[t]) == np.sign(lr.loc[t])) and abs(s.loc[t]) >= 15 for t in big if pd.notna(s.loc[t])]
    out["ta_foresaw_big"] = r4(sum(ok) / len(ok) if ok else None, 3)
    # şoktan sonraki 5 gün içinde teknik analiz daha mı az tutuyor?
    post = pd.Series(sh.abs().to_numpy(), index=c.index).rolling(5, min_periods=1).max().shift(1).fillna(0) > 0
    f20 = c.shift(-20) / c - 1
    out["ta_ic_calm"] = r4(spearman(sc[~post], f20[~post]))
    out["ta_ic_after_shock"] = r4(spearman(sc[post], f20[post]))
    return out


def spill(lead: pd.Series, foll: pd.Series) -> dict | None:
    """Günlük log getiriler. Aynı gün korelasyon, ertesi gün geçiş (öncünün bugünü -> izleyicinin yarını),
    öncünün şok günlerinde izleyicinin tepki oranı ve ertesi gün devamı."""
    d = pd.concat([lead, foll], axis=1, keys=["l", "f"]).dropna()
    if len(d) < 250:
        return None
    d["f1"] = d["f"].shift(-1)
    d = d.dropna()
    X = np.column_stack([np.ones(len(d)), d["l"], d["f"]])
    beta, *_ = np.linalg.lstsq(X, d["f1"].to_numpy(), rcond=None)
    res = d["f1"].to_numpy() - X @ beta
    se = math.sqrt((res @ res) / (len(d) - 3) * np.linalg.inv(X.T @ X)[1, 1])
    sd = d["l"].rolling(60, min_periods=30).std().shift(1)
    shock = (d["l"] / sd).abs() >= mk.SHOCK_Z
    sd_l = d.loc[shock]
    ratio = float((sd_l["f"] / sd_l["l"]).median()) if len(sd_l) >= 5 else None
    cont = float((np.sign(sd_l["l"]) * sd_l["f1"]).mean()) if len(sd_l) >= 5 else None
    return {"corr": r4(d["l"].corr(d["f"]), 3), "next_beta": r4(beta[1], 4), "next_t": r4(beta[1] / se if se > 0 else None, 2),
            "shock_ratio": r4(ratio, 3), "shock_next": r4(cont, 5), "n_shock": int(shock.sum()), "n": int(len(d))}


def market_factor(daily: dict, market: str, exclude: str | None = None) -> pd.Series | None:
    """Piyasanın eşit ağırlıklı günlük ortalama getirisi (öncünün kendisi hariç tutulabilir)."""
    rets = [np.log(df["Close"]).diff().rename(s) for s, df in daily.items()
            if mk.market_of(s) == market and len(df) > 500 and s != exclude]
    if len(rets) < 2:
        return None
    m = pd.concat(rets, axis=1)
    return m.mean(axis=1, skipna=True).where(m.notna().sum(axis=1) >= 2)


def event_table(daily: dict, factors: dict) -> list:
    rows = []
    for date, key, mkts in EVENTS:
        t0 = pd.Timestamp(date, tz="UTC")
        row = {"date": date, "key": key, "markets": mkts, "assets": {}, "factor": {}}
        for m in mkts:
            for s in LEADERS.get(m, [])[:3]:
                df = daily.get(s)
                if df is None:
                    continue
                c = df["Close"]
                i = c.index.searchsorted(t0)
                if i <= 0 or i >= len(c):
                    continue
                row["assets"][s] = {"d0": r4(c.iloc[i] / c.iloc[i - 1] - 1),
                                    "d5": r4(c.iloc[min(i + 5, len(c) - 1)] / c.iloc[i] - 1),
                                    "d20": r4(c.iloc[min(i + 20, len(c) - 1)] / c.iloc[i] - 1)}
            f = factors.get(m)
            if f is not None:
                j = f.index.searchsorted(t0)
                if 0 <= j < len(f) and pd.notna(f.iloc[j]):
                    row["factor"][m] = {"d0": r4(math.expm1(f.iloc[j])), "d20": r4(math.expm1(f.iloc[j + 1:j + 21].sum()))}
        if row["assets"]:
            rows.append(row)
    return rows


def blend(ta_ics: list, conts: list, n_shocks: int, prior: float) -> dict:
    ta = float(np.median([x for x in ta_ics if x is not None])) if any(x is not None for x in ta_ics) else 0.0
    nw = float(np.median([x for x in conts if x is not None])) if any(x is not None for x in conts) else 0.0
    tp, np_ = max(ta, 0.0), max(nw, 0.0)
    # NOISE kadar "sahte" güç eski ağırlık oranında eklenir: sıfıra yakın, gürültü düzeyindeki ölçümler dengeyi
    # uçlara (0.5 ya da 0.95) savuramaz; ancak gürültüden belirgin büyük farklar dengeyi taşır.
    raw = (tp + NOISE * prior) / (tp + np_ + NOISE)
    w = (n_shocks * raw + SHRINK_K * prior) / (n_shocks + SHRINK_K)
    return {"tech": r4(min(max(w, TECH_CLIP[0]), TECH_CLIP[1]), 3), "raw": r4(raw, 3), "ta_ic": r4(ta), "news_cont": r4(nw),
            "n_shocks": int(n_shocks), "prior": prior}


def run(data_dir: str) -> dict:
    by_iv = {iv: usd_prices(load(data_dir, iv)) for iv in ("1d", "1h", "1wk")}
    daily = by_iv["1d"]
    rets = {s: np.log(df["Close"]).diff() for s, df in daily.items()}
    factors = {m: market_factor(daily, m) for m in mk.MARKETS}
    out = {"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "markets": {}, "cross": [],
           "events": event_table(daily, factors), "method": "shock_proxy"}
    for m in mk.MARKETS:
        members = [s for s, df in daily.items() if mk.market_of(s) == m and len(df) > 500]
        leaders = {}
        ta_by_h = {h: [] for h in HZ}
        cont_by_h = {h: [] for h in HZ}
        n_shocks = 0
        shares = []
        for s in members:
            prof = shock_profile(daily[s])
            shares.append(prof["shock_share"])
            n_shocks += prof["n_shocks"]
            for h, (iv, fwd, days) in HZ.items():
                df = by_iv[iv].get(s)
                if df is not None and len(df) > 300:
                    tp = ta_power(df, fwd)
                    ta_by_h[h].append(tp["ic"])
                    if s in LEADERS[m]:
                        prof.setdefault("ta", {})[h] = tp
                cont_by_h[h].append(prof.get({1: "cont_1d", 20: "cont_20d", 60: "cont_60d"}[days]))
            if s in LEADERS[m]:
                fac = market_factor(daily, m, exclude=s)
                if fac is not None:
                    prof["to_market"] = spill(rets[s], fac)
                prof["followers"] = {f: spill(rets[s], rets[f]) for f in LEADERS[m] if f != s and f in rets}
                leaders[s] = prof
        out["markets"][m] = {
            "members": len(members), "leaders": leaders,
            "ta_ic": {h: r4(np.median([x for x in v if x is not None])) if any(x is not None for x in v) else None for h, v in ta_by_h.items()},
            "shock_share": r4(np.median([x for x in shares if x is not None])) if shares else None,
            "blend": {h: blend(ta_by_h[h], cont_by_h[h], n_shocks, PRIOR_TECH[h]) for h in HZ},
        }
    for a, b in CROSS:
        if a in rets and b in rets:
            sp = spill(rets[a], rets[b])
            if sp:
                out["cross"].append({"lead": a, "follow": b, **sp})
    return out


def main(data_dir: str, out: str = "model/study.json") -> int:
    res = run(data_dir)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for m, v in res["markets"].items():
        print(m, "üye", v["members"], "TA IC", v["ta_ic"], "şok payı", v["shock_share"],
              "denge", {h: b["tech"] for h, b in v["blend"].items()})
    print("olay", len(res["events"]), "çapraz", len(res["cross"]), "->", out)
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
