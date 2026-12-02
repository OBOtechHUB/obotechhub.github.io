/* Barra in alto come il CRM (Dynamics): griglia delle app a sinistra, nome dell'app, ricerca al centro,
   icone senza scritta e iniziali dell'utente a destra. Caricato da registro.js in tutte le app dell'hub
   (ES5, senza compilazione). Stili in crm.css (.crm-waffle, .crm-cerca, .crm-avatar).
   La ricerca: nella pagina iniziale è la ricerca di OBO Hub (spostata nella barra); in Prodotti cerca nei prodotti;
   nella Mappa carichi usa la ricerca della Mappa (progetto, ID CRM, persona); nelle altre app apre la ricerca di OBO Hub. */
(function () {
  "use strict";
  if (window.oboBarraCrm) return;
  window.oboBarraCrm = true;
  var tag = document.currentScript;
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
  function casella(segnaposto, invio, scrive) {
    var l = document.createElement("label");
    l.className = "crm-cerca"; l.setAttribute("role", "search");
    l.innerHTML = LENTE + '<input type="search" autocomplete="off" spellcheck="false">';
    var i = l.querySelector("input");
    i.placeholder = segnaposto; i.setAttribute("aria-label", segnaposto);
    i.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); var v = i.value.trim(); if (v && invio) invio(v); }
      if (e.key === "Escape") { i.value = ""; if (scrive) scrive(""); i.blur(); }
    });
    if (scrive) i.addEventListener("input", function () { scrive(i.value); });
    return l;
  }
  function iniziali() {
    var n = "";
    try { n = (localStorage.getItem("obo-nome") || "").trim(); } catch (e) {}
    if (!n) return null;
    var p = n.split(/[\s.]+/).filter(Boolean);
    var s = document.createElement("span");
    s.className = "crm-avatar"; s.title = n;
    s.textContent = ((p[0] || "").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase();
    return s;
  }
  function vaiHub(v) { location.href = radice + "?cerca=" + encodeURIComponent(v); }

  function barraComune() {
    var c = document.querySelector("header.barra .contenitore");
    if (!c || c.querySelector(".crm-waffle")) return;
    var marchio = c.querySelector(".marchio"), azioni = c.querySelector(".azioni");
    c.insertBefore(waffle(), c.firstChild);
    // le icone restano senza scritta: il nome va nel suggerimento
    var etichette = function () {
      var ib = c.querySelectorAll(".ib, .icona-barra"), k, sm;
      for (k = 0; k < ib.length; k++) { sm = ib[k].querySelector("small, span"); if (sm && !ib[k].title && sm.textContent) { ib[k].title = sm.textContent; if (!ib[k].getAttribute("aria-label")) ib[k].setAttribute("aria-label", sm.textContent); } }
    };
    etichette();
    if (azioni && window.MutationObserver) new MutationObserver(function () { etichette(); avatar(); }).observe(azioni, { childList: true, subtree: true, characterData: true });
    var avatar = function () {
      if (!azioni) return;
      var v = azioni.querySelector(".crm-avatar"), n = iniziali();
      if (v && (!n || v.title !== n.title)) { v.parentNode.removeChild(v); v = null; }
      if (!v && n) azioni.appendChild(n);
      else if (v && azioni.lastChild !== v) azioni.appendChild(v);
    };
    avatar();
    var dopo = marchio ? marchio.nextSibling : c.firstChild.nextSibling;
    var hub = document.getElementById("cercaHub");
    if (hub) {                       // pagina iniziale: la ricerca di OBO Hub sta nella barra
      hub.classList.add("crm-cerca");
      // la casella dell'hub non è un'etichetta: il tocco sulla lente (telefono) deve portare nel campo
      hub.addEventListener("click", function (e) { var c2 = hub.querySelector("input"); if (c2 && e.target !== c2 && !(e.target.closest && e.target.closest(".cerca-ris"))) c2.focus(); });
      c.insertBefore(hub, dopo);
      var q = hub.querySelector("input");
      if (q) q.placeholder = en ? "Search" : "Cerca";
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
    r.insertBefore(box, nav); r.insertBefore(nome, box); r.insertBefore(waffle(), nome);
    document.documentElement.classList.add("crm-mappa");
    // da computer anche Aspetto e profilo stanno nella barra (a destra); sotto 1024 px tornano nel titolo della pagina
    var tb = document.getElementById("topbar"), casa = tb && tb.parentNode;
    if (tb && window.matchMedia) {
      var mq = window.matchMedia("(min-width: 1024px)");
      var posto = function () { if (mq.matches) { if (tb.parentNode !== r) r.appendChild(tb); } else if (tb.parentNode !== casa) casa.appendChild(tb); };
      posto();
      if (mq.addEventListener) mq.addEventListener("change", posto); else if (mq.addListener) mq.addListener(posto);
    }
  }

  function avvia() { try { barraComune(); } catch (e) {} try { barraMappa(); } catch (e2) {} }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", avvia); else avvia();
})();
