/*
 * Codice articolo OBO, uguale in tutte le app: etichetta chiara «ART. 7407577» con l'icona per copiarlo e,
 * accanto, l'icona della pagina del prodotto su obo.it quando c'è. È lo stesso disegno del Configuratore torrette
 * (componente CodicePill, stili .cod* di torrette/index.html) e di Progettazione LPS (CodiceObo): se cambia qui,
 * va cambiato anche lì.
 *   oboCodice.html(codice, { pagina, avviso, etichetta, evidenzia, piccolo })  → HTML da mettere nella pagina
 * Un tocco sull'etichetta copia il codice (anche dentro una scheda cliccabile: il tocco non apre la scheda).
 * Pubblicato come /codice.js. ES5, senza librerie.
 */
(function () {
  if (window.oboCodice) return;
  var stile = document.createElement("style");
  stile.textContent =
    ".cod{display:inline-flex;align-items:center;align-self:flex-start;gap:6px;white-space:nowrap;vertical-align:middle;max-width:100%}" +
    ".cod-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 9px 4px 8px;border-radius:8px;background:#f3f6f7;border:1px solid #dfe7ea;color:#282a31;cursor:pointer;line-height:1;font-family:inherit;transition:background .12s,border-color .12s}" +
    ".cod-chip small{display:inline!important;font-size:10px!important;font-weight:700!important;letter-spacing:.06em;text-transform:uppercase;color:#7694a4!important;text-align:left;margin:0!important}" +
    ".cod-chip b{display:inline!important;font-size:13px!important;font-weight:650!important;line-height:1!important;font-variant-numeric:tabular-nums;letter-spacing:.03em}" +
    ".cod-chip svg{flex:none;color:#7694a4}" +
    ".cod-chip:hover,.cod-chip:focus-visible{background:#fff;border-color:#f39b00;outline:0}.cod-chip:hover svg{color:#a45f00}" +
    ".cod-chip.warn{background:#fff6e5;border-color:#f5d08a}.cod-chip.warn svg:first-child{color:#c47a00}" +
    ".cod-chip.na{background:#fdecec;border-color:#f2b8b5;color:#b3261e;cursor:default}" +
    ".cod-chip mark{background:rgba(243,155,0,.3);color:inherit;border-radius:3px}" +
    ".cod-ds{display:inline-flex;color:#7694a4;cursor:pointer}.cod-ds:hover{color:#a45f00}" +
    ".cod-vuoto{color:#9aa5ab;font-size:12px}" +
    /* tema scuro delle pagine che non invertono i colori */
    ":root[data-theme=dark] .cod-chip{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.2);color:#f1f4f5}" +
    ":root[data-theme=dark] .cod-chip small{color:#a9bcc6!important}:root[data-theme=dark] .cod-chip svg,:root[data-theme=dark] .cod-ds{color:#a9bcc6}" +
    ":root[data-theme=dark] .cod-chip:hover,:root[data-theme=dark] .cod-chip:focus-visible{background:rgba(255,255,255,.13);border-color:#f39b00}" +
    "@media print{.cod-chip{background:#fff;border-color:#c5d9de}.cod-chip svg{display:none}}";
  document.head.appendChild(stile);

  var SVG = function (d, n) { return '<svg width="' + n + '" height="' + n + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var COPIA = '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0014.5 4h-9A1.5 1.5 0 004 5.5v9A1.5 1.5 0 005.5 16H8"/>';
  var FATTO = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';
  var DOCUMENTO = '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>';
  var AVVISO = '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>';
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function inglese() { try { return (document.documentElement.lang || "").slice(0, 2) === "en" || localStorage.getItem("obo-lingua") === "en"; } catch (e) { return false; } }

  /** HTML del codice. o.evidenzia = HTML già pronto del codice con la parte cercata evidenziata (<mark>). */
  function html(codice, o) {
    o = o || {};
    var c = String(codice == null ? "" : codice).replace(/^⚠/, "").trim();
    if (!c || c === "—") return '<span class="cod-vuoto">—</span>';
    var en = inglese(), nd = c === "N/D";
    var titolo = nd ? (en ? "Code not available" : "Codice non disponibile") : (o.avviso ? (en ? "To be checked on the OBO price list before ordering · " : "Da verificare sul listino OBO prima di ordinare · ") : "") + (en ? "Tap to copy the code" : "Tocca per copiare il codice");
    return '<span class="cod' + (o.piccolo ? " piccolo" : "") + '"><span role="button" tabindex="0" class="cod-chip' + (nd ? " na" : o.avviso ? " warn" : "") + '"' + (nd ? "" : ' data-codice="' + esc(c) + '"') + ' title="' + esc(titolo) + '">' +
      (o.avviso ? SVG(AVVISO, 12) : "") + "<small>" + esc(o.etichetta || (en ? "Item" : "Art.")) + "</small><b>" + (o.evidenzia || esc(c)) + "</b>" + (nd ? "" : SVG(COPIA, 12)) + "</span>" +
      (o.pagina && /^https:\/\//.test(o.pagina) ? '<span class="cod-ds" role="link" tabindex="0" data-pagina="' + esc(o.pagina) + '" title="' + (en ? "Product page on obo.it: data sheet, drawings and BIM" : "Pagina del prodotto su obo.it: scheda tecnica, disegni e BIM") + '">' + SVG(DOCUMENTO, 14) + "</span>" : "") + "</span>";
  }

  function copia(chip) {
    var c = chip.getAttribute("data-codice"); if (!c || chip.__copiato) return;
    var fatto = function () {
      var b = chip.querySelector("b"), s = chip.querySelector("svg:last-of-type"), prima = b.innerHTML, icona = s ? s.innerHTML : "";
      chip.__copiato = true; b.textContent = inglese() ? "Copied" : "Copiato"; if (s) s.innerHTML = FATTO;
      setTimeout(function () { b.innerHTML = prima; if (s) s.innerHTML = icona; chip.__copiato = false; }, 1400);
    };
    try {
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(c).then(fatto, function () {});
      else { var t = document.createElement("textarea"); t.value = c; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); t.select(); var ok = document.execCommand("copy"); document.body.removeChild(t); if (ok) fatto(); }
    } catch (e) {}
  }
  // in cattura: il tocco sul codice non deve aprire la scheda o il collegamento che lo contiene
  // l'icona della pagina del prodotto è un finto collegamento: così sta anche dentro una scheda che è già un collegamento
  function apriPagina(e) {
    var ds = e.target && e.target.closest ? e.target.closest(".cod-ds[data-pagina]") : null; if (!ds) return false;
    e.preventDefault(); e.stopPropagation();
    var u = ds.getAttribute("data-pagina"); if (/^https:\/\//.test(u)) window.open(u, "_blank", "noopener,noreferrer");
    return true;
  }
  document.addEventListener("click", function (e) {
    if (apriPagina(e)) return;
    var chip = e.target && e.target.closest ? e.target.closest(".cod-chip[data-codice]") : null;
    if (!chip) return;
    e.preventDefault(); e.stopPropagation(); copia(chip);
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (apriPagina(e)) return;
    var chip = e.target && e.target.closest ? e.target.closest(".cod-chip[data-codice]") : null;
    if (!chip) return;
    e.preventDefault(); e.stopPropagation(); copia(chip);
  }, true);
  window.oboCodice = { html: html };
})();
