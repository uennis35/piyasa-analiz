# Piyasa Analiz

Nasdaq ve kripto için kısa, orta ve uzun vadeli teknik analiz paneli. Tamamen ücretsiz çalışır:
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

- **Coin (anında):** sitedeki kutuya `SOL`, `PEPE`, `AVAX` gibi yaz. Veri Binance'ten tarayıcıda çekilir, analiz aynı formülle tarayıcıda yapılır.
- **Hisse, endeks, BIST (1-2 dk):** Actions → "Analizi guncelle ve siteyi yayinla" → **Run workflow** → `ekle` alanına
  Yahoo sembolünü yaz: `AAPL`, `TSLA`, `NVDA`, `THYAO.IS`, `^GSPC`. Sembol `watchlist.json` dosyasına eklenir ve her saat güncellenir.
  Çıkarmak için `sil` alanını kullan.

Neden iki yol: Hisse verisi sağlayan ücretsiz kaynaklar (Yahoo vb.) tarayıcıdan doğrudan çağrılmaya izin vermiyor,
Binance veriyor. Hisse analizini de anında yapmak istersen ücretsiz bir Cloudflare Worker ile Yahoo'ya köprü kurulabilir.

## Bilgisayarında çalıştırma

```bash
pip install -r requirements.txt pytest
python run.py            # gerçek veri   (python run.py --demo : sahte veriyle deneme)
python -m http.server 8000 --directory site   # http://localhost:8000
python -m pytest -q
```

## Yapı

| Dosya | İş |
|---|---|
| `config.py` | Takip edilen semboller ve vadeler |
| `analysis/fetch.py` | Yahoo Finance'ten fiyat verisi |
| `analysis/indicators.py` | EMA, RSI, MACD, Bollinger, ATR |
| `analysis/signals.py` | İndikatörler → -100..+100 skor + gerekçeler |
| `run.py` | Hepsini çalıştırır, `site/data/latest.json` yazar |
| `site/index.html` | Panel (statik, sunucu gerektirmez) |
| `site/analiz.js` | Tarayıcıdaki analiz motoru (Python'la birebir aynı, `tests/test_js_parity.py` doğrular) |
| `watchlist.json` | İstek üzerine eklenen semboller |

## Skor nasıl hesaplanır

Her vade kendi mum periyodunda aynı formülle puanlanır (kısa: 1 saatlik, orta: günlük, uzun: haftalık):
trend %35 (EMA20/50/200), MACD %25, RSI %15, momentum %15, Bollinger %10.
+50 ve üzeri Güçlü Yükseliş, +15 üzeri Yükseliş, -15 ile +15 arası Nötr, altı Düşüş / Güçlü Düşüş.

## Yol haritası

- [x] Faz 1: teknik analiz + panel
- [x] İstek üzerine sembol analizi (coin anında, hisse GitHub üzerinden)
- [ ] Faz 2: politik/makro haber toplama ve yorumlama
- [ ] Faz 3: teknik + haber birleşik skor, backtest
- [ ] Faz 4: PWA (telefona kurulabilir uygulama)
