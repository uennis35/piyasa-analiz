"""Ek değişkenler (analysis/extras.py): Python ile site/analiz.js aynı sonucu vermeli; eğitimdeki göreli sıra ve
genişlik canlıdaki (run.py -> model.json) hesapla tutarlı olmalı; göreli sinyal kuralı iki tarafta aynı çalışmalı."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from analysis import extras as ex
from analysis import markets as mk
from analysis import model as M
from analysis.fetch import demo

ROOT = Path(__file__).resolve().parents[1]
node = pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")


def bars(df):
    return {"dates": [str(t.date()) for t in df.index], "times": [int(t.value // 10**6) for t in df.index],
            "high": df["High"].tolist(), "low": df["Low"].tolist(), "close": df["Close"].tolist()}


def run_js(code, payload):
    out = subprocess.run(["node", "-e", "const A=require('./site/analiz.js');const c=JSON.parse(require('fs').readFileSync(0,'utf8'));" + code],
                         input=json.dumps(payload), capture_output=True, text=True, check=True, cwd=ROOT)
    return json.loads(out.stdout)


@node
def test_stat_features_match_js():
    cases, exp = [], []
    for sym, iv in (("BTC-USD", "1h"), ("AAPL", "1d"), ("GARAN.IS", "1wk"), ("EURUSD=X", "1d")):
        df = demo(sym, "", iv)
        exp.append(ex.stat_frame(df, M.LOOKS[iv]))
        cases.append({"bars": bars(df), "interval": iv})
    js = run_js("const cl=a=>a.map(v=>Number.isFinite(v)?v:null);console.log(JSON.stringify(c.map(x=>{const s=A.statFeatures(x.bars,x.interval);"
                "const o={};for(const k in s)o[k]=cl(s[k]);return o;})))", cases)
    for e, j in zip(exp, js):
        for k in ex.STAT:
            pv = e[k].to_numpy()
            jv = np.array([np.nan if v is None else v for v in j[k]], dtype=float)
            assert np.array_equal(np.isnan(pv), np.isnan(jv)), k
            m = ~np.isnan(pv)
            assert np.allclose(pv[m], jv[m], rtol=1e-6, atol=1e-8), k


def test_training_rank_equals_live_rank():
    rng = np.random.default_rng(0)
    vals = rng.normal(0, 1, 30)
    vals[5] = vals[6]  # eşit değerler: pandas ortalama sıra
    pct = pd.Series(vals).rank(pct=True).to_numpy() - 0.5
    live = ex.live_cross(list(vals), list(vals))
    for v, p in zip(vals, pct):
        assert ex.rank_in(live["xs"], v) == pytest.approx(p, abs=1e-12)
    # evrende olmayan bir varlık listeye eklenmiş gibi sayılır
    assert ex.rank_in(live["xs"], 99.0) == pytest.approx((30 + 1) / 31 - 0.5)
    assert ex.rank_in(live["xs"], None) is None
    assert ex.live_cross([1, 2, 3], [1, 2, 3])["xs"] is None  # MIN_PEERS'tan az varlık


def test_cross_section_matches_live_at_last_bar():
    idx = pd.date_range("2024-01-01", periods=3, freq="D", tz="UTC")
    rng = np.random.default_rng(1)
    rows = []
    for i in range(8):
        f = pd.DataFrame({"mom_20": rng.normal(0, 1, 3), "mom_120": rng.normal(0, 1, 3)}, index=idx)
        f["symbol"], f["group"] = f"S{i}", "us"
        rows.append(f)
    d = ex.add_cross_section(pd.concat(rows).sort_index(kind="stable"), M.LOOKS["1d"])
    last = d.loc[idx[-1]]
    live = ex.live_cross(last["mom_20"].tolist(), last["mom_120"].tolist())
    for k in ex.BRD:
        assert last[k].iloc[0] == pytest.approx(live[k], abs=1e-6)
    for _, r in last.iterrows():
        assert ex.rank_in(live["xs"], r["mom_20"]) == pytest.approx(r["x_rank"], abs=1e-9)
        assert ex.rank_in(live["xsl"], r["mom_120"]) == pytest.approx(r["x_rankl"], abs=1e-9)


@node
def test_rank_in_matches_js():
    lst = sorted(round(v, 6) for v in np.random.default_rng(2).normal(0, 1, 12))
    probes = lst[:3] + [0.1234567891, -5.0, 9.0, lst[4] + 1e-9]
    js = run_js("console.log(JSON.stringify(c.p.map(v=>A.rankIn(c.l,v))))", {"l": lst, "p": probes})
    for v, j in zip(probes, js):
        assert j == pytest.approx(ex.rank_in(lst, v), abs=1e-12)


def stats(ok=True):
    return {"long": {"n": 900, "hit": 56.0, "base": 52.0, "ok": ok}, "short": {"n": 900, "hit": 55.0, "base": 48.0, "ok": ok}}


def test_quantile_rule():
    hm = {"t": 0.08, "groups": {"us": {"qlo": 0.55, "qhi": 0.62, "stats": stats()}}}
    assert M.decide(hm, "us", 0.63)["signal"] == "long"
    assert M.decide(hm, "us", 0.54)["signal"] == "short"  # p > 0.5 ama son dönemin alt diliminde
    assert M.decide(hm, "us", 0.58)["signal"] == "wait"
    hm["groups"]["us"]["stats"] = stats(False)
    d = M.decide(hm, "us", 0.63)
    assert d["signal"] == "wait" and d["unreliable"] == "long"


@node
def test_python_and_js_apply_same_extended_formula():
    rng = np.random.default_rng(5)
    interval, horizon = "1d", "orta"
    prices = {s: demo(s, "2y", "1d") for s in ("BTC-USD", "^GSPC", "XU100.IS", "TRY=X", "EURUSD=X")}
    ctx = {m: mk.last_values(mk.context_frame(m, interval, prices, M.LOOKS[interval], M.to_usd)) for m in mk.MARKETS}
    groups = {}
    for g, market, ext, rule in (("us", True, ("xs", "brd", "stat"), "q"), ("bist", False, ("xs",), "t"),
                                 ("crypto", True, ("xs", "stat"), "q")):
        feats = M.feature_names(interval, g if market else None, ext)
        n = len(feats)
        grp = {"params": {"mean": rng.normal(0, .1, n).tolist(), "std": (1 + rng.random(n)).tolist(),
                          "coef": rng.normal(0, .3, n).tolist(), "b": 0.02},
               "feats": feats, "market": market, "ext": list(ext), "stats": stats()}
        if rule == "q":
            grp.update({"qlo": 0.47, "qhi": 0.53})
        groups[g] = grp
        moms = [M.last_moms(demo(f"P{g}{i}", "2y", "1d"), interval) for i in range(9)]
        ctx[g].update(ex.live_cross([a for a, _ in moms], [b for _, b in moms]))
    w = {"horizons": {horizon: {"interval": interval, "t": 0.0, "groups": groups}}, "context": {horizon: ctx}}
    cases, exp = [], []
    fx = prices["TRY=X"]
    for sym in ("AAPL", "THYAO.IS", "ETH-USD"):
        df = demo(sym, "2y", "1d")
        exp.append(M.apply(w, horizon, sym, df, fx, ctx))
        cases.append({"bars": bars(df), "fx": {"times": [int(t.value // 10**6) for t in fx.index], "close": fx["Close"].tolist()},
                      "symbol": sym})
    out = run_js("A.setModel(c.w);console.log(JSON.stringify(c.cases.map(x=>A.modelApply('orta',x.symbol,x.bars,x.fx))))",
                 {"w": w, "cases": cases})
    for e, j in zip(exp, out):
        assert e["p"] is not None and j["p"] == pytest.approx(e["p"], abs=1e-4)
        assert j["signal"] == e["signal"]
