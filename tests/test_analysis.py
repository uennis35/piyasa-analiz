import numpy as np
import pandas as pd
import pytest

from analysis import indicators as ind
from analysis.fetch import demo
from analysis.signals import analyze, label_for


def frame(close):
    c = pd.Series(np.asarray(close, dtype=float))
    return pd.DataFrame({"Open": c, "High": c * 1.01, "Low": c * 0.99, "Close": c})


def test_ema_of_constant_is_constant():
    assert ind.ema(pd.Series([5.0] * 50), 20).iloc[-1] == pytest.approx(5.0)


def test_rsi_extremes():
    assert ind.rsi(pd.Series(np.arange(1.0, 60))).iloc[-1] == pytest.approx(100)
    assert ind.rsi(pd.Series(np.arange(60.0, 1, -1))).iloc[-1] == pytest.approx(0)


def test_rsi_two_to_one_gain_loss_ratio():
    # +2, -1 dönüşümlü: ortalama kazanç / kayıp = 2  ->  RSI = 100 - 100/3 = 66.7
    steps = np.tile([2.0, -1.0], 150)
    assert ind.rsi(pd.Series(100 + np.cumsum(steps))).iloc[-1] == pytest.approx(66.7, abs=3)


def test_bollinger_order():
    lo, mid, up = ind.bollinger(demo("X", "", "1d")["Close"])
    assert (lo.dropna() <= mid.dropna()).all() and (mid.dropna() <= up.dropna()).all()


def test_uptrend_bullish_downtrend_bearish():
    t = np.arange(300)
    wiggle = 1 + 0.01 * np.sin(t / 3)
    up = analyze(frame(100 * 1.004**t * wiggle))
    down = analyze(frame(100 * 0.996**t * wiggle))
    assert up["score"] >= 15 and "Yükseliş" in up["label"]
    assert down["score"] <= -15 and "Düşüş" in down["label"]


def test_score_bounds_and_short_data():
    for iv in ("1h", "1d", "1wk"):
        assert -100 <= analyze(demo("BTC-USD", "", iv))["score"] <= 100
    with pytest.raises(ValueError):
        analyze(frame(np.arange(1, 30)))


def test_labels():
    assert [label_for(s) for s in (80, 20, 0, -20, -80)] == ["Güçlü Yükseliş", "Yükseliş", "Nötr", "Düşüş", "Güçlü Düşüş"]


def test_watchlist_add_remove_and_reject(tmp_path, monkeypatch):
    import run

    monkeypatch.setattr(run, "WATCHLIST", tmp_path / "w.json")
    w = run.update_watchlist([], " aapl ", None, demo)
    assert w[0]["symbol"] == "AAPL" and w[0]["group"] == "Hisse"
    assert run.update_watchlist(w, "AAPL", None, demo) == w  # tekrar eklenmez
    assert run.update_watchlist(w, "BTC-USD", None, demo) == w  # varsayılan listede zaten var
    assert run.update_watchlist(w, None, "aapl", demo) == []

    def broken(*a):
        raise RuntimeError("veri yok")

    with pytest.raises(ValueError, match="bulunamadı"):
        run.update_watchlist([], "YOKBOYLE", None, broken)


def test_horizon_error_does_not_drop_asset():
    import run

    def short_weekly(symbol, period, interval):
        df = demo(symbol, period, interval)
        return df.iloc[-30:] if interval == "1wk" else df

    a = run.build_asset({"symbol": "NEW", "name": "Yeni", "group": "Kripto"}, short_weekly)
    assert "error" in a["horizons"]["uzun"] and "score" in a["horizons"]["orta"]


def test_small_price_keeps_precision():
    c = 0.00001234 * (1 + 0.01 * np.sin(np.arange(300) / 5))
    r = analyze(frame(c))
    assert r["levels"]["support"] > 0 and r["indicators"]["ema50"] > 0


def test_fetch_ignores_table_metadata(monkeypatch):
    """Yahoo metadata'sı tablo içerir; fiyat verisine eklenirse pandas işlemleri patlıyordu."""
    import sys
    import types

    import run
    from analysis import fetch

    class FakeTicker:
        def __init__(self, symbol):
            self.history_metadata = {"shortName": "Apple Inc.", "instrumentType": "EQUITY", "tradingPeriods": pd.DataFrame({"a": [1, 2]})}

        def history(self, period, interval, auto_adjust):
            return demo("AAPL", period, interval)

    monkeypatch.setitem(sys.modules, "yfinance", types.SimpleNamespace(Ticker=FakeTicker))
    a = run.build_asset({"symbol": "AAPL", "name": None, "group": None}, fetch.fetch)
    assert a["name"] == "Apple Inc." and a["group"] == "Hisse" and "score" in a["horizons"]["orta"]
