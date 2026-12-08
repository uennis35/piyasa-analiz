"""Günlük haber skoru arşivi: her piyasa ve vade için günün ortalama haber skoru ve haber sayısı.

Sitenin haber puanları (news/score.py) şimdilik yalnızca son 30 gün tutuluyordu; teknik/haber dengesini sitenin kendi
haber puanlarıyla ölçebilmek için uzun bir geçmiş gerekir. Bu arşiv her saat güncellenir ve süresiz büyür (günde birkaç
yüz bayt). .cache kaybolursa yayındaki kopyadan (site/data/news_daily.json) geri yüklenir.
"""
import json
import urllib.request
from datetime import datetime
from pathlib import Path

PUBLIC = "https://uennis35.github.io/piyasa-analiz/data/news_daily.json"
UA = "piyasa-analiz/1.0 (+https://github.com/uennis35/piyasa-analiz)"


def _bootstrap(get=None) -> dict:
    try:
        if get:
            return json.loads(get(PUBLIC))
        req = urllib.request.Request(PUBLIC, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception:
        return {}


def update(path: Path, scores: dict | None, now: datetime, get=None) -> dict:
    """scores: news.json "scores" (hedef -> vade -> {score, count}). Günün ortalaması saatlik anlık değerlerden."""
    try:
        arch = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        arch = _bootstrap(get)
    days = arch.setdefault("days", {})
    if scores:
        day = days.setdefault(now.strftime("%Y-%m-%d"), {})
        for target, hz in scores.items():
            for h, v in (hz or {}).items():
                if not isinstance(v, dict) or v.get("score") is None:
                    continue
                cell = day.setdefault(target, {}).setdefault(h, [0.0, 0, 0])  # [skor toplamı, ölçüm sayısı, en çok haber]
                cell[0] = round(cell[0] + float(v["score"]), 2)
                cell[1] += 1
                cell[2] = max(cell[2], int(v.get("count") or 0))
    arch["updated_at"] = now.isoformat(timespec="seconds")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(arch, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return arch


def daily_means(arch: dict, target: str, horizon: str) -> dict:
    """{tarih: ortalama skor} (araştırmada kullanılır)."""
    out = {}
    for d, tg in sorted((arch or {}).get("days", {}).items()):
        cell = (tg.get(target) or {}).get(horizon)
        if cell and cell[1]:
            out[d] = cell[0] / cell[1]
    return out
