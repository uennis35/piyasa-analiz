"""Görünüm (outlook): Python ve JS aynı kararı verir; onaylı sinyal varsa aynen kalır."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

from analysis import outlook

ROOT = Path(__file__).resolve().parents[1]
CASES = [
    {"score": 40, "news": 10, "combined": 33, "model": {"signal": "long", "p": 0.6}},
    {"score": -44, "news": 31, "combined": -6, "model": {"signal": "wait", "p": 0.39, "unreliable": "short", "hit": 45.4, "base": 51.5}},
    {"score": -70, "news": None, "combined": -70, "model": {"signal": "wait", "p": 0.48}},
    {"score": 5, "news": 2, "combined": 4, "model": {"signal": "wait", "p": 0.42, "unreliable": "short", "hit": 53.0, "base": 50.0}},
    {"score": 30, "news": 0, "combined": 22, "model": {"signal": "wait", "p": 0.42, "unreliable": "short", "hit": 53.0, "base": 50.0}},
    {"score": 30, "news": 0, "combined": 22, "backtest": {"ic": -0.08}, "model": {"signal": "wait", "p": 0.5}},
    {"score": 3, "news": None, "combined": 3, "model": {"signal": "wait", "p": 0.51}},
    {"score": 20, "news": None, "combined": 20, "signal": "long"},
]


def test_confirmed_signal_is_kept_and_leans_are_explained():
    v = [outlook.horizon_view(c) for c in CASES]
    assert v[0]["view"] == "long"
    assert v[1] == {"view": "wait", "why": "conflict_tn", "votes": 0}
    assert v[2]["view"] == "lean_short"
    assert v[3]["view"] == "lean_short" and v[4]["why"] == "conflict_model"
    assert v[5]["why"] == "reversed" and v[6]["why"] == "weak" and v[7]["view"] == "long"
    hz = {"kisa": {"view": "wait"}, "orta": {"view": "lean_short"}, "uzun": {"view": "lean_short"}}
    assert outlook.asset_view("wait", hz, {"kisa": 0.2, "orta": 0.4, "uzun": 0.4}) == "lean_short"
    assert outlook.asset_view("long", hz, {"kisa": 1, "orta": 1, "uzun": 1}) == "long"


@pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")
def test_js_matches_python():
    js = "const A=require('./site/analiz.js');const c=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log(JSON.stringify(c.map(A.horizonView)))"
    out = json.loads(subprocess.run(["node", "-e", js], input=json.dumps(CASES), capture_output=True, text=True, check=True, cwd=ROOT).stdout)
    assert out == [outlook.horizon_view(c) for c in CASES]
