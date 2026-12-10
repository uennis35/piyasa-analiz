/* Pro araçlar: komut satırı ("NVDA GP"), strateji testi (#/bt/SEMBOL), SEC bildirimleri (ABD hisseleri) ve
   Pro ipuçları rehberi (#/pro). app.js ve extras.js ile aynı global kapsamı paylaşır; adlar pro/bt/sec önekli. */
"use strict";

const PRO_TXT = {
  en: {
    pro_tab: "Pro tips", pro_title: "Pro tips", pro_intro: "Everything the site can do beyond the basics, with a short how-to for each. Tap “Try it” to jump straight in.",
    pro_try: "Try it", pro_note: "Nothing on this site is investment advice.", pro_cmd_t: "Command line",
    pro_cmd_d: "Type a symbol or name and a command in the search box, then press Enter. Names work too: “apple CF”, “bitcoin BT”.", cmd_GP: "Price chart", cmd_N: "News and how it moved the price",
    cmd_BT: "Strategy test", cmd_CF: "SEC filings (US stocks)", cmd_HP: "Last 30 days as a table",
    cmd_DES: "Overview", cmd_HELP: "This page", pro_bt_t: "Strategy test",
    pro_bt_d: "Test a rule (moving-average cross, RSI, breakout, MACD, Bollinger) on up to 10 years of daily prices against buy & hold. Fees, next-day fills and a separate unseen test period are built in. Open it from any asset page or with the BT command.", pro_adv_t: "Advanced mode", pro_adv_d: "Flip the Simple/Advanced switch above any chart. You get drawing tools (trend line, ray, horizontal and vertical lines, channel, rectangle, Fibonacci, text, measure), 17 extra indicators and a TradingView tab. Drawings are saved per asset on this device.",
    pro_chart_t: "Chart controls", pro_chart_d: "Switch between candles and line, pick 15m to 1W bars, zoom with the buttons or the mouse wheel and drag to scroll. On a phone, the lock keeps the chart still so you can slide a finger to read open, high, low, close and volume.", pro_cmp_t: "Compare",
    pro_cmp_d: "Under every chart, search for a second asset: both lines start at 0%, so performance is comparable whatever the price.", pro_sec_t: "SEC filings", pro_sec_d: "On US stock pages: annual (10-K) and quarterly (10-Q) reports, material events (8-K), ownership and proxy filings, straight from SEC EDGAR.",
    pro_read_t: "Reading the signal", pro_read_d: "Long / Short / Wait is the model's decision. Technical, News and Combined describe the current trend and can disagree with it. “Leaning” means the evidence points one way but no such signal held up in past tests. Each horizon shows its own backtest.", pro_scr_t: "Signal screener",
    pro_scr_d: "Every analysed asset in one list. Filter by market, horizon and signal; sort by strength or change.", pro_track_t: "Signal track record", pro_track_d: "How the model's live signals actually turned out, horizon by horizon. Check it before trusting any signal.",
    pro_funds_t: "Funds and ETFs", pro_funds_d: "All 1,400+ Turkish funds with return, risk and category filters, well-known US mutual funds, and US and European (UCITS) ETFs. Open them from the menu.", pro_watch_t: "Watchlist and price alerts",
    pro_watch_d: "Star any asset to pin it to the home page. In the watchlist, the bell sets a price alert; you get a browser notification when the price is reached while the site is open.", pro_pf_t: "Portfolio and wallet", pro_pf_d: "Add positions with quantity and cost to follow value and profit or loss. You can also link a public wallet address (read-only). Never share a seed phrase or private key.",
    pro_cal_t: "Economic calendar", pro_cal_d: "Fed, ECB and TCMB rate decisions and key US data, in your time zone.", pro_rs_t: "Research",
    pro_rs_d: "What the site's own data says about how markets move: which indicators held up and how news moves prices.", pro_set_t: "Settings and account", pro_set_d: "The gear icon sets display currency (all prices are converted), language and theme. You can install the site as an app. An account keeps your watchlist and portfolio across devices.",
    bt2_title: "Strategy test", bt2_rule: "Rule", bt2_r_sma: "Moving-average cross",
    bt2_r_trend: "Price above its average", bt2_r_rsi: "RSI: buy low, sell high", bt2_r_breakout: "Breakout (Donchian)",
    bt2_r_macd: "MACD cross", bt2_r_bb: "Bollinger rebound", bt2_d_sma: "In the market while the fast moving average is above the slow one.",
    bt2_d_trend: "In the market while the price is above its moving average.", bt2_d_rsi: "Buys when RSI falls below the lower level, sells when it rises above the upper level.", bt2_d_breakout: "Buys when the close breaks the highest high of the entry window, sells when it breaks the lowest low of the exit window.",
    bt2_d_macd: "In the market while the MACD line (12, 26) is above its signal line (9).", bt2_d_bb: "Buys when the close drops below the lower Bollinger band, sells when it gets back above the middle band.", bt2_p_fast: "Fast average (days)",
    bt2_p_slow: "Slow average (days)", bt2_p_n: "Days", bt2_p_rsi_n: "RSI days",
    bt2_p_lo: "Buy below", bt2_p_hi: "Sell above", bt2_p_entry: "Entry window (days)",
    bt2_p_exit: "Exit window (days)", bt2_p_k: "Band width (std. dev.)", bt2_cost: "Fee + slippage per trade (%)",
    bt2_oos: "Test period", bt2_oos_v: "last {n}%", bt2_oos_none: "none",
    bt2_train: "Training period", bt2_test: "Test period", bt2_all: "Whole period",
    bt2_strat: "Strategy", bt2_bh: "Buy & hold", bt2_m_ret: "Total return",
    bt2_m_cagr: "Per year", bt2_m_dd: "Max drawdown", bt2_m_sharpe: "Sharpe ratio",
    bt2_m_trades: "Trades", bt2_m_win: "Winning trades", bt2_m_exp: "Time in market",
    bt2_eq: "Growth of 100 (log scale)", bt2_trades: "Recent trades", bt2_in: "Bought",
    bt2_out: "Sold", bt2_open: "still open", bt2_verdict_beat: "In the test period the strategy beat buy & hold by {d} percentage points.",
    bt2_verdict_lag: "In the test period the strategy trailed buy & hold by {d} percentage points.", bt2_few: "Fewer than 10 trades in the test period: too few to draw a conclusion.", bt2_range: "Data: {from} – {to}, {n} daily prices.",
    bt2_method: "How it works: the signal forms at the day's close and the trade is filled at the next day's open (funds: the next price). The fee and slippage are charged on every buy and every sell. Long only, no leverage; out of the market means cash. Prices are adjusted for dividends and splits. Trust the test period most: if you tune the settings while looking at it, it is no longer unseen. Past results do not guarantee future returns. Not investment advice.", bt2_fail: "Couldn't load the price history for this asset.", bt2_short: "Not enough history for a test (at least 250 days are needed).",
    bt2_open_btn: "Open strategy test", bt2_card: "Test a trading rule on this asset's price history against buy & hold, with fees and a separate test period.", sec_title: "SEC filings",
    sec_all: "All", sec_fin: "Reports", sec_ev: "Events",
    sec_oth: "Other", sec_none: "No filings found.", sec_fail: "Couldn't load filings from SEC EDGAR.",
    sec_more: "Show more", sec_src: "Source: SEC EDGAR. Links open the original document on sec.gov.", sec_period: "period {d}",
    sec_f_10K: "Annual report", sec_f_10Q: "Quarterly report", sec_f_8K: "Material event",
    sec_f_20F: "Annual report (foreign company)", sec_f_6K: "Interim report (foreign company)", sec_f_40F: "Annual report (Canadian company)",
    sec_f_S1: "IPO registration", sec_f_S3: "Shelf registration", sec_f_S4: "Merger registration",
    sec_f_F1: "IPO registration (foreign company)", sec_f_DEF14A: "Proxy statement", sec_f_SC13D: "Stake over 5% (active)",
    sec_f_SC13G: "Stake over 5% (passive)", sec_f_13FHR: "Institutional holdings", sec_f_424B: "Prospectus",
    sec_f_amend: "amended",
  },
  tr: {
    pro_tab: "Pro ipuçları", pro_title: "Pro ipuçları", pro_intro: "Sitenin temel kullanımın ötesinde yapabildiği her şey, her biri için kısa bir nasıl yapılır. Doğrudan denemek için “Dene”ye dokun.",
    pro_try: "Dene", pro_note: "Bu sitedeki hiçbir şey yatırım tavsiyesi değildir.", pro_cmd_t: "Komut satırı",
    pro_cmd_d: "Arama kutusuna bir sembol ya da ad ve bir komut yazıp Enter'a bas. Adlarla da çalışır: “apple CF”, “bitcoin BT”.", cmd_GP: "Fiyat grafiği", cmd_N: "Haberler ve fiyata etkisi",
    cmd_BT: "Strateji testi", cmd_CF: "SEC bildirimleri (ABD hisseleri)", cmd_HP: "Son 30 gün tablo olarak",
    cmd_DES: "Genel bakış", cmd_HELP: "Bu sayfa", pro_bt_t: "Strateji testi",
    pro_bt_d: "Bir kuralı (ortalama kesişimi, RSI, kırılım, MACD, Bollinger) 10 yıla kadar günlük fiyat üzerinde al-tut ile kıyasla. Komisyon, ertesi gün işlem ve ayrı tutulan görülmemiş bir test dönemi hesaba dahil. Her varlık sayfasından ya da BT komutuyla açılır.", pro_adv_t: "Advanced mod", pro_adv_d: "Herhangi bir grafiğin üstündeki Simple/Advanced anahtarını çevir. Çizim araçları (trend çizgisi, ışın, yatay ve dikey çizgi, kanal, dikdörtgen, Fibonacci, metin, ölçüm), 17 ek indikatör ve TradingView sekmesi açılır. Çizimler bu cihazda her varlık için ayrı kaydedilir.",
    pro_chart_t: "Grafik kontrolleri", pro_chart_d: "Mum ve çizgi arasında geç, 15dk ile 1H arası mum seç, düğmelerle ya da fare tekerleğiyle yakınlaştır, sürükleyerek kaydır. Telefonda kilit grafiği sabitler; parmağını gezdirerek açılış, en yüksek, en düşük, kapanış ve hacmi okursun.", pro_cmp_t: "Karşılaştır",
    pro_cmp_d: "Her grafiğin altında ikinci bir varlık ara: iki çizgi de %0'dan başlar, fiyatları ne olursa olsun performansları kıyaslanır.", pro_sec_t: "SEC bildirimleri", pro_sec_d: "ABD hisse sayfalarında: yıllık (10-K) ve çeyreklik (10-Q) raporlar, önemli olaylar (8-K), ortaklık ve genel kurul bildirimleri; doğrudan SEC EDGAR'dan.",
    pro_read_t: "Sinyali okumak", pro_read_d: "Long / Short / Wait modelin kararıdır. Teknik, Haber ve Birleşik skorlar mevcut eğilimi anlatır ve karara ters düşebilir. “Eğilim” kanıtın bir yönü gösterdiği ama böyle bir sinyalin geçmiş testlerde tutmadığı anlamına gelir. Her vadenin kendi geçmiş testi vardır.", pro_scr_t: "Sinyal tarayıcı",
    pro_scr_d: "Analiz edilen tüm varlıklar tek listede. Piyasaya, vadeye ve sinyale göre süz; güce ya da değişime göre sırala.", pro_track_t: "Sinyal sicili", pro_track_d: "Modelin canlı sinyallerinin vade vade gerçekte nasıl sonuçlandığı. Bir sinyale güvenmeden önce buraya bak.",
    pro_funds_t: "Fonlar ve ETF'ler", pro_funds_d: "1.400'ü aşkın Türk fonunun hepsi getiri, risk ve kategori filtreleriyle; bilinen ABD yatırım fonları; ABD ve Avrupa (UCITS) ETF'leri. Menüden açılır.", pro_watch_t: "İzleme listesi ve fiyat alarmı",
    pro_watch_d: "Bir varlığı yıldızlayınca ana sayfaya sabitlenir. İzleme listesindeki zil fiyat alarmı kurar; site açıkken fiyat hedefe gelince tarayıcı bildirimi alırsın.", pro_pf_t: "Portföy ve cüzdan", pro_pf_d: "Miktar ve maliyetle pozisyon ekleyip değerini ve kâr/zararını takip et. Herkese açık bir cüzdan adresi de bağlayabilirsin (yalnızca okuma). Gizli kelimelerini (seed) ya da özel anahtarını asla paylaşma.",
    pro_cal_t: "Ekonomik takvim", pro_cal_d: "Fed, ECB ve TCMB faiz kararları ile önemli ABD verileri, senin saat diliminde.", pro_rs_t: "Araştırma",
    pro_rs_d: "Sitenin kendi verisinin piyasaların nasıl hareket ettiği hakkında söyledikleri: hangi indikatörler tuttu, haberler fiyatı nasıl etkiliyor.", pro_set_t: "Ayarlar ve hesap", pro_set_d: "Dişli simgesinden gösterim para birimini (tüm fiyatlar çevrilir), dili ve temayı ayarla. Siteyi uygulama olarak yükleyebilirsin. Hesap açarsan izleme listen ve portföyün cihazlar arasında seninle gelir.",
    bt2_title: "Strateji testi", bt2_rule: "Kural", bt2_r_sma: "Hareketli ortalama kesişimi",
    bt2_r_trend: "Fiyat ortalamasının üstünde", bt2_r_rsi: "RSI: düşükte al, yüksekte sat", bt2_r_breakout: "Kırılım (Donchian)",
    bt2_r_macd: "MACD kesişimi", bt2_r_bb: "Bollinger dönüşü", bt2_d_sma: "Hızlı hareketli ortalama yavaş olanın üstündeyken piyasada kalır.",
    bt2_d_trend: "Fiyat hareketli ortalamasının üstündeyken piyasada kalır.", bt2_d_rsi: "RSI alt seviyenin altına inince alır, üst seviyenin üstüne çıkınca satar.", bt2_d_breakout: "Kapanış giriş penceresinin en yükseğini kırınca alır, çıkış penceresinin en düşüğünü kırınca satar.",
    bt2_d_macd: "MACD çizgisi (12, 26) sinyal çizgisinin (9) üstündeyken piyasada kalır.", bt2_d_bb: "Kapanış alt Bollinger bandının altına inince alır, orta bandın üstüne dönünce satar.", bt2_p_fast: "Hızlı ortalama (gün)",
    bt2_p_slow: "Yavaş ortalama (gün)", bt2_p_n: "Gün", bt2_p_rsi_n: "RSI günü",
    bt2_p_lo: "Bunun altında al", bt2_p_hi: "Bunun üstünde sat", bt2_p_entry: "Giriş penceresi (gün)",
    bt2_p_exit: "Çıkış penceresi (gün)", bt2_p_k: "Bant genişliği (std. sapma)", bt2_cost: "İşlem başına komisyon + kayma (%)",
    bt2_oos: "Test dönemi", bt2_oos_v: "son %{n}", bt2_oos_none: "yok",
    bt2_train: "Eğitim dönemi", bt2_test: "Test dönemi", bt2_all: "Tüm dönem",
    bt2_strat: "Strateji", bt2_bh: "Al-tut", bt2_m_ret: "Toplam getiri",
    bt2_m_cagr: "Yıllık", bt2_m_dd: "En büyük düşüş", bt2_m_sharpe: "Sharpe oranı",
    bt2_m_trades: "İşlem", bt2_m_win: "Kârlı işlem", bt2_m_exp: "Piyasada kalma",
    bt2_eq: "100 birimin büyümesi (log ölçek)", bt2_trades: "Son işlemler", bt2_in: "Alış",
    bt2_out: "Satış", bt2_open: "hâlâ açık", bt2_verdict_beat: "Test döneminde strateji al-tut'u {d} puan geçti.",
    bt2_verdict_lag: "Test döneminde strateji al-tut'un {d} puan gerisinde kaldı.", bt2_few: "Test döneminde 10'dan az işlem var: sonuç çıkarmak için çok az.", bt2_range: "Veri: {from} – {to}, {n} günlük fiyat.",
    bt2_method: "Nasıl çalışır: sinyal günün kapanışında oluşur, işlem ertesi günün açılışında yapılır (fonlarda bir sonraki fiyatta). Komisyon ve kayma her alımda ve her satışta düşülür. Yalnızca alım yönlü, kaldıraçsız; piyasa dışında nakitte kalınır. Fiyatlar temettü ve bölünmelere göre düzeltilmiştir. En çok test dönemine güven: ayarları ona bakarak değiştirirsen artık görülmemiş sayılmaz. Geçmiş sonuçlar gelecekteki getirileri garanti etmez. Yatırım tavsiyesi değildir.", bt2_fail: "Bu varlığın fiyat geçmişi yüklenemedi.", bt2_short: "Test için yeterli geçmiş yok (en az 250 gün gerekir).",
    bt2_open_btn: "Strateji testini aç", bt2_card: "Bir alım-satım kuralını bu varlığın fiyat geçmişinde al-tut ile kıyasla; komisyon ve ayrı bir test dönemiyle.", sec_title: "SEC bildirimleri",
    sec_all: "Tümü", sec_fin: "Raporlar", sec_ev: "Olaylar",
    sec_oth: "Diğer", sec_none: "Bildirim bulunamadı.", sec_fail: "SEC EDGAR'dan bildirimler yüklenemedi.",
    sec_more: "Daha fazla göster", sec_src: "Kaynak: SEC EDGAR. Bağlantılar orijinal belgeyi sec.gov'da açar.", sec_period: "dönem {d}",
    sec_f_10K: "Yıllık rapor", sec_f_10Q: "Çeyreklik rapor", sec_f_8K: "Önemli olay",
    sec_f_20F: "Yıllık rapor (yabancı şirket)", sec_f_6K: "Ara rapor (yabancı şirket)", sec_f_40F: "Yıllık rapor (Kanada şirketi)",
    sec_f_S1: "Halka arz kaydı", sec_f_S3: "Raf kaydı (ihraç)", sec_f_S4: "Birleşme kaydı",
    sec_f_F1: "Halka arz kaydı (yabancı şirket)", sec_f_DEF14A: "Genel kurul bildirimi", sec_f_SC13D: "%5 üstü pay (aktif)",
    sec_f_SC13G: "%5 üstü pay (pasif)", sec_f_13FHR: "Kurumsal portföy", sec_f_424B: "İzahname",
    sec_f_amend: "düzeltilmiş",
  },
  es: {
    pro_tab: "Consejos pro", pro_title: "Consejos pro", pro_intro: "Todo lo que el sitio puede hacer más allá de lo básico, con una guía breve para cada cosa. Toca “Probar” para ir directamente.",
    pro_try: "Probar", pro_note: "Nada en este sitio es asesoramiento de inversión.", pro_cmd_t: "Línea de comandos",
    pro_cmd_d: "Escribe un símbolo o un nombre y un comando en el buscador y pulsa Enter. También funciona con nombres: “apple CF”, “bitcoin BT”.", cmd_GP: "Gráfico de precio", cmd_N: "Noticias y cómo movieron el precio",
    cmd_BT: "Prueba de estrategia", cmd_CF: "Documentos de la SEC (acciones de EE. UU.)", cmd_HP: "Últimos 30 días en tabla",
    cmd_DES: "Resumen", cmd_HELP: "Esta página", pro_bt_t: "Prueba de estrategia",
    pro_bt_d: "Prueba una regla (cruce de medias, RSI, ruptura, MACD, Bollinger) con hasta 10 años de precios diarios frente a comprar y mantener. Incluye comisiones, ejecución al día siguiente y un periodo de prueba separado y no visto. Se abre desde cualquier activo o con el comando BT.", pro_adv_t: "Modo avanzado", pro_adv_d: "Activa el interruptor Simple/Advanced encima de cualquier gráfico. Tendrás herramientas de dibujo (tendencia, rayo, líneas horizontales y verticales, canal, rectángulo, Fibonacci, texto, medición), 17 indicadores extra y una pestaña de TradingView. Los dibujos se guardan por activo en este dispositivo.",
    pro_chart_t: "Controles del gráfico", pro_chart_d: "Cambia entre velas y línea, elige velas de 15m a 1S, acerca con los botones o la rueda del ratón y arrastra para desplazarte. En el móvil, el candado fija el gráfico para que deslices el dedo y leas apertura, máximo, mínimo, cierre y volumen.", pro_cmp_t: "Comparar",
    pro_cmp_d: "Bajo cada gráfico, busca un segundo activo: ambas líneas empiezan en 0 %, así el rendimiento es comparable sea cual sea el precio.", pro_sec_t: "Documentos de la SEC", pro_sec_d: "En las acciones de EE. UU.: informes anuales (10-K) y trimestrales (10-Q), hechos relevantes (8-K), participaciones y juntas, directamente de SEC EDGAR.",
    pro_read_t: "Cómo leer la señal", pro_read_d: "Long / Short / Wait es la decisión del modelo. Técnico, Noticias y Combinado describen la tendencia actual y pueden contradecirla. “Inclinación” significa que la evidencia apunta en un sentido, pero esa señal no se sostuvo en pruebas pasadas. Cada horizonte muestra su propia prueba histórica.", pro_scr_t: "Escáner de señales",
    pro_scr_d: "Todos los activos analizados en una lista. Filtra por mercado, horizonte y señal; ordena por fuerza o variación.", pro_track_t: "Historial de señales", pro_track_d: "Cómo resultaron de verdad las señales en vivo del modelo, horizonte por horizonte. Revísalo antes de fiarte de una señal.",
    pro_funds_t: "Fondos y ETF", pro_funds_d: "Los más de 1.400 fondos turcos con filtros de rentabilidad, riesgo y categoría, fondos de inversión conocidos de EE. UU. y ETF de EE. UU. y Europa (UCITS). Se abren desde el menú.", pro_watch_t: "Lista de seguimiento y alertas",
    pro_watch_d: "Marca con estrella cualquier activo para fijarlo en la página de inicio. En la lista, la campana crea una alerta de precio; recibes una notificación del navegador cuando se alcanza con el sitio abierto.", pro_pf_t: "Cartera y monedero", pro_pf_d: "Añade posiciones con cantidad y coste para seguir su valor y ganancia o pérdida. También puedes vincular una dirección de monedero pública (solo lectura). Nunca compartas tu frase semilla ni tu clave privada.",
    pro_cal_t: "Calendario económico", pro_cal_d: "Decisiones de tipos de la Fed, el BCE y el TCMB y datos clave de EE. UU., en tu zona horaria.", pro_rs_t: "Investigación",
    pro_rs_d: "Lo que dicen los propios datos del sitio sobre cómo se mueven los mercados: qué indicadores funcionaron y cómo mueven las noticias los precios.", pro_set_t: "Ajustes y cuenta", pro_set_d: "El engranaje fija la moneda (todos los precios se convierten), el idioma y el tema. Puedes instalar el sitio como app. Una cuenta guarda tu lista y tu cartera entre dispositivos.",
    bt2_title: "Prueba de estrategia", bt2_rule: "Regla", bt2_r_sma: "Cruce de medias móviles",
    bt2_r_trend: "Precio sobre su media", bt2_r_rsi: "RSI: comprar bajo, vender alto", bt2_r_breakout: "Ruptura (Donchian)",
    bt2_r_macd: "Cruce del MACD", bt2_r_bb: "Rebote de Bollinger", bt2_d_sma: "En el mercado mientras la media rápida está por encima de la lenta.",
    bt2_d_trend: "En el mercado mientras el precio está por encima de su media móvil.", bt2_d_rsi: "Compra cuando el RSI cae bajo el nivel inferior y vende cuando supera el superior.", bt2_d_breakout: "Compra cuando el cierre supera el máximo de la ventana de entrada y vende cuando rompe el mínimo de la ventana de salida.",
    bt2_d_macd: "En el mercado mientras la línea MACD (12, 26) está por encima de su señal (9).", bt2_d_bb: "Compra cuando el cierre cae bajo la banda inferior de Bollinger y vende cuando vuelve sobre la banda media.", bt2_p_fast: "Media rápida (días)",
    bt2_p_slow: "Media lenta (días)", bt2_p_n: "Días", bt2_p_rsi_n: "Días del RSI",
    bt2_p_lo: "Comprar por debajo de", bt2_p_hi: "Vender por encima de", bt2_p_entry: "Ventana de entrada (días)",
    bt2_p_exit: "Ventana de salida (días)", bt2_p_k: "Ancho de banda (desv. est.)", bt2_cost: "Comisión + deslizamiento por operación (%)",
    bt2_oos: "Periodo de prueba", bt2_oos_v: "último {n} %", bt2_oos_none: "ninguno",
    bt2_train: "Periodo de entrenamiento", bt2_test: "Periodo de prueba", bt2_all: "Todo el periodo",
    bt2_strat: "Estrategia", bt2_bh: "Comprar y mantener", bt2_m_ret: "Rentabilidad total",
    bt2_m_cagr: "Anual", bt2_m_dd: "Caída máxima", bt2_m_sharpe: "Ratio de Sharpe",
    bt2_m_trades: "Operaciones", bt2_m_win: "Operaciones ganadoras", bt2_m_exp: "Tiempo en el mercado",
    bt2_eq: "Crecimiento de 100 (escala log)", bt2_trades: "Últimas operaciones", bt2_in: "Compra",
    bt2_out: "Venta", bt2_open: "aún abierta", bt2_verdict_beat: "En el periodo de prueba la estrategia superó a comprar y mantener por {d} puntos porcentuales.",
    bt2_verdict_lag: "En el periodo de prueba la estrategia quedó {d} puntos porcentuales por detrás de comprar y mantener.", bt2_few: "Menos de 10 operaciones en el periodo de prueba: demasiado pocas para sacar conclusiones.", bt2_range: "Datos: {from} – {to}, {n} precios diarios.",
    bt2_method: "Cómo funciona: la señal se forma al cierre del día y la operación se ejecuta en la apertura del día siguiente (fondos: el siguiente precio). La comisión y el deslizamiento se cobran en cada compra y cada venta. Solo largo, sin apalancamiento; fuera del mercado significa liquidez. Precios ajustados por dividendos y splits. Fíate sobre todo del periodo de prueba: si ajustas la configuración mirándolo, deja de ser no visto. Los resultados pasados no garantizan rentabilidades futuras. No es asesoramiento de inversión.", bt2_fail: "No se pudo cargar el historial de precios de este activo.", bt2_short: "No hay historial suficiente para una prueba (se necesitan al menos 250 días).",
    bt2_open_btn: "Abrir prueba de estrategia", bt2_card: "Prueba una regla de trading con el historial de este activo frente a comprar y mantener, con comisiones y un periodo de prueba separado.", sec_title: "Documentos de la SEC",
    sec_all: "Todos", sec_fin: "Informes", sec_ev: "Hechos",
    sec_oth: "Otros", sec_none: "No se encontraron documentos.", sec_fail: "No se pudieron cargar los documentos de SEC EDGAR.",
    sec_more: "Mostrar más", sec_src: "Fuente: SEC EDGAR. Los enlaces abren el documento original en sec.gov.", sec_period: "periodo {d}",
    sec_f_10K: "Informe anual", sec_f_10Q: "Informe trimestral", sec_f_8K: "Hecho relevante",
    sec_f_20F: "Informe anual (empresa extranjera)", sec_f_6K: "Informe intermedio (empresa extranjera)", sec_f_40F: "Informe anual (empresa canadiense)",
    sec_f_S1: "Registro de salida a bolsa", sec_f_S3: "Registro de emisión", sec_f_S4: "Registro de fusión",
    sec_f_F1: "Registro de salida a bolsa (extranjera)", sec_f_DEF14A: "Convocatoria de junta", sec_f_SC13D: "Participación > 5 % (activa)",
    sec_f_SC13G: "Participación > 5 % (pasiva)", sec_f_13FHR: "Carteras institucionales", sec_f_424B: "Folleto",
    sec_f_amend: "modificado",
  },
  de: {
    pro_tab: "Profi-Tipps", pro_title: "Profi-Tipps", pro_intro: "Alles, was die Seite über die Grundlagen hinaus kann, jeweils mit kurzer Anleitung. Tippe auf „Ausprobieren“, um direkt loszulegen.",
    pro_try: "Ausprobieren", pro_note: "Nichts auf dieser Seite ist eine Anlageberatung.", pro_cmd_t: "Befehlszeile",
    pro_cmd_d: "Gib ein Symbol oder einen Namen und einen Befehl ins Suchfeld ein und drücke Enter. Namen gehen auch: „apple CF“, „bitcoin BT“.", cmd_GP: "Kurschart", cmd_N: "Nachrichten und ihre Wirkung auf den Kurs",
    cmd_BT: "Strategietest", cmd_CF: "SEC-Meldungen (US-Aktien)", cmd_HP: "Letzte 30 Tage als Tabelle",
    cmd_DES: "Überblick", cmd_HELP: "Diese Seite", pro_bt_t: "Strategietest",
    pro_bt_d: "Teste eine Regel (Durchschnitts-Kreuzung, RSI, Ausbruch, MACD, Bollinger) mit bis zu 10 Jahren Tageskursen gegen Kaufen und Halten. Gebühren, Ausführung am Folgetag und ein separater, ungesehener Testzeitraum sind eingebaut. Öffnen über jede Wertseite oder mit dem Befehl BT.", pro_adv_t: "Erweiterter Modus", pro_adv_d: "Stelle den Schalter Simple/Advanced über einem Chart um. Du bekommst Zeichenwerkzeuge (Trendlinie, Strahl, horizontale und vertikale Linie, Kanal, Rechteck, Fibonacci, Text, Messen), 17 zusätzliche Indikatoren und einen TradingView-Tab. Zeichnungen werden pro Wert auf diesem Gerät gespeichert.",
    pro_chart_t: "Chart-Steuerung", pro_chart_d: "Wechsle zwischen Kerzen und Linie, wähle Kerzen von 15m bis 1W, zoome mit den Tasten oder dem Mausrad und ziehe zum Verschieben. Auf dem Handy hält das Schloss den Chart fest, damit du mit dem Finger Eröffnung, Hoch, Tief, Schluss und Volumen ablesen kannst.", pro_cmp_t: "Vergleichen",
    pro_cmp_d: "Suche unter jedem Chart einen zweiten Wert: Beide Linien starten bei 0 %, so ist die Wertentwicklung unabhängig vom Preis vergleichbar.", pro_sec_t: "SEC-Meldungen", pro_sec_d: "Auf Seiten von US-Aktien: Jahres- (10-K) und Quartalsberichte (10-Q), wichtige Ereignisse (8-K), Beteiligungs- und Hauptversammlungsmeldungen, direkt aus SEC EDGAR.",
    pro_read_t: "Das Signal lesen", pro_read_d: "Long / Short / Wait ist die Entscheidung des Modells. Technik, Nachrichten und Kombiniert beschreiben den aktuellen Trend und können ihr widersprechen. „Tendenz“ heißt, die Hinweise zeigen in eine Richtung, aber ein solches Signal hat sich in früheren Tests nicht bewährt. Jeder Horizont zeigt seinen eigenen Backtest.", pro_scr_t: "Signal-Scanner",
    pro_scr_d: "Alle analysierten Werte in einer Liste. Nach Markt, Horizont und Signal filtern; nach Stärke oder Veränderung sortieren.", pro_track_t: "Signal-Bilanz", pro_track_d: "Wie die Live-Signale des Modells tatsächlich ausgingen, Horizont für Horizont. Prüfe sie, bevor du einem Signal vertraust.",
    pro_funds_t: "Fonds und ETFs", pro_funds_d: "Alle über 1.400 türkischen Fonds mit Rendite-, Risiko- und Kategoriefiltern, bekannte US-Investmentfonds sowie US- und europäische (UCITS) ETFs. Im Menü zu finden.", pro_watch_t: "Merkliste und Kursalarme",
    pro_watch_d: "Markiere einen Wert mit dem Stern, um ihn auf der Startseite anzuheften. In der Merkliste setzt die Glocke einen Kursalarm; bei offener Seite bekommst du eine Browser-Benachrichtigung, wenn der Kurs erreicht ist.", pro_pf_t: "Portfolio und Wallet", pro_pf_d: "Füge Positionen mit Menge und Einstand hinzu, um Wert und Gewinn oder Verlust zu verfolgen. Du kannst auch eine öffentliche Wallet-Adresse verknüpfen (nur lesen). Gib niemals deine Seed-Phrase oder deinen privaten Schlüssel weiter.",
    pro_cal_t: "Wirtschaftskalender", pro_cal_d: "Zinsentscheide von Fed, EZB und TCMB sowie wichtige US-Daten, in deiner Zeitzone.", pro_rs_t: "Forschung",
    pro_rs_d: "Was die eigenen Daten der Seite darüber sagen, wie sich Märkte bewegen: welche Indikatoren sich bewährt haben und wie Nachrichten Kurse bewegen.", pro_set_t: "Einstellungen und Konto", pro_set_d: "Über das Zahnrad stellst du Anzeigewährung (alle Preise werden umgerechnet), Sprache und Design ein. Du kannst die Seite als App installieren. Ein Konto nimmt Merkliste und Portfolio auf alle Geräte mit.",
    bt2_title: "Strategietest", bt2_rule: "Regel", bt2_r_sma: "Gleitende Durchschnitte kreuzen",
    bt2_r_trend: "Kurs über seinem Durchschnitt", bt2_r_rsi: "RSI: tief kaufen, hoch verkaufen", bt2_r_breakout: "Ausbruch (Donchian)",
    bt2_r_macd: "MACD-Kreuzung", bt2_r_bb: "Bollinger-Rückkehr", bt2_d_sma: "Im Markt, solange der schnelle gleitende Durchschnitt über dem langsamen liegt.",
    bt2_d_trend: "Im Markt, solange der Kurs über seinem gleitenden Durchschnitt liegt.", bt2_d_rsi: "Kauft, wenn der RSI unter die untere Schwelle fällt, und verkauft, wenn er über die obere steigt.", bt2_d_breakout: "Kauft, wenn der Schlusskurs das Hoch des Einstiegsfensters überschreitet, und verkauft, wenn er das Tief des Ausstiegsfensters unterschreitet.",
    bt2_d_macd: "Im Markt, solange die MACD-Linie (12, 26) über ihrer Signallinie (9) liegt.", bt2_d_bb: "Kauft, wenn der Schlusskurs unter das untere Bollinger-Band fällt, und verkauft, wenn er wieder über dem mittleren Band liegt.", bt2_p_fast: "Schneller Durchschnitt (Tage)",
    bt2_p_slow: "Langsamer Durchschnitt (Tage)", bt2_p_n: "Tage", bt2_p_rsi_n: "RSI-Tage",
    bt2_p_lo: "Kaufen unter", bt2_p_hi: "Verkaufen über", bt2_p_entry: "Einstiegsfenster (Tage)",
    bt2_p_exit: "Ausstiegsfenster (Tage)", bt2_p_k: "Bandbreite (Std.-Abw.)", bt2_cost: "Gebühr + Slippage pro Trade (%)",
    bt2_oos: "Testzeitraum", bt2_oos_v: "letzte {n} %", bt2_oos_none: "keiner",
    bt2_train: "Trainingszeitraum", bt2_test: "Testzeitraum", bt2_all: "Gesamter Zeitraum",
    bt2_strat: "Strategie", bt2_bh: "Kaufen & Halten", bt2_m_ret: "Gesamtrendite",
    bt2_m_cagr: "Pro Jahr", bt2_m_dd: "Max. Rückgang", bt2_m_sharpe: "Sharpe-Ratio",
    bt2_m_trades: "Trades", bt2_m_win: "Gewinn-Trades", bt2_m_exp: "Zeit im Markt",
    bt2_eq: "Wachstum von 100 (log. Skala)", bt2_trades: "Letzte Trades", bt2_in: "Gekauft",
    bt2_out: "Verkauft", bt2_open: "noch offen", bt2_verdict_beat: "Im Testzeitraum schlug die Strategie Kaufen & Halten um {d} Prozentpunkte.",
    bt2_verdict_lag: "Im Testzeitraum lag die Strategie {d} Prozentpunkte hinter Kaufen & Halten.", bt2_few: "Weniger als 10 Trades im Testzeitraum: zu wenige für eine Schlussfolgerung.", bt2_range: "Daten: {from} – {to}, {n} Tageskurse.",
    bt2_method: "So funktioniert es: Das Signal entsteht zum Tagesschluss, ausgeführt wird zur Eröffnung des Folgetags (Fonds: zum nächsten Preis). Gebühr und Slippage fallen bei jedem Kauf und Verkauf an. Nur long, ohne Hebel; außerhalb des Markts heißt Cash. Kurse sind um Dividenden und Splits bereinigt. Vertraue vor allem dem Testzeitraum: Wenn du die Einstellungen mit Blick darauf anpasst, ist er nicht mehr ungesehen. Vergangene Ergebnisse garantieren keine künftigen Renditen. Keine Anlageberatung.", bt2_fail: "Die Kurshistorie dieses Werts konnte nicht geladen werden.", bt2_short: "Zu wenig Historie für einen Test (mindestens 250 Tage nötig).",
    bt2_open_btn: "Strategietest öffnen", bt2_card: "Teste eine Handelsregel mit der Kurshistorie dieses Werts gegen Kaufen & Halten, mit Gebühren und separatem Testzeitraum.", sec_title: "SEC-Meldungen",
    sec_all: "Alle", sec_fin: "Berichte", sec_ev: "Ereignisse",
    sec_oth: "Sonstige", sec_none: "Keine Meldungen gefunden.", sec_fail: "Meldungen von SEC EDGAR konnten nicht geladen werden.",
    sec_more: "Mehr anzeigen", sec_src: "Quelle: SEC EDGAR. Links öffnen das Originaldokument auf sec.gov.", sec_period: "Zeitraum {d}",
    sec_f_10K: "Jahresbericht", sec_f_10Q: "Quartalsbericht", sec_f_8K: "Wichtiges Ereignis",
    sec_f_20F: "Jahresbericht (ausländisches Unternehmen)", sec_f_6K: "Zwischenbericht (ausländisches Unternehmen)", sec_f_40F: "Jahresbericht (kanadisches Unternehmen)",
    sec_f_S1: "Börsengang-Registrierung", sec_f_S3: "Emissions-Registrierung", sec_f_S4: "Fusions-Registrierung",
    sec_f_F1: "Börsengang-Registrierung (ausländisch)", sec_f_DEF14A: "Hauptversammlungs-Unterlagen", sec_f_SC13D: "Beteiligung über 5 % (aktiv)",
    sec_f_SC13G: "Beteiligung über 5 % (passiv)", sec_f_13FHR: "Institutionelle Bestände", sec_f_424B: "Prospekt",
    sec_f_amend: "geändert",
  },
  fr: {
    pro_tab: "Astuces pro", pro_title: "Astuces pro", pro_intro: "Tout ce que le site sait faire au-delà de l'essentiel, avec un court mode d'emploi pour chaque fonction. Touchez « Essayer » pour y aller directement.",
    pro_try: "Essayer", pro_note: "Rien sur ce site n'est un conseil en investissement.", pro_cmd_t: "Ligne de commande",
    pro_cmd_d: "Tapez un symbole ou un nom et une commande dans la recherche, puis Entrée. Les noms marchent aussi : « apple CF », « bitcoin BT ».", cmd_GP: "Graphique du prix", cmd_N: "Actualités et effet sur le prix",
    cmd_BT: "Test de stratégie", cmd_CF: "Documents SEC (actions US)", cmd_HP: "30 derniers jours en tableau",
    cmd_DES: "Vue d'ensemble", cmd_HELP: "Cette page", pro_bt_t: "Test de stratégie",
    pro_bt_d: "Testez une règle (croisement de moyennes, RSI, cassure, MACD, Bollinger) sur jusqu'à 10 ans de cours quotidiens face à l'achat-conservation. Frais, exécution le lendemain et période de test séparée et non vue sont inclus. Ouvrez-le depuis une page d'actif ou avec la commande BT.", pro_adv_t: "Mode avancé", pro_adv_d: "Basculez l'interrupteur Simple/Advanced au-dessus d'un graphique. Vous obtenez des outils de dessin (tendance, rayon, lignes horizontale et verticale, canal, rectangle, Fibonacci, texte, mesure), 17 indicateurs supplémentaires et un onglet TradingView. Les dessins sont enregistrés par actif sur cet appareil.",
    pro_chart_t: "Commandes du graphique", pro_chart_d: "Passez des bougies à la ligne, choisissez des bougies de 15m à 1S, zoomez avec les boutons ou la molette et faites glisser pour défiler. Sur téléphone, le cadenas fige le graphique pour lire ouverture, plus haut, plus bas, clôture et volume du doigt.", pro_cmp_t: "Comparer",
    pro_cmp_d: "Sous chaque graphique, cherchez un second actif : les deux courbes partent de 0 %, la performance est comparable quel que soit le prix.", pro_sec_t: "Documents SEC", pro_sec_d: "Sur les pages d'actions US : rapports annuels (10-K) et trimestriels (10-Q), événements importants (8-K), participations et assemblées, directement depuis SEC EDGAR.",
    pro_read_t: "Lire le signal", pro_read_d: "Long / Short / Wait est la décision du modèle. Technique, Actualités et Combiné décrivent la tendance actuelle et peuvent la contredire. « Penchant » signifie que les indices vont dans un sens mais qu'un tel signal n'a pas tenu lors des tests passés. Chaque horizon montre son propre backtest.", pro_scr_t: "Scanner de signaux",
    pro_scr_d: "Tous les actifs analysés dans une liste. Filtrez par marché, horizon et signal ; triez par force ou variation.", pro_track_t: "Bilan des signaux", pro_track_d: "Ce qu'ont réellement donné les signaux en direct du modèle, horizon par horizon. À vérifier avant de se fier à un signal.",
    pro_funds_t: "Fonds et ETF", pro_funds_d: "Plus de 1 400 fonds turcs avec filtres de rendement, risque et catégorie, des fonds américains connus et des ETF américains et européens (UCITS). Accès depuis le menu.", pro_watch_t: "Liste de suivi et alertes",
    pro_watch_d: "Ajoutez une étoile à un actif pour l'épingler à l'accueil. Dans la liste, la cloche crée une alerte de prix ; vous recevez une notification du navigateur quand le prix est atteint, site ouvert.", pro_pf_t: "Portefeuille et wallet", pro_pf_d: "Ajoutez des positions avec quantité et coût pour suivre valeur et plus-value ou moins-value. Vous pouvez aussi lier une adresse de wallet publique (lecture seule). Ne partagez jamais votre phrase de récupération ni votre clé privée.",
    pro_cal_t: "Calendrier économique", pro_cal_d: "Décisions de taux de la Fed, de la BCE et de la TCMB et données US clés, dans votre fuseau horaire.", pro_rs_t: "Recherche",
    pro_rs_d: "Ce que disent les données du site sur la façon dont bougent les marchés : quels indicateurs ont tenu et comment les actualités font bouger les prix.", pro_set_t: "Réglages et compte", pro_set_d: "La roue dentée règle la devise d'affichage (tous les prix sont convertis), la langue et le thème. Le site s'installe comme une app. Un compte garde votre liste et votre portefeuille sur tous vos appareils.",
    bt2_title: "Test de stratégie", bt2_rule: "Règle", bt2_r_sma: "Croisement de moyennes mobiles",
    bt2_r_trend: "Prix au-dessus de sa moyenne", bt2_r_rsi: "RSI : acheter bas, vendre haut", bt2_r_breakout: "Cassure (Donchian)",
    bt2_r_macd: "Croisement du MACD", bt2_r_bb: "Rebond de Bollinger", bt2_d_sma: "Investi tant que la moyenne mobile rapide est au-dessus de la lente.",
    bt2_d_trend: "Investi tant que le prix est au-dessus de sa moyenne mobile.", bt2_d_rsi: "Achète quand le RSI passe sous le seuil bas, vend quand il dépasse le seuil haut.", bt2_d_breakout: "Achète quand la clôture dépasse le plus haut de la fenêtre d'entrée, vend quand elle casse le plus bas de la fenêtre de sortie.",
    bt2_d_macd: "Investi tant que la ligne MACD (12, 26) est au-dessus de sa ligne de signal (9).", bt2_d_bb: "Achète quand la clôture passe sous la bande de Bollinger basse, vend quand elle repasse au-dessus de la bande médiane.", bt2_p_fast: "Moyenne rapide (jours)",
    bt2_p_slow: "Moyenne lente (jours)", bt2_p_n: "Jours", bt2_p_rsi_n: "Jours du RSI",
    bt2_p_lo: "Acheter sous", bt2_p_hi: "Vendre au-dessus de", bt2_p_entry: "Fenêtre d'entrée (jours)",
    bt2_p_exit: "Fenêtre de sortie (jours)", bt2_p_k: "Largeur de bande (écart-type)", bt2_cost: "Frais + glissement par transaction (%)",
    bt2_oos: "Période de test", bt2_oos_v: "derniers {n} %", bt2_oos_none: "aucune",
    bt2_train: "Période d'entraînement", bt2_test: "Période de test", bt2_all: "Toute la période",
    bt2_strat: "Stratégie", bt2_bh: "Achat-conservation", bt2_m_ret: "Rendement total",
    bt2_m_cagr: "Par an", bt2_m_dd: "Baisse maximale", bt2_m_sharpe: "Ratio de Sharpe",
    bt2_m_trades: "Transactions", bt2_m_win: "Transactions gagnantes", bt2_m_exp: "Temps investi",
    bt2_eq: "Croissance de 100 (échelle log)", bt2_trades: "Dernières transactions", bt2_in: "Achat",
    bt2_out: "Vente", bt2_open: "encore ouverte", bt2_verdict_beat: "Sur la période de test, la stratégie a battu l'achat-conservation de {d} points de pourcentage.",
    bt2_verdict_lag: "Sur la période de test, la stratégie est restée {d} points de pourcentage derrière l'achat-conservation.", bt2_few: "Moins de 10 transactions sur la période de test : trop peu pour conclure.", bt2_range: "Données : {from} – {to}, {n} cours quotidiens.",
    bt2_method: "Fonctionnement : le signal se forme à la clôture du jour et la transaction est exécutée à l'ouverture du lendemain (fonds : au prix suivant). Frais et glissement sont prélevés à chaque achat et chaque vente. Uniquement à l'achat, sans levier ; hors marché signifie liquidités. Les prix sont ajustés des dividendes et divisions. Fiez-vous surtout à la période de test : si vous réglez les paramètres en la regardant, elle n'est plus inédite. Les résultats passés ne garantissent pas les rendements futurs. Pas un conseil en investissement.", bt2_fail: "Impossible de charger l'historique des prix de cet actif.", bt2_short: "Historique insuffisant pour un test (au moins 250 jours nécessaires).",
    bt2_open_btn: "Ouvrir le test de stratégie", bt2_card: "Testez une règle de trading sur l'historique de cet actif face à l'achat-conservation, avec frais et période de test séparée.", sec_title: "Documents SEC",
    sec_all: "Tous", sec_fin: "Rapports", sec_ev: "Événements",
    sec_oth: "Autres", sec_none: "Aucun document trouvé.", sec_fail: "Impossible de charger les documents de SEC EDGAR.",
    sec_more: "Afficher plus", sec_src: "Source : SEC EDGAR. Les liens ouvrent le document original sur sec.gov.", sec_period: "période {d}",
    sec_f_10K: "Rapport annuel", sec_f_10Q: "Rapport trimestriel", sec_f_8K: "Événement important",
    sec_f_20F: "Rapport annuel (société étrangère)", sec_f_6K: "Rapport intermédiaire (société étrangère)", sec_f_40F: "Rapport annuel (société canadienne)",
    sec_f_S1: "Enregistrement d'introduction en bourse", sec_f_S3: "Enregistrement d'émission", sec_f_S4: "Enregistrement de fusion",
    sec_f_F1: "Introduction en bourse (société étrangère)", sec_f_DEF14A: "Documents d'assemblée", sec_f_SC13D: "Participation > 5 % (active)",
    sec_f_SC13G: "Participation > 5 % (passive)", sec_f_13FHR: "Portefeuilles institutionnels", sec_f_424B: "Prospectus",
    sec_f_amend: "modifié",
  },
  it: {
    pro_tab: "Consigli pro", pro_title: "Consigli pro", pro_intro: "Tutto ciò che il sito sa fare oltre le basi, con una breve guida per ciascuna funzione. Tocca “Prova” per andare subito.",
    pro_try: "Prova", pro_note: "Niente su questo sito è una consulenza finanziaria.", pro_cmd_t: "Riga di comando",
    pro_cmd_d: "Scrivi un simbolo o un nome e un comando nella ricerca, poi premi Invio. Funziona anche con i nomi: “apple CF”, “bitcoin BT”.", cmd_GP: "Grafico del prezzo", cmd_N: "Notizie e effetto sul prezzo",
    cmd_BT: "Test di strategia", cmd_CF: "Documenti SEC (azioni USA)", cmd_HP: "Ultimi 30 giorni in tabella",
    cmd_DES: "Panoramica", cmd_HELP: "Questa pagina", pro_bt_t: "Test di strategia",
    pro_bt_d: "Prova una regola (incrocio di medie, RSI, breakout, MACD, Bollinger) su fino a 10 anni di prezzi giornalieri contro il buy & hold. Commissioni, esecuzione il giorno dopo e un periodo di test separato e mai visto sono inclusi. Si apre da ogni pagina o con il comando BT.", pro_adv_t: "Modalità avanzata", pro_adv_d: "Usa l'interruttore Simple/Advanced sopra qualsiasi grafico. Ottieni strumenti di disegno (trendline, raggio, linee orizzontali e verticali, canale, rettangolo, Fibonacci, testo, misura), 17 indicatori extra e una scheda TradingView. I disegni sono salvati per strumento su questo dispositivo.",
    pro_chart_t: "Controlli del grafico", pro_chart_d: "Passa tra candele e linea, scegli candele da 15m a 1S, ingrandisci con i pulsanti o la rotella e trascina per scorrere. Sul telefono il lucchetto blocca il grafico così puoi leggere apertura, massimo, minimo, chiusura e volume con il dito.", pro_cmp_t: "Confronta",
    pro_cmp_d: "Sotto ogni grafico cerca un secondo strumento: entrambe le linee partono da 0 %, così il rendimento è confrontabile qualunque sia il prezzo.", pro_sec_t: "Documenti SEC", pro_sec_d: "Nelle pagine delle azioni USA: relazioni annuali (10-K) e trimestrali (10-Q), eventi rilevanti (8-K), partecipazioni e assemblee, direttamente da SEC EDGAR.",
    pro_read_t: "Leggere il segnale", pro_read_d: "Long / Short / Wait è la decisione del modello. Tecnico, Notizie e Combinato descrivono il trend attuale e possono contraddirla. “Propensione” significa che gli indizi puntano in una direzione ma un segnale simile non ha retto nei test passati. Ogni orizzonte mostra il proprio backtest.", pro_scr_t: "Scanner dei segnali",
    pro_scr_d: "Tutti gli strumenti analizzati in un elenco. Filtra per mercato, orizzonte e segnale; ordina per forza o variazione.", pro_track_t: "Storico dei segnali", pro_track_d: "Come sono andati davvero i segnali in tempo reale del modello, orizzonte per orizzonte. Controllalo prima di fidarti di un segnale.",
    pro_funds_t: "Fondi ed ETF", pro_funds_d: "Oltre 1.400 fondi turchi con filtri per rendimento, rischio e categoria, noti fondi comuni USA ed ETF statunitensi ed europei (UCITS). Si aprono dal menu.", pro_watch_t: "Lista di osservazione e avvisi",
    pro_watch_d: "Metti una stella a uno strumento per fissarlo in home. Nella lista, la campanella crea un avviso di prezzo; ricevi una notifica del browser quando il prezzo viene raggiunto, con il sito aperto.", pro_pf_t: "Portafoglio e wallet", pro_pf_d: "Aggiungi posizioni con quantità e costo per seguire valore e utile o perdita. Puoi anche collegare un indirizzo wallet pubblico (sola lettura). Non condividere mai la seed phrase o la chiave privata.",
    pro_cal_t: "Calendario economico", pro_cal_d: "Decisioni sui tassi di Fed, BCE e TCMB e dati USA chiave, nel tuo fuso orario.", pro_rs_t: "Ricerca",
    pro_rs_d: "Cosa dicono i dati del sito su come si muovono i mercati: quali indicatori hanno retto e come le notizie muovono i prezzi.", pro_set_t: "Impostazioni e account", pro_set_d: "L'ingranaggio imposta la valuta (tutti i prezzi vengono convertiti), la lingua e il tema. Puoi installare il sito come app. Un account porta lista e portafoglio su tutti i dispositivi.",
    bt2_title: "Test di strategia", bt2_rule: "Regola", bt2_r_sma: "Incrocio di medie mobili",
    bt2_r_trend: "Prezzo sopra la media", bt2_r_rsi: "RSI: compra basso, vendi alto", bt2_r_breakout: "Breakout (Donchian)",
    bt2_r_macd: "Incrocio MACD", bt2_r_bb: "Rimbalzo di Bollinger", bt2_d_sma: "Investito finché la media mobile veloce è sopra quella lenta.",
    bt2_d_trend: "Investito finché il prezzo è sopra la sua media mobile.", bt2_d_rsi: "Compra quando l'RSI scende sotto la soglia bassa, vende quando sale sopra quella alta.", bt2_d_breakout: "Compra quando la chiusura supera il massimo della finestra di entrata, vende quando rompe il minimo della finestra di uscita.",
    bt2_d_macd: "Investito finché la linea MACD (12, 26) è sopra la linea di segnale (9).", bt2_d_bb: "Compra quando la chiusura scende sotto la banda di Bollinger inferiore, vende quando torna sopra la banda centrale.", bt2_p_fast: "Media veloce (giorni)",
    bt2_p_slow: "Media lenta (giorni)", bt2_p_n: "Giorni", bt2_p_rsi_n: "Giorni RSI",
    bt2_p_lo: "Compra sotto", bt2_p_hi: "Vendi sopra", bt2_p_entry: "Finestra di entrata (giorni)",
    bt2_p_exit: "Finestra di uscita (giorni)", bt2_p_k: "Ampiezza banda (dev. std.)", bt2_cost: "Commissione + slippage per operazione (%)",
    bt2_oos: "Periodo di test", bt2_oos_v: "ultimo {n}%", bt2_oos_none: "nessuno",
    bt2_train: "Periodo di addestramento", bt2_test: "Periodo di test", bt2_all: "Intero periodo",
    bt2_strat: "Strategia", bt2_bh: "Buy & hold", bt2_m_ret: "Rendimento totale",
    bt2_m_cagr: "Annuo", bt2_m_dd: "Calo massimo", bt2_m_sharpe: "Indice di Sharpe",
    bt2_m_trades: "Operazioni", bt2_m_win: "Operazioni in utile", bt2_m_exp: "Tempo investito",
    bt2_eq: "Crescita di 100 (scala log)", bt2_trades: "Ultime operazioni", bt2_in: "Acquisto",
    bt2_out: "Vendita", bt2_open: "ancora aperta", bt2_verdict_beat: "Nel periodo di test la strategia ha battuto il buy & hold di {d} punti percentuali.",
    bt2_verdict_lag: "Nel periodo di test la strategia è rimasta {d} punti percentuali dietro il buy & hold.", bt2_few: "Meno di 10 operazioni nel periodo di test: troppo poche per concludere.", bt2_range: "Dati: {from} – {to}, {n} prezzi giornalieri.",
    bt2_method: "Come funziona: il segnale si forma alla chiusura del giorno e l'operazione viene eseguita all'apertura del giorno dopo (fondi: al prezzo successivo). Commissione e slippage si applicano a ogni acquisto e vendita. Solo long, senza leva; fuori dal mercato significa liquidità. Prezzi rettificati per dividendi e frazionamenti. Fidati soprattutto del periodo di test: se regoli i parametri guardandolo, non è più inedito. I risultati passati non garantiscono rendimenti futuri. Non è una consulenza finanziaria.", bt2_fail: "Impossibile caricare lo storico dei prezzi di questo strumento.", bt2_short: "Storico insufficiente per un test (servono almeno 250 giorni).",
    bt2_open_btn: "Apri test di strategia", bt2_card: "Prova una regola di trading sullo storico di questo strumento contro il buy & hold, con commissioni e un periodo di test separato.", sec_title: "Documenti SEC",
    sec_all: "Tutti", sec_fin: "Relazioni", sec_ev: "Eventi",
    sec_oth: "Altro", sec_none: "Nessun documento trovato.", sec_fail: "Impossibile caricare i documenti da SEC EDGAR.",
    sec_more: "Mostra altri", sec_src: "Fonte: SEC EDGAR. I link aprono il documento originale su sec.gov.", sec_period: "periodo {d}",
    sec_f_10K: "Relazione annuale", sec_f_10Q: "Relazione trimestrale", sec_f_8K: "Evento rilevante",
    sec_f_20F: "Relazione annuale (società estera)", sec_f_6K: "Relazione intermedia (società estera)", sec_f_40F: "Relazione annuale (società canadese)",
    sec_f_S1: "Registrazione IPO", sec_f_S3: "Registrazione di emissione", sec_f_S4: "Registrazione di fusione",
    sec_f_F1: "Registrazione IPO (società estera)", sec_f_DEF14A: "Documenti assembleari", sec_f_SC13D: "Quota oltre il 5% (attiva)",
    sec_f_SC13G: "Quota oltre il 5% (passiva)", sec_f_13FHR: "Portafogli istituzionali", sec_f_424B: "Prospetto",
    sec_f_amend: "modificato",
  },
  zh: {
    pro_tab: "专业技巧", pro_title: "专业技巧", pro_intro: "本站基础功能之外的所有功能，每项都附有简短用法。点“试试”直接进入。",
    pro_try: "试试", pro_note: "本站任何内容都不构成投资建议。", pro_cmd_t: "命令行",
    pro_cmd_d: "在搜索框输入代码或名称再加一个命令，然后按回车。名称也可以：“apple CF”、“bitcoin BT”。", cmd_GP: "价格图表", cmd_N: "新闻及其对价格的影响",
    cmd_BT: "策略回测", cmd_CF: "SEC 文件（美股）", cmd_HP: "最近 30 天表格",
    cmd_DES: "概览", cmd_HELP: "本页", pro_bt_t: "策略回测",
    pro_bt_d: "用最多 10 年的日线价格测试一条规则（均线交叉、RSI、突破、MACD、布林带），并与买入持有比较。已计入手续费、次日成交和一段单独留出的未见测试期。可从任何资产页面或用 BT 命令打开。", pro_adv_t: "高级模式", pro_adv_d: "切换任意图表上方的 Simple/Advanced 开关，即可使用绘图工具（趋势线、射线、水平线和垂直线、通道、矩形、斐波那契、文字、测量）、17 个额外指标和 TradingView 标签页。绘图按资产保存在本设备上。",
    pro_chart_t: "图表操作", pro_chart_d: "在 K 线和折线之间切换，选择 15 分钟到 1 周的 K 线，用按钮或鼠标滚轮缩放，拖动以滚动。在手机上，锁定按钮可固定图表，用手指滑动即可查看开盘、最高、最低、收盘和成交量。", pro_cmp_t: "对比",
    pro_cmp_d: "在每个图表下方搜索第二个资产：两条线都从 0% 开始，无论价格高低都能比较表现。", pro_sec_t: "SEC 文件", pro_sec_d: "在美股页面：年报（10-K）、季报（10-Q）、重大事件（8-K）、持股和股东大会文件，直接来自 SEC EDGAR。",
    pro_read_t: "如何解读信号", pro_read_d: "Long / Short / Wait 是模型的决定。技术、新闻和综合分数描述当前趋势，可能与决定相反。“倾向”表示证据指向一个方向，但此类信号在过去的测试中未能成立。每个周期都显示自己的回测。", pro_scr_t: "信号筛选器",
    pro_scr_d: "所有已分析资产集中在一个列表中。按市场、周期和信号筛选；按强度或涨跌排序。", pro_track_t: "信号记录", pro_track_d: "模型实时信号逐个周期的真实结果。在相信任何信号之前先看看这里。",
    pro_funds_t: "基金和 ETF", pro_funds_d: "全部 1,400 多只土耳其基金（可按收益、风险和类别筛选）、知名美国共同基金，以及美国和欧洲（UCITS）ETF。从菜单打开。", pro_watch_t: "自选列表和价格提醒",
    pro_watch_d: "给任意资产加星即可固定到首页。在自选列表中，铃铛可设置价格提醒；网站打开时价格到达后会收到浏览器通知。", pro_pf_t: "投资组合和钱包", pro_pf_d: "按数量和成本添加持仓，跟踪市值和盈亏。也可以关联公开的钱包地址（只读）。绝不要分享助记词或私钥。",
    pro_cal_t: "经济日历", pro_cal_d: "美联储、欧洲央行和土耳其央行的利率决议以及重要美国数据，按你的时区显示。", pro_rs_t: "研究",
    pro_rs_d: "本站自身数据揭示的市场运行规律：哪些指标有效，新闻如何影响价格。", pro_set_t: "设置和账户", pro_set_d: "齿轮图标可设置显示货币（所有价格都会换算）、语言和主题。可以把网站安装为应用。账户会在各设备间同步你的自选列表和投资组合。",
    bt2_title: "策略回测", bt2_rule: "规则", bt2_r_sma: "均线交叉",
    bt2_r_trend: "价格在均线之上", bt2_r_rsi: "RSI：低买高卖", bt2_r_breakout: "突破（唐奇安）",
    bt2_r_macd: "MACD 交叉", bt2_r_bb: "布林带反弹", bt2_d_sma: "快速均线在慢速均线之上时持仓。",
    bt2_d_trend: "价格在其移动均线之上时持仓。", bt2_d_rsi: "RSI 跌破下限时买入，升破上限时卖出。", bt2_d_breakout: "收盘价突破入场窗口的最高价时买入，跌破离场窗口的最低价时卖出。",
    bt2_d_macd: "MACD 线（12, 26）在信号线（9）之上时持仓。", bt2_d_bb: "收盘价跌破布林带下轨时买入，回到中轨之上时卖出。", bt2_p_fast: "快速均线（天）",
    bt2_p_slow: "慢速均线（天）", bt2_p_n: "天数", bt2_p_rsi_n: "RSI 天数",
    bt2_p_lo: "低于此值买入", bt2_p_hi: "高于此值卖出", bt2_p_entry: "入场窗口（天）",
    bt2_p_exit: "离场窗口（天）", bt2_p_k: "带宽（标准差）", bt2_cost: "每笔手续费 + 滑点（%）",
    bt2_oos: "测试期", bt2_oos_v: "最后 {n}%", bt2_oos_none: "无",
    bt2_train: "训练期", bt2_test: "测试期", bt2_all: "全部期间",
    bt2_strat: "策略", bt2_bh: "买入持有", bt2_m_ret: "总收益",
    bt2_m_cagr: "年化", bt2_m_dd: "最大回撤", bt2_m_sharpe: "夏普比率",
    bt2_m_trades: "交易次数", bt2_m_win: "盈利交易", bt2_m_exp: "持仓时间",
    bt2_eq: "100 的增长（对数刻度）", bt2_trades: "最近交易", bt2_in: "买入",
    bt2_out: "卖出", bt2_open: "仍持有", bt2_verdict_beat: "在测试期内，策略跑赢买入持有 {d} 个百分点。",
    bt2_verdict_lag: "在测试期内，策略落后买入持有 {d} 个百分点。", bt2_few: "测试期内交易少于 10 笔：太少，无法得出结论。", bt2_range: "数据：{from} – {to}，共 {n} 个日线价格。",
    bt2_method: "原理：信号在当天收盘时形成，交易在次日开盘成交（基金：按下一个价格）。每次买入和卖出都扣除手续费和滑点。只做多，不加杠杆；不持仓即持有现金。价格已按分红和拆股调整。最应相信测试期：如果你看着它调整参数，它就不再是“未见”的了。过去的结果不保证未来收益。不构成投资建议。", bt2_fail: "无法加载该资产的历史价格。", bt2_short: "历史数据不足以回测（至少需要 250 天）。",
    bt2_open_btn: "打开策略回测", bt2_card: "用该资产的历史价格测试一条交易规则，与买入持有比较，含手续费和单独的测试期。", sec_title: "SEC 文件",
    sec_all: "全部", sec_fin: "报告", sec_ev: "事件",
    sec_oth: "其他", sec_none: "未找到文件。", sec_fail: "无法从 SEC EDGAR 加载文件。",
    sec_more: "显示更多", sec_src: "来源：SEC EDGAR。链接在 sec.gov 打开原始文件。", sec_period: "报告期 {d}",
    sec_f_10K: "年报", sec_f_10Q: "季报", sec_f_8K: "重大事件",
    sec_f_20F: "年报（外国公司）", sec_f_6K: "中期报告（外国公司）", sec_f_40F: "年报（加拿大公司）",
    sec_f_S1: "IPO 注册", sec_f_S3: "储架注册", sec_f_S4: "合并注册",
    sec_f_F1: "IPO 注册（外国公司）", sec_f_DEF14A: "股东大会委托书", sec_f_SC13D: "持股超过 5%（主动）",
    sec_f_SC13G: "持股超过 5%（被动）", sec_f_13FHR: "机构持仓", sec_f_424B: "招股说明书",
    sec_f_amend: "修订",
  },
};
for (const [l, d] of Object.entries(PRO_TXT)) if (I18N.LANGS[l]) Object.assign(I18N.LANGS[l][2], d);

// ---------------------------------------------------------------- ortak
const PRO_CMDS = ["GP", "N", "BT", "CF", "HP", "DES"];
const isUsStock = (a) => a && a.group === "stock" && /^[A-Z][A-Z0-9-]{0,6}$/.test(String(a.symbol || ""));
function proBack(href) { const b = el("a", "back", t("back")); b.href = href; return b; }
function proHead(title, sub) {
  const h = el("div", "sec market-head");
  h.append(el("h2", "", title));
  if (sub) h.append(el("span", "muted", sub));
  return h;
}

// ---------------------------------------------------------------- komut satırı: "NVDA GP", "apple CF", "btc BT", "help"
async function proCommand(q) {
  const s = String(q).trim();
  if (/^(help|yardım|yardim|pro)$/i.test(s)) { location.hash = "#/pro"; return true; }
  const m = s.match(/^(.+?)\s+(GP|N|BT|CF|HP|DES)(\s*<?go>?)?$/i);
  if (!m) return false;
  const cmd = m[2].toUpperCase(), raw = m[1].trim();
  let sym = raw.toUpperCase(), item = null;
  if (typeof bestMatch === "function") { await loadDir(); item = bestMatch(raw); if (item) sym = item.s; }
  if (typeof say === "function") say();
  $("q").value = "";
  if (cmd === "BT") { location.hash = "#/bt/" + encodeURIComponent(sym); return true; }
  PRO_PENDING = { cmd, at: Date.now() };
  watchPending();
  if (item && typeof openItem === "function") openItem(item);
  else location.hash = "#/s/" + encodeURIComponent(sym);
  return true;
}
let PRO_PENDING = null, PRO_OBS = null;
// Sayfa (canlı analiz dahil) çizilince istenen bölüme kaydırır; 25 sn içinde gelmezse vazgeçer
function watchPending() {
  if (PRO_OBS) PRO_OBS.disconnect();
  const find = () => {
    const p = PRO_PENDING;
    if (!p) return true;
    if (Date.now() - p.at > 25000) { PRO_PENDING = null; return true; }
    const v = $("view");
    let target = null;
    if (p.cmd === "DES") target = v.querySelector(".asset-head, .fund-head, h1");
    else if (p.cmd === "GP") target = v.querySelector(".chart-panel");
    else if (p.cmd === "CF") target = v.querySelector(".sec-panel");
    else if (p.cmd === "N") target = [...v.querySelectorAll(".panel h2")].find((h) => h.textContent === t("news_sum_title"));
    else if (p.cmd === "HP") {
      const sm = [...v.querySelectorAll("summary")].find((x) => x.textContent === t("table_30"));
      if (sm) { sm.parentElement.open = true; target = sm; }
    }
    if (!target) return false;
    PRO_PENDING = null;
    setTimeout(() => { if (p.cmd === "DES") window.scrollTo({ top: 0, behavior: "smooth" }); else (target.closest(".panel") || target).scrollIntoView({ behavior: "smooth", block: "start" }); }, 250);
    return true;
  };
  PRO_OBS = new MutationObserver(() => { if (find()) { PRO_OBS.disconnect(); PRO_OBS = null; } });
  PRO_OBS.observe($("view"), { childList: true, subtree: true });
  setTimeout(() => { if (PRO_OBS) { PRO_OBS.disconnect(); PRO_OBS = null; } PRO_PENDING = null; }, 26000);
}

// ---------------------------------------------------------------- varlık sayfasına eklenen paneller
function proPanels(a) {
  const f = document.createDocumentFragment();
  f.append(btCard(a.symbol));
  if (isUsStock(a)) f.append(secPanel(a.symbol));
  return f;
}
function btCard(sym) {
  const p = el("section", "panel bt-card"), b = el("a", "btn", ico("chev"), " " + t("bt2_open_btn"));
  b.href = "#/bt/" + encodeURIComponent(sym);
  const txt = el("div");
  txt.append(el("h2", "", t("bt2_title")), el("p", "muted", t("bt2_card")));
  p.append(txt, b);
  return p;
}
// TEFAS fon sayfasının altına da strateji testi kartı
if (typeof renderFund === "function") {
  const _renderFund = renderFund;
  renderFund = async function (code) {
    const r = await _renderFund.apply(this, arguments);
    if (location.hash === "#/s/" + encodeURIComponent(code + ".TF") && !$("view").querySelector(".bt-card")) $("view").append(btCard(code + ".TF"));
    return r;
  };
}

// ---------------------------------------------------------------- SEC bildirimleri
const SEC_CACHE = {};
const SEC_GROUP = (f) => (/^(10-K|10-Q|20-F|40-F|6-K)/.test(f) ? "fin" : /^8-K/.test(f) ? "ev" : "oth");
function secLabel(form) {
  const base = form.replace(/\/A$/, ""), key = "sec_f_" + base.replace(/^424B\d$/, "424B").replace(/[^A-Z0-9]/gi, "");
  const lab = t(key);
  return (lab === key ? "" : lab) + (/\/A$/.test(form) ? " (" + t("sec_f_amend") + ")" : "");
}
function secPanel(sym) {
  const p = el("section", "panel sec-panel"), head = el("div", "panel-head");
  head.append(el("h2", "", t("sec_title")));
  const body = el("div");
  body.append(el("p", "muted", t("loading")));
  p.append(head, body);
  const load = SEC_CACHE[sym] || (SEC_CACHE[sym] = fetch(window.PIYASA_KOPRU + "/sec/filings?symbol=" + encodeURIComponent(sym)).then((r) => (r.ok ? r.json() : r.status === 404 ? { filings: [] } : null)).catch(() => null));
  load.then((d) => {
    if (!d) { delete SEC_CACHE[sym]; body.replaceChildren(el("p", "muted", t("sec_fail"))); return; }
    if (!d.filings || !d.filings.length) { body.replaceChildren(el("p", "muted", t("sec_none"))); return; }
    let grp = "all", shown = 8;
    const list = el("ul", "sec-list"), more = el("button", "btn fl-more", t("sec_more")); more.type = "button";
    const seg = el("div", "seg"); seg.setAttribute("role", "group");
    for (const k of ["all", "fin", "ev", "oth"]) {
      const b = el("button", "", t("sec_" + k)); b.type = "button"; b.setAttribute("aria-pressed", k === grp);
      b.onclick = () => { grp = k; shown = 8; seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(); };
      seg.append(b);
    }
    head.append(seg);
    function draw() {
      const rows = d.filings.filter((f) => !/^424B/.test(f[0]) && (grp === "all" || SEC_GROUP(f[0]) === grp));  // izahname ekleri listeyi boğuyor
      list.replaceChildren(...rows.slice(0, shown).map(([form, date, period, desc, url]) => {
        const li = el("li"), a = el("a"); a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
        const txt = el("span", "sec-txt");
        txt.append(el("strong", "", secLabel(form) || desc || form), el("small", "muted", [desc && desc !== form && secLabel(form) ? desc : "", period ? t("sec_period", { d: dateStr(period) }) : ""].filter(Boolean).join(" · ")));
        a.append(el("span", "sec-form", form), txt, el("span", "muted num sec-date", dateStr(date)), ico("chev"));
        li.append(a);
        return li;
      }));
      if (!rows.length) list.append(el("li", "muted", t("sec_none")));
      more.hidden = rows.length <= shown;
      more.onclick = () => { shown += 15; draw(); };
    }
    body.replaceChildren(list, more, el("p", "muted fl-note", t("sec_src")));
    draw();
  });
  return p;
}
function dateStr(s) {
  const d = new Date(String(s).slice(0, 10) + "T12:00:00Z");
  return isNaN(d) ? String(s) : d.toLocaleDateString(I18N.locale, { day: "numeric", month: "short", year: "numeric" });
}

// ---------------------------------------------------------------- strateji testi (#/bt/SEMBOL)
const BT_RULES = {
  sma: { p: [["fast", 50, 2, 400], ["slow", 200, 5, 600]] },
  trend: { p: [["n", 200, 5, 600]] },
  rsi: { p: [["rsi_n", 14, 2, 100], ["lo", 30, 1, 99], ["hi", 70, 1, 99]] },
  breakout: { p: [["entry", 20, 2, 400], ["exit", 10, 2, 400]] },
  macd: { p: [] },
  bb: { p: [["n", 20, 5, 200], ["k", 2, 0.5, 5]] },
};
const BT = (() => {
  let s = {};
  try { s = JSON.parse(store.get("bt2") || "{}") || {}; } catch (e) { s = {}; }
  return { rule: BT_RULES[s.rule] ? s.rule : "sma", params: s.params || {}, cost: Number.isFinite(s.cost) ? s.cost : 0.1, oos: Number.isFinite(s.oos) ? s.oos : 30 };
})();
const BT_DATA = {};
function btSave() { store.set("bt2", JSON.stringify(BT)); }
function btParam(rule, key) {
  const def = BT_RULES[rule].p.find((x) => x[0] === key);
  const v = BT.params[rule + "." + key];
  return Number.isFinite(v) ? v : def[1];
}
async function btLoad(sym) {
  if (BT_DATA[sym]) return BT_DATA[sym];
  let d = null;
  if (/\.TF$/.test(sym) && typeof fundHistory === "function") {
    const f = await fundHistory(sym.replace(/\.TF$/, ""));
    d = { t: f.d.map((x) => Date.parse(x + "T12:00:00Z")), o: null, h: null, l: null, c: f.p.slice(), name: typeof fundTitle === "function" ? fundTitle(f.name) : f.name };
  } else {
    const ysym = sym.replace(/^([A-Z0-9]+)USDT$/, "$1-USD");
    try {
      const r = await fetch(window.PIYASA_KOPRU + "/chart?interval=1d&range=10y&symbol=" + encodeURIComponent(ysym));
      if (!r.ok) throw new Error("bridge " + r.status);
      const j = await r.json(), b = Analiz.parseOHLC(j), m = j.chart.result[0].meta || {};
      d = { ...b, name: m.longName || m.shortName || ysym };
    } catch (e) {
      const base = (sym.match(/^([A-Z0-9]+)(?:-USD|USDT)$/) || [])[1];
      if (!base) throw e;
      const r = await fetch("https://data-api.binance.vision/api/v3/klines?interval=1d&limit=1000&symbol=" + base + "USDT");
      if (!r.ok) throw e;
      const k = await r.json();
      d = { t: k.map((x) => x[0]), o: k.map((x) => +x[1]), h: k.map((x) => +x[2]), l: k.map((x) => +x[3]), c: k.map((x) => +x[4]), name: base + " / USDT" };
    }
  }
  BT_DATA[sym] = d;
  return d;
}
const sma = (x, n) => { const o = new Array(x.length).fill(NaN); let s = 0; for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= n) s -= x[i - n]; if (i >= n - 1) o[i] = s / n; } return o; };
// Günün kapanışında oluşan hedef pozisyon (1 = piyasada, 0 = nakit)
function btSignals(d, rule) {
  const c = d.c, n = c.length, pos = new Array(n).fill(0), P = (k) => btParam(rule, k);
  const hi = d.h || c, lo = d.l || c;
  if (rule === "sma") { const f = sma(c, P("fast")), s = sma(c, P("slow")); for (let i = 0; i < n; i++) pos[i] = f[i] > s[i] ? 1 : 0; }
  else if (rule === "trend") { const s = sma(c, P("n")); for (let i = 0; i < n; i++) pos[i] = c[i] > s[i] ? 1 : 0; }
  else if (rule === "macd") { const m = Analiz.macd(c); for (let i = 0; i < n; i++) pos[i] = m.line[i] > m.signal[i] ? 1 : 0; }
  else {
    let cur = 0;
    const r = rule === "rsi" ? Analiz.rsi(c, P("rsi_n")) : null, bb = rule === "bb" ? Analiz.bollinger(c, P("n"), P("k")) : null;
    const E = rule === "breakout" ? P("entry") : 0, X = rule === "breakout" ? P("exit") : 0;
    for (let i = 0; i < n; i++) {
      if (rule === "rsi") { if (r[i] < P("lo")) cur = 1; else if (r[i] > P("hi")) cur = 0; }
      else if (rule === "bb") { if (c[i] < bb.lo[i]) cur = 1; else if (c[i] > bb.mid[i]) cur = 0; }
      else if (rule === "breakout" && i >= Math.max(E, X)) {
        let mx = -Infinity, mn = Infinity;
        for (let j = i - E; j < i; j++) mx = Math.max(mx, hi[j]);
        for (let j = i - X; j < i; j++) mn = Math.min(mn, lo[j]);
        if (c[i] > mx) cur = 1; else if (c[i] < mn) cur = 0;
      }
      pos[i] = cur;
    }
  }
  return pos;
}
// Sinyal kapanışta, işlem ertesi barın açılışında (fonlarda ertesi fiyatta); her alım ve satımda maliyet düşülür
function btRun(d, rule, costPct) {
  const c = d.c, n = c.length, sig = btSignals(d, rule), cost = costPct / 100;
  const fill = (i) => (d.o && Number.isFinite(d.o[i]) ? d.o[i] : c[i]);
  const held = new Array(n).fill(0), r = new Array(n).fill(0), bh = new Array(n).fill(0), trades = [];
  let open = null;
  for (let i = 1; i < n; i++) {
    held[i] = sig[i - 1];
    bh[i] = c[i] / c[i - 1] - 1;
    const a = held[i - 1], b = held[i];
    if (a && b) r[i] = c[i] / c[i - 1] - 1;
    else if (!a && b) { r[i] = (c[i] / fill(i)) * (1 - cost) - 1; open = { i, px: fill(i) }; }
    else if (a && !b) { r[i] = (fill(i) / c[i - 1]) * (1 - cost) - 1; if (open) { trades.push({ i0: open.i, i1: i, ret: (fill(i) / open.px) * (1 - cost) * (1 - cost) - 1 }); open = null; } }
  }
  if (open) trades.push({ i0: open.i, i1: null, ret: (c[n - 1] / open.px) * (1 - cost) - 1 });
  return { held, r, bh, trades };
}
function btStats(d, res, from, to) {
  const yrs = Math.max((d.t[to - 1] - d.t[from - 1]) / (365.25 * 864e5), 1 / 365);
  const one = (arr, isBh) => {
    let eq = 1, peak = 1, dd = 0, sum = 0, sq = 0, k = 0, inMkt = 0;
    for (let i = from; i < to; i++) {
      eq *= 1 + arr[i]; peak = Math.max(peak, eq); dd = Math.min(dd, eq / peak - 1);
      sum += arr[i]; sq += arr[i] * arr[i]; k++;
      if (!isBh && res.held[i]) inMkt++;
    }
    const mean = sum / k, sd = Math.sqrt(Math.max(sq / k - mean * mean, 0)), ppy = k / yrs;
    return { ret: 100 * (eq - 1), cagr: 100 * (Math.pow(eq, 1 / yrs) - 1), dd: 100 * dd, sharpe: sd > 0 ? (mean / sd) * Math.sqrt(ppy) : null, exp: isBh ? 100 : (100 * inMkt) / k };
  };
  const tr = res.trades.filter((x) => x.i0 >= from && x.i0 < to);
  return { s: one(res.r, false), b: one(res.bh, true), trades: tr.length, win: tr.length ? (100 * tr.filter((x) => x.ret > 0).length) / tr.length : null };
}
function renderBacktest(sym) {
  const v = $("view"); v.replaceChildren();
  const isFund = /\.TF$/.test(sym), shown = isFund ? sym.replace(/\.TF$/, "") : sym.replace(/-USD$|USDT$/, "");
  v.append(proBack("#/s/" + encodeURIComponent(sym)));
  const head = proHead(t("bt2_title"), shown);
  v.append(head);
  const ctl = el("section", "panel bt-ctl"), out = el("div", "bt-out");
  v.append(ctl, out);
  out.append(el("p", "muted", t("loading")));
  // ayarlar
  const ruleSel = el("select"), desc = el("p", "muted bt-desc"), params = el("div", "bt-params");
  for (const k of Object.keys(BT_RULES)) { const o = el("option", "", t("bt2_r_" + k)); o.value = k; if (k === BT.rule) o.selected = true; ruleSel.append(o); }
  const lab = (txt, input) => { const l = el("label", "bt-f"); l.append(el("span", "muted", txt), input); return l; };
  const numIn = (val, min, max, step, on) => { const i = el("input"); i.type = "number"; i.inputMode = "decimal"; i.min = min; i.max = max; i.step = step; i.value = val; i.onchange = () => { const x = parseFloat(String(i.value).replace(",", ".")); if (Number.isFinite(x)) { on(Math.min(max, Math.max(min, x))); } i.value = val = Math.min(max, Math.max(min, Number.isFinite(x) ? x : val)); go(); }; return i; };
  const costIn = numIn(BT.cost, 0, 5, 0.05, (x) => { BT.cost = x; });
  const oosSel = el("select");
  for (const p of [0, 20, 30, 40, 50]) { const o = el("option", "", p ? t("bt2_oos_v", { n: p }) : t("bt2_oos_none")); o.value = p; if (p === BT.oos) o.selected = true; oosSel.append(o); }
  ruleSel.onchange = () => { BT.rule = ruleSel.value; drawParams(); go(); };
  oosSel.onchange = () => { BT.oos = +oosSel.value; go(); };
  function drawParams() {
    desc.textContent = t("bt2_d_" + BT.rule);
    params.replaceChildren(...BT_RULES[BT.rule].p.map(([k, , mn, mx]) => lab(t("bt2_p_" + k), numIn(btParam(BT.rule, k), mn, mx, k === "k" ? 0.1 : 1, (x) => { BT.params[BT.rule + "." + k] = k === "k" ? x : Math.round(x); }))));
  }
  const row1 = el("div", "bt-row");
  row1.append(lab(t("bt2_rule"), ruleSel), lab(t("bt2_cost"), costIn), lab(t("bt2_oos"), oosSel));
  ctl.append(row1, desc, params);
  drawParams();
  let D = null;
  function go() {
    btSave();
    if (!D) return;
    out.replaceChildren(btResults(D, sym));
  }
  btLoad(sym).then((d) => {
    if (location.hash !== "#/bt/" + encodeURIComponent(sym)) return;
    if (!d || d.c.length < 250) { out.replaceChildren(el("div", "banner", t(d ? "bt2_short" : "bt2_fail"))); return; }
    D = d;
    if (d.name) head.querySelector(".muted").textContent = shown + " · " + d.name;
    go();
  }).catch(() => { if (location.hash === "#/bt/" + encodeURIComponent(sym)) out.replaceChildren(el("div", "banner", t("bt2_fail"))); });
}
function btResults(d, sym) {
  const n = d.c.length, res = btRun(d, BT.rule, BT.cost);
  const warm = Math.min(n - 50, Math.max(1, ...BT_RULES[BT.rule].p.filter((x) => x[0] !== "lo" && x[0] !== "hi" && x[0] !== "k").map((x) => btParam(BT.rule, x[0])), BT.rule === "macd" ? 35 : 1));
  const split = BT.oos ? Math.floor(warm + (n - warm) * (1 - BT.oos / 100)) : n;
  const f = el("div");
  const fmtP = (x, sign) => (x == null || !Number.isFinite(x) ? "–" : (sign && x > 0 ? "+" : "") + nf(x, 1) + "%");
  const periods = BT.oos ? [["bt2_train", warm, split], ["bt2_test", split, n]] : [["bt2_all", warm, n]];
  const grid = el("div", "bt-grid");
  let test = null;
  for (const [key, a, b] of periods) {
    if (b - a < 20) continue;
    const st = btStats(d, res, a, b);
    if (key !== "bt2_train") test = st;
    const p = el("section", "panel bt-stat" + (key === "bt2_test" ? " bt-test" : ""));
    const h = el("div", "panel-head"); h.append(el("h2", "", t(key)), el("span", "muted", dateStr(new Date(d.t[a]).toISOString()) + " – " + dateStr(new Date(d.t[b - 1]).toISOString())));
    const tb = el("table", "bt-table"), hr = el("tr");
    hr.append(el("th", "", ""), el("th", "num", t("bt2_strat")), el("th", "num", t("bt2_bh")));
    tb.append(hr);
    const row = (k, sv, bv, cls) => { const r = el("tr"); r.append(el("td", "", t(k)), el("td", "num " + (cls || ""), sv), el("td", "num muted", bv)); tb.append(r); };
    const better = () => "strong";
    row("bt2_m_ret", fmtP(st.s.ret, true), fmtP(st.b.ret, true), better(st.s.ret, st.b.ret));
    row("bt2_m_cagr", fmtP(st.s.cagr, true), fmtP(st.b.cagr, true), better(st.s.cagr, st.b.cagr));
    row("bt2_m_dd", fmtP(st.s.dd), fmtP(st.b.dd), better(st.s.dd, st.b.dd));
    row("bt2_m_sharpe", st.s.sharpe == null ? "–" : nf(st.s.sharpe, 2), st.b.sharpe == null ? "–" : nf(st.b.sharpe, 2), better(st.s.sharpe ?? -9, st.b.sharpe ?? -9));
    row("bt2_m_trades", String(st.trades), "–");
    row("bt2_m_win", fmtP(st.win), "–");
    row("bt2_m_exp", fmtP(st.s.exp), "100%");
    p.append(h, tb);
    grid.append(p);
  }
  if (test) {
    const diff = test.s.ret - test.b.ret, vd = el("p", "bt-verdict " + (diff >= 0 ? "up" : "down"));
    vd.textContent = t(diff >= 0 ? "bt2_verdict_beat" : "bt2_verdict_lag", { d: nf(Math.abs(diff), 1) });
    f.append(vd);
    if (test.trades < 10) f.append(el("p", "muted bt-warn", t("bt2_few")));
  }
  f.append(grid, btChart(d, res, warm, split), btTradeList(d, res), el("p", "muted fl-note", t("bt2_range", { from: dateStr(new Date(d.t[0]).toISOString()), to: dateStr(new Date(d.t[n - 1]).toISOString()), n: n })), el("p", "muted fl-note", t("bt2_method")));
  return f;
}
// 100 birimin büyümesi (log ölçek): strateji ve al-tut; test dönemi gölgeli
function btChart(d, res, from, split) {
  const n = d.c.length, p = el("section", "panel bt-chart"), head = el("div", "panel-head");
  const lg = el("span", "bt-legend");
  lg.append(el("span", "lg-s", t("bt2_strat")), el("span", "lg-b", t("bt2_bh")));
  head.append(el("h2", "", t("bt2_eq")), lg);
  const S = [100], B = [100];
  for (let i = from + 1; i < n; i++) { S.push(S[S.length - 1] * (1 + res.r[i])); B.push(B[B.length - 1] * (1 + res.bh[i])); }
  const W = innerWidth < 600 ? 420 : 800, H = innerWidth < 600 ? 280 : 260, padL = 8, padR = 58, padT = 10, padB = 22, k = S.length;
  const all = S.concat(B).filter((x) => x > 0), lo = Math.log(Math.min(...all)), hi = Math.log(Math.max(...all)), rg = hi - lo || 1;
  const X = (i) => padL + (i / (k - 1)) * (W - padL - padR), Y = (v) => padT + (1 - (Math.log(Math.max(v, 1e-9)) - lo) / rg) * (H - padT - padB);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "bt-svg", role: "img", "aria-label": t("bt2_eq") });
  if (split < n) {
    const sx = X(split - from);
    svg.append(svgEl("rect", { x: sx, y: padT, width: W - padR - sx, height: H - padT - padB, class: "bt-oos" }));
    const tl = svgEl("text", { x: sx + 6, y: padT + 14, class: "bt-ax" }); tl.textContent = t("bt2_test"); svg.append(tl);
  }
  // yatay kılavuzlar: 100 ve kuvvetleri
  let lastY = Infinity;
  for (const g of [1, 2, 5, 10, 25, 50, 100, 200, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 1e6]) {
    if (Math.log(g) < lo || Math.log(g) > hi) continue;
    const y = Y(g);
    if (lastY - y < 24 || Math.abs(y - Y(S[k - 1])) < 14 || Math.abs(y - Y(B[k - 1])) < 14) continue;
    lastY = y;
    svg.append(svgEl("line", { x1: padL, x2: W - padR, y1: y, y2: y, class: "bt-grid-l" }));
    const tx = svgEl("text", { x: W - padR + 6, y: y + 4, class: "bt-ax" }); tx.textContent = g >= 1e6 ? nf(g / 1e6, 0) + "M" : g >= 1000 ? nf(g / 1000, 0) + "k" : String(g); svg.append(tx);
  }
  const path = (arr) => arr.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("");
  svg.append(svgEl("path", { d: path(B), class: "bt-line-b" }), svgEl("path", { d: path(S), class: "bt-line-s" }));
  const yr0 = new Date(d.t[from]).getUTCFullYear(), yr1 = new Date(d.t[n - 1]).getUTCFullYear(), step = Math.max(1, Math.ceil((yr1 - yr0) / 6));
  for (let y = yr0 + 1; y <= yr1; y += step) {
    const ts = Date.UTC(y, 0, 1), idx = d.t.findIndex((x) => x >= ts);
    if (idx <= from || X(idx - from) < 22 || X(idx - from) > W - padR - 16) continue;
    const tx = svgEl("text", { x: X(idx - from), y: H - 6, class: "bt-ax", "text-anchor": "middle" }); tx.textContent = String(y); svg.append(tx);
  }
  // uç etiketleri
  const end = (arr, cls) => { const tx = svgEl("text", { x: W - padR + 6, y: Y(arr[k - 1]) + 4, class: "bt-end " + cls }); tx.textContent = nf(arr[k - 1], 0); return tx; };
  svg.append(end(B, "b"), end(S, "s"));
  p.append(head, svg);
  return p;
}
function btTradeList(d, res) {
  const p = el("section", "panel"), head = el("div", "panel-head");
  head.append(el("h2", "", t("bt2_trades")), el("span", "muted", t("bt2_m_trades") + ": " + res.trades.length));
  p.append(head);
  const tr = res.trades.slice(-12).reverse();
  if (!tr.length) { p.append(el("p", "muted", "–")); return p; }
  const tb = el("table", "bt-table"), hr = el("tr");
  hr.append(el("th", "", t("bt2_in")), el("th", "", t("bt2_out")), el("th", "num", t("bt2_m_ret")));
  tb.append(hr);
  for (const x of tr) {
    const r = el("tr"), rc = el("td", "num");
    rc.append(chgSpan(Math.round(x.ret * 1000) / 10));
    r.append(el("td", "", dateStr(new Date(d.t[x.i0]).toISOString())), el("td", "", x.i1 == null ? t("bt2_open") : dateStr(new Date(d.t[x.i1]).toISOString())), rc);
    tb.append(r);
  }
  p.append(tb);
  return p;
}

// ---------------------------------------------------------------- ana sayfa sekmesi ve #/pro rehberi
function proTab() {
  const a = el("a", "btn guidebtn pro-tab", ico("star"), " " + t("pro_tab"));
  a.href = "#/pro";
  return a;
}
const PRO_TOPICS = [
  ["cmd", null], ["bt", "#/bt/AAPL"], ["adv", "#/s/BTC-USD"], ["chart", "#/s/BTC-USD"], ["cmp", "#/s/AAPL"],
  ["sec", "#/s/AAPL"], ["read", "#/s/NVDA"], ["scr", "#/tarayici"], ["track", "#/sicil"], ["funds", "#/fonlar"],
  ["watch", "#/"], ["pf", "#/portfoy"], ["cal", "#/takvim"], ["rs", "#/arastirma"], ["set", null],
];
function renderPro() {
  const v = $("view"); v.replaceChildren();
  v.append(proBack("#/"), proHead(t("pro_title")), el("p", "muted pro-intro", t("pro_intro")));
  const grid = el("div", "pro-grid");
  for (const [k, href] of PRO_TOPICS) {
    const c = el("section", "panel pro-card");
    c.append(el("h3", "", t("pro_" + k + "_t")), el("p", "", t("pro_" + k + "_d")));
    if (k === "cmd") {
      const tb = el("table", "pro-cmds");
      for (const cmd of PRO_CMDS.concat(["HELP"])) { const r = el("tr"); r.append(el("td", "", el("code", "", cmd === "HELP" ? "HELP" : "NVDA " + cmd)), el("td", "muted", t("cmd_" + cmd))); tb.append(r); }
      c.append(tb);
      const b = el("button", "btn", t("pro_try")); b.type = "button";
      b.onclick = () => { const q = $("q"); q.value = "NVDA GP"; window.scrollTo({ top: 0, behavior: "smooth" }); q.focus(); };
      c.append(b);
    } else if (href) { const a = el("a", "btn", t("pro_try")); a.href = href; c.append(a); }
    grid.append(c);
  }
  v.append(grid, el("p", "muted fl-note", t("pro_note")));
}
