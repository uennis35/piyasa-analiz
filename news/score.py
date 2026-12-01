"""Haberleri puanlar ve piyasa/vade bazında tek bir haber skoruna çevirir.

Her haber için sonuç:
    {"impacts": [{"target": "abd"|"kripto", "direction": -2..2, "horizon": "kisa"|"orta"|"uzun"}],
     "confidence": 0..1, "why": "kısa Türkçe gerekçe", "method": "gemini"|"groq"|"anahtar-kelime"}

Yöntem sırası: GEMINI_API_KEY varsa Gemini, yoksa GROQ_API_KEY varsa Groq, yoksa anahtar kelime kuralları.
Önbelleğe yalnızca yapay zeka sonuçları yazılır. Yapay zeka çağrısı başarısız olursa o haberler o tur için
anahtar kelimeyle puanlanır ve bir sonraki turda yeniden yapay zekaya sorulur.
"""
import json
import math
import os
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone

from .sources import TOPIC_TARGETS

HORIZONS = ("kisa", "orta", "uzun")
TARGET_KEYS = ("abd", "kripto")
# Vadeye göre haberin etkisinin yarılanma süresi (saat): kısa vadede eski haber çabuk önemini yitirir.
HALF_LIFE_H = {"kisa": 12, "orta": 48, "uzun": 168}
SHRINK = 3.0  # az haber varken skoru sıfıra çeker: tek haber en fazla ~±25, ~10 tutarlı haber ~±75
BATCH = 20
MAX_NEW_PER_RUN = 80

# ---------------------------------------------------------------- anahtar kelime kuralları
# (desen, hedef, yön, vade). hedef None ise haberin konusuna göre (sources.TOPIC_TARGETS) belirlenir.
RULES = [
    (r"\b(cuts?|cutting|lowers?|lowered) (interest )?rates?\b|\brate cuts?\b|\bdovish\b|\beasing\b", None, 2, "orta"),
    (r"\b(hikes?|hiking|raises?|raised) (interest )?rates?\b|\brate hikes?\b|\bhawkish\b|\btightening\b", None, -2, "orta"),
    (r"\b(holds?|keeps?|leaves?) (interest )?rates? (steady|unchanged)\b", None, 0, "orta"),
    (r"\binflation (cools?|eases?|slows?|falls?|drops?)\b|\b(cpi|pce) (cools?|eases?|falls?|below)\b|\bdisinflation\b", None, 1, "orta"),
    (r"\binflation (rises?|jumps?|surges?|accelerates?|heats?)\b|\b(cpi|pce) (rises?|jumps?|beats?|above|hotter)\b|\bhot inflation\b", None, -1, "orta"),
    (r"\btariffs? (cut|pause|paused|lifted|removed|relief|truce|deal)\b|\btrade (deal|truce)\b", None, 1, "kisa"),
    (r"\b(new|higher|more|raises?|imposes?|threatens?) tariffs?\b|\btrade war\b", None, -1, "kisa"),
    (r"\brecession\b|\blayoffs?\b|\bunemployment (rises?|jumps?)\b|\bjob losses\b", None, -1, "orta"),
    (r"\b(record high|all-time high|rall(y|ies|ied)|surges?|soars?|jumps?|climbs?)\b", None, 1, "kisa"),
    (r"\b(plunges?|crash(es)?|sell-?off|tumbles?|slumps?|sinks?|drops?|falls?)\b", None, -1, "kisa"),
    (r"\betfs? (approv\w*|inflows?)\b|\bapproves? .*\betf\b", "kripto", 2, "orta"),
    (r"\betfs? outflows?\b", "kripto", -1, "kisa"),
    (r"\b(hack(ed|s)?|exploit(ed)?|stolen|drained|breach)\b", "kripto", -1, "kisa"),
    (r"\b(bans?|banned|crackdown|sues|lawsuit|charges|charged|indict\w*)\b", "kripto", -1, "orta"),
    (r"\b(regulatory clarity|stablecoin (bill|law)|market structure bill|legali[sz]\w*|strategic (bitcoin )?reserve)\b", "kripto", 1, "uzun"),
    (r"\bliquidat\w*\b", "kripto", -1, "kisa"),
    (r"\b(earnings beat|beats estimates|raises (guidance|outlook))\b", "abd", 1, "kisa"),
    (r"\b(earnings miss|misses estimates|cuts (guidance|outlook)|profit warning)\b", "abd", -1, "kisa"),
]
RULES = [(re.compile(p, re.I), t, d, h) for p, t, d, h in RULES]
# Olmuş bir olay değil de beklenti/yorum/soru ise etki yarıya iner ("rate hike bets", "would be a mistake", "?").
HEDGE = re.compile(r"\?|\b(bets?|expects?|expected|expectations?|outlook|looms?|concerns?|fears?|could|would|should|may|might|forecasts?|odds|predicts?|warns?|risks?|if)\b", re.I)


def score_keywords(item: dict) -> dict:
    text = item["title"]
    found = {}
    reasons = []
    for rx, target, direction, horizon in RULES:
        m = rx.search(text)
        if not m:
            continue
        reasons.append(m.group(0).lower())
        for t in [target] if target else TOPIC_TARGETS[item["topic"]]:
            key = (t, horizon)
            found[key] = found.get(key, 0) + direction
    hedged = bool(HEDGE.search(text))
    impacts = []
    for (t, h), d in found.items():
        d = max(-2, min(2, d))
        if hedged and abs(d) == 2:
            d //= 2
        if d:
            impacts.append({"target": t, "direction": d, "horizon": h})
    if hedged and impacts:
        reasons.append("beklenti/yorum, etki yarıya indirildi")
    return {
        "impacts": impacts,
        "confidence": (0.25 if hedged else 0.4) if impacts else 0.0,
        "why": ("anahtar kelime: " + ", ".join(dict.fromkeys(reasons))) if impacts else "",
        "method": "anahtar-kelime",
    }


# ---------------------------------------------------------------- yapay zeka
PROMPT = """You are a financial news analyst. For each numbered headline, judge its likely price impact on:
- "abd": US equities, especially the Nasdaq
- "kripto": the crypto market (Bitcoin and major coins)

Return ONLY JSON: {"items":[{"i":<number>,"impacts":[{"target":"abd"|"kripto","direction":<-2..2>,"horizon":"kisa"|"orta"|"uzun"}],"confidence":<0..1>,"why":"<Turkish, max 15 words>"}]}
Rules:
- direction: -2 strongly negative, -1 negative, 1 positive, 2 strongly positive. Omit an impact rather than using 0.
- horizon: kisa = days, orta = weeks, uzun = months.
- Use an empty impacts list for headlines with no meaningful market impact (most company PR, opinion, how-to articles).
- Be conservative: a single headline rarely deserves 2.
- "why" must be in Turkish and explain the mechanism (e.g. "Faiz indirimi beklentisi riskli varlıkları destekler").

Headlines:
"""

GEMINI_MODELS = [m for m in os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-flash-lite-latest").split(",") if m]
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b")


def _post(url: str, body: dict, headers: dict, timeout: int = 60) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json", **headers})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def ask_gemini(prompt: str, key: str) -> str:
    last = None
    for model in GEMINI_MODELS:
        try:
            res = _post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                {"contents": [{"role": "user", "parts": [{"text": prompt}]}],
                 "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2}},
                {"x-goog-api-key": key},
            )
            return "".join(p.get("text", "") for p in res["candidates"][0]["content"]["parts"])
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 404:  # model adı değişmiş/kaldırılmış: sıradakini dene
                continue
            raise
    raise last or RuntimeError("Gemini modeli bulunamadı")


def ask_groq(prompt: str, key: str) -> str:
    res = _post(
        "https://api.groq.com/openai/v1/chat/completions",
        {"model": GROQ_MODEL, "messages": [{"role": "user", "content": prompt}],
         "response_format": {"type": "json_object"}, "temperature": 0.2},
        {"Authorization": f"Bearer {key}"},
    )
    return res["choices"][0]["message"]["content"]


def provider_from_env():
    if os.environ.get("GEMINI_API_KEY"):
        return "gemini", lambda p: ask_gemini(p, os.environ["GEMINI_API_KEY"])
    if os.environ.get("GROQ_API_KEY"):
        return "groq", lambda p: ask_groq(p, os.environ["GROQ_API_KEY"])
    return None, None


def parse_llm(text: str, n: int, method: str) -> dict[int, dict]:
    """Yapay zeka yanıtını doğrular; geçersiz alanları atar, değerleri sınırlar."""
    m = re.search(r"\{.*\}", text, re.S)
    data = json.loads(m.group(0) if m else text)
    out = {}
    for row in data.get("items", []):
        try:
            i = int(row["i"])
        except (KeyError, TypeError, ValueError):
            continue
        if not 1 <= i <= n:
            continue
        impacts = []
        for imp in row.get("impacts") or []:
            try:
                t, h, d = imp["target"], imp["horizon"], int(round(float(imp["direction"])))
            except (KeyError, TypeError, ValueError):
                continue
            if t in TARGET_KEYS and h in HORIZONS and d != 0:
                impacts.append({"target": t, "direction": max(-2, min(2, d)), "horizon": h})
        try:
            conf = max(0.0, min(1.0, float(row.get("confidence", 0.5))))
        except (TypeError, ValueError):
            conf = 0.5
        out[i] = {"impacts": impacts, "confidence": conf if impacts else 0.0, "why": str(row.get("why", ""))[:160], "method": method}
    return out


def score_items(items: list[dict], cache: dict, provider=None, ask=None) -> tuple[list[dict], list[str]]:
    """Haberleri puanlar. cache: id -> sonuç (yerinde güncellenir). Döndürür: (puanlı haberler, hatalar)."""
    errors = []
    todo = [i for i in items if cache.get(i["id"], {}).get("method") in (None, "anahtar-kelime")]
    if provider and ask:
        for start in range(0, min(len(todo), MAX_NEW_PER_RUN), BATCH):
            batch = todo[start:start + BATCH]
            prompt = PROMPT + "\n".join(f"{k}. [{b['source']}] {b['title']}" for k, b in enumerate(batch, 1))
            try:
                parsed = parse_llm(ask(prompt), len(batch), provider)
            except Exception as e:
                errors.append(f"{provider}: {type(e).__name__}: {e}"[:200])
                break  # kota/ağ sorunu: kalanlar bu tur anahtar kelimeyle
            for k, b in enumerate(batch, 1):
                if k in parsed:
                    cache[b["id"]] = parsed[k]
    out = []
    for i in items:
        s = cache.get(i["id"])
        if s is None or s.get("method") == "anahtar-kelime":
            # Anahtar kelime puanı anında hesaplanır ve önbelleğe yazılmaz: kurallar değişince hemen yansır,
            # yapay zeka eklenince de bu haberler yapay zekaya sorulur.
            cache.pop(i["id"], None)
            s = score_keywords(i)
        out.append({**i, **s})
    return out, errors


# ---------------------------------------------------------------- toplam skor
def label_for(score: float) -> str:
    if score >= 50:
        return "Güçlü Olumlu"
    if score >= 15:
        return "Olumlu"
    if score > -15:
        return "Nötr"
    if score > -50:
        return "Olumsuz"
    return "Güçlü Olumsuz"


def aggregate(scored: list[dict], now: datetime | None = None) -> dict:
    """Hedef ve vade başına -100..+100 haber skoru. Yeni ve emin haberler daha ağır basar."""
    now = now or datetime.now(timezone.utc)
    out = {}
    for t in TARGET_KEYS:
        out[t] = {}
        for h in HORIZONS:
            num = den = 0.0
            n = 0
            for it in scored:
                for imp in it.get("impacts", []):
                    if imp["target"] != t or imp["horizon"] != h:
                        continue
                    age_h = max(0.0, (now - it["published"]).total_seconds() / 3600)
                    w = math.pow(0.5, age_h / HALF_LIFE_H[h]) * max(it.get("confidence", 0.5), 0.1)
                    num += w * imp["direction"] / 2
                    den += w
                    n += 1
            score = round(100 * max(-1.0, min(1.0, num / (den + SHRINK)))) if n else 0
            out[t][h] = {"score": score, "label": label_for(score), "count": n}
    return out
