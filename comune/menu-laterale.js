/*
 * Menu laterale comune di OBO Hub (29/11/2026), stesso aspetto e comportamento di MenuLaterale.tsx di Progettazione LPS.
 * Stile in menu-laterale.css (caricato da questo script, accanto a lui). ES5, pubblicato come /menu-laterale.js.
 *
 *   var menu = oboMenuLaterale.crea({
 *     app: "mappa",                                   // per ricordare i gruppi aperti
 *     hub: { href: "../", etichetta: "OBO Hub" },      // prima voce in alto (null = niente)
 *     gruppi: [{ id: "lavoro", titolo: "Lavoro", icona: "<svg…>", voci: [
 *       { chiave: "home", etichetta: "Home", icona: "<svg…>", go: "home", id: "navHome", badge: "bdgPrj", nascosta: false },
 *       { chiave: "novita", etichetta: "Novità", icona: "<svg…>", href: "../novita.html?app=mappa" } ] }],
 *     piede: [ …voci come sopra… ],
 *     attiva: "home", tuttiAperti: true,             // gruppi aperti la prima volta (poi si ricordano)
 *     onVoce: function (voce, elemento, evento) { … }  // per le voci con «go» o «azione»
 *   });
 *   menu.attiva("map"); menu.apri(); menu.chiudi(); menu.commuta(); menu.aggiorna(); menu.voce("home") → elemento
 *
 * Da computer (da 1024 px) è una colonna di icone che si allarga passandoci sopra; la puntina la tiene aperta
 * (localStorage obo-menu-fisso, uguale per tutte le app). Da telefono e tablet entra da sinistra sopra la pagina
 * con apri()/commuta() (il pulsante «Menu» lo mette l'app). Le voci nascoste (attributo hidden) spariscono e un gruppo
 * senza voci visibili sparisce da solo.
 */
(function () {
  if (window.oboMenuLaterale) return;
  var tag = document.currentScript;
  try {
    if (!document.querySelector('link[data-menu-laterale]')) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.setAttribute("data-menu-laterale", "");
      l.href = new URL("menu-laterale.css", tag && tag.src ? tag.src : location.href).href;
      (document.head || document.documentElement).appendChild(l);
    }
  } catch (e) { /* senza stile il menu resta un elenco */ }

  var FRECCIA = '<svg class="ml-freccia" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  var PUNTINA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/></svg>';
  var CHIUDI = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var GRIGLIA = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>';

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function leggi(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function scrivi(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* niente */ } }
  function icona(s) { s = String(s || ""); if (s.indexOf("<svg") === 0) return s.replace("<svg", '<svg aria-hidden="true" focusable="false"'); return s ? '<svg viewBox="0 0 24 24" aria-hidden="true">' + s + "</svg>" : ""; }

  function crea(o) {
    o = o || {};
    var chiaveGruppi = "obo-menu-" + (o.app || "app");
    var statoGruppi = {};
    try { statoGruppi = JSON.parse(leggi(chiaveGruppi) || "{}") || {}; } catch (e) { statoGruppi = {}; }
    var largoMq = window.matchMedia ? matchMedia("(min-width: 1024px)") : { matches: true, addListener: function () {} };
    var hoverMq = window.matchMedia ? matchMedia("(hover: hover)") : { matches: true };
    var voci = {}, attiva = o.attiva || null, aperto = false, fisso = leggi("obo-menu-fisso") === "1", timer = null;

    var radice = document.createElement("div");
    radice.className = "ml";
    var h = '<div class="ml-velo" aria-hidden="true"></div><nav class="ml-barra" aria-label="' + esc(o.etichetta || "Menu delle sezioni") + '">';
    h += '<div class="ml-testa">';
    if (o.hub) h += '<a class="ml-voce ml-hub" href="' + esc(o.hub.href) + '" title="Torna a OBO Hub (tutte le app)">' + icona(o.hub.icona || GRIGLIA) + '<span class="ml-nome">' + esc(o.hub.etichetta || "OBO Hub") + "</span></a>";
    else h += '<span class="ml-voce" aria-hidden="true"></span>';
    h += '<button type="button" class="ml-tasto ml-fissa" aria-pressed="false" title="Tieni il menu aperto">' + PUNTINA + "</button>";
    h += '<button type="button" class="ml-tasto ml-chiudi" aria-label="Chiudi il menu">' + CHIUDI + "</button></div>";
    h += '<div class="ml-corpo">';
    (o.gruppi || []).forEach(function (g) {
      h += '<div class="ml-gruppo" data-gruppo="' + esc(g.id) + '"><button type="button" class="ml-titolo" aria-expanded="false" title="' + esc(g.titolo) + '">' + icona(g.icona) + '<span class="ml-nome">' + esc(g.titolo) + "</span>" + FRECCIA + "</button>";
      h += '<div class="ml-voci"><ul class="ml-dentro">' + (g.voci || []).map(function (v) { return '<li class="ml-li">' + htmlVoce(v) + "</li>"; }).join("") + "</ul></div></div>";
    });
    h += "</div>";
    if (o.piede && o.piede.length) h += '<div class="ml-piede">' + o.piede.map(htmlVoce).join("") + "</div>";
    h += "</nav>";
    radice.innerHTML = h;

    function htmlVoce(v) {
      var attr = ' class="ml-voce" data-chiave="' + esc(v.chiave) + '"' + (v.id ? ' id="' + esc(v.id) + '"' : "") + (v.nascosta ? " hidden" : "") + ' title="' + esc(v.titolo || v.etichetta) + '"';
      var dentro = icona(v.icona) + '<span class="ml-nome">' + esc(v.etichetta) + "</span>" + (v.dettaglio ? '<span class="ml-dett">' + esc(v.dettaglio) + "</span>" : "") + (v.badge ? '<span class="ml-bdg" id="' + esc(v.badge) + '"></span>' : "");
      var el = v.href ? "<a" + attr + ' href="' + esc(v.href) + '">' + dentro + "</a>" : '<button type="button"' + attr + (v.go ? ' data-go="' + esc(v.go) + '"' : "") + ">" + dentro + "</button>";
      return el;
    }
    var tutte = [].concat.apply([], (o.gruppi || []).map(function (g) { return g.voci || []; })).concat(o.piede || []);
    tutte.forEach(function (v) { voci[v.chiave] = v; });

    var barra = radice.querySelector(".ml-barra"), velo = radice.querySelector(".ml-velo"), tastoFissa = radice.querySelector(".ml-fissa");
    document.body.insertBefore(radice, document.body.firstChild);
    document.documentElement.classList.add("ml-attivo");

    function largo(si) { radice.classList.toggle("ml-largo", !!si || fisso || (aperto && !largoMq.matches)); }
    function impostaFisso(si) {
      fisso = !!si; scrivi("obo-menu-fisso", fisso ? "1" : "0");
      radice.classList.toggle("ml-fisso", fisso); document.documentElement.classList.toggle("ml-fissato", fisso);
      tastoFissa.setAttribute("aria-pressed", fisso ? "true" : "false");
      tastoFissa.title = fisso ? "Rimpicciolisci il menu" : "Tieni il menu aperto"; largo(fisso);
    }
    function inerte() {
      var chiuso = !largoMq.matches && !aperto;
      if (chiuso) barra.setAttribute("inert", ""); else barra.removeAttribute("inert");
      barra.setAttribute("aria-hidden", chiuso ? "true" : "false");
    }
    function apri() { aperto = true; radice.classList.add("ml-aperto"); largo(); inerte(); setTimeout(function () { try { if (!largoMq.matches) barra.focus({ preventScroll: true }); } catch (e) {} }, 60); if (o.onApri) o.onApri(true); }
    function chiudi() { if (!aperto) return; aperto = false; radice.classList.remove("ml-aperto"); largo(); inerte(); if (o.onApri) o.onApri(false); }
    function commuta() { if (aperto) chiudi(); else apri(); }

    function gruppoAperto(g, si, salva) {
      g.classList.toggle("aperto", !!si);
      g.querySelector(".ml-titolo").setAttribute("aria-expanded", si ? "true" : "false");
      var vv = g.querySelector(".ml-voci"); if (si) vv.removeAttribute("inert"); else vv.setAttribute("inert", ""); // le voci nascoste non prendono il tasto Tab
      if (salva) { statoGruppi[g.getAttribute("data-gruppo")] = !!si; scrivi(chiaveGruppi, JSON.stringify(statoGruppi)); }
    }
    function aggiorna() {
      Array.prototype.forEach.call(radice.querySelectorAll(".ml-gruppo"), function (g) {
        var vis = Array.prototype.some.call(g.querySelectorAll(".ml-voce"), function (v) { return !v.hidden; });
        if (vis === g.hasAttribute("hidden")) { if (vis) g.removeAttribute("hidden"); else g.setAttribute("hidden", ""); } // solo se cambia: l'osservatore non deve ripartire
        var conAttiva = !!g.querySelector('.ml-voce[aria-current="page"]');
        g.querySelector(".ml-titolo").classList.toggle("ml-con-attiva", conAttiva);
      });
    }
    function attivaVoce(chiave) {
      attiva = chiave;
      Array.prototype.forEach.call(radice.querySelectorAll(".ml-voce[data-chiave]"), function (v) {
        if (v.getAttribute("data-chiave") === chiave) v.setAttribute("aria-current", "page"); else v.removeAttribute("aria-current");
      });
      var el = radice.querySelector('.ml-voce[data-chiave="' + String(chiave).replace(/"/g, "") + '"]');
      var g = el && el.closest ? el.closest(".ml-gruppo") : null;
      if (g && !g.classList.contains("aperto")) gruppoAperto(g, true, false);
      aggiorna();
    }

    // gruppi aperti: quelli ricordati, altrimenti il primo; sempre quello della voce attiva
    Array.prototype.forEach.call(radice.querySelectorAll(".ml-gruppo"), function (g, i) {
      var id = g.getAttribute("data-gruppo");
      gruppoAperto(g, statoGruppi.hasOwnProperty(id) ? statoGruppi[id] : (o.tuttiAperti || i === 0), false);
    });
    if (attiva) attivaVoce(attiva); else aggiorna();
    impostaFisso(fisso); inerte();

    radice.addEventListener("click", function (ev) {
      var t = ev.target.closest ? ev.target : ev.target.parentNode;
      if (t.closest(".ml-velo") || t.closest(".ml-chiudi")) { chiudi(); return; }
      if (t.closest(".ml-fissa")) { impostaFisso(!fisso); return; }
      var tit = t.closest(".ml-titolo");
      if (tit) { var g = tit.parentNode; gruppoAperto(g, !g.classList.contains("aperto"), true); return; }
      var v = t.closest(".ml-voce[data-chiave]");
      if (v) {
        var d = voci[v.getAttribute("data-chiave")];
        if (d && (d.go || d.azione) && o.onVoce) o.onVoce(d, v, ev);
        if (d && typeof d.azione === "function") d.azione(v, ev);
        if (!d || !d.resta) chiudi();
      }
    });
    barra.addEventListener("mouseenter", function () { if (!largoMq.matches || !hoverMq.matches) return; clearTimeout(timer); timer = setTimeout(function () { largo(true); }, 120); });
    barra.addEventListener("mouseleave", function () { clearTimeout(timer); if (largoMq.matches) largo(false); });
    barra.addEventListener("keyup", function (ev) { if (ev.key === "Tab" && largoMq.matches) largo(true); });
    barra.addEventListener("focusout", function (ev) { if (largoMq.matches && !barra.contains(ev.relatedTarget) && !barra.matches(":hover")) largo(false); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && aperto) chiudi(); });
    var cambio = function () { if (largoMq.matches) { aperto = false; radice.classList.remove("ml-aperto"); } largo(false); inerte(); };
    if (largoMq.addEventListener) largoMq.addEventListener("change", cambio); else largoMq.addListener(cambio);
    // l'app nasconde o mostra voci (es. per ruolo): i gruppi vuoti spariscono da soli
    try { new MutationObserver(aggiorna).observe(radice, { subtree: true, attributes: true, attributeFilter: ["hidden"] }); } catch (e) { /* niente */ }

    return {
      el: radice, apri: apri, chiudi: chiudi, commuta: commuta, aggiorna: aggiorna, attiva: attivaVoce,
      aperto: function () { return aperto; },
      voce: function (chiave) { return radice.querySelector('.ml-voce[data-chiave="' + String(chiave).replace(/"/g, "") + '"]'); }
    };
  }
  window.oboMenuLaterale = { crea: crea };
})();
