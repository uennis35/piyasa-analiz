"""Haberleri puanlar ve piyasa/vade bazında tek bir haber skoruna çevirir.

Her haber için sonuç:
    {"impacts": [{"target": us|crypto|metals|energy|bist, "direction": -2..2, "horizon": kisa|orta|uzun}],
     "themes": [tema kodu], "confidence": 0..1, "why": "kısa gerekçe (İngilizce)", "method": gemini|groq|keyword}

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

from .sources import TARGET_KEYS, TOPIC_TARGETS

HORIZONS = ("kisa", "orta", "uzun")
# Vadeye göre haberin etkisinin yarılanma süresi (saat): kısa vadede eski haber çabuk önemini yitirir.
HALF_LIFE_H = {"kisa": 12, "orta": 48, "uzun": 168}
SHRINK = 3.0  # az haber varken skoru sıfıra çeker: tek haber en fazla ~±25, ~10 tutarlı haber ~±75
BATCH = 15  # uzun yanıtlar yarıda kesilmesin diye küçük gruplar
MAX_NEW_PER_RUN = 80
THEMES = ("rate_cut", "rate_hike", "rate_hold", "inflation_down", "inflation_up", "trade_easing", "trade_tension",
          "recession", "rally", "selloff", "etf_inflows", "etf_outflows", "hack", "enforcement", "regulation_positive",
          "liquidations", "earnings_beat", "earnings_miss", "oil_supply_cut", "oil_supply_rise", "geopolitics", "other")

# ---------------------------------------------------------------- anahtar kelime kuralları
# (desen, hedef, yön, vade, tema). hedef None ise haberin konusuna göre (sources.TOPIC_TARGETS), liste ise o hedefler.
RULES = [
    (r"\b(cuts?|cutting|lowers?|lowered) (interest )?rates?\b|\brate cuts?\b|\bdovish\b|\beasing\b", None, 2, "orta", "rate_cut"),
    (r"\b(hikes?|hiking|raises?|raised) (interest )?rates?\b|\brate hikes?\b|\bhawkish\b|\btightening\b", None, -2, "orta", "rate_hike"),
    (r"\b(holds?|keeps?|leaves?) (interest )?rates? (steady|unchanged)\b", None, 0, "orta", "rate_hold"),
    (r"\binflation (cools?|eases?|slows?|falls?|drops?)\b|\b(cpi|pce) (cools?|eases?|falls?|below)\b|\bdisinflation\b", None, 1, "orta", "inflation_down"),
    (r"\binflation (rises?|jumps?|surges?|accelerates?|heats?)\b|\b(cpi|pce) (rises?|jumps?|beats?|above|hotter)\b|\bhot inflation\b", None, -1, "orta", "inflation_up"),
    (r"\btariffs? (cut|pause|paused|lifted|removed|relief|truce|deal)\b|\btrade (deal|truce)\b", None, 1, "kisa", "trade_easing"),
    (r"\b(new|higher|more|raises?|imposes?|threatens?) tariffs?\b|\btrade war\b", None, -1, "kisa", "trade_tension"),
    (r"\brecession\b|\blayoffs?\b|\bunemployment (rises?|jumps?)\b|\bjob losses\b", None, -1, "orta", "recession"),
    (r"\b(record high|all-time high|rall(y|ies|ied)|surges?|soars?|jumps?|climbs?)\b", None, 1, "kisa", "rally"),
    (r"\b(plunges?|crash(es)?|sell-?off|tumbles?|slumps?|sinks?|drops?|falls?)\b", None, -1, "kisa", "selloff"),
    (r"\betfs? (approv\w*|inflows?)\b|\bapproves? .*\betf\b", "crypto", 2, "orta", "etf_inflows"),
    (r"\betfs? outflows?\b", "crypto", -1, "kisa", "etf_outflows"),
    (r"\b(hack(ed|s)?|exploit(ed)?|stolen|drained|breach)\b", "crypto", -1, "kisa", "hack"),
    (r"\b(bans?|banned|crackdown|sues|lawsuit|charges|charged|indict\w*)\b", "crypto", -1, "orta", "enforcement"),
    (r"\b(regulatory clarity|stablecoin (bill|law)|market structure bill|legali[sz]\w*|strategic (bitcoin )?reserve)\b", "crypto", 1, "uzun", "regulation_positive"),
    (r"\bliquidat\w*\b", "crypto", -1, "kisa", "liquidations"),
    (r"\b(earnings beat|beats estimates|raises (guidance|outlook))\b", "us", 1, "kisa", "earnings_beat"),
    (r"\b(earnings miss|misses estimates|cuts (guidance|outlook)|profit warning)\b", "us", -1, "kisa", "earnings_miss"),
    (r"\bopec\+? (cuts?|extends cuts?)\b|\b(output|production|supply) cuts?\b", "energy", 1, "kisa", "oil_supply_cut"),
    (r"\bopec\+? (raises?|boosts?|hikes?|increases?) (output|production)\b|\b(supply|oil) glut\b|\boutput (increase|hike)\b", "energy", -1, "kisa", "oil_supply_rise"),
    (r"\b(war|missile|airstrikes?|invasion|sanctions)\b", ["energy", "metals"], 1, "kisa", "geopolitics"),
    # Türkçe (BIST/TCMB haberleri)
    (r"\bfaiz(i|leri)? indir\w*|\bfaiz indirimi\w*", None, 2, "orta", "rate_cut"),
    (r"\bfaiz(i|leri)? (artır\w*|yükselt\w*)|\bfaiz artırımı\w*", None, -2, "orta", "rate_hike"),
    (r"\benflasyon\w* (geriled\w*|düş\w*|yavaşla\w*)", None, 1, "orta", "inflation_down"),
    (r"\benflasyon\w* (yüksel\w*|art\w*|hızlan\w*)", None, -1, "orta", "inflation_up"),
    (r"\b(rekor|yükseliş\w*|yükseldi|primli|tırmandı)\b", None, 1, "kisa", "rally"),
    (r"\b(sert düş\w*|çakıldı|satış baskısı|ekside|değer kaybı)\b", None, -1, "kisa", "selloff"),
]
RULES = [(re.compile(p, re.I), t, d, h, th) for p, t, d, h, th in RULES]
# Genel fiyat fiilleri; makro bir tema (faiz/enflasyon) eşleştiyse yok sayılır. Bu yüzden RULES'ta en sonda değerlendirilirler.
GENERIC = {"rally", "selloff"}
MACRO = {"rate_cut", "rate_hike", "rate_hold", "inflation_down", "inflation_up"}
RULES = [r for r in RULES if r[4] not in GENERIC] + [r for r in RULES if r[4] in GENERIC]
# Olmuş bir olay değil de beklenti/yorum/soru ise etki yarıya iner ("rate hike bets", "would be a mistake", "?").
HEDGE = re.compile(r"\?|\b(bets?|expects?|expected|expectations?|outlook|looms?|concerns?|fears?|could|would|should|may|might"
                   r"|forecasts?|odds|predicts?|warns?|risks?|if|beklenti\w*|bekleniyor|olabilir|ihtimal\w*)\b", re.I)


def score_keywords(item: dict) -> dict:
    text = item["title"]
    found, reasons, themes = {}, [], []
    for rx, target, direction, horizon, theme in RULES:
        m = rx.search(text)
        if not m:
            continue
        # "inflation falls", "yields rise" gibi başlıklarda genel yükseliş/düşüş fiilleri piyasa yönü değildir
        if theme in GENERIC and any(t in MACRO for t in themes):
            continue
        reasons.append(m.group(0).lower())
        themes.append(theme)
        targets = target if isinstance(target, list) else [target] if target else TOPIC_TARGETS[item["topic"]]
        for t in targets:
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
    return {
        "impacts": impacts,
        "themes": list(dict.fromkeys(themes)) if impacts else [],
        "hedged": hedged and bool(impacts),
        "confidence": (0.25 if hedged else 0.4) if impacts else 0.0,
        "why": ", ".join(dict.fromkeys(reasons)) if impacts else "",
        "method": "keyword",
    }


# ---------------------------------------------------------------- yapay zeka
PROMPT = """You are a financial news analyst. For each numbered headline, judge its likely price impact on these markets:
- "us": US equities, especially the Nasdaq
- "crypto": the crypto market (Bitcoin and major coins)
- "metals": precious and industrial metals (gold, silver, platinum, copper)
- "energy": oil and natural gas
- "bist": Borsa Istanbul (Turkish equities)

Return ONLY JSON: {"items":[{"i":<number>,"impacts":[{"target":<market>,"direction":<-2..2>,"horizon":"kisa"|"orta"|"uzun"}],"themes":[<theme>],"confidence":<0..1>,"why":"<English, max 15 words>"}]}
Rules:
- direction: -2 strongly negative, -1 negative, 1 positive, 2 strongly positive. Omit an impact rather than using 0.
- horizon: kisa = days, orta = weeks, uzun = months.
- themes: 1-2 codes from: """ + ", ".join(THEMES) + """.
- Use an empty impacts list for headlines with no meaningful market impact (most company PR, opinion, how-to articles).
- Expectations, opinions and questions are weaker than decisions and data: lower the direction and confidence.
- Be conservative: a single headline rarely deserves 2.
- "why" explains the mechanism, e.g. "Rate-cut hopes support risk assets".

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
                 "generationConfig": {"responseMimeType": "application/json", "temperature": 0.2, "maxOutputTokens": 8192}},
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
    # İlk JSON nesnesini oku; modelin sonuna eklediği fazladan metin/nesne yok sayılır.
    start = text.find("{")
    data, _ = json.JSONDecoder().raw_decode(text[start:] if start >= 0 else text)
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
        themes = [t for t in (row.get("themes") or []) if t in THEMES][:2] if impacts else []
        out[i] = {"impacts": impacts, "themes": themes or (["other"] if impacts else []), "hedged": False,
                  "confidence": conf if impacts else 0.0, "why": str(row.get("why", ""))[:160], "method": method}
    return out


def score_items(items: list[dict], cache: dict, provider=None, ask=None) -> tuple[list[dict], list[str]]:
    """Haberleri puanlar. cache: id -> sonuç (yerinde güncellenir). Döndürür: (puanlı haberler, hatalar)."""
    errors = []
    todo = [i for i in items if cache.get(i["id"], {}).get("method") in (None, "keyword", "anahtar-kelime")]
    if provider and ask:
        for start in range(0, min(len(todo), MAX_NEW_PER_RUN), BATCH):
            batch = todo[start:start + BATCH]
            prompt = PROMPT + "\n".join(f"{k}. [{b['source']}] {b['title']}" for k, b in enumerate(batch, 1))
            try:
                answer = ask(prompt)
            except Exception as e:
                errors.append(f"{provider}: {type(e).__name__}: {e}"[:200])
                break  # kota/ağ sorunu: kalanlar bu tur anahtar kelimeyle
            try:
                parsed = parse_llm(answer, len(batch), provider)
            except (ValueError, AttributeError) as e:
                errors.append(f"{provider}: {type(e).__name__}: {e}"[:200])
                continue  # bozuk yanıt: bu grup anahtar kelimeyle, sonraki gruplar yine yapay zekaya
            for k, b in enumerate(batch, 1):
                if k in parsed:
                    cache[b["id"]] = parsed[k]
    out = []
    for i in items:
        s = cache.get(i["id"])
        if s is None or s.get("method") in ("keyword", "anahtar-kelime") or "themes" not in s:
            # Anahtar kelime puanı anında hesaplanır ve önbelleğe yazılmaz: kurallar değişince hemen yansır,
            # yapay zeka eklenince de bu haberler yapay zekaya sorulur.
            cache.pop(i["id"], None)
            s = score_keywords(i)
        out.append({**i, **s})
    return out, errors


# ---------------------------------------------------------------- toplam skor
def label_for(score: float) -> str:
    if score >= 50:
        return "strong_pos"
    if score >= 15:
        return "pos"
    if score > -15:
        return "neutral"
    if score > -50:
        return "neg"
    return "strong_neg"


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


def themes_summary(scored: list[dict], now: datetime | None = None, top: int = 3) -> dict:
    """Hedef başına öne çıkan temalar: ağırlıklı net yön ve haber sayısı (özet metni bundan yazılır)."""
    now = now or datetime.now(timezone.utc)
    acc = {}
    for it in scored:
        age_h = max(0.0, (now - it["published"]).total_seconds() / 3600)
        w = math.pow(0.5, age_h / HALF_LIFE_H["orta"]) * max(it.get("confidence", 0.5), 0.1)
        for imp in it.get("impacts", []):
            for th in it.get("themes") or ["other"]:
                a = acc.setdefault(imp["target"], {}).setdefault(th, {"w": 0.0, "net": 0.0, "n": 0})
                a["w"] += w
                a["net"] += w * imp["direction"]
                a["n"] += 1
    out = {}
    for t, ths in acc.items():
        ranked = sorted(ths.items(), key=lambda kv: abs(kv[1]["net"]), reverse=True)[:top]
        out[t] = [{"theme": th, "dir": (1 if v["net"] > 0 else -1 if v["net"] < 0 else 0), "n": v["n"]} for th, v in ranked if v["net"]]
    return out
