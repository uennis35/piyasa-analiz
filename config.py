"""Takip edilen varlıklar (Yahoo Finance sembolleri).

SECTIONS: sitede bölüm bölüm ayrıntılı gösterilen varlıklar (grafik, vade analizi, haber, backtest).
RANK_UNIVERSE: ana ekrandaki "en güçlü 5 alım / 5 satım" sıralamasının taradığı varlıklar.
"""

SECTIONS = {
    "crypto": [
        ("BTC-USD", "Bitcoin"), ("ETH-USD", "Ethereum"), ("SOL-USD", "Solana"),
        ("BNB-USD", "BNB"), ("XRP-USD", "XRP"),
    ],
    "us": [
        ("^NDX", "Nasdaq-100"), ("^IXIC", "Nasdaq Composite"), ("^GSPC", "S&P 500"),
    ],
    "bist": [
        ("XU100.IS", "BIST 100"), ("THYAO.IS", "Türk Hava Yolları"), ("ASELS.IS", "Aselsan"),
        ("GARAN.IS", "Garanti BBVA"), ("BIMAS.IS", "BİM"), ("TUPRS.IS", "Tüpraş"),
    ],
    "commodities": [
        ("GC=F", "Gold"), ("SI=F", "Silver"), ("PL=F", "Platinum"), ("PA=F", "Palladium"),
        ("HG=F", "Copper"), ("BZ=F", "Brent Crude"), ("CL=F", "WTI Crude"), ("NG=F", "Natural Gas"),
    ],
    "fx": [
        ("TRY=X", "USD/TRY"), ("EURUSD=X", "EUR/USD"), ("EURTRY=X", "EUR/TRY"), ("GBPUSD=X", "GBP/USD"),
        ("GBPTRY=X", "GBP/TRY"), ("JPY=X", "USD/JPY"), ("CHF=X", "USD/CHF"), ("EURGBP=X", "EUR/GBP"),
    ],
}

# Ana ekran sıralaması: "coins" ve "stocks" (ABD + BIST büyük hisseleri)
RANK_UNIVERSE = {
    "coins": [
        ("BTC-USD", "Bitcoin"), ("ETH-USD", "Ethereum"), ("SOL-USD", "Solana"), ("BNB-USD", "BNB"),
        ("XRP-USD", "XRP"), ("ADA-USD", "Cardano"), ("DOGE-USD", "Dogecoin"), ("AVAX-USD", "Avalanche"),
        ("LINK-USD", "Chainlink"), ("DOT-USD", "Polkadot"), ("TRX-USD", "TRON"), ("LTC-USD", "Litecoin"),
        ("BCH-USD", "Bitcoin Cash"), ("NEAR-USD", "NEAR"), ("UNI7083-USD", "Uniswap"), ("ATOM-USD", "Cosmos"),
        ("XLM-USD", "Stellar"), ("ETC-USD", "Ethereum Classic"), ("FIL-USD", "Filecoin"), ("HBAR-USD", "Hedera"),
        ("AAVE-USD", "Aave"), ("ICP-USD", "Internet Computer"),
    ],
    "stocks": [
        ("AAPL", "Apple"), ("MSFT", "Microsoft"), ("NVDA", "NVIDIA"), ("AMZN", "Amazon"), ("GOOGL", "Alphabet"),
        ("META", "Meta"), ("TSLA", "Tesla"), ("AVGO", "Broadcom"), ("COST", "Costco"), ("NFLX", "Netflix"),
        ("AMD", "AMD"), ("ADBE", "Adobe"), ("PEP", "PepsiCo"), ("CSCO", "Cisco"), ("INTC", "Intel"),
        ("QCOM", "Qualcomm"), ("TXN", "Texas Instruments"), ("AMAT", "Applied Materials"), ("INTU", "Intuit"),
        ("PLTR", "Palantir"), ("MU", "Micron"), ("PYPL", "PayPal"), ("BKNG", "Booking"), ("ISRG", "Intuitive Surgical"),
        ("PANW", "Palo Alto Networks"), ("CRWD", "CrowdStrike"), ("SBUX", "Starbucks"), ("MRVL", "Marvell"),
        ("THYAO.IS", "Türk Hava Yolları"), ("ASELS.IS", "Aselsan"), ("GARAN.IS", "Garanti BBVA"),
        ("AKBNK.IS", "Akbank"), ("BIMAS.IS", "BİM"), ("KCHOL.IS", "Koç Holding"), ("TUPRS.IS", "Tüpraş"),
        ("SISE.IS", "Şişecam"), ("EREGL.IS", "Ereğli Demir Çelik"), ("FROTO.IS", "Ford Otosan"),
    ],
}

# Her vade ayrı bir mum periyodu üzerinden analiz edilir. fwd: backtest'te ileriye bakılan mum sayısı.
HORIZONS = {
    "kisa": {"period": "3mo", "interval": "1h", "fwd": 24},   # ~1 işlem günü (kripto: 1 gün)
    "orta": {"period": "2y", "interval": "1d", "fwd": 20},    # ~1 ay
    "uzun": {"period": "10y", "interval": "1wk", "fwd": 12},  # ~3 ay
}

# Ana ekran sıralamasında vadelerin ağırlığı ("şu an" için kısa vade öne çıkar)
RANK_WEIGHTS = {"kisa": 0.5, "orta": 0.3, "uzun": 0.2}

# Bölüm -> haber hedefi (news/score.py TARGET_KEYS). Döviz için haber skoru yok.
SECTION_NEWS_TARGET = {"crypto": "crypto", "us": "us", "bist": "bist", "commodities": None, "fx": None}
# Emtiada metal / enerji ayrımı
COMMODITY_TARGET = {"GC=F": "metals", "SI=F": "metals", "PL=F": "metals", "PA=F": "metals", "HG=F": "metals",
                    "BZ=F": "energy", "CL=F": "energy", "NG=F": "energy"}


def _load_bist100() -> list:
    """BIST 100 bileşenleri (directory.py haftalık olarak KAP'tan yazar). Dosya yoksa boş: yalnız yukarıdaki listeler."""
    import json
    from pathlib import Path
    try:
        items = json.loads(Path(__file__).with_name("bist100.json").read_text(encoding="utf-8"))["items"]
        return [(str(s), str(n)) for s, n in items if str(s).endswith(".IS")]
    except Exception:
        return []


# Saatlik analize ek olarak girer; piyasa sayfasında (BIST) "diğer hisseler" altında görünür
BIST100 = _load_bist100()
