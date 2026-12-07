import numpy as np
import pandas as pd

from analysis import model as M
from research import train as T


def frame(n_strong, n_mild, hit_strong, hit_mild, n_rest=4000, seed=0):
    """p=0.60 (güçlü) ve p=0.535 (ılımlı) uzun sinyaller + kalan nötr örnekler (yarısı yükseliş)."""
    rng = np.random.default_rng(seed)
    rows = []
    for n, p, hit in ((n_strong, 0.60, hit_strong), (n_mild, 0.535, hit_mild)):
        k = int(round(n * hit))
        rows += [(p, 1.0)] * k + [(p, -1.0)] * (n - k)
    rows += [(0.5, 1.0 if i % 2 else -1.0) for i in range(n_rest)]
    d = pd.DataFrame(rows, columns=["p", "ret"])
    return d.sample(frac=1, random_state=seed).reset_index(drop=True)


def test_loosens_only_when_lower_threshold_beats_base():
    res = frame(400, 600, 0.62, 0.60)
    t, st = T.pick_threshold(res, 0.08)
    assert t <= 0.035 and st["long"]["ok"] and st["long"]["hit"] >= st["long"]["base"] + T.LOOSEN_EDGE


def test_keeps_default_when_mild_signals_are_noise():
    res = frame(400, 3000, 0.62, 0.48)
    t, st = T.pick_threshold(res, 0.08)
    assert t > 0.035  # ılımlı (gürültü) sinyaller hiçbir zaman dahil edilmez
    assert st["long"]["n"] == T.side_stats(res, 0.08)["long"]["n"]


def test_decide_uses_group_threshold():
    hm = {"t": 0.08, "groups": {"commodity": {"t": 0.03, "stats": {"long": {"n": 900, "hit": 56.0, "base": 52.0, "ok": True},
                                                                    "short": {"n": 0, "hit": None, "base": 48.0, "ok": False}}}}}
    assert M.decide(hm, "commodity", 0.54)["signal"] == "long"
    assert M.decide(hm, "commodity", 0.52)["signal"] == "wait"
