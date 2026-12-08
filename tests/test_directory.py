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


def _rsc(s: str) -> str:
    """KAP sayfası veriyi bir JS dizesi içinde gömer: tırnaklar kaçışlı gelir."""
    return '<script>self.__next_f.push([1,"' + s.replace('"', '\\"') + '"])</script>'


def _row(code, title):
    return '{"stockCode":"%s","title":"%s","types":"IGS","mkkMemberOid":"x","fundOid":null}' % (code, title)


def _market(name, rows):
    return '{"marketNo":1,"marketName":"%s","marketDetailContentList":[%s]}' % (name, ",".join(_row(*r) for r in rows))


def kap_markets(n_extra=310):
    extra = [(f"ZZ{i:03d}", f"DENEME {i} SANAYİ VE TİCARET A.Ş.") for i in range(n_extra)]
    return _rsc("[" + ",".join([
        _market("YILDIZ PAZAR", [("THYAO", "TÜRK HAVA YOLLARI A.O."), ("ISCTR", "TÜRKİYE İŞ BANKASI A.Ş.")]),
        _market("ANA PAZAR", [("ACSEL", "ACISELSAN ACIPAYAM SELÜLOZ SANAYİ VE TİCARET A.Ş."), ("THYAO", "TÜRK HAVA YOLLARI A.O.")] + extra),
        _market("YAKIN İZLEME PAZARI", [("ATEKS", "AKIN TEKSTİL A.Ş.")]),
        _market("KESİN ALIM SATIM PAZARI", [("TFNVK", "BİR FİNANSMAN A.Ş.")]),  # pay piyasası değil
        _market("GÖZALTI PAZARI", [("ADLVY", "ADİL VARLIK A.Ş.")]),
    ]) + "]")


def kap_indices(n=100):
    rows = ",".join(_row(f"B{i:03d}", f"ŞİRKET {i} A.Ş.") for i in range(n - 1)) + "," + _row("THYAO", "TÜRK HAVA YOLLARI A.O.")
    return _rsc('[{"code":"XU100","content":[%s],"indicesNo":100,"name":"BIST 100"},{"code":"XU030","content":[%s]}]'
                % (rows, _row("AKBNK", "AKBANK T.A.Ş.")))


def test_tr_title():
    assert D.tr_title("TÜRK HAVA YOLLARI A.O.") == "Türk Hava Yolları"
    assert D.tr_title("TÜRKİYE İŞ BANKASI A.Ş.") == "Türkiye İş Bankası"
    assert D.tr_title("BİM BİRLEŞİK MAĞAZALAR A.Ş.") == "BİM Birleşik Mağazalar"
    assert D.tr_title("AKFEN GAYRİMENKUL YATIRIM ORTAKLIĞI A.Ş.") == "Akfen GYO"
    assert D.tr_title("TÜPRAŞ-TÜRKİYE PETROL RAFİNERİLERİ A.Ş.") == "Tüpraş-Türkiye Petrol Rafinerileri"


def test_kap_parsers():
    rows = dict(D.parse_kap_markets(kap_markets(0)))
    assert set(rows) == {"THYAO", "ISCTR", "ACSEL", "ATEKS"}  # yalnız pay pazarları, tekrarsız
    assert rows["ACSEL"] == "Acıselsan Acıpayam Selüloz"
    idx = D.parse_kap_index(kap_indices())
    assert len(idx) == 100 and idx[-1] == ("THYAO", "Türk Hava Yolları") and ("AKBNK", "Akbank") not in idx


def test_build_adds_all_bist_and_writes_bist100(tmp_path):
    pages = {D.NASDAQ: NASDAQ, D.OTHER: OTHER, D.COINGECKO: GECKO, D.KAP_MARKETS: kap_markets(), D.KAP_INDICES: kap_indices()}
    out = tmp_path / "bist100.json"
    rows = {r[0]: r for r in D.build(pages.__getitem__, bist100_out=out)}
    assert rows["ACSEL.IS"][1:3] == ["Acıselsan Acıpayam Selüloz", "b"] and "ZZ309.IS" in rows
    assert "TFNVK.IS" not in rows and "ADLVY.IS" not in rows
    assert rows["THYAO.IS"][1] == "Türk Hava Yolları"
    b = json.loads(out.read_text(encoding="utf-8"))
    assert len(b["items"]) == 100 and ["THYAO.IS", "Türk Hava Yolları"] in b["items"]


def test_build_ignores_short_or_broken_kap(tmp_path):
    pages = {D.NASDAQ: NASDAQ, D.OTHER: OTHER, D.COINGECKO: GECKO, D.KAP_MARKETS: kap_markets(5), D.KAP_INDICES: kap_indices(40)}
    out = tmp_path / "bist100.json"
    rows = {r[0]: r for r in D.build(pages.__getitem__, bist100_out=out)}
    assert "ACSEL.IS" not in rows and "GARAN.IS" in rows and not out.exists()
