/*
 * Mappa carichi – Attività esterne (appuntamenti, telefonate, visite): moduli precompilati, KPI ed export per il calendario.
 * Richiesta di Marco 16/12/2026: per le persone segnate «lavora anche all'esterno» (es. Andrea dal 2027) i KPI dei resoconti
 * comprendono anche appuntamenti, telefonate e visite, con esito, e tutto si può esportare nel calendario.
 * Qui c'è solo calcolo (niente pagina, niente database): si prova da solo con esterni.test.js.
 * La pagina usa queste funzioni attraverso window.oboEsterni. Scritto in ES5, senza librerie.
 *
 * Attività: { id, tipo, quando (ISO con fuso), durata_min, cliente, contatto, luogo, oggetto, note, stato, esito, esito_note, prossimo_passo, prossimo_quando }
 * Stato: programmata | svolta | annullata (annullare non cancella: resta nello storico).
 */
(function (root) {
  'use strict';

  var TIPI = [
    { id: 'appuntamento', nome: 'Appuntamento', durata: 60, luogo: true },
    { id: 'telefonata', nome: 'Telefonata', durata: 15, luogo: false },
    { id: 'visita', nome: 'Visita / sopralluogo', durata: 120, luogo: true }
  ];

  // moduli precompilati: oggetti usati più spesso, con la durata consigliata
  var PRESET = {
    appuntamento: [
      { nome: 'Primo contatto', oggetto: 'Primo contatto e presentazione OBO', durata: 45 },
      { nome: 'Presentazione prodotti', oggetto: 'Presentazione prodotti e soluzioni', durata: 60 },
      { nome: 'Offerta', oggetto: 'Discussione dell\'offerta', durata: 45 },
      { nome: 'Progetto', oggetto: 'Revisione del progetto e della distinta', durata: 60 }
    ],
    telefonata: [
      { nome: 'Primo contatto', oggetto: 'Primo contatto telefonico', durata: 15 },
      { nome: 'Seguito offerta', oggetto: 'Seguito dell\'offerta inviata', durata: 15 },
      { nome: 'Fissare appuntamento', oggetto: 'Fissare un appuntamento', durata: 10 },
      { nome: 'Assistenza tecnica', oggetto: 'Chiarimenti tecnici', durata: 20 }
    ],
    visita: [
      { nome: 'Sopralluogo', oggetto: 'Sopralluogo in cantiere', durata: 120 },
      { nome: 'Visita al cliente', oggetto: 'Visita al cliente', durata: 90 },
      { nome: 'Cantiere in corso', oggetto: 'Verifica del cantiere in corso', durata: 90 },
      { nome: 'Fiera / evento', oggetto: 'Fiera o evento', durata: 240 }
    ]
  };

  var ESITI = [
    { id: 'positivo', nome: 'Positivo (interessato)' },
    { id: 'offerta_richiesta', nome: 'Offerta richiesta' },
    { id: 'da_ricontattare', nome: 'Da ricontattare' },
    { id: 'nessun_interesse', nome: 'Nessun interesse' },
    { id: 'non_raggiunto', nome: 'Non raggiunto' }
  ];
  var STATI = { programmata: 'Programmata', svolta: 'Svolta', annullata: 'Annullata' };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function nomeTipo(id) { for (var i = 0; i < TIPI.length; i++) if (TIPI[i].id === id) return TIPI[i].nome; return id; }
  function nomeEsito(id) { for (var i = 0; i < ESITI.length; i++) if (ESITI[i].id === id) return ESITI[i].nome; return ''; }

  // bozza precompilata per un tipo (e, se c'è, un modulo): data e ora di inizio in ora locale
  function bozza(tipo, presetIdx, quando) {
    var t = null, i; for (i = 0; i < TIPI.length; i++) if (TIPI[i].id === tipo) t = TIPI[i];
    if (!t) t = TIPI[0];
    var p = (PRESET[t.id] || [])[presetIdx == null ? 0 : presetIdx] || null;
    return { tipo: t.id, quando: quando || null, durata_min: p ? p.durata : t.durata, oggetto: p ? p.oggetto : '', cliente: '', contatto: '', luogo: '', note: '', stato: 'programmata', esito: null, esito_note: '', prossimo_passo: '', prossimo_quando: null };
  }

  // «aaaa-mm-ggThh:mm» (campo datetime-local) → Date locale; e il contrario
  function daCampo(s) { var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(s || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0) : null; }
  function perCampo(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function giornoLocale(q) { var d = q instanceof Date ? q : new Date(q); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  // KPI di un elenco di attività (le annullate non contano). Stessi conteggi di _mc_esterni_stat nell'SQL 24.
  // giorni = giorni lavorativi del periodo (per i contatti al giorno); adesso = Date (per le programmate scadute)
  function kpi(righe, giorni, adesso) {
    var o = { tot: 0, svolte: 0, programmate: 0, annullate: 0, appuntamenti: 0, telefonate: 0, visite: 0, raggiunti: 0, non_raggiunti: 0, positivi: 0, offerte: 0, da_ricontattare: 0, senza_esito: 0, scadute: 0, ore: 0, quota_positivi: null, al_giorno: null };
    var adesso_ = adesso || new Date(), min = 0;
    (righe || []).forEach(function (r) {
      if (r.stato === 'annullata') { o.annullate++; return; }
      o.tot++;
      if (r.stato === 'programmata') { o.programmate++; if (new Date(r.quando) < adesso_) o.scadute++; return; }
      if (r.stato !== 'svolta') return;
      o.svolte++; min += +r.durata_min || 0;
      if (r.tipo === 'appuntamento') o.appuntamenti++; else if (r.tipo === 'telefonata') o.telefonate++; else if (r.tipo === 'visita') o.visite++;
      if (!r.esito) o.senza_esito++;
      else if (r.esito === 'non_raggiunto') o.non_raggiunti++;
      else o.raggiunti++;
      if (r.esito === 'positivo' || r.esito === 'offerta_richiesta') o.positivi++;
      if (r.esito === 'offerta_richiesta') o.offerte++;
      if (r.esito === 'da_ricontattare') o.da_ricontattare++;
    });
    o.ore = Math.round(min / 6) / 10;
    if (o.raggiunti > 0) o.quota_positivi = Math.round(100 * o.positivi / o.raggiunti);
    if (giorni > 0) o.al_giorno = Math.round(10 * o.svolte / giorni) / 10;
    return o;
  }

  function perPeriodo(righe, da, a) { return (righe || []).filter(function (r) { var g = giornoLocale(r.quando); return g >= da && g <= a; }); }

  // ---- calendario (.ics) ----
  function utf8Len(ch) { var c = ch.charCodeAt(0); return c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xD800 && c < 0xE000) ? 2 : 3; } // le coppie surrogate: 2 + 2 = 4
  function icsEsc(t) { return String(t == null ? '' : t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function fold(line) {
    var out = [], cur = '', bytes = 0, i, ch, b;
    for (i = 0; i < line.length; i++) {
      ch = line.charAt(i); b = utf8Len(ch);
      if (bytes + b > 75) { out.push(cur); cur = ' '; bytes = 1; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join('\r\n');
  }
  function utc(d) { return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z'; }

  function titolo(r) {
    var base = nomeTipo(r.tipo) + (r.cliente ? ' · ' + r.cliente : '');
    return r.oggetto ? base + ' – ' + r.oggetto : base;
  }
  function descrizione(r) {
    var l = [];
    if (r.contatto) l.push('Contatto: ' + r.contatto);
    if (r.oggetto) l.push('Oggetto: ' + r.oggetto);
    if (r.note) l.push('Note: ' + r.note);
    if (r.stato === 'svolta') {
      if (r.esito) l.push('Esito: ' + nomeEsito(r.esito));
      if (r.esito_note) l.push('Note esito: ' + r.esito_note);
    }
    if (r.prossimo_passo) l.push('Prossimo passo: ' + r.prossimo_passo + (r.prossimo_quando ? ' (entro il ' + r.prossimo_quando + ')' : ''));
    return l.join('\n');
  }

  // righe → testo .ics (le annullate non entrano). adesso: Date per il DTSTAMP (si passa per avere test ripetibili)
  function ics(righe, persona, adesso) {
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//OBO Italia//Mappa carichi attivita esterne//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + icsEsc('Attività esterne' + (persona ? ' · ' + persona : ''))];
    var st = utc(adesso || new Date());
    (righe || []).forEach(function (r) {
      if (r.stato === 'annullata') return;
      var d0 = new Date(r.quando), d1 = new Date(d0.getTime() + (+r.durata_min || 30) * 60000);
      L.push('BEGIN:VEVENT', 'UID:' + String(r.id || (r.quando + r.tipo)) + '@obo-attivita-esterne', 'DTSTAMP:' + st, 'DTSTART:' + utc(d0), 'DTEND:' + utc(d1),
        'SUMMARY:' + icsEsc(titolo(r)));
      if (r.luogo) L.push('LOCATION:' + icsEsc(r.luogo));
      var ds = descrizione(r); if (ds) L.push('DESCRIPTION:' + icsEsc(ds));
      L.push('CATEGORIES:' + icsEsc(nomeTipo(r.tipo)), 'STATUS:' + (r.stato === 'svolta' ? 'CONFIRMED' : 'TENTATIVE'), 'TRANSP:OPAQUE', 'X-MICROSOFT-CDO-BUSYSTATUS:BUSY',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(titolo(r)), 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }

  // controllo prima di salvare: testo dell'errore oppure ''
  function controlla(r) {
    if (!r || !r.tipo) return 'Scegli il tipo di attività.';
    if (!r.quando || isNaN(new Date(r.quando).getTime())) return 'Indica data e ora.';
    var d = +r.durata_min; if (!(d >= 5 && d <= 720)) return 'La durata deve essere tra 5 minuti e 12 ore.';
    if (r.stato === 'svolta' && !r.esito) return 'Segna l\'esito dell\'attività svolta.';
    return '';
  }

  root.oboEsterni = { TIPI: TIPI, PRESET: PRESET, ESITI: ESITI, STATI: STATI, nomeTipo: nomeTipo, nomeEsito: nomeEsito, bozza: bozza, daCampo: daCampo, perCampo: perCampo,
    giornoLocale: giornoLocale, kpi: kpi, perPeriodo: perPeriodo, icsEsc: icsEsc, fold: fold, ics: ics, titolo: titolo, controlla: controlla };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.oboEsterni;
})(typeof window !== 'undefined' ? window : globalThis);
