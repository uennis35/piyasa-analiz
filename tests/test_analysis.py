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
    assert up["score"] >= 15 and up["label"].endswith("up")
    assert down["score"] <= -15 and down["label"].endswith("down")


def test_score_bounds_and_short_data():
    for iv in ("1h", "1d", "1wk"):
        assert -100 <= analyze(demo("BTC-USD", "", iv))["score"] <= 100
    with pytest.raises(ValueError):
        analyze(frame(np.arange(1, 30)))


def test_labels():
    assert [label_for(s) for s in (80, 20, 0, -20, -80)] == ["strong_up", "up", "neutral", "down", "strong_down"]


def test_watchlist_add_remove_and_reject(tmp_path, monkeypatch):
    import run

    monkeypatch.setattr(run, "WATCHLIST", tmp_path / "w.json")
    w = run.update_watchlist([], " aapl ", None, demo)
    assert w[0]["symbol"] == "AAPL" and w[0]["group"] == "stock"
    assert run.update_watchlist(w, "AAPL", None, demo) == w  # tekrar eklenmez
    assert run.update_watchlist(w, "BTC-USD", None, demo) == w  # bölümlerde zaten var
    assert run.update_watchlist(w, None, "aapl", demo) == []

    def broken(*a):
        raise RuntimeError("veri yok")

    with pytest.raises(ValueError, match="No data"):
        run.update_watchlist([], "YOKBOYLE", None, broken)


def frames_for(symbol, cut_weekly=None):
    import config

    f = {k: demo(symbol, h["period"], h["interval"]) for k, h in config.HORIZONS.items()}
    if cut_weekly:
        f["uzun"] = f["uzun"].iloc[-cut_weekly:]
    return f


def test_horizon_error_does_not_drop_asset():
    import run

    a = run.build_asset({"symbol": "NEW-USD", "name": "Yeni"}, frames_for("NEW-USD", cut_weekly=30), None)
    assert "error" in a["horizons"]["uzun"] and "score" in a["horizons"]["orta"]
    assert a["news_target"] == "crypto" and a["signal"] in ("long", "short", "wait")


def test_combined_score_and_signal():
    import run

    news = {"crypto": {h: {"score": 80, "count": 3} for h in ("kisa", "orta", "uzun")}}
    a = run.build_asset({"symbol": "BTC-USD", "section": "crypto"}, frames_for("BTC-USD"), news)
    for k, w in run.TECH_WEIGHT.items():
        h = a["horizons"][k]
        assert h["news"] == 80 and h["combined"] == round(w * h["score"] + (1 - w) * 80)
    assert run.combine(10, None, "kisa") == 10  # haber yoksa yalnızca teknik
    assert [run.signal_for(x) for x in (15, 14, -15)] == ["long", "wait", "short"]
    fx = run.build_asset({"symbol": "TRY=X", "section": "fx"}, frames_for("TRY=X"), news)
    assert fx["news_target"] is None and fx["horizons"]["orta"]["news"] is None


def test_news_target_mapping():
    import run

    assert run.news_target("GC=F", "commodities") == "metals" and run.news_target("BZ=F", None) == "energy"
    assert run.news_target("THYAO.IS", None) == "bist" and run.news_target("NVDA", None) == "us"
    assert run.news_target("EURUSD=X", "fx") is None and run.safe("^NDX") == "_NDX" and run.safe("GC=F") == "GC_F"


def test_rank_and_fx_matrix():
    import run

    assets = [{"symbol": s, "composite": c, "name": s, "section": None, "group": "crypto", "user": False, "price": 1,
               "change_pct": 0, "composite_label": "x", "signal": "x", "news_target": None, "horizons": {}}
              for s, c in [("A", 60), ("B", 30), ("C", -5), ("D", -40), ("E", 0)]]
    r = run.rank(assets, ["A", "B", "C", "D", "E", "Z"])
    assert [x["symbol"] for x in r["buy"]] == ["A", "B"] and [x["symbol"] for x in r["sell"]] == ["D", "C"]
    assert r["scanned"] == 5

    def const(v):
        return pd.DataFrame({"Close": [v * 0.99, v]})

    m = run.fx_matrix({"TRY=X": const(40.0), "EURUSD=X": const(1.1)})
    assert m["ccys"] == ["USD", "EUR", "TRY"]
    assert m["rates"]["USD"]["TRY"] == 40.0 and m["rates"]["EUR"]["TRY"] == pytest.approx(44.0)
    assert m["rates"]["TRY"]["EUR"] == pytest.approx(1 / 44, rel=1e-4)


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
    a = run.build_asset({"symbol": "AAPL"}, {"orta": fetch.fetch("AAPL", "2y", "1d")}, None)
    assert a["name"] == "Apple Inc." and a["group"] == "stock" and "score" in a["horizons"]["orta"]


# ---------------------------------------------------------------- backtest
@pytest.mark.parametrize("symbol,iv", [("BTC-USD", "1h"), ("^NDX", "1d"), ("ETH-USD", "1wk"), ("Y", "1d")])
def test_score_series_matches_analyze_at_every_cut(symbol, iv):
    from analysis.signals import score_series

    df = demo(symbol, "", iv)
    if symbol == "Y":
        df = df.iloc[-150:]  # EMA200'ün henüz oluşmadığı bölge
    s = score_series(df)
    for end in sorted({e for e in (60, 61, 100, 199, 200, 201, len(df) - 7, len(df)) if e <= len(df)}):
        assert s.iloc[end - 1] == analyze(df.iloc[:end])["score"], end
    assert s.iloc[:59].isna().all()


def test_backtest_has_no_look_ahead():
    """Gelecekteki fiyatları değiştirmek geçmiş skorları değiştirmemeli."""
    from analysis.signals import score_series

    df = demo("BTC-USD", "", "1d")
    changed = df.copy()
    changed.iloc[400:, :] *= 3
    a, b = score_series(df), score_series(changed)
    pd.testing.assert_series_equal(a.iloc[:400], b.iloc[:400])


def test_backtest_summary_and_evidence():
    from analysis import backtest

    t = np.arange(600)
    df = frame(100 * 1.003**t * (1 + 0.02 * np.sin(t / 7)))
    sm = backtest.samples(df, 10)
    assert len(sm) == 600 - 59 - 10 and sm["ret"].iloc[0] == pytest.approx(df["Close"].iloc[69] / df["Close"].iloc[59] - 1)
    s = backtest.summarize(sm)
    assert s["n"] == len(sm) and sum(b["n"] for b in s["buckets"].values()) == s["n"]
    assert -1 <= s["ic"] <= 1 and 0 <= s["hit"] <= 100
    ev = backtest.evidence(s, 70)
    assert ev is None or ev["label"] == "strong_up"
    assert backtest.summarize(sm.iloc[:10]) is None


# ---------------------------------------------------------------- haber anı analizi
def test_event_reaction():
    from datetime import datetime, timezone

    from analysis import events
    from analysis.signals import score_series

    idx = pd.date_range("2026-11-01", periods=200, freq="h", tz="UTC")
    c = pd.Series(100 + np.arange(200, dtype=float), index=idx)
    news = {"title": "Bitcoin jumps after ETF approval", "published": datetime(2026, 11, 3, 0, 30, tzinfo=timezone.utc).isoformat(),
            "impacts": [{"target": "crypto", "direction": 2, "horizon": "orta"}]}
    ev = events.event_for(news, {"BTC-USD": c}, {"BTC-USD": score_series(frame(c.values)).set_axis(idx)})
    assert ev["symbol"] == "BTC-USD" and ev["p0"] == 148.0  # haberden önceki son mum (00:00)
    assert ev["after"]["1"] == pytest.approx(100 * (149 / 148 - 1), abs=0.01) and ev["matched"] is True
    assert ev["pre_pct"] == pytest.approx(100 * (148 / 124 - 1), abs=0.01)
    gold = dict(news, title="Gold rallies", impacts=[{"target": "metals", "direction": -1, "horizon": "kisa"}])
    assert events.pick_symbol(gold, {"GC=F": c, "BTC-USD": c}) == "GC=F"
    assert events.event_for(gold, {"BTC-USD": c}, {}) is None  # sembolün verisi yok
    st = events.reaction_stats([dict(news, event=ev), dict(news, event=dict(ev, matched=False))])
    assert st["crypto"] == {"n": 2, "matched": 1, "pct": 50.0}


def test_demo_run_writes_all_files(tmp_path, monkeypatch):
    import json

    import run

    monkeypatch.setattr(run, "DATA", tmp_path)
    monkeypatch.setattr(run, "WATCHLIST", tmp_path / "w.json")
    monkeypatch.setattr(__import__("sys"), "argv", ["run.py", "--demo"])
    assert run.main() == 0
    latest = json.loads((tmp_path / "latest.json").read_text())
    assert set(latest["sections"]) >= {"crypto", "us", "bist", "commodities", "fx", "watch"}
    assert len(latest["rank"]["coins"]["buy"]) <= 5 and latest["fx"]["rates"]["USD"]["TRY"] > 0
    for sec in latest["sections"].values():
        for a in sec:
            assert (tmp_path / "assets" / f"{a['file']}.json").exists()


def test_sentiment_sources_and_fallback():
    import json as _json
    from datetime import datetime, timezone

    import run

    html = ('<html><meta name="description" content="Stock Market Fear and Greed Index is currently at 35 (Fear)">'
            '<script id="__NEXT_DATA__" type="application/json">'
            + _json.dumps({"props": {"pageProps": {"data": {"fgi": {"latest": {"now": 35, "previous_close": 29,
                                                                               "one_week_ago": 11, "one_month_ago": 26}}}}}})
            + "</script></html>")
    pages = {
        "https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest": '{"data":{"value":10,"value_classification":"Extreme fear"}}',
        "https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/historical?limit=2": '{"data":[{"value":10},{"value":9}]}',
        "https://feargreedmeter.com/": html,
    }

    def get(url, accept="application/json"):
        if url not in pages:
            raise OSError("blocked")
        return pages[url]

    now = datetime(2026, 12, 2, tzinfo=timezone.utc)
    s = run.sentiment(now, get)
    assert s["crypto"] == {"value": 10, "label": "Extreme fear", "prev": 9, "source": "CoinMarketCap"}
    assert s["stocks"]["value"] == 35 and s["stocks"]["prev"] == 29 and s["stocks"]["label"] == "Fear"
    # meta açıklamasına düşüş ve kripto yedeği
    assert run.parse_feargreedmeter('<meta content="Index is currently at 61 (Greed)">')["label"] == "Greed"
    del pages["https://pro-api.coinmarketcap.com/public-api/v3/fear-and-greed/latest"]
    pages["https://api.alternative.me/fng/?limit=2"] = '{"data":[{"value":"12","value_classification":"Extreme Fear"},{"value":"19"}]}'
    s = run.sentiment(now, get)
    assert s["crypto"]["source"] == "alternative.me" and s["crypto"]["prev"] == 19 and "crypto_error" in s


# ---------------------------------------------------------------- öğrenen model
def _toy_weights(t=0.05, ok_long=True, ok_short=False):
    from analysis import model as M

    n = len(M.feature_names("1d"))
    params = {"mean": [0.0] * n, "std": [1.0] * n, "coef": [0.0] * (n - 1) + [2.0], "b": 0.0}  # yalnızca skor
    stats = {"long": {"n": 500, "hit": 58.0, "base": 55.0, "ok": ok_long}, "short": {"n": 500, "hit": 48.0, "base": 45.0, "ok": ok_short}}
    return {"trained_at": "x", "horizons": {"orta": {"interval": "1d", "fwd": 20, "t": t, "feats": M.feature_names("1d"),
                                                     "groups": {"all": {"params": params, "stats": stats, "assets": 1}}}}}


def test_model_prob_and_decide():
    from analysis import model as M

    w = _toy_weights()
    hm = w["horizons"]["orta"]
    params = hm["groups"]["all"]["params"]
    x = [0.0] * (len(params["coef"]) - 1) + [0.5]
    p = M.prob(params, x)
    assert p == pytest.approx(1 / (1 + np.exp(-1.0)))
    assert M.decide(hm, "stock", p)["signal"] == "long"  # grup modeli yoksa "all"
    d = M.decide(hm, "stock", 1 - p)
    assert d["signal"] == "wait" and d["unreliable"] == "short"  # short testte tutmadı -> Bekle
    assert M.decide(hm, "stock", 0.52)["signal"] == "wait"  # eşiğin içinde
    assert M.prob(params, [float("nan")] * len(params["coef"])) is None  # özelliklerin çoğu yok


def test_model_features_are_causal():
    from analysis import model as M

    df = demo("BTC-USD", "", "1d")
    changed = df.copy()
    changed.iloc[400:, :] *= 2
    a, b = M.features(df, "1d"), M.features(changed, "1d")
    pd.testing.assert_frame_equal(a.iloc[:400], b.iloc[:400])
    assert list(a.columns) == M.feature_names("1d")


def test_build_asset_uses_model_signal_and_rank():
    import run

    w = _toy_weights()
    a = run.build_asset({"symbol": "AAPL"}, frames_for("AAPL"), None, weights=w)
    m = a["horizons"]["orta"]["model"]
    assert a["horizons"]["orta"]["signal"] == m["signal"]
    assert a["signal"] in ("long", "wait") and a["edge"] is not None
    sig, edge = run.overall_signal({"kisa": {"model": {"p": 0.6, "signal": "long"}}, "orta": {"model": {"p": 0.3, "signal": "short"}}})
    assert sig == "wait"  # vadeler çelişiyor


def test_trainer_on_synthetic_archive(tmp_path):
    """Eğitim betiği uçtan uca çalışmalı ve sitenin beklediği yapıyı yazmalı."""
    import gzip
    import json

    from research import train

    rows = []
    for s in ("AAPL", "MSFT", "BTC-USD", "^GSPC"):
        for iv in ("1d", "1wk", "1h"):
            df = demo(s, "", iv)
            for t, r in df.iterrows():
                rows.append((iv, s, t.strftime("%Y-%m-%dT%H:%M:%SZ"), r.Open, r.High, r.Low, r.Close, 1000))
    for iv in ("1d", "1wk", "1h"):
        with gzip.open(tmp_path / f"{iv}.csv.gz", "wt") as fh:
            fh.write("symbol,time,open,high,low,close,volume\n")
            for r in rows:
                if r[0] == iv:
                    fh.write(",".join(map(str, r[1:])) + "\n")
    from research import evaluate as E

    saved = dict(E.SETUP)
    E.SETUP.update({"1d": (20, "QS", "2000-01-01"), "1h": (24, "MS", "2000-01-01"), "1wk": (12, "YS", "2000-01-01")})
    saved_min = train.MIN_ROWS
    train.MIN_ROWS = 300
    try:
        out = tmp_path / "w.json"
        assert train.main(str(tmp_path), str(out)) == 0
    finally:
        E.SETUP.clear(); E.SETUP.update(saved); train.MIN_ROWS = saved_min
    w = json.loads(out.read_text())
    assert set(w["horizons"]) == {"kisa", "orta", "uzun"}
    g = w["horizons"]["orta"]["groups"]["all"]
    assert len(g["params"]["coef"]) == len(w["horizons"]["orta"]["feats"]) and "long" in g["stats"]


def test_rank_always_fills_both_sides():
    """Güvenilir Short sinyali hiç olmasa da satım listesi boş kalmaz; eğilimi en düşük olanlar 'lean' olarak gelir."""
    import run

    def asset(s, edge, sig):
        return {"symbol": s, "composite": 0, "name": s, "section": None, "group": "stock", "user": False, "price": 1,
                "change_pct": 0, "composite_label": "x", "signal": sig, "news_target": None, "horizons": {}, "edge": edge}

    pool = [asset(f"S{i}", e, "long" if e > 4 else "wait") for i, e in enumerate([9, 7, 5, 3, 1, -1, -2, -3, -4, -6, -8, 2])]
    r = run.rank(pool, [a["symbol"] for a in pool])
    buy, sell = [x["symbol"] for x in r["buy"]], [x["symbol"] for x in r["sell"]]
    assert len(buy) == len(sell) == run.TOP_N and not set(buy) & set(sell)
    assert buy[:3] == ["S0", "S1", "S2"] and [x["pick"] for x in r["buy"][:3]] == ["signal"] * 3
    assert r["buy"][3]["pick"] == "lean" and sell[0] == "S10" and all(x["pick"] == "lean" for x in r["sell"])
    # her şey tek yöne bakıyorsa bile karşı liste dolar: en zayıflar aday olarak gelir
    allong = [asset(f"L{i}", e, "long") for i, e in enumerate([9, 8, 7, 6, 5, 4, 3, 2, 1, 0.5])]
    r = run.rank(allong, [a["symbol"] for a in allong])
    assert [x["symbol"] for x in r["sell"]] == ["L9", "L8", "L7", "L6", "L5"] and all(x["pick"] == "lean" for x in r["sell"])


def test_market_extra_and_spark():
    import run

    def s(sym, sec=None):
        return {"symbol": sym, "name": sym, "section": sec, "group": "x", "user": False, "price": 1, "change_pct": 0,
                "composite": 0, "composite_label": "x", "signal": "wait", "news_target": None, "horizons": {},
                "chart": {"close": list(range(40))}}
    by = {k: s(k) for k in ("BTC-USD", "ETH-USD", "AAPL", "THYAO.IS", "GARAN.IS")}
    sections = {"crypto": [run.summary(by["BTC-USD"])], "bist": [run.summary(by["THYAO.IS"])]}
    extra = run.market_extra(by, sections)
    assert [a["symbol"] for a in extra["crypto"]] == ["ETH-USD"] and [a["symbol"] for a in extra["us"]] == ["AAPL"]
    assert [a["symbol"] for a in extra["bist"]] == ["GARAN.IS"]
    assert run.summary(by["AAPL"])["spark"] == list(range(10, 40))


def test_bist100_joins_hourly_analysis(monkeypatch):
    import run
    monkeypatch.setattr(run, "BIST100", [("THYAO.IS", "Türk Hava Yolları"), ("NTGAZ.IS", "Naturelgaz"), ("GARAN.IS", "Garanti")])
    specs = {a["symbol"]: a for a in run.all_assets([])}
    assert specs["NTGAZ.IS"]["rank_only"] and specs["NTGAZ.IS"]["group"] == "stock"
    assert specs["THYAO.IS"]["section"] == "bist"  # bölümde olan tekrar eklenmez
    assert sum(1 for a in run.all_assets([]) if a["symbol"] == "GARAN.IS") == 1

    def s(sym):
        return {"symbol": sym, "name": sym, "section": None, "group": "stock", "user": False, "price": 1, "change_pct": 0,
                "composite": 0, "composite_label": "x", "signal": "wait", "news_target": None, "horizons": {},
                "chart": {"close": list(range(40))}}
    by = {k: s(k) for k in ("THYAO.IS", "NTGAZ.IS", "GARAN.IS")}
    extra = run.market_extra(by, {"bist": [run.summary(by["THYAO.IS"])]})
    assert [a["symbol"] for a in extra["bist"]] == ["GARAN.IS", "NTGAZ.IS"]


def test_reactions_use_news_history(tmp_path, monkeypatch):
    """Uyuşma oranı 30 günlük haber geçmişinden hesaplanır (güncel haberlerin 24 saatlik sonucu henüz yoktur)."""
    import json as _json

    import numpy as np
    import pandas as pd

    import run
    idx = pd.date_range("2026-11-20", periods=200, freq="h", tz="UTC")
    close = pd.Series(np.linspace(100, 120, 200), index=idx)
    hourly = {"BTC-USD": pd.DataFrame({"Open": close, "High": close, "Low": close, "Close": close, "Volume": 1.0})}
    hist = tmp_path / "h.jsonl"
    rows = [{"id": "a", "published": "2026-11-22T10:00:00+00:00", "title": "Bitcoin rallies",
             "impacts": [{"target": "crypto", "direction": 2}]},
            {"id": "b", "published": "2026-11-23T10:00:00+00:00", "title": "Bitcoin slumps",
             "impacts": [{"target": "crypto", "direction": -2}]}]
    hist.write_text("".join(_json.dumps(r) + "\n" for r in rows), encoding="utf-8")
    monkeypatch.setattr(run, "NEWS_HISTORY", hist)
    news = run.attach_events({"items": [dict(rows[0], published="2026-11-28T05:00:00+00:00")]}, hourly)
    assert news["reactions"]["crypto"] == {"n": 2, "matched": 1, "pct": 50.0}
