"""Yayın öncesi site kontrolü: oluşturulan site/ klasörünü gerçek bir tarayıcıda açar.

Bir JavaScript hatası çıkarsa ya da ana parçalar (varlık kartları, varlık sayfası, menü,
telefon balonu) görünmezse sıfırdan farklı kodla çıkar; iş akışı da siteyi yayınlamaz.
Böylece bozuk bir sürüm canlıya çıkmaz.

Kullanım:  python tests/site_smoke.py site
"""
import functools
import http.server
import sys
import threading

from playwright.sync_api import sync_playwright


def serve(folder):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=folder)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_address[1]}/"


def main(folder="site"):
    srv, base = serve(folder)
    problems = []

    def check(ok, what):
        print(("ok   " if ok else "FAIL ") + what)
        if not ok:
            problems.append(what)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        errors = []

        def page(**kw):
            pg = browser.new_page(**kw)
            # Dış kaynaklar (borsa, haber) CI'da yavaş ya da kapalı olabilir: kontrol yalnızca sitenin kendisini sınar
            pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
            pg.on("pageerror", lambda e: errors.append(f"{pg.url}: {e}"))
            return pg

        # Bilgisayar
        pg = page(viewport={"width": 1280, "height": 900})
        pg.goto(base)
        pg.wait_for_selector(".card", timeout=15000)
        check(pg.locator(".card").count() >= 5, "ana sayfada varlık kartları var")
        sym = pg.evaluate("(() => { const a = document.querySelector('a[href^=\"#/s/\"], a[href^=\"#/a/\"]'); return a && a.getAttribute('href'); })()")
        check(bool(sym), "ana sayfada bir varlık bağlantısı var")
        if sym:
            pg.goto(base + sym)
            pg.wait_for_timeout(2500)
            check(pg.locator(".panel.signal").count() == 1, "varlık sayfasında sinyal paneli var")
            check(pg.locator("#chartWrap").count() == 1, "varlık sayfasında grafik var")
        check(pg.locator("#drawer").is_visible() and pg.locator("#menuBtn").is_hidden(), "geniş ekranda menü kalıcı kenar çubuğu")
        check(pg.locator("#drawerList a").count() >= 6, "kenar çubuğunda menü öğeleri var")
        nar = page(viewport={"width": 900, "height": 900})
        nar.goto(base)
        nar.wait_for_selector(".card", timeout=15000)
        nar.click("#menuBtn")
        nar.wait_for_timeout(400)
        check(nar.locator("#drawer").is_visible() and nar.locator("#drawerList a").count() >= 6, "dar ekranda ☰ menü açılıyor")
        check(pg.locator("#fab").is_hidden(), "bilgisayarda telefon balonu gizli")
        for route in ("#/sicil", "#/portfoy", "#/m/crypto", "#/tarayici", "#/takvim"):
            pg.goto(base + route)
            pg.wait_for_timeout(800)
            check(pg.locator("#view").inner_text().strip() != "", f"{route} sayfası boş değil")

        # Telefon
        m = page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        m.goto(base)
        m.wait_for_selector(".card", timeout=15000)
        check(m.locator("#fab").is_visible(), "telefonda menü balonu görünüyor")
        m.locator("#fab").tap()
        m.wait_for_timeout(600)
        check(m.locator(".fab-pill").count() >= 6, "balona dokununca menü baloncukları açılıyor")

        check(not errors, "JavaScript hatası yok" + ("" if not errors else ": " + " | ".join(errors[:5])))
        browser.close()
    srv.shutdown()
    if problems:
        print(f"\n{len(problems)} kontrol başarısız; site yayınlanmayacak.")
        sys.exit(1)
    print("\nTüm kontroller geçti.")


if __name__ == "__main__":
    main(*sys.argv[1:])
