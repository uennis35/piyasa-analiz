"""Cloudflare Worker köprüsünün davranışını Node ile dener (sahte Yahoo ve önbellekle)."""
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.skipif(shutil.which("node") is None, reason="node kurulu değil")
def test_worker():
    out = subprocess.run(["node", str(ROOT / "tests" / "worker_test.mjs")], capture_output=True, text=True)
    assert out.returncode == 0, out.stderr
    assert out.stdout.strip() == "ok"


def _node_has_sqlite():
    if shutil.which("node") is None:
        return False
    return subprocess.run(["node", "-e", "require('node:sqlite')"], capture_output=True).returncode == 0


@pytest.mark.skipif(not _node_has_sqlite(), reason="node:sqlite yok (Node 22.5+ gerekir)")
def test_hesap_worker():
    out = subprocess.run(["node", "--no-warnings", str(ROOT / "tests" / "hesap_test.mjs")], capture_output=True, text=True)
    assert out.returncode == 0, out.stderr
    assert out.stdout.strip().endswith("ok")
