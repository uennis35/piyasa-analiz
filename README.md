# Piyasa Analiz

Kripto, ABD borsası, BIST, emtia ve döviz için kısa, orta ve uzun vadeli teknik + haber analizi. Tamamen ücretsiz çalışır:
GitHub Actions her saat veriyi çekip analiz eder, GitHub Pages siteyi yayınlar.

> Yatırım tavsiyesi değildir. Skorlar geçmiş fiyat verisinden hesaplanan göstergelerdir.

## Yayına alma (bir kez)

1. GitHub'da **public** bir repo aç (ücretsiz Pages için public olmalı) ve bu klasörü yükle.
2. Repo → **Settings → Pages → Source: GitHub Actions** seç.
3. **Actions** sekmesinde "Analizi guncelle ve siteyi yayinla" iş akışını **Run workflow** ile çalıştır.
4. Site adresi: `https://KULLANICI_ADIN.github.io/REPO_ADI/`

Sonrasında her saat kendiliğinden güncellenir. Not: GitHub, 60 gün hiç commit almayan repolarda
zamanlanmış işleri durdurur; Actions sekmesinden tek tıkla yeniden açılır.

## İstediğin sembolü analiz etmek

Sitedeki kutuya sembolü yaz, anında analiz edilir:

- **Coin:** `SOL`, `PEPE`, `AVAX`. Veri Binance'ten gelir.
- **Hisse, endeks, BIST:** `AAPL`, `TSLA`, `^GSPC`, `THYAO` (`.IS` eki unutulursa kendisi dener). Veri Yahoo'dan,
  `worker/yahoo-kopru.mjs` köprüsü üzerinden gelir (Cloudflare Workers ücretsiz planı, günde 100.000 istek).
- Aynı sembol hem coin hem hisse ise (ör. `COIN`) önce coin gösterilir, hisse için bir buton çıkar.
- BIST'te işlem gören bütün paylar (Yıldız, Ana, Alt, Yakın İzleme pazarları) aramada çıkar: liste her hafta
  [KAP](https://kap.org.tr)'tan alınır. BIST 100'ün tamamı ayrıca her saat analiz edilir ve BIST sayfasında listelenir.

Bir sembolün listede kalıcı olması ve her saat güncellenmesi için: Actions → "Analizi guncelle ve siteyi yayinla" →
**Run workflow** → `ekle` alanına Yahoo sembolünü yaz. Çıkarmak için `sil`.

### Köprüyü güncellemek

Cloudflare → Workers & Pages → `piyasa-kopru` → **Edit code** → `worker/yahoo-kopru.mjs` içeriğini yapıştır → **Deploy**.
Köprü yalnızca `https://uennis35.github.io` adresinden gelen istekleri kabul eder ve Yahoo yanıtlarını birkaç dakika önbellekte tutar.

## Hesaplar (kullanıcı adı + şifre)

İzleme listesi ve portföy, giriş yapan kullanıcı için `worker/hesap.mjs` (Cloudflare Worker + D1) üzerinde saklanır.
Worker kurulmadıysa site eskisi gibi çalışır, hesap sayfası "şu an kullanılamıyor" der.

1. Cloudflare → **Storage & Databases → D1** → **Create** → adı `piyasa-hesap`.
2. **Workers & Pages → Create → Worker** → adı `piyasa-hesap` → **Deploy** → **Edit code** → `worker/hesap.mjs` içeriğini yapıştır → **Deploy**.
3. Worker → **Settings → Bindings → Add → D1 database** → değişken adı `DB`, veritabanı `piyasa-hesap`. Tablolar ilk istekte kendiliğinden kurulur.
4. Yapay zekâ notları: Worker → **Settings → Bindings → Add → Workers AI** → değişken adı `AI` (anahtar gerekmez, ücretsiz kotası var; kullanıcı başına günde 10 not).
   İsteğe bağlı, **Settings → Variables and Secrets** (tür: Secret):
   - `GEMINI_API_KEY`: varsa notlar Workers AI yerine Gemini ile yazılır (aistudio.google.com).
   - `RESEND_API_KEY` ve `MAIL_FROM` (ör. `Worthvvhile <noreply@alanadin.com>`): şifre sıfırlama e-postası. Yoksa sıfırlama kapalıdır.
5. Kontrol: `https://piyasa-hesap.<hesabın>.workers.dev/api/health` → `{"ok":true,"db":true,...}`.

Adres farklıysa `site/index.html` içindeki `window.PIYASA_HESAP` satırını düzelt.
Güvenlik: şifreler PBKDF2-SHA256 (100.000 tur, kullanıcıya özel tuz) ile saklanır, oturum anahtarının yalnızca özeti tutulur,
giriş/kayıt/sıfırlama için hız sınırı vardır, istekler yalnızca `https://uennis35.github.io` adresinden kabul edilir.
E-posta eklemeyen kullanıcı, şifresini unutursa sıfırlayamayacağına dair uyarıyı onaylamadan kayıt olamaz.

## Bölümler

Kripto · ABD endeksleri · Borsa İstanbul · Emtia (altın, gümüş, platin, paladyum, bakır, Brent, WTI, doğalgaz) ·
Döviz (USD/TRY, EUR/USD, EUR/TRY, GBP, JPY, CHF ve çapraz kur tablosu) · izleme listesi. Ana ekranda 22 coin ve
38 hisse (ABD + BIST) taranır; alım ve satım yönünde en güçlü 5'er coin ve hisse listelenir. Sağ üstte korku & açgözlülük
endeksleri, dil seçimi (EN varsayılan; TR, ES, DE, FR, IT, ZH) ve koyu tema düğmesi var.

Her varlık sayfasında: genel sinyal (Long / Short / Bekle) ve "Şimdi analiz et" düğmesi (canlı veriyle yeniden hesaplar),
günlük grafik, üç vade için teknik + haber + birleşik skor, backtest, haber özeti, en yeni 10 haber (istenirse önceki 10)
ve her haberin çıktığı andaki fiyat/trend ile sonrasında ne olduğu, kaynakça.

## Haber etkisi

Her saat şu kaynaklardaki son 72 saatin haberleri toplanır: Federal Reserve basın bültenleri, CoinDesk, Cointelegraph
(genel ve regülasyon) ve Google News aramaları (Fed ve faiz, enflasyon, tarifeler, Nasdaq, kripto regülasyonu,
altın/metaller, petrol, Borsa İstanbul, TCMB).

Her başlık için: hangi piyasayı (ABD, kripto, metaller, enerji, BIST), hangi yönde (−2..+2), hangi vadede etkiler,
hangi temaya girer (faiz indirimi, enflasyon, hack, ETF girişi…) ve neden.
Bu puanlar vade başına −100..+100 bir haber skoruna çevrilir; yeni ve emin haberler daha ağır basar, tek bir haber
skoru ±25'ten fazla oynatamaz. Döviz çiftleri için haber skoru yok.

**Yorumlayan:**
- `GEMINI_API_KEY` secret'ı varsa Gemini (ücretsiz katman), yoksa `GROQ_API_KEY` varsa Groq,
- ikisi de yoksa basit anahtar kelime kuralları (`news/score.py` → `RULES`, Türkçe kurallar dahil). Bunlar kaba sonuç verir.

Secret eklemek: repo → **Settings → Secrets and variables → Actions → New repository secret** →
ad `GEMINI_API_KEY`, değer aistudio.google.com'dan aldığın anahtar. Anahtarı koda ya da dosyalara yazma.

Puanlar ve son 30 günün haber geçmişi `.cache/` içinde tutulur (GitHub Actions cache), her haber yapay zekaya bir kez sorulur.
Ücretsiz Gemini katmanında gönderilen başlıklar Google'ın ürün geliştirmesinde kullanılabilir; başlıklar zaten herkese açık.

## Bilgisayarında çalıştırma

```bash
pip install -r requirements.txt pytest
python -m news.run       # haberler (isteğe bağlı)
python run.py            # gerçek veri   (python run.py --demo : sahte veriyle deneme)
python -m http.server 8000 --directory site   # http://localhost:8000
python -m pytest -q
```

## Yapı

| Dosya | İş |
|---|---|
| `config.py` | Bölümler, sıralama evreni, vadeler |
| `analysis/fetch.py` | Yahoo Finance'ten fiyat verisi (toplu indirme) |
| `analysis/indicators.py` | EMA, RSI, MACD, Bollinger, ATR |
| `analysis/signals.py` | İndikatörler → -100..+100 skor + gerekçe kodları; her mum için skor serisi |
| `analysis/backtest.py` | Skor bölgelerine göre ileri getiri, isabet, IC |
| `analysis/events.py` | Haber anındaki fiyat/trend ve sonraki 1/4/24 saat |
| `run.py` | Hepsini çalıştırır: `site/data/latest.json`, `assets/*.json`, `sentiment.json` |
| `site/index.html`, `site/app.js` | Site (statik, sunucu gerektirmez) |
| `site/i18n.js` | 7 dilde metinler |
| `site/analiz.js` | Tarayıcıdaki analiz + backtest motoru (Python'la birebir aynı, `tests/test_js_parity.py` doğrular) |
| `watchlist.json` | İstek üzerine eklenen semboller |
| `news/` | Haber toplama (`collect.py`), kaynaklar (`sources.py`), puanlama (`score.py`), çalıştırma (`run.py`) |
| `worker/yahoo-kopru.mjs` | Tarayıcının Yahoo'ya erişmesi için Cloudflare köprüsü |

## Skor nasıl hesaplanır

Her vade kendi mum periyodunda aynı formülle puanlanır (kısa: 1 saatlik, orta: günlük, uzun: haftalık):
trend %35 (EMA20/50/200), MACD %25, RSI %15, momentum %15, Bollinger %10.
+50 ve üzeri Güçlü Yükseliş, +15 üzeri Yükseliş, -15 ile +15 arası Nötr, altı Düşüş / Güçlü Düşüş.

Birleşik skor = teknik × w + haber × (1 − w); w kısa vadede 0,7, ortada 0,75, uzunda 0,9.
Genel skor = kısa %50 + orta %30 + uzun %20. Sinyal: +15 ve üstü Long, −15 ve altı Short, arası Bekle.
Model sinyalidir, yatırım tavsiyesi değildir.

**Backtest:** her geçmiş mumun skoru yalnızca o ana kadarki veriyle hesaplanır (test: gelecekteki fiyatları değiştirmek
geçmiş skorları değiştirmez) ve sonraki 24 saat / 20 gün / 12 hafta getirisiyle karşılaştırılır.

## Yol haritası

- [x] Faz 1: teknik analiz + panel
- [x] İstek üzerine sembol analizi (coin ve hisse anında)
- [x] Faz 2: politik/makro haber toplama ve yorumlama
- [x] Faz 3: teknik + haber birleşik skor, backtest, haber anı analizi, emtia/BIST/döviz, 7 dil
- [ ] Faz 4: PWA (telefona kurulabilir uygulama)
