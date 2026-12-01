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
