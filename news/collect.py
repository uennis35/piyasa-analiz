"""RSS 2.0 ve Atom akışlarını çeker, ayrıştırır, tekrarları ve eski haberleri ayıklar."""
import hashlib
import html
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

UA = "Mozilla/5.0 (compatible; PiyasaAnaliz/1.0; +https://github.com/uennis35/piyasa-analiz)"
ATOM = "{http://www.w3.org/2005/Atom}"
TAG_RE = re.compile(r"<[^>]+>")


def fetch(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/xml, text/xml, */*"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def clean(text: str | None) -> str:
    return re.sub(r"\s+", " ", html.unescape(TAG_RE.sub(" ", text or ""))).strip()


def parse_date(text: str | None) -> datetime | None:
    if not text:
        return None
    text = text.strip()
    try:
        d = parsedate_to_datetime(text)
    except (TypeError, ValueError, IndexError):
        try:
            d = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            return None
    return (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)


def parse_feed(data: bytes, feed: dict) -> list[dict]:
    root = ET.fromstring(data)
    items = []
    for it in root.iter("item"):  # RSS 2.0
        src = it.find("source")
        items.append({
            "title": clean(it.findtext("title")),
            "link": (it.findtext("link") or "").strip(),
            "published": parse_date(it.findtext("pubDate")),
            "publisher": clean(src.text) if src is not None and src.text else "",
            "summary": clean(it.findtext("description"))[:300],
        })
    for e in root.iter(f"{ATOM}entry"):  # Atom
        link = e.find(f"{ATOM}link")
        items.append({
            "title": clean(e.findtext(f"{ATOM}title")),
            "link": link.get("href", "") if link is not None else "",
            "published": parse_date(e.findtext(f"{ATOM}published") or e.findtext(f"{ATOM}updated")),
            "publisher": "",
            "summary": clean(e.findtext(f"{ATOM}summary"))[:300],
        })
    out = []
    for i in items:
        if not i["title"]:
            continue
        # Google News başlığın sonuna " - Yayıncı" ekler; ayır.
        if i["publisher"] and i["title"].endswith(" - " + i["publisher"]):
            i["title"] = i["title"][: -len(" - " + i["publisher"])].strip()
        i["source"] = i.pop("publisher") or feed["name"]
        i["feed"] = feed["name"]
        i["topic"] = feed["topic"]
        out.append(i)
    return out


def norm_title(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()[:90]


STOP = {"the", "and", "for", "with", "from", "that", "this", "says", "said", "after", "over", "into", "amid", "its", "are", "was", "will", "has", "have"}


def tokens(title: str) -> set[str]:
    """Kaba kök: ilk 6 harf. 'complicated' ile 'complicate' aynı sayılsın diye."""
    return {w[:6] for w in norm_title(title).split() if len(w) > 2 and w not in STOP}


def near_duplicate(a: set[str], b: set[str], threshold: float = 0.6) -> bool:
    return bool(a and b) and len(a & b) / len(a | b) >= threshold


def item_id(title: str) -> str:
    return hashlib.sha1(norm_title(title).encode()).hexdigest()[:16]


def collect(feeds: list[dict], now: datetime | None = None, max_age_hours: int = 72, limit: int = 150, fetcher=fetch):
    """Döndürür: (haberler, hatalar). Haberler yeniden eskiye, tekrarsız."""
    now = now or datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=max_age_hours)
    seen, items, errors, toks = set(), [], [], []
    for f in feeds:
        try:
            parsed = parse_feed(fetcher(f["url"]), f)
        except Exception as e:  # bir kaynak bozulursa diğerleri devam etsin
            errors.append(f"{f['name']}: {type(e).__name__}: {e}"[:200])
            continue
        for i in parsed:
            if i["published"] is None or i["published"] < cutoff or i["published"] > now + timedelta(hours=1):
                continue
            key = norm_title(i["title"])
            t = tokens(i["title"])
            # aynı haber farklı kaynaklarda/kelimelerle tekrar edebilir: bir kez say
            if key in seen or any(near_duplicate(t, o) for o in toks):
                continue
            seen.add(key)
            toks.append(t)
            i["id"] = item_id(i["title"])
            items.append(i)
    items.sort(key=lambda i: i["published"], reverse=True)
    return items[:limit], errors
