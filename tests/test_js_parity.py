"""site/analiz.js ile Python analizinin aynı sonucu verdiğini doğrular."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from analysis.fetch import demo
from analysis.signals import analyze

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")
def test_js_matches_python():
    frames = [demo(s, "", iv) for s in ("BTC-USD", "^NDX", "ETH-USD", "AAPL", "X1", "X2") for iv in ("1h", "1d", "1wk")]
    small = demo("PEPE", "", "1d") * 1e-6
    frames += [small, demo("Y", "", "1d").iloc[-120:]]  # küçük fiyat ve EMA200'süz kısa seri
    cases = [{"high": f["High"].tolist(), "low": f["Low"].tolist(), "close": f["Close"].tolist()} for f in frames]
    out = subprocess.run(["node", str(ROOT / "tests" / "parity.js")], input=json.dumps(cases), capture_output=True, text=True, check=True)
    js = json.loads(out.stdout)
    for f, j in zip(frames, js):
        p = analyze(f)
        assert j["score"] == p["score"] and j["label"] == p["label"] and j["reasons"] == p["reasons"]
        for k, v in p["indicators"].items():
            assert (v is None and j["indicators"][k] is None) or j["indicators"][k] == pytest.approx(v, rel=1e-6, abs=1e-9), k
        for k, v in p["levels"].items():
            assert j["levels"][k] == pytest.approx(v, rel=1e-9)
