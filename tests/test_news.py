import json
from datetime import datetime, timedelta, timezone

import pytest

from news import collect as C
from news import score as S

NOW = datetime(2026, 12, 1, 18, 0, tzinfo=timezone.utc)
FEED_M = {"name": "Test makro", "url": "x", "topic": "makro"}
FEED_K = {"name": "Test kripto", "url": "y", "topic": "kripto"}

RSS = b"""<?xml version="1.0"?><rss version="2.0"><channel>
<item><title>Fed cuts interest rates by 25 basis points - Reuters</title><link>https://n/1</link>
  <pubDate>Tue, 01 Dec 2026 15:00:00 GMT</pubDate><source url="https://reuters.com">Reuters</source></item>
<item><title>Fed Cuts Interest Rates by 25 Basis Points!</title><link>https://n/dup</link>
  <pubDate>Tue, 01 Dec 2026 15:10:00 GMT</pubDate></item>
<item><title>Old story about markets</title><link>https://n/old</link><pubDate>Mon, 20 Nov 2026 10:00:00 GMT</pubDate></item>
<item><title>No date story</title><link>https://n/nodate</link></item>
<item><title>&lt;b&gt;Tariffs&lt;/b&gt; &amp; trade war fears hit stocks</title><link>https://n/2</link>
  <pubDate>Tue, 01 Dec 2026 12:00:00 +0000</pubDate></item>
</channel></rss>"""

ATOM = b"""<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
<entry><title>Exchange hacked, $40M in crypto stolen</title><link href="https://k/1"/><updated>2026-12-01T17:00:00Z</updated></entry>
</feed>"""


def fake_fetch(url):
    if url == "boom":
        raise TimeoutError("zaman aşımı")
    return {"x": RSS, "y": ATOM}[url]


def test_collect_parses_dedupes_filters_and_survives_broken_feed():
    items, errors = C.collect([FEED_M, FEED_K, {"name": "Bozuk", "url": "boom", "topic": "abd"}], now=NOW, fetcher=fake_fetch)
    titles = [i["title"] for i in items]
    assert titles == ["Exchange hacked, $40M in crypto stolen", "Fed cuts interest rates by 25 basis points", "Tariffs & trade war fears hit stocks"]
    fed = items[1]
    assert fed["source"] == "Reuters" and fed["topic"] == "makro" and fed["link"] == "https://n/1"
    assert items[0]["source"] == "Test kripto"
    assert len(errors) == 1 and errors[0].startswith("Bozuk: TimeoutError")
    assert len({i["id"] for i in items}) == 3


def item(title, topic="makro", hours_ago=1):
    return {"id": C.item_id(title), "title": title, "topic": topic, "source": "t", "published": NOW - timedelta(hours=hours_ago)}


@pytest.mark.parametrize("title,topic,expect", [
    ("Fed cuts interest rates by 25 basis points", "makro", {("abd", "orta"): 2, ("kripto", "orta"): 2}),
    ("Fed signals rate hikes ahead", "makro", {("abd", "orta"): -2, ("kripto", "orta"): -2}),
    ("Exchange hacked, $40M stolen", "kripto", {("kripto", "kisa"): -1}),
    ("SEC approves spot Solana ETF", "kripto", {("kripto", "orta"): 2}),
    ("Nasdaq hits record high as tech rallies", "abd", {("abd", "kisa"): 1}),
    ("Apple unveils new colors for iPhone case", "abd", {}),
    ("US bond yields rise on Fed rate hike bets", "makro", {("abd", "orta"): -1, ("kripto", "orta"): -1}),
    ("The Fed Shouldn't Raise Interest Rates?", "makro", {("abd", "orta"): -1, ("kripto", "orta"): -1}),
])
def test_keyword_rules(title, topic, expect):
    r = S.score_keywords(item(title, topic))
    got = {(i["target"], i["horizon"]): i["direction"] for i in r["impacts"]}
    assert got == expect
    assert r["method"] == "anahtar-kelime"


def test_parse_llm_validates_and_clips():
    text = 'Sure! {"items":[{"i":1,"impacts":[{"target":"abd","direction":5,"horizon":"orta"},{"target":"forex","direction":1,"horizon":"kisa"},{"target":"kripto","direction":0,"horizon":"kisa"}],"confidence":3,"why":"Faiz"},{"i":9,"impacts":[]},{"i":"x"}]}'
    out = S.parse_llm(text, 2, "gemini")
    assert list(out) == [1]
    assert out[1]["impacts"] == [{"target": "abd", "direction": 2, "horizon": "orta"}]
    assert out[1]["confidence"] == 1.0 and out[1]["method"] == "gemini"


def test_score_items_uses_cache_batches_and_falls_back():
    items = [item(f"Headline number {k} about Fed rate cuts") for k in range(25)]
    calls = []

    def ask(prompt):
        calls.append(prompt)
        n = prompt.count("\n") - S.PROMPT.count("\n") + 1
        return json.dumps({"items": [{"i": k, "impacts": [{"target": "kripto", "direction": 1, "horizon": "kisa"}], "confidence": 0.9, "why": "test"} for k in range(1, n + 1)]})

    cache = {}
    scored, errors = S.score_items(items, cache, "gemini", ask)
    assert len(calls) == 2 and not errors  # 20 + 5
    assert all(s["method"] == "gemini" for s in scored) and len(cache) == 25

    calls.clear()
    S.score_items(items, cache, "gemini", ask)
    assert calls == []  # hepsi önbellekte

    def broken(prompt):
        raise OSError("429 kota doldu")

    new = [item("Bitcoin ETF inflows surge", "kripto")]
    cache2 = {}
    scored, errors = S.score_items(new, cache2, "gemini", broken)
    assert scored[0]["method"] == "anahtar-kelime" and errors and cache2 == {}  # yedek sonuç önbelleğe yazılmaz


def test_aggregate_recency_shrink_and_labels():
    fresh = {"published": NOW - timedelta(hours=1), "confidence": 1.0, "impacts": [{"target": "kripto", "direction": 2, "horizon": "kisa"}]}
    one = S.aggregate([fresh], NOW)["kripto"]["kisa"]
    assert 15 <= one["score"] <= 30 and one["count"] == 1  # tek haber skoru uçurmaz
    many = S.aggregate([fresh] * 10, NOW)["kripto"]["kisa"]
    assert many["score"] >= 70 and many["label"] == "Güçlü Olumlu"
    old = dict(fresh, published=NOW - timedelta(hours=60))
    assert S.aggregate([old] * 10, NOW)["kripto"]["kisa"]["score"] < many["score"] / 3  # eski haber kısa vadede sönümlenir
    mixed = S.aggregate([fresh] * 5 + [dict(fresh, impacts=[{"target": "kripto", "direction": -2, "horizon": "kisa"}])] * 5, NOW)
    assert mixed["kripto"]["kisa"]["score"] == 0
    assert S.aggregate([], NOW)["abd"]["uzun"] == {"score": 0, "label": "Nötr", "count": 0}


def test_run_build_without_network(tmp_path, monkeypatch):
    from news import run as R

    items, _ = C.collect([FEED_M, FEED_K], now=NOW, fetcher=fake_fetch)
    data, errors = R.build(items, {}, None, None, NOW)
    assert data["method"] == "anahtar-kelime" and data["counts"]["total"] == 3
    assert data["scores"]["abd"]["orta"]["score"] > 0  # faiz indirimi
    assert data["scores"]["kripto"]["kisa"]["score"] < 0  # hack
    json.dumps(data)  # site için serileştirilebilir olmalı
    assert all(isinstance(i["published"], str) for i in data["items"])


def test_near_duplicate_titles_merged():
    rss = b"""<?xml version="1.0"?><rss version="2.0"><channel>
<item><title>Federal Reserve: Rate hike outlook complicated by AI risks - BNY</title><pubDate>Tue, 01 Dec 2026 15:00:00 GMT</pubDate></item>
<item><title>Federal Reserve: AI risks complicate rate hike outlook - BNY</title><pubDate>Tue, 01 Dec 2026 14:00:00 GMT</pubDate></item>
<item><title>Fed cuts rates as inflation cools</title><pubDate>Tue, 01 Dec 2026 13:00:00 GMT</pubDate></item>
</channel></rss>"""
    items, _ = C.collect([FEED_M], now=NOW, fetcher=lambda u: rss)
    assert [i["title"] for i in items] == ["Federal Reserve: Rate hike outlook complicated by AI risks - BNY", "Fed cuts rates as inflation cools"]


def test_hedged_headline_has_lower_confidence():
    hard = S.score_keywords(item("Fed raises interest rates by 50 basis points"))
    soft = S.score_keywords(item("Fed could raise interest rates next month"))
    assert hard["impacts"][0]["direction"] == -2 and hard["confidence"] == 0.4
    assert soft["impacts"][0]["direction"] == -1 and soft["confidence"] == 0.25


def test_old_keyword_cache_is_recomputed_and_not_stored():
    it = item("Fed could raise interest rates next month")
    stale = {"impacts": [{"target": "abd", "direction": -2, "horizon": "orta"}], "confidence": 0.4, "why": "eski", "method": "anahtar-kelime"}
    cache = {it["id"]: stale}
    scored, _ = S.score_items([it], cache)
    assert scored[0]["impacts"][0]["direction"] == -1  # yeni kural uygulandı
    assert cache == {}  # anahtar kelime sonucu önbellekte tutulmaz


def test_old_keyword_cache_goes_to_ai_when_key_added():
    it = item("Fed could raise interest rates next month")
    cache = {it["id"]: {"impacts": [], "confidence": 0, "why": "", "method": "anahtar-kelime"}}
    asked = []
    S.score_items([it], cache, "gemini", lambda p: asked.append(p) or '{"items":[{"i":1,"impacts":[],"confidence":0.5,"why":"x"}]}')
    assert len(asked) == 1 and cache[it["id"]]["method"] == "gemini"
