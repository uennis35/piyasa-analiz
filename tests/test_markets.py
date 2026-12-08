"""Piyasa bazlı model: bağlam özellikleri geleceğe bakmaz, Python ve JS aynı formülü kullanır, tarih çalışması çalışır."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from analysis import markets as mk
from analysis import model as M
from analysis.fetch import demo

ROOT = Path(__file__).resolve().parents[1]


def test_market_of():
    assert [mk.market_of(s) for s in ("BTC-USD", "AAPL", "^GSPC", "THYAO.IS", "XU100.IS", "GC=F", "TRY=X")] == \
        ["crypto", "us", "us", "bist", "bist", "commodity", "fx"]


def test_context_has_no_lookahead():
    prices = {s: demo(s, "2y", "1d") for s in ("XU100.IS", "TRY=X")}
    full = mk.context_frame("bist", "1d", prices, M.LOOKS["1d"], M.to_usd)
    cut = {s: df.iloc[:-40] for s, df in prices.items()}
    part = mk.context_frame("bist", "1d", cut, M.LOOKS["1d"], M.to_usd)
    common = part.index
    pd.testing.assert_frame_equal(full.loc[common], part, check_exact=False, rtol=1e-9)


def test_shocks_use_past_volatility_only():
    noise = np.random.default_rng(0).normal(0, 0.005, 101)
    noise[80] = 0.2
    c = pd.Series(np.exp(np.cumsum(noise)),
                  index=pd.date_range("2024-01-01", periods=101, freq="D", tz="UTC"))
    s = mk.shocks(c)
    assert s.iloc[80] == 1 and (s.drop(s.index[80]) == 0).all()


def fake_weights(interval, horizon, rng):
    groups = {}
    for g in ("us", "bist", "crypto"):
        feats = M.feature_names(interval, g)
        n = len(feats)
        groups[g] = {"params": {"mean": rng.normal(0, .1, n).tolist(), "std": (1 + rng.random(n)).tolist(),
                                "coef": rng.normal(0, .3, n).tolist(), "b": 0.05}, "feats": feats, "market": True,
                     "stats": {"long": {"n": 900, "hit": 56.0, "base": 52.0, "ok": True},
                               "short": {"n": 900, "hit": 55.0, "base": 48.0, "ok": True}}}
    return {"horizons": {horizon: {"interval": interval, "t": 0.0, "groups": groups}}}


@pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")
def test_python_and_js_use_same_market_formula():
    rng = np.random.default_rng(3)
    w = fake_weights("1d", "orta", rng)
    prices = {s: demo(s, "2y", "1d") for s in ("BTC-USD", "^GSPC", "XU100.IS", "TRY=X")}
    ctx = {"orta": {m: mk.last_values(mk.context_frame(m, "1d", prices, M.LOOKS["1d"], M.to_usd)) for m in mk.MARKETS}}
    cases, exp = [], []
    for sym in ("AAPL", "THYAO.IS", "ETH-USD"):
        df = demo(sym, "2y", "1d")
        fx = prices["TRY=X"]
        exp.append(M.apply(w, "orta", sym, df, fx, ctx["orta"]))
        bars = {"dates": [str(t.date()) for t in df.index], "times": [int(t.value // 10**6) for t in df.index],
                "high": df["High"].tolist(), "low": df["Low"].tolist(), "close": df["Close"].tolist()}
        fxb = {"times": [int(t.value // 10**6) for t in fx.index], "close": fx["Close"].tolist()}
        cases.append({"bars": bars, "fx": fxb, "symbol": sym})
    js = "const A=require('./site/analiz.js');const c=JSON.parse(require('fs').readFileSync(0,'utf8'));" \
         "A.setModel(c.w);console.log(JSON.stringify(c.cases.map(x=>A.modelApply('orta',x.symbol,x.bars,x.fx))))"
    out = json.loads(subprocess.run(["node", "-e", js], input=json.dumps({"w": {**w, "context": ctx}, "cases": cases}),
                                    capture_output=True, text=True, check=True, cwd=ROOT).stdout)
    for e, j in zip(exp, out):
        assert e["p"] is not None and j["p"] == pytest.approx(e["p"], abs=1e-4)
        assert j["signal"] == e["signal"] and j["group"] == e["group"]


def test_tech_weight_per_market():
    import run
    w = {"blend": {"bist": {"orta": 0.55}}}
    assert run.tech_weight("orta", "bist", w) == 0.55
    assert run.tech_weight("orta", "us", w) == run.TECH_WEIGHT["orta"]
    assert run.combine(40, -40, "orta", "bist", w) == round(0.55 * 40 - 0.45 * 40)


def _snapshot(out: Path):
    rng = np.random.default_rng(1)
    syms = ["BTC-USD", "ETH-USD", "SOL-USD", "^GSPC", "^NDX", "AAPL", "XU100.IS", "GARAN.IS", "THYAO.IS",
            "GC=F", "SI=F", "TRY=X", "EURUSD=X"]
    plan = {"1d": ("2008-01-01", 1600, "D"), "1h": ("2025-01-01", 1500, "h"), "1wk": ("2008-01-04", 700, "W-FRI")}
    for iv, (start, n, freq) in plan.items():
        idx = pd.date_range(start, periods=n, freq=freq, tz="UTC")
        rows = []
        for s in syms:
            r = rng.normal(0.0003, 0.012, n) + (rng.random(n) < 0.01) * rng.normal(0, 0.08, n)
            c = 100 * np.exp(np.cumsum(r))
            rows.append(pd.DataFrame({"symbol": s, "time": idx.strftime("%Y-%m-%dT%H:%M:%SZ"), "open": c, "high": c * 1.004,
                                      "low": c * 0.996, "close": c, "volume": 1}))
        pd.concat(rows).to_csv(out / f"{iv}.csv.gz", index=False)


def test_study_runs_and_blend_is_bounded(tmp_path):
    from research import study
    _snapshot(tmp_path)
    res = study.run(str(tmp_path))
    assert set(res["markets"]) == set(mk.MARKETS)
    for m, v in res["markets"].items():
        for h, b in v["blend"].items():
            assert study.TECH_CLIP[0] <= b["tech"] <= study.TECH_CLIP[1]
    assert any(e["key"] == "lehman" for e in res["events"])
    btc = res["markets"]["crypto"]["leaders"]["BTC-USD"]
    assert 0 <= btc["shock_share"] <= 1 and "to_market" in btc


def test_news_archive_daily_mean(tmp_path):
    from datetime import datetime, timezone
    from analysis import news_archive as na
    p = tmp_path / "nd.json"
    t = datetime(2026, 12, 8, 10, tzinfo=timezone.utc)
    na.update(p, {"bist": {"orta": {"score": 20, "count": 3}}}, t, get=lambda u: "{}")
    arch = na.update(p, {"bist": {"orta": {"score": 40, "count": 5}, "kisa": {"score": None}}}, t.replace(hour=11))
    assert na.daily_means(arch, "bist", "orta") == {"2026-12-08": 30.0}
    assert arch["days"]["2026-12-08"]["bist"]["orta"][2] == 5
