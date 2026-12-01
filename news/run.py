"""Haberleri toplar, puanlar ve site/data/news.json dosyasını yazar.

    python -m news.run
Ortam değişkenleri: GEMINI_API_KEY veya GROQ_API_KEY (isteğe bağlı), NEWS_CACHE (önbellek dosyası yolu).
"""
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from .collect import collect
from .score import aggregate, provider_from_env, score_items
from .sources import FEEDS, TARGETS

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "data" / "news.json"
CACHE = Path(os.environ.get("NEWS_CACHE", ROOT / ".cache" / "news_scores.json"))
SHOW = 40
METHOD_NAMES = {"gemini": "Gemini (yapay zeka)", "groq": "Groq (yapay zeka)", "anahtar-kelime": "anahtar kelime kuralları"}


def load_cache() -> dict:
    try:
        return json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def build(items, cache, provider, ask, now):
    scored, score_errors = score_items(items, cache, provider, ask)
    relevant = [s for s in scored if s["impacts"]]
    relevant.sort(key=lambda s: (max(abs(i["direction"]) for i in s["impacts"]) * s["confidence"], s["published"]), reverse=True)
    show = sorted(relevant[:SHOW], key=lambda s: s["published"], reverse=True)
    methods = sorted({s["method"] for s in scored})
    return {
        "generated_at": now.isoformat(timespec="seconds"),
        "method": provider or "anahtar-kelime",
        "method_name": METHOD_NAMES[provider or "anahtar-kelime"],
        "methods_used": methods,
        "targets": TARGETS,
        "scores": aggregate(scored, now),
        "counts": {"total": len(scored), "relevant": len(relevant)},
        "items": [
            {k: (v.isoformat(timespec="seconds") if isinstance(v, datetime) else v)
             for k, v in s.items() if k in ("id", "title", "link", "source", "published", "impacts", "confidence", "why", "method")}
            for s in show
        ],
    }, score_errors


def main() -> int:
    now = datetime.now(timezone.utc)
    items, feed_errors = collect(FEEDS, now=now)
    cache = load_cache()
    provider, ask = provider_from_env()
    data, score_errors = build(items, cache, provider, ask, now)
    data["errors"] = feed_errors + score_errors
    # önbellekte yalnızca hâlâ akışlarda görünen haberleri tut
    live = {i["id"] for i in items}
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
