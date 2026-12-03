/*
 * Intestazione del progetto, come la scheda del CRM (uguale a Progettazione LPS): sotto la barra in alto dice
 * in quale progetto si sta lavorando, i suoi dati principali e lo stato del salvataggio.
 * Le app scrivono i dati con:  oboFascia({ nome, codice, comune, tipo, stato, tono, dati: [[valore, etichetta]...], cambia })
 * (tono: "ok" | "attesa" | "avviso" | "errore"; nome vuoto = nessun progetto aperto). ES5, nessuna libreria.
 */
(function () {
  "use strict";
  if (window.oboFascia) return;
  var TINTE = ["#41525d", "#7694a4", "#c77700", "#282a31", "#4f7f6a", "#8a5a6e", "#5a6aa0", "#7a6a3a"];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function tinta(t) { var h = 0, i; t = String(t || ""); for (i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return TINTE[h % TINTE.length]; }
  function iniziali(n) { var p = String(n || "").replace(/[^A-Za-zÀ-ÿ0-9 ]/g, " ").replace(/^\s+|\s+$/g, "").split(/\s+/); if (!p[0]) return "P"; return (p.length === 1 ? p[0].slice(0, 2) : p[0].charAt(0) + p[1].charAt(0)).toUpperCase(); }
  var COLORE = { ok: "#1d7a45", attesa: "#f39b00", avviso: "#f39b00", errore: "#c0392b" };
  function stile() {
    if (document.getElementById("obo-fascia-stile")) return;
    var s = document.createElement("style"); s.id = "obo-fascia-stile";
    s.textContent = "#obo-fascia{position:sticky;top:48px;z-index:15;background:var(--carta,var(--surface,#fff));color:var(--testo,var(--fg,#242424));box-shadow:0 1px 2px rgba(0,0,0,.10);font-family:var(--font,inherit)}" +
      "#obo-fascia .of-riga{display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 12px}" +
      "#obo-fascia .of-sigla{flex:none;display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:4px;color:#fff;font-weight:700;font-size:14px}" +
      "#obo-fascia .of-testo{min-width:0;flex:1}" +
      "#obo-fascia .of-nome{display:flex;align-items:baseline;gap:8px;min-width:0}" +
      "#obo-fascia .of-nome b{font-size:20px;line-height:26px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      "#obo-fascia .of-nome span{font-size:12px;color:var(--tenue,var(--muted,#616161));white-space:nowrap}" +
      "#obo-fascia .of-sotto{font-size:12px;line-height:16px;color:var(--tenue,var(--muted,#616161));overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      "#obo-fascia .of-dato{display:none;min-width:0;border-left:1px solid var(--bordo,var(--line,#d1d1d1));padding-left:12px}" +
      "#obo-fascia .of-dato b{display:block;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;line-height:20px;font-weight:400}" +
      "#obo-fascia .of-dato span{display:block;font-size:12px;line-height:16px;color:var(--tenue,var(--muted,#616161));white-space:nowrap}" +
      "#obo-fascia .of-punto{flex:none;width:12px;height:12px;border-radius:50%;display:none}" +
      "#obo-fascia a.of-cambia{flex:none;display:inline-flex;align-items:center;gap:6px;border:1px solid var(--bordo,var(--line,#d1d1d1));border-radius:4px;padding:6px 10px;font-size:14px;color:inherit;text-decoration:none;white-space:nowrap}" +
      "#obo-fascia a.of-cambia:hover{border-color:#f39b00;color:#f39b00}" +
      "#obo-fascia.of-vuota{border-left:4px solid #c0392b}#obo-fascia.of-vuota .of-riga{font-size:14px}" +
      "@media(min-width:1024px){#obo-fascia .of-dato{display:block}#obo-fascia .of-punto{display:block}}" +
      "@media(max-width:640px){#obo-fascia .of-nome b{font-size:16px;line-height:22px}#obo-fascia .of-riga{padding:6px 8px;gap:8px}}" +
      "@media print{#obo-fascia{display:none}}";
    document.head.appendChild(s);
  }
  function disegna(d) {
    var barra = document.querySelector("header.barra"); if (!barra) return;
    stile();
    var el = document.getElementById("obo-fascia");
    if (!el) { el = document.createElement("div"); el.id = "obo-fascia"; el.setAttribute("role", "status"); el.setAttribute("aria-label", "Progetto aperto"); barra.parentNode.insertBefore(el, barra.nextSibling); }
    window.oboProgettoAperto = d || null; // lo legge il titolo della finestra (barra-crm.js)
    if (!d) { el.hidden = true; return; }
    el.hidden = false;
    var cambia = d.cambia ? '<a class="of-cambia" href="' + esc(d.cambia) + '">' + esc(d.testoCambia || "Cambia progetto") + "</a>" : "";
    if (!d.nome && !d.codice) {
      el.className = "of-vuota";
      el.innerHTML = '<div class="of-riga"><div class="of-testo"><strong>' + esc(d.vuoto || "Nessun progetto aperto.") + "</strong> <span style=\"color:var(--tenue,var(--muted,#616161))\">" + esc(d.sotto || "Quello che fai non è ancora salvato in un progetto.") + "</span></div>" + cambia + "</div>";
      return;
    }
    el.className = "";
    var nome = d.nome || d.codice, dati = "", i, x = d.dati || [];
    for (i = 0; i < x.length; i++) if (x[i]) dati += '<div class="of-dato"><b title="' + esc(x[i][0]) + '">' + esc(x[i][0] || "---") + "</b><span>" + esc(x[i][1]) + "</span></div>";
    el.innerHTML = '<div class="of-riga"><span class="of-sigla" aria-hidden="true" style="background:' + tinta(d.id || nome) + '">' + esc(iniziali(nome)) + "</span>" +
      '<div class="of-testo"><div class="of-nome"><b title="' + esc(nome) + '">' + esc(nome) + "</b>" + (d.stato ? "<span" + (d.tono === "errore" ? ' style="color:#c0392b;font-weight:600"' : "") + ">- " + esc(d.stato) + "</span>" : "") + "</div>" +
      '<div class="of-sotto">' + esc("Progetto · " + (d.tipo || "")) + "</div></div>" +
      '<span class="of-punto" title="' + esc(d.stato || "") + '" style="background:' + (COLORE[d.tono] || COLORE.ok) + '"></span>' +
      '<div class="of-dato"><b>' + esc(d.codice || "---") + "</b><span>N. progetto (CRM)</span></div>" + dati + cambia + "</div>";
  }
  var ultimo = null;
  window.oboFascia = function (d) { ultimo = d; if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { disegna(ultimo); }); else disegna(d); };
  if (window.oboFasciaDati !== undefined) window.oboFascia(window.oboFasciaDati);
})();
