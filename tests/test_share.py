from analysis import share


def test_build_writes_page_and_image(tmp_path):
    s = {"symbol": "BTC-USD", "name": "Bitcoin", "price": 91234.5, "change_pct": -1.26, "signal": "long"}
    n = share.build([("BTC-USD", s, [float(i) for i in range(100)])], tmp_path, base="https://x.github.io/repo/")
    assert n == 1
    page = (tmp_path / "p" / "BTC-USD.html").read_text(encoding="utf-8")
    assert 'og:image" content="https://x.github.io/repo/p/BTC-USD.png"' in page
    assert "#/a/BTC-USD" in page and "Long signal" in page
    from PIL import Image
    assert Image.open(tmp_path / "p" / "BTC-USD.png").size == (1200, 630)


def test_site_url_from_repo(monkeypatch):
    monkeypatch.delenv("SITE_URL", raising=False)
    monkeypatch.setenv("GITHUB_REPOSITORY", "UEnnis35/piyasa-analiz")
    assert share.site_url() == "https://uennis35.github.io/piyasa-analiz/"


def test_site_url_custom_domain(monkeypatch):
    monkeypatch.delenv("SITE_URL", raising=False)
    monkeypatch.setenv("GITHUB_REPOSITORY", "uennis35/piyasa-analiz")
    assert share.site_url() == "https://worthvvhile.com/"
