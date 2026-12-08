"""Borsa İstanbul modeli USD fiyatla çalışır: Python (analysis/model.py) ve JS (site/analiz.js) dönüşümü aynı olmalı."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from analysis import model as M
from analysis.fetch import demo

ROOT = Path(__file__).resolve().parents[1]


def frames():
    idx = pd.date_range("2026-01-01 07:00", periods=6, freq="h", tz="UTC")
    stock = pd.DataFrame({"Open": 100.0, "High": [110, 120, 130, 140, 150, 160], "Low": 90.0,
                          "Close": [100, 110, 120, 130, 140, 150]}, index=idx)
    fx_idx = pd.DatetimeIndex(["2026-01-01 08:00", "2026-01-01 09:30", "2026-01-01 11:00"], tz="UTC")
    fx = pd.DataFrame({"Close": [40.0, 50.0, 60.0]}, index=fx_idx)
    return stock, fx


def test_to_usd_uses_last_known_rate_and_drops_earlier_bars():
    stock, fx = frames()
    u = M.to_usd(stock, fx)
    assert list(u.index) == list(stock.index[1:])  # 07:00'de henüz kur yok
    # 08:00 -> 40, 09:00 -> 40 (09:30 henüz bilinmiyor), 10:00 -> 50, 11:00 -> 60, 12:00 -> 60
    assert u["Close"].tolist() == pytest.approx([110 / 40, 120 / 40, 130 / 50, 140 / 60, 150 / 60])
    assert u["High"].iloc[0] == pytest.approx(120 / 40) and u["Open"].iloc[0] == pytest.approx(100 / 40)


def test_apply_converts_bist_and_refuses_without_fx():
    w = json.loads((ROOT / "model" / "weights.json").read_text(encoding="utf-8"))
    df = demo("THYAO.IS", "2y", "1d")
    fx = demo("TRY=X", "2y", "1d")
    assert M.apply(w, "orta", "THYAO.IS", df, None) is None
    m = M.apply(w, "orta", "THYAO.IS", df, fx)
    assert m and m["usd"] is True
    assert "usd" not in (M.apply(w, "orta", "AAPL", demo("AAPL", "2y", "1d")) or {})


@pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")
def test_js_to_usd_matches_python():
    stock, fx = frames()
    case = {"bars": {"dates": [str(t.date()) for t in stock.index], "times": [int(t.value // 10**6) for t in stock.index],
                     "high": stock["High"].tolist(), "low": stock["Low"].tolist(), "close": stock["Close"].tolist()},
            "fx": {"times": [int(t.value // 10**6) for t in fx.index], "close": fx["Close"].tolist()}}
    js = "const A=require('./site/analiz.js');const c=JSON.parse(require('fs').readFileSync(0,'utf8'));" \
         "console.log(JSON.stringify([A.toUsd(c.bars,c.fx),A.needsUsd('THYAO.IS'),A.needsUsd('AAPL')]))"
    out = json.loads(subprocess.run(["node", "-e", js], input=json.dumps(case), capture_output=True, text=True,
                                    check=True, cwd=ROOT).stdout)
    u = M.to_usd(stock, fx)
    assert out[0]["close"] == pytest.approx(u["Close"].tolist()) and out[0]["high"] == pytest.approx(u["High"].tolist())
    assert out[0]["times"] == [int(t.value // 10**6) for t in u.index]
    assert out[1] is True and out[2] is False
    assert np.isfinite(out[0]["low"]).all()
