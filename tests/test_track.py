"""Canlı sinyal sicili: kayıt, tekrar etmeme, vade sonunda sonuçlandırma."""
from datetime import datetime, timedelta, timezone

from analysis import track


def latest_with(price, sig="long", p=0.6, group="crypto", sym="BTC-USD"):
    a = {"symbol": sym, "name": "Bitcoin", "group": group, "price": price,
         "h": {"kisa": {"s": sig, "p": p}, "orta": {"s": "wait", "p": 0.51}, "uzun": None}}
    return {"sections": {"crypto": [a]}, "more": {}, "rank": {"coins": {"buy": [a], "sell": []}}}


def test_records_once_per_day_and_resolves_after_horizon():
    t0 = datetime(2026, 12, 1, 10, tzinfo=timezone.utc)
    recs = []
    assert track.update(recs, latest_with(100), t0) == (1, 0)  # yalnızca güvenilir (long/short) sinyal
    assert track.update(recs, latest_with(101), t0 + timedelta(hours=1)) == (0, 0)  # aynı gün tekrar yok
    added, resolved = track.update(recs, latest_with(110), t0 + timedelta(days=1, hours=1))
    assert resolved == 1 and recs[0]["hit"] is True and recs[0]["ret"] == 10.0 and added == 1
    s = track.summarize(recs, t0 + timedelta(days=1, hours=1))
    assert s["by_horizon"]["kisa"]["n"] == 1 and s["by_horizon"]["kisa"]["hit"] == 100.0 and s["total"]["open"] == 1
    assert s["since"] == "2026-12-01" and s["open"][0]["due"] == "2026-12-03"
    ba = s["by_asset"]["BTC-USD"]
    assert ba["n"] == 1 and ba["hit"] == 100.0 and ba["open"] == 1 and len(ba["items"]) == 2
    assert ba["items"][0]["due"] == "2026-12-03" and ba["items"][1]["hit"] is True and "due" not in ba["items"][1]


def test_short_signal_and_stock_horizon():
    t0 = datetime(2026, 12, 1, 15, tzinfo=timezone.utc)
    recs = []
    track.update(recs, latest_with(50, sig="short", group="stock", sym="AAPL"), t0)
    track.update(recs, latest_with(45, sig="wait", group="stock", sym="AAPL"), t0 + timedelta(days=2))
    assert recs[0].get("exit") is None  # hisselerde kısa vade 5 takvim günü
    track.update(recs, latest_with(45, sig="wait", group="stock", sym="AAPL"), t0 + timedelta(days=5))
    assert recs[0]["hit"] is True and recs[0]["ret"] == 10.0


def test_main_writes_files(tmp_path):
    import json
    lp = tmp_path / "latest.json"
    lp.write_text(json.dumps(latest_with(100)), encoding="utf-8")
    track.main(["--log", str(tmp_path / "s" / "signals.jsonl"), "--latest", str(lp), "--out", str(tmp_path / "track.json")])
    out = json.loads((tmp_path / "track.json").read_text(encoding="utf-8"))
    assert out["total"]["open"] == 1 and (tmp_path / "s" / "signals.jsonl").read_text().count("\n") == 1
