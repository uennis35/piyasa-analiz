# Yapılacaklar (Utku'nun 1 Aralık 21:59 isteği)

Durum (1 Aralık 22:40, canlıda kontrol edildi). İşaretler: [x] bitti ve canlıda doğrulandı, [~] kodda var ama canlıda doğrulanmadı, [ ] başlanmadı.

## Faz 3
- [x] Backtest: teknik skorun geçmişteki ileri getirilerle ilişkisi (look-ahead yok, vektörel score_series)
- [x] Birleşik skor (teknik + haber), haber skoru geçmişi günlük kaydı
- [x] Sitede "geçmiş performans" bölümü

## Yeni istekler
- [x] Her analiz sayfasında kaynakça: RSS kaynakları, fiyat verisi kaynakları, kullanılan indikatörler
- [x] Analiz sayfasında fiyatı etkileyen politik/teknik haberlerin özeti (yeni haber geldikçe yeniden yazılır)
- [x] Haber listesi: en yeni 10 haber, öncesindeki 10 haber istek üzerine ("daha eski"), gerisi tutulmaz
- [x] Açık tema varsayılan, sağ üstte koyu tema düğmesi
- [x] Haber anındaki fiyat ve trend, sonrasında ne olduğu (olay analizi) — "haberin yönünde mi gitti" oranı haberlerin üstünden 24 saat geçince dolmaya başlar
- [x] "Şu an hangi yönde işlem mantıklı" sinyali + istek üzerine "şimdi analiz et" düğmesi
- [x] Fear & Greed endeksi (köşede küçük) — kripto (alternative.me) canlı; CNN hisse endeksi bot isteklerini reddediyor (HTTP hatası), o yüzden şimdilik yalnızca kripto görünüyor
- [x] Ana ekranda: alım için en güçlü 5 coin, satım için 5 coin, alım için 5 hisse, satım için 5 hisse (20 varlık)
- [x] Site dili İngilizce; Türkçe, İspanyolca, Almanca, Fransızca, İtalyanca, Çince seçilebilir
- [x] Emtia bölümü: altın, gümüş, platin, paladyum, bakır, Brent, WTI, doğalgaz
- [x] BIST bölümü (BIST 100 + büyük hisseler)
- [x] Döviz bölümü ve çapraz pariteler (USD/TRY, EUR/USD, EUR/TRY, GBP ...)

## Notlar
- Yükleme: tarayıcıda github.com/uennis35/piyasa-analiz/upload/main/<klasör> + javascript_tool (DataTransfer).
- Gemini anahtarı (GEMINI_API_KEY secret) Utku tarafından eklenecek; yoksa anahtar kelime kuralları çalışır.
