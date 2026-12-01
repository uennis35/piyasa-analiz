"""Takip edilen varlıklar. Yeni sembol eklemek için listeye satır ekle (Yahoo Finance sembolü)."""

ASSETS = [
    {"symbol": "^NDX", "name": "Nasdaq-100", "group": "Nasdaq"},
    {"symbol": "^IXIC", "name": "Nasdaq Bileşik", "group": "Nasdaq"},
    {"symbol": "BTC-USD", "name": "Bitcoin", "group": "Kripto"},
    {"symbol": "ETH-USD", "name": "Ethereum", "group": "Kripto"},
]

# Her vade ayrı bir mum periyodu üzerinden analiz edilir.
HORIZONS = {
    "kisa": {"label": "Kısa vade", "desc": "günler · 1 saatlik mumlar", "period": "3mo", "interval": "1h"},
    "orta": {"label": "Orta vade", "desc": "haftalar · günlük mumlar", "period": "2y", "interval": "1d"},
    "uzun": {"label": "Uzun vade", "desc": "aylar · haftalık mumlar", "period": "10y", "interval": "1wk"},
}
