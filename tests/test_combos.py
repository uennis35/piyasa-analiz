"""İndikatör kombinasyonları: tüm bileşenler geleceğe bakmaz, Python ve JS aynı skoru verir, seçim çalışır."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from analysis.fetch import demo
from analysis.signals import COMPONENTS, WEIGHTS, analyze, components_frame, score_series

ROOT = Path(__file__).resolve().parents[1]


def test_components_have_no_lookahead():
    df = demo("AAPL", "", "1d")
    full = components_frame(df)
    part = components_frame(df.iloc[:-30])
    common = part.index
    np.testing.assert_allclose(full.loc[common].to_numpy(), part.to_numpy(), rtol=1e-9, atol=1e-12, equal_nan=True)
    assert full.iloc[-1].between(-1, 1).all()


def test_weights_change_score_and_reasons_follow_weights():
    df = demo("BTC-USD", "", "1d")
    w = {"stoch": 0.5, "adx": 0.5}
    a = analyze(df, w)
    assert a["used"] == {"stoch": 0.5, "adx": 0.5}
    assert a["score"] == score_series(df, w).iloc[-1]
    assert a["reasons"][0]["k"].startswith("stoch") and all(not r["k"].startswith("p_") for r in a["reasons"])
    assert any(r["k"].startswith("p_") for r in a["other"])  # EMA skora girmese de "diğer" listesinde
    assert analyze(df)["used"] == {k: round(v, 3) for k, v in WEIGHTS.items()}


@pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")
def test_js_matches_python_for_any_combination():
    rng = np.random.default_rng(0)
    frames = [demo(s, "", iv) for s in ("BTC-USD", "AAPL", "X1") for iv in ("1h", "1d", "1wk")]
    frames += [demo("PEPE", "", "1d") * 1e-6, demo("Y", "", "1d").iloc[-120:]]
    ws = [None] + [{k: float(v) for k, v in zip(COMPONENTS, rng.dirichlet(np.ones(len(COMPONENTS))) * (rng.random(len(COMPONENTS)) < 0.6))}
                   for _ in range(3)]
    cases, exp = [], []
    for f in frames:
        for w in ws:
            cases.append({"bars": {"high": f["High"].tolist(), "low": f["Low"].tolist(), "close": f["Close"].tolist()}, "w": w})
            exp.append((analyze(f, w), [None if np.isnan(v) else int(v) for v in score_series(f, w)]))
    js = ("const A=require('./site/analiz.js');const c=JSON.parse(require('fs').readFileSync(0,'utf8'));"
          "console.log(JSON.stringify(c.map(x=>({a:A.analyze(x.bars,x.w),s:A.scoreSeries(x.bars,x.w).map(v=>Number.isNaN(v)?null:v)}))))")
    out = json.loads(subprocess.run(["node", "-e", js], input=json.dumps(cases), capture_output=True, text=True, check=True, cwd=ROOT).stdout)
    for (pa, ps), j in zip(exp, out):
        assert j["a"]["score"] == pa["score"] and j["a"]["reasons"] == pa["reasons"] and j["a"]["other"] == pa["other"]
        assert j["s"] == ps
        for k, v in pa["indicators"].items():
            assert (v is None and j["a"]["indicators"][k] is None) or j["a"]["indicators"][k] == pytest.approx(v, rel=1e-6, abs=1e-9), k


def test_combo_selection_runs(tmp_path):
    import importlib.util
    from research import combos
    spec = importlib.util.spec_from_file_location("tm", ROOT / "tests" / "test_markets.py")
    tm = importlib.util.module_from_spec(spec); spec.loader.exec_module(tm)
    tm._snapshot(tmp_path)
    res = combos.run(str(tmp_path))
    assert res["markets"]
    for m, hz in res["markets"].items():
        for h, r in hz.items():
            assert abs(sum(r["weights"].values()) - 1) < 1e-3
            assert set(r["weights"]) <= set(COMPONENTS)
            assert r["chosen"] or r["weights"] == WEIGHTS
