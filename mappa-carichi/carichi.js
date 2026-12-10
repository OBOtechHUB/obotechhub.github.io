/*
 * Mappa carichi – calcoli del calendario e dei carichi, separati dalla pagina (Marco 10/12/2026, controllo completo)
 * per poterli provare da soli: mappa-carichi/carichi.test.js gira prima di ogni pubblicazione.
 * Qui non c'è niente che tocchi la pagina o il database: solo date, festività e ore.
 * La pagina (index.html) usa queste funzioni attraverso window.oboCarichi.
 *
 * Progetto: { person, start: 'aaaa-mm-gg', days, hpd }  oppure con giorni scelti { person, dates: { 'aaaa-mm-gg': ore }, days }.
 * «isWork(d)» è la funzione che dice se un giorno è lavorativo (feriale, non festivo, non chiusura aziendale).
 */
(function (root) {
  'use strict';
  var FEST_FISSE = { '01-01': 'Capodanno', '01-06': 'Epifania', '04-25': 'Festa della Liberazione', '05-01': 'Festa del Lavoro', '06-02': 'Festa della Repubblica', '08-15': 'Ferragosto', '11-01': 'Ognissanti', '12-08': 'Immacolata', '12-25': 'Natale', '12-26': 'Santo Stefano' };

  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function addDays(d, n) { d = new Date(d); d.setDate(d.getDate() + n); return d; }

  /** Domenica di Pasqua (calcolo gregoriano di Meeus/Jones/Butcher). */
  function pasqua(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(y, mese - 1, giorno);
  }

  /**
   * Festività dell'anno: { 'aaaa-mm-gg': nome }. Nazionali italiane, Pasquetta, santo patrono ('mm-gg') e chiusure
   * aziendali [{ dal, al, nome, annullata }] (una festa nazionale non viene sostituita dal patrono o da una chiusura).
   */
  function festiviAnno(y, calaz) {
    calaz = calaz || {};
    var m = {}; Object.keys(FEST_FISSE).forEach(function (k) { m[y + '-' + k] = FEST_FISSE[k]; });
    var pq = pasqua(y), pm = new Date(pq); pm.setDate(pq.getDate() + 1); m[iso(pm)] = 'Lunedì dell\'Angelo (Pasquetta)';
    if (calaz.patrono && /^\d{2}-\d{2}$/.test(calaz.patrono)) m[y + '-' + calaz.patrono] = m[y + '-' + calaz.patrono] || 'Santo patrono';
    (calaz.chiusure || []).forEach(function (c) { if (c.annullata || !c.dal) return; for (var d = parse(c.dal); iso(d) <= (c.al || c.dal); d.setDate(d.getDate() + 1)) if (d.getFullYear() === y && !m[iso(d)]) m[iso(d)] = c.nome || 'Chiusura aziendale'; });
    return m;
  }

  function isFeriale(d) { return d.getDay() !== 0 && d.getDay() !== 6; }
  /** Funzione «giorno lavorativo» per un calendario aziendale (con memoria degli anni già calcolati). */
  function creaIsWork(calaz) {
    var cache = {};
    return function (d) { var y = d.getFullYear(), f = cache[y] || (cache[y] = festiviAnno(y, calaz)); return isFeriale(d) && !f[iso(d)]; };
  }
  /** Il giorno stesso se è lavorativo, altrimenti il primo lavorativo successivo. */
  function nextWork(d, isWork) { d = new Date(d); for (var g = 0; g < 400 && !isWork(d); g++) d.setDate(d.getDate() + 1); return d; }
  /** Lunedì della settimana (sabato e domenica vanno al lunedì dopo). */
  function mondayOf(d) {
    d = new Date(d); var w = d.getDay();
    if (w === 6) d.setDate(d.getDate() + 2); else if (w === 0) d.setDate(d.getDate() + 1); else d.setDate(d.getDate() - (w - 1));
    return d;
  }

  /** Ore totali del progetto. */
  function totalH(p) { if (p.dates) { var t = 0; Object.keys(p.dates).forEach(function (k) { t += Number(p.dates[k]); }); return t; } return p.days * p.hpd; }
  /** Ore del progetto in un giorno (con giorni scelti: quelle scritte per quel giorno). */
  function projHours(p, k) { return p.dates ? Number(p.dates[k] || 0) : Number(p.hpd); }
  /** Ultimo giorno di lavoro del progetto. */
  function endDate(p, isWork) {
    if (p.dates) { var ks = Object.keys(p.dates).sort(); if (ks.length) return parse(ks[ks.length - 1]); }
    var d = nextWork(parse(p.start), isWork), n = Math.max(1, Math.round(p.days));
    for (var i = 1; i < n; i++) d = nextWork(addDays(d, 1), isWork);
    return d;
  }

  /**
   * Distribuisce le ore dei progetti sui giorni: { 'persona|aaaa-mm-gg': { h: ore del giorno, items: [progetti] } }.
   * I progetti con giorni scelti usano le loro date così come sono; gli altri occupano «days» giorni lavorativi
   * consecutivi dal primo giorno lavorativo utile, «hpd» ore al giorno, saltando fine settimana, festivi e chiusure.
   */
  function distribuisci(progetti, isWork) {
    var m = {};
    progetti.forEach(function (p) {
      if (p.dates) {
        Object.keys(p.dates).forEach(function (dk) {
          var k2 = p.person + '|' + dk;
          if (!m[k2]) m[k2] = { h: 0, items: [] };
          m[k2].h += Number(p.dates[dk]); m[k2].items.push(p);
        });
        return;
      }
      var d = nextWork(parse(p.start), isWork), n = Math.max(1, Math.round(p.days));
      for (var i = 0; i < n; i++) {
        var k = p.person + '|' + iso(d);
        if (!m[k]) m[k] = { h: 0, items: [] };
        m[k].h += Number(p.hpd); m[k].items.push(p);
        d = nextWork(addDays(d, 1), isWork);
      }
    });
    return m;
  }

  /** Giorni lavorativi tra due date ISO comprese. */
  function giorniLavorativi(da, a, isWork) { var n = 0; for (var d = parse(da); iso(d) <= a; d = addDays(d, 1)) if (isWork(d)) n++; return n; }

  /**
   * Ore fatte mancanti (blocco della Mappa, Marco 10/12/2026): per ogni settimana già finita, da `dal` (lunedì, ISO) fino alla
   * settimana scorsa, le persone che avevano ore pianificate e non hanno confermato le ore fatte.
   * Non conta chi era assente per tutti i giorni lavorativi di quella settimana e chi è assente oggi (non può caricarle).
   * o = { oggi: Date, dal: 'AAAA-MM-GG', persone: [nomi], confermata(nome, lunedìISO), pianificate(nome, lunedìISO) → ore,
   *       assente(nome, giornoISO), isWork(Date) }  →  [{ sett: lunedìISO, persone: [nomi] }] dalla più vecchia
   */
  function oreMancanti(o) {
    var out = [], ultima = addDays(mondayOf(o.oggi), -7), oggiIso = iso(o.oggi);
    for (var d = mondayOf(parse(o.dal)); iso(d) <= iso(ultima); d = addDays(d, 7)) {
      var s = iso(d), chi = [];
      for (var k = 0; k < o.persone.length; k++) {
        var n = o.persone[k];
        if (o.confermata(n, s) || !(o.pianificate(n, s) > 0) || o.assente(n, oggiIso)) continue;
        var lav = 0, ass = 0;
        for (var j = 0; j < 7; j++) { var g = addDays(d, j); if (o.isWork(g)) { lav++; if (o.assente(n, iso(g))) ass++; } }
        if (lav > 0 && ass === lav) continue;
        chi.push(n);
      }
      if (chi.length) out.push({ sett: s, persone: chi });
    }
    return out;
  }

  /**
   * Dati del CRM mancanti (blocco della Mappa, Marco 10/12/2026: «deve caricare il file CRM, non le ore fatte»).
   * A inizio settimana i dati del CRM devono arrivare almeno all'ultimo giorno lavorativo della settimana scorsa.
   * o = { oggi: Date, dal: lunedì ISO da cui vale la regola, ultimo: ultimo giorno ISO con attività del CRM ('' = nessuna), isWork(Date) }
   * → { manca: bool, finoA: giorno ISO richiesto ('' se la regola non vale ancora), ultimo, settimane: [lunedì ISO delle settimane finite non coperte] }
   */
  function crmMancante(o) {
    var lunScorso = addDays(mondayOf(o.oggi), -7), out = { manca: false, finoA: '', ultimo: o.ultimo || '', settimane: [] };
    if (iso(lunScorso) < iso(mondayOf(parse(o.dal)))) return out;
    var ultimoLav = function (lun) { for (var j = 6; j >= 0; j--) { var g = addDays(lun, j); if (o.isWork(g)) return iso(g); } return ''; };
    out.finoA = ultimoLav(lunScorso);
    for (var d = mondayOf(parse(o.dal)); iso(d) <= iso(lunScorso); d = addDays(d, 7)) { var f = ultimoLav(d); if (f && (o.ultimo || '') < f) out.settimane.push(iso(d)); }
    out.manca = !!out.finoA && (o.ultimo || '') < out.finoA;
    if (!out.manca) out.settimane = [];
    return out;
  }

  var api = { FEST_FISSE: FEST_FISSE, pad: pad, iso: iso, parse: parse, addDays: addDays, pasqua: pasqua, festiviAnno: festiviAnno, isFeriale: isFeriale,
    creaIsWork: creaIsWork, nextWork: nextWork, mondayOf: mondayOf, totalH: totalH, projHours: projHours, endDate: endDate, distribuisci: distribuisci, giorniLavorativi: giorniLavorativi, oreMancanti: oreMancanti, crmMancante: crmMancante };
  root.oboCarichi = api;
})(typeof window !== 'undefined' ? window : globalThis);
