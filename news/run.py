"""Haberleri toplar, puanlar ve site/data/news.json dosyasını yazar.

    python -m news.run
Ortam değişkenleri: GEMINI_API_KEY veya GROQ_API_KEY (isteğe bağlı), NEWS_CACHE (önbellek dosyası yolu),
NEWS_HISTORY (geçmiş haber kaydı, JSON Lines).
Fiyat tepkisi (haber anındaki fiyat/trend ve sonrası) run.py tarafından fiyat verisi indirildikten sonra eklenir.
"""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .collect import collect
from .score import aggregate, provider_from_env, score_items, themes_summary
from .sources import FEEDS, TARGET_KEYS

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "data" / "news.json"
CACHE = Path(os.environ.get("NEWS_CACHE", ROOT / ".cache" / "news_scores.json"))
HISTORY = Path(os.environ.get("NEWS_HISTORY", ROOT / ".cache" / "news_history.jsonl"))
PER_TARGET = 20  # sitede: en yeni 10 + istek üzerine önceki 10
HISTORY_DAYS = 30
METHOD_NAMES = {"gemini": "Gemini (AI)", "groq": "Groq (AI)", "keyword": "keyword rules"}
KEEP = ("id", "title", "link", "source", "published", "impacts", "themes", "confidence", "why", "method", "hedged")


def load_cache() -> dict:
    try:
        return json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _plain(s: dict) -> dict:
    return {k: (v.isoformat(timespec="seconds") if isinstance(v, datetime) else v) for k, v in s.items() if k in KEEP}


def select_items(relevant: list[dict]) -> list[dict]:
    """Her hedef için en yeni PER_TARGET haber; birleşim, yeniden eskiye."""
    keep = {}
    for t in TARGET_KEYS:
        mine = [s for s in relevant if any(m["target"] == t for m in s["impacts"])]
        mine.sort(key=lambda s: s["published"], reverse=True)
        for s in mine[:PER_TARGET]:
            keep[s["id"]] = s
    return sorted(keep.values(), key=lambda s: s["published"], reverse=True)


def build(items, cache, provider, ask, now):
    scored, score_errors = score_items(items, cache, provider, ask)
    relevant = [s for s in scored if s["impacts"]]
    methods = sorted({s["method"] for s in scored})
    return {
        "generated_at": now.isoformat(timespec="seconds"),
        "method": provider or "keyword",
        "method_name": METHOD_NAMES[provider or "keyword"],
        "methods_used": methods,
        "feeds": [{"name": f["name"], "url": f["url"], "topic": f["topic"]} for f in FEEDS],
        "scores": aggregate(scored, now),
        "themes": themes_summary(relevant, now),
        "counts": {"total": len(scored), "relevant": len(relevant)},
        "items": [_plain(s) for s in select_items(relevant)],
    }, score_errors


def update_history(items: list[dict], now: datetime, path: Path = HISTORY) -> int:
    """Puanlı haberleri JSON Lines geçmişine ekler (aynı id bir kez); 30 günden eskileri atar. Kayıt sayısını döndürür."""
    rows = {}
    try:
        for line in path.read_text(encoding="utf-8").splitlines():
            try:
                r = json.loads(line)
                rows[r["id"]] = r
            except (ValueError, KeyError):
                continue
    except OSError:
        pass
    for it in items:
        rows.setdefault(it["id"], {k: it.get(k) for k in ("id", "published", "title", "source", "impacts", "themes", "method")})
    cutoff = (now - timedelta(days=HISTORY_DAYS)).isoformat()
    kept = sorted((r for r in rows.values() if (r.get("published") or "") >= cutoff), key=lambda r: r["published"])
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in kept), encoding="utf-8")
    return len(kept)


def main() -> int:
    now = datetime.now(timezone.utc)
    items, feed_errors = collect(FEEDS, now=now)
    cache = load_cache()
    provider, ask = provider_from_env()
    data, score_errors = build(items, cache, provider, ask, now)
    data["errors"] = feed_errors + score_errors
    data["history_count"] = update_history(data["items"], now)
    live = {i["id"] for i in items}  # önbellekte yalnızca hâlâ akışlarda görünen haberler
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps({k: v for k, v in cache.items() if k in live}, ensure_ascii=False), encoding="utf-8")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print(f"haber: {len(items)} toplandı, {data['counts']['relevant']} piyasayla ilgili, yöntem: {data['method_name']}")
    for e in data["errors"]:
        print("  uyarı:", e)
    print("skorlar:", {t: {h: v["score"] for h, v in hs.items()} for t, hs in data["scores"].items()})
    return 0


if __name__ == "__main__":
    sys.exit(main())
