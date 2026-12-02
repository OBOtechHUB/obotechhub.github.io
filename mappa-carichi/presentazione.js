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
      s = P.addSlide(); testata(s, 'Riepilogo del periodo', D.intervallo + ' · ore disponibili: ' + n1(K.cap) + ' h (' + K.giorni + ' giorni lavorativi × ' + K.oreGiorno + ' h × ' + D.persone.length + ' persone' + (K.assOre > 0.01 ? ', meno ' + n1(K.assOre) + ' h di assenze' : '') + ')', D);
      var tiles = [
        [n1(K.T) + ' h', 'Ore impegnate', 'progetti ' + n1(K.P) + ' h · daily task ' + n1(K.D) + ' h'],
        [pct(K.occ), 'Occupazione del team', n1(K.T) + ' h su ' + n1(K.cap) + ' h disponibili'],
        [pct(K.quota), 'Quota daily task', 'ore dei daily task sul totale'],
        [n0(K.prj), 'Progetti attivi', 'con ore nel periodo'],
        [K.dk == null ? '–' : n0(K.dk), 'Daily task registrati', K.dk == null ? 'dato non disponibile' : K.mail + ' mail (' + K.tec + ' tecniche, ' + (K.mail - K.tec) + ' commerciali)'],
        [K.diff == null ? '–' : n1(K.diff), 'Difficoltà media', 'daily task, da 1 a 5'],
        [n0(K.over), 'Giorni-persona oltre le ore disponibili', 'giorni con troppe ore']
      ];
      tiles.forEach(function (t, i) {
        var col = i % 4, riga = Math.floor(i / 4), x = 0.5 + col * 3.13, y = 1.6 + riga * 2.45;
        s.addShape('roundRect', { x: x, y: y, w: 2.93, h: 2.2, rectRadius: 0.12, fill: { color: i === 1 ? C.scuro : C.velo }, line: { color: i === 1 ? C.scuro : C.velo } });
        s.addShape('rect', { x: x + 0.25, y: y + 0.25, w: 0.5, h: 0.06, fill: { color: C.arancio }, line: { color: C.arancio } });
        s.addText(t[0], { x: x + 0.25, y: y + 0.4, w: 2.5, h: 0.8, fontFace: F, fontSize: 32, bold: true, color: i === 1 ? C.bianco : C.scuro, margin: 0 });
        s.addText(t[1], { x: x + 0.25, y: y + 1.2, w: 2.5, h: 0.35, fontFace: F, fontSize: 13, bold: true, color: i === 1 ? C.arancio : C.ardesia, margin: 0 });
        s.addText(t[2], { x: x + 0.25, y: y + 1.55, w: 2.5, h: 0.5, fontFace: F, fontSize: 10, color: i === 1 ? C.chiaro : C.grigio, margin: 0, valign: 'top' });
      });
      if (D.fino || (D.crm && D.crm.manca.length)) nota(s, [D.fino ? D.fino.testo : '', D.crm && D.crm.manca.length ? 'Dati del CRM fino a ' + D.crm.ultimo + ': mancano ' + D.crm.manca.length + ' giorni lavorativi.' : ''].filter(Boolean).join(' '), 6.15);
      if (!K.dailyOk) nota(s, 'Con un filtro di progetto, priorità o stato i daily task non si contano.', 6.55);
      else if (D.festivi && D.festivi.length) nota(s, 'Festivi e chiusure del periodo (non contano come giorni lavorativi): ' + D.festivi.slice(0, 8).join(', ') + (D.festivi.length > 8 ? '…' : '') + '.', 6.55);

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
          s.addText('Giorni-persona oltre le ore disponibili', { x: 6.83, y: 1.45, w: 6, h: 0.3, fontFace: F, fontSize: 13, bold: true, color: C.scuro, margin: 0 });
          s.addText(confronto(D, 'over'), { x: 6.83, y: 1.75, w: 6, h: 0.3, fontFace: F, fontSize: 10, color: C.ardesia, margin: 0 });
          grafLinee(P, s, serieLinee(D, 'over', 'Oltre ' + K.oreGiorno + ' h', C.rosso), { x: 6.83, y: 2.1, w: 6.0, h: 4.35, valAxisMinVal: 0, legendFontSize: 9 });
        }
      };
      var ordine = ['ore', 'occ', 'prj'], primo = { quota: 'occ', over: 'prj' }[D.primo] || D.primo;
      if (ordine.indexOf(primo) > 0) { ordine.splice(ordine.indexOf(primo), 1); ordine.unshift(primo); }
      ordine.forEach(function (k) { andamenti[k](); });

      // sovraccarichi e spazio libero nel periodo (come nel Cruscotto)
      (function () {
        var st = D.stato.filter(function (x) { return x.livello; }).sort(function (a, b) { return b.occ - a.occ; });
        s = P.addSlide(); testata(s, 'Sovraccarichi e spazio libero', 'Nel periodo: ore pianificate contro ore disponibili per persona, assenze comprese', D);
        if (!st.length) { nota(s, 'Nessun sovraccarico e nessuno sotto il 50% nel periodo.', 2); return; }
        var colore = { rosso: C.rosso, giallo: C.arancio, verde: '2F8F5B' }, testo = { rosso: 'Oltre le ore disponibili', giallo: 'Quasi pieno', verde: 'Ha spazio per nuovi lavori' };
        st.slice(0, 12).forEach(function (x, i) {
          var col = i % 3, riga = Math.floor(i / 3), xx = 0.5 + col * 4.15, yy = 1.5 + riga * 1.25;
          s.addShape('rect', { x: xx, y: yy, w: 3.95, h: 1.1, fill: { color: C.velo }, line: { color: C.velo } });
          s.addShape('rect', { x: xx, y: yy, w: 0.09, h: 1.1, fill: { color: colore[x.livello] }, line: { color: colore[x.livello] } });
          s.addText(x.nome + ' · ' + (x.cap ? pct(x.occ * 100) : 'assente'), { x: xx + 0.22, y: yy + 0.1, w: 3.6, h: 0.35, fontFace: F, fontSize: 13, bold: true, color: C.scuro, margin: 0 });
          s.addText(testo[x.livello] + ' · ' + n1(x.tot) + ' h su ' + n1(x.cap) + ' h' + (x.over ? ' · ' + x.over + (x.over === 1 ? ' giorno oltre' : ' giorni oltre') : '') + (x.ass ? ' · assenze ' + n1(x.ass) + ' h' : '') + (x.livello === 'verde' && x.competenze && x.competenze.length ? ' · sa fare: ' + x.competenze.join(', ') : ''), { x: xx + 0.22, y: yy + 0.48, w: 3.6, h: 0.5, fontFace: F, fontSize: 10, color: C.ardesia, margin: 0, valign: 'top' });
        });
        nota(s, 'Rosso: più ore delle disponibili o giorni oltre · giallo: dal 90% · verde: sotto il 50%.');
      })();

      // calendario del periodo: persona × giorno (o settimana, mese), colore = ore pianificate sulle ore disponibili
      (function () {
        var cal = D.calendario; if (!cal.righe.length || !cal.colonne.length) return;
        var nC = cal.colonne.length, wNome = 2.1, wTot = 12.33 - wNome, wC = wTot / nC, fs = nC > 24 ? 6 : nC > 16 ? 7 : 8;
        s = P.addSlide(); testata(s, 'Calendario del periodo', 'Per ' + D.passo + ': ore pianificate sulle ore disponibili di ogni persona (rigato = assente)', D);
        var mix = function (p) { // dal grigio chiaro all'arancio OBO
          var a = [228, 235, 237], b = [243, 155, 0], t = Math.max(0, Math.min(1, p)); return a.map(function (v, i) { return ('0' + Math.round(v + (b[i] - v) * t).toString(16)).slice(-2); }).join('').toUpperCase(); };
        var head = [{ text: 'Persona', options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, fontSize: 9 } }].concat(cal.colonne.map(function (l) { return { text: l, options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: 'center', fontSize: fs } }; }));
        var rows = [head].concat(cal.righe.slice(0, 16).map(function (r) {
          return [{ text: r.nome, options: { fontSize: 9, bold: true } }].concat(r.celle.map(function (c) {
            var p = c.cap ? c.h / c.cap : (c.h ? 2 : 0), fill, txt = '', col = C.scuro;
            if (!c.cap && c.ass) { fill = 'D5DEE2'; txt = (c.tipi[0] || 'ASS').slice(0, 3).toUpperCase(); col = C.ardesia; }
            else if (!c.h) { fill = C.bianco; }
            else if (p > 1.001) { fill = C.rosso; txt = D.passo === 'giorno' ? n1(c.h) : pct(p * 100); col = C.bianco; }
            else { fill = mix(p); txt = D.passo === 'giorno' ? n1(c.h) : pct(p * 100); }
            return { text: txt, options: { fill: { color: fill }, color: col, align: 'center', fontSize: fs } };
          }));
        }));
        s.addTable(rows, { x: 0.5, y: 1.45, w: 12.33, colW: [wNome].concat(cal.colonne.map(function () { return wC; })), fontFace: F, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.28 });
        nota(s, (D.passo === 'giorno' ? 'Numero = ore pianificate quel giorno. ' : 'Percentuale = ore pianificate sulle ore disponibili. ') + 'Rosso = oltre le ore disponibili · grigio con sigla = assente (FER ferie, PER permesso, TRA trasferta, FOR formazione).' + (cal.righe.length > 16 ? ' Mostrate le prime 16 persone.' : ''));
      })();

      // consegne e ritardi
      // email del CRM e daily task: giorni senza dati e daily task mancanti (02/12/2026)
      if (D.crm) (function () {
        var cc = D.crm, ns = cc.persone.reduce(function (a, x) { return a + x.senza.length; }, 0);
        s = P.addSlide(); testata(s, 'Email del CRM e daily task', cc.manca.length ? 'Dati del CRM fino a ' + cc.ultimo + ' · mancano ' + cc.manca.length + ' giorni lavorativi: i numeri contano solo i giorni con i dati' : 'Dati del CRM completi fino a ' + cc.ultimo, D);
        if (!cc.fino) { nota(s, 'Nel periodo non ci sono ancora dati del CRM.', 1.6); return; }
        var tC = [['Persona', 'Email nel CRM', 'Al giorno', 'Mail nei daily task', 'Giorni con email nel CRM ma senza daily task'].map(function (t, i) { return { text: t, options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: i && i < 4 ? 'right' : 'left' } }; })];
        cc.persone.slice(0, 14).forEach(function (x, i) { var f = { color: i % 2 ? C.velo : C.bianco };
          tC.push([x.nome, x.collegato ? String(x.crm) : '–', x.collegato ? n1(x.alGiorno) : '–', String(x.mail), x.senza.length ? x.senza.length + ': ' + x.senza.slice(0, 8).join(', ') + (x.senza.length > 8 ? '…' : '') : x.collegato ? 'nessuno' : 'non nel CRM'].map(function (v, j) {
            return { text: v, options: { fill: f, align: j && j < 4 ? 'right' : 'left', bold: j === 4 && x.senza.length > 0, color: j === 4 && x.senza.length ? C.rosso : C.scuro } }; })); });
        s.addTable(tC, { x: 0.5, y: 1.45, w: 12.33, colW: [2.6, 1.5, 1.2, 1.7, 5.33], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.3 });
        var t = 'Conteggio fino a ' + cc.fino + ' (' + cc.giorni + ' giorni lavorativi).';
        if (cc.manca.length) t += ' Giorni senza dati del CRM: ' + cc.manca.slice(0, 10).join(', ') + (cc.manca.length > 10 ? '…' : '') + '.';
        if (ns) t += ' ' + ns + ' giorni-persona hanno email nel CRM ma nessun daily task nella Mappa: il carico di quei giorni è più basso del vero.';
        nota(s, t, 6.3);
      })();

      if (D.consegne && D.consegne.length) (function () {
        s = P.addSlide(); var rit = D.consegne.filter(function (x) { return x.stato === 'ritardo'; }).length;
        testata(s, 'Consegne e ritardi', D.consegne.length + (D.consegne.length === 1 ? ' progetto' : ' progetti') + ' con consegna nel periodo o in ritardo' + (rit ? ' · ' + rit + ' in ritardo' : ''), D);
        var lab = { ritardo: 'In ritardo', vicino: 'Entro 7 giorni', ok: 'In tempo', fatto: 'Consegna passata' }, col = { ritardo: C.rosso, vicino: C.arancio, ok: '2F8F5B', fatto: C.grigio };
        var tC = [['Consegna', 'CRM', 'Progetto', 'Persona', 'Ultimo giorno pianificato', 'Ore dopo la consegna', 'Stato'].map(function (t, i) { return { text: t, options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: i === 5 ? 'right' : 'left' } }; })];
        D.consegne.slice(0, 15).forEach(function (x, i) { var f = { color: i % 2 ? C.velo : C.bianco };
          tC.push([x.consegna, x.crm || '–', x.nome, x.persona, x.fine, x.dopo ? n1(x.dopo) + ' h' : '–', lab[x.stato]].map(function (v, j) { return { text: String(v), options: { fill: f, align: j === 5 ? 'right' : 'left', bold: j === 6, color: j === 6 ? col[x.stato] : C.scuro } }; })); });
        s.addTable(tC, { x: 0.5, y: 1.45, w: 12.33, colW: [1.3, 1.3, 3.6, 2.0, 1.7, 1.2, 1.23], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.3 });
      })();

      // linea del tempo dei progetti
      if (D.gantt && D.gantt.some(function (r) { return r.barre.length; })) (function () {
        s = P.addSlide(); testata(s, 'Linea del tempo dei progetti', 'Colore = priorità (rosso alta, arancio media, grigio bassa) · ◆ = consegna', D);
        var pd = function (ds) { var q = ds.split('-'); return new Date(+q[0], q[1] - 1, +q[2]); }, isoL = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }, d0 = pd(D.da), d1 = pd(D.a), giorni = Math.round((d1 - d0) / 864e5) + 1, ml = 2.2, x0 = 0.5 + ml, iw = 12.33 - ml, y = 1.6, bh = 0.2, gap = 0.06, maxY = 6.75;
        var xd = function (ds) { return x0 + Math.round((pd(ds) - d0) / 864e5) / giorni * iw; }, wDay = iw / giorni, cp = { Alta: C.rosso, Media: C.arancio, Bassa: C.grigio };
        for (var d = new Date(d0); d <= d1; d.setDate(d.getDate() + 1)) if (d.getDate() === 1 || d.getTime() === d0.getTime()) { var xx = xd(isoL(d)); s.addShape('line', { x: xx, y: 1.45, w: 0, h: 5.3, line: { color: C.chiaro, width: 0.5 } }); s.addText(['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'][d.getMonth()] + ' ' + String(d.getFullYear()).slice(2), { x: xx + 0.03, y: 1.3, w: 1, h: 0.2, fontFace: F, fontSize: 8, color: C.grigio, margin: 0 }); }
        var tagliate = 0;
        D.gantt.forEach(function (r) {
          var hh = r.corsie * (bh + gap) + 0.08; if (y + hh > maxY) { tagliate++; return; }
          s.addShape('line', { x: 0.5, y: y, w: 12.33, h: 0, line: { color: C.velo, width: 0.5 } });
          s.addText(r.nome, { x: 0.5, y: y + 0.02, w: ml - 0.1, h: 0.25, fontFace: F, fontSize: 9, bold: true, color: C.scuro, margin: 0 });
          r.barre.forEach(function (b) { var bx = xd(b.s), bw = Math.max(0.05, xd(b.e) - bx + wDay), by = y + 0.04 + b.l * (bh + gap);
            s.addShape('roundRect', { x: bx, y: by, w: bw, h: bh, rectRadius: 0.03, fill: { color: cp[b.prio] || C.arancio }, line: { color: cp[b.prio] || C.arancio } });
            if (bw > 0.7) s.addText(b.nome, { x: bx + 0.03, y: by, w: bw - 0.05, h: bh, fontFace: F, fontSize: 7, color: C.bianco, margin: 0, valign: 'middle', fit: 'shrink' });
            if (b.consegna) s.addShape('diamond', { x: xd(b.consegna) + wDay / 2 - 0.08, y: by + 0.02, w: 0.16, h: 0.16, fill: { color: b.ritardo ? C.rosso : C.scuro }, line: { color: C.bianco, width: 0.5 } }); });
          y += hh;
        });
        if (tagliate) nota(s, 'Altre ' + tagliate + ' persone non entrano nella diapositiva: sono nel Cruscotto.');
      })();

      // ore fatte e pianificate (SQL 13)
      if (D.oreFatte && D.oreFatte.some(function (x) { return x.settimane; })) (function () {
        s = P.addSlide(); testata(s, 'Ore fatte e ore pianificate', 'Solo le settimane confermate da ognuno (ore dei progetti, senza daily task)', D);
        var L = D.oreFatte.filter(function (x) { return x.settimane; }), nomi = L.map(function (x) { return x.nome; });
        s.addChart(P.ChartType.bar, [{ name: 'Pianificate', labels: nomi, values: L.map(function (x) { return Math.round(x.pian * 10) / 10; }) }, { name: 'Fatte', labels: nomi, values: L.map(function (x) { return Math.round(x.fatte * 10) / 10; }) }],
          asse({ x: 0.5, y: 1.45, w: 7.4, h: 5.0, barDir: 'bar', barGrouping: 'clustered', chartColors: [C.chiaro, C.arancio], catAxisOrientation: 'maxMin', valAxisMinVal: 0, barGapWidthPct: 40 }));
        var tO = [['Persona', 'Sett. confermate', 'Differenza'].map(function (t, i) { return { text: t, options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: i ? 'right' : 'left' } }; })];
        D.oreFatte.forEach(function (x, i) { var f = { color: i % 2 ? C.velo : C.bianco }, df = x.fatte - x.pian; tO.push([x.nome, x.settimane + ' / ' + x.settTot, x.settimane ? (df > 0 ? '+' : '') + n1(df) + ' h' : '–'].map(function (v, j) { return { text: v, options: { fill: f, align: j ? 'right' : 'left', color: j === 2 && df > 0.01 ? C.rosso : C.scuro } }; })); });
        s.addTable(tO.slice(0, 16), { x: 8.1, y: 1.45, w: 4.73, colW: [2.2, 1.3, 1.23], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.3 });
      })();

      // assenze del periodo (SQL 12)
      if (D.assenze.length) (function () {
        s = P.addSlide(); var tot = D.assenze.reduce(function (a, x) { return a + x.ore; }, 0);
        testata(s, 'Assenze del periodo', D.assenze.length + (D.assenze.length === 1 ? ' assenza' : ' assenze') + ' · ' + n1(tot) + ' h tolte dalle ore disponibili', D);
        var tA = [['Persona', 'Tipo', 'Dal', 'Al', 'Giorni lav. nel periodo', 'Ore al giorno', 'Ore tolte'].map(function (t, i) { return { text: t, options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: i >= 4 ? 'right' : 'left' } }; })];
        D.assenze.slice(0, 16).forEach(function (x, i) { var f = { color: i % 2 ? C.velo : C.bianco };
          tA.push([x.nome, x.tipo, x.dal, x.al, String(x.giorni), x.oreGiorno >= K.oreGiorno ? 'giornata' : n1(x.oreGiorno) + ' h', n1(x.ore) + ' h'].map(function (v, j) { return { text: v, options: { fill: f, align: j >= 4 ? 'right' : 'left', bold: j === 6 } }; })); });
        s.addTable(tA, { x: 0.5, y: 1.45, w: 12.33, colW: [2.8, 1.6, 1.4, 1.4, 1.9, 1.5, 1.73], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.3 });
        if (D.assenze.length > 16) nota(s, 'Altre ' + (D.assenze.length - 16) + ' assenze non sono in elenco: sono nella sezione Assenze della Mappa carichi.');
      })();

      // 5 · per persona (grafico)
      var pp = D.persone.slice().sort(function (a, b) { return b.tot - a.tot; });
      s = P.addSlide(); testata(s, 'Carico per persona', 'Ore impegnate nel periodo · ore disponibili per persona: ' + n1(K.capPersona) + ' h meno le sue assenze', D);
      if (pp.length) {
        var nomi = pp.map(function (x) { return x.nome; });
        s.addChart(P.ChartType.bar, [{ name: 'Progetti', labels: nomi, values: pp.map(function (x) { return Math.round(x.p * 10) / 10; }) }, { name: 'Daily task', labels: nomi, values: pp.map(function (x) { return Math.round(x.d * 10) / 10; }) }],
          asse({ x: 0.5, y: 1.45, w: 8.3, h: 5.0, barDir: 'bar', barGrouping: 'stacked', chartColors: [C.arancio, C.daily], catAxisOrientation: 'maxMin', barGapWidthPct: 35, valAxisMinVal: 0, catAxisLabelFontSize: 10 }));
        var righe = [[{ text: 'Persona', options: { bold: true, color: C.bianco, fill: { color: C.ardesia } } }, { text: 'Ore', options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: 'right' } }, { text: 'Occup.', options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: 'right' } }]];
        pp.slice(0, 14).forEach(function (x, i) { var f = { fill: { color: i % 2 ? C.velo : C.bianco } }; righe.push([{ text: x.nome, options: f }, { text: n1(x.tot) + ' h', options: { fill: f.fill, align: 'right' } }, { text: pct(x.occ * 100), options: { fill: f.fill, align: 'right', bold: x.occ > 1, color: x.occ > 1 ? C.rosso : C.scuro } }]); });
        s.addTable(righe, { x: 9.0, y: 1.45, w: 3.83, colW: [1.9, 0.98, 0.95], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.3 });
        if (D.evidenza && D.evidenza.length) nota(s, 'In evidenza nel periodo: ' + D.evidenza.join(' · ') + '.', 6.55);
      } else nota(s, 'Nessuna persona nei carichi per i filtri scelti.', 2);

      // 6 · dettaglio per persona (tabella)
      s = P.addSlide(); testata(s, 'Dettaglio per persona', 'Ore, occupazione, progetti e daily task nel periodo', D);
      var intest = ['Persona', 'Progetti h', 'Daily h', 'Totale', 'Occup.', 'Assenze h', 'Giorni', 'Giorni oltre', 'Progetti', 'Daily task', 'Mail (tec/comm)', 'Diff.'];
      var tab = [intest.map(function (t, i) { return { text: t, options: { bold: true, color: C.bianco, fill: { color: C.ardesia }, align: i ? 'right' : 'left' } }; })];
      pp.slice(0, 16).forEach(function (x, i) {
        var f = { color: i % 2 ? C.velo : C.bianco };
        tab.push([x.nome, n1(x.p), n1(x.d), n1(x.tot), pct(x.occ * 100), x.ass ? n1(x.ass) : '–', n0(x.gg), n0(x.over), n0(x.np), K.dk == null ? '–' : n0(x.dk), x.mail + ' (' + x.tec + '/' + (x.mail - x.tec) + ')', x.dk ? n1(x.diff) : '–']
          .map(function (v, j) { return { text: String(v), options: { fill: f, align: j ? 'right' : 'left', bold: j === 3, color: j === 4 && x.occ > 1 ? C.rosso : C.scuro } }; }));
      });
      tab.push(['Team', n1(K.P), n1(K.D), n1(K.T), pct(K.occ), K.assOre > 0.01 ? n1(K.assOre) : '–', n0(K.gg), n0(K.over), n0(K.prj), K.dk == null ? '–' : n0(K.dk), K.mail + ' (' + K.tec + '/' + (K.mail - K.tec) + ')', K.diff == null ? '–' : n1(K.diff)]
        .map(function (v, j) { return { text: String(v), options: { bold: true, fill: { color: C.chiaro }, align: j ? 'right' : 'left' } }; }));
      s.addTable(tab, { x: 0.5, y: 1.45, w: 12.33, colW: [2.13, 0.9, 0.85, 0.9, 0.8, 0.9, 0.75, 0.75, 0.85, 0.95, 1.65, 0.9], fontFace: F, fontSize: 10, color: C.scuro, border: { type: 'solid', pt: 0.5, color: C.chiaro }, rowH: 0.28, autoPage: true, autoPageRepeatHeader: true, newSlideStartY: 1.45 });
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
