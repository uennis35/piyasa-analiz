"""Görünüm (outlook): modelin onaylı sinyali yoksa bile yönü ve nedenini anlatan kademeli etiket.

Seviyeler: long, lean_long, wait, lean_short, short.
  long / short          modelin geçmiş testte tutmuş sinyali (değişmedi, sinyal sicili bunu izler)
  lean_long / lean_short onaylı sinyal yok ama kanıt bir yöne eğiliyor:
                         - modelin eğilimi (eğilim yönü geçmişte en az körlemesine tahmin kadar tutmuşsa) ve/veya
                         - teknik + haber birleşik skoru (|skor| >= 15; skor o vadede geçmişte ters çalışmadıysa)
  wait                   kanıtlar zayıf ya da birbirini götürüyor; nedeni "why" ile söylenir

site/analiz.js viewOf() aynı kurallarla tarayıcıda hesaplar (testle karşılaştırılır).
"""
LEAN_TH = 15
STRONG_TH = 50


def _sign(x: float) -> int:
    return 1 if x > 0 else -1 if x < 0 else 0


def horizon_view(h: dict) -> dict:
    """h: run.build_asset'teki vade sözlüğü (score, news, combined, model, backtest, levels)."""
    m = h.get("model") or {}
    if m.get("signal") in ("long", "short"):
        return {"view": m["signal"], "why": "model_ok"}
    if not m and h.get("signal") in ("long", "short"):  # model yoksa eski skor eşiği sinyali
        return {"view": h["signal"], "why": "score", "votes": 0}
    c = h.get("combined") or 0
    tech, news = h.get("score") or 0, h.get("news")
    bt = h.get("backtest") or {}
    rev = bt.get("ic") is not None and bt["ic"] <= -0.05      # skor bu vadede geçmişte ters çalıştı
    votes, parts = 0, []
    un = m.get("unreliable")
    model_bad = False
    if un:
        if m.get("hit") is not None and m.get("base") is not None and m["hit"] >= m["base"]:
            votes += 1 if un == "long" else -1
            parts.append("model_" + un)
        else:
            model_bad = True
    if abs(c) >= LEAN_TH and not rev:
        votes += _sign(c) * (2 if abs(c) >= STRONG_TH else 1)
        parts.append("score_" + ("up" if c > 0 else "down"))
    if votes >= 1:
        view = "lean_long"
    elif votes <= -1:
        view = "lean_short"
    else:
        view = "wait"
    if view != "wait":
        why = "lean"
    elif news is not None and abs(tech) >= 25 and abs(news) >= 15 and _sign(tech) != _sign(news):
        why = "conflict_tn"
    elif len(parts) >= 2:
        why = "conflict_model"
    elif abs(c) >= LEAN_TH and rev:
        why = "reversed"
    elif model_bad:
        why = "model_bad"
    else:
        why = "weak"
    return {"view": view, "why": why, "votes": votes}


def asset_view(signal: str, horizons: dict, weights: dict) -> str:
    """Genel görünüm: onaylı sinyal varsa o; yoksa vadelerin eğilimlerinin ağırlıklı toplamı."""
    if signal in ("long", "short"):
        return signal
    tot = s = 0.0
    for k, h in horizons.items():
        if "view" not in h:
            continue
        w = weights.get(k, 1)
        tot += w
        v = h["view"]
        s += w * (1 if v in ("long", "lean_long") else -1 if v in ("short", "lean_short") else 0)
    if not tot:
        return "wait"
    r = s / tot
    return "lean_long" if r >= 0.3 else "lean_short" if r <= -0.3 else "wait"
