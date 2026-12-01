"""site/analiz.js ile Python analizinin aynı sonucu verdiğini doğrular."""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pytest

from analysis.fetch import demo
from analysis import backtest
from analysis.signals import analyze, score_series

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
        ps = [None if np.isnan(v) else int(v) for v in score_series(f)]
        assert j["series"] == ps
        pb = backtest.summarize(backtest.samples(f, 20))
        if pb is None:
            assert j["backtest"] is None
        else:
            assert j["backtest"]["n"] == pb["n"] and j["backtest"]["hit"] == pb["hit"] and j["backtest"]["base"] == pb["base"]
            assert j["backtest"]["ic"] == pytest.approx(pb["ic"], abs=1e-3)
            for lab, b in pb["buckets"].items():
                assert j["backtest"]["buckets"][lab]["n"] == b["n"]
                assert j["backtest"]["buckets"][lab]["mean"] == pytest.approx(b["mean"], abs=1e-3)


@pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")
def test_js_yahoo_parsing_matches_yfinance_adjustment():
    """Tarayıcı Yahoo yanıtını yfinance(auto_adjust=True) ile aynı şekilde düzeltmeli ve boş satırları atmalı."""
    from yfinance.utils import auto_adjust

    df = demo("AAPL", "", "1d").copy()
    n = len(df)
    adj = df["Close"] * np.linspace(0.8, 1.0, n)  # temettü/bölünme düzeltmesi gibi
    raw = df.assign(**{"Adj Close": adj})
    raw.loc[raw.index[[50, 120]], "High"] = np.nan  # Yahoo'nun boş döndürdüğü satırlar
    raw.loc[raw.index[200], "Adj Close"] = np.nan
    ts = [int(t.timestamp()) for t in raw.index]
    nul = lambda s: [None if np.isnan(v) else float(v) for v in s]
    yahoo = {"chart": {"result": [{
        "meta": {"gmtoffset": 0, "shortName": "Apple Inc.", "instrumentType": "EQUITY"},
        "timestamp": ts,
        "indicators": {
            "quote": [{k.lower(): nul(raw[k]) for k in ("Open", "High", "Low", "Close")}],
            "adjclose": [{"adjclose": nul(raw["Adj Close"])}],
        },
    }]}}
    out = subprocess.run(["node", str(ROOT / "tests" / "parity.js")], input=json.dumps([{"yahoo": yahoo}]), capture_output=True, text=True, check=True)
    j = json.loads(out.stdout)[0]

    py = auto_adjust(raw[["Open", "High", "Low", "Close", "Adj Close"]]).dropna()
    p = analyze(py)
    assert j["n"] == len(py) == n - 3
    assert j["dates"][-1] == raw.index[-1].strftime("%Y-%m-%d")
    assert j["analysis"]["score"] == p["score"] and j["analysis"]["reasons"] == p["reasons"]
    for k, v in p["levels"].items():
        assert j["analysis"]["levels"][k] == pytest.approx(v, rel=1e-9)


@pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")
def test_translations_complete_and_codes_covered():
    """Her dilde aynı anahtarlar olmalı; Python'un ürettiği tüm gerekçe, tema ve etiket kodlarının metni bulunmalı."""
    from analysis.signals import LABELS
    from news.score import THEMES

    js = "const I=require(process.argv[1]);console.log(JSON.stringify(Object.fromEntries(Object.keys(I.LANGS).map(l=>[l,I.keys(l)]))))"
    out = subprocess.run(["node", "-e", js, str(ROOT / "site" / "i18n.js")], capture_output=True, text=True, check=True)
    keys = json.loads(out.stdout)
    en = set(keys["en"])
    for lang, k in keys.items():
        assert set(k) == en, lang
    sig = (ROOT / "analysis" / "signals.py").read_text()
    import re
    codes = set(re.findall(r'"k": "(\w+)"', sig)) | {f"macd_{a}_{b}" for a in ("pos", "neg") for b in ("up", "down")}
    codes |= {m for m in re.findall(r'"(rsi_\w+|p_\w+|ema20_\w+|bb_\w+)"', sig)}
    for c in codes:
        assert "r_" + c in en, c
    for th in THEMES:
        assert "th_" + th in en, th
    for lab in LABELS:
        assert "lab_" + lab in en
    for n in ("strong_pos", "pos", "neutral", "neg", "strong_neg"):
        assert "nlab_" + n in en
