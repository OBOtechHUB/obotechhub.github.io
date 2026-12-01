/* Mappa carichi – presentazione PowerPoint del carico del team (01/12/2026).
 * Riceve i dati già calcolati dal Cruscotto (index.html, cruDatiPeriodo) e crea un .pptx con PptxGenJS
 * (../pptxgen.bundle.js, MIT, caricato solo quando serve). Grafici nativi di PowerPoint: si possono
 * modificare in PowerPoint (tasto destro → Modifica dati). Colori e caratteri OBO. ES5. */
(function () {
  'use strict';
  var C = { scuro: '282A31', ardesia: '41525D', grigio: '7694A4', chiaro: 'C5D9DE', velo: 'E4EBED', arancio: 'F39B00', rosso: 'C0392B', bianco: 'FFFFFF', daily: '7694A4' };
  var F = 'Arial';

  function n1(v) { return (Math.round(v * 10) / 10).toLocaleString('it-IT'); }
  function n0(v) { return String(Math.round(v)); }
  function pct(v) { return Math.round(v) + '%'; }

  function carica(src) {
    return new Promise(function (ok, ko) {
      if (window.PptxGenJS) return ok();
      var s = document.createElement('script'); s.src = src; s.onload = function () { ok(); }; s.onerror = function () { ko(new Error('libreria non caricata')); };
      document.head.appendChild(s);
    });
  }
  function immagine(url) { // logo come data URL (così il file non dipende dalla rete)
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('logo'); return r.blob(); }).then(function (b) {
      return new Promise(function (ok) { var fr = new FileReader(); fr.onload = function () { ok(fr.result); }; fr.onerror = function () { ok(null); }; fr.readAsDataURL(b); });
    }).catch(function () { return null; });
  }

  function testata(s, titolo, sotto, D) {
    s.background = { color: C.bianco };
    s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 0.08, fill: { color: C.arancio }, line: { color: C.arancio } });
    s.addText(titolo, { x: 0.5, y: 0.3, w: 9.8, h: 0.6, fontFace: F, fontSize: 26, bold: true, color: C.scuro, margin: 0 });
    if (sotto) s.addText(sotto, { x: 0.5, y: 0.9, w: 11.5, h: 0.4, fontFace: F, fontSize: 13, color: C.ardesia, margin: 0 });
    if (D.logo) s.addImage({ data: D.logo, x: 11.55, y: 0.25, w: 1.3, h: 0.8 });
    s.addShape('line', { x: 0.5, y: 7.0, w: 12.33, h: 0, line: { color: C.chiaro, width: 0.75 } });
    s.addText('Carico del team · ' + D.periodo + (D.filtri ? ' · ' + D.filtri : ''), { x: 0.5, y: 7.05, w: 10, h: 0.3, fontFace: F, fontSize: 9, color: C.grigio, margin: 0 });
    s.addText('OBO Hub · Mappa carichi', { x: 9.3, y: 7.05, w: 3.53, h: 0.3, fontFace: F, fontSize: 9, color: C.grigio, align: 'right', margin: 0 });
  }
  function asse(extra) {
    var o = { catAxisLabelFontFace: F, catAxisLabelFontSize: 9, catAxisLabelColor: C.ardesia, valAxisLabelFontFace: F, valAxisLabelFontSize: 9, valAxisLabelColor: C.ardesia,
      valGridLine: { color: C.velo, size: 0.75 }, catGridLine: { style: 'none' }, showLegend: true, legendPos: 'b', legendFontFace: F, legendFontSize: 10, legendColor: C.scuro };
    for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) o[k] = extra[k];
    return o;
  }
  // grafico a linee: valore del periodo, media del periodo (linea piatta), periodo di confronto allineato per posizione
  function serieLinee(D, chiave, nome, colore, extra) {
    var labs = D.cols.map(function (c) { return c.lab; }), arr = function (cc) { return D.cols.map(function (c, i) { var x = cc[i]; if (!x) return null; var v = chiave === 'ore' ? x.t : x[chiave]; return v == null ? null : Math.round(v * 10) / 10; }); };
    var ser = [{ name: nome, labels: labs, values: arr(D.cols) }], col = [colore], sz = [3], dash = ['solid'];
    (extra || []).forEach(function (e) { ser.push({ name: e.nome, labels: labs, values: e.valori }); col.push(e.colore); sz.push(e.spessore || 1.5); dash.push(e.tratto || 'solid'); });
    var m = D.medie[chiave]; if (m != null) { ser.push({ name: 'Media del periodo: ' + (chiave === 'occ' || chiave === 'quota' ? Math.round(m) + '%' : n1(m) + (chiave === 'ore' ? ' h' : '')), labels: labs, values: labs.map(function () { return Math.round(m * 10) / 10; }) }); col.push(C.scuro); sz.push(1.5); dash.push('solid'); }
    if (D.colsP) { ser.push({ name: D.labP, labels: labs, values: arr(D.colsP) }); col.push(C.grigio); sz.push(1.5); dash.push('sysDot'); }
    return { ser: ser, col: col, sz: sz, dash: dash };
  }
  function grafLinee(P, s, R, pos) {
    // PptxGenJS: un grafico a linee per serie, sovrapposti nello stesso riquadro tramite «combo» per avere spessori e tratti diversi
    var tipi = R.ser.map(function (serie, i) { return { type: P.ChartType.line, data: [serie], options: { chartColors: [R.col[i]], lineSize: R.sz[i], lineDash: R.dash[i], lineDataSymbol: i === 0 && serie.values.length <= 31 ? 'circle' : 'none', lineDataSymbolSize: 6 } }; });
    s.addChart(tipi, asse(pos));
  }
  function confronto(D, chiave) {
    var m = D.medie[chiave], mp = D.medie[chiave + 'P'], f = function (v) { return chiave === 'occ' || chiave === 'quota' ? Math.round(v) + '%' : n1(v) + (chiave === 'ore' ? ' h' : ''); };
    if (m == null) return '';
    var t = 'Media ' + f(m); if (mp != null) { t += ' · ' + D.labP + ': ' + f(mp); if (mp) { var d = (m - mp) / mp * 100; t += ' (' + (d >= 0 ? '+' : '') + Math.round(d) + '%)'; } }
    return t;
  }
  function nota(s, testo, y) { s.addText(testo, { x: 0.5, y: y || 6.5, w: 12.33, h: 0.4, fontFace: F, fontSize: 10, color: C.grigio, italic: true, margin: 0 }); }

  function crea(D) {
    return carica(D.libreria).then(function () { return D.logoUrl ? immagine(D.logoUrl) : null; }).then(function (logo) {
      D.logo = logo;
      var P = new window.PptxGenJS();
      P.layout = 'LAYOUT_WIDE'; P.author = D.autore || 'OBO Hub'; P.company = 'OBO Bettermann'; P.title = 'Carico del team – ' + D.periodo; P.subject = 'Mappa carichi ufficio tecnico';
      var K = D.kpi, cols = D.cols, labs = cols.map(function (c) { return c.lab; });

      // 1 · copertina
      var s = P.addSlide();
      s.background = { color: C.bianco };
      s.addShape('rect', { x: 0, y: 0, w: 13.333, h: 4.6, fill: { color: C.scuro }, line: { color: C.scuro } });
      s.addShape('rect', { x: 0, y: 4.6, w: 13.333, h: 0.12, fill: { color: C.arancio }, line: { color: C.arancio } });
      s.addText('UFFICIO TECNICO · MAPPA CARICHI', { x: 0.7, y: 1.2, w: 11, h: 0.4, fontFace: F, fontSize: 14, bold: true, color: C.arancio, charSpacing: 2, margin: 0 });
      s.addText('Carico del team', { x: 0.7, y: 1.7, w: 11, h: 1.0, fontFace: F, fontSize: 44, bold: true, color: C.bianco, margin: 0 });
      s.addText(D.periodo.charAt(0).toUpperCase() + D.periodo.slice(1), { x: 0.7, y: 2.75, w: 11, h: 0.6, fontFace: F, fontSize: 24, color: C.chiaro, margin: 0 });
      s.addText(D.intervallo, { x: 0.7, y: 3.35, w: 11, h: 0.4, fontFace: F, fontSize: 14, color: C.chiaro, margin: 0 });
      if (logo) s.addImage({ data: logo, x: 0.7, y: 5.2, w: 1.9, h: 1.17 });
      s.addText([{ text: 'Preparata il ' + D.generato, options: { breakLine: true } }, { text: D.persone.length + (D.persone.length === 1 ? ' persona' : ' persone') + ' nei carichi' + (D.filtri ? ' · ' + D.filtri : '') }],
        { x: 3.0, y: 5.3, w: 9.6, h: 0.9, fontFace: F, fontSize: 13, color: C.ardesia, valign: 'middle', margin: 0 });

      // 2 · riepilogo
      s = P.addSlide(); testata(s, 'Riepilogo del periodo', D.intervallo + ' · ore disponibili: ' + n1(K.cap) + ' h (' + K.giorni + ' giorni lavorativi × ' + K.oreGiorno + ' h × ' + D.persone.length + ' persone)', D);
      var tiles = [
        [n1(K.T) + ' h', 'Ore impegnate', 'progetti ' + n1(K.P) + ' h · daily task ' + n1(K.D) + ' h'],
        [pct(K.occ), 'Occupazione del team', n1(K.T) + ' h su ' + n1(K.cap) + ' h disponibili'],
        [pct(K.quota), 'Quota daily task', 'ore dei daily task sul totale'],
        [n0(K.prj), 'Progetti attivi', 'con ore nel periodo'],
        [K.dk == null ? '–' : n0(K.dk), 'Daily task registrati', K.dk == null ? 'dato non disponibile' : K.mail + ' mail (' + K.tec + ' tecniche, ' + (K.mail - K.tec) + ' commerciali)'],
        [K.diff == null ? '–' : n1(K.diff), 'Difficoltà media', 'daily task, da 1 a 5'],
        [n0(K.over), 'Giorni-persona oltre ' + K.oreGiorno + ' h', 'giorni con troppe ore']
      ];
      tiles.forEach(function (t, i) {
        var col = i % 4, riga = Math.floor(i / 4), x = 0.5 + col * 3.13, y = 1.6 + riga * 2.45;
        s.addShape('roundRect', { x: x, y: y, w: 2.93, h: 2.2, rectRadius: 0.12, fill: { color: i === 1 ? C.scuro : C.velo }, line: { color: i === 1 ? C.scuro : C.velo } });
        s.addShape('rect', { x: x + 0.25, y: y + 0.25, w: 0.5, h: 0.06, fill: { color: C.arancio }, line: { color: C.arancio } });
        s.addText(t[0], { x: x + 0.25, y: y + 0.4, w: 2.5, h: 0.8, fontFace: F, fontSize: 32, bold: true, color: i === 1 ? C.bianco : C.scuro, margin: 0 });
        s.addText(t[1], { x: x + 0.25, y: y + 1.2, w: 2.5, h: 0.35, fontFace: F, fontSize: 13, bold: true, color: i === 1 ? C.arancio : C.ardesia, margin: 0 });
        s.addText(t[2], { x: x + 0.25, y: y + 1.55, w: 2.5, h: 0.5, fontFace: F, fontSize: 10, color: i === 1 ? C.chiaro : C.grigio, margin: 0, valign: 'top' });
      });
      if (!K.dailyOk) nota(s, 'Con un filtro di progetto, priorità o stato i daily task non si contano.', 6.55);

      // andamenti: prima quello scelto nel Cruscotto (D.primo), poi gli altri
      var andamenti = {
        ore: function () {
        // 3 · andamento delle ore (linee: totale, di cui daily task, ore disponibili, media, periodo di confronto)
        s = P.addSlide(); testata(s, 'Andamento delle ore', 'Ore del team per ' + D.passo + ' · ' + confronto(D, 'ore'), D);
        grafLinee(P, s, serieLinee(D, 'ore', 'Ore impegnate', C.arancio, [
          { nome: 'di cui daily task', valori: cols.map(function (c) { return Math.round(c.d * 10) / 10; }), colore: C.daily },
          { nome: 'Ore disponibili', valori: cols.map(function (c) { return Math.round(c.cap * 10) / 10; }), colore: C.rosso, tratto: 'dash', spessore: 1.25 }
        ]), { x: 0.5, y: 1.45, w: 12.33, h: 5.0, valAxisTitle: 'ore', showValAxisTitle: true, valAxisTitleFontSize: 10, valAxisTitleColor: C.ardesia, valAxisMinVal: 0 });
        },
        occ: function () {
        // 4 · occupazione e quota daily task (linee con media e confronto, stessa scala 0–100% o più)
        s = P.addSlide(); testata(s, 'Occupazione e daily task', 'Per ' + D.passo + ': quanto delle ore disponibili è impegnato e quanto vale il tempo dei daily task', D);
        var occMax = Math.max(100, Math.ceil(Math.max.apply(null, [0].concat(cols.map(function (c) { return c.occ; }), (D.colsP || []).map(function (c) { return c.occ; }))) / 20) * 20);
        s.addText('Occupazione del team (%)', { x: 0.5, y: 1.45, w: 6, h: 0.3, fontFace: F, fontSize: 13, bold: true, color: C.scuro, margin: 0 });
        s.addText(confronto(D, 'occ'), { x: 0.5, y: 1.75, w: 6, h: 0.3, fontFace: F, fontSize: 10, color: C.ardesia, margin: 0 });
        grafLinee(P, s, serieLinee(D, 'occ', 'Occupazione %', C.arancio, [{ nome: '100% = tutte le ore', valori: labs.map(function () { return 100; }), colore: C.rosso, tratto: 'dash', spessore: 1.25 }]), { x: 0.5, y: 2.1, w: 6.0, h: 4.35, valAxisMinVal: 0, valAxisMaxVal: occMax, legendFontSize: 9 });
        s.addText('Quota delle ore per i daily task (%)', { x: 6.83, y: 1.45, w: 6, h: 0.3, fontFace: F, fontSize: 13, bold: true, color: C.scuro, margin: 0 });
        s.addText(confronto(D, 'quota'), { x: 6.83, y: 1.75, w: 6, h: 0.3, fontFace: F, fontSize: 10, color: C.ardesia, margin: 0 });
        grafLinee(P, s, serieLinee(D, 'quota', 'Quota daily task %', C.daily), { x: 6.83, y: 2.1, w: 6.0, h: 4.35, valAxisMinVal: 0, valAxisMaxVal: 100, legendFontSize: 9 });
        nota(s, 'Occupazione = ore impegnate (progetti + daily task) ÷ ore disponibili (giorni lavorativi × ' + K.oreGiorno + ' h × persone). La media è quella dell\'intero periodo.');
        },
        prj: function () {
          // progetti attivi e giorni-persona oltre le ore giornaliere, con media e confronto
          s = P.addSlide(); testata(s, 'Progetti attivi e sovraccarichi', 'Per ' + D.passo + ': quanti progetti hanno ore e quanti giorni-persona superano ' + K.oreGiorno + ' h', D);
          s.addText('Progetti attivi', { x: 0.5, y: 1.45, w: 6, h: 0.3, fontFace: F, fontSize: 13, bold: true, color: C.scuro, margin: 0 });
          s.addText(confronto(D, 'prj'), { x: 0.5, y: 1.75, w: 6, h: 0.3, fontFace: F, fontSize: 10, color: C.ardesia, margin: 0 });
          grafLinee(P, s, serieLinee(D, 'prj', 'Progetti attivi', C.arancio), { x: 0.5, y: 2.1, w: 6.0, h: 4.35, valAxisMinVal: 0, legendFontSize: 9 });
          s.addText('Giorni-persona oltre ' + K.oreGiorno + ' h', { x: 6.83, y: 1.45, w: 6, h: 0.3, fontFace: F, fontSize: 13, bold: true, color: C.scuro, margin: 0 });
          s.addText(confronto(D, 'over'), { x: 6.83, y: 1.75, w: 6, h: 0.3, fontFace: F, fontSize: 10, color: C.ardesia, margin: 0 });
          grafLinee(P, s, serieLinee(D, 'over', 'Oltre ' + K.oreGiorno + ' h', C.rosso), { x: 6.83, y: 2.1, w: 6.0, h: 4.35, valAxisMinVal: 0, legendFontSize: 9 });
        }
      };
      var ordine = ['ore', 'occ', 'prj'], primo = { quota: 'occ', over: 'prj' }[D.primo] || D.primo;
      if (ordine.indexOf(primo) > 0) { ordine.splice(ordine.indexOf(primo), 1); ordine.unshift(primo); }
      ordine.forEach(function (k) { andamenti[k](); });

      // 5 · per persona (grafico)
      var pp = D.persone.slice().sort(function (a, b) { return b.tot - a.tot; });
      s = P.addSlide(); testata(s, 'Carico per persona', 'Ore impegnate nel periodo · ore disponibili per persona: ' + n1(K.capPersona) + ' h', D);
      if (pp.length) {
        var nomi = pp.map(function (x) { return x.nome; });
        s.addChart(P.ChartType.bar, [{ name: 'Progetti', labels: nomi, values: pp.map(function (x) { return Math.round(x.p * 10) / 10; }) }, { name: 'Daily task', labels: nomi, values: pp.map(function (x) { return Math.round(x.d * 10) / 10; }) }],
          asse({ x: 0.5, y: 1.45, w: 8.3, h: 5.0, barDir: 'bar', barGrouping: 'stacked', chartColors: [C.arancio, C.daily], catAxisOrientation: 'maxMin', barGapWidthPct: 35, valAxisMinVal: 0, catAxisLabelFontSize: 10 }));
        var righe = [[{ text: 'Persona', options: { bold: true, color: C.bianco, fill: { color: C.ardesia } } }, { text: 'Ore', options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: 'right' } }, { text: 'Occup.', options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: 'right' } }]];
        pp.slice(0, 14).forEach(function (x, i) { var f = { fill: { color: i % 2 ? C.velo : C.bianco } }; righe.push([{ text: x.nome, options: f }, { text: n1(x.tot) + ' h', options: { fill: f.fill, align: 'right' } }, { text: pct(x.occ * 100), options: { fill: f.fill, align: 'right', bold: x.occ > 1, color: x.occ > 1 ? C.rosso : C.scuro } }]); });
        s.addTable(righe, { x: 9.0, y: 1.45, w: 3.83, colW: [1.9, 0.98, 0.95], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.3 });
      } else nota(s, 'Nessuna persona nei carichi per i filtri scelti.', 2);

      // 6 · dettaglio per persona (tabella)
      s = P.addSlide(); testata(s, 'Dettaglio per persona', 'Ore, occupazione, progetti e daily task nel periodo', D);
      var intest = ['Persona', 'Progetti h', 'Daily h', 'Totale', 'Occup.', 'Giorni', '> ' + K.oreGiorno + ' h', 'Progetti', 'Daily task', 'Mail (tec/comm)', 'Diff.'];
      var tab = [intest.map(function (t, i) { return { text: t, options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: i ? 'right' : 'left' } }; })];
      pp.slice(0, 16).forEach(function (x, i) {
        var f = { color: i % 2 ? C.velo : C.bianco };
        tab.push([x.nome, n1(x.p), n1(x.d), n1(x.tot), pct(x.occ * 100), n0(x.gg), n0(x.over), n0(x.np), K.dk == null ? '–' : n0(x.dk), x.mail + ' (' + x.tec + '/' + (x.mail - x.tec) + ')', x.dk ? n1(x.diff) : '–']
          .map(function (v, j) { return { text: String(v), options: { fill: f, align: j ? 'right' : 'left', bold: j === 3, color: j === 4 && x.occ > 1 ? C.rosso : C.scuro } }; }));
      });
      tab.push(['Team', n1(K.P), n1(K.D), n1(K.T), pct(K.occ), n0(K.gg), n0(K.over), n0(K.prj), K.dk == null ? '–' : n0(K.dk), K.mail + ' (' + K.tec + '/' + (K.mail - K.tec) + ')', K.diff == null ? '–' : n1(K.diff)]
        .map(function (v, j) { return { text: String(v), options: { bold: true, fill: { color: C.chiaro }, align: j ? 'right' : 'left' } }; }));
      s.addTable(tab, { x: 0.5, y: 1.45, w: 12.33, colW: [2.33, 0.95, 0.95, 0.95, 0.9, 0.85, 0.85, 0.95, 1.0, 1.7, 0.9], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.28, autoPage: true, autoPageRepeatHeader: true, newSlideStartY: 1.45 });
      if (pp.length > 16) nota(s, 'Sono mostrate le 16 persone con più ore; l\'elenco completo è nel Cruscotto (Copia tabella).');

      // 7 · progetti del periodo
      s = P.addSlide(); testata(s, 'Progetti del periodo', D.progetti.length ? 'I progetti con più ore pianificate nel periodo' : 'Nessun progetto con ore nel periodo', D);
      if (D.progetti.length) {
        var tp = [['CRM', 'Progetto', 'Persone', 'Priorità', 'Ore'].map(function (t, i) { return { text: t, options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: i === 4 ? 'right' : 'left' } }; })];
        D.progetti.slice(0, 15).forEach(function (x, i) { var f = { color: i % 2 ? C.velo : C.bianco };
          tp.push([x.crm || '–', x.nome, x.persone, x.prio || '–', n1(x.h) + ' h'].map(function (v, j) { return { text: String(v), options: { fill: f, align: j === 4 ? 'right' : 'left', color: j === 3 && v === 'Alta' ? C.rosso : C.scuro, bold: j === 4 } }; })); });
        s.addTable(tp, { x: 0.5, y: 1.45, w: 12.33, colW: [1.6, 5.4, 3.2, 1.0, 1.13], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.3 });
        if (D.progetti.length > 15) nota(s, 'Altri ' + (D.progetti.length - 15) + ' progetti con meno ore non sono in elenco.');
      }

      // 8 · daily task (solo se ci sono i dati)
      if (K.dk != null && K.dk > 0) {
        s = P.addSlide(); testata(s, 'Daily task', 'Attività registrate per ' + D.passo + ' e mail per persona', D);
        s.addText(confronto(D, 'dk'), { x: 0.5, y: 1.45, w: 6.4, h: 0.3, fontFace: F, fontSize: 10, color: C.ardesia, margin: 0 });
        grafLinee(P, s, serieLinee(D, 'dk', 'Daily task', C.daily), { x: 0.5, y: 1.8, w: 6.4, h: 4.65, valAxisMinVal: 0, legendFontSize: 9 });
        var pm = pp.filter(function (x) { return x.mail; });
        if (pm.length) s.addChart(P.ChartType.bar, [{ name: 'Tecniche', labels: pm.map(function (x) { return x.nome; }), values: pm.map(function (x) { return x.tec; }) }, { name: 'Commerciali', labels: pm.map(function (x) { return x.nome; }), values: pm.map(function (x) { return x.mail - x.tec; }) }],
          asse({ x: 7.1, y: 1.45, w: 5.73, h: 5.0, barDir: 'bar', barGrouping: 'stacked', chartColors: [C.ardesia, C.arancio], catAxisOrientation: 'maxMin', valAxisMinVal: 0, barGapWidthPct: 35 }));
      }

      return P.write({ outputType: 'blob' }).then(function (blob) { return { blob: blob, nome: D.nomeFile }; });
    });
  }

  window.MappaPresentazione = { crea: crea };
})();
