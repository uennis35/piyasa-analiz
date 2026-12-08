"""Teknik indikatörler ve haberler dışındaki ek değişkenler (research/train.py hangilerinin işe yaradığını ölçer).

Neden: tarih çalışmasında (ileriye doğru yürüyen test) bazı piyasalarda ve vadelerde fiyatın kendi indikatörlerinden
çok, varlığın kendi piyasasındaki *göreli yeri* ve getirilerin *istatistiksel rejimi* bilgi taşıdı. Bu modül üç aile
tanımlar; her piyasa ve vade için hangilerinin formüle gireceğine eğitim karar verir (yalnızca ileriye dönük testte
sıralama başarısını artıranlar seçilir):

  xs    göreli güç: varlığın momentumunun aynı piyasadaki diğer varlıklar arasındaki yüzdelik sırası (kısa ve uzun)
  brd   piyasa genişliği: momentumu pozitif varlıkların oranı, ortalama momentum ve dağılım (piyasanın "havası")
  stat  istatistiksel rejim: getirilerin çarpıklığı, otokorelasyonu, trend verimliliği, en büyük günlük hareket,
        dipten uzaklık ve oynaklığın oynaklığı

Denenip ileriye dönük testte tutarlı fayda vermediği için formüle alınmayanlar: takvim (gün/saat/ay), hacim ve makro
göstergeler (altın, petrol, yen, dolar endeksi, S&P oynaklığı, Bitcoin, Nasdaq/S&P, bakır/altın).

Her değer yalnızca o muma kadarki veriyle hesaplanır. xs ve brd piyasa geneli olduğu için canlıda run.py tarafından
hesaplanıp model.json "context" alanına yazılır (analiz.js aynı formülü kullanır).
"""
import math

import numpy as np
import pandas as pd

STAT = ["s_skew", "s_ac1", "s_er", "s_max", "s_low", "s_vv"]
BRD = ["b_pos", "b_mean", "b_disp"]
XS = ["x_rank", "x_rankl"]
FAMILIES = {"xs": XS, "brd": BRD, "stat": STAT}
EXTS = ((), ("xs",), ("xs", "stat"), ("xs", "brd", "stat"))  # eğitimde denenen ek değişken setleri
MIN_PEERS = 5  # göreli sıra / genişlik için aynı anda en az bu kadar varlık


def names(ext) -> list[str]:
    return [n for fam in ("xs", "brd", "stat") if fam in (ext or ()) for n in FAMILIES[fam]]


def xs_keys(looks) -> tuple[str, str]:
    """Göreli sıranın dayandığı momentumlar: kısa (looks[2]) ve uzun (looks[4])."""
    return f"mom_{looks[2]}", f"mom_{looks[4]}"


def stat_frame(df: pd.DataFrame, looks) -> pd.DataFrame:
    """İstatistiksel rejim özellikleri (analiz.js statFeatures ile birebir aynı)."""
    c = df["Close"]
    lr = np.log(c).diff()
    vol = lr.rolling(20, min_periods=20).std()
    f = pd.DataFrame(index=df.index)
    f["s_skew"] = lr.rolling(60, min_periods=40).skew().clip(-5, 5)
    f["s_ac1"] = lr.rolling(60, min_periods=40).corr(lr.shift(1))
    f["s_er"] = np.log(c / c.shift(20)).abs() / lr.abs().rolling(20, min_periods=20).sum()
    f["s_max"] = lr.rolling(20, min_periods=20).max() / vol
    f["s_low"] = np.log(c / c.rolling(looks[-2], min_periods=20).min()) / vol
    f["s_vv"] = vol.rolling(60, min_periods=40).std() / vol.rolling(60, min_periods=40).mean()
    return f.replace([np.inf, -np.inf], np.nan)


def add_cross_section(d: pd.DataFrame, looks) -> pd.DataFrame:
    """Eğitim verisine (çok varlıklı, 'group' sütunlu) aynı piyasa ve aynı mumdaki göreli sıra ve genişliği ekler."""
    ks, kl = xs_keys(looks)
    parts = []
    for _, dg in d.groupby("group", sort=False):
        dg = dg.copy()
        grp = dg.groupby(level=0)
        cnt = grp[ks].transform("count")
        dg["b_pos"] = grp[ks].transform(lambda x: (x.dropna() > 0).mean())
        dg["b_mean"] = grp[ks].transform("mean")
        dg["b_disp"] = grp[ks].transform("std")
        dg["x_rank"] = grp[ks].rank(pct=True) - 0.5
        dg["x_rankl"] = grp[kl].rank(pct=True) - 0.5
        few = cnt < MIN_PEERS
        dg.loc[few, BRD + ["x_rank"]] = np.nan
        dg.loc[grp[kl].transform("count") < MIN_PEERS, "x_rankl"] = np.nan
        parts.append(dg)
    return pd.concat(parts).sort_index(kind="stable")


def _finite(vals) -> list[float]:
    return sorted(float(v) for v in vals if v is not None and isinstance(v, (int, float)) and math.isfinite(v))


def live_cross(short: list, long: list) -> dict:
    """Canlı: bir piyasadaki varlıkların son momentumlarından genişlik ve göreli sıra için sıralı listeler."""
    s, lg = _finite(short), _finite(long)
    out = {"xs": [round(v, 6) for v in s] if len(s) >= MIN_PEERS else None,
           "xsl": [round(v, 6) for v in lg] if len(lg) >= MIN_PEERS else None}
    if len(s) >= MIN_PEERS:
        m = sum(s) / len(s)
        out.update({"b_pos": round(sum(v > 0 for v in s) / len(s), 6), "b_mean": round(m, 6),
                    "b_disp": round(math.sqrt(sum((v - m) ** 2 for v in s) / (len(s) - 1)), 6)})
    return out


def rank_in(sorted_vals, v) -> float | None:
    """v'nin listedeki yüzdelik sırası − 0.5 (pandas rank(pct=True), eşitlerde ortalama). Liste v'yi içermiyorsa
    v listeye eklenmiş gibi sayılır (sitede aranan, evrende olmayan bir varlık). analiz.js rankIn ile aynı."""
    if not sorted_vals or v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    v = round(float(v), 6)  # liste 6 haneye yuvarlanmış tutulur (model.json)
    lt = sum(1 for x in sorted_vals if x < v)
    eq = sum(1 for x in sorted_vals if x == v)
    n = len(sorted_vals)
    if eq == 0:  # bu varlık listede yok (yuvarlama ya da evren dışı): eklenmiş say
        n, eq = n + 1, 1
    return (lt + (eq + 1) / 2) / n - 0.5
