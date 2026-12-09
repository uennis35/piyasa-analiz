/* Portföy sayfası: Toplam / Spot / Marjin sekmeleri, kaldıraçlı (long/short) pozisyonlar ve varlık notları.
   Spot tablo extras.js'te, halka ve ekleme formu account.js'te çizilir; bu dosya onları sekmelere yerleştirir.
   Marjin pozisyonları "pf" listesinde { m: 1, id, s, n, g, side, lev, q, c } olarak durur ve hesapla eşitlenir. */
"use strict";

const PFM_TXT = {
  en: {
    pfm_tab_total: "Total", pfm_tab_spot: "Spot", pfm_tab_margin: "Margin",
    pfm_total_value: "Total value", pfm_spot_value: "Spot", pfm_margin_equity: "Margin equity", pfm_total_pl: "Total P/L", pfm_exposure: "Net exposure",
    pfm_margin_used: "Margin used", pfm_notional: "Position size", pfm_unrealized: "Unrealized P/L",
    pfm_col_type: "Type", pfm_spot: "Spot", pfm_long: "Long", pfm_short: "Short", pfm_col_lev: "Lev.", pfm_col_size: "Size", pfm_col_entry: "Entry",
    pfm_col_margin: "Margin", pfm_col_liq: "Liq. ≈", pfm_col_value: "Value", pfm_col_pl: "P/L",
    pfm_add_title: "Add a margin position", pfm_edit_title: "Edit margin position", pfm_side: "Side", pfm_lev: "Leverage (x)", pfm_size: "Size (units)",
    pfm_entry: "Entry price (optional)", pfm_save: "Save position", pfm_cancel: "Cancel", pfm_remove: "Remove",
    pfm_preview: "Margin {m} · Position {n} · Liquidation ≈ {l}", pfm_saved: "Position saved", pfm_removed: "Position removed",
    pfm_empty: "No margin positions yet. Add your long or short positions below.",
    pfm_all_empty: "Your portfolio is empty. Add holdings in the Spot tab and leveraged long/short positions in the Margin tab.",
    pfm_liq_note: "Liquidation prices are rough estimates for an isolated position without fees, funding or maintenance margin. Your exchange's figure will differ.",
    pfm_bad_lev: "Leverage must be between 1 and 200.", pfm_mix_total: "All holdings", pfm_mix_margin: "Margin positions by equity",
    pfm_w_liq: "{name} {side} {lev}x: price is only {p}% away from the estimated liquidation level.",
    pfm_w_lev: "{name} {side}: at {lev}x, a {p}% move against you wipes out the margin.",
    pfm_w_against: "The model's signal for {name} is {sig}, against your {side} position.",
    pfm_w_loss: "{name} {side} has lost {p}% of its margin.",
    pfn_title: "Holding notes", pfn_sub: "From the site's technical analysis and news scores. The most important points for and against each position.",
    pfn_for: "In favour", pfn_against: "Watch out", pfn_loading: "Reading the analysis…", pfn_none: "No clear factor right now.", pfn_fail: "Analysis for this asset couldn't be loaded.",
    pfn_news_pos: "News flow ({h}) is positive: {score} from {n} headlines", pfn_news_neg: "News flow ({h}) is negative: {score} from {n} headlines",
    pfn_theme_pos: "Supportive news theme: {theme}", pfn_theme_neg: "Negative news theme: {theme}",
    pfn_near_res: "Close to resistance at {lvl} ({p}% away)", pfn_near_sup: "Close to support at {lvl} ({p}% away)",
    pfn_model_long: "The model leans up (Long signal)", pfn_model_short: "The model leans down (Short signal)",
    pfn_overall: "{h}: {lab} ({score})", pfn_vol: "Volatile: average hourly move {p}%",
  },
  tr: {
    pfm_tab_total: "Toplam", pfm_tab_spot: "Spot", pfm_tab_margin: "Marjin",
    pfm_total_value: "Toplam değer", pfm_spot_value: "Spot", pfm_margin_equity: "Marjin özsermaye", pfm_total_pl: "Toplam K/Z", pfm_exposure: "Net pozisyon",
    pfm_margin_used: "Kullanılan teminat", pfm_notional: "Pozisyon büyüklüğü", pfm_unrealized: "Gerçekleşmemiş K/Z",
    pfm_col_type: "Tür", pfm_spot: "Spot", pfm_long: "Long", pfm_short: "Short", pfm_col_lev: "Kaldıraç", pfm_col_size: "Miktar", pfm_col_entry: "Giriş",
    pfm_col_margin: "Teminat", pfm_col_liq: "Likidasyon ≈", pfm_col_value: "Değer", pfm_col_pl: "K/Z",
    pfm_add_title: "Marjin pozisyonu ekle", pfm_edit_title: "Marjin pozisyonunu düzenle", pfm_side: "Yön", pfm_lev: "Kaldıraç (x)", pfm_size: "Miktar (adet)",
    pfm_entry: "Giriş fiyatı (isteğe bağlı)", pfm_save: "Pozisyonu kaydet", pfm_cancel: "Vazgeç", pfm_remove: "Sil",
    pfm_preview: "Teminat {m} · Pozisyon {n} · Likidasyon ≈ {l}", pfm_saved: "Pozisyon kaydedildi", pfm_removed: "Pozisyon silindi",
    pfm_empty: "Henüz marjin pozisyonu yok. Long ya da short pozisyonlarını aşağıdan ekleyebilirsin.",
    pfm_all_empty: "Portföyün boş. Spot sekmesinden varlıklarını, Marjin sekmesinden kaldıraçlı long/short pozisyonlarını ekleyebilirsin.",
    pfm_liq_note: "Likidasyon fiyatları; komisyon, fonlama ve bakım teminatı hesaba katılmadan, izole pozisyon için kaba tahmindir. Borsandaki değer farklı olur.",
    pfm_bad_lev: "Kaldıraç 1 ile 200 arasında olmalı.", pfm_mix_total: "Tüm varlıklar", pfm_mix_margin: "Özsermayeye göre marjin pozisyonları",
    pfm_w_liq: "{name} {side} {lev}x: fiyat tahmini likidasyon seviyesine yalnızca %{p} uzakta.",
    pfm_w_lev: "{name} {side}: {lev}x kaldıraçta aleyhine %{p}'lik bir hareket teminatın tamamını siler.",
    pfm_w_against: "Modelin {name} için sinyali {sig}; {side} pozisyonunun tersi yönünde.",
    pfm_w_loss: "{name} {side} teminatının %{p}'ini kaybetmiş durumda.",
    pfn_title: "Varlık notları", pfn_sub: "Sitenin teknik analizinden ve haber skorlarından. Her pozisyonun lehine ve aleyhine en önemli noktalar.",
    pfn_for: "Lehine", pfn_against: "Dikkat", pfn_loading: "Analiz okunuyor…", pfn_none: "Şu an belirgin bir etken yok.", pfn_fail: "Bu varlığın analizi yüklenemedi.",
    pfn_news_pos: "Haber akışı ({h}) olumlu: {n} haberden {score}", pfn_news_neg: "Haber akışı ({h}) olumsuz: {n} haberden {score}",
    pfn_theme_pos: "Destekleyen haber teması: {theme}", pfn_theme_neg: "Olumsuz haber teması: {theme}",
    pfn_near_res: "{lvl} direncine yakın (%{p} uzakta)", pfn_near_sup: "{lvl} desteğine yakın (%{p} uzakta)",
    pfn_model_long: "Model yukarı yönlü (Long sinyali)", pfn_model_short: "Model aşağı yönlü (Short sinyali)",
    pfn_overall: "{h}: {lab} ({score})", pfn_vol: "Oynak: saatlik ortalama hareket %{p}",
  },
  es: {
    pfm_tab_total: "Total", pfm_tab_spot: "Spot", pfm_tab_margin: "Margen",
    pfm_total_value: "Valor total", pfm_spot_value: "Spot", pfm_margin_equity: "Capital en margen", pfm_total_pl: "G/P total", pfm_exposure: "Exposición neta",
    pfm_margin_used: "Margen usado", pfm_notional: "Tamaño de posición", pfm_unrealized: "G/P no realizada",
    pfm_col_type: "Tipo", pfm_spot: "Spot", pfm_long: "Long", pfm_short: "Short", pfm_col_lev: "Apal.", pfm_col_size: "Cant.", pfm_col_entry: "Entrada",
    pfm_col_margin: "Margen", pfm_col_liq: "Liq. ≈", pfm_col_value: "Valor", pfm_col_pl: "G/P",
    pfm_add_title: "Añadir posición con margen", pfm_edit_title: "Editar posición con margen", pfm_side: "Lado", pfm_lev: "Apalancamiento (x)", pfm_size: "Cantidad (unidades)",
    pfm_entry: "Precio de entrada (opcional)", pfm_save: "Guardar posición", pfm_cancel: "Cancelar", pfm_remove: "Eliminar",
    pfm_preview: "Margen {m} · Posición {n} · Liquidación ≈ {l}", pfm_saved: "Posición guardada", pfm_removed: "Posición eliminada",
    pfm_empty: "Aún no hay posiciones con margen. Añade tus longs o shorts abajo.",
    pfm_all_empty: "Tu cartera está vacía. Añade activos en Spot y posiciones apalancadas long/short en Margen.",
    pfm_liq_note: "Los precios de liquidación son estimaciones aproximadas para una posición aislada, sin comisiones, financiación ni margen de mantenimiento. El de tu exchange será distinto.",
    pfm_bad_lev: "El apalancamiento debe estar entre 1 y 200.", pfm_mix_total: "Todos los activos", pfm_mix_margin: "Posiciones con margen por capital",
    pfm_w_liq: "{name} {side} {lev}x: el precio está a solo un {p}% del nivel de liquidación estimado.",
    pfm_w_lev: "{name} {side}: con {lev}x, un movimiento del {p}% en contra borra el margen.",
    pfm_w_against: "La señal del modelo para {name} es {sig}, contraria a tu posición {side}.",
    pfm_w_loss: "{name} {side} ha perdido el {p}% de su margen.",
    pfn_title: "Notas de los activos", pfn_sub: "Del análisis técnico del sitio y de las puntuaciones de noticias: lo más importante a favor y en contra de cada posición.",
    pfn_for: "A favor", pfn_against: "Cuidado", pfn_loading: "Leyendo el análisis…", pfn_none: "Ningún factor claro ahora.", pfn_fail: "No se pudo cargar el análisis de este activo.",
    pfn_news_pos: "Noticias ({h}) positivas: {score} de {n} titulares", pfn_news_neg: "Noticias ({h}) negativas: {score} de {n} titulares",
    pfn_theme_pos: "Tema de noticias favorable: {theme}", pfn_theme_neg: "Tema de noticias negativo: {theme}",
    pfn_near_res: "Cerca de la resistencia en {lvl} (a un {p}%)", pfn_near_sup: "Cerca del soporte en {lvl} (a un {p}%)",
    pfn_model_long: "El modelo apunta al alza (señal Long)", pfn_model_short: "El modelo apunta a la baja (señal Short)",
    pfn_overall: "{h}: {lab} ({score})", pfn_vol: "Volátil: movimiento horario medio {p}%",
  },
  de: {
    pfm_tab_total: "Gesamt", pfm_tab_spot: "Spot", pfm_tab_margin: "Margin",
    pfm_total_value: "Gesamtwert", pfm_spot_value: "Spot", pfm_margin_equity: "Margin-Eigenkapital", pfm_total_pl: "Gesamt G/V", pfm_exposure: "Netto-Exposure",
    pfm_margin_used: "Eingesetzte Margin", pfm_notional: "Positionsgröße", pfm_unrealized: "Unrealisierter G/V",
    pfm_col_type: "Art", pfm_spot: "Spot", pfm_long: "Long", pfm_short: "Short", pfm_col_lev: "Hebel", pfm_col_size: "Menge", pfm_col_entry: "Einstieg",
    pfm_col_margin: "Margin", pfm_col_liq: "Liq. ≈", pfm_col_value: "Wert", pfm_col_pl: "G/V",
    pfm_add_title: "Margin-Position hinzufügen", pfm_edit_title: "Margin-Position bearbeiten", pfm_side: "Richtung", pfm_lev: "Hebel (x)", pfm_size: "Menge (Stück)",
    pfm_entry: "Einstiegspreis (optional)", pfm_save: "Position speichern", pfm_cancel: "Abbrechen", pfm_remove: "Entfernen",
    pfm_preview: "Margin {m} · Position {n} · Liquidation ≈ {l}", pfm_saved: "Position gespeichert", pfm_removed: "Position entfernt",
    pfm_empty: "Noch keine Margin-Positionen. Füge unten deine Longs oder Shorts hinzu.",
    pfm_all_empty: "Dein Portfolio ist leer. Füge Werte unter Spot und gehebelte Long/Short-Positionen unter Margin hinzu.",
    pfm_liq_note: "Liquidationspreise sind grobe Schätzungen für eine isolierte Position ohne Gebühren, Funding oder Erhaltungsmargin. Der Wert deiner Börse weicht ab.",
    pfm_bad_lev: "Der Hebel muss zwischen 1 und 200 liegen.", pfm_mix_total: "Alle Werte", pfm_mix_margin: "Margin-Positionen nach Eigenkapital",
    pfm_w_liq: "{name} {side} {lev}x: Der Kurs ist nur {p} % vom geschätzten Liquidationsniveau entfernt.",
    pfm_w_lev: "{name} {side}: Bei {lev}x löscht eine Gegenbewegung von {p} % die Margin aus.",
    pfm_w_against: "Das Modellsignal für {name} ist {sig}, entgegen deiner {side}-Position.",
    pfm_w_loss: "{name} {side} hat {p} % der Margin verloren.",
    pfn_title: "Notizen zu den Werten", pfn_sub: "Aus der technischen Analyse und den Nachrichtenwerten der Seite: das Wichtigste für und gegen jede Position.",
    pfn_for: "Dafür", pfn_against: "Achtung", pfn_loading: "Analyse wird gelesen…", pfn_none: "Derzeit kein klarer Faktor.", pfn_fail: "Analyse für diesen Wert konnte nicht geladen werden.",
    pfn_news_pos: "Nachrichtenlage ({h}) positiv: {score} aus {n} Meldungen", pfn_news_neg: "Nachrichtenlage ({h}) negativ: {score} aus {n} Meldungen",
    pfn_theme_pos: "Stützendes Nachrichtenthema: {theme}", pfn_theme_neg: "Belastendes Nachrichtenthema: {theme}",
    pfn_near_res: "Nahe am Widerstand bei {lvl} ({p} % entfernt)", pfn_near_sup: "Nahe an der Unterstützung bei {lvl} ({p} % entfernt)",
    pfn_model_long: "Das Modell tendiert nach oben (Long-Signal)", pfn_model_short: "Das Modell tendiert nach unten (Short-Signal)",
    pfn_overall: "{h}: {lab} ({score})", pfn_vol: "Volatil: durchschnittliche Stundenbewegung {p} %",
  },
  fr: {
    pfm_tab_total: "Total", pfm_tab_spot: "Spot", pfm_tab_margin: "Marge",
    pfm_total_value: "Valeur totale", pfm_spot_value: "Spot", pfm_margin_equity: "Capital sur marge", pfm_total_pl: "G/P total", pfm_exposure: "Exposition nette",
    pfm_margin_used: "Marge utilisée", pfm_notional: "Taille de position", pfm_unrealized: "G/P latent",
    pfm_col_type: "Type", pfm_spot: "Spot", pfm_long: "Long", pfm_short: "Short", pfm_col_lev: "Levier", pfm_col_size: "Qté", pfm_col_entry: "Entrée",
    pfm_col_margin: "Marge", pfm_col_liq: "Liq. ≈", pfm_col_value: "Valeur", pfm_col_pl: "G/P",
    pfm_add_title: "Ajouter une position sur marge", pfm_edit_title: "Modifier la position sur marge", pfm_side: "Sens", pfm_lev: "Levier (x)", pfm_size: "Quantité (unités)",
    pfm_entry: "Prix d'entrée (facultatif)", pfm_save: "Enregistrer la position", pfm_cancel: "Annuler", pfm_remove: "Supprimer",
    pfm_preview: "Marge {m} · Position {n} · Liquidation ≈ {l}", pfm_saved: "Position enregistrée", pfm_removed: "Position supprimée",
    pfm_empty: "Aucune position sur marge pour l'instant. Ajoutez vos longs ou shorts ci-dessous.",
    pfm_all_empty: "Votre portefeuille est vide. Ajoutez des actifs dans Spot et des positions à levier long/short dans Marge.",
    pfm_liq_note: "Les prix de liquidation sont des estimations grossières pour une position isolée, sans frais, financement ni marge de maintenance. Celui de votre plateforme sera différent.",
    pfm_bad_lev: "Le levier doit être compris entre 1 et 200.", pfm_mix_total: "Tous les actifs", pfm_mix_margin: "Positions sur marge par capital",
    pfm_w_liq: "{name} {side} {lev}x : le prix n'est qu'à {p} % du niveau de liquidation estimé.",
    pfm_w_lev: "{name} {side} : à {lev}x, un mouvement de {p} % contre vous efface la marge.",
    pfm_w_against: "Le signal du modèle pour {name} est {sig}, à l'opposé de votre position {side}.",
    pfm_w_loss: "{name} {side} a perdu {p} % de sa marge.",
    pfn_title: "Notes sur les actifs", pfn_sub: "D'après l'analyse technique du site et les scores d'actualité : l'essentiel pour et contre chaque position.",
    pfn_for: "En faveur", pfn_against: "Attention", pfn_loading: "Lecture de l'analyse…", pfn_none: "Aucun facteur net pour l'instant.", pfn_fail: "Impossible de charger l'analyse de cet actif.",
    pfn_news_pos: "Actualité ({h}) positive : {score} sur {n} titres", pfn_news_neg: "Actualité ({h}) négative : {score} sur {n} titres",
    pfn_theme_pos: "Thème d'actualité favorable : {theme}", pfn_theme_neg: "Thème d'actualité défavorable : {theme}",
    pfn_near_res: "Proche de la résistance à {lvl} (à {p} %)", pfn_near_sup: "Proche du support à {lvl} (à {p} %)",
    pfn_model_long: "Le modèle penche à la hausse (signal Long)", pfn_model_short: "Le modèle penche à la baisse (signal Short)",
    pfn_overall: "{h} : {lab} ({score})", pfn_vol: "Volatil : mouvement horaire moyen {p} %",
  },
  it: {
    pfm_tab_total: "Totale", pfm_tab_spot: "Spot", pfm_tab_margin: "Margine",
    pfm_total_value: "Valore totale", pfm_spot_value: "Spot", pfm_margin_equity: "Capitale a margine", pfm_total_pl: "U/P totale", pfm_exposure: "Esposizione netta",
    pfm_margin_used: "Margine usato", pfm_notional: "Dimensione posizione", pfm_unrealized: "U/P non realizzato",
    pfm_col_type: "Tipo", pfm_spot: "Spot", pfm_long: "Long", pfm_short: "Short", pfm_col_lev: "Leva", pfm_col_size: "Qtà", pfm_col_entry: "Entrata",
    pfm_col_margin: "Margine", pfm_col_liq: "Liq. ≈", pfm_col_value: "Valore", pfm_col_pl: "U/P",
    pfm_add_title: "Aggiungi posizione a margine", pfm_edit_title: "Modifica posizione a margine", pfm_side: "Direzione", pfm_lev: "Leva (x)", pfm_size: "Quantità (unità)",
    pfm_entry: "Prezzo di entrata (facoltativo)", pfm_save: "Salva posizione", pfm_cancel: "Annulla", pfm_remove: "Rimuovi",
    pfm_preview: "Margine {m} · Posizione {n} · Liquidazione ≈ {l}", pfm_saved: "Posizione salvata", pfm_removed: "Posizione rimossa",
    pfm_empty: "Ancora nessuna posizione a margine. Aggiungi qui sotto i tuoi long o short.",
    pfm_all_empty: "Il tuo portafoglio è vuoto. Aggiungi asset in Spot e posizioni con leva long/short in Margine.",
    pfm_liq_note: "I prezzi di liquidazione sono stime approssimative per una posizione isolata, senza commissioni, funding o margine di mantenimento. Quello del tuo exchange sarà diverso.",
    pfm_bad_lev: "La leva deve essere tra 1 e 200.", pfm_mix_total: "Tutti gli asset", pfm_mix_margin: "Posizioni a margine per capitale",
    pfm_w_liq: "{name} {side} {lev}x: il prezzo è solo al {p}% dal livello di liquidazione stimato.",
    pfm_w_lev: "{name} {side}: con leva {lev}x, un movimento contrario del {p}% azzera il margine.",
    pfm_w_against: "Il segnale del modello per {name} è {sig}, contrario alla tua posizione {side}.",
    pfm_w_loss: "{name} {side} ha perso il {p}% del margine.",
    pfn_title: "Note sugli asset", pfn_sub: "Dall'analisi tecnica del sito e dai punteggi delle notizie: i punti più importanti a favore e contro ogni posizione.",
    pfn_for: "A favore", pfn_against: "Attenzione", pfn_loading: "Lettura dell'analisi…", pfn_none: "Nessun fattore chiaro al momento.", pfn_fail: "Impossibile caricare l'analisi di questo asset.",
    pfn_news_pos: "Notizie ({h}) positive: {score} da {n} titoli", pfn_news_neg: "Notizie ({h}) negative: {score} da {n} titoli",
    pfn_theme_pos: "Tema di notizie favorevole: {theme}", pfn_theme_neg: "Tema di notizie sfavorevole: {theme}",
    pfn_near_res: "Vicino alla resistenza a {lvl} (al {p}%)", pfn_near_sup: "Vicino al supporto a {lvl} (al {p}%)",
    pfn_model_long: "Il modello è orientato al rialzo (segnale Long)", pfn_model_short: "Il modello è orientato al ribasso (segnale Short)",
    pfn_overall: "{h}: {lab} ({score})", pfn_vol: "Volatile: movimento orario medio {p}%",
  },
  zh: {
    pfm_tab_total: "总览", pfm_tab_spot: "现货", pfm_tab_margin: "杠杆",
    pfm_total_value: "总价值", pfm_spot_value: "现货", pfm_margin_equity: "杠杆权益", pfm_total_pl: "总盈亏", pfm_exposure: "净敞口",
    pfm_margin_used: "已用保证金", pfm_notional: "仓位规模", pfm_unrealized: "未实现盈亏",
    pfm_col_type: "类型", pfm_spot: "现货", pfm_long: "做多", pfm_short: "做空", pfm_col_lev: "杠杆", pfm_col_size: "数量", pfm_col_entry: "开仓价",
    pfm_col_margin: "保证金", pfm_col_liq: "强平价≈", pfm_col_value: "价值", pfm_col_pl: "盈亏",
    pfm_add_title: "添加杠杆仓位", pfm_edit_title: "编辑杠杆仓位", pfm_side: "方向", pfm_lev: "杠杆（倍）", pfm_size: "数量（单位）",
    pfm_entry: "开仓价（可选）", pfm_save: "保存仓位", pfm_cancel: "取消", pfm_remove: "删除",
    pfm_preview: "保证金 {m} · 仓位 {n} · 强平价 ≈ {l}", pfm_saved: "仓位已保存", pfm_removed: "仓位已删除",
    pfm_empty: "还没有杠杆仓位。可在下方添加做多或做空仓位。",
    pfm_all_empty: "你的投资组合为空。在“现货”中添加资产，在“杠杆”中添加做多/做空仓位。",
    pfm_liq_note: "强平价为粗略估算，按逐仓计算，未计手续费、资金费率和维持保证金，与交易所数值会有差异。",
    pfm_bad_lev: "杠杆须在 1 到 200 之间。", pfm_mix_total: "全部资产", pfm_mix_margin: "按权益划分的杠杆仓位",
    pfm_w_liq: "{name} {side} {lev}倍：价格距估算强平价仅 {p}%。",
    pfm_w_lev: "{name} {side}：{lev}倍杠杆下，反向波动 {p}% 即亏光保证金。",
    pfm_w_against: "模型对 {name} 的信号是 {sig}，与你的{side}仓位相反。",
    pfm_w_loss: "{name} {side} 已亏损保证金的 {p}%。",
    pfn_title: "资产点评", pfn_sub: "依据本站技术分析和新闻评分，列出每个仓位最重要的有利与不利因素。",
    pfn_for: "有利", pfn_against: "注意", pfn_loading: "正在读取分析…", pfn_none: "目前没有明显因素。", pfn_fail: "无法加载该资产的分析。",
    pfn_news_pos: "新闻面（{h}）偏正面：{n} 条新闻，得分 {score}", pfn_news_neg: "新闻面（{h}）偏负面：{n} 条新闻，得分 {score}",
    pfn_theme_pos: "利好新闻主题：{theme}", pfn_theme_neg: "利空新闻主题：{theme}",
    pfn_near_res: "接近阻力位 {lvl}（相距 {p}%）", pfn_near_sup: "接近支撑位 {lvl}（相距 {p}%）",
    pfn_model_long: "模型偏向上涨（做多信号）", pfn_model_short: "模型偏向下跌（做空信号）",
    pfn_overall: "{h}：{lab}（{score}）", pfn_vol: "波动较大：平均每小时波动 {p}%",
  },
};
for (const [l, d] of Object.entries(PFM_TXT)) if (I18N.LANGS[l]) Object.assign(I18N.LANGS[l][2], d);

// ---------------------------------------------------------------- kayıt: spot ve marjin aynı listede
const PFM_GET = getPf, PFM_SET = setPf;
getPf = function () { return PFM_GET().filter((x) => x && !x.m); };  // eslint-disable-line no-global-assign
setPf = function (list) { PFM_SET(list.filter((x) => !x.m).concat(pfmList())); };  // eslint-disable-line no-global-assign
function pfmList() { return PFM_GET().filter((x) => x && x.m); }
function pfmSave(list) { PFM_SET(getPf().concat(list)); }

// Bir marjin pozisyonunun hesapları (varlığın kendi para biriminde)
function pfmCalc(it) {
  const p = curPrice(it.s), lev = Math.max(1, +it.lev || 1), dir = it.side === "short" ? -1 : 1;
  const notional0 = it.q * it.c, margin = notional0 / lev;
  const pl = p != null ? dir * it.q * (p - it.c) : null;
  const liq = dir > 0 ? it.c * (1 - 1 / lev) : it.c * (1 + 1 / lev);
  const liqDist = p != null && p > 0 ? (dir > 0 ? (p - liq) / p : (liq - p) / p) * 100 : null;
  return { p, lev, dir, margin, notional: p != null ? it.q * p : notional0, pl, plm: pl != null && margin ? 100 * pl / margin : null,
    equity: pl != null ? margin + pl : margin, liq, liqDist, from: nativeCcy(it.s, it.g), est: p == null };
}
const pfmSideTxt = (it) => (it.side === "short" ? t("pfm_short") : t("pfm_long"));
const pfmLabel = (it) => `${String(it.n || it.s).replace(/[\s,.;:-]+$/, "")} · ${it.lev}x ${pfmSideTxt(it)}`;

// Toplamlar: seçili para biriminde
function pfmTotals() {
  const S = pfTotals();
  let spot = 0, spotCost = 0, mEq = 0, mMargin = 0, mPl = 0, expo = 0, mDay = 0;
  S.rows.forEach((r) => { const v = r.v != null ? convert(r.v, r.from) : null, c = convert(r.c, r.from); if (v != null) { spot += v; expo += v; } if (c != null && v != null) spotCost += c; });
  const rows = pfmList().map((it) => {
    const k = pfmCalc(it), cv = (x) => (x == null ? null : convert(x, k.from));
    const eq = cv(k.equity), mg = cv(k.margin), pl = cv(k.pl), nt = cv(k.notional);
    if (eq != null) mEq += eq; if (mg != null) mMargin += mg; if (pl != null) mPl += pl; if (nt != null) expo += k.dir * nt;
    const sm = pfSummary(it.s);  // bugünkü değişim: bugün açıldıysa girişten, değilse önceki kapanıştan
    const day = k.p == null ? null : it.d && it.d === pfToday() ? k.pl : sm && sm.change_pct != null ? k.dir * it.q * (k.p - k.p / (1 + sm.change_pct / 100)) : null;
    if (day != null) mDay += cv(day) || 0;
    return { it, k, eq, mg, pl, nt };
  });
  return { S, rows, spot, spotCost, spotPl: spot - spotCost, mEq, mMargin, mPl, mDay, total: spot + mEq, totalPl: spot - spotCost + mPl, totalDay: S.day + mDay, expo };
}

// ---------------------------------------------------------------- sekmeli sayfa
let PFM_TAB = store.get("pfTab") || "total";
const PFX_RENDER2 = renderPortfolio;  // account.js'in spot görünümü (tablo + halka + ekleme formu)
renderPortfolio = function () {  // eslint-disable-line no-global-assign
  const all = PFM_GET().length;
  if (PFM_TAB === "spot") { PFX_RENDER2(); pfmDecorate("spot"); return; }
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const head = el("div", "sec market-head"); head.append(el("h2", "", t("pf_title"))); v.append(head);
  if (PFM_TAB === "margin") renderMargin(v);
  else if (!all) { const p = el("section", "panel"); p.append(el("p", "", t("pfm_all_empty"))); v.append(p); }
  else renderTotal(v);
  pfmDecorate(PFM_TAB);
};
// Sekme çubuğu ve notlar: her görünümde başlığın altına
function pfmDecorate(tab) {
  const v = $("view"), head = v.querySelector(".market-head");
  const seg = el("div", "seg pfm-tabs"); seg.setAttribute("role", "tablist");
  [["total", "pfm_tab_total"], ["spot", "pfm_tab_spot"], ["margin", "pfm_tab_margin"]].forEach(([k, lab]) => {
    const b = el("button", "", t(lab)); b.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-pressed", tab === k); b.setAttribute("aria-selected", tab === k);
    b.onclick = () => { PFM_TAB = k; store.set("pfTab", k); renderPortfolio(); };
    seg.append(b);
  });
  if (head) head.append(seg);
  if (tab === "spot") {
    const old = v.querySelector(".pfx-notes");
    if (getPf().length) { const n = pfnPanel("spot"); if (old) old.replaceWith(n); else (v.querySelector(".pfx-mix") || v.querySelector("#pfStats") || head).after(n); }
    else if (old) old.remove();
  }
}

function pfmStat(lab, val, cls) { const d = el("div", "stat"); d.append(el("span", "muted", lab), el("b", cls || "num", val)); return d; }
function pfmStatsBox(tab, T) {
  const box = el("div", "pf-stats");
  if (tab === "margin") box.append(pfmStat(t("pfm_margin_equity"), pfMoney(T.mEq)), pfmStat(t("pfm_margin_used"), pfMoney(T.mMargin)),
    pfmStat(t("pfm_unrealized"), plText(T.mPl, T.mMargin ? 100 * T.mPl / T.mMargin : null), plClass(T.mPl)), pfmStat(t("pfm_notional"), pfMoney(T.rows.reduce((s, x) => s + (x.nt || 0), 0))));
  else box.append(pfmStat(t("pfm_total_value"), pfMoney(T.total)), pfmStat(t("pfm_spot_value"), pfMoney(T.spot)), pfmStat(t("pfm_margin_equity"), pfMoney(T.mEq)),
    pfmStat(t("pfm_total_pl"), plText(T.totalPl, null), plClass(T.totalPl)), pfmStat(t("pfm_exposure"), pfMoney(T.expo)));
  return box;
}

function renderTotal(v) {
  const T = pfmTotals();
  const sp = el("section", "panel"); sp.id = "pfmStats"; sp.append(pfmStatsBox("total", T)); v.append(sp);
  // Halka: spot değer + marjin özsermaye
  const slices = [];
  T.S.rows.forEach((r) => { let val = r.v != null ? convert(r.v, r.from) : null, est = false; if (val == null && r.c > 0) { val = convert(r.c, r.from); est = true; } if (val > 0) slices.push({ key: pfKey(r.it), name: String(r.it.n || r.it.s).replace(/[\s,.;:-]+$/, ""), val, est }); });
  T.rows.forEach((x) => { if (x.eq > 0) slices.push({ key: "m:" + x.it.id, name: pfmLabel(x.it), val: x.eq, est: x.k.est }); });
  slices.sort((a, b) => b.val - a.val);
  const tot = slices.reduce((s, x) => s + x.val, 0);
  pfxColorize(slices, PFM_GET().map((x) => (x.m ? "m:" + x.id : pfKey(x))));
  const d = pfxDonut({ slices, total: tot }); if (d) { d.querySelector("h2").textContent = t("pfm_mix_total"); v.append(d); }
  // Tüm pozisyonlar tek tabloda
  const lp = el("section", "panel"), tb = el("table", "pf-table pfm-table"), hr = el("tr");
  ["pf_col_asset", "pfm_col_type", "pfm_col_value", "pfm_col_pl"].forEach((k) => hr.append(el("th", "", t(k)))); tb.append(hr);
  T.S.rows.forEach((r) => {
    const tr = el("tr"), nm = el("td", "pf-name"), a = el("a", "", r.it.n || r.it.s); a.href = "#/s/" + encodeURIComponent(r.it.s); nm.append(a);
    if (r.it.w) { const b = el("span", "wal-badge", t("wal_badge")); b.title = r.it.w; nm.append(" ", b); }
    tr.append(nm, el("td", "", t("pfm_spot")), el("td", "num", r.v != null ? money(r.v, r.it.s, r.it.g) : "–"), el("td", "pf-pl " + plClass(r.pl), r.plp != null ? pct(Math.round(r.plp * 100) / 100) : "–"));
    tb.append(tr);
  });
  T.rows.forEach((x) => {
    const tr = el("tr"), nm = el("td", "pf-name"), a = el("a", "", x.it.n || x.it.s); a.href = "#/s/" + encodeURIComponent(x.it.s); nm.append(a);
    const ty = el("td"); ty.append(el("span", "pfm-side " + x.it.side, `${x.it.lev}x ${pfmSideTxt(x.it)}`));
    tr.append(nm, ty, el("td", "num", money(x.k.equity, x.it.s, x.it.g)), el("td", "pf-pl " + plClass(x.k.pl), x.k.plm != null ? pct(Math.round(x.k.plm * 100) / 100) : "–"));
    tb.append(tr);
  });
  const sc = el("div", "scroll"); sc.append(tb); lp.append(sc); v.append(lp);
  v.append(pfnPanel("total"));
  v.append(el("p", "muted pf-note", ACC.user ? t("acc_synced") : t("pf_note")));
}

function renderMargin(v) {
  const T = pfmTotals();
  if (T.rows.length) {
    const sp = el("section", "panel"); sp.id = "pfmStats"; sp.append(pfmStatsBox("margin", T)); v.append(sp);
    const lp = el("section", "panel"), tb = el("table", "pf-table pfm-table"), hr = el("tr");
    ["pf_col_asset", "pfm_col_type", "pfm_col_size", "pfm_col_entry", "pf_col_price", "pfm_col_margin", "pfm_col_pl", "pfm_col_liq", ""].forEach((k) => hr.append(el("th", "", k ? t(k) : ""))); tb.append(hr);
    T.rows.forEach((x) => {
      const { it, k } = x, tr = el("tr"); tr.dataset.pfm = it.id;
      const nm = el("td", "pf-name"), a = el("a", "", it.n || it.s); a.href = "#/s/" + encodeURIComponent(it.s); nm.append(a, el("small", "muted", " " + it.s.replace(/-USD$/, "")));
      const ty = el("td"); ty.append(el("span", "pfm-side " + it.side, `${it.lev}x ${pfmSideTxt(it)}`));
      const liq = el("td", "num" + (k.liqDist != null && k.liqDist < 10 ? " down" : ""), money(k.liq, it.s, it.g) + (k.liqDist != null ? ` (${nf(k.liqDist, 1)}%)` : ""));
      const act = el("td", "pfm-act"), eb = el("button", "btn ic-btn", ico("edit")), db = el("button", "btn ic-btn", ico("x"));
      eb.type = db.type = "button"; eb.title = t("pfm_edit_title"); db.title = t("pfm_remove"); eb.setAttribute("aria-label", t("pfm_edit_title")); db.setAttribute("aria-label", t("pfm_remove"));
      eb.onclick = () => { PFM_EDIT = it.id; renderPortfolio(); const f = $("view").querySelector(".pfm-add"); if (f) f.scrollIntoView({ behavior: "smooth", block: "center" }); };
      db.onclick = () => { pfmSave(pfmList().filter((y) => y.id !== it.id)); toast(t("pfm_removed")); renderPortfolio(); };
      act.append(eb, db);
      tr.append(nm, ty, el("td", "num", nf(it.q, it.q < 1 ? 6 : 2)), el("td", "num", money(it.c, it.s, it.g)), el("td", "num", money(k.p, it.s, it.g)),
        el("td", "num", money(k.margin, it.s, it.g)), el("td", "pf-pl " + plClass(k.pl), k.pl != null ? (k.pl > 0 ? "+" : k.pl < 0 ? "−" : "") + money(Math.abs(k.pl), it.s, it.g) + " (" + pct(Math.round(k.plm * 100) / 100) + ")" : "–"), liq, act);
      tb.append(tr);
    });
    const sc = el("div", "scroll"); sc.append(tb); lp.append(sc, el("p", "muted pfx-note", t("pfm_liq_note"))); v.append(lp);
    const slices = T.rows.filter((x) => x.eq > 0).map((x) => ({ key: "m:" + x.it.id, name: pfmLabel(x.it), val: x.eq, est: x.k.est })).sort((a, b) => b.val - a.val);
    pfxColorize(slices, PFM_GET().map((x) => (x.m ? "m:" + x.id : pfKey(x))));
    const d = pfxDonut({ slices, total: slices.reduce((s, x) => s + x.val, 0) }); if (d) { d.querySelector("h2").textContent = t("pfm_mix_margin"); v.append(d); }
    v.append(pfnPanel("margin"));
  } else { const p = el("section", "panel"); p.append(el("p", "", t("pfm_empty"))); v.append(p); }
  v.append(pfmForm());
}

// ---------------------------------------------------------------- marjin pozisyonu ekleme / düzenleme formu
let PFM_EDIT = null;
function pfmForm() {
  const assets = pfxAssets(), cur = PFM_EDIT ? pfmList().find((x) => x.id === PFM_EDIT) : null;
  const p = el("section", "panel pfx-add pfm-add");
  p.append(el("h2", "", t(cur ? "pfm_edit_title" : "pfm_add_title")));
  const f = el("form", "pfx-form pfm-form"), dl = el("datalist"); dl.id = "pfmList";
  const lab = (a) => `${a.name} (${String(a.symbol).replace(/-USD$/, "")})`;
  assets.forEach((a) => { const o = el("option"); o.value = lab(a); dl.append(o); });
  const field = (text, input) => { const l = el("label", "acc-field"); l.append(el("span", "", text), input); return l; };
  const ia = el("input"); ia.setAttribute("list", "pfmList"); ia.placeholder = t("pfx_asset_ph"); ia.required = true; ia.autocomplete = "off";
  const num = (min) => { const i = el("input"); i.type = "number"; i.step = "any"; i.min = min; i.inputMode = "decimal"; return i; };
  const iq = num("0"), il = num("1"), ie = num("0"); iq.required = il.required = true; il.max = "200";
  let side = cur ? cur.side : "long";
  const sideSeg = el("div", "seg pfm-sideseg"), sideBtns = {};
  ["long", "short"].forEach((k) => { const b = el("button", "pfm-" + k, t("pfm_" + k)); b.type = "button"; b.onclick = () => { side = k; paintSide(); preview(); }; sideBtns[k] = b; sideSeg.append(b); });
  const paintSide = () => Object.entries(sideBtns).forEach(([k, b]) => b.setAttribute("aria-pressed", side === k));
  const sideField = el("div", "acc-field"); sideField.append(el("span", "", t("pfm_side")), sideSeg);
  if (cur) { const a = assets.find((x) => x.symbol === cur.s); ia.value = a ? lab(a) : cur.s; iq.value = cur.q; il.value = cur.lev; ie.value = cur.c; } else il.value = "5";
  const find = () => {
    const v = ia.value.trim().toLowerCase(); if (!v) return null;
    return assets.find((a) => lab(a).toLowerCase() === v) || assets.find((a) => String(a.symbol).toLowerCase() === v || String(a.symbol).replace(/-usd$/i, "").toLowerCase() === v || String(a.name).toLowerCase() === v);
  };
  const info = el("p", "muted pfm-preview");
  const preview = () => {
    const a = find(), q = parseFloat(String(iq.value).replace(",", ".")), lev = parseFloat(String(il.value).replace(",", "."));
    if (!a || !(q > 0) || !(lev >= 1)) { info.textContent = ""; return; }
    const c = parseFloat(String(ie.value).replace(",", ".")) > 0 ? parseFloat(String(ie.value).replace(",", ".")) : curPrice(a.symbol);
    if (!(c > 0)) { info.textContent = ""; return; }
    ie.placeholder = String(+(curPrice(a.symbol) || c).toPrecision(8));
    const k = pfmCalc({ s: a.symbol, g: a.group, q, c, lev, side });
    info.textContent = t("pfm_preview", { m: money(k.margin, a.symbol, a.group), n: money(q * c, a.symbol, a.group), l: money(k.liq, a.symbol, a.group) });
  };
  [ia, iq, il, ie].forEach((i) => i.addEventListener("input", preview)); ia.addEventListener("change", preview);
  const msg = el("p", "acc-msg"); msg.setAttribute("role", "alert");
  const btn = el("button", "btn primary", t("pfm_save")); btn.type = "submit";
  const btns = el("div", "pfm-btns"); btns.append(btn);
  if (cur) { const cb = el("button", "btn", t("pfm_cancel")); cb.type = "button"; cb.onclick = () => { PFM_EDIT = null; renderPortfolio(); }; btns.append(cb); }
  f.append(field(t("pfx_asset"), ia), sideField, field(t("pfm_lev"), il), field(t("pfm_size"), iq), field(t("pfm_entry"), ie), btns);
  f.onsubmit = (e) => {
    e.preventDefault(); msg.textContent = ""; msg.className = "acc-msg";
    const a = find(); if (!a) { msg.textContent = t("pfx_unknown"); msg.className = "acc-msg err"; return; }
    const q = parseFloat(String(iq.value).replace(",", ".")); if (!(q > 0)) { msg.textContent = t("pfx_bad_qty"); msg.className = "acc-msg err"; return; }
    const lev = parseFloat(String(il.value).replace(",", ".")); if (!(lev >= 1 && lev <= 200)) { msg.textContent = t("pfm_bad_lev"); msg.className = "acc-msg err"; return; }
    let c = parseFloat(String(ie.value).replace(",", ".")); if (!(c > 0)) c = curPrice(a.symbol) || 0;
    if (!(c > 0)) { msg.textContent = t("pfx_unknown"); msg.className = "acc-msg err"; return; }
    const item = { m: 1, id: cur ? cur.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6), s: a.symbol, n: a.name, g: a.group, side, lev: Math.round(lev * 100) / 100, q, c, d: cur ? cur.d : pfToday() };
    pfmSave(cur ? pfmList().map((y) => (y.id === cur.id ? item : y)) : pfmList().concat([item]));
    PFM_EDIT = null; toast(t("pfm_saved")); renderPortfolio();
  };
  paintSide(); preview();
  p.append(f, dl, info, msg);
  return p;
}

// ---------------------------------------------------------------- notlar: uyarılar + varlık başına lehine/aleyhine
const PFN_BULL = ["p_above_ema200", "ema20_above_ema50", "p_above_ema50", "macd_pos_up", "macd_neg_up", "rsi_oversold", "bb_below", "rsi_bull"];
const PFN_BEAR = ["p_below_ema200", "ema20_below_ema50", "p_below_ema50", "macd_neg_down", "macd_pos_down", "rsi_overbought", "bb_above", "rsi_bear"];
const PFN_CACHE = {};
async function pfnAsset(sym) {
  const sm = pfSummary(sym); if (!sm || !sm.file) return null;
  if (!PFN_CACHE[sm.file]) PFN_CACHE[sm.file] = fetch("data/assets/" + encodeURIComponent(sm.file) + ".json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return PFN_CACHE[sm.file];
}
// Yapay zekâ yorumu için bir varlığın teknik ve haber özeti (her madde ikisinden de bahsetsin diye ayrı alanlar)
function pfnTechNews(a, sm) {
  const H = (a && a.horizons) || {}, tech = [], news = [];
  ["kisa", "orta", "uzun"].forEach((hk) => {
    const h = H[hk]; if (!h || h.score == null) return;
    const used = Object.keys(h.used || {}).map((k) => t("ic_" + k)).join("+");
    tech.push(t("h_" + hk) + ": " + t("sig_" + (h.signal || "wait")) + ", tech " + sgn(h.score) + (used ? " [" + used + "]" : ""));
  });
  const ho = H.orta || H.kisa || {};
  (ho.reasons || []).slice(0, 3).forEach((r) => tech.push(t("r_" + r.k, r.v)));
  const tg = (a && a.news_target) || (sm && sm.news_target), ns = NEWS && tg && NEWS.scores && NEWS.scores[tg];
  if (ns) {
    ["kisa", "orta", "uzun"].forEach((hk) => { const x = ns[hk]; if (x && x.count) news.push(t("h_" + hk) + " news " + sgn(x.score) + " (" + x.count + ")"); });
    ((NEWS.themes || {})[tg] || []).slice(0, 3).forEach((th) => news.push((th.dir > 0 ? "+" : "-") + t("th_" + th.theme)));
    (NEWS.items || []).filter((i) => (i.impacts || []).some((m) => m.target === tg)).slice(0, 2).forEach((i) => {
      const m = i.impacts.find((x) => x.target === tg);
      news.push((m && m.direction > 0 ? "+ " : "- ") + String(i.title || "").slice(0, 110));
    });
  }
  return { tech: tech.join("; ").slice(0, 380), news: (news.length ? news.join("; ") : "no news for this market").slice(0, 380) };
}
// Bir varlık için yükseliş lehine ve aleyhine noktalar (önem sırasına göre)
function pfnFactors(a, sm) {
  const up = [], down = [], H = a.horizons || {}, price = curPrice(a.symbol) || a.price;
  const add = (arr, w, txt) => arr.push([w, txt]);
  ["kisa", "orta", "uzun"].forEach((hk, hi) => {
    const h = H[hk]; if (!h) return;
    const hw = [1, 1.15, 0.9][hi], hl = t("h_" + hk);
    (h.reasons || []).forEach((r) => {
      const bi = PFN_BULL.indexOf(r.k), si = PFN_BEAR.indexOf(r.k);
      if (bi >= 0) add(up, hw * (10 - bi), hl + ": " + t("r_" + r.k, r.v));
      if (si >= 0) add(down, hw * (10 - si), hl + ": " + t("r_" + r.k, r.v));
    });
    const lv = h.levels || {};
    if (hk === "kisa" && price && lv.resistance > price && (lv.resistance - price) / price < 0.025) add(down, 7, t("pfn_near_res", { lvl: fmtP(lv.resistance), p: nf(100 * (lv.resistance - price) / price, 1) }));
    if (hk === "kisa" && price && lv.support < price && (price - lv.support) / price < 0.025) add(up, 6, t("pfn_near_sup", { lvl: fmtP(lv.support), p: nf(100 * (price - lv.support) / price, 1) }));
    if (hk === "kisa" && h.indicators && h.indicators.atr_pct > 2.5) add(down, 5, t("pfn_vol", { p: nf(h.indicators.atr_pct, 1) }));
  });
  // Haberler: piyasanın haber skoru ve öne çıkan temalar
  const tg = a.news_target, ns = NEWS && tg && NEWS.scores && NEWS.scores[tg];
  if (ns) {
    ["kisa", "orta"].forEach((hk) => {
      const x = ns[hk]; if (!x || !x.count || Math.abs(x.score) < 8) return;
      add(x.score > 0 ? up : down, 8 + Math.min(Math.abs(x.score) / 10, 4), t(x.score > 0 ? "pfn_news_pos" : "pfn_news_neg", { h: t("h_" + hk).toLowerCase(), score: sgn(x.score), n: x.count }));
    });
    ((NEWS.themes || {})[tg] || []).slice(0, 3).forEach((th) => add(th.dir > 0 ? up : down, 6 + Math.min(th.n, 4) / 2, t(th.dir > 0 ? "pfn_theme_pos" : "pfn_theme_neg", { theme: t("th_" + th.theme) })));
  }
  const sig = sm && sm.signal;
  if (sig === "long") add(up, 9, t("pfn_model_long")); else if (sig === "short") add(down, 9, t("pfn_model_short"));
  const top = (arr) => arr.sort((x, y) => y[0] - x[0]).map((x) => x[1]).filter((s, i, all) => all.indexOf(s) === i).slice(0, 3);
  return { up: top(up), down: top(down) };
}
// Uyarılar (kural tabanlı): spot için account.js'teki kurallar, marjin için kaldıraç/likidasyon/sinyal
function pfmWarnings() {
  const out = [];
  pfmList().forEach((it) => {
    const k = pfmCalc(it), name = String(it.n || it.s).replace(/[\s,.;:-]+$/, ""), side = pfmSideTxt(it), sm = pfSummary(it.s);
    if (k.liqDist != null && k.liqDist < 15) out.push(["warn", t("pfm_w_liq", { name, side, lev: it.lev, p: nf(Math.max(k.liqDist, 0), 1) })]);
    else if (k.lev >= 10) out.push(["warn", t("pfm_w_lev", { name, side, lev: it.lev, p: nf(100 / k.lev, 1) })]);
    if (sm && sm.signal && sm.signal !== "wait" && (sm.signal === "long") !== (it.side === "long")) out.push(["warn", t("pfm_w_against", { name, side, sig: t("sig_" + sm.signal) })]);
    if (k.plm != null && k.plm <= -40) out.push(["warn", t("pfm_w_loss", { name, side, p: nf(-k.plm, 0) })]);
  });
  return out;
}
function pfnPanel(scope) {
  const p = el("section", "panel pfx-notes pfn");
  p.append(el("h2", "", t("pfx_notes")));
  const few = t("pfx_w_few", { n: getPf().length });  // toplam görünümde marjin varsa "az varlık" uyarısı yanıltır
  const w = (scope !== "margin" && getPf().length ? pfxWarnings().filter(([, s]) => !(scope === "total" && pfmList().length && s === few)) : []).concat(scope !== "spot" ? pfmWarnings() : []);
  if (w.length) { const ul = el("ul", "pfx-wlist"); w.forEach(([k, s]) => { const li = el("li", "pfx-w " + k); li.append(el("span", "pfx-wi", ico(k === "warn" ? "warn" : "info")), el("span", "", s)); ul.append(li); }); p.append(ul); }
  // Varlık başına notlar
  const items = (scope !== "margin" ? getPf().map((it) => ({ it, short: false, label: String(it.n || it.s).replace(/[\s,.;:-]+$/, "") })) : [])
    .concat(scope !== "spot" ? pfmList().map((it) => ({ it, short: it.side === "short", label: pfmLabel(it) })) : []);
  if (items.length) {
    const h3 = el("h3", "pfn-h", t("pfn_title")); p.append(h3, el("p", "muted pfn-sub", t("pfn_sub")));
    const grid = el("div", "pfn-grid");
    items.forEach(({ it, short, label }) => {
      const card = el("article", "pfn-card"), sm = pfSummary(it.s);
      const hd = el("div", "pfn-card-h"); hd.append(el("b", "", label));
      if (sm && sm.signal) hd.append(pill(sm.view || sm.signal));
      card.append(hd);
      const body = el("div", "pfn-body"); body.append(el("p", "muted", t("pfn_loading"))); card.append(body);
      grid.append(card);
      pfnAsset(it.s).then((a) => {
        body.replaceChildren();
        if (!a) { body.append(el("p", "muted", t("pfn_fail"))); return; }
        const H = a.horizons || {}, line = el("p", "muted pfn-over");
        line.textContent = ["kisa", "orta", "uzun"].filter((k) => H[k] && H[k].combined != null).map((k) => t("pfn_overall", { h: t("h_" + k), lab: t("lab_" + H[k].combined_label).toLowerCase(), score: sgn(H[k].combined) })).join(" · ");
        const f = pfnFactors(a, sm), pro = short ? f.down : f.up, con = short ? f.up : f.down;
        const col = (cls, title, list, icn) => { const c = el("div", "pfn-col " + cls); c.append(el("span", "pfn-col-h", ico(icn), " " + title)); const ul = el("ul"); (list.length ? list : [t("pfn_none")]).forEach((s) => ul.append(el("li", list.length ? "" : "muted", s))); c.append(ul); return c; };
        const cols = el("div", "pfn-cols"); cols.append(col("pro", t("pfn_for"), pro, "up"), col("con", t("pfn_against"), con, "down"));
        body.append(line, cols);
      });
    });
    p.append(grid);
  }
  // Yapay zekâ yorumu (account.js'teki paneli kullan, kapsamdaki tüm pozisyonları gönder)
  const aiBox = pfxNotesPanel().querySelector(".pfx-ai");
  if (aiBox) {
    const btn = aiBox.querySelector("button");
    if (btn) btn.onclick = () => pfnAsk(aiBox, btn, items);
    p.append(aiBox);
  }
  return p;
}
async function pfnAsk(box, btn, items) {
  const out = box.querySelector(".pfx-ai-out");
  btn.disabled = true; out.replaceChildren(el("p", "muted", t("pfx_ai_wait")));
  const T = pfmTotals(), tot = T.total || 1;
  const payload = await Promise.all(items.map(async ({ it, short }) => {
    const sm = pfSummary(it.s) || {}, h = sm.h || {}, a = await pfnAsset(it.s), f = a ? pfnFactors(a, sm) : { up: [], down: [] };
    let weight = null, pl = null, position = "spot";
    if (it.m) { const k = pfmCalc(it), eq = convert(k.equity, k.from); weight = eq != null ? 100 * eq / tot : null; pl = k.plm; position = `${it.side} ${it.lev}x margin, liquidation ${k.liqDist != null ? nf(k.liqDist, 1) + "% away" : "?"}`; }
    else { const r = T.S.rows.find((x) => pfKey(x.it) === pfKey(it)); const v = r && r.v != null ? convert(r.v, r.from) : null; weight = v != null ? 100 * v / tot : null; pl = r ? r.plp : null; }
    const tn = pfnTechNews(a, sm);
    return { name: it.n, symbol: it.s, market: sm.section || it.g, position, weight, pl, chg: sm.change_pct, signal: sm.signal || "unknown",
      h1: (h.kisa || {}).s || "-", h2: (h.orta || {}).s || "-", h3: (h.uzun || {}).s || "-",
      note: ("+ " + f.up.slice(0, 2).join("; ") + " / - " + f.down.slice(0, 2).join("; ")).slice(0, 300), tech: tn.tech, news: tn.news };
  }));
  try {
    const res = await accCall("POST", "/api/ai/portfolio", { items: payload, lang: I18N.lang });
    const ul = el("div", "pfx-ai-text");
    res.text.split(/\n+/).map((x) => x.replace(/^\s*[-*•]\s*/, "").replace(/\*\*/g, "").trim()).filter(Boolean).forEach((line) => ul.append(el("p", "", line)));
    out.replaceChildren(ul, el("p", "muted pfx-note", t("pfx_ai_note")));
  } catch (e) {
    out.replaceChildren(el("p", "acc-msg err", e.code === "ai_off" ? t("pfx_ai_off") : e.code === "rate_limited" ? t("pfx_ai_limit") : e.status === 401 ? accErr(e) : t("pfx_ai_fail")));
    if (e.status === 401) accSignedOut();
  } finally { btn.disabled = false; }
}

// Canlı fiyat gelince toplam/marjin istatistiklerini de yenile (formlara dokunmadan)
const PFM_REFRESH = pfRefresh;
pfRefresh = function () {  // eslint-disable-line no-global-assign
  PFM_REFRESH();
  const st = $("pfmStats"); if (st && PFM_TAB !== "spot") st.replaceChildren(pfmStatsBox(PFM_TAB, pfmTotals()));
};

// Veri bu dosyadan önce geldiyse sayfa eski görünümle çizilmiş olabilir: portföydeysek yeniden çiz
// Ana sayfa özeti: marjin pozisyonu varsa toplamı (spot + marjin) gösterir
const PFM_HOME0 = pfHomePanel;
pfHomePanel = function () {  // eslint-disable-line no-global-assign
  if (!pfmList().length) return PFM_HOME0();
  const T = pfmTotals(), invested = T.spotCost + T.mMargin;
  const p = el("section", "panel pf-home"); p.id = "pfHome";
  const head = el("div", "panel-head"), a = el("a", "muted", t("pf_open")); a.href = "#/portfoy";
  head.append(el("h2", "", t("pf_title")), a);
  const box = el("div", "pf-stats");
  box.append(pfmStat(t("pfm_total_value"), pfMoney(T.total)), pfmStat(t("pf_invested"), pfMoney(invested)),
    pfmStat(t("pfm_total_pl"), plText(T.totalPl, invested ? 100 * T.totalPl / invested : null), plClass(T.totalPl)),
    pfmStat(t("pf_today"), plText(T.totalDay, null), plClass(T.totalDay)));
  box.lastChild.title = t("pf_today_tip");
  p.append(head, box);
  return p;
};
// Veri bu dosyadan önce geldiyse ana sayfa özeti eski (marjini spot sayan) hesapla çizilmiş olabilir
if ((location.hash === "" || location.hash === "#/") && $("view") && LATEST) {
  const old = $("pfHome"), n = pfHomePanel();
  if (old) { if (n) old.replaceWith(n); else old.remove(); }
  else if (n) { const g = $("view").querySelector(".guidebtn"); if (g) g.after(n); }
}
if (location.hash.startsWith("#/portfoy") && $("view") && LATEST) renderPortfolio();
