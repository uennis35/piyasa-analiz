# Yapılacaklar (Utku'nun 1 Aralık 21:59 isteği)

Durum işaretleri: [x] bitti ve canlıda doğrulandı, [~] kodda var ama canlıda doğrulanmadı, [ ] başlanmadı.

## Faz 3
- [~] Backtest: teknik skorun geçmişteki ileri getirilerle ilişkisi (look-ahead yok, vektörel score_series)
- [~] Birleşik skor (teknik + haber), haber skoru geçmişi günlük kaydı
- [~] Sitede "geçmiş performans" bölümü

## Yeni istekler
- [~] Her analiz sayfasında kaynakça: RSS kaynakları, fiyat verisi kaynakları, kullanılan indikatörler
- [~] Analiz sayfasında fiyatı etkileyen politik/teknik haberlerin özeti (yeni haber geldikçe yeniden yazılır)
- [~] Haber listesi: en yeni 10 haber, öncesindeki 10 haber istek üzerine ("daha eski"), gerisi tutulmaz
- [~] Açık tema varsayılan, sağ üstte koyu tema düğmesi
- [~] Haber anındaki fiyat ve trend, sonrasında ne olduğu (olay analizi)
- [~] "Şu an hangi yönde işlem mantıklı" sinyali + istek üzerine "şimdi analiz et" düğmesi
- [~] Fear & Greed endeksi (köşede küçük)
- [~] Ana ekranda: alım için en güçlü 5 coin, satım için 5 coin, alım için 5 hisse, satım için 5 hisse (20 varlık)
- [~] Site dili İngilizce; Türkçe, İspanyolca, Almanca, Fransızca, İtalyanca, Çince seçilebilir
- [~] Emtia bölümü: altın, gümüş, platin, paladyum, bakır, Brent, WTI, doğalgaz
- [~] BIST bölümü (BIST 100 + büyük hisseler)
- [~] Döviz bölümü ve çapraz pariteler (USD/TRY, EUR/USD, EUR/TRY, GBP ...)

## Notlar
- Yükleme: tarayıcıda github.com/uennis35/piyasa-analiz/upload/main/<klasör> + javascript_tool (DataTransfer).
- Gemini anahtarı (GEMINI_API_KEY secret) Utku tarafından eklenecek; yoksa anahtar kelime kuralları çalışır.
