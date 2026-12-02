import json

import directory as D

NASDAQ = """Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares
AAPL|Apple Inc. - Common Stock|Q|N|N|100|N|N
TTWO|Take-Two Interactive Software, Inc. - Common Stock|Q|N|N|100|N|N
QQQ|Invesco QQQ Trust, Series 1|G|N|N|100|Y|N
AACIW|Armada Acquisition Corp. III - Warrant|G|N|N|100|N|N
ZZZT|Test Co - Common Stock|Q|Y|N|100|N|N
File Creation Time: 1201202622:00|||||||"""
OTHER = """ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol
BRK.B|Berkshire Hathaway Inc. Class B Common Stock|N|BRK.B|N|100|N|BRK=B
SPY|SPDR S&P 500 ETF Trust|P|SPY|Y|100|N|SPY"""
GECKO = json.dumps([{"symbol": "btc", "name": "Bitcoin", "market_cap_rank": 1}, {"symbol": "eth", "name": "Ethereum", "market_cap_rank": 2},
                    {"symbol": "weird token!", "name": "X", "market_cap_rank": 9},
                    {"symbol": "nvdax", "name": "NVIDIA xStock", "market_cap_rank": 300}, {"symbol": "wbtc", "name": "Wrapped Bitcoin", "market_cap_rank": 20}])


def fake(url):
    return {D.NASDAQ: NASDAQ, D.OTHER: OTHER, D.COINGECKO: GECKO}[url]


def test_directory_build():
    rows = {r[0]: r for r in D.build(fake)}
    assert rows["TTWO"][1] == "Take-Two Interactive Software, Inc." and rows["TTWO"][2] == "s"
    assert rows["QQQ"][2] == "e" and "AACIW" not in rows and "ZZZT" not in rows
    assert "NVDAX-USD" not in rows and "WBTC-USD" not in rows  # token'laştırılmış hisse ve sarmalanmış coin elenir
    assert rows["BRK-B"][1].startswith("Berkshire Hathaway")
    assert rows["BTC-USD"][1] == "Bitcoin" and rows["BTC-USD"][3] == 1  # takip edilen ve en büyük coin
    assert rows["THYAO.IS"][2] == "b" and rows["GC=F"][4][0] == "altın"
    assert rows["AAPL"][3] == 10  # sitede takip ediliyor -> önde


def test_directory_survives_source_errors():
    def broken(url):
        raise OSError("down")
    rows = {r[0]: r for r in D.build(broken)}
    assert "BTC-USD" in rows and "GARAN.IS" in rows and "TRY=X" in rows
