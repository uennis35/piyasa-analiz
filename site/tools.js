/* Ek araçlar: sinyal tarayıcı (#/tarayici), varlık karşılaştırma (varlık sayfasında) ve ekonomik takvim (#/takvim).
   app.js ve extras.js ile aynı global kapsamı paylaşır; adlar çakışmasın diye hepsi scr/cmp/cal önekli. */
"use strict";

// ---------------------------------------------------------------- metinler (7 dil; eksik anahtar İngilizceye düşer)
const TOOLS_TXT = {
  en: {
    nav_screener: "Signal screener", nav_calendar: "Economic calendar",
    scr_desc: "Every asset on the site in one list. Filter by signal, market and horizon; tap a row to open the asset.",
    scr_all: "All", scr_market: "Market", scr_horizon: "Horizon", scr_overall: "Overall", scr_sort: "Sort by",
    scr_sort_strength: "Signal strength", scr_sort_change: "24h change", scr_sort_score: "Score", scr_sort_name: "Name",
    scr_col_asset: "Asset", scr_col_signal: "Signal", scr_col_strength: "Strength", scr_col_change: "24h",
    scr_count: "{n} assets", scr_empty: "No asset matches these filters.",
    cmp_title: "Compare", cmp_pick: "Search any asset to compare…", cmp_none: "Pick another asset to see both on one chart.",
    cmp_note: "Both lines start at 0% on the first day of the range, so you can compare performance regardless of price.",
    cmp_fail: "Couldn't load data for this asset.", cmp_all: "All",
    cal_desc: "Dates that often move markets: interest-rate decisions and key US data. Times are shown in your time zone.",
    cal_show_past: "Show past events", cal_next: "Next", cal_today: "Today", cal_in_days: "in {n} days", cal_tomorrow: "tomorrow",
    cal_src: "Official source", cal_note: "Dates come from the official calendars of each institution. FOMC dates for 2027 are tentative; the TCMB has published dates only through June 2027.",
    cal_k_fomc: "Fed interest-rate decision (FOMC)", cal_k_ecb: "ECB interest-rate decision", cal_k_tcmb: "TCMB interest-rate decision (MPC)",
    cal_k_cpi_us: "US inflation (CPI)", cal_k_nfp: "US jobs report (non-farm payrolls)",
    cal_d_fomc: "Moves the dollar, US stocks and crypto.", cal_d_ecb: "Moves the euro and European markets.", cal_d_tcmb: "Moves the lira and Borsa Istanbul.",
    cal_d_cpi_us: "Shapes expectations for Fed rates.", cal_d_nfp: "A key read on the US economy; often moves all markets.",
    share: "Share", share_copied: "Link copied", share_text: "{name}: {sig} signal on Worthvvhile",
  },
  tr: {
    nav_screener: "Sinyal tarayıcı", nav_calendar: "Ekonomik takvim",
    scr_desc: "Sitedeki tüm varlıklar tek listede. Sinyale, piyasaya ve vadeye göre süz; açmak için satıra dokun.",
    scr_all: "Tümü", scr_market: "Piyasa", scr_horizon: "Vade", scr_overall: "Genel", scr_sort: "Sırala",
    scr_sort_strength: "Sinyal gücü", scr_sort_change: "24s değişim", scr_sort_score: "Skor", scr_sort_name: "Ad",
    scr_col_asset: "Varlık", scr_col_signal: "Sinyal", scr_col_strength: "Güç", scr_col_change: "24s",
    scr_count: "{n} varlık", scr_empty: "Bu filtrelere uyan varlık yok.",
    cmp_title: "Karşılaştır", cmp_pick: "Karşılaştırmak için herhangi bir varlık ara…", cmp_none: "İkisini aynı grafikte görmek için başka bir varlık seç.",
    cmp_note: "İki çizgi de seçilen aralığın ilk günü %0'dan başlar; böylece fiyatları farklı olsa da performansları karşılaştırılabilir.",
    cmp_fail: "Bu varlığın verisi yüklenemedi.", cmp_all: "Tümü",
    cal_desc: "Piyasaları sık sık oynatan tarihler: faiz kararları ve önemli ABD verileri. Saatler senin saat diliminde gösteriliyor.",
    cal_show_past: "Geçmiş olayları göster", cal_next: "Sıradaki", cal_today: "Bugün", cal_in_days: "{n} gün sonra", cal_tomorrow: "yarın",
    cal_src: "Resmî kaynak", cal_note: "Tarihler her kurumun resmî takviminden alındı. 2027 FOMC tarihleri kesinleşmedi; TCMB yalnızca Haziran 2027'ye kadarki tarihleri açıkladı.",
    cal_k_fomc: "Fed faiz kararı (FOMC)", cal_k_ecb: "AMB faiz kararı", cal_k_tcmb: "TCMB faiz kararı (PPK)",
    cal_k_cpi_us: "ABD enflasyonu (TÜFE)", cal_k_nfp: "ABD istihdam raporu (tarım dışı)",
    cal_d_fomc: "Doları, ABD hisselerini ve kriptoyu oynatır.", cal_d_ecb: "Euroyu ve Avrupa piyasalarını oynatır.", cal_d_tcmb: "Lirayı ve Borsa İstanbul'u oynatır.",
    cal_d_cpi_us: "Fed faiz beklentilerini şekillendirir.", cal_d_nfp: "ABD ekonomisinin önemli göstergesi; çoğu zaman tüm piyasaları oynatır.",
    share: "Paylaş", share_copied: "Bağlantı kopyalandı", share_text: "{name}: Worthvvhile'da {sig} sinyali",
  },
  es: {
    nav_screener: "Buscador de señales", nav_calendar: "Calendario económico",
    scr_desc: "Todos los activos del sitio en una lista. Filtra por señal, mercado y horizonte; toca una fila para abrir el activo.",
    scr_all: "Todos", scr_market: "Mercado", scr_horizon: "Horizonte", scr_overall: "General", scr_sort: "Ordenar por",
    scr_sort_strength: "Fuerza de la señal", scr_sort_change: "Cambio 24h", scr_sort_score: "Puntuación", scr_sort_name: "Nombre",
    scr_col_asset: "Activo", scr_col_signal: "Señal", scr_col_strength: "Fuerza", scr_col_change: "24h",
    scr_count: "{n} activos", scr_empty: "Ningún activo coincide con estos filtros.",
    cmp_title: "Comparar", cmp_pick: "Busca cualquier activo para comparar…", cmp_none: "Elige otro activo para ver ambos en un gráfico.",
    cmp_note: "Ambas líneas empiezan en 0% el primer día del rango, para comparar el rendimiento sin importar el precio.",
    cmp_fail: "No se pudieron cargar los datos de este activo.", cmp_all: "Todo",
    cal_desc: "Fechas que suelen mover los mercados: decisiones de tipos y datos clave de EE. UU. Las horas se muestran en tu zona horaria.",
    cal_show_past: "Mostrar eventos pasados", cal_next: "Próximo", cal_today: "Hoy", cal_in_days: "en {n} días", cal_tomorrow: "mañana",
    cal_src: "Fuente oficial", cal_note: "Las fechas proceden de los calendarios oficiales de cada institución. Las fechas del FOMC para 2027 son provisionales; el TCMB solo ha publicado fechas hasta junio de 2027.",
    cal_k_fomc: "Decisión de tipos de la Fed (FOMC)", cal_k_ecb: "Decisión de tipos del BCE", cal_k_tcmb: "Decisión de tipos del TCMB",
    cal_k_cpi_us: "Inflación de EE. UU. (IPC)", cal_k_nfp: "Informe de empleo de EE. UU. (nóminas no agrícolas)",
    cal_d_fomc: "Mueve el dólar, las acciones de EE. UU. y las cripto.", cal_d_ecb: "Mueve el euro y los mercados europeos.", cal_d_tcmb: "Mueve la lira y la Bolsa de Estambul.",
    cal_d_cpi_us: "Influye en las expectativas de tipos de la Fed.", cal_d_nfp: "Un dato clave de la economía de EE. UU.; suele mover todos los mercados.",
    share: "Compartir", share_copied: "Enlace copiado", share_text: "{name}: señal {sig} en Worthvvhile",
  },
  de: {
    nav_screener: "Signal-Screener", nav_calendar: "Wirtschaftskalender",
    scr_desc: "Alle Werte der Seite in einer Liste. Nach Signal, Markt und Zeitraum filtern; Zeile antippen, um den Wert zu öffnen.",
    scr_all: "Alle", scr_market: "Markt", scr_horizon: "Zeitraum", scr_overall: "Gesamt", scr_sort: "Sortieren nach",
    scr_sort_strength: "Signalstärke", scr_sort_change: "24-Std.-Änderung", scr_sort_score: "Score", scr_sort_name: "Name",
    scr_col_asset: "Wert", scr_col_signal: "Signal", scr_col_strength: "Stärke", scr_col_change: "24 Std.",
    scr_count: "{n} Werte", scr_empty: "Kein Wert passt zu diesen Filtern.",
    cmp_title: "Vergleichen", cmp_pick: "Beliebigen Wert zum Vergleich suchen…", cmp_none: "Wähle einen weiteren Wert, um beide in einem Diagramm zu sehen.",
    cmp_note: "Beide Linien starten am ersten Tag des Zeitraums bei 0 %, damit sich die Entwicklung unabhängig vom Preis vergleichen lässt.",
    cmp_fail: "Daten für diesen Wert konnten nicht geladen werden.", cmp_all: "Alles",
    cal_desc: "Termine, die oft die Märkte bewegen: Zinsentscheide und wichtige US-Daten. Uhrzeiten in deiner Zeitzone.",
    cal_show_past: "Vergangene Termine zeigen", cal_next: "Als Nächstes", cal_today: "Heute", cal_in_days: "in {n} Tagen", cal_tomorrow: "morgen",
    cal_src: "Offizielle Quelle", cal_note: "Die Termine stammen aus den offiziellen Kalendern der jeweiligen Institution. Die FOMC-Termine für 2027 sind vorläufig; die TCMB hat Termine nur bis Juni 2027 veröffentlicht.",
    cal_k_fomc: "Zinsentscheid der Fed (FOMC)", cal_k_ecb: "Zinsentscheid der EZB", cal_k_tcmb: "Zinsentscheid der TCMB",
    cal_k_cpi_us: "US-Inflation (VPI)", cal_k_nfp: "US-Arbeitsmarktbericht (Non-Farm Payrolls)",
    cal_d_fomc: "Bewegt Dollar, US-Aktien und Krypto.", cal_d_ecb: "Bewegt den Euro und europäische Märkte.", cal_d_tcmb: "Bewegt die Lira und die Börse Istanbul.",
    cal_d_cpi_us: "Prägt die Erwartungen an die Fed-Zinsen.", cal_d_nfp: "Wichtiger Gradmesser der US-Wirtschaft; bewegt oft alle Märkte.",
    share: "Teilen", share_copied: "Link kopiert", share_text: "{name}: {sig}-Signal auf Worthvvhile",
  },
  fr: {
    nav_screener: "Filtre de signaux", nav_calendar: "Calendrier économique",
    scr_desc: "Tous les actifs du site dans une liste. Filtrez par signal, marché et horizon ; touchez une ligne pour ouvrir l'actif.",
    scr_all: "Tous", scr_market: "Marché", scr_horizon: "Horizon", scr_overall: "Global", scr_sort: "Trier par",
    scr_sort_strength: "Force du signal", scr_sort_change: "Variation 24 h", scr_sort_score: "Score", scr_sort_name: "Nom",
    scr_col_asset: "Actif", scr_col_signal: "Signal", scr_col_strength: "Force", scr_col_change: "24 h",
    scr_count: "{n} actifs", scr_empty: "Aucun actif ne correspond à ces filtres.",
    cmp_title: "Comparer", cmp_pick: "Rechercher un actif à comparer…", cmp_none: "Choisissez un autre actif pour voir les deux sur un même graphique.",
    cmp_note: "Les deux courbes partent de 0 % le premier jour de la période, pour comparer la performance quel que soit le prix.",
    cmp_fail: "Impossible de charger les données de cet actif.", cmp_all: "Tout",
    cal_desc: "Les dates qui font souvent bouger les marchés : décisions de taux et données américaines clés. Heures affichées dans votre fuseau horaire.",
    cal_show_past: "Afficher les événements passés", cal_next: "Prochain", cal_today: "Aujourd'hui", cal_in_days: "dans {n} jours", cal_tomorrow: "demain",
    cal_src: "Source officielle", cal_note: "Les dates proviennent des calendriers officiels de chaque institution. Les dates du FOMC pour 2027 sont provisoires ; la TCMB n'a publié de dates que jusqu'en juin 2027.",
    cal_k_fomc: "Décision de taux de la Fed (FOMC)", cal_k_ecb: "Décision de taux de la BCE", cal_k_tcmb: "Décision de taux de la TCMB",
    cal_k_cpi_us: "Inflation américaine (IPC)", cal_k_nfp: "Rapport sur l'emploi américain (NFP)",
    cal_d_fomc: "Fait bouger le dollar, les actions américaines et la crypto.", cal_d_ecb: "Fait bouger l'euro et les marchés européens.", cal_d_tcmb: "Fait bouger la livre turque et la Bourse d'Istanbul.",
    cal_d_cpi_us: "Oriente les anticipations de taux de la Fed.", cal_d_nfp: "Indicateur clé de l'économie américaine ; fait souvent bouger tous les marchés.",
    share: "Partager", share_copied: "Lien copié", share_text: "{name} : signal {sig} sur Worthvvhile",
  },
  it: {
    nav_screener: "Filtro segnali", nav_calendar: "Calendario economico",
    scr_desc: "Tutti gli asset del sito in un elenco. Filtra per segnale, mercato e orizzonte; tocca una riga per aprire l'asset.",
    scr_all: "Tutti", scr_market: "Mercato", scr_horizon: "Orizzonte", scr_overall: "Generale", scr_sort: "Ordina per",
    scr_sort_strength: "Forza del segnale", scr_sort_change: "Variazione 24h", scr_sort_score: "Punteggio", scr_sort_name: "Nome",
    scr_col_asset: "Asset", scr_col_signal: "Segnale", scr_col_strength: "Forza", scr_col_change: "24h",
    scr_count: "{n} asset", scr_empty: "Nessun asset corrisponde a questi filtri.",
    cmp_title: "Confronta", cmp_pick: "Cerca un asset da confrontare…", cmp_none: "Scegli un altro asset per vederli entrambi in un grafico.",
    cmp_note: "Entrambe le linee partono da 0% il primo giorno dell'intervallo, così puoi confrontare il rendimento a prescindere dal prezzo.",
    cmp_fail: "Impossibile caricare i dati di questo asset.", cmp_all: "Tutto",
    cal_desc: "Date che spesso muovono i mercati: decisioni sui tassi e dati chiave USA. Orari mostrati nel tuo fuso orario.",
    cal_show_past: "Mostra eventi passati", cal_next: "Prossimo", cal_today: "Oggi", cal_in_days: "tra {n} giorni", cal_tomorrow: "domani",
    cal_src: "Fonte ufficiale", cal_note: "Le date provengono dai calendari ufficiali di ciascuna istituzione. Le date FOMC 2027 sono provvisorie; la TCMB ha pubblicato date solo fino a giugno 2027.",
    cal_k_fomc: "Decisione sui tassi della Fed (FOMC)", cal_k_ecb: "Decisione sui tassi della BCE", cal_k_tcmb: "Decisione sui tassi della TCMB",
    cal_k_cpi_us: "Inflazione USA (CPI)", cal_k_nfp: "Rapporto sul lavoro USA (non-farm payrolls)",
    cal_d_fomc: "Muove dollaro, azioni USA e cripto.", cal_d_ecb: "Muove l'euro e i mercati europei.", cal_d_tcmb: "Muove la lira e la Borsa di Istanbul.",
    cal_d_cpi_us: "Orienta le aspettative sui tassi della Fed.", cal_d_nfp: "Indicatore chiave dell'economia USA; spesso muove tutti i mercati.",
    share: "Condividi", share_copied: "Link copiato", share_text: "{name}: segnale {sig} su Worthvvhile",
  },
  zh: {
    nav_screener: "信号筛选", nav_calendar: "财经日历",
    scr_desc: "本站所有资产一览。可按信号、市场和周期筛选；点按一行即可打开该资产。",
    scr_all: "全部", scr_market: "市场", scr_horizon: "周期", scr_overall: "综合", scr_sort: "排序",
    scr_sort_strength: "信号强度", scr_sort_change: "24小时涨跌", scr_sort_score: "评分", scr_sort_name: "名称",
    scr_col_asset: "资产", scr_col_signal: "信号", scr_col_strength: "强度", scr_col_change: "24小时",
    scr_count: "{n} 个资产", scr_empty: "没有符合筛选条件的资产。",
    cmp_title: "对比", cmp_pick: "搜索任意资产进行对比…", cmp_none: "选择另一个资产，在同一图表中查看两者。",
    cmp_note: "两条线都从区间第一天的 0% 开始，因此无论价格高低都能比较表现。",
    cmp_fail: "无法加载该资产的数据。", cmp_all: "全部",
    cal_desc: "经常引发市场波动的日期：利率决议和美国重要数据。时间按你的时区显示。",
    cal_show_past: "显示过去的事件", cal_next: "下一个", cal_today: "今天", cal_in_days: "{n} 天后", cal_tomorrow: "明天",
    cal_src: "官方来源", cal_note: "日期来自各机构的官方日历。2027 年 FOMC 日期为暂定；土耳其央行仅公布了至 2027 年 6 月的日期。",
    cal_k_fomc: "美联储利率决议（FOMC）", cal_k_ecb: "欧洲央行利率决议", cal_k_tcmb: "土耳其央行利率决议",
    cal_k_cpi_us: "美国通胀（CPI）", cal_k_nfp: "美国就业报告（非农）",
    cal_d_fomc: "影响美元、美股和加密货币。", cal_d_ecb: "影响欧元和欧洲市场。", cal_d_tcmb: "影响里拉和伊斯坦布尔证交所。",
    cal_d_cpi_us: "影响对美联储利率的预期。", cal_d_nfp: "美国经济的关键指标；常常影响所有市场。",
    share: "分享", share_copied: "链接已复制", share_text: "{name}：Worthvvhile 上的{sig}信号",
  },
};
for (const [l, d] of Object.entries(TOOLS_TXT)) if (I18N.LANGS[l]) Object.assign(I18N.LANGS[l][2], d);

// Sitedeki tüm varlıkların özetleri (ana listeler + "diğerleri"), sembole göre tekil
function allSummaries() {
  if (!LATEST) return [];
  const seen = new Set(), out = [];
  for (const sec of ["crypto", "us", "bist", "commodities", "fx"]) {
    for (const a of [...(LATEST.sections[sec] || []), ...((LATEST.more && LATEST.more[sec]) || [])]) {
      if (!a || seen.has(a.symbol)) continue;
      seen.add(a.symbol); out.push({ ...a, _sec: sec });
    }
  }
  return out;
}

// ---------------------------------------------------------------- sinyal tarayıcı
const SCR = (() => { try { return { sig: "all", sec: "all", hz: "all", sort: "strength", ...JSON.parse(store.get("scr") || "{}") }; } catch (e) { return { sig: "all", sec: "all", hz: "all", sort: "strength" }; } })();
function scrSignal(a, hz) { return hz === "all" ? a.view || a.signal : (a.h && a.h[hz] && (a.h[hz].v || a.h[hz].s)) || "wait"; }
function scrStrength(a, hz) {
  if (hz === "all") return a.edge != null ? Math.abs(a.edge) : Math.abs(a.composite || 0);
  const h = a.h && a.h[hz]; return h ? Math.abs(h.c != null ? h.c : h.t || 0) : 0;
}
function renderScreener() {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const head = el("div", "sec market-head"); head.append(el("h2", "", t("nav_screener"))); v.append(head);
  v.append(el("p", "muted scr-desc", t("scr_desc")));
  if (!LATEST) { v.append(el("div", "banner", t("load_fail"))); return; }
  const save = () => { store.set("scr", JSON.stringify(SCR)); paint(); };
  const bar = el("div", "scr-bar");
  const seg = el("div", "seg"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", t("scr_col_signal"));
  [["all", t("scr_all")], ["long", t("sig_long")], ["short", t("sig_short")], ["wait", t("sig_wait")]].forEach(([k, lab]) => {
    const b = el("button", "", lab); b.type = "button"; b.setAttribute("aria-pressed", SCR.sig === k);
    b.onclick = () => { SCR.sig = k; seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); save(); };
    seg.append(b);
  });
  const select = (label, key, opts) => {
    const l = el("label", "scr-sel"), s = el("select"); l.append(el("span", "muted", label), s);
    opts.forEach(([k, lab]) => { const o = el("option", "", lab); o.value = k; if (SCR[key] === k) o.selected = true; s.append(o); });
    s.onchange = () => { SCR[key] = s.value; save(); };
    bubbleSelect(s);
    return l;
  };
  bar.append(seg,
    select(t("scr_market"), "sec", [["all", t("scr_all")], ...["crypto", "us", "bist", "commodities", "fx"].map((s) => [s, t("sec_" + s)])]),
    select(t("scr_horizon"), "hz", [["all", t("scr_overall")], ...HZ.map((k) => [k, t("h_" + k)])]),
    select(t("scr_sort"), "sort", [["strength", t("scr_sort_strength")], ["change", t("scr_sort_change")], ["score", t("scr_sort_score")], ["name", t("scr_sort_name")]]));
  const panel = el("section", "panel scr-panel"), count = el("div", "muted scr-count"), wrap = el("div", "scroll");
  panel.append(count, wrap);
  v.append(bar, panel);
  function paint() {
    let rows = allSummaries().filter((a) => (SCR.sec === "all" || a._sec === SCR.sec) && (SCR.sig === "all" || scrSignal(a, SCR.hz).replace("lean_", "") === SCR.sig));
    const by = { strength: (a) => -scrStrength(a, SCR.hz), change: (a) => -(a.change_pct || 0), score: (a) => -(a.composite || 0), name: () => 0 };
    rows.sort((x, y) => (SCR.sort === "name" ? String(x.name).localeCompare(String(y.name), I18N.locale) : by[SCR.sort](x) - by[SCR.sort](y)));
    count.textContent = t("scr_count", { n: rows.length });
    if (!rows.length) { wrap.replaceChildren(el("p", "muted", t("scr_empty"))); return; }
    const tb = el("table", "scr-table"), hr = el("tr");
    [["scr_col_asset", ""], ["scr_col_signal", ""], ["scr_col_strength", "num"], ["scr_col_change", "num"], ["h_kisa", "hz"], ["h_orta", "hz"], ["h_uzun", "hz"]].forEach(([k, c]) => hr.append(el("th", c, t(k))));
    tb.append(hr);
    rows.forEach((a) => {
      const tr = el("tr"), href = "#/a/" + encodeURIComponent(a.file);
      tr.tabIndex = 0; tr.setAttribute("role", "link");
      tr.onclick = () => { location.hash = href; };
      tr.onkeydown = (e) => { if (e.key === "Enter") location.hash = href; };
      const nm = el("td", "scr-name"), ln = el("a", "", a.name); ln.href = href; ln.onclick = (e) => e.stopPropagation();
      nm.append(ln, el("small", "muted", " " + String(a.symbol).replace(/-USD$/, "") + " · " + t("sec_" + a._sec)));
      const sg = el("td"); sg.append(pill(scrSignal(a, SCR.hz)));
      const st = el("td", "num", nf(scrStrength(a, SCR.hz), 1));
      const ch = el("td", "num"); ch.append(chgSpan(a.change_pct));
      tr.append(nm, sg, st, ch);
      HZ.forEach((k) => { const td = el("td", "hz"); td.append(pill((a.h && a.h[k] && (a.h[k].v || a.h[k].s)) || "wait")); tr.append(td); });
      tb.append(tr);
    });
    wrap.replaceChildren(tb);
  }
  paint();
}

// ---------------------------------------------------------------- iki varlığı karşılaştırma (varlık sayfası)
const CMP_CACHE = {};
const CMP = { with: null, range: store.get("cmpr") || "3m" };
const CMP_RANGES = { "1m": 31, "3m": 92, "6m": 183, all: 1e9 };
// Karşılaştırılacak varlığın günlük kapanışları: takip edilen varlıklar yayındaki dosyadan, diğerleri (tüm BIST
// payları, ABD hisseleri, kripto...) canlı veriden (Binance / köprü), son 1 yıl günlük.
async function cmpChart(it) {
  const key = it.file || it.s;
  if (CMP_CACHE[key]) return CMP_CACHE[key];
  let out;
  if (it.file) {
    const r = await fetch("data/assets/" + encodeURIComponent(it.file) + ".json");
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    out = { name: d.name, symbol: d.symbol, dates: d.chart.dates, close: d.chart.close };
  } else {
    const b = await Analiz.ohlc(it.s, "1y");
    out = { name: it.n || it.s, symbol: it.s, dates: b.t.map((x) => new Date(x).toISOString().slice(0, 10)), close: b.c };
  }
  return (CMP_CACHE[key] = out);
}
// Rehberdeki bir öğe -> karşılaştırma hedefi (takip ediliyorsa yayındaki dosyası)
function cmpTarget(it) {
  const k = typeof knownSummary === "function" ? knownSummary(it.s) : null;
  return { s: it.s, n: String((k && k.name) || it.n || it.s).replace(/[\s,.;:-]+$/, ""), file: k && k.file };
}
function comparePanel(a) {
  if (!a || !a.chart || !a.chart.dates) return "";
  const p = el("section", "panel cmp-panel");
  const head = el("div", "panel-head"); head.append(el("h2", "", t("cmp_title")));
  const ctr = el("div", "cmp-ctr");
  // Arama çubuğu: sitenin ana aramasıyla aynı rehber ve eşleştirme (her varlıkla karşılaştırılabilir)
  const sw = el("div", "cmp-search");
  const ic = el("span", "cmp-ic"); ic.setAttribute("aria-hidden", "true");
  ic.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const inp = el("input"); inp.type = "search"; inp.autocomplete = "off"; inp.placeholder = t("cmp_pick"); inp.setAttribute("aria-label", t("cmp_pick"));
  inp.setAttribute("role", "combobox"); inp.setAttribute("aria-expanded", "false");
  const ul = el("ul", "suggest cmp-sug"); ul.setAttribute("role", "listbox"); ul.hidden = true;
  const chip = el("span", "cmp-chip"); chip.hidden = true;
  sw.append(ic, inp, chip, ul);
  let list = [], idx = -1;
  const close = () => { ul.hidden = true; ul.replaceChildren(); inp.setAttribute("aria-expanded", "false"); list = []; idx = -1; };
  const pick = (it) => { CMP.with = cmpTarget(it); inp.value = ""; close(); showChip(); draw(); };
  function showChip() {
    chip.replaceChildren();
    if (!CMP.with) { chip.hidden = true; inp.hidden = false; return; }
    const x = el("button", "cmp-x", "×"); x.type = "button"; x.setAttribute("aria-label", "×");
    x.onclick = () => { CMP.with = null; showChip(); draw(); inp.focus(); };
    chip.append(el("i"), el("span", "nm", CMP.with.n), el("small", "muted", CMP.with.s.replace(/-USD$/, "")), x);
    chip.hidden = false; inp.hidden = true;
  }
  chip.onclick = (e) => { if (e.target.closest(".cmp-x")) return; inp.hidden = false; chip.hidden = true; inp.focus(); };
  function render() {
    const q = inp.value.trim();
    // Boşken: aynı piyasadan ve diğer piyasalardan öne çıkanlar
    const all = allSummaries(), mine = (all.find((x) => x.symbol === a.symbol) || {})._sec;
    const res = q ? suggest(q, 8).map((x) => x[1])
      : all.filter((x) => x.symbol !== a.symbol).sort((x, y) => (x._sec === mine ? 0 : 1) - (y._sec === mine ? 0 : 1)).slice(0, 8)
        .map((x) => ({ s: x.symbol, n: x.name, k: "" }));
    list = res.filter((it) => it.s !== a.symbol);
    ul.replaceChildren();
    if (!list.length) { if (q) { ul.append(el("li", "muted", t("search_none", { q }))); ul.hidden = false; } else close(); return; }
    list.forEach((it, i) => {
      const li = el("li", i === idx ? "on" : ""); li.setAttribute("role", "option");
      const k = (typeof KIND_LABEL !== "undefined" && KIND_LABEL[it.k]) || "";
      li.append(el("span", "nm", it.n), el("span", "muted", it.s + (k ? " · " + (k.startsWith("g_") ? t(k) : k) : "")));
      li.addEventListener("mousedown", (e) => { e.preventDefault(); pick(it); });
      ul.append(li);
    });
    ul.hidden = false; inp.setAttribute("aria-expanded", "true");
  }
  inp.addEventListener("focus", () => { render(); loadDir().then(() => { if (document.activeElement === inp) render(); }); });
  inp.addEventListener("input", () => { idx = -1; render(); });
  inp.addEventListener("blur", () => setTimeout(() => { close(); if (CMP.with) showChip(); }, 150));
  inp.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { close(); return; }
    if (!list.length) return;
    if (e.key === "ArrowDown") { idx = (idx + 1) % list.length; render(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { idx = (idx - 1 + list.length) % list.length; render(); e.preventDefault(); }
    else if (e.key === "Enter") { e.preventDefault(); pick(list[Math.max(0, idx)]); }
  });
  if (CMP.with && CMP.with.s === a.symbol) CMP.with = null;
  showChip();
  const seg = el("div", "seg");
  Object.keys(CMP_RANGES).forEach((k) => {
    const b = el("button", "", k === "all" ? t("cmp_all") : k.toUpperCase()); b.type = "button"; b.setAttribute("aria-pressed", CMP.range === k);
    b.onclick = () => { CMP.range = k; store.set("cmpr", k); seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(); };
    seg.append(b);
  });
  ctr.append(sw, seg);
  const box = el("div", "cmp-box"), legend = el("div", "legend cmp-legend");
  p.append(head, ctr, box, legend, el("p", "muted cmp-note", t("cmp_note")));
  const mine = { name: a.name, symbol: a.symbol, dates: a.chart.dates, close: a.chart.close };
  async function draw() {
    legend.replaceChildren();
    if (!CMP.with) { box.replaceChildren(el("p", "muted", t("cmp_none"))); return; }
    const want = CMP.with;
    let other;
    box.classList.add("loading");
    try { other = await cmpChart(want); } catch (e) { box.classList.remove("loading"); box.replaceChildren(el("p", "muted", t("cmp_fail"))); return; }
    box.classList.remove("loading");
    if (CMP.with !== want) return;  // bu arada başka varlık seçildi
    // Ortak günler; aralığın ilk ortak günü %0 kabul edilir
    const om = new Map(other.dates.map((d, i) => [d, other.close[i]]));
    const last = mine.dates[mine.dates.length - 1], from = Date.parse(last) - CMP_RANGES[CMP.range] * 864e5;
    const pts = [];
    mine.dates.forEach((d, i) => { if (Date.parse(d) >= from && om.has(d) && mine.close[i] != null && om.get(d) != null) pts.push([d, mine.close[i], om.get(d)]); });
    if (pts.length < 2) { box.replaceChildren(el("p", "muted", t("cmp_fail"))); return; }
    const a0 = pts[0][1], b0 = pts[0][2];
    const A = pts.map((q) => 100 * (q[1] / a0 - 1)), B = pts.map((q) => 100 * (q[2] / b0 - 1));
    const W = Math.max(320, box.clientWidth || 700), H = W < 600 ? 200 : 240, L = 8, R = 56, T = 10, Bm = 22;
    let lo = Math.min(0, ...A, ...B), hi = Math.max(0, ...A, ...B); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
    const x = (i) => L + (i / (pts.length - 1)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - Bm);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart cmp-svg", role: "img", "aria-label": `${mine.name} / ${other.name}` });
    for (let k = 0; k <= 4; k++) {
      const v = lo + ((hi - lo) * k) / 4, yy = y(v);
      svg.append(svgEl("line", { x1: L, x2: W - R, y1: yy, y2: yy, stroke: "var(--grid)" }));
      const tx = svgEl("text", { x: W - R + 6, y: yy + 4 }); tx.textContent = (v > 0 ? "+" : "") + nf(v, 0) + "%"; svg.append(tx);
    }
    svg.append(svgEl("line", { x1: L, x2: W - R, y1: y(0), y2: y(0), stroke: "var(--text-3)", "stroke-dasharray": "3 3" }));
    const path = (arr) => arr.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join("");
    svg.append(svgEl("path", { d: path(B), fill: "none", stroke: "var(--s2)", "stroke-width": 2, "stroke-linejoin": "round" }),
      svgEl("path", { d: path(A), fill: "none", stroke: "var(--s1)", "stroke-width": 2, "stroke-linejoin": "round" }));
    [0, pts.length - 1].forEach((i, j) => { const tx = svgEl("text", { x: j ? W - R : L, y: H - 6, "text-anchor": j ? "end" : "start" }); tx.textContent = pts[i][0]; svg.append(tx); });
    // Üzerine gelince o günün iki değeri
    const hv = svgEl("line", { y1: T, y2: H - Bm, stroke: "var(--text-3)", visibility: "hidden" }), tip = el("div", "cmp-tip"); tip.hidden = true;
    svg.append(hv);
    svg.addEventListener("pointermove", (e) => {
      const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(pts.length - 1, Math.round(((px - L) / (W - L - R)) * (pts.length - 1))));
      hv.setAttribute("x1", x(i)); hv.setAttribute("x2", x(i)); hv.setAttribute("visibility", "visible");
      tip.hidden = false; tip.replaceChildren(el("b", "", pts[i][0]), el("span", "c1", `${mine.name} ${pct(Math.round(A[i] * 100) / 100)}`), el("span", "c2", `${other.name} ${pct(Math.round(B[i] * 100) / 100)}`));
    });
    svg.addEventListener("pointerleave", () => { hv.setAttribute("visibility", "hidden"); tip.hidden = true; });
    box.replaceChildren(svg, tip);
    const item = (name, v, c) => { const s = el("span", "lg"); s.style.setProperty("--c", `var(${c})`); s.append(el("i"), name + " ", el("b", "num " + (v > 0 ? "up" : v < 0 ? "down" : "muted"), pct(Math.round(v * 100) / 100))); return s; };
    legend.append(item(mine.name, A[A.length - 1], "--s1"), item(other.name, B[B.length - 1], "--s2"));
  }
  requestAnimationFrame(draw);
  return p;
}

// ---------------------------------------------------------------- ekonomik takvim
let CAL_P = null;
const loadCal = () => (CAL_P = CAL_P || fetch("calendar.json").then((r) => (r.ok ? r.json() : null)).catch(() => null));
function renderCalendar() {
  const v = $("view"); v.replaceChildren();
  const back = el("a", "back", t("back")); back.href = "#/"; v.append(back);
  const head = el("div", "sec market-head"); head.append(el("h2", "", t("nav_calendar"))); v.append(head);
  v.append(el("p", "muted scr-desc", t("cal_desc")));
  const ctr = el("label", "cal-past"), cb = el("input"); cb.type = "checkbox"; cb.checked = store.get("calpast") === "1";
  ctr.append(cb, " " + t("cal_show_past"));
  const list = el("div", "cal-list");
  v.append(ctr, list, el("p", "muted cal-note", t("cal_note")));
  cb.onchange = () => { store.set("calpast", cb.checked ? "1" : "0"); paint(); };
  let data = null;
  const loc = I18N.locale;
  function paint() {
    if (!data) { list.replaceChildren(el("p", "muted", t("loading"))); return; }
    const now = Date.now(), dayMs = 864e5;
    const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
    const evs = data.events.map(([k, at]) => ({ k, at, src: (data.src || {})[k], ts: Date.parse(at) })).filter((e) => cb.checked || e.ts >= startToday.getTime());
    const next = evs.find((e) => e.ts >= now);
    list.replaceChildren();
    let month = "";
    evs.forEach((e) => {
      const d = new Date(e.ts), m = d.toLocaleDateString(loc, { month: "long", year: "numeric" });
      if (m !== month) { month = m; list.append(el("h3", "cal-month", m)); }
      const row = el("div", "panel cal-item" + (e.ts < now ? " past" : "") + (e === next ? " next" : ""));
      const when = el("div", "cal-when");
      when.append(el("b", "", d.toLocaleDateString(loc, { day: "numeric", month: "short" })), el("span", "muted", d.toLocaleDateString(loc, { weekday: "short" }) + " · " + d.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" })));
      const what = el("div", "cal-what"), title = el("b", "", t("cal_k_" + e.k));
      const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - startToday.getTime()) / dayMs);
      if (e.ts >= now) {
        const rel = days === 0 ? t("cal_today") : days === 1 ? t("cal_tomorrow") : t("cal_in_days", { n: days });
        title.append(el("span", "cal-rel" + (e === next ? " on" : ""), (e === next ? t("cal_next") + " · " : "") + rel));
      }
      const src = el("a", "muted cal-src", t("cal_src")); src.href = e.src; src.target = "_blank"; src.rel = "noopener noreferrer";
      what.append(title, el("span", "muted", t("cal_d_" + e.k) + " "), src);
      row.dataset.k = e.k;
      row.append(when, what);
      list.append(row);
    });
  }
  paint();
  loadCal().then((d) => { data = d || { events: [] }; if (document.body.contains(list)) paint(); });
}

// ---------------------------------------------------------------- paylaş düğmesi (varlık sayfası)
// Sitedeki varlıklar için önizleme kartlı statik sayfa (p/<dosya>.html), canlı açılanlar için mevcut adres
const SHARE_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function shareButton(a) {
  const b = el("button", "btn pfbtn"); b.type = "button";
  b.innerHTML = SHARE_ICON; b.append(" " + t("share"));
  b.onclick = async () => {
    const base = location.href.split("#")[0].replace(/[^/]*$/, "");
    const url = a.file && !a.live ? base + "p/" + encodeURIComponent(a.file) + ".html" : location.href;
    const text = t("share_text", { name: String(a.name || a.symbol).replace(/[\s,.;:-]+$/, ""), sig: t("sig_" + (a.signal || "wait")) });
    if (navigator.share) { try { await navigator.share({ title: "Worthvvhile", text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(url); toast(t("share_copied")); } catch (e) { prompt(t("share"), url); }
  };
  return b;
}

// ---------------------------------------------------------------- baloncuk seçme kutusu
// Yerel <select> gizlenir ama yerinde kalır (değeri ve onchange'i aynen çalışır); üstüne "Tümü / Long / Short / Wait"
// gibi balon görünümlü bir düğme ve aşağı açılan bir liste konur. Ok açılınca yukarı döner.
const BSEL_OPEN = new Set();
const BSEL_CHEV = '<svg class="bsel-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function bubbleSelect(sel) {
  if (!sel || sel.dataset.bsel) return;
  sel.dataset.bsel = "1";
  const wrap = el("span", "bsel"), btn = el("button", "seg bsel-btn"), val = el("span", "bsel-val"), list = el("ul", "bsel-list");
  const lid = "bsel-" + Math.random().toString(36).slice(2, 8);
  btn.type = "button"; btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", lid);
  list.id = lid; list.setAttribute("role", "listbox"); list.hidden = true; list.tabIndex = -1;
  btn.append(val); btn.insertAdjacentHTML("beforeend", BSEL_CHEV);
  sel.parentNode.insertBefore(wrap, sel);
  wrap.append(sel, btn, list);
  sel.classList.add("bsel-native"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
  let active = -1;
  const opts = () => [...sel.options];
  const paint = () => {
    const o = sel.options[sel.selectedIndex];
    val.textContent = o ? o.textContent : "";
    const lab = sel.getAttribute("aria-label") || (sel.closest("label") && sel.closest("label").firstChild && sel.closest("label").firstChild.textContent) || "";
    btn.setAttribute("aria-label", (lab ? lab + ": " : "") + val.textContent);
  };
  const build = () => {
    list.replaceChildren(...opts().map((o, i) => {
      const li = el("li", "bsel-opt", o.textContent); li.setAttribute("role", "option"); li.id = lid + "-" + i;
      li.setAttribute("aria-selected", i === sel.selectedIndex);
      li.onpointerenter = () => mark(i);
      li.onclick = (e) => { e.preventDefault(); pick(i); };
      return li;
    }));
  };
  const mark = (i) => { active = i; [...list.children].forEach((li, j) => li.classList.toggle("on", j === i)); if (i >= 0) list.setAttribute("aria-activedescendant", lid + "-" + i); };
  const open = () => {
    BSEL_OPEN.forEach((f) => f !== close && f());
    paint(); build(); list.hidden = false; wrap.classList.add("open"); btn.setAttribute("aria-expanded", "true");
    mark(sel.selectedIndex); BSEL_OPEN.add(close);
    const cur = list.children[sel.selectedIndex]; if (cur) cur.scrollIntoView({ block: "nearest" });
    if (!reduceMotion() && list.animate) list.animate([{ opacity: 0, transform: "translateY(-4px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: 170, easing: "cubic-bezier(.2, .8, .2, 1)" });
  };
  function close() { if (list.hidden) return; list.hidden = true; wrap.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); BSEL_OPEN.delete(close); }
  const pick = (i) => {
    if (i >= 0 && i !== sel.selectedIndex) { sel.selectedIndex = i; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    paint(); close(); btn.focus();
  };
  btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); list.hidden ? open() : close(); };
  btn.onkeydown = (e) => {
    const n = sel.options.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (list.hidden) { open(); return; } mark(((active < 0 ? sel.selectedIndex : active) + (e.key === "ArrowDown" ? 1 : n - 1)) % n); const li = list.children[active]; if (li) li.scrollIntoView({ block: "nearest" }); }
    else if ((e.key === "Enter" || e.key === " ") && !list.hidden) { e.preventDefault(); pick(active); }
    else if (e.key === "Escape" && !list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") close();
  };
  sel.addEventListener("change", paint);
  new MutationObserver(() => { paint(); if (!list.hidden) build(); }).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true });
  paint();
}
document.addEventListener("pointerdown", (e) => { if (!(e.target.closest && e.target.closest(".bsel"))) BSEL_OPEN.forEach((f) => f()); });
addEventListener("hashchange", () => BSEL_OPEN.forEach((f) => f()));
bubbleSelect($("lang")); bubbleSelect($("ccy"));
