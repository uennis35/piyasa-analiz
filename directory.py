"""Arama rehberi: sembol + ad + tür. Sitede ada göre arama ve yazarken öneri listesi bundan yapılır.

    python directory.py site/symbols.json

Kaynaklar (hepsi ücretsiz ve anahtarsız):
  - ABD hisse ve ETF'leri: Nasdaq Trader sembol dosyaları (nasdaqlisted.txt, otherlisted.txt)
  - Kripto: CoinGecko piyasa değerine göre ilk 250 coin
  - BIST, endeks, emtia, döviz: aşağıdaki listeler ve config.py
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
COINGECKO = "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1"

# tür kodları: s hisse, e ETF, c kripto, b BIST, i endeks, f emtia, x döviz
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


def build(fetch=get) -> list:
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
    for sym, name, kind, aliases in EXTRA:
        add(sym, name, kind, 20, aliases)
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
    rows = build()
    Path(out).write_text(json.dumps({"generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "items": rows},
                                    ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"rehber: {len(rows)} sembol -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
