"""Haber kaynakları. Hepsi ücretsiz, anahtar gerektirmeyen RSS/Atom akışları.

topic: haberin varsayılan olarak hangi piyasaları ilgilendirdiği (TOPIC_TARGETS).
"""
from urllib.parse import quote


def google_news(query: str, lang: str = "en") -> str:
    if lang == "tr":
        return f"https://news.google.com/rss/search?q={quote(query + ' when:2d')}&hl=tr&gl=TR&ceid=TR:tr"
    return f"https://news.google.com/rss/search?q={quote(query + ' when:2d')}&hl=en-US&gl=US&ceid=US:en"


FEEDS = [
    {"name": "Federal Reserve", "url": "https://www.federalreserve.gov/feeds/press_all.xml", "topic": "macro"},
    {"name": "CoinDesk", "url": "https://www.coindesk.com/arc/outboundfeeds/rss/", "topic": "crypto"},
    {"name": "Cointelegraph", "url": "https://cointelegraph.com/rss", "topic": "crypto"},
    {"name": "Cointelegraph · Regulation", "url": "https://cointelegraph.com/rss/tag/regulation", "topic": "crypto"},
    {"name": "Google News · Fed & rates", "url": google_news("Federal Reserve interest rates"), "topic": "macro"},
    {"name": "Google News · Inflation", "url": google_news("US inflation CPI"), "topic": "macro"},
    {"name": "Google News · Tariffs", "url": google_news("tariffs trade stocks"), "topic": "macro"},
    {"name": "Google News · Nasdaq", "url": google_news("Nasdaq stock market"), "topic": "us"},
    {"name": "Google News · Crypto regulation", "url": google_news("SEC crypto regulation"), "topic": "crypto"},
    {"name": "Google News · Gold & metals", "url": google_news("gold silver platinum prices"), "topic": "metals"},
    {"name": "Google News · Oil", "url": google_news("oil prices OPEC Brent"), "topic": "energy"},
    {"name": "Google News · Borsa İstanbul", "url": google_news("Borsa İstanbul BIST 100", "tr"), "topic": "bist"},
    {"name": "Google News · TCMB faiz", "url": google_news("TCMB faiz kararı enflasyon", "tr"), "topic": "bist"},
]

# topic -> etkilenen hedef piyasalar
TOPIC_TARGETS = {
    "macro": ["us", "crypto", "metals"],
    "us": ["us"],
    "crypto": ["crypto"],
    "metals": ["metals"],
    "energy": ["energy"],
    "bist": ["bist"],
}
TARGET_KEYS = ("us", "crypto", "metals", "energy", "bist")
