/* Barra in alto come il CRM (Dynamics): griglia delle app a sinistra, nome dell'app, ricerca al centro,
   icone senza scritta e iniziali dell'utente a destra. Caricato da registro.js in tutte le app dell'hub
   (ES5, senza compilazione). Stili in crm.css (.crm-waffle, .crm-cerca, .crm-avatar).
   La ricerca: nella pagina iniziale è la ricerca di OBO Hub (spostata nella barra); in Prodotti cerca nei prodotti;
   nella Mappa carichi usa la ricerca della Mappa (progetto, ID CRM, persona); nelle altre app apre la ricerca di OBO Hub. */
(function () {
  "use strict";
  if (window.oboBarraCrm) return;
  window.oboBarraCrm = true;
  /* Come il CRM: le app partono con il tema chiaro (una volta sola; chi vuole lo scuro lo rimette da «Aa») */
  try {
    if (localStorage.getItem("obo-tema-crm") !== "1") {
      localStorage.setItem("obo-tema-crm", "1");
      if (localStorage.getItem("obo-tema") !== "light") { localStorage.setItem("obo-tema", "light"); location.reload(); return; }
    }
  } catch (e) {}
  var tag = document.currentScript;

  /* Pagine ferme come un'app: niente ingrandimento con due dita o doppio tocco (touch-action; Safari su iPhone ignora «user-scalable=no»
     nella pagina, quindi si blocca anche qui). La dimensione del testo si cambia dal pulsante «Aa» / A− A+. */
  (function () {
    try {
      var vp = document.querySelector('meta[name="viewport"]');
      if (!vp) { vp = document.createElement("meta"); vp.name = "viewport"; (document.head || document.documentElement).appendChild(vp); }
      vp.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover");
      var st = document.createElement("style");
      st.textContent = "html,body{touch-action:pan-x pan-y;-webkit-text-size-adjust:100%;text-size-adjust:100%}";
      (document.head || document.documentElement).appendChild(st);
      var ferma = function (e) { e.preventDefault(); };
      ["gesturestart", "gesturechange", "gestureend"].forEach(function (n) { document.addEventListener(n, ferma, { passive: false }); });
      document.addEventListener("touchmove", function (e) { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
    } catch (e) {}
  })();
  var radice = "/";
  try { radice = new URL("./", tag && tag.src ? tag.src : location.href).href; } catch (e) {}
  var en = false;
  try { en = localStorage.getItem("obo-lingua") === "en"; } catch (e) {}
  var LENTE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  var PUNTI = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="5" r="1.7"/><circle cx="12" cy="5" r="1.7"/><circle cx="19" cy="5" r="1.7"/><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/><circle cx="5" cy="19" r="1.7"/><circle cx="12" cy="19" r="1.7"/><circle cx="19" cy="19" r="1.7"/></svg>';

  function waffle() {
    var a = document.createElement("a");
    a.className = "crm-waffle"; a.href = radice;
    a.title = en ? "OBO Hub: all apps" : "OBO Hub: tutte le app";
    a.setAttribute("aria-label", a.title);
    a.innerHTML = PUNTI;
    return a;
  }
  /* Ricerca a voce (Marco 10/12/2026): un microfono nella casella di ricerca. Usa il riconoscimento vocale del browser
     (Chrome, Edge, Safari); dove non c'è il pulsante non compare. Quello che si dice finisce nella casella come se fosse scritto. */
  var MICROFONO = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  function microfono(contenitore, input, allaFine) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || !contenitore || !input || contenitore.querySelector(".crm-voce")) return;
    var b = document.createElement("button"), rec = null, attivo = false;
    var tit = en ? "Search by voice" : "Cerca a voce", titOn = en ? "Listening… click to stop" : "Sto ascoltando… clicca per fermare";
    b.type = "button"; b.className = "crm-voce"; b.innerHTML = MICROFONO;
    function stato(on, nota) { attivo = on; b.setAttribute("aria-pressed", on ? "true" : "false"); b.title = nota || (on ? titOn : tit); b.setAttribute("aria-label", b.title); }
    stato(false);
    function scrivi(v) { input.value = v; try { input.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {} }
    b.addEventListener("click", function (e) {
      e.preventDefault(); e.stopPropagation();
      if (attivo && rec) { try { rec.stop(); } catch (e1) {} return; }
      try {
        rec = new SR(); rec.lang = en ? "en-US" : "it-IT"; rec.interimResults = true; rec.maxAlternatives = 1;
        var negato = false;
        rec.onresult = function (ev) { var t = ""; for (var k = 0; k < ev.results.length; k++) t += ev.results[k][0].transcript; scrivi(t.replace(/\s+/g, " ").replace(/^\s+|[.\s]+$/g, "")); };
        rec.onerror = function (ev) { negato = ev && (ev.error === "not-allowed" || ev.error === "service-not-allowed"); };
        rec.onend = function () {
          stato(false, negato ? (en ? "Microphone not allowed: enable it in the browser for this site" : "Microfono non consentito: abilitalo nel browser per questo sito") : "");
          try { input.focus(); } catch (e2) {}
          if (!negato && allaFine && input.value.trim()) allaFine(input.value.trim());
        };
        rec.start(); stato(true);
      } catch (e3) { stato(false); }
    });
    if (input.nextSibling) input.parentNode.insertBefore(b, input.nextSibling); else input.parentNode.appendChild(b);
  }
  function casella(segnaposto, invio, scrive) {
    var l = document.createElement("label");
    l.className = "crm-cerca"; l.setAttribute("role", "search");
    l.innerHTML = LENTE + '<input type="search" name="cerca-barra" autocomplete="off" data-lpignore="true" data-1p-ignore="true" spellcheck="false">';
    var i = l.querySelector("input");
    i.placeholder = segnaposto; i.setAttribute("aria-label", segnaposto);
    // il browser non deve riempirla da solo (con un campo password in pagina ci mette l'email): sola lettura finché non la tocchi,
    // e se compare un'email che non hai scritto tu si toglie
    i.readOnly = true;
    var sblocca = function () { i.readOnly = false; };
    i.addEventListener("focus", sblocca); i.addEventListener("pointerdown", sblocca); i.addEventListener("touchstart", sblocca);
    var scritto = false; i.addEventListener("keydown", function () { scritto = true; });
    var pulisci = function () { if (!scritto && document.activeElement !== i && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.value)) { i.value = ""; if (scrive) scrive(""); } };
    [300, 1000, 2500, 6000].forEach(function (ms) { setTimeout(pulisci, ms); });
    window.addEventListener("pageshow", function () { setTimeout(pulisci, 200); });
    i.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); var v = i.value.trim(); if (v && invio) invio(v); }
      if (e.key === "Escape") { i.value = ""; if (scrive) scrive(""); i.blur(); }
    });
    if (scrive) i.addEventListener("input", function () { scrive(i.value); });
    // a voce: dove la casella filtra mentre si scrive basta il testo; dove serve Invio (ricerca in OBO Hub) parte da sola alla fine
    microfono(l, i, scrive ? null : invio);
    return l;
  }
  /* Le sei icone a destra, come nel CRM: Assistente, Nuovo, Notifiche, Impostazioni, Aiuto, Account.
     Ognuna apre il suo pannello (comune/pannelli-crm.js, caricato qui). */
  var ICO = {
    assistente: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.4.3.6.8.6 1.2h6c0-.4.2-.9.6-1.2A6 6 0 0 0 12 3z"/></svg>',
    nuovo: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    notifiche: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/></svg>',
    impostazioni: '<svg viewBox="0 0 24 24"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>',
    aiuto: '<svg viewBox="0 0 24 24"><path d="M8 8.6a4 4 0 1 1 6.3 3.3c-1.4 1-2.3 1.8-2.3 3.3M12 19.2h.01"/></svg>'
  };
  var NOMI = { assistente: ["Assistente", "Novità da leggere, pagine fissate e recenti", "Assistant"], nuovo: ["Nuovo", "Crea un nuovo progetto, calcolo o attività", "New"], notifiche: ["Notifiche", "Vedi le notifiche", "Notifications"], impostazioni: ["Impostazioni", "Aspetto, testo, lingua e informazioni", "Settings"], aiuto: ["Aiuto", "Istruzioni e guide", "Help"] };
  function pannello(tipo, el) { if (window.oboPannelli) window.oboPannelli.apri(tipo, el); }
  function sei() {
    var d = document.createElement("div"); d.className = "crm-sei";
    ["assistente", "nuovo", "notifiche", "impostazioni", "aiuto"].forEach(function (k) {
      var b = document.createElement("button"); b.type = "button"; b.className = "crm-ic crm-ic-" + k;
      b.setAttribute("data-st", en ? NOMI[k][2] : NOMI[k][0]); if (!en) b.setAttribute("data-sd", NOMI[k][1]); b.setAttribute("aria-label", en ? NOMI[k][2] : NOMI[k][0]); b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-expanded", "false");
      b.innerHTML = ICO[k] + (k === "notifiche" ? '<span class="crm-punto" hidden></span>' : "");
      b.addEventListener("click", function () { pannello(k, b); });
      d.appendChild(b);
    });
    var av = document.createElement("button"); av.type = "button"; av.className = "crm-ic crm-avatar"; av.setAttribute("aria-haspopup", "dialog"); av.setAttribute("aria-expanded", "false");
    av.addEventListener("click", function () { pannello("account", av); });
    d.appendChild(av);
    var aggiorna = function () {
      if (!window.oboPannelli) return;
      var u = window.oboPannelli.utente();
      var chi = (en ? "Account manager for " : "Account di ") + (u.nome || u.email || "OBO Hub");
      av.textContent = u.sigla; av.setAttribute("data-st", chi); av.setAttribute("aria-label", chi);
      window.oboPannelli.nonLette(function (n) { var p = d.querySelector(".crm-punto"); if (p) p.hidden = !n; });
    };
    document.addEventListener("obo-notifiche", aggiorna); window.addEventListener("storage", aggiorna);
    var pronto = function () { aggiorna(); setTimeout(aggiorna, 2500); };
    if (window.oboPannelli) pronto();
    else {
      document.addEventListener("obo-pannelli-pronti", pronto);
      var sc = document.createElement("script"); sc.src = radice + "pannelli-crm.js" + "?v=" + Math.floor(Date.now() / 300000); (document.head || document.documentElement).appendChild(sc);
    }
    return d;
  }
  function vaiHub(v) { location.href = radice + "?cerca=" + encodeURIComponent(v); }

  function barraComune() {
    var c = document.querySelector("header.barra .contenitore");
    if (!c || c.querySelector(".crm-waffle")) return;
    var marchio = c.querySelector(".marchio"), azioni = c.querySelector(".azioni");
    c.insertBefore(waffle(), c.firstChild);
    var nomeApp = marchio && marchio.querySelector("b");
    if (marchio && nomeApp && !/^\s*OBO\s*Hub\s*$/i.test(nomeApp.textContent || "")) {
      var su = document.createElement("a");
      su.className = "crm-suite"; su.href = radice; su.textContent = "OBO Hub"; su.title = en ? "OBO Hub: all apps" : "OBO Hub: tutte le app";
      c.insertBefore(su, marchio); marchio.classList.add("crm-app-nome");
    }
    // le icone restano senza scritta: il nome va nel suggerimento
    var etichette = function () {
      var ib = c.querySelectorAll(".ib, .icona-barra"), k, sm;
      for (k = 0; k < ib.length; k++) { sm = ib[k].querySelector("small, span"); if (sm && !ib[k].title && sm.textContent) { ib[k].title = sm.textContent; if (!ib[k].getAttribute("aria-label")) ib[k].setAttribute("aria-label", sm.textContent); } }
    };
    etichette();
    // le icone di prima restano nella pagina ma nascoste (l'uscita vera dell'app passa ancora dal loro «Esci»): al loro posto le sei del CRM
    c.appendChild(sei()); c.classList.add("crm-fatto");
    var dopo = marchio ? marchio.nextSibling : c.firstChild.nextSibling;
    var hub = document.getElementById("cercaHub");
    if (hub) {                       // pagina iniziale: la ricerca di OBO Hub sta nella barra
      hub.classList.add("crm-cerca");
      // la casella dell'hub non è un'etichetta: il tocco sulla lente (telefono) deve portare nel campo
      hub.addEventListener("click", function (e) { var c2 = hub.querySelector("input"); if (c2 && e.target !== c2 && !(e.target.closest && e.target.closest(".cerca-ris"))) c2.focus(); });
      c.insertBefore(hub, dopo);
      var q = hub.querySelector("input");
      if (q) q.placeholder = en ? "Search" : "Cerca";
      microfono(hub, q, null);
      var chiesto = "";
      try { chiesto = new URLSearchParams(location.search).get("cerca") || ""; } catch (e) {}
      if (chiesto && q) {
        var giri = 0, t = setInterval(function () {
          if (++giri > 60) return clearInterval(t);
          if (hub.classList.contains("nascosto")) return;
          clearInterval(t); q.value = chiesto; q.focus();
          try { q.dispatchEvent(new Event("input", { bubbles: true })); } catch (e2) {}
        }, 250);
      }
      return;
    }
    var prodotti = /\/prodotti\/(index\.html)?$/.test(location.pathname) && document.getElementById("q");
    if (prodotti) {                  // Prodotti: la barra cerca nei prodotti
      var pq = document.getElementById("q");
      c.insertBefore(casella(en ? "Search products" : "Cerca nei prodotti", function () { try { pq.scrollIntoView({ block: "center" }); } catch (e) {} },
        function (v) { pq.value = v; try { pq.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {} }), dopo);
      return;
    }
    c.insertBefore(casella(en ? "Search" : "Cerca", vaiHub), dopo);
  }

  function barraMappa() {
    var r = document.querySelector("aside.rail");
    if (!r || r.querySelector(".crm-waffle")) return;
    var nav = r.querySelector(".nav");
    var nome = document.createElement("span");
    nome.className = "crm-nome"; nome.textContent = en ? "Workload map" : "Mappa carichi";
    var q = document.getElementById("q");
    var box = casella(en ? "Search project, ID or person" : "Cerca progetto, ID o persona", null, function (v) {
      if (!q) return; q.value = v; try { q.dispatchEvent(new Event("input", { bubbles: true })); } catch (e) {}
    });
    nome.className = "crm-nome crm-app-nome";
    var su = document.createElement("a");
    su.className = "crm-suite"; su.href = radice; su.textContent = "OBO Hub";
    r.insertBefore(box, nav); r.insertBefore(nome, box); r.insertBefore(su, nome); r.insertBefore(waffle(), su);
    document.documentElement.classList.add("crm-mappa");
    // a destra le sei icone del CRM; la barretta di prima (cerca, Aa, tema, profilo) resta nella pagina ma nascosta
    r.appendChild(sei());
  }

  /* ---- Menu a sinistra uguale in tutte le app (come la colonna del CRM): OBO Hub, le tue app, sezioni della pagina ---- */
  var IC = {
    casa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    cartella: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    stella: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>',
    app: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    pagina: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>',
    punto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M9 12l2 2 4-4"/></svg>',
    cerca: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    foto: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    scudo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/></svg>',
    doc: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>',
    menu: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>'
  };
  /* le app dell'utente si leggono dalla griglia della pagina iniziale e si ricordano, così il menu è uguale nelle altre app */
  function ricordaApp() {
    var g = document.querySelectorAll("#griglia a.app"), l = [], k, h, sv;
    for (k = 0; k < g.length; k++) {
      h = g[k].querySelector("h3"); sv = g[k].querySelector(".simbolo svg");
      if (h && g[k].href) l.push({ n: h.textContent, h: g[k].href, i: sv ? sv.outerHTML.slice(0, 1500) : "" });
    }
    if (l.length) { try { localStorage.setItem("obo-app-mie", JSON.stringify(l)); } catch (e) {} }
    return l;
  }
  function leggiApp() {
    try { var l = JSON.parse(localStorage.getItem("obo-app-mie") || "[]"); if (l && l.length) return l; } catch (e) {}
    return [];
  }
  function pulisciIcona(i) { return /^<svg[\s\S]*<\/svg>$/.test(i || "") && !/<script|on\w+=/i.test(i) ? i : IC.app; }
  function qui(h) { try { return new URL(h, location.href).pathname.replace(/index\.html$/, "") === location.pathname.replace(/index\.html$/, ""); } catch (e) { return false; } }
  /* sezioni della pagina: pulsanti che esistono già, il menu li preme al posto dell'utente */
  function sezioni() {
    var v = [], p = location.pathname, k, el;
    if (/\/prodotti\//.test(p)) {
      el = document.querySelectorAll("header.barra .azioni button[data-vista]");
      for (k = 0; k < el.length; k++) v.push({ chiave: "s" + k, go: "s" + k, etichetta: (el[k].title || el[k].textContent || "").trim() || "Sezione", icona: k ? IC.pagina : IC.casa, premi: 'header.barra .azioni button[data-vista="' + el[k].getAttribute("data-vista") + '"]' });
    } else if (/\/zavorra-wrr\//.test(p)) {
      ["Apparecchiature", "Vento", "Telaio", "Risultato", "Relazione", "Progetto"].forEach(function (n, i) { v.push({ chiave: "s" + i, go: "s" + i, etichetta: (i + 1) + " · " + n, icona: IC.punto, premi: '.z-passi button[data-i="' + i + '"]' }); });
    } else if (/\/spd\//.test(p)) {
      el = document.querySelectorAll(".linguette button[data-vista]");
      for (k = 0; k < el.length; k++) v.push({ chiave: "s" + k, go: "s" + k, etichetta: (el[k].textContent || "").trim() || "Sezione", icona: k ? IC.pagina : IC.cerca, premi: '.linguette button[data-vista="' + el[k].getAttribute("data-vista") + '"]' });
    } else if (/\/torrette\/(index\.html)?$/.test(p)) {
      v.push({ chiave: "s0", go: "s0", etichetta: en ? "Find the right floor box" : "Trova la torretta giusta", icona: IC.cerca, testo: /trova la torretta/i });
      v.push({ chiave: "s1", go: "s1", etichetta: en ? "Choose from the catalogue" : "Scegli dal catalogo", icona: IC.pagina, testo: /scegli dal catalogo/i });
      v.push({ chiave: "s2", etichetta: "Sopralluogo", icona: IC.foto, href: "sopralluogo.html" });
    } else if (/\/nota-spese\//.test(p)) {
      v.push({ chiave: "s0", etichetta: "Giornate", icona: IC.pagina, href: "#giornate" });
      v.push({ chiave: "s1", etichetta: "Anteprima ed Excel", icona: IC.doc, href: "#excel" });
      v.push({ chiave: "s2", etichetta: "Salvataggio e modello", icona: IC.cartella, href: "#salvataggio" });
    } else if (/\/progetti-area\//.test(p)) {
      v.push({ chiave: "s0", etichetta: "Progetti in area", icona: IC.cerca, href: "./" });   // così la pagina si può fissare
    } else if (/\/torrette\/sopralluogo/.test(p)) {
      v.push({ chiave: "s0", etichetta: "Configuratore torrette", icona: IC.cerca, href: "./" });
    }
    return v;
  }
  function menuComune() {
    if (!window.oboMenuLaterale || window.MENU_MAPPA || window.oboMenuComune) return;
    var c = document.querySelector("header.barra .contenitore");
    if (!c) return;
    var casa = radice, app = leggiApp(), sez = sezioni(), gruppi = [], k;
    var hubVoci = [
      { chiave: "hub-app", etichetta: en ? "All apps" : "Tutte le app", icona: IC.casa, href: casa },
      { chiave: "hub-prog", etichetta: en ? "Projects" : "Progetti", icona: IC.cartella, href: casa + "progetti.html" }
    ]; // «Novità» sta solo in alto a destra (Marco 12/12/2026)
    if (sez.length) gruppi.push({ id: "pagina", titolo: en ? "This app" : "In questa app", icona: IC.pagina, voci: sez });
    if (app.length) {
      var av = [];
      for (k = 0; k < app.length && k < 40; k++) av.push({ chiave: "app" + k, etichetta: app[k].n, icona: pulisciIcona(app[k].i), href: app[k].h });
      gruppi.push({ id: "app", titolo: en ? "Your apps" : "Le tue app", icona: IC.app, voci: av });
    }
    gruppi.push({ id: "hub", titolo: "OBO Hub", icona: IC.casa, voci: hubVoci });
    gruppi.push({ id: "info", titolo: en ? "Information" : "Informazioni", icona: IC.doc, voci: [
      { chiave: "priv", etichetta: "Privacy", icona: IC.scudo, href: casa + "privacy.html" },
      { chiave: "cond", etichetta: en ? "Terms of use" : "Condizioni d'uso", icona: IC.doc, href: casa + "condizioni.html" } ] });
    var attiva = "";
    gruppi.forEach(function (g) { g.voci.forEach(function (x) { if (!attiva && x.href && qui(x.href)) attiva = x.chiave; }); });
    var m = window.oboMenuLaterale.crea({
      app: "hub-comune", hub: null, etichetta: en ? "Menu" : "Menu di OBO Hub", tuttiAperti: true, attiva: attiva || (sez.length ? "s0" : ""), gruppi: gruppi,
      onVoce: function (voce) {
        var x = null, j, t;
        for (j = 0; j < sez.length; j++) if (sez[j].go === voce.go) x = sez[j];
        if (!x) return;
        if (x.premi) t = document.querySelector(x.premi);
        else if (x.testo) { var bb = document.querySelectorAll("button"); for (j = 0; j < bb.length && !t; j++) if (x.testo.test(bb[j].textContent || "")) t = bb[j]; }
        if (t) { t.click(); try { m.attiva(x.chiave); } catch (e) {} }
        try { m.chiudi(); } catch (e2) {}
      }
    });
    window.oboMenuComune = m;
    // sotto 1024 px il menu si apre dal pulsante con le tre righe, a sinistra nella barra
    var b = document.createElement("button");
    b.type = "button"; b.className = "crm-menu"; b.title = "Menu"; b.setAttribute("aria-label", "Menu"); b.innerHTML = IC.menu;
    b.addEventListener("click", function (e) { e.stopPropagation(); try { m.commuta(); } catch (e3) {} });
    c.insertBefore(b, c.firstChild);
  }
  function caricaMenu() {
    if (!document.querySelector("header.barra .contenitore") || document.querySelector("aside.rail")) return;
    if (/manutenzione\.html$/.test(location.pathname)) return;
    var pronto = function () { try { menuComune(); } catch (e) {} };
    if (window.oboMenuLaterale) return pronto();
    var sc = document.createElement("script");
    sc.src = radice + "menu-laterale.js" + "?v=" + Math.floor(Date.now() / 300000); sc.onload = pronto;
    (document.head || document.documentElement).appendChild(sc);
  }


  /* Come la finestra del CRM: fascia del titolo nera e titolo che dice dove sei
     («Mappa carichi: Cruscotto - OBO Hub», «Prodotti OBO: P-2026-0142 · Arese - OBO Hub»). */
  function titoloFinestra() {
    var m = document.querySelector('meta[name="theme-color"]'), tutti = document.querySelectorAll('meta[name="theme-color"]'), i;
    if (!m) { m = document.createElement("meta"); m.name = "theme-color"; document.head.appendChild(m); }
    var nero = function () { for (i = 0, tutti = document.querySelectorAll('meta[name="theme-color"]'); i < tutti.length; i++) if (tutti[i].getAttribute("content") !== "#000000") tutti[i].setAttribute("content", "#000000"); };
    nero();
    try { new MutationObserver(nero).observe(document.head, { subtree: true, attributes: true, attributeFilter: ["content"] }); } catch (e) {}
    var base = String(document.title || "").replace(/\s*[·|–-]\s*OBO Hub\s*$/, "").trim(), scritto = "";
    if (!base || base === "OBO Hub") base = /progetti\.html/.test(location.pathname) ? "Progetti" : "Tutte le app";
    if (/^Mappa Carichi/i.test(base)) base = "Mappa carichi";
    var fai = function () {
      if (document.title !== scritto) { var b = String(document.title || "").replace(/\s*[·|–-]\s*OBO Hub\s*$/, "").trim(); if (b && b !== "OBO Hub" && !/^Mappa Carichi/i.test(b)) base = b; }
      var parti = [base], pg = document.getElementById("pgTitle"), t = pg && (pg.textContent || "").trim(), d = window.oboProgettoAperto;
      if (t && t !== base) parti.push(t);
      if (d && (d.nome || d.codice)) parti.push((d.codice ? d.codice + " · " : "") + (d.nome || ""));
      var v = parti.join(": ").replace(/ · $/, "") + " - OBO Hub";
      if (document.title !== v) document.title = v; scritto = v;
    };
    fai(); setInterval(fai, 700);
  }
  function avvia() {
    try { titoloFinestra(); } catch (e0) {}
    try { barraComune(); } catch (e) {} try { barraMappa(); } catch (e2) {}
    // nella pagina iniziale la griglia delle app arriva dopo l'accesso: si aspetta un momento, poi il menu
    var g = document.getElementById("griglia"), fatto = false;
    var parti = function () { if (fatto) return; fatto = true; try { ricordaApp(); } catch (e3) {} caricaMenu(); };
    if (g) {
      var giri = 0, t = setInterval(function () { if (g.querySelector("a.app") || ++giri > 16) { clearInterval(t); parti(); } }, 250);
    } else parti();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", avvia); else avvia();
})();
