"""Sitedeki betikler aynı global kapsamı paylaşır: aynı adlı iki üst düzey fonksiyon birbirini ezer."""
import re
from collections import Counter
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"


def test_no_duplicate_top_level_functions():
    names = []
    for f in ("app.js", "extras.js"):
        names += re.findall(r"^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)", (SITE / f).read_text(encoding="utf-8"), re.M)
    dup = [n for n, c in Counter(names).items() if c > 1]
    assert not dup, f"aynı adlı fonksiyonlar: {dup}"
