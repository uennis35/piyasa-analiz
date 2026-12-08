"""Paylaşım kartları: her varlık için site/p/<dosya>.html ve site/p/<dosya>.png üretir.

Sosyal ağlar (WhatsApp, X, Telegram…) bağlantı önizlemesini JavaScript çalıştırmadan, sayfadaki
og: etiketlerinden okur. Sitenin varlık sayfaları # ile açıldığı için hepsi aynı adrese düşer; bu
yüzden her varlığa küçük bir statik sayfa yazılır. Sayfa önizleme etiketlerini taşır ve açan kişiyi
hemen sitedeki varlık sayfasına yönlendirir.
"""
from __future__ import annotations

import html
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
BG, INK, MUTED, LINE = (246, 245, 241), (11, 11, 11), (110, 108, 100), (11, 11, 11)
SIG = {"long": ("LONG", (21, 128, 61), (220, 242, 228)), "short": ("SHORT", (190, 30, 45), (250, 226, 228)), "wait": ("WAIT", (82, 81, 78), (232, 231, 226))}
FONT_DIRS = ["/usr/share/fonts/truetype/dejavu", "/usr/share/fonts/dejavu", "/Library/Fonts", "C:/Windows/Fonts"]


def _font(size: int, bold: bool = False):
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    for d in FONT_DIRS:
        p = Path(d) / name
        if p.exists():
            return ImageFont.truetype(str(p), size)
    return ImageFont.load_default(size=size)


def site_url() -> str:
    """Yayın adresi: SITE_URL, yoksa GitHub Actions'taki depo adından (sahip.github.io/depo/)."""
    if os.environ.get("SITE_URL"):
        return os.environ["SITE_URL"].rstrip("/") + "/"
    if os.environ.get("GITHUB_REPOSITORY") == "uennis35/piyasa-analiz":
        return "https://worthvvhile.com/"  # özel alan adı
    repo = os.environ.get("GITHUB_REPOSITORY", "")
    if "/" in repo:
        owner, name = repo.split("/", 1)
        return f"https://{owner.lower()}.github.io/{name}/"
    return ""


def _price(v, group: str | None = None) -> str:
    if v is None:
        return "–"
    cur = {"crypto": "$", "us": "$", "commodities": "$", "bist": "₺"}.get(group or "", "")
    return cur + (f"{v:,.2f}" if abs(v) >= 1 else f"{v:.4g}")


def card(summary: dict, closes: list) -> Image.Image:
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((24, 24, W - 24, H - 24), radius=48, outline=LINE, width=3)
    d.text((72, 64), "WORTHVVHILE", font=_font(34, True), fill=INK)
    name = str(summary.get("name") or summary.get("symbol"))
    f_name = _font(72, True)
    while d.textlength(name, font=f_name) > 620 and f_name.size > 40:
        f_name = _font(f_name.size - 4, True)
    d.text((72, 150), name, font=f_name, fill=INK)
    d.text((72, 150 + f_name.size + 14), str(summary.get("symbol", "")).replace("-USD", ""), font=_font(30), fill=MUTED)
    chg = summary.get("change_pct")
    d.text((72, 330), _price(summary.get("price"), summary.get("group")), font=_font(56, True), fill=INK)
    if chg is not None:
        d.text((72, 404), f"{'+' if chg > 0 else ''}{chg:.2f}% (24h)", font=_font(32), fill=SIG["long"][1] if chg > 0 else SIG["short"][1] if chg < 0 else MUTED)
    label, fg, bg = SIG.get(summary.get("signal") or "wait", SIG["wait"])
    f_sig = _font(40, True)
    tw = d.textlength(label, font=f_sig)
    d.rounded_rectangle((72, 470, 72 + tw + 56, 534), radius=32, fill=bg, outline=fg, width=3)
    d.text((100, 478), label, font=f_sig, fill=fg)
    d.text((72 + tw + 80, 486), "model signal", font=_font(26), fill=MUTED)
    # Son ~3 ayın kapanışları
    pts = [c for c in (closes or [])[-92:] if c is not None]
    if len(pts) >= 2:
        x0, x1, y0, y1 = 720, W - 72, 170, 470
        lo, hi = min(pts), max(pts)
        span = (hi - lo) or 1
        xy = [(x0 + i * (x1 - x0) / (len(pts) - 1), y1 - (p - lo) / span * (y1 - y0)) for i, p in enumerate(pts)]
        col = SIG["long"][1] if pts[-1] >= pts[0] else SIG["short"][1]
        d.line(xy, fill=col, width=5, joint="curve")
        d.text((x0, y1 + 20), "3 months", font=_font(24), fill=MUTED)
    d.text((72, H - 84), "Not investment advice", font=_font(24), fill=MUTED)
    return img


PAGE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Worthvvhile">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:image" content="{img}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary_large_image">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url={target}">
<link rel="canonical" href="{target}">
</head><body><script>location.replace({target_js});</script><p><a href="{target}">{title}</a></p></body></html>
"""


def build(items: list[tuple[str, dict, list]], site: Path, base: str | None = None) -> int:
    """items: (dosya adı, özet, kapanışlar). Eski kartları silmez; aynı adla üzerine yazar."""
    base = site_url() if base is None else base
    out = site / "p"
    out.mkdir(parents=True, exist_ok=True)
    n = 0
    for file, s, closes in items:
        card(s, closes).save(out / f"{file}.png", optimize=True)
        sig = {"long": "Long", "short": "Short"}.get(s.get("signal"), "Wait")
        chg = s.get("change_pct")
        title = f"{s.get('name') or s.get('symbol')}: {sig} signal · Worthvvhile"
        desc = f"Price {_price(s.get('price'), s.get('group'))}" + (f" ({'+' if chg > 0 else ''}{chg:.2f}% 24h)" if chg is not None else "") + \
            ". Technical and news-based signals for short, mid and long term. Not investment advice."
        target = f"{base}#/a/{file}" if base else f"../#/a/{file}"
        page = PAGE.format(title=html.escape(title), desc=html.escape(desc), img=html.escape(f"{base}p/{file}.png"),
                           url=html.escape(f"{base}p/{file}.html"), target=html.escape(target), target_js=repr(target))
        (out / f"{file}.html").write_text(page, encoding="utf-8")
        n += 1
    return n
