/*
 * Animazioni comuni di OBO Hub (caricate da registro.js insieme a animazioni-lib.js):
 *   - numeri che scorrono quando cambiano (libreria Number Flow);
 *   - elenchi che si sistemano da soli quando una voce entra, esce o si sposta (libreria AutoAnimate).
 * Le pagine non usano mai le librerie direttamente, ma queste due funzioni:
 *   oboAnimazioni.numero(elemento, valore, { decimali, formato, prefisso, suffisso, vuoto, chiave })
 *   oboAnimazioni.elenco(elemento, { durata })
 *   oboAnimazioni.sincronizza(elemento, [[chiave, html], …])   per gli elenchi che la pagina ridisegna da capo
 * Se le librerie mancano, con «riduci movimento», in stampa o con ?nofx il numero viene scritto come testo normale
 * e l'elenco resta com'è: il contenuto è sempre giusto, cambia solo il movimento.
 * Il valore scritto resta nell'attributo data-valore dell'elemento (lo leggono le pagine e le prove).
 * Pubblicato come /animazioni.js. ES5.
 */
(function () {
  if (window.oboAnimazioni) return;
  var ridotto = false;
  try { ridotto = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}
  // come gli altri effetti: spente con ?nofx e nei controlli automatici (salvo ?fx)
  // regola di Marco 03/12/2026: niente animazioni nelle app, resta solo la sigla d'apertura
  var spente = true || ridotto || /[?&]nofx\b/.test(location.search) || (navigator.webdriver && !/[?&]fx\b/.test(location.search));
  var ultimi = {}; // ultimo valore per «chiave»: serve quando la pagina ridisegna l'elemento da capo

  function lib() { return window.oboAnimazioniLib || null; }
  function formato(o) {
    var f = {}, k;
    if (o.formato) for (k in o.formato) if (Object.prototype.hasOwnProperty.call(o.formato, k)) f[k] = o.formato[k];
    if (o.decimali != null) { f.minimumFractionDigits = o.decimali; f.maximumFractionDigits = o.decimali; }
    else if (f.maximumFractionDigits == null && f.minimumFractionDigits == null) f.maximumFractionDigits = 0;
    return f;
  }
  function testo(v, o) {
    var s;
    try { s = new Intl.NumberFormat(o.lingua || "it-IT", formato(o)).format(v); } catch (e) { s = String(v); }
    return (o.prefisso || "") + s + (o.suffisso || "");
  }
  function animabili() {
    var L = lib();
    return !spente && !!L && !!L.numeriAnimabili && !!window.customElements && !!customElements.get("number-flow");
  }
  function imposta(nf, o) {
    nf.locales = o.lingua || "it-IT";
    nf.format = formato(o);
    nf.numberPrefix = o.prefisso || "";
    nf.numberSuffix = o.suffisso || "";
  }

  /** Scrive un numero in un elemento; se è cambiato rispetto a prima, le cifre scorrono. */
  function numero(el, valore, o) {
    if (!el) return;
    o = o || {};
    var v = typeof valore === "number" ? valore : Number(valore);
    if (valore === null || valore === undefined || valore === "" || !isFinite(v)) {
      el.textContent = o.vuoto != null ? o.vuoto : "–";
      el.removeAttribute("data-valore");
      if (o.chiave) delete ultimi[o.chiave];
      return;
    }
    var prima = el.getAttribute("data-valore");
    if (prima == null && o.chiave && ultimi[o.chiave] != null) prima = String(ultimi[o.chiave]);
    if (o.chiave) ultimi[o.chiave] = v;
    el.setAttribute("data-valore", String(v));
    if (!animabili()) { el.textContent = testo(v, o); return; }
    try {
      var nf = el.childNodes.length === 1 && el.firstChild.nodeType === 1 && el.firstChild.tagName === "NUMBER-FLOW" ? el.firstChild : null;
      if (nf) { imposta(nf, o); nf.update(v); return; }
      nf = document.createElement("number-flow");
      imposta(nf, o);
      el.textContent = "";
      el.appendChild(nf);
      var da = prima != null && isFinite(Number(prima)) ? Number(prima) : null;
      if (da === null || da === v) { nf.update(v); return; }
      // elemento appena creato: parte dal valore di prima e scorre fino a quello nuovo
      nf.update(da);
      var avanti = function () { if (el.getAttribute("data-valore") === String(v) && nf.isConnected) nf.update(v); };
      if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(avanti); }); else setTimeout(avanti, 32);
    } catch (e) { el.textContent = testo(v, o); }
  }

  /** Elenco che si anima da solo quando i figli diretti entrano, escono o cambiano posto. Si chiama una volta sola. */
  function elenco(el, o) {
    if (!el || el.__oboElenco) return el ? el.__oboElenco : null;
    var L = lib();
    if (spente || !L || !L.autoAnimate) return null;
    try {
      el.__oboElenco = L.autoAnimate(el, { duration: (o && o.durata) || 220, easing: "ease-out" });
      return el.__oboElenco;
    } catch (e) { return null; }
  }

  /**
   * Aggiorna un elenco senza ridisegnarlo da capo: voci = [[chiave, html di UN elemento], …] nell'ordine voluto.
   * Le voci con la stessa chiave restano lo stesso elemento (cambiano solo attributi e contenuto), così quelle che
   * entrano, escono o si spostano si animano. Funziona anche senza animazioni (stesso risultato di innerHTML).
   */
  function sincronizza(el, voci) {
    if (!el) return;
    // una voce tolta perde la chiave: se l'animazione di uscita la tiene ancora un attimo nell'elenco, non viene riusata
    var togli = function (n) { n.removeAttribute("data-chiave"); if (n.parentNode === el) el.removeChild(n); };
    var attuali = {}, figli = Array.prototype.slice.call(el.children), i, k, f;
    for (i = 0; i < figli.length; i++) { k = figli[i].getAttribute("data-chiave"); if (k != null && !attuali.hasOwnProperty(k)) attuali[k] = figli[i]; else togli(figli[i]); }
    var stampo = document.createElement("template"), tenuti = {}, prossimo = el.firstElementChild;
    for (i = 0; i < voci.length; i++) {
      k = String(voci[i][0]);
      if (tenuti.hasOwnProperty(k)) continue; // chiave doppia: si tiene la prima
      stampo.innerHTML = String(voci[i][1]).trim();
      var nuovo = stampo.content.firstElementChild;
      if (!nuovo) continue;
      f = attuali.hasOwnProperty(k) ? attuali[k] : null;
      if (f && f.tagName === nuovo.tagName) {
        if (f.__oboHtml !== voci[i][1]) {
          var a, nomi = [];
          for (a = 0; a < f.attributes.length; a++) nomi.push(f.attributes[a].name);
          for (a = 0; a < nomi.length; a++) if (nomi[a] !== "data-chiave" && nomi[a] !== "style" && !nuovo.hasAttribute(nomi[a])) f.removeAttribute(nomi[a]);
          for (a = 0; a < nuovo.attributes.length; a++) if (nuovo.attributes[a].name !== "style" && f.getAttribute(nuovo.attributes[a].name) !== nuovo.attributes[a].value) f.setAttribute(nuovo.attributes[a].name, nuovo.attributes[a].value);
          f.innerHTML = nuovo.innerHTML;
          f.__oboHtml = voci[i][1];
        }
      } else {
        if (f) { if (f === prossimo) prossimo = prossimo.nextElementSibling; togli(f); }
        f = nuovo; f.setAttribute("data-chiave", k); f.__oboHtml = voci[i][1];
      }
      tenuti[k] = f;
      if (f !== prossimo) el.insertBefore(f, prossimo); else prossimo = prossimo.nextElementSibling;
    }
    for (k in attuali) if (attuali.hasOwnProperty(k) && tenuti[k] !== attuali[k]) togli(attuali[k]);
    elenco(el);
  }

  // elenchi dichiarati nella pagina con l'attributo data-anima-elenco
  function dichiarati() {
    var l = document.querySelectorAll("[data-anima-elenco]");
    for (var i = 0; i < l.length; i++) elenco(l[i]);
  }
  window.oboAnimazioni = { numero: numero, elenco: elenco, sincronizza: sincronizza, testo: testo, attive: function () { return !spente && !!lib(); }, aggiorna: dichiarati };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", dichiarati); else dichiarati();
  try { document.dispatchEvent(new CustomEvent("obo-animazioni")); } catch (e) {}
})();
