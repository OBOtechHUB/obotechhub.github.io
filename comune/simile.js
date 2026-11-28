/*
 * Ricerca che perdona gli errori di battitura, uguale in tutte le app (pubblicato come /simile.js).
 * Si usa solo quando la ricerca esatta non trova niente: «udhmoe» → «udhome», «casetta» → «cassetta».
 * I numeri (codici articolo, numeri CRM) non si correggono mai: un codice deve essere esatto.
 *   oboSimile.distanza(a, b, max)        distanza di battitura (scambio di due lettere vicine = 1), max + 1 se oltre
 *   oboSimile.tolleranza(parola)         errori ammessi: 0 sotto 4 lettere o con cifre, 1 fino a 7 lettere, 2 oltre
 *   oboSimile.correggi(parola, parole)   la parola più vicina dell'elenco (anche come inizio di parola), o null
 *   oboSimile.vale(domanda, testo)       true se ogni parola della domanda è nel testo, esatta o con un errore ammesso
 * ES5, senza librerie. La stessa logica è in src/lib/simile.ts di Progettazione LPS.
 */
(function (radice) {
  function norm(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
  function parole(s) { return norm(s).split(/[^a-z0-9]+/).filter(Boolean); }
  function distanza(a, b, max) {
    var la = a.length, lb = b.length, i, j;
    if (max == null) max = Math.max(la, lb);
    if (Math.abs(la - lb) > max) return max + 1;
    var pp = null, p = [], c;
    for (j = 0; j <= lb; j++) p[j] = j;
    for (i = 1; i <= la; i++) {
      c = [i]; var minimo = i;
      for (j = 1; j <= lb; j++) {
        var costo = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        var v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + costo);
        if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) v = Math.min(v, pp[j - 2] + 1);
        c[j] = v; if (v < minimo) minimo = v;
      }
      if (minimo > max) return max + 1;
      pp = p; p = c;
    }
    return p[lb] > max ? max + 1 : p[lb];
  }
  function tolleranza(w) { return w.length < 4 || /\d/.test(w) ? 0 : w.length < 8 ? 1 : 2; }
  /** distanza tra la parola scritta e una parola del testo, anche solo dal suo inizio (chi scrive può non aver finito la parola) */
  function scarto(w, t, max) {
    var d = distanza(w, t, max);
    if (d > 0 && t.length > w.length) d = Math.min(d, distanza(w, t.slice(0, w.length), max), distanza(w, t.slice(0, w.length + 1), max));
    return d;
  }
  function correggi(w, elenco) {
    w = norm(w); var max = tolleranza(w); if (!max) return null;
    var meglio = null, dm = max + 1;
    for (var i = 0; i < elenco.length; i++) {
      var t = elenco[i]; if (t.length < 3 || /^\d+$/.test(t) || t.charAt(0) !== w.charAt(0) && max < 2) continue;
      var d = scarto(w, t, max);
      if (d < dm || (d === dm && meglio && t.length < meglio.length)) { dm = d; meglio = t; if (d === 0) break; }
    }
    return dm <= max ? meglio : null;
  }
  function vale(domanda, testo) {
    var q = parole(domanda), t = norm(testo), tp = null;
    for (var i = 0; i < q.length; i++) {
      if (t.indexOf(q[i]) >= 0) continue;
      var max = tolleranza(q[i]); if (!max) return false;
      if (!tp) tp = parole(testo);
      var ok = false;
      for (var k = 0; k < tp.length && !ok; k++) if ((tp[k].charAt(0) === q[i].charAt(0) || max > 1) && scarto(q[i], tp[k], max) <= max) ok = true;
      if (!ok) return false;
    }
    return q.length > 0;
  }
  var api = { norm: norm, parole: parole, distanza: distanza, tolleranza: tolleranza, correggi: correggi, vale: vale };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  radice.oboSimile = api;
})(typeof window !== "undefined" ? window : globalThis);
