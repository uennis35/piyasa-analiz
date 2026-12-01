"""Haber kaynakları. Hepsi ücretsiz, anahtar gerektirmeyen RSS/Atom akışları.

topic: haberin varsayılan olarak hangi piyasayı ilgilendirdiği
  makro  -> hem ABD hisseleri hem kripto (faiz, enflasyon, politika)
  abd    -> ABD hisseleri / Nasdaq
  kripto -> kripto piyasası
"""
from urllib.parse import quote


def google_news(query: str) -> str:
    return f"https://news.google.com/rss/search?q={quote(query + ' when:2d')}&hl=en-US&gl=US&ceid=US:en"


FEEDS = [
    {"name": "Federal Reserve", "url": "https://www.federalreserve.gov/feeds/press_all.xml", "topic": "makro"},
    {"name": "CoinDesk", "url": "https://www.coindesk.com/arc/outboundfeeds/rss/", "topic": "kripto"},
    {"name": "Cointelegraph", "url": "https://cointelegraph.com/rss", "topic": "kripto"},
    {"name": "Cointelegraph · regülasyon", "url": "https://cointelegraph.com/rss/tag/regulation", "topic": "kripto"},
    {"name": "Google News · Fed ve faiz", "url": google_news("Federal Reserve interest rates"), "topic": "makro"},
    {"name": "Google News · enflasyon", "url": google_news("US inflation CPI"), "topic": "makro"},
    {"name": "Google News · tarifeler", "url": google_news("tariffs trade stocks"), "topic": "makro"},
    {"name": "Google News · Nasdaq", "url": google_news("Nasdaq stock market"), "topic": "abd"},
    {"name": "Google News · kripto regülasyonu", "url": google_news("SEC crypto regulation"), "topic": "kripto"},
]

# topic -> etkilenen hedef piyasalar
TOPIC_TARGETS = {"makro": ["abd", "kripto"], "abd": ["abd"], "kripto": ["kripto"]}
TARGETS = {"abd": "ABD hisseleri", "kripto": "Kripto"}
