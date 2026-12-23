/* Registro errori e statistiche d'uso delle app di OBO Hub (funzioni segnala_errore e registra_uso,
 * script supabase/pro.sql del repository appOBOtechHUB). Gli admin vedono tutto in Amministrazione.
 * Uso: <script src="../registro.js" data-app="mappa"></script>
 *   - gli errori del browser vengono mandati da soli (lo stesso errore una volta sola per pagina);
 *   - l'apertura dell'app conta come uso; per le sezioni: OBORegistro.uso("offerte").
 * Non manda mai dati inseriti dall'utente: solo pagina, messaggio d'errore, browser e versione. */
(function () {
  var SB = "https://qzfosidvjsyivaibnadf.supabase.co";
  var CHIAVE = "sb_publishable_4ZA8X-l1eNBTfhLahViHdg_Ih3aO38L";
  var tag = document.currentScript;
  // Niente zoom del browser (Marco 17/12/2026): le pagine hanno già la loro scala e con lo zoom si spostavano di lato.
  // Si fermano Ctrl + rotella (anche il pizzico sul trackpad), Ctrl e + / - / 0 e il pizzico su iPad/iPhone.
  // Il testo si ingrandisce con «Testo» in alto a destra.
  try {
    addEventListener("wheel", function (e) { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === "+" || e.key === "-" || e.key === "=" || e.key === "_" || e.key === "0")) e.preventDefault();
    }, true);
    ["gesturestart", "gesturechange", "gestureend"].forEach(function (n) { addEventListener(n, function (e) { e.preventDefault(); }, { passive: false }); });
    var vp = document.querySelector('meta[name="viewport"]');
    if (vp && !/user-scalable/.test(vp.content)) vp.content += ", maximum-scale=1, user-scalable=no";
  } catch (e) {}
  // Regole di sicurezza del browser (CSP, Marco 08/12/2026): la pagina può caricare codice solo da qui e da jsDelivr
  // e può mandare dati solo a Supabase e ai pochi servizi usati (indirizzi, quota del terreno). Così un codice estraneo
  // finito nella pagina non riesce a spedire dati altrove. Se si aggiunge un servizio esterno va aggiunto qui.
  // Alla pubblicazione strumenti/controllo/protezione.mjs scrive questa stessa regola in TUTTE le pagine (22/12/2026): vale anche per quelle senza questo file.
  try {
    if (!document.querySelector('meta[http-equiv="Content-Security-Policy"]')) {
      var csp = document.createElement("meta");
      csp.httpEquiv = "Content-Security-Policy";
      csp.content = [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
        "connect-src 'self' data: blob: " + SB + " wss://qzfosidvjsyivaibnadf.supabase.co https://cdn.jsdelivr.net https://photon.komoot.io https://api.open-meteo.com https://www.obo.it https://www.wikidata.org https://commons.wikimedia.org https://upload.wikimedia.org",
        "img-src 'self' data: blob: https:",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "media-src 'self' data: blob:",
        "worker-src 'self' blob:",
        "frame-src 'self' blob: https://www.obo.it",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'"
      ].join("; ");
      (document.head || document.documentElement).insertBefore(csp, (document.head || document.documentElement).firstChild);
    }
  } catch (e0) {}
  var APP = (tag && tag.getAttribute("data-app")) || "hub";
  var visti = {}, inviati = 0;

  function token() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^sb-.*-auth-token$/.test(k)) {
          var v = JSON.parse(localStorage.getItem(k) || "null");
          if (v && v.access_token && (!v.expires_at || v.expires_at * 1000 > Date.now())) return v.access_token;
        }
      }
    } catch (e) {}
    return null;
  }
  function visitatore() {
    try { var v = JSON.parse(localStorage.getItem("obo-visitatore") || "null"); return v && v.token ? String(v.name || "Visitatore") : null; } catch (e) { return null; }
  }
  function rpc(nome, corpo) {
    var t = token();
    return fetch(SB + "/rest/v1/rpc/" + nome, {
      method: "POST", keepalive: true,
      headers: { apikey: CHIAVE, Authorization: "Bearer " + (t || CHIAVE), "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    }).catch(function () {});
  }
  function versione() { try { return (document.querySelector('meta[name="obo-versione"]') || {}).content || ""; } catch (e) { return ""; } }
  // percorso senza parametri: niente dati personali o ricerche nell'indirizzo
  function pagina() { return location.pathname + (location.hash && location.hash.length < 40 ? location.hash : ""); }

  function errore(messaggio, dettagli) {
    messaggio = String(messaggio || "").slice(0, 500);
    if (!messaggio || /ResizeObserver loop|Script error\.?$|Load failed|NetworkError|Failed to fetch|AbortError/i.test(messaggio)) return;
    var k = messaggio + "|" + pagina();
    if (visti[k] || inviati >= 10) return; // al massimo 10 errori diversi per pagina aperta
    visti[k] = 1; inviati++;
    rpc("segnala_errore", { app: APP, pagina: pagina(), messaggio: messaggio, dettagli: String(dettagli || "").slice(0, 4000), browser: navigator.userAgent.slice(0, 300), versione: versione() });
  }
  window.addEventListener("error", function (e) {
    if (e && e.message) errore(e.message, (e.filename || "") + ":" + (e.lineno || "") + ":" + (e.colno || "") + (e.error && e.error.stack ? "\n" + e.error.stack : ""));
  });
  window.addEventListener("unhandledrejection", function (e) {
    var r = e && e.reason;
    errore(r && r.message ? r.message : String(r), r && r.stack ? r.stack : "");
  });

  function uso(sezione) {
    var s = String(sezione || "").slice(0, 60);
    var chiave = "obo-uso-" + APP + "-" + s, ora = Date.now();
    try { var u = Number(sessionStorage.getItem(chiave) || 0); if (ora - u < 30 * 60 * 1000) return; sessionStorage.setItem(chiave, String(ora)); } catch (e) {}
    var v = visitatore();
    if (!token() && !v) return; // solo chi è entrato
    rpc("registra_uso", { app: APP, sezione: s, visitatore: token() ? null : v });
  }
  // Tema uguale in tutte le pagine (Marco 10/12/2026, controllo completo): alcune pagine leggevano il tema con le parole
  // «chiaro/scuro», altre con «light/dark», e con il telefono in modalità scura i testi di Novità e Condizioni diventavano
  // chiari su fondo chiaro (illeggibili). Qui si mettono sempre tutti e due i segnali, dal tema salvato o da quello del dispositivo.
  try {
    var radice = document.documentElement;
    var temaOra = function () {
      var t = ""; try { t = localStorage.getItem("obo-tema") || ""; } catch (e) {}
      if (t === "dark" || t === "scuro") return "dark";
      if (t === "light" || t === "chiaro") return "light";
      return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    };
    var allinea = function (t) {
      var it = t === "dark" ? "scuro" : "chiaro";
      if (radice.getAttribute("data-theme") !== t) radice.setAttribute("data-theme", t);
      if (radice.getAttribute("data-tema") !== it) radice.setAttribute("data-tema", it);
    };
    allinea(temaOra());
    addEventListener("storage", function (e) { if (e.key === "obo-tema") allinea(temaOra()); });
    // se una pagina cambia il tema da sola (data-theme), l'altro segnale la segue
    if (window.MutationObserver) new MutationObserver(function () {
      var t = radice.getAttribute("data-theme"); if (t === "dark" || t === "light") allinea(t);
    }).observe(radice, { attributes: true, attributeFilter: ["data-theme"] });
  } catch (eTema) {}
  // niente «icona gigante» all'apertura (Marco 08/12/2026): la pagina resta nascosta finché non è arrivato crm.css
  // (prima le icone senza misura si vedevano enormi per un attimo); al massimo 2,5 s, poi si mostra comunque
  var mostra = function () { try { document.documentElement.classList.remove("obo-carica"); } catch (e) {} };
  try {
    document.documentElement.classList.add("obo-carica");
    var nascondi = document.createElement("style");
    nascondi.textContent = "html.obo-carica body{visibility:hidden}";
    (document.head || document.documentElement).appendChild(nascondi);
    setTimeout(mostra, 2500);
  } catch (e) { mostra(); }
  // niente riquadro «Accesso con OBO Hub in corso…» all'apertura (Marco 13/12/2026: «testi strani, pagina bianca con poche scritte»):
  // mentre l'app controlla da sola l'accesso il riquadro d'ingresso resta vuoto; compare subito se c'è qualcosa da leggere
  // o da fare (errore, modulo dei visitatori) e comunque dopo 3 secondi, se il controllo va per le lunghe
  try {
    var radE = document.documentElement; radE.classList.add("obo-entra");
    var stE = document.createElement("style");
    stE.textContent = "html.obo-entra #cancello > *, html.obo-entra #hubGate .card > *{visibility:hidden}";
    (document.head || radE).appendChild(stE);
    var mostraE = function () { radE.classList.remove("obo-entra"); };
    setTimeout(mostraE, 3000);
    var guardaE = function () {
      var c = document.getElementById("cancello") || document.getElementById("hubGate"); if (!c) { mostraE(); return; }
      var m = document.getElementById("cancelloMsg") || document.getElementById("hubMsg");
      var controlla = function () {
        var testo = m ? String(m.textContent || "").trim() : "";
        var modulo = c.querySelector("form:not([hidden]) input, input:not([type=hidden])"), aperto = false;
        if (modulo) { var f = modulo.closest("form"); aperto = !(f && f.hidden) && modulo.getClientRects().length > 0; }
        if (aperto || (testo && !/in corso|Signing in/i.test(testo))) mostraE();
      };
      controlla();
      if (window.MutationObserver) new MutationObserver(controlla).observe(c, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden", "class", "style"] });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", guardaE); else guardaE();
  } catch (eEntra) { try { document.documentElement.classList.remove("obo-entra"); } catch (e) {} }
  // nessuna pagina deve scorrere di lato (le tabelle larghe scorrono dentro il loro riquadro)
  try {
    // stile comune di grafici e animazioni (uguale a Progettazione LPS), accanto a questo script
    try {
      var css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = new URL("grafici.css", tag && tag.src ? tag.src : location.href).href;
      // in fondo alla testa, dopo gli stili della pagina, così vale su quelli
      var metti = function () { (document.head || document.documentElement).appendChild(css); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", metti); else metti();
      // stile futuristico comune (fasce con aurora, schede di vetro, comparsa allo scorrimento)
      var fx = document.createElement("link"); fx.rel = "stylesheet"; fx.href = new URL("futuro.css", tag && tag.src ? tag.src : location.href).href;
      var mettiFx = function () { (document.head || document.documentElement).appendChild(fx); var js = document.createElement("script"); js.src = new URL("futuro.js", tag && tag.src ? tag.src : location.href).href; js.defer = true; document.head.appendChild(js); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mettiFx); else mettiFx();
      // intestazione del progetto come nel CRM (le app la riempiono con oboFascia)
      try { var bc = document.createElement("script"); bc.src = new URL("barra-crm.js", tag && tag.src ? tag.src : location.href).href + "?v=" + Math.floor(Date.now() / 300000); (document.head || document.documentElement).appendChild(bc); } catch (e3) {}
      // se il database non si raggiunge (rete dell'ufficio, servizio fermo) lo spiega invece di restare su «Caricamento…»
      try { var ar = document.createElement("script"); ar.src = new URL("avviso-rete.js", tag && tag.src ? tag.src : location.href).href + "?v=" + Math.floor(Date.now() / 300000); (document.head || document.documentElement).appendChild(ar); } catch (e5) {}
      try { var fp = document.createElement("script"); fp.src = new URL("fascia-progetto.js", tag && tag.src ? tag.src : location.href).href + "?v=" + Math.floor(Date.now() / 300000); (document.head || document.documentElement).appendChild(fp); } catch (e2) {}
      // struttura come il CRM (barra scura, fondo grigio, blocchi bianchi, titoli e campi): per ultimo, vale su tutto
      var crm = document.createElement("link"); crm.rel = "stylesheet"; crm.href = new URL("crm.css", tag && tag.src ? tag.src : location.href).href + "?v=" + Math.floor(Date.now() / 300000);
      crm.onload = crm.onerror = function () { requestAnimationFrame(mostra); };
      // si comincia a scaricarlo subito, mentre la pagina si carica (lo stile si applica comunque per ultimo)
      try { var pre = document.createElement("link"); pre.rel = "preload"; pre.as = "style"; pre.href = crm.href; (document.head || document.documentElement).appendChild(pre); } catch (e4) {}
      var mettiCrm = function () { (document.head || document.documentElement).appendChild(crm); };
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setTimeout(mettiCrm, 0); }); else mettiCrm();
    } catch (e) { mostra(); /* senza stile comune l'app resta com'è */ }
    // sigla d'apertura di 2-3 secondi (una volta per sessione per app), poi sparisce
    try { var sg = document.createElement("script"); sg.src = new URL("splash.js", tag && tag.src ? tag.src : location.href).href; sg.setAttribute("data-sigla", (tag && tag.getAttribute("data-app")) || "hub"); (document.head || document.documentElement).appendChild(sg); } catch (e) {}
    // numeri che scorrono ed elenchi animati (animazioni.js; le librerie stanno in animazioni-lib.js): in ordine, senza fermare la pagina
    try {
      ["animazioni-lib.js", "animazioni.js"].forEach(function (f) { var an = document.createElement("script"); an.src = new URL(f, tag && tag.src ? tag.src : location.href).href; an.async = false; (document.head || document.documentElement).appendChild(an); });
    } catch (e) { /* senza animazioni i numeri restano testo */ }
    var blocco = document.createElement("style");
    blocco.textContent = "html,body{max-width:100%;overflow-x:hidden;overscroll-behavior-x:none}@supports (overflow:clip){html,body{overflow-x:clip}}";
    (document.head || document.documentElement).appendChild(blocco);
  } catch (e) {}
  window.OBORegistro = { errore: errore, uso: uso };
  if (tag && tag.getAttribute("data-uso") !== "no") setTimeout(function () { uso(""); }, 3000);
})();
