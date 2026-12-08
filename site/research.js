/* Araştırma sayfası (#/arastirma): research/study.py'nin tarih çalışması. Her piyasada teknik analiz ne kadar tuttu,
   fiyat oynaklığının ne kadarı haber/olay şoklarından geldi, büyük varlıkların hareketi piyasaya nasıl yayıldı,
   tarihi olaylarda ne oldu ve bunlardan çıkan teknik/haber dengesi. Veri: data/study.json, data/model.json. */
"use strict";

const RS_TXT = {
  en: {
    nav_research: "Research", rs_title: "How markets really move",
    rs_intro: "Every week the model studies each market's full price history: how much technical analysis predicted, how much of the price swings came from news-driven shocks, how the biggest assets pulled the rest of their market, and what happened around major events. Each market then gets its own formula and its own technical/news balance.",
    rs_proxy: "A shock day is a day whose move exceeds 3× the previous 60-day volatility; such days almost always coincide with news or an event. Long news archives are not available for free, so news strength is measured from how prices behaved after shocks. Borsa Istanbul is measured in USD.",
    rs_overview: "Overview by market", rs_market: "Market", rs_ta: "Technical analysis power (IC)", rs_shock: "Swings from shock days",
    rs_weight: "Technical weight in the combined score", rs_formula: "Model formula", rs_ctx: "Technical + market context", rs_base: "Technical only",
    rs_leaders: "Biggest assets", rs_asset: "Asset", rs_ic_mid: "TA power (mid)", rs_hit: "TA hit vs. base", rs_foresaw: "Big moves TA saw coming",
    rs_spy: "Shocks / year", rs_drift: "20 days after a shock", rs_corr_mkt: "Moves with its market", rs_lead_mkt: "Next-day pull on market",
    rs_cross: "Spillover between assets", rs_lead: "Leader", rs_follow: "Follower", rs_same: "Same-day correlation", rs_next: "Next-day effect (t)",
    rs_on_shock: "On the leader's shock days the follower moved", rs_events: "Major events", rs_date: "Date", rs_event: "Event", rs_moves: "Day 0 · next 20 days",
    rs_none: "The study has not run yet. It runs with the weekly model training.", rs_updated: "Study run: {time}",
    rs_ic_note: "IC: rank correlation between the technical score and the later return (0 = no relation, 0.05+ is meaningful for markets).",
    rs_cont: "continues", rs_rev: "reverses",
    rs_sum: "{m}: technical analysis power {ic} (mid term). {share} of price swings came from shock days; after a shock the price {dir} on average ({drift} in 20 days). Technical weight: {w}.",
    m_crypto: "Crypto", m_us: "US stocks", m_bist: "Borsa Istanbul", m_commodity: "Commodities", m_fx: "Currencies",
    ev_lehman: "Lehman Brothers collapse", ev_flash_crash: "Flash Crash", ev_us_downgrade: "US credit downgrade", ev_china_crash: "China crash",
    ev_brexit: "Brexit vote", ev_tr_coup_attempt: "Coup attempt in Turkey", ev_us_election_2016: "US election 2016", ev_volmageddon: "Volmageddon",
    ev_tr_lira_crisis: "Turkish lira crisis", ev_oil_price_war: "Oil price war", ev_covid_crash: "COVID crash", ev_wti_negative: "WTI below zero",
    ev_vaccine: "First vaccine result", ev_tr_kkm: "Lira-protected deposits (KKM)", ev_ukraine_war: "Russia invades Ukraine", ev_terra_luna: "Terra/LUNA collapse",
    ev_ftx: "FTX collapse", ev_svb: "SVB failure", ev_tr_election_2023: "Turkey election 2023", ev_btc_etf: "Spot Bitcoin ETFs start",
    ev_yen_carry: "Yen carry unwind", ev_us_election_2024: "US election 2024", ev_tr_imamoglu: "İmamoğlu detention", ev_tariffs: "US tariff shock",
    ev_tariff_pause: "Tariff pause",
  },
  tr: {
    nav_research: "Araştırma", rs_title: "Piyasalar gerçekte nasıl hareket ediyor",
    rs_intro: "Model her hafta her piyasanın tüm fiyat geçmişini inceler: teknik analiz ne kadar tuttu, fiyat oynaklığının ne kadarı haber/olay şoklarından geldi, en büyük varlıklar piyasanın geri kalanını nasıl sürükledi, büyük olaylarda ne oldu. Sonra her piyasaya kendi formülü ve kendi teknik/haber dengesi verilir.",
    rs_proxy: "Şok günü: hareketi önceki 60 günün oynaklığının 3 katını aşan gün; bu günler neredeyse her zaman bir habere ya da olaya denk gelir. Uzun haber arşivleri ücretsiz olmadığı için haberin gücü, şoklardan sonra fiyatın nasıl davrandığından ölçülür. Borsa İstanbul dolar bazında ölçülür.",
    rs_overview: "Piyasa piyasa özet", rs_market: "Piyasa", rs_ta: "Teknik analizin gücü (IC)", rs_shock: "Şok günlerinden gelen oynaklık",
    rs_weight: "Birleşik skorda teknik ağırlık", rs_formula: "Model formülü", rs_ctx: "Teknik + piyasa bağlamı", rs_base: "Yalnız teknik",
    rs_leaders: "En büyük varlıklar", rs_asset: "Varlık", rs_ic_mid: "Teknik gücü (orta)", rs_hit: "Teknik isabet / taban", rs_foresaw: "Büyük hareketleri önceden görme",
    rs_spy: "Yılda şok", rs_drift: "Şoktan sonraki 20 gün", rs_corr_mkt: "Piyasasıyla birlikte hareket", rs_lead_mkt: "Ertesi gün piyasaya etkisi",
    rs_cross: "Varlıklar arası yayılma", rs_lead: "Öncü", rs_follow: "İzleyen", rs_same: "Aynı gün korelasyon", rs_next: "Ertesi gün etkisi (t)",
    rs_on_shock: "Öncünün şok günlerinde izleyenin hareketi", rs_events: "Büyük olaylar", rs_date: "Tarih", rs_event: "Olay", rs_moves: "Olay günü · sonraki 20 gün",
    rs_none: "Çalışma henüz çalışmadı. Haftalık model eğitimiyle birlikte çalışır.", rs_updated: "Çalışma tarihi: {time}",
    rs_ic_note: "IC: teknik skor ile sonraki getiri arasındaki sıra korelasyonu (0 = ilişki yok; piyasalarda 0,05 ve üstü anlamlıdır).",
    rs_cont: "aynı yönde devam etmiş", rs_rev: "geri dönmüş",
    rs_sum: "{m}: teknik analizin gücü {ic} (orta vade). Fiyat oynaklığının {share} kadarı şok günlerinden geliyor; şoktan sonra fiyat ortalamada {dir} (20 günde {drift}). Teknik ağırlık: {w}.",
    m_crypto: "Kripto", m_us: "ABD borsası", m_bist: "Borsa İstanbul", m_commodity: "Emtialar", m_fx: "Döviz",
    ev_lehman: "Lehman Brothers iflası", ev_flash_crash: "Flash Crash (ani çöküş)", ev_us_downgrade: "ABD kredi notu indirimi", ev_china_crash: "Çin çöküşü",
    ev_brexit: "Brexit oylaması", ev_tr_coup_attempt: "15 Temmuz darbe girişimi", ev_us_election_2016: "ABD seçimi 2016", ev_volmageddon: "Volmageddon",
    ev_tr_lira_crisis: "2018 kur krizi", ev_oil_price_war: "Petrol fiyat savaşı", ev_covid_crash: "COVID çöküşü", ev_wti_negative: "WTI sıfırın altında",
    ev_vaccine: "İlk aşı sonucu", ev_tr_kkm: "Kur korumalı mevduat (KKM)", ev_ukraine_war: "Rusya'nın Ukrayna işgali", ev_terra_luna: "Terra/LUNA çöküşü",
    ev_ftx: "FTX çöküşü", ev_svb: "SVB iflası", ev_tr_election_2023: "2023 Türkiye seçimi", ev_btc_etf: "Spot Bitcoin ETF'leri başladı",
    ev_yen_carry: "Yen carry çözülmesi", ev_us_election_2024: "ABD seçimi 2024", ev_tr_imamoglu: "İmamoğlu gözaltısı", ev_tariffs: "ABD gümrük vergisi şoku",
    ev_tariff_pause: "Gümrük vergisi arası",
  },
  es: {
    nav_research: "Investigación", rs_title: "Cómo se mueven realmente los mercados",
    rs_intro: "Cada semana el modelo estudia todo el historial de precios de cada mercado: cuánto acertó el análisis técnico, qué parte de las oscilaciones vino de shocks de noticias, cómo los mayores activos arrastraron al resto y qué pasó en los grandes eventos. Cada mercado recibe su propia fórmula y su propio equilibrio técnico/noticias.",
    rs_proxy: "Un día de shock es un día cuyo movimiento supera 3× la volatilidad de los 60 días anteriores; casi siempre coincide con una noticia o evento. No hay archivos de noticias largos gratuitos, así que la fuerza de las noticias se mide por cómo se comportó el precio tras los shocks. Borsa Istanbul se mide en dólares.",
    rs_overview: "Resumen por mercado", rs_market: "Mercado", rs_ta: "Poder del análisis técnico (IC)", rs_shock: "Oscilación de días de shock",
    rs_weight: "Peso técnico en la puntuación combinada", rs_formula: "Fórmula del modelo", rs_ctx: "Técnico + contexto de mercado", rs_base: "Solo técnico",
    rs_leaders: "Mayores activos", rs_asset: "Activo", rs_ic_mid: "Poder técnico (medio)", rs_hit: "Acierto técnico / base", rs_foresaw: "Grandes movimientos anticipados",
    rs_spy: "Shocks / año", rs_drift: "20 días tras un shock", rs_corr_mkt: "Se mueve con su mercado", rs_lead_mkt: "Efecto al día siguiente",
    rs_cross: "Contagio entre activos", rs_lead: "Líder", rs_follow: "Seguidor", rs_same: "Correlación del día", rs_next: "Efecto al día siguiente (t)",
    rs_on_shock: "En los días de shock del líder el seguidor se movió", rs_events: "Grandes eventos", rs_date: "Fecha", rs_event: "Evento", rs_moves: "Día 0 · 20 días después",
    rs_none: "El estudio aún no se ha ejecutado. Se ejecuta con el entrenamiento semanal.", rs_updated: "Estudio: {time}",
    rs_ic_note: "IC: correlación de rangos entre la puntuación técnica y el rendimiento posterior (0 = sin relación; 0,05+ es significativo).",
    rs_cont: "continuó", rs_rev: "se revirtió",
    rs_sum: "{m}: poder del análisis técnico {ic} (medio plazo). El {share} de las oscilaciones vino de días de shock; tras un shock el precio {dir} de media ({drift} en 20 días). Peso técnico: {w}.",
    m_crypto: "Cripto", m_us: "Bolsa de EE. UU.", m_bist: "Borsa Istanbul", m_commodity: "Materias primas", m_fx: "Divisas",
    ev_lehman: "Quiebra de Lehman Brothers", ev_flash_crash: "Flash Crash", ev_us_downgrade: "Rebaja de la nota de EE. UU.", ev_china_crash: "Caída de China",
    ev_brexit: "Voto del Brexit", ev_tr_coup_attempt: "Intento de golpe en Turquía", ev_us_election_2016: "Elecciones EE. UU. 2016", ev_volmageddon: "Volmageddon",
    ev_tr_lira_crisis: "Crisis de la lira", ev_oil_price_war: "Guerra de precios del petróleo", ev_covid_crash: "Caída por COVID", ev_wti_negative: "WTI bajo cero",
    ev_vaccine: "Primer resultado de vacuna", ev_tr_kkm: "Depósitos protegidos (KKM)", ev_ukraine_war: "Invasión de Ucrania", ev_terra_luna: "Colapso de Terra/LUNA",
    ev_ftx: "Colapso de FTX", ev_svb: "Quiebra de SVB", ev_tr_election_2023: "Elecciones Turquía 2023", ev_btc_etf: "Inicio de ETF de Bitcoin",
    ev_yen_carry: "Fin del carry trade del yen", ev_us_election_2024: "Elecciones EE. UU. 2024", ev_tr_imamoglu: "Detención de İmamoğlu", ev_tariffs: "Shock arancelario de EE. UU.",
    ev_tariff_pause: "Pausa arancelaria",
  },
  de: {
    nav_research: "Forschung", rs_title: "Wie sich Märkte wirklich bewegen",
    rs_intro: "Jede Woche untersucht das Modell die gesamte Kurshistorie jedes Marktes: wie viel die technische Analyse vorhersagte, wie viel der Schwankungen aus Nachrichtenschocks kam, wie die größten Werte den Rest mitzogen und was bei großen Ereignissen passierte. Jeder Markt bekommt dann seine eigene Formel und Gewichtung von Technik und News.",
    rs_proxy: "Ein Schocktag ist ein Tag, dessen Bewegung das 3-Fache der Volatilität der vorherigen 60 Tage übersteigt; er fällt fast immer mit einer Nachricht zusammen. Lange Nachrichtenarchive gibt es nicht kostenlos, daher wird die Stärke von News am Kursverhalten nach Schocks gemessen. Die Borsa Istanbul wird in USD gemessen.",
    rs_overview: "Überblick nach Markt", rs_market: "Markt", rs_ta: "Stärke der technischen Analyse (IC)", rs_shock: "Schwankung aus Schocktagen",
    rs_weight: "Technik-Gewicht im kombinierten Wert", rs_formula: "Modellformel", rs_ctx: "Technik + Marktkontext", rs_base: "Nur Technik",
    rs_leaders: "Größte Werte", rs_asset: "Wert", rs_ic_mid: "Technik-Stärke (mittel)", rs_hit: "Technik-Treffer / Basis", rs_foresaw: "Große Bewegungen vorhergesehen",
    rs_spy: "Schocks / Jahr", rs_drift: "20 Tage nach einem Schock", rs_corr_mkt: "Bewegt sich mit dem Markt", rs_lead_mkt: "Wirkung am Folgetag",
    rs_cross: "Übertragung zwischen Werten", rs_lead: "Führend", rs_follow: "Folgend", rs_same: "Korrelation am selben Tag", rs_next: "Wirkung am Folgetag (t)",
    rs_on_shock: "An Schocktagen des führenden Werts bewegte sich der folgende", rs_events: "Große Ereignisse", rs_date: "Datum", rs_event: "Ereignis", rs_moves: "Tag 0 · nächste 20 Tage",
    rs_none: "Die Studie lief noch nicht. Sie läuft mit dem wöchentlichen Training.", rs_updated: "Studie: {time}",
    rs_ic_note: "IC: Rangkorrelation zwischen technischem Wert und späterer Rendite (0 = kein Zusammenhang; ab 0,05 bedeutsam).",
    rs_cont: "setzte sich fort", rs_rev: "drehte",
    rs_sum: "{m}: Stärke der technischen Analyse {ic} (mittelfristig). {share} der Schwankungen kamen aus Schocktagen; nach einem Schock {dir} der Kurs im Schnitt ({drift} in 20 Tagen). Technik-Gewicht: {w}.",
    m_crypto: "Krypto", m_us: "US-Aktien", m_bist: "Borsa Istanbul", m_commodity: "Rohstoffe", m_fx: "Devisen",
    ev_lehman: "Lehman-Pleite", ev_flash_crash: "Flash Crash", ev_us_downgrade: "US-Herabstufung", ev_china_crash: "China-Crash",
    ev_brexit: "Brexit-Votum", ev_tr_coup_attempt: "Putschversuch in der Türkei", ev_us_election_2016: "US-Wahl 2016", ev_volmageddon: "Volmageddon",
    ev_tr_lira_crisis: "Lira-Krise", ev_oil_price_war: "Ölpreiskrieg", ev_covid_crash: "COVID-Crash", ev_wti_negative: "WTI unter null",
    ev_vaccine: "Erstes Impfstoffergebnis", ev_tr_kkm: "Währungsgeschützte Einlagen (KKM)", ev_ukraine_war: "Russischer Einmarsch in die Ukraine", ev_terra_luna: "Terra/LUNA-Kollaps",
    ev_ftx: "FTX-Kollaps", ev_svb: "SVB-Pleite", ev_tr_election_2023: "Türkei-Wahl 2023", ev_btc_etf: "Start der Bitcoin-Spot-ETFs",
    ev_yen_carry: "Yen-Carry-Auflösung", ev_us_election_2024: "US-Wahl 2024", ev_tr_imamoglu: "Festnahme İmamoğlus", ev_tariffs: "US-Zollschock",
    ev_tariff_pause: "Zollpause",
  },
  fr: {
    nav_research: "Recherche", rs_title: "Comment les marchés bougent vraiment",
    rs_intro: "Chaque semaine, le modèle étudie tout l'historique de prix de chaque marché : ce que l'analyse technique a prédit, la part des variations venue de chocs d'actualité, comment les plus gros actifs ont entraîné le reste et ce qui s'est passé lors des grands événements. Chaque marché reçoit ensuite sa propre formule et son propre équilibre technique/actualités.",
    rs_proxy: "Un jour de choc est un jour dont la variation dépasse 3× la volatilité des 60 jours précédents ; il coïncide presque toujours avec une nouvelle. Les longues archives d'actualités ne sont pas gratuites, donc la force des actualités est mesurée par le comportement des prix après les chocs. Borsa Istanbul est mesurée en dollars.",
    rs_overview: "Vue d'ensemble par marché", rs_market: "Marché", rs_ta: "Puissance de l'analyse technique (IC)", rs_shock: "Variations des jours de choc",
    rs_weight: "Poids technique dans le score combiné", rs_formula: "Formule du modèle", rs_ctx: "Technique + contexte de marché", rs_base: "Technique seule",
    rs_leaders: "Plus gros actifs", rs_asset: "Actif", rs_ic_mid: "Puissance technique (moyen)", rs_hit: "Réussite technique / base", rs_foresaw: "Grands mouvements anticipés",
    rs_spy: "Chocs / an", rs_drift: "20 jours après un choc", rs_corr_mkt: "Bouge avec son marché", rs_lead_mkt: "Effet le lendemain",
    rs_cross: "Propagation entre actifs", rs_lead: "Meneur", rs_follow: "Suiveur", rs_same: "Corrélation du jour", rs_next: "Effet le lendemain (t)",
    rs_on_shock: "Les jours de choc du meneur, le suiveur a bougé de", rs_events: "Grands événements", rs_date: "Date", rs_event: "Événement", rs_moves: "Jour 0 · 20 jours suivants",
    rs_none: "L'étude n'a pas encore tourné. Elle tourne avec l'entraînement hebdomadaire.", rs_updated: "Étude : {time}",
    rs_ic_note: "IC : corrélation de rang entre le score technique et le rendement ultérieur (0 = aucun lien ; 0,05+ est significatif).",
    rs_cont: "a continué", rs_rev: "s'est retourné",
    rs_sum: "{m} : puissance de l'analyse technique {ic} (moyen terme). {share} des variations viennent des jours de choc ; après un choc le prix {dir} en moyenne ({drift} en 20 jours). Poids technique : {w}.",
    m_crypto: "Crypto", m_us: "Actions US", m_bist: "Borsa Istanbul", m_commodity: "Matières premières", m_fx: "Devises",
    ev_lehman: "Faillite de Lehman Brothers", ev_flash_crash: "Flash Crash", ev_us_downgrade: "Dégradation de la note US", ev_china_crash: "Krach chinois",
    ev_brexit: "Vote du Brexit", ev_tr_coup_attempt: "Tentative de coup d'État en Turquie", ev_us_election_2016: "Élection US 2016", ev_volmageddon: "Volmageddon",
    ev_tr_lira_crisis: "Crise de la livre turque", ev_oil_price_war: "Guerre des prix du pétrole", ev_covid_crash: "Krach du COVID", ev_wti_negative: "WTI sous zéro",
    ev_vaccine: "Premier résultat de vaccin", ev_tr_kkm: "Dépôts protégés (KKM)", ev_ukraine_war: "Invasion de l'Ukraine", ev_terra_luna: "Effondrement de Terra/LUNA",
    ev_ftx: "Effondrement de FTX", ev_svb: "Faillite de SVB", ev_tr_election_2023: "Élection turque 2023", ev_btc_etf: "Lancement des ETF Bitcoin",
    ev_yen_carry: "Dénouement du carry trade yen", ev_us_election_2024: "Élection US 2024", ev_tr_imamoglu: "Arrestation d'İmamoğlu", ev_tariffs: "Choc tarifaire US",
    ev_tariff_pause: "Pause tarifaire",
  },
  it: {
    nav_research: "Ricerca", rs_title: "Come si muovono davvero i mercati",
    rs_intro: "Ogni settimana il modello studia l'intera storia dei prezzi di ogni mercato: quanto ha previsto l'analisi tecnica, quanta parte delle oscillazioni è venuta da shock di notizie, come i maggiori asset hanno trascinato il resto e cosa è successo nei grandi eventi. Ogni mercato riceve poi la sua formula e il suo equilibrio tecnica/notizie.",
    rs_proxy: "Un giorno di shock è un giorno il cui movimento supera 3× la volatilità dei 60 giorni precedenti; coincide quasi sempre con una notizia. Archivi di notizie lunghi non sono gratuiti, quindi la forza delle notizie si misura da come si è comportato il prezzo dopo gli shock. Borsa Istanbul è misurata in dollari.",
    rs_overview: "Panoramica per mercato", rs_market: "Mercato", rs_ta: "Forza dell'analisi tecnica (IC)", rs_shock: "Oscillazioni dai giorni di shock",
    rs_weight: "Peso tecnico nel punteggio combinato", rs_formula: "Formula del modello", rs_ctx: "Tecnica + contesto di mercato", rs_base: "Solo tecnica",
    rs_leaders: "Maggiori asset", rs_asset: "Asset", rs_ic_mid: "Forza tecnica (medio)", rs_hit: "Successo tecnico / base", rs_foresaw: "Grandi movimenti anticipati",
    rs_spy: "Shock / anno", rs_drift: "20 giorni dopo uno shock", rs_corr_mkt: "Si muove col suo mercato", rs_lead_mkt: "Effetto il giorno dopo",
    rs_cross: "Contagio tra asset", rs_lead: "Guida", rs_follow: "Seguace", rs_same: "Correlazione del giorno", rs_next: "Effetto il giorno dopo (t)",
    rs_on_shock: "Nei giorni di shock della guida il seguace si è mosso", rs_events: "Grandi eventi", rs_date: "Data", rs_event: "Evento", rs_moves: "Giorno 0 · 20 giorni dopo",
    rs_none: "Lo studio non è ancora stato eseguito. Gira con l'addestramento settimanale.", rs_updated: "Studio: {time}",
    rs_ic_note: "IC: correlazione di rango tra punteggio tecnico e rendimento successivo (0 = nessun legame; 0,05+ è significativo).",
    rs_cont: "è proseguito", rs_rev: "si è invertito",
    rs_sum: "{m}: forza dell'analisi tecnica {ic} (medio termine). Il {share} delle oscillazioni è venuto dai giorni di shock; dopo uno shock il prezzo {dir} in media ({drift} in 20 giorni). Peso tecnico: {w}.",
    m_crypto: "Cripto", m_us: "Azioni USA", m_bist: "Borsa Istanbul", m_commodity: "Materie prime", m_fx: "Valute",
    ev_lehman: "Fallimento di Lehman Brothers", ev_flash_crash: "Flash Crash", ev_us_downgrade: "Declassamento USA", ev_china_crash: "Crollo cinese",
    ev_brexit: "Voto sulla Brexit", ev_tr_coup_attempt: "Tentato golpe in Turchia", ev_us_election_2016: "Elezioni USA 2016", ev_volmageddon: "Volmageddon",
    ev_tr_lira_crisis: "Crisi della lira", ev_oil_price_war: "Guerra dei prezzi del petrolio", ev_covid_crash: "Crollo da COVID", ev_wti_negative: "WTI sotto zero",
    ev_vaccine: "Primo risultato del vaccino", ev_tr_kkm: "Depositi protetti (KKM)", ev_ukraine_war: "Invasione dell'Ucraina", ev_terra_luna: "Crollo di Terra/LUNA",
    ev_ftx: "Crollo di FTX", ev_svb: "Fallimento di SVB", ev_tr_election_2023: "Elezioni turche 2023", ev_btc_etf: "Avvio degli ETF su Bitcoin",
    ev_yen_carry: "Chiusura del carry trade sullo yen", ev_us_election_2024: "Elezioni USA 2024", ev_tr_imamoglu: "Arresto di İmamoğlu", ev_tariffs: "Shock dei dazi USA",
    ev_tariff_pause: "Pausa dei dazi",
  },
  zh: {
    nav_research: "研究", rs_title: "市场究竟如何运动",
    rs_intro: "模型每周研究每个市场的全部价格历史：技术分析预测了多少，价格波动有多少来自新闻冲击，最大的资产如何带动市场其余部分，重大事件前后发生了什么。随后每个市场获得自己的公式和自己的技术/新闻权重。",
    rs_proxy: "冲击日：当日涨跌超过此前 60 天波动率 3 倍的交易日，几乎总伴随新闻或事件。免费的长期新闻档案不存在，因此新闻的力量用冲击之后的价格表现来衡量。伊斯坦布尔交易所以美元计价衡量。",
    rs_overview: "各市场概览", rs_market: "市场", rs_ta: "技术分析预测力 (IC)", rs_shock: "来自冲击日的波动",
    rs_weight: "综合评分中的技术权重", rs_formula: "模型公式", rs_ctx: "技术 + 市场背景", rs_base: "仅技术",
    rs_leaders: "最大资产", rs_asset: "资产", rs_ic_mid: "技术预测力（中期）", rs_hit: "技术命中 / 基准", rs_foresaw: "提前识别大行情",
    rs_spy: "每年冲击次数", rs_drift: "冲击后 20 天", rs_corr_mkt: "与市场同步", rs_lead_mkt: "次日对市场的影响",
    rs_cross: "资产间的传导", rs_lead: "领先者", rs_follow: "跟随者", rs_same: "当日相关性", rs_next: "次日影响 (t)",
    rs_on_shock: "领先者冲击日跟随者的涨跌", rs_events: "重大事件", rs_date: "日期", rs_event: "事件", rs_moves: "当日 · 之后 20 天",
    rs_none: "研究尚未运行，将随每周模型训练运行。", rs_updated: "研究时间：{time}",
    rs_ic_note: "IC：技术评分与之后收益的秩相关（0 = 无关系；0.05 以上即有意义）。",
    rs_cont: "继续同向", rs_rev: "反转",
    rs_sum: "{m}：技术分析预测力 {ic}（中期）。{share} 的价格波动来自冲击日；冲击后价格平均{dir}（20 天 {drift}）。技术权重：{w}。",
    m_crypto: "加密货币", m_us: "美股", m_bist: "伊斯坦布尔交易所", m_commodity: "大宗商品", m_fx: "外汇",
    ev_lehman: "雷曼兄弟破产", ev_flash_crash: "闪电崩盘", ev_us_downgrade: "美国信用评级下调", ev_china_crash: "中国股灾",
    ev_brexit: "英国脱欧公投", ev_tr_coup_attempt: "土耳其未遂政变", ev_us_election_2016: "2016 美国大选", ev_volmageddon: "波动率末日",
    ev_tr_lira_crisis: "里拉危机", ev_oil_price_war: "石油价格战", ev_covid_crash: "新冠崩盘", ev_wti_negative: "WTI 跌破零",
    ev_vaccine: "首个疫苗结果", ev_tr_kkm: "汇率保护存款 (KKM)", ev_ukraine_war: "俄罗斯入侵乌克兰", ev_terra_luna: "Terra/LUNA 崩溃",
    ev_ftx: "FTX 崩溃", ev_svb: "硅谷银行倒闭", ev_tr_election_2023: "2023 土耳其大选", ev_btc_etf: "比特币现货 ETF 上市",
    ev_yen_carry: "日元套利平仓", ev_us_election_2024: "2024 美国大选", ev_tr_imamoglu: "伊马莫卢被拘", ev_tariffs: "美国关税冲击",
    ev_tariff_pause: "关税暂停",
  },
};
for (const [l, d] of Object.entries(RS_TXT)) if (I18N.LANGS[l]) Object.assign(I18N.LANGS[l][2], d, { g_us: d.m_us, g_bist: d.m_bist });


// İndikatör kombinasyonları bölümü (research/combos.py -> data/combos.json)
const RS_CMB = {
  en: { rs_cmb_title: "Which indicators work in which market", rs_cmb_intro: "All 11 indicators were tested on each market's history. The first 70% of the data picks the most consistent combination, the last 30% checks it on data it never saw. A combination is used only if it beats the standard mix there; otherwise the standard mix stays.", rs_cmb_h: "Horizon", rs_cmb_used: "Indicators in the score", rs_cmb_ic: "Test IC (chosen / standard)", rs_cmb_years: "Years with positive IC", rs_cmb_std: "Standard mix (no combination beat it)" },
  tr: { rs_cmb_title: "Hangi piyasada hangi indikatörler işe yarıyor", rs_cmb_intro: "11 indikatörün hepsi her piyasanın geçmişinde denendi. Verinin ilk %70'i en tutarlı kombinasyonu seçer, son %30'u onu hiç görmediği veride sınar. Kombinasyon yalnızca orada standart karışımı geçerse kullanılır; geçemezse standart karışım kalır.", rs_cmb_h: "Vade", rs_cmb_used: "Skora giren indikatörler", rs_cmb_ic: "Test IC (seçilen / standart)", rs_cmb_years: "IC'nin pozitif olduğu yıllar", rs_cmb_std: "Standart karışım (hiçbir kombinasyon geçemedi)" },
  es: { rs_cmb_title: "Qué indicadores funcionan en cada mercado", rs_cmb_intro: "Los 11 indicadores se probaron en la historia de cada mercado. El primer 70 % de los datos elige la combinación más consistente y el último 30 % la comprueba en datos que nunca vio. Solo se usa si supera allí a la mezcla estándar; si no, se queda la estándar.", rs_cmb_h: "Plazo", rs_cmb_used: "Indicadores en la puntuación", rs_cmb_ic: "IC de prueba (elegida / estándar)", rs_cmb_years: "Años con IC positivo", rs_cmb_std: "Mezcla estándar (ninguna combinación la superó)" },
  de: { rs_cmb_title: "Welche Indikatoren in welchem Markt funktionieren", rs_cmb_intro: "Alle 11 Indikatoren wurden an der Historie jedes Marktes getestet. Die ersten 70 % der Daten wählen die beständigste Kombination, die letzten 30 % prüfen sie an ungesehenen Daten. Sie wird nur genutzt, wenn sie dort die Standardmischung schlägt; sonst bleibt die Standardmischung.", rs_cmb_h: "Zeitraum", rs_cmb_used: "Indikatoren im Wert", rs_cmb_ic: "Test-IC (gewählt / Standard)", rs_cmb_years: "Jahre mit positivem IC", rs_cmb_std: "Standardmischung (keine Kombination war besser)" },
  fr: { rs_cmb_title: "Quels indicateurs fonctionnent sur quel marché", rs_cmb_intro: "Les 11 indicateurs ont été testés sur l'historique de chaque marché. Les premiers 70 % des données choisissent la combinaison la plus constante, les 30 % restants la vérifient sur des données jamais vues. Elle n'est utilisée que si elle y bat le mélange standard ; sinon le mélange standard reste.", rs_cmb_h: "Horizon", rs_cmb_used: "Indicateurs du score", rs_cmb_ic: "IC de test (choisi / standard)", rs_cmb_years: "Années avec IC positif", rs_cmb_std: "Mélange standard (aucune combinaison ne l'a battu)" },
  it: { rs_cmb_title: "Quali indicatori funzionano in quale mercato", rs_cmb_intro: "Tutti gli 11 indicatori sono stati testati sulla storia di ogni mercato. Il primo 70% dei dati sceglie la combinazione più costante, l'ultimo 30% la verifica su dati mai visti. Viene usata solo se lì batte il mix standard; altrimenti resta il mix standard.", rs_cmb_h: "Orizzonte", rs_cmb_used: "Indicatori nel punteggio", rs_cmb_ic: "IC di test (scelto / standard)", rs_cmb_years: "Anni con IC positivo", rs_cmb_std: "Mix standard (nessuna combinazione l'ha battuto)" },
  zh: { rs_cmb_title: "哪些指标在哪个市场有效", rs_cmb_intro: "全部 11 个指标都在每个市场的历史数据上测试过。前 70% 的数据用来挑选最稳定的组合，后 30% 用从未见过的数据检验。只有在检验期优于标准组合时才会采用，否则保留标准组合。", rs_cmb_h: "周期", rs_cmb_used: "计入评分的指标", rs_cmb_ic: "检验 IC（所选 / 标准）", rs_cmb_years: "IC 为正的年份比例", rs_cmb_std: "标准组合（没有组合优于它）" },
};
for (const [l, d] of Object.entries(RS_CMB)) if (I18N.LANGS[l]) Object.assign(I18N.LANGS[l][2], d);
function rsComboPanel(C) {
  if (!C || !C.markets) return null;
  const p = el("section", "panel"); p.append(el("h2", "", t("rs_cmb_title")), el("p", "muted rs-note", t("rs_cmb_intro")));
  for (const [m, hz] of Object.entries(C.markets)) {
    p.append(el("h3", "", t("m_" + m)));
    p.append(rsTable([t("rs_cmb_h"), t("rs_cmb_used"), t("rs_cmb_ic"), t("rs_cmb_years")], ["kisa", "orta", "uzun"].filter((k) => hz[k]).map((k) => {
      const x = hz[k], cell = el("div", "used-chips rs-chips");
      if (x.chosen) Object.keys(x.weights).forEach((c) => cell.append(el("span", "uchip", t("ic_" + c))));
      else cell.append(el("span", "muted", t("rs_cmb_std")));
      return [t("h_" + k), cell, (x.chosen ? rsIc(x.ic_test) : rsIc(x.default_ic_test)) + " / " + rsIc(x.default_ic_test), rsPct(x.years_pos)];
    })));
  }
  return p;
}

// Model formülü bölümü (research/train.py -> data/model.json): her piyasa ve vadede hangi değişkenler seçildi
const RS_MDL = {
  en: { rs_mdl_title: "What goes into the model", rs_mdl_intro: "Besides technical indicators and news, every week the model tests extra variables on each market's history: relative strength (where the asset ranks among its market), market breadth (how many assets in the market are rising) and the statistical regime of returns (skew, autocorrelation, trend efficiency, biggest move, distance from the low, volatility of volatility). Each one is kept only where it improved ranking on data the model had not seen. Calendar effects, volume and macro gauges (gold, oil, yen, dollar, S&P volatility, Bitcoin, Nasdaq/S&P, copper/gold) were also tested and did not hold up, so they are not used.", rs_mdl_vars: "Variables", rs_mdl_rule: "Signal rule", rs_mdl_auc: "Ranking power (AUC)", rs_mdl_ok: "Reliable signals", v_tech: "Technical", v_ctx: "Market context", v_xs: "Relative strength", v_brd: "Market breadth", v_stat: "Statistical regime", rule_q: "Relative (top/bottom 25%)", rule_t: "Fixed threshold", rs_mdl_none: "none", rs_mdl_auc_note: "AUC 0.50 = coin flip; above it, the model puts assets that later rose ahead of those that fell." },
  tr: { rs_mdl_title: "Modele neler giriyor", rs_mdl_intro: "Teknik indikatörler ve haberlerin yanında model her hafta her piyasanın geçmişinde ek değişkenleri dener: göreli güç (varlığın kendi piyasasında kaçıncı sırada olduğu), piyasa genişliği (piyasada kaç varlığın yükseldiği) ve getirilerin istatistiksel rejimi (çarpıklık, otokorelasyon, trend verimliliği, en büyük hareket, dipten uzaklık, oynaklığın oynaklığı). Her biri yalnızca modelin görmediği veride sıralamayı iyileştirdiği yerde tutulur. Takvim etkileri, hacim ve makro göstergeler (altın, petrol, yen, dolar, S&P oynaklığı, Bitcoin, Nasdaq/S&P, bakır/altın) de denendi; tutarlı fayda vermedikleri için kullanılmıyor.", rs_mdl_vars: "Değişkenler", rs_mdl_rule: "Sinyal kuralı", rs_mdl_auc: "Sıralama gücü (AUC)", rs_mdl_ok: "Güvenilir sinyaller", v_tech: "Teknik", v_ctx: "Piyasa bağlamı", v_xs: "Göreli güç", v_brd: "Piyasa genişliği", v_stat: "İstatistiksel rejim", rule_q: "Göreli (üst/alt %25)", rule_t: "Sabit eşik", rs_mdl_none: "yok", rs_mdl_auc_note: "AUC 0,50 = yazı tura; üstü, modelin sonradan yükselenleri düşenlerin önüne koyduğu anlamına gelir." },
  es: { rs_mdl_title: "Qué entra en el modelo", rs_mdl_intro: "Además de los indicadores técnicos y las noticias, cada semana el modelo prueba variables extra en la historia de cada mercado: fuerza relativa (el puesto del activo dentro de su mercado), amplitud de mercado (cuántos activos suben) y el régimen estadístico de los rendimientos (asimetría, autocorrelación, eficiencia de tendencia, mayor movimiento, distancia al mínimo, volatilidad de la volatilidad). Cada una se mantiene solo donde mejoró la ordenación en datos que el modelo no había visto. También se probaron efectos de calendario, volumen e indicadores macro (oro, petróleo, yen, dólar, volatilidad del S&P, Bitcoin, Nasdaq/S&P, cobre/oro) y no se sostuvieron, así que no se usan.", rs_mdl_vars: "Variables", rs_mdl_rule: "Regla de señal", rs_mdl_auc: "Poder de ordenación (AUC)", rs_mdl_ok: "Señales fiables", v_tech: "Técnico", v_ctx: "Contexto de mercado", v_xs: "Fuerza relativa", v_brd: "Amplitud de mercado", v_stat: "Régimen estadístico", rule_q: "Relativa (25 % superior/inferior)", rule_t: "Umbral fijo", rs_mdl_none: "ninguna", rs_mdl_auc_note: "AUC 0,50 = cara o cruz; por encima, el modelo pone los activos que luego subieron por delante de los que bajaron." },
  de: { rs_mdl_title: "Was ins Modell einfließt", rs_mdl_intro: "Neben technischen Indikatoren und Nachrichten testet das Modell jede Woche zusätzliche Variablen an der Historie jedes Marktes: relative Stärke (Rang des Werts in seinem Markt), Marktbreite (wie viele Werte steigen) und das statistische Regime der Renditen (Schiefe, Autokorrelation, Trendeffizienz, größte Bewegung, Abstand vom Tief, Volatilität der Volatilität). Jede bleibt nur dort, wo sie die Rangfolge auf ungesehenen Daten verbessert hat. Kalendereffekte, Volumen und Makrogrößen (Gold, Öl, Yen, Dollar, S&P-Volatilität, Bitcoin, Nasdaq/S&P, Kupfer/Gold) wurden ebenfalls getestet und hielten nicht stand; sie werden nicht genutzt.", rs_mdl_vars: "Variablen", rs_mdl_rule: "Signalregel", rs_mdl_auc: "Rangfolgekraft (AUC)", rs_mdl_ok: "Verlässliche Signale", v_tech: "Technik", v_ctx: "Marktkontext", v_xs: "Relative Stärke", v_brd: "Marktbreite", v_stat: "Statistisches Regime", rule_q: "Relativ (oberste/unterste 25 %)", rule_t: "Feste Schwelle", rs_mdl_none: "keine", rs_mdl_auc_note: "AUC 0,50 = Münzwurf; darüber stellt das Modell später gestiegene Werte vor gefallene." },
  fr: { rs_mdl_title: "Ce qui entre dans le modèle", rs_mdl_intro: "En plus des indicateurs techniques et des actualités, le modèle teste chaque semaine des variables supplémentaires sur l'historique de chaque marché : force relative (rang de l'actif dans son marché), largeur du marché (combien d'actifs montent) et régime statistique des rendements (asymétrie, autocorrélation, efficacité de tendance, plus gros mouvement, distance au plus bas, volatilité de la volatilité). Chacune n'est gardée que là où elle a amélioré le classement sur des données jamais vues. Les effets calendaires, le volume et les indicateurs macro (or, pétrole, yen, dollar, volatilité du S&P, Bitcoin, Nasdaq/S&P, cuivre/or) ont aussi été testés sans tenir ; ils ne sont pas utilisés.", rs_mdl_vars: "Variables", rs_mdl_rule: "Règle de signal", rs_mdl_auc: "Pouvoir de classement (AUC)", rs_mdl_ok: "Signaux fiables", v_tech: "Technique", v_ctx: "Contexte de marché", v_xs: "Force relative", v_brd: "Largeur du marché", v_stat: "Régime statistique", rule_q: "Relative (25 % haut/bas)", rule_t: "Seuil fixe", rs_mdl_none: "aucun", rs_mdl_auc_note: "AUC 0,50 = pile ou face ; au-dessus, le modèle place les actifs qui ont monté devant ceux qui ont baissé." },
  it: { rs_mdl_title: "Cosa entra nel modello", rs_mdl_intro: "Oltre agli indicatori tecnici e alle notizie, ogni settimana il modello prova variabili extra sulla storia di ogni mercato: forza relativa (la posizione dell'asset nel suo mercato), ampiezza di mercato (quanti asset salgono) e il regime statistico dei rendimenti (asimmetria, autocorrelazione, efficienza del trend, movimento maggiore, distanza dal minimo, volatilità della volatilità). Ognuna resta solo dove ha migliorato l'ordinamento su dati mai visti. Anche effetti di calendario, volume e indicatori macro (oro, petrolio, yen, dollaro, volatilità dell'S&P, Bitcoin, Nasdaq/S&P, rame/oro) sono stati provati senza reggere; non vengono usati.", rs_mdl_vars: "Variabili", rs_mdl_rule: "Regola del segnale", rs_mdl_auc: "Capacità di ordinamento (AUC)", rs_mdl_ok: "Segnali affidabili", v_tech: "Tecnica", v_ctx: "Contesto di mercato", v_xs: "Forza relativa", v_brd: "Ampiezza di mercato", v_stat: "Regime statistico", rule_q: "Relativa (25% alto/basso)", rule_t: "Soglia fissa", rs_mdl_none: "nessuno", rs_mdl_auc_note: "AUC 0,50 = testa o croce; sopra, il modello mette davanti gli asset poi saliti rispetto a quelli scesi." },
  zh: { rs_mdl_title: "模型使用了哪些变量", rs_mdl_intro: "除技术指标和新闻外，模型每周还会在每个市场的历史数据上测试额外变量：相对强度（资产在本市场中的排名）、市场广度（市场中上涨资产的比例）以及收益的统计状态（偏度、自相关、趋势效率、最大单期波动、距低点距离、波动率的波动）。只有在模型未见过的数据上改善了排序的变量才会保留。日历效应、成交量和宏观指标（黄金、原油、日元、美元、标普波动率、比特币、纳斯达克/标普、铜/金）也测试过，但效果不稳定，因此未采用。", rs_mdl_vars: "变量", rs_mdl_rule: "信号规则", rs_mdl_auc: "排序能力 (AUC)", rs_mdl_ok: "可靠信号", v_tech: "技术", v_ctx: "市场背景", v_xs: "相对强度", v_brd: "市场广度", v_stat: "统计状态", rule_q: "相对（前/后 25%）", rule_t: "固定阈值", rs_mdl_none: "无", rs_mdl_auc_note: "AUC 0.50 = 抛硬币；高于此值表示模型把后来上涨的资产排在下跌资产之前。" },
};
for (const [l, d] of Object.entries(RS_MDL)) if (I18N.LANGS[l]) Object.assign(I18N.LANGS[l][2], d);
function rsModelPanel(M) {
  if (!M || !M.horizons) return null;
  const p = el("section", "panel"); p.append(el("h2", "", t("rs_mdl_title")), el("p", "muted rs-note", t("rs_mdl_intro")));
  for (const m of ["crypto", "us", "bist", "commodity", "fx"]) {
    const rows = ["kisa", "orta", "uzun"].filter((k) => M.horizons[k] && M.horizons[k].groups[m]).map((k) => {
      const g = M.horizons[k].groups[m], cell = el("div", "used-chips rs-chips");
      ["v_tech"].concat(g.market ? ["v_ctx"] : [], (g.ext || []).map((x) => "v_" + x)).forEach((x) => cell.append(el("span", "uchip", t(x))));
      const st = g.stats || {}, ok = ["long", "short"].filter((s) => st[s] && st[s].ok)
        .map((s) => (s === "long" ? "Long " : "Short ") + nf(st[s].hit, 1) + "% / " + nf(st[s].base, 1) + "%");
      return [t("h_" + k), cell, t(g.rule === "q" ? "rule_q" : "rule_t"), g.auc != null ? nf(g.auc, 3) : "–", ok.length ? ok.join(" · ") : t("rs_mdl_none")];
    });
    if (!rows.length) continue;
    p.append(el("h3", "", t("m_" + m)));
    p.append(rsTable([t("rs_cmb_h"), t("rs_mdl_vars"), t("rs_mdl_rule"), t("rs_mdl_auc"), t("rs_mdl_ok")], rows));
  }
  p.append(el("p", "muted rs-note", t("rs_mdl_auc_note")));
  return p;
}

let RS_DATA = null;
const rsLoad = () => (RS_DATA = RS_DATA || Promise.all([
  fetch("data/study.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  fetch("data/model.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  fetch("data/combos.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
]));
const rsPct = (v, d = 0) => (v == null ? "–" : nf(100 * v, d) + "%");
const rsSigned = (v, d = 1) => (v == null ? "–" : (v > 0 ? "+" : "") + nf(100 * v, d) + "%");
const rsIc = (v) => (v == null ? "–" : (v > 0 ? "+" : "") + nf(v, 3));
const rsName = (s) => { const k = typeof knownSummary === "function" && knownSummary(s); return (k && k.name) || s.replace(/\.IS$/, ""); };
function rsTable(head, rows) {
  const tb = el("table", "rs-table"), hr = el("tr");
  head.forEach((h) => hr.append(el("th", "", h)));
  tb.append(hr);
  rows.forEach((r) => { const tr = el("tr"); r.forEach((c, i) => { const td = el("td", i ? "num" : ""); td.append(c == null ? "–" : c); tr.append(td); }); tb.append(tr); });
  const box = el("div", "scroll"); box.append(tb);
  return box;
}
function rsColored(v, txt) { const s = el("span", v > 0 ? "up" : v < 0 ? "down" : "muted", txt); return s; }

function renderResearch() {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const head = el("div", "sec market-head"); head.append(el("h2", "", t("rs_title"))); v.append(head);
  v.append(el("p", "", t("rs_intro")));
  const body = el("div"); body.append(el("p", "muted", t("loading")));
  v.append(body);
  rsLoad().then(([S, M, C]) => {
    if (location.hash !== "#/arastirma") return;
    body.replaceChildren();
    if (!S || !S.markets) { body.append(el("div", "banner", t("rs_none"))); return; }
    const p0 = el("p", "muted rs-note", t("rs_proxy") + " " + t("rs_ic_note")); body.append(p0);
    body.append(el("p", "muted", t("rs_updated", { time: time(S.generated_at) })));
    // özet
    const ov = el("section", "panel"); ov.append(el("h2", "", t("rs_overview")));
    const rows = [];
    for (const [m, d] of Object.entries(S.markets)) {
      const b = d.blend || {}, fm = M && M.horizons ? ["kisa", "orta", "uzun"].map((k) => (M.horizons[k] && M.horizons[k].groups[m] && M.horizons[k].groups[m].market ? "●" : "○")).join(" ") : "–";
      const w = ["kisa", "orta", "uzun"].map((k) => (b[k] ? Math.round(100 * b[k].tech) + "%" : "–")).join(" · ");
      rows.push([t("m_" + m), ["kisa", "orta", "uzun"].map((k) => rsIc(d.ta_ic && d.ta_ic[k])).join(" · "), rsPct(d.shock_share), w, fm]);
    }
    ov.append(rsTable([t("rs_market"), t("rs_ta") + " — " + [t("h_kisa"), t("h_orta"), t("h_uzun")].join(" · "), t("rs_shock"), t("rs_weight"), t("rs_formula") + " (● " + t("rs_ctx") + ", ○ " + t("rs_base") + ")"], rows));
    body.append(ov);
    const cp = rsComboPanel(C); if (cp) body.append(cp);
    const mp = rsModelPanel(M); if (mp) body.append(mp);
    // piyasa piyasa
    for (const [m, d] of Object.entries(S.markets)) {
      const p = el("section", "panel"); p.append(el("h2", "", t("m_" + m)));
      const lead = Object.entries(d.leaders || {});
      const first = lead[0] && lead[0][1];
      const ic = d.ta_ic && d.ta_ic.orta, w = d.blend && d.blend.orta;
      const drifts = lead.map(([, x]) => x.drift_20d).filter((x) => x != null);
      const drift = drifts.length ? drifts.reduce((a, b) => a + b, 0) / drifts.length : null;
      p.append(el("p", "", t("rs_sum", { m: t("m_" + m), ic: rsIc(ic), share: rsPct(d.shock_share), dir: t(drift != null && drift < 0 ? "rs_rev" : "rs_cont"),
        drift: rsSigned(drift), w: w ? Math.round(100 * w.prior) + "% → " + Math.round(100 * w.tech) + "%" : "–" })));
      if (first) {
        p.append(el("h3", "", t("rs_leaders")));
        p.append(rsTable([t("rs_asset"), t("rs_ic_mid"), t("rs_hit"), t("rs_foresaw"), t("rs_shock"), t("rs_spy"), t("rs_drift"), t("rs_corr_mkt"), t("rs_lead_mkt")],
          lead.map(([s, x]) => {
            const ta = (x.ta && x.ta.orta) || {}, tm = x.to_market || {};
            return [rsName(s), rsIc(ta.ic), ta.hit != null ? rsPct(ta.hit) + " / " + rsPct(ta.base) : "–", rsPct(x.ta_foresaw_big),
              rsPct(x.shock_share), x.shocks_per_year != null ? nf(x.shocks_per_year, 1) : "–",
              x.drift_20d != null ? rsColored(x.drift_20d, rsSigned(x.drift_20d) + (x.drift_t_20d != null ? " (t " + nf(x.drift_t_20d, 1) + ")" : "")) : "–",
              tm.corr != null ? nf(tm.corr, 2) : "–", tm.next_beta != null ? nf(tm.next_beta, 3) + " (t " + nf(tm.next_t, 1) + ")" : "–"];
          })));
      }
      body.append(p);
    }
    // yayılma
    if (S.cross && S.cross.length) {
      const c = el("section", "panel"); c.append(el("h2", "", t("rs_cross")));
      c.append(rsTable([t("rs_lead"), t("rs_follow"), t("rs_same"), t("rs_next"), t("rs_on_shock")],
        S.cross.map((x) => [rsName(x.lead), rsName(x.follow), nf(x.corr, 2), nf(x.next_beta, 3) + " (t " + nf(x.next_t, 1) + ")",
          x.shock_ratio != null ? "× " + nf(x.shock_ratio, 2) : "–"])));
      body.append(c);
    }
    // olaylar
    if (S.events && S.events.length) {
      const e = el("section", "panel"); e.append(el("h2", "", t("rs_events")));
      e.append(rsTable([t("rs_date"), t("rs_event"), t("rs_moves")], S.events.map((x) => {
        const cell = el("div", "rs-moves");
        for (const [s, r] of Object.entries(x.assets)) {
          const it = el("span", "rs-mv"); it.append(rsName(s) + " ", rsColored(r.d0, rsSigned(r.d0)), " · ", rsColored(r.d20, rsSigned(r.d20)));
          cell.append(it);
        }
        return [x.date, t("ev_" + x.key), cell];
      })));
      body.append(e);
    }
  });
}
