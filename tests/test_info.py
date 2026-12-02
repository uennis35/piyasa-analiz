import json
from datetime import datetime, timedelta, timezone

from analysis import info


def test_coin_base():
    assert info.coin_base("BTC-USD") == "BTC"
    assert info.coin_base("UNI7083-USD") == "UNI"
    assert info.coin_base("1INCH-USD") == "1INCH"
    assert info.coin_base("AAPL") is None


def test_parse_coingecko_picks_largest_and_ratio():
    rows = [
        {"id": "bitcoin", "symbol": "btc", "name": "Bitcoin", "market_cap": 1000, "total_volume": 20, "max_supply": 21e6,
         "ath_date": "2025-10-06T00:00:00Z", "fully_diluted_valuation": None},
        {"id": "fake-btc", "symbol": "btc", "name": "Fake", "market_cap": 1},
        {"id": "eth", "symbol": "eth", "name": "Ethereum", "market_cap": 500},
    ]
    out = info.parse_coingecko(rows, {"BTC"})
    assert set(out) == {"BTC"}
    assert out["BTC"]["cg_id"] == "bitcoin" and out["BTC"]["vol_mcap"] == 2.0
    assert out["BTC"]["ath_date"].startswith("2025") and out["BTC"]["fdv"] is None


def test_parse_yf_converts_yield():
    d = info.parse_yf({"marketCap": 3e12, "trailingAnnualDividendYield": 0.0042, "sector": "Technology", "beta": float("nan")})
    assert d == {"market_cap": 3e12, "div_yield": 0.42, "sector": "Technology"}


def test_update_uses_cache_and_ttl(tmp_path):
    now = datetime(2026, 12, 2, 12, tzinfo=timezone.utc)
    cache = tmp_path / "info.json"
    calls = []

    def yf_info(s):
        calls.append(s)
        return {"marketCap": 10}

    def cg(url):
        return [{"id": "bitcoin", "symbol": "btc", "name": "Bitcoin", "market_cap": 5}]

    out = info.update(["BTC-USD", "AAPL"], cache, now, get_json=cg, yf_info=yf_info)
    assert out["items"]["BTC-USD"]["market_cap"] == 5 and out["items"]["AAPL"]["market_cap"] == 10
    # 1 saat sonra hisse yeniden sorgulanmaz; CoinGecko düşerse eski kripto verisi kalır
    def down(url):
        raise OSError("down")
    out = info.update(["BTC-USD", "AAPL"], cache, now + timedelta(hours=1), get_json=down, yf_info=yf_info)
    assert calls == ["AAPL"] and out["items"]["BTC-USD"]["market_cap"] == 5
    assert json.loads(cache.read_text())["items"]["AAPL"]["src"] == "yahoo"
