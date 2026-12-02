"""Canlı sinyal sicili.

Her saatlik çalıştırmada modelin verdiği güvenilir sinyaller (Long/Short, yalnızca geçmiş testlerde tutmuş olanlar)
günde bir kez (varlık × vade) kaydedilir. Vadesi dolan kayıtların sonucu o anki fiyatla işaretlenir.
Kayıt dosyası ayrı bir dalda (sicil) saklanır; site için özet data/track.json'a yazılır.

    python -m analysis.track --log sicil/signals.jsonl --latest site/data/latest.json --out site/data/track.json
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

# Sonucun ölçüldüğü takvim süresi (gün). Kısa vade modeli 24 saatlik muma bakar: kripto 7/24 işlem gördüğü için
# 1 gün, borsalarda 24 işlem saati yaklaşık 3-4 iş günü (hafta sonu dahil 5 takvim günü). Orta: 20 işlem günü,
# uzun: 12 hafta.
EVAL_DAYS = {"kisa": {"crypto": 1, "other": 5}, "orta": 28, "uzun": 84}
RECENT = 40
ASSET_RECENT = 8


def eval_days(h: str, group: str) -> int:
    d = EVAL_DAYS[h]
    return d if isinstance(d, int) else d["crypto" if group == "crypto" else "other"]


def all_summaries(latest: dict) -> dict:
    out = {}
    for items in list((latest.get("sections") or {}).values()) + list((latest.get("more") or {}).values()):
        for a in items:
            out.setdefault(a["symbol"], a)
    for side in (latest.get("rank") or {}).values():
        for k in ("buy", "sell"):
            for a in side.get(k, []):
                out.setdefault(a["symbol"], a)
    return out


def load(path: Path) -> list[dict]:
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def update(records: list[dict], latest: dict, now: datetime) -> tuple[int, int]:
    """Vadesi dolanları sonuçlandırır, bugünün yeni sinyallerini ekler. (eklenen, sonuçlanan) döner."""
    assets = all_summaries(latest)
    resolved = 0
    for r in records:
        if r.get("exit") is not None:
            continue
        a = assets.get(r["s"])
        due = datetime.fromisoformat(r["t"]) + timedelta(days=eval_days(r["h"], r.get("g", "")))
        if a and a.get("price") and now >= due:
            r["exit"], r["te"] = a["price"], now.isoformat(timespec="minutes")
            move = a["price"] / r["px"] - 1
            r["ret"] = round(100 * (move if r["sig"] == "long" else -move), 2)
            r["hit"] = r["ret"] > 0
            resolved += 1
    today = now.date().isoformat()
    seen = {(r["d"], r["s"], r["h"]) for r in records}
    added = 0
    for sym, a in sorted(assets.items()):
        if not a.get("price"):
            continue
        for h, v in (a.get("h") or {}).items():
            if not v or v.get("p") is None or v.get("s") not in ("long", "short") or (today, sym, h) in seen:
                continue
            records.append({"d": today, "t": now.isoformat(timespec="minutes"), "s": sym, "n": a.get("name", sym),
                            "g": a.get("group", ""), "h": h, "sig": v["s"], "p": v["p"], "px": a["price"]})
            added += 1
    return added, resolved


def summarize(records: list[dict], now: datetime) -> dict:
    def stats(rs):
        done = [r for r in rs if r.get("exit") is not None]
        hits = sum(1 for r in done if r["hit"])
        return {"n": len(done), "hits": hits, "hit": round(100 * hits / len(done), 1) if done else None,
                "avg": round(sum(r["ret"] for r in done) / len(done), 2) if done else None,
                "open": sum(1 for r in rs if r.get("exit") is None)}

    by_h = {h: stats([r for r in records if r["h"] == h]) for h in EVAL_DAYS}
    groups = sorted({r.get("g", "") for r in records})
    by_g = {g: stats([r for r in records if r.get("g", "") == g]) for g in groups}
    done = sorted((r for r in records if r.get("exit") is not None), key=lambda r: r["te"], reverse=True)[:RECENT]
    opened = sorted((r for r in records if r.get("exit") is None), key=lambda r: r["t"], reverse=True)[:RECENT]
    due = lambda r: (datetime.fromisoformat(r["t"]) + timedelta(days=eval_days(r["h"], r.get("g", "")))).date().isoformat()  # noqa: E731
    # Varlık bazında: varlık sayfasında "bu varlıkta modelin sicili" için son kayıtlar ve özet
    by_asset = {}
    for sym in sorted({r["s"] for r in records}):
        rs = sorted((r for r in records if r["s"] == sym), key=lambda r: r["t"], reverse=True)
        items = [{k: r[k] for k in ("d", "h", "sig", "p", "px", "exit", "ret", "hit") if k in r} | ({} if r.get("exit") is not None else {"due": due(r)})
                 for r in rs[:ASSET_RECENT]]
        by_asset[sym] = {**stats(rs), "items": items}
    return {
        "generated_at": now.isoformat(timespec="minutes"),
        "since": min((r["d"] for r in records), default=None),
        "eval_days": EVAL_DAYS,
        "total": stats(records),
        "by_horizon": by_h,
        "by_group": by_g,
        "recent": done,
        "open": [{**r, "due": due(r)} for r in opened],
        "by_asset": by_asset,
    }


def main(argv=None) -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--log", default="sicil/signals.jsonl")
    ap.add_argument("--latest", default="site/data/latest.json")
    ap.add_argument("--out", default="site/data/track.json")
    a = ap.parse_args(argv)
    log, now = Path(a.log), datetime.now(timezone.utc)
    records = load(log)
    latest = json.loads(Path(a.latest).read_text(encoding="utf-8"))
    added, resolved = update(records, latest, now)
    log.parent.mkdir(parents=True, exist_ok=True)
    log.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in records), encoding="utf-8")
    Path(a.out).write_text(json.dumps(summarize(records, now), ensure_ascii=False), encoding="utf-8")
    print(f"sicil: {len(records)} kayıt, +{added} yeni, {resolved} sonuçlandı")


if __name__ == "__main__":
    main()
