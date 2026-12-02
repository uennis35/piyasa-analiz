"""Haber anı analizi: haber çıktığında fiyat ve trend neydi, sonra ne oldu?

Saatlik mumlar kullanılır. Hisse/emtia piyasası kapalıyken çıkan haberlerde haberden önceki son mum alınır.
"""
import re

import numpy as np
import pandas as pd

MENTIONS = [
    (r"\bbitcoin\b|\bbtc\b", "BTC-USD"), (r"\bether(eum)?\b|\beth\b", "ETH-USD"), (r"\bsolana\b", "SOL-USD"),
    (r"\bxrp\b|\bripple\b", "XRP-USD"), (r"\bbnb\b", "BNB-USD"), (r"\bdogecoin\b", "DOGE-USD"), (r"\bcardano\b", "ADA-USD"),
    (r"\bnvidia\b", "NVDA"), (r"\bapple\b", "AAPL"), (r"\bmicrosoft\b", "MSFT"), (r"\btesla\b", "TSLA"),
    (r"\bamazon\b", "AMZN"), (r"\balphabet\b|\bgoogle\b", "GOOGL"), (r"\bmeta platforms\b|\bmeta\b", "META"),
    (r"\bnetflix\b", "NFLX"), (r"\bamd\b", "AMD"), (r"\bintel\b", "INTC"), (r"\bpalantir\b", "PLTR"), (r"\bbroadcom\b", "AVGO"),
    (r"\bgold\b|\baltın\b", "GC=F"), (r"\bsilver\b|\bgümüş\b", "SI=F"), (r"\bplatinum\b|\bplatin\b", "PL=F"),
    (r"\bcopper\b|\bbakır\b", "HG=F"), (r"\bnatural gas\b|\bdoğalgaz\b", "NG=F"),
    (r"\bbrent\b|\bopec\b|\boil\b|\bcrude\b|\bpetrol\b", "BZ=F"),
    (r"\bs&p 500\b|\bs&p\b", "^GSPC"), (r"\bnasdaq\b", "^NDX"),
    (r"\bborsa istanbul\b|\bbist\b", "XU100.IS"), (r"\btürk hava yolları\b|\bthy\b", "THYAO.IS"), (r"\baselsan\b", "ASELS.IS"),
    (r"\blira\b|\bdolar/tl\b|\busd/try\b", "TRY=X"), (r"\beuro\b|\beur/usd\b", "EURUSD=X"),
]
MENTIONS = [(re.compile(p, re.I), s) for p, s in MENTIONS]
DEFAULT_BY_TARGET = {"us": "^NDX", "crypto": "BTC-USD", "metals": "GC=F", "energy": "BZ=F", "bist": "XU100.IS"}
AFTER = (1, 4, 24)


def pick_symbol(item: dict, available) -> str | None:
    for rx, sym in MENTIONS:
        if sym in available and rx.search(item["title"]):
            return sym
    if not item.get("impacts"):
        return None
    main = max(item["impacts"], key=lambda m: abs(m["direction"]))
    sym = DEFAULT_BY_TARGET.get(main["target"])
    return sym if sym in available else None


def event_for(item: dict, closes: dict[str, pd.Series], scores: dict[str, pd.Series]) -> dict | None:
    sym = pick_symbol(item, closes)
    if not sym:
        return None
    c = closes[sym]
    t0 = pd.Timestamp(item["published"])
    t0 = t0.tz_convert("UTC") if t0.tzinfo else t0.tz_localize("UTC")
    i0 = int(c.index.searchsorted(t0, side="right")) - 1
    if i0 < 24:
        return None
    p0 = float(c.iloc[i0])
    after = {str(k): round(100 * (float(c.iloc[i0 + k]) / p0 - 1), 2) for k in AFTER if i0 + k < len(c)}
    direction = sum(m["direction"] for m in item.get("impacts", []))
    matched = None
    if "24" in after and direction and after["24"] != 0:
        matched = bool(np.sign(after["24"]) == np.sign(direction))
    sc = scores.get(sym)
    ts = sc.iloc[i0] if sc is not None and i0 < len(sc) else np.nan
    return {
        "symbol": sym,
        "p0": round(p0, 2 if p0 >= 1 else 8),
        "bar_time": c.index[i0].isoformat(),
        "pre_pct": round(100 * (p0 / float(c.iloc[i0 - 24]) - 1), 2),
        "trend_score": None if pd.isna(ts) else int(ts),
        "after": after,
        "now_pct": round(100 * (float(c.iloc[-1]) / p0 - 1), 2),
        "matched": matched,
    }


def reaction_stats(items: list[dict], unique: bool = False) -> dict:
    """Haberin yönü ile sonraki 24 saatlik fiyat hareketinin uyuşma oranı (hedef bazında).
    unique=True: aynı haber (id) bir kez sayılır (geçmiş + güncel liste birlikte verildiğinde)."""
    out, seen = {}, set()
    for it in items:
        if unique and it.get("id") is not None:
            if it["id"] in seen:
                continue
            seen.add(it["id"])
        ev = it.get("event")
        if not ev or ev["matched"] is None:
            continue
        t = max(it["impacts"], key=lambda m: abs(m["direction"]))["target"]
        s = out.setdefault(t, {"n": 0, "matched": 0})
        s["n"] += 1
        s["matched"] += int(ev["matched"])
    for s in out.values():
        s["pct"] = round(100 * s["matched"] / s["n"], 1)
    return out
