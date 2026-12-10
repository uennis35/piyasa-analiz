"""Arama rehberi: sembol + ad + tür. Sitede ada göre arama ve yazarken öneri listesi bundan yapılır.

    python directory.py site/symbols.json

Kaynaklar (hepsi ücretsiz ve anahtarsız):
  - ABD hisse ve ETF'leri: Nasdaq Trader sembol dosyaları (nasdaqlisted.txt, otherlisted.txt)
  - Kripto: CoinGecko piyasa değerine göre ilk 250 coin
  - BIST: KAP (Kamuyu Aydınlatma Platformu) pazar listesi -> Yıldız, Ana, Alt ve Yakın İzleme pazarlarındaki tüm paylar;
    KAP endeks sayfasından BIST 100 bileşenleri (bist100.json, saatlik analize girer). KAP okunamazsa aşağıdaki liste kullanılır.
  - Endeks, emtia, döviz: aşağıdaki listeler ve config.py
Haftalık "Veri arsivi" iş akışı çalıştırır ve site/symbols.json olarak kaydeder.
"""
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from config import RANK_UNIVERSE, SECTIONS

UA = "piyasa-analiz/1.0 (+https://github.com/uennis35/piyasa-analiz)"
NASDAQ = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt"
OTHER = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt"
KAP_MARKETS = "https://kap.org.tr/tr/Pazarlar?market=QklTVCBTVEFS"  # sayfa tüm pazarları birlikte içerir
KAP_INDICES = "https://kap.org.tr/tr/Endeksler"
EQUITY_MARKETS = ("YILDIZ PAZAR", "ANA PAZAR", "ALT PAZAR", "YAKIN İZLEME PAZARI")
BIST100_FILE = Path(__file__).with_name("bist100.json")
COINGECKO = "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1"

# tür kodları: s hisse, e ETF, c kripto, b BIST, i endeks, f emtia, x döviz, m ABD yatırım fonu (t: TEFAS fonu, sitede eklenir)
BIST = [
    ("XU100", "BIST 100 Endeksi"), ("XU030", "BIST 30 Endeksi"), ("AKBNK", "Akbank"), ("ARCLK", "Arçelik"),
    ("ASELS", "Aselsan"), ("BIMAS", "BİM Birleşik Mağazalar"), ("EKGYO", "Emlak Konut GYO"), ("ENKAI", "Enka İnşaat"),
    ("EREGL", "Ereğli Demir Çelik"), ("FROTO", "Ford Otosan"), ("GARAN", "Garanti BBVA"), ("HEKTS", "Hektaş"),
    ("ISCTR", "Türkiye İş Bankası"), ("KCHOL", "Koç Holding"), ("KOZAL", "Koza Altın"), ("KRDMD", "Kardemir"),
    ("PETKM", "Petkim"), ("PGSUS", "Pegasus Hava Yolları"), ("SAHOL", "Sabancı Holding"), ("SASA", "SASA Polyester"),
    ("SISE", "Şişecam"), ("TAVHL", "TAV Havalimanları"), ("TCELL", "Turkcell"), ("THYAO", "Türk Hava Yolları"),
    ("TOASO", "Tofaş"), ("TTKOM", "Türk Telekom"), ("TUPRS", "Tüpraş"), ("VAKBN", "Vakıfbank"), ("YKBNK", "Yapı Kredi"),
    ("HALKB", "Halkbank"), ("ALARK", "Alarko Holding"), ("ASTOR", "Astor Enerji"), ("MGROS", "Migros"), ("ULKER", "Ülker"),
    ("DOAS", "Doğuş Otomotiv"), ("AEFES", "Anadolu Efes"), ("CCOLA", "Coca-Cola İçecek"), ("ENJSA", "Enerjisa"),
    ("GUBRF", "Gübre Fabrikaları"), ("SOKM", "Şok Marketler"), ("TSKB", "Türkiye Sınai Kalkınma Bankası"),
    ("VESTL", "Vestel"), ("ISMEN", "İş Yatırım"), ("AGHOL", "Anadolu Grubu Holding"), ("BRSAN", "Borusan Boru"),
    ("CIMSA", "Çimsa"), ("OTKAR", "Otokar"), ("TKFEN", "Tekfen Holding"), ("KOZAA", "Koza Anadolu Metal"),
    ("OYAKC", "Oyak Çimento"), ("KONTR", "Kontrolmatik"), ("ODAS", "Odaş Elektrik"),
]
EXTRA = [  # endeks, emtia, döviz: (sembol, ad, tür, takma adlar)
    ("^NDX", "Nasdaq-100", "i", ["nasdaq 100", "nasdaq"]), ("^IXIC", "Nasdaq Composite", "i", ["nasdaq bileşik"]),
    ("^GSPC", "S&P 500", "i", ["sp500", "s&p", "spx"]), ("^DJI", "Dow Jones Industrial Average", "i", ["dow", "dow jones"]),
    ("^RUT", "Russell 2000", "i", []), ("^VIX", "CBOE Volatility Index", "i", ["vix", "korku endeksi"]),
    ("^GDAXI", "DAX", "i", ["almanya"]), ("^FTSE", "FTSE 100", "i", ["ingiltere"]), ("^N225", "Nikkei 225", "i", ["japonya"]),
    ("GC=F", "Gold", "f", ["altın", "ons altın", "xau"]), ("SI=F", "Silver", "f", ["gümüş", "xag"]),
    ("PL=F", "Platinum", "f", ["platin"]), ("PA=F", "Palladium", "f", ["paladyum"]), ("HG=F", "Copper", "f", ["bakır"]),
    ("BZ=F", "Brent Crude Oil", "f", ["brent", "petrol", "oil"]), ("CL=F", "WTI Crude Oil", "f", ["wti", "ham petrol"]),
    ("NG=F", "Natural Gas", "f", ["doğalgaz", "gas"]), ("ZW=F", "Wheat", "f", ["buğday"]), ("ZC=F", "Corn", "f", ["mısır"]),
    ("TRY=X", "USD/TRY", "x", ["dolar", "dolar tl", "usdtry"]), ("EURUSD=X", "EUR/USD", "x", ["euro dolar", "eurusd"]),
    ("EURTRY=X", "EUR/TRY", "x", ["euro", "euro tl", "eurtry"]), ("GBPUSD=X", "GBP/USD", "x", ["sterlin dolar", "cable"]),
    ("GBPTRY=X", "GBP/TRY", "x", ["sterlin", "sterlin tl"]), ("JPY=X", "USD/JPY", "x", ["yen"]),
    ("CHF=X", "USD/CHF", "x", ["frank"]), ("EURGBP=X", "EUR/GBP", "x", []),
]
POPULAR_ETFS = [  # aramada öne çıkan bilinen ETF'ler: (sembol, ad, takma adlar)
    ('SPY', 'SPDR S&P 500 ETF Trust', ['s&p 500 etf', 'sp500 etf']),
    ('VOO', 'Vanguard S&P 500 ETF', ['vanguard s&p 500']),
    ('IVV', 'iShares Core S&P 500 ETF', []),
    ('QQQ', 'Invesco QQQ Trust', ['nasdaq etf', 'nasdaq 100 etf']),
    ('VTI', 'Vanguard Total Stock Market ETF', ['total market etf']),
    ('DIA', 'SPDR Dow Jones Industrial Average ETF', ['dow jones etf']),
    ('IWM', 'iShares Russell 2000 ETF', ['russell 2000 etf']),
    ('VEA', 'Vanguard FTSE Developed Markets ETF', []),
    ('VWO', 'Vanguard FTSE Emerging Markets ETF', ['gelişen piyasalar etf']),
    ('EEM', 'iShares MSCI Emerging Markets ETF', ['emerging markets etf']),
    ('VT', 'Vanguard Total World Stock ETF', ['dünya etf', 'world etf']),
    ('GLD', 'SPDR Gold Shares', ['altın etf', 'gold etf']),
    ('IAU', 'iShares Gold Trust', []),
    ('SLV', 'iShares Silver Trust', ['gümüş etf', 'silver etf']),
    ('TLT', 'iShares 20+ Year Treasury Bond ETF', ['tahvil etf', 'bond etf']),
    ('IEF', 'iShares 7-10 Year Treasury Bond ETF', []),
    ('BND', 'Vanguard Total Bond Market ETF', []),
    ('HYG', 'iShares iBoxx $ High Yield Corporate Bond ETF', []),
    ('LQD', 'iShares iBoxx $ Investment Grade Corporate Bond ETF', []),
    ('XLK', 'Technology Select Sector SPDR Fund', ['teknoloji etf', 'tech etf']),
    ('XLF', 'Financial Select Sector SPDR Fund', ['finans etf']),
    ('XLE', 'Energy Select Sector SPDR Fund', ['enerji etf']),
    ('XLV', 'Health Care Select Sector SPDR Fund', ['sağlık etf']),
    ('SMH', 'VanEck Semiconductor ETF', ['çip etf', 'semiconductor etf']),
    ('SOXX', 'iShares Semiconductor ETF', []),
    ('ARKK', 'ARK Innovation ETF', ['ark', 'cathie wood']),
    ('SCHD', 'Schwab U.S. Dividend Equity ETF', ['temettü etf', 'dividend etf']),
    ('JEPI', 'JPMorgan Equity Premium Income ETF', []),
    ('VUG', 'Vanguard Growth ETF', []),
    ('VIG', 'Vanguard Dividend Appreciation ETF', []),
    ('IBIT', 'iShares Bitcoin Trust ETF', ['bitcoin etf']),
    ('FBTC', 'Fidelity Wise Origin Bitcoin Fund', []),
    ('ETHA', 'iShares Ethereum Trust ETF', ['ethereum etf']),
    ('TQQQ', 'ProShares UltraPro QQQ', ['3x nasdaq']),
    ('SQQQ', 'ProShares UltraPro Short QQQ', []),
    ('USO', 'United States Oil Fund', ['petrol etf', 'oil etf']),
    ('TUR', 'iShares MSCI Turkey ETF', ['türkiye etf', 'turkey etf']),
]
POPULAR_EU_ETFS = [  # Avrupa'da (Xetra .DE, Milano .MI, Amsterdam .AS, Paris .PA) euro ile işlem gören bilinen UCITS ETF'ler
    ('VWCE.DE', 'Vanguard FTSE All-World UCITS ETF (Acc)', ['vwce', 'all world', 'ftse all world', 'tüm dünya etf']),
    ('VWRL.AS', 'Vanguard FTSE All-World UCITS ETF (Dist)', ['vwrl', 'vwrd']),
    ('SWDA.MI', 'iShares Core MSCI World UCITS ETF (Acc)', ['swda', 'iwda', 'eunl', 'msci world', 'dünya etf ucits']),
    ('XDWD.DE', 'Xtrackers MSCI World UCITS ETF 1C', ['xdwd', 'msci world']),
    ('SPPW.DE', 'SPDR MSCI World UCITS ETF', ['sppw']),
    ('IUSQ.DE', 'iShares MSCI ACWI UCITS ETF (Acc)', ['iusq', 'acwi', 'ssac']),
    ('CSSPX.MI', 'iShares Core S&P 500 UCITS ETF (Acc)', ['cspx', 'sxr8', 's&p 500 ucits', 'sp500 ucits']),
    ('VUSA.DE', 'Vanguard S&P 500 UCITS ETF (Dist)', ['vusa', 'vuaa', 'vanguard s&p 500 ucits']),
    ('EQQQ.DE', 'Invesco EQQQ Nasdaq-100 UCITS ETF', ['eqqq', 'nasdaq 100 ucits']),
    ('SXRV.DE', 'iShares Nasdaq 100 UCITS ETF (Acc)', ['sxrv', 'cndx', 'cssx']),
    ('EIMI.MI', 'iShares Core MSCI EM IMI UCITS ETF (Acc)', ['eimi', 'is3n', 'emerging markets ucits', 'gelişen piyasalar ucits']),
    ('VFEM.DE', 'Vanguard FTSE Emerging Markets UCITS ETF (Dist)', ['vfem']),
    ('MEUD.PA', 'Amundi Core Stoxx Europe 600 UCITS ETF (Acc)', ['meud', 'stoxx 600']),
    ('EXSA.DE', 'iShares STOXX Europe 600 UCITS ETF (DE)', ['exsa', 'stoxx europe 600']),
    ('SMEA.MI', 'iShares Core MSCI Europe UCITS ETF (Acc)', ['smea', 'imae', 'msci europe', 'avrupa etf']),
    ('VEUR.AS', 'Vanguard FTSE Developed Europe UCITS ETF', ['veur']),
    ('SXRT.DE', 'iShares Core EURO STOXX 50 UCITS ETF (Acc)', ['sxrt', 'cse', 'euro stoxx 50']),
    ('EXS1.DE', 'iShares Core DAX UCITS ETF (DE)', ['exs1', 'dax etf']),
    ('IUSN.DE', 'iShares MSCI World Small Cap UCITS ETF (Acc)', ['iusn', 'wsml', 'world small cap']),
    ('ZPRV.DE', 'SPDR MSCI USA Small Cap Value Weighted UCITS ETF', ['zprv', 'small cap value']),
    ('XDEM.DE', 'Xtrackers MSCI World Momentum UCITS ETF 1C', ['xdem', 'momentum']),
    ('XDWT.DE', 'Xtrackers MSCI World Information Technology UCITS ETF 1C', ['xdwt', 'teknoloji ucits']),
    ('QDVE.DE', 'iShares S&P 500 Information Technology Sector UCITS ETF (Acc)', ['qdve', 'iuit']),
    ('IQQH.DE', 'iShares Global Clean Energy Transition UCITS ETF', ['iqqh', 'inrg', 'temiz enerji etf', 'clean energy']),
    ('ICGA.DE', 'iShares MSCI China UCITS ETF (Acc)', ['icga', 'çin etf', 'china ucits']),
    ('VHYL.MI', 'Vanguard FTSE All-World High Dividend Yield UCITS ETF', ['vhyl', 'temettü etf', 'dividend ucits']),
    ('AGGH.MI', 'iShares Core Global Aggregate Bond UCITS ETF EUR Hedged (Acc)', ['aggh', 'tahvil ucits', 'bond ucits']),
    ('EUN5.DE', 'iShares Core € Corp Bond UCITS ETF', ['eun5', 'ieac', 'şirket tahvili etf', 'corporate bond ucits']),
    ('IBCI.MI', 'iShares € Inflation Linked Govt Bond UCITS ETF (Acc)', ['ibci', 'enflasyon tahvil', 'inflation linked']),
    ('DBXG.DE', 'Xtrackers II Eurozone Government Bond 25+ UCITS ETF 1C', ['dbxg', 'euro devlet tahvili']),
    ('SGLD.MI', 'Invesco Physical Gold ETC', ['sgld', 'altın etc', 'gold etc']),
    ('4GLD.DE', 'Xetra-Gold', ['4gld', 'xetra gold', 'altın xetra']),
]
POPULAR_FUNDS = [  # ABD'nin bilinen yatırım fonları (borsada işlem görmez; günde bir fiyat)
    ('VFIAX', 'Vanguard 500 Index Fund Admiral', ['vanguard s&p 500 fund', 's&p 500 fon']),
    ('FXAIX', 'Fidelity 500 Index Fund', ['fidelity s&p 500']),
    ('SWPPX', 'Schwab S&P 500 Index Fund', ['schwab s&p 500']),
    ('VTSAX', 'Vanguard Total Stock Market Index Fund Admiral', ['total stock market fund']),
    ('FSKAX', 'Fidelity Total Market Index Fund', []),
    ('FZROX', 'Fidelity ZERO Total Market Index Fund', ['fidelity zero']),
    ('SWTSX', 'Schwab Total Stock Market Index Fund', []),
    ('VTIAX', 'Vanguard Total International Stock Index Fund Admiral', ['international fund']),
    ('FTIHX', 'Fidelity Total International Index Fund', []),
    ('SWISX', 'Schwab International Index Fund', []),
    ('VTWAX', 'Vanguard Total World Stock Index Fund Admiral', ['world fund']),
    ('VBTLX', 'Vanguard Total Bond Market Index Fund Admiral', ['bond fund', 'tahvil fonu']),
    ('FXNAX', 'Fidelity U.S. Bond Index Fund', []),
    ('VIGAX', 'Vanguard Growth Index Fund Admiral', []),
    ('VIMAX', 'Vanguard Mid-Cap Index Fund Admiral', []),
    ('VSMAX', 'Vanguard Small-Cap Index Fund Admiral', []),
    ('VSIAX', 'Vanguard Small-Cap Value Index Fund Admiral', []),
    ('VEXAX', 'Vanguard Extended Market Index Fund Admiral', []),
    ('VGSLX', 'Vanguard Real Estate Index Fund Admiral', ['reit fund', 'gayrimenkul fonu']),
    ('VBIAX', 'Vanguard Balanced Index Fund Admiral', []),
    ('VWELX', 'Vanguard Wellington Fund', ['wellington']),
    ('VWINX', 'Vanguard Wellesley Income Fund', ['wellesley']),
    ('VWIAX', 'Vanguard Wellesley Income Fund Admiral', []),
    ('VPMAX', 'Vanguard PRIMECAP Fund Admiral', ['primecap']),
    ('VGHCX', 'Vanguard Health Care Fund', ['sağlık fonu']),
    ('VTIVX', 'Vanguard Target Retirement 2045 Fund', ['target retirement']),
    ('VFFVX', 'Vanguard Target Retirement 2055 Fund', ['target retirement']),
    ('VTTSX', 'Vanguard Target Retirement 2060 Fund', ['target retirement']),
    ('FCNTX', 'Fidelity Contrafund', ['contrafund']),
    ('FMAGX', 'Fidelity Magellan Fund', ['magellan']),
    ('FDGRX', 'Fidelity Growth Company Fund', []),
    ('FBALX', 'Fidelity Balanced Fund', []),
    ('FOCPX', 'Fidelity OTC Portfolio', []),
    ('AGTHX', 'American Funds The Growth Fund of America (A)', ['growth fund of america']),
    ('AMCPX', 'American Funds AMCAP Fund (A)', ['amcap']),
    ('DODGX', 'Dodge & Cox Stock Fund', ['dodge cox']),
    ('PRGFX', 'T. Rowe Price Growth Stock Fund', ['t rowe price']),
    ('TRBCX', 'T. Rowe Price Blue Chip Growth Fund', ['blue chip growth']),
    ('PIMIX', 'PIMCO Income Fund (Institutional)', ['pimco income']),
]
TOKENIZED = re.compile(r"xstock|tokeni[sz]ed|bstocks|wrapped|bridged|staked", re.I)  # hisse token'ları ve sarmalanmış coinler
SKIP_NAME = re.compile(r"\b(warrants?|units?|rights?|notes? due|preferred|depositary shares? representing|% )\b", re.I)
TRIM = re.compile(r"\s*-\s*(common stock|class [a-z] common stock|ordinary shares?|class [a-z] ordinary shares?|american depositary shares?.*|"
                  r"common shares?|shares of beneficial interest|units?)\b.*$", re.I)


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def clean_name(name: str) -> str:
    n = TRIM.sub("", name).strip()
    n = re.sub(r"\s+(Common Stock|Ordinary Shares)$", "", n, flags=re.I)
    return n[:80]


def parse_nasdaq(text: str, other: bool) -> list:
    rows = text.strip().splitlines()
    head = rows[0].split("|")
    out = []
    for line in rows[1:]:
        f = dict(zip(head, line.split("|")))
        sym = f.get("ACT Symbol" if other else "Symbol", "")
        name = f.get("Security Name", "")
        if not sym or line.startswith("File Creation") or f.get("Test Issue") == "Y" or "$" in sym:
            continue
        if SKIP_NAME.search(name) and "ETF" not in name:
            continue
        out.append([sym.replace(".", "-"), clean_name(name), "e" if f.get("ETF") == "Y" else "s", 9000])
    return out


def parse_coingecko(text: str) -> list:
    out = []
    for c in json.loads(text):
        sym = str(c.get("symbol", "")).upper()
        if not re.fullmatch(r"[A-Z0-9]{2,10}", sym) or TOKENIZED.search(str(c.get("name", ""))):
            continue
        out.append([sym + "-USD", c.get("name", sym), "c", int(c.get("market_cap_rank") or 999)])
    return out


# ---------------------------------------------------------------- KAP (sayfa verisi gömülü JSON olarak gelir)
_ROW = re.compile(r'\{"stockCode":"([^"]*)","title":"([^"]*)"')
_CODE = re.compile(r"[A-Z0-9]{3,6}")
_SUFFIX = re.compile(r"\s+(T\.A\.Ş\.?|A\.Ş\.?|A\.O\.?|ANONİM ŞİRKETİ|AKTIENGESELLSCHAFT|AG)$")
_FILLER = re.compile(r"\s+(SANAYİ[İ]? VE TİCARET|TİCARET VE SANAYİ|SANAYİ[İ]?)$")
_LOW = str.maketrans("Iİ", "ıi")
_UP = str.maketrans("ıi", "Iİ")
_WORDS = {"VE", "İŞ", "İLE", "EGE", "NET", "ÇAN", "EV", "YOL", "SU", "ÇAY", "GÜR", "KAR"}  # kısaltma olmayan kısa kelimeler


def tr_title(name: str) -> str:
    """'TÜRK HAVA YOLLARI A.O.' -> 'Türk Hava Yolları' (Türkçe I/İ kuralıyla; kısa kısaltmalar büyük kalır)."""
    n = re.sub(r"\s+", " ", name.strip())
    for _ in range(3):
        n = _FILLER.sub("", _SUFFIX.sub("", n)).strip(" ,-")
    n = n.replace("GAYRİMENKUL YATIRIM ORTAKLIĞI", "GYO")
    def cap(w):
        if (len(w) <= 3 and w not in _WORDS) or w in ("GYO", "GMYO", "KOBİ"):
            return w  # BİM, TAV, MLP gibi kısaltmalar
        low = w.translate(_LOW).lower()
        return low[:1].translate(_UP).upper() + low[1:]
    return " ".join("-".join(cap(p) for p in w.split("-")) for w in n.split(" "))[:80]


def _unescape(html: str) -> str:
    return html.replace('\\"', '"')


def parse_kap_markets(html: str) -> list:
    """Pay piyasası pazarlarındaki şirketler -> [(kod, ad)]; birden çok pazarda olanlar bir kez."""
    h, out, seen = _unescape(html), [], set()
    parts = h.split('"marketName":"')[1:]
    for part in parts:
        name = part[:part.index('"')]
        if name not in EQUITY_MARKETS:
            continue
        body = part.split('"marketName":"')[0]
        for code, title in _ROW.findall(body):
            code = code.strip()
            if _CODE.fullmatch(code) and code not in seen:
                seen.add(code)
                out.append((code, tr_title(title)))
    return out


def parse_kap_index(html: str, code: str = "XU100") -> list:
    """KAP endeks sayfasından bir endeksin bileşenleri -> [(kod, ad)]."""
    h = _unescape(html)
    i = h.find(f'"code":"{code}","content":[')
    if i < 0:
        return []
    body = h[i:h.index("]", i)]
    return [(c, tr_title(t)) for c, t in _ROW.findall(body) if _CODE.fullmatch(c)]


def build(fetch=get, bist100_out: Path | None = None) -> list:
    items, errors = {}, []

    def add(sym, name, kind, rank, aliases=None):
        cur = items.get(sym)
        if cur and cur[3] <= rank:
            return
        row = [sym, name, kind, rank]
        if aliases:
            row.append(aliases)
        items[sym] = row

    for url, other in ((NASDAQ, False), (OTHER, True)):
        try:
            for r in parse_nasdaq(fetch(url), other):
                add(*r)
        except Exception as e:
            errors.append(f"{url}: {type(e).__name__}")
    try:
        for r in parse_coingecko(fetch(COINGECKO)):
            add(*r)
    except Exception as e:
        errors.append(f"coingecko: {type(e).__name__}")
    for code, name in BIST:
        add(f"{code}.IS", name, "i" if code.startswith("XU") else "b", 50)
    try:
        kap = parse_kap_markets(fetch(KAP_MARKETS))
        if len(kap) < 300:
            raise ValueError(f"KAP listesi beklenenden kısa ({len(kap)})")
        for code, name in kap:
            add(f"{code}.IS", name, "b", 60)
        print(f"KAP: {len(kap)} pay")
    except Exception as e:
        errors.append(f"kap pazarlar: {type(e).__name__}: {e}")
    if bist100_out is not None:
        try:
            members = parse_kap_index(fetch(KAP_INDICES), "XU100")
            if not 90 <= len(members) <= 110:
                raise ValueError(f"BIST 100 bileşen sayısı beklenmedik ({len(members)})")
            bist100_out.write_text(json.dumps({"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                                               "items": [[f"{c}.IS", n] for c, n in members]}, ensure_ascii=False, indent=0) + "\n",
                                   encoding="utf-8")
            for code, name in members:
                cur = items.get(f"{code}.IS")  # elle yazılmış kısa ad (ör. "Garanti BBVA") korunur
                add(f"{code}.IS", cur[1] if cur and cur[3] == 50 else name, "b", 40)  # aramada küçük paylardan önce
            print(f"BIST 100: {len(members)} bileşen -> {bist100_out.name}")
        except Exception as e:
            errors.append(f"kap endeks: {type(e).__name__}: {e}")
    for sym, name, kind, aliases in EXTRA:
        add(sym, name, kind, 20, aliases)
    for sym, name, aliases in POPULAR_ETFS:
        add(sym, name, "e", 30, aliases)
    for sym, name, aliases in POPULAR_EU_ETFS:
        add(sym, name, "e", 32, aliases)
    for sym, name, aliases in POPULAR_FUNDS:
        add(sym, name, "m", 35, aliases)
    # sitede takip edilenler en önde (kendi adlarıyla)
    for sec, rows in list(SECTIONS.items()) + list(RANK_UNIVERSE.items()):
        for sym, name in rows:
            cur = items.get(sym)
            kind = cur[2] if cur else ("c" if sym.endswith("-USD") else "b" if sym.endswith(".IS") else "s")
            row = [sym, cur[1] if cur and kind in "sec" else name, kind, min(cur[3], 10) if cur else 10]
            if cur and len(cur) > 4:
                row.append(cur[4])
            items[sym] = row
    for e in errors:
        print("uyarı:", e)
    return sorted(items.values(), key=lambda r: (r[3], r[0]))


def main(out: str = "site/symbols.json") -> int:
    rows = build(bist100_out=BIST100_FILE)
    Path(out).write_text(json.dumps({"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "items": rows},
                                    ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"rehber: {len(rows)} sembol -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
