from datetime import datetime, timedelta, timezone

from analysis import cryptomcap as C

NOW = datetime(2026, 12, 7, 6, 30, tzinfo=timezone.utc)


def glob(total=3.0e12):
    return {"data": {"total_market_cap": {"usd": total}, "total_volume": {"usd": 1.5e11},
                     "market_cap_change_percentage_24h_usd": -4.2, "market_cap_percentage": {"btc": 57.1, "eth": 9.8}}}


def chart(days, cap):
    t0 = int((NOW - timedelta(days=days)).timestamp() * 1000)
    return {"market_caps": [[t0 + i * 86400000, cap] for i in range(days)]}


def fake(total=3.0e12, fail_global=False, short_coin=False):
    calls = []

    def get(url):
        calls.append(url)
        if url == C.GLOBAL_URL:
            if fail_global:
                raise OSError("down")
            return glob(total)
        if url == C.TOP_URL:
            return [{"id": "bitcoin", "market_cap": 1.5e12}, {"id": "newcoin", "market_cap": 0.5e12}]
        if "bitcoin" in url:
            return chart(365, 1.0e12)
        return chart(40 if short_coin else 365, 0.5e12)
    return get, calls


def test_first_run_backfills_and_marks_estimates(tmp_path):
    get, calls = fake()
    out = C.update(tmp_path / "m.json", NOW, get, sleep=lambda s: None)
    assert out["total"] == 3.0e12 and out["btc_dom"] == 57.1 and out["chg24"] == -4.2
    est = [d for d in out["daily"] if d[2] == 1]
    assert len(est) >= 300
    # bugünkü ilk-2 toplamı 2e12 -> oran 1.5; geçmişteki toplam 1.5e12 * 1.5
    assert est[0][1] == 2_250_000_000_000
    assert out["daily"][-1] == ["2026-12-07", 3_000_000_000_000, 0]
    assert len(out["hourly"]) == 1


def test_short_history_coin_is_skipped(tmp_path):
    get, _ = fake(short_coin=True)
    out = C.update(tmp_path / "m.json", NOW, get, sleep=lambda s: None)
    est = [d for d in out["daily"] if d[2] == 1]
    assert est[0][1] == 2_000_000_000_000  # yalnız bitcoin: oran 3e12/1.5e12 = 2, geçmiş 1e12*2


def test_second_run_does_not_backfill_again(tmp_path):
    get, _ = fake()
    C.update(tmp_path / "m.json", NOW, get, sleep=lambda s: None)
    get2, calls2 = fake(total=3.3e12)
    out = C.update(tmp_path / "m.json", NOW + timedelta(hours=1), get2, sleep=lambda s: None)
    assert calls2 == [C.GLOBAL_URL]
    assert out["daily"][-1][1] == 3_300_000_000_000 and len(out["hourly"]) == 2


def test_source_down_keeps_previous(tmp_path):
    get, _ = fake()
    C.update(tmp_path / "m.json", NOW, get, sleep=lambda s: None)
    bad, _ = fake(fail_global=True)
    out = C.update(tmp_path / "m.json", NOW + timedelta(hours=1), bad, sleep=lambda s: None)
    assert out["total"] == 3.0e12


def test_no_data_at_all_returns_none(tmp_path):
    bad, _ = fake(fail_global=True)
    assert C.update(tmp_path / "m.json", NOW, bad, sleep=lambda s: None) is None


def test_backfill_spreads_over_runs_and_survives_rate_limit(tmp_path):
    state = {"fail": True}

    def get(url):
        if url == C.GLOBAL_URL:
            return glob()
        if url == C.TOP_URL:
            return [{"id": "a", "market_cap": 1e12}, {"id": "b", "market_cap": 1e12}, {"id": "c", "market_cap": 1e12}]
        if "/c/" in url and state["fail"]:
            raise OSError("HTTP Error 429: Too Many Requests")
        return chart(365, 1e12)
    path = tmp_path / "m.json"
    out = C.update(path, NOW, get, sleep=lambda s: None)  # a, b indirildi
    assert not any(d[2] for d in out["daily"]) and "backfill" not in out
    out = C.update(path, NOW + timedelta(hours=1), get, sleep=lambda s: None)  # c: 429
    assert not any(d[2] for d in out["daily"])
    state["fail"] = False
    out = C.update(path, NOW + timedelta(hours=2), get, sleep=lambda s: None)  # c tamam -> birleştir
    est = [d for d in out["daily"] if d[2] == 1]
    assert len(est) >= 300 and est[0][1] == 3_000_000_000_000
