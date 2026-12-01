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

Sitedeki kutuya sembolü yaz, anında analiz edilir:

- **Coin:** `SOL`, `PEPE`, `AVAX`. Veri Binance'ten gelir.
- **Hisse, endeks, BIST:** `AAPL`, `TSLA`, `^GSPC`, `THYAO` (`.IS` eki unutulursa kendisi dener). Veri Yahoo'dan,
  `worker/yahoo-kopru.mjs` köprüsü üzerinden gelir (Cloudflare Workers ücretsiz planı, günde 100.000 istek).
- Aynı sembol hem coin hem hisse ise (ör. `COIN`) önce coin gösterilir, hisse için bir buton çıkar.

Bir sembolün listede kalıcı olması ve her saat güncellenmesi için: Actions → "Analizi guncelle ve siteyi yayinla" →
**Run workflow** → `ekle` alanına Yahoo sembolünü yaz. Çıkarmak için `sil`.

### Köprüyü güncellemek

Cloudflare → Workers & Pages → `piyasa-kopru` → **Edit code** → `worker/yahoo-kopru.mjs` içeriğini yapıştır → **Deploy**.
Köprü yalnızca `https://uennis35.github.io` adresinden gelen istekleri kabul eder ve Yahoo yanıtlarını birkaç dakika önbellekte tutar.

## Haber etkisi (Faz 2)

Her saat şu kaynaklardaki son 72 saatin haberleri toplanır: Federal Reserve basın bültenleri, CoinDesk, Cointelegraph
(genel ve regülasyon) ve Google News aramaları (Fed ve faiz, enflasyon, tarifeler, Nasdaq, kripto regülasyonu).

Her başlık için: hangi piyasayı (ABD hisseleri / kripto), hangi yönde (−2..+2), hangi vadede etkiler ve neden.
Bu puanlar vade başına −100..+100 bir haber skoruna çevrilir; yeni ve emin haberler daha ağır basar, tek bir haber
skoru ±25'ten fazla oynatamaz.

**Yorumlayan:**
- `GEMINI_API_KEY` secret'ı varsa Gemini (ücretsiz katman), yoksa `GROQ_API_KEY` varsa Groq,
- ikisi de yoksa basit anahtar kelime kuralları (`news/score.py` → `RULES`). Bunlar kaba sonuç verir.

Secret eklemek: repo → **Settings → Secrets and variables → Actions → New repository secret** →
ad `GEMINI_API_KEY`, değer aistudio.google.com'dan aldığın anahtar. Anahtarı koda ya da dosyalara yazma.

Puanlar `.cache/` önbelleğinde tutulur (GitHub Actions cache), her haber yapay zekaya bir kez sorulur.
Ücretsiz Gemini katmanında gönderilen başlıklar Google'ın ürün geliştirmesinde kullanılabilir; başlıklar zaten herkese açık.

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
| `news/` | Haber toplama (`collect.py`), kaynaklar (`sources.py`), puanlama (`score.py`), çalıştırma (`run.py`) |
| `worker/yahoo-kopru.mjs` | Tarayıcının Yahoo'ya erişmesi için Cloudflare köprüsü |

## Skor nasıl hesaplanır

Her vade kendi mum periyodunda aynı formülle puanlanır (kısa: 1 saatlik, orta: günlük, uzun: haftalık):
trend %35 (EMA20/50/200), MACD %25, RSI %15, momentum %15, Bollinger %10.
+50 ve üzeri Güçlü Yükseliş, +15 üzeri Yükseliş, -15 ile +15 arası Nötr, altı Düşüş / Güçlü Düşüş.

## Yol haritası

- [x] Faz 1: teknik analiz + panel
- [x] İstek üzerine sembol analizi (coin ve hisse anında)
- [x] Faz 2: politik/makro haber toplama ve yorumlama
- [ ] Faz 3: teknik + haber birleşik skor, backtest
- [ ] Faz 4: PWA (telefona kurulabilir uygulama)
