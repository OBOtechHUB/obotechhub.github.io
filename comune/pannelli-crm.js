/* Pannelli della barra in alto, come nel CRM: Assistente (lampadina), Nuovo (+), Notifiche (campana), Impostazioni (ingranaggio),
   Aiuto (?) e Account (cerchio con le iniziali). Un solo file per tutte le app di OBO Hub, anche Progettazione LPS
   (ES5, porta con sé i suoi stili). Uso: oboPannelli.apri("notifiche", pulsante) · oboPannelli.configura({ esci, nome, email }) ·
   oboPannelli.utente() → { nome: "Lo Vetere, Marco", email, sigla: "LV" } · oboPannelli.nonLette(cb). */
(function () {
  "use strict";
  if (window.oboPannelli) return;
  var tag = document.currentScript, radice = "/";
  try { radice = new URL("./", tag && tag.src ? tag.src : location.href).href; } catch (e) {}
  var conf = {}, aperto = null, ancoraAperta = null;
  function leggi(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function scrivi(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function json(k, d) { try { var v = JSON.parse(leggi(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  var en = leggi("obo-lingua") === "en";
  function t(it, e2) { return en ? e2 : it; }

  /* ---------- chi è collegato ---------- */
  function maiuscola(w) { return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : ""; }
  function cognomeNome(nome, email) {
    nome = String(nome || "").trim();
    if (/,/.test(nome)) return nome;
    if (nome && window.oboNome) {
      // oboNome scrive il cognome tutto maiuscolo: lo si separa dal nome
      var f = String(window.oboNome(nome, email || "")).split(/\s+/), c = [], n = [];
      f.forEach(function (w) { if (w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase()) c.push(w.toLowerCase().replace(/(^|['’-])([^'’-])/g, function (m, p1, p2) { return p1 + p2.toUpperCase(); })); else n.push(w); });
      if (c.length && n.length) return c.join(" ") + ", " + n.join(" ");
    }
    var p = String(email || "").split("@")[0].split(/[._]/).filter(Boolean);
    if (nome && nome.split(/\s+/).length > 1) { var w = nome.split(/\s+/); return w.slice(1).join(" ") + ", " + w[0]; }
    if (p.length > 1) return maiuscola(p[0]) + ", " + maiuscola(p[p.length - 1]);
    return nome || maiuscola(p[0] || "");
  }
  function utente() {
    var u = json("obo-utente", {}) || {}, nome = conf.nome || u.nome || "", email = conf.email || u.email || "";
    if (!email) {
      try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k)) { var s = JSON.parse(localStorage.getItem(k)); var us = s && (s.user || (s.currentSession && s.currentSession.user)); if (us && us.email) email = us.email; } } } catch (e) {}
    }
    if (!nome) nome = leggi("obo-nome") || "";
    var completo = cognomeNome(nome, email), parole = completo.replace(/,/g, " ").split(/\s+/).filter(Boolean);
    var sigla = ((parole[0] || "").charAt(0) + (parole[1] || "").charAt(0)).toUpperCase();
    return { nome: completo, email: email, sigla: sigla || "?" };
  }

  /* ---------- notifiche = novità delle app ---------- */
  var novita = null, attese = [];
  /* solo le novità delle app che l'utente può usare (le ricorda la pagina iniziale): «hub» è per tutti, «tutte» con «per» solo se ne ha una, niente funzioni da amministratore */
  function appMie() { try { var l = JSON.parse(localStorage.getItem("obo-app-ids") || "[]"); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function perMe(n, ids) {
    if (n.admin || n.solo_admin) return false;
    if (n.app === "hub") return true;
    if (n.per && n.per.length) return n.per.some(function (i) { return ids.indexOf(i) >= 0; });
    return n.app === "tutte" || ids.indexOf(n.app) >= 0;
  }
  function caricaNovita(cb) {
    if (novita) return cb(novita);
    attese.push(cb); if (attese.length > 1) return;
    var fatti = 0, tutte = [];
    var fine = function () {
      if (++fatti < 2) return;
      tutte.sort(function (a, b) { return String(b.data).localeCompare(String(a.data)) || String(b.id).localeCompare(String(a.id)); });
      var ids = appMie(); novita = tutte.filter(function (n) { return perMe(n, ids); }).slice(0, 5);   // poche e sobrie: le 5 più recenti che ti riguardano
      var a = attese; attese = []; a.forEach(function (f) { f(novita); });
    };
    [radice + "novita.json", radice + "appOBOtechHUB/novita.json"].forEach(function (u) {
      try {
        fetch(u, { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
          ((j && j.aggiornamenti) || []).forEach(function (n) { if (n && n.id && n.titolo) tutte.push(n); }); fine();
        }, fine);
      } catch (e) { fine(); }
    });
  }
  function viste() { return json("obo-notifiche-viste", []) || []; }
  function nonLette(cb) { caricaNovita(function (l) { var v = viste(); cb(l.filter(function (n) { return v.indexOf(n.id) < 0; }).length); }); }
  var APP = { lps: "Progettazione LPS", mappa: "Mappa carichi", hub: "OBO Hub", prodotti: "Prodotti OBO", torrette: "Torrette", zavorra: "Zavorra WRR", spd: "Conversione SPD", antincendio: "Antincendio", tutte: "Tutte le app" };
  function giorni(d) {
    var g = Math.round((Date.now() - new Date(d + "T12:00:00").getTime()) / 86400000);
    if (!(g >= 0)) return d; return g === 0 ? t("oggi", "today") : g === 1 ? t("ieri", "yesterday") : t(g + " giorni fa", g + " days ago");
  }

  /* ---------- stili ---------- */
  var CSS = ".obp-velo{position:fixed;inset:0;z-index:2147483000;background:transparent}" +
    ".obp{position:fixed;z-index:2147483001;top:48px;right:0;width:340px;max-width:100vw;max-height:calc(100vh - 48px);overflow:auto;box-sizing:border-box;background:#fff;color:#242424;font:400 14px/20px 'Segoe UI','Segoe UI Web (West European)',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',sans-serif;box-shadow:0 0 2px rgba(0,0,0,.12),0 8px 16px rgba(0,0,0,.14);border-radius:0 0 4px 4px;padding:14px 16px 16px;text-align:left}" +
    ".obp.obp-alto{bottom:0;max-height:none;border-radius:0}.obp.obp-largo{width:420px}.obp.obp-menu{width:300px;padding:6px 0 8px}" +
    ".obp h2{margin:0 28px 12px 0 !important;font-size:20px !important;line-height:28px !important;font-weight:600 !important;color:#242424 !important;text-transform:none !important;letter-spacing:0 !important;border:0 !important;padding:0 !important}" +
    ".obp h3{margin:16px 0 6px !important;font-size:14px !important;line-height:20px !important;font-weight:600 !important;color:#242424 !important;text-transform:none !important;letter-spacing:0 !important;border:0 !important;padding:0 !important}" +
    ".obp-x{position:absolute;top:12px;right:10px;width:32px;height:32px;border:0;background:transparent;color:#424242;cursor:pointer;border-radius:4px;font-size:20px;line-height:1;padding:0}.obp-x:hover{background:#f0f0f0}" +
    ".obp a{color:#115ea3;text-decoration:none;cursor:pointer}.obp a:hover{text-decoration:underline}.obp-riga{display:block;padding:6px 0}" +
    ".obp-scheda{position:relative;border-radius:4px;box-shadow:0 0 2px rgba(0,0,0,.12),0 1px 2px rgba(0,0,0,.14);padding:10px 12px;margin:0 0 10px;background:#fff}" +
    ".obp-scheda small{display:block;color:#616161;font-size:12px;line-height:16px;margin-bottom:2px}.obp-scheda b{display:block;font-weight:600}.obp-scheda p{margin:2px 0 6px;color:#424242;font-size:12px;line-height:16px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}" +
    ".obp-scheda.letta{opacity:.62}.obp-via{position:absolute;top:6px;right:6px;width:24px;height:24px;border:0;background:transparent;color:#616161;cursor:pointer;border-radius:4px;font-size:16px;line-height:1;padding:0}.obp-via:hover{background:#f0f0f0}" +
    ".obp-voce{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;padding:8px 16px;border:0;background:transparent;color:#242424 !important;font:inherit;text-align:left;cursor:pointer;text-decoration:none !important}.obp-voce:hover{background:#f5f5f5}.obp-voce svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}" +
    ".obp-tit{padding:8px 16px 4px;font-weight:600}" +
    ".obp-scelte{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 4px}.obp-scelte button{height:32px;padding:0 12px;border:1px solid #d1d1d1;border-radius:4px;background:#fff;color:#242424;font:inherit;cursor:pointer}.obp-scelte button:hover{background:#f5f5f5}.obp-scelte button[aria-pressed=true]{background:#ebf3fc;border-color:#115ea3;color:#115ea3;font-weight:600}.obp-scelte button:disabled{opacity:.45;cursor:default}" +
    ".obp-conto{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:-2px 0 14px;font-size:12px;color:#424242}" +
    ".obp-chi{display:flex;align-items:center;gap:16px}.obp-tondo{flex:none;width:88px;height:88px;border-radius:50%;border:1px solid #616161;display:flex;align-items:center;justify-content:center;font-size:32px;color:#242424}" +
    ".obp-chi b{display:block;font-size:18px;line-height:24px;font-weight:600}.obp-chi span{display:block;font-size:13px;color:#424242;margin:2px 0 4px;word-break:break-all}" +
    ".obp-vuoto{color:#616161;margin:6px 0}" +
    ".obp-sugg{position:fixed;z-index:2147483002;display:none;max-width:300px;box-sizing:border-box;padding:8px 10px;background:#fff;color:#242424;border-radius:4px;box-shadow:0 0 2px rgba(0,0,0,.12),0 4px 8px rgba(0,0,0,.14);font:400 12px/16px 'Segoe UI','Segoe UI Web (West European)',-apple-system,BlinkMacSystemFont,Roboto,'Helvetica Neue',sans-serif;pointer-events:none;text-align:left}.obp-sugg b{display:block;font-weight:600;font-size:13px;line-height:18px}.obp-sugg span{display:block;margin-top:4px;color:#424242}" +
    "@media (max-width:480px){.obp,.obp.obp-largo,.obp.obp-menu{width:100vw;left:0;right:0}}";
  function stili() { if (document.getElementById("obp-stili")) return; var s = document.createElement("style"); s.id = "obp-stili"; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

  /* ---------- apertura e chiusura ---------- */
  function chiudi() {
    if (!aperto) return;
    var a = aperto; aperto = null;
    if (a.velo.parentNode) a.velo.parentNode.removeChild(a.velo);
    if (a.el.parentNode) a.el.parentNode.removeChild(a.el);
    if (ancoraAperta) { try { ancoraAperta.setAttribute("aria-expanded", "false"); ancoraAperta.classList.remove("crm-ic-aperta"); ancoraAperta.focus({ preventScroll: true }); } catch (e) {} }
    ancoraAperta = null;
  }
  function apri(tipo, ancora) {
    var stesso = aperto && aperto.tipo === tipo; chiudi(); if (stesso) return;
    stili();
    var velo = document.createElement("div"); velo.className = "obp-velo"; velo.addEventListener("click", chiudi);
    var el = document.createElement("div"); el.className = "obp"; el.setAttribute("role", "dialog"); el.tabIndex = -1;
    // sotto la barra, allineato al pulsante quando è un menu corto
    var cima = 48;
    try { var b = ancora && ancora.getBoundingClientRect ? ancora.getBoundingClientRect() : null, z = Number(getComputedStyle(document.documentElement).zoom) || 1; if (b && b.bottom > 0) cima = Math.round(b.bottom / z); } catch (e) {}
    el.style.top = cima + "px"; el.style.maxHeight = "calc(100vh / " + (function () { try { return Number(getComputedStyle(document.documentElement).zoom) || 1; } catch (e) { return 1; } })() + " - " + cima + "px)";
    var f = { assistente: pAssistente, nuovo: pNuovo, notifiche: pNotifiche, impostazioni: pImpostazioni, aiuto: pAiuto, account: pAccount }[tipo];
    if (!f) return;
    f(el);
    var x = document.createElement("button"); x.type = "button"; x.className = "obp-x"; x.setAttribute("aria-label", t("Chiudi", "Close")); x.innerHTML = "&times;"; x.addEventListener("click", chiudi);
    if (!el.classList.contains("obp-menu")) el.appendChild(x);
    document.body.appendChild(velo); document.body.appendChild(el);
    aperto = { tipo: tipo, el: el, velo: velo }; ancoraAperta = ancora || null;
    if (ancora) { try { ancora.setAttribute("aria-expanded", "true"); ancora.classList.add("crm-ic-aperta"); } catch (e) {} }
    try { el.focus({ preventScroll: true }); } catch (e) {}
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && aperto) chiudi(); });

  /* ---------- contenuti ---------- */
  var IC = {
    cartella: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    fulmine: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>',
    peso: '<svg viewBox="0 0 24 24"><path d="M6 20h12l-2-9H8z"/><circle cx="12" cy="7" r="3"/></svg>',
    torretta: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
    calendario: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    posta: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    assenza: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M9 14l6 4M15 14l-6 4"/></svg>',
    pagina: '<svg viewBox="0 0 24 24"><path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/></svg>',
    fiamma: '<svg viewBox="0 0 24 24"><path d="M12 22c4 0 7-2.8 7-6.8 0-3.6-2.4-6-4.2-8.2-.5 2-1.6 3.2-2.8 3.6.4-3.2-1-6.4-3.4-8.6.2 3.4-1.4 5.6-2.8 7.6C4.6 11.4 5 13 5 15.2 5 19.2 8 22 12 22z"/></svg>'
  };
  function app() { return json("obo-app-mie", []) || []; }
  function haApp(pezzo) { var l = app(); if (!l.length) return true; for (var i = 0; i < l.length; i++) if (String(l[i].h).indexOf(pezzo) >= 0) return true; return false; }
  /* Progettazione LPS: l'indirizzo dell'app e non quello di Antincendio, che sta nello stesso sito */
  function haLps() { var l = app(); if (!l.length) return true; for (var i = 0; i < l.length; i++) if (/appOBOtechHUB\/?([?#]|$)/.test(String(l[i].h))) return true; return false; }

  function pNuovo(el) {
    el.className += " obp-menu";
    var v = [];
    if (haApp("progetti.html")) v.push([t("Progetto", "Project"), radice + "progetti.html?nuovo=1", IC.cartella]);
    if (haLps()) v.push([t("Progetto LPS (protezione dai fulmini)", "LPS project"), radice + "appOBOtechHUB/progetti", IC.fulmine]);
    if (haApp("appOBOtechHUB/antincendio")) v.push([t("Sopralluogo antincendio", "Fire protection survey"), radice + "appOBOtechHUB/antincendio", IC.fiamma]);
    if (haApp("zavorra-wrr")) v.push([t("Calcolo zavorra WRR", "WRR ballast calculation"), radice + "zavorra-wrr/?nuovo=1", IC.peso]);
    if (haApp("torrette")) v.push([t("Configurazione torrette", "Floor box configuration"), radice + "torrette/?nuova=1", IC.torretta]);
    if (haApp("mappa-carichi")) {
      v.push([t("Progetto nella Mappa carichi", "Project in the workload map"), radice + "mappa-carichi/#ins", IC.calendario]);
      v.push([t("Daily task", "Daily task"), radice + "mappa-carichi/#daily", IC.posta]);
      v.push([t("Assenza", "Absence"), radice + "mappa-carichi/#ass", IC.assenza]);
    }
    el.innerHTML = '<div class="obp-tit">' + t("Nuovo", "New") + "</div>" + v.map(function (x) { return '<a class="obp-voce" href="' + esc(x[1]) + '">' + x[2] + "<span>" + esc(x[0]) + "</span></a>"; }).join("");
    // stessa pagina con un'ancora diversa (Mappa carichi): il collegamento cambia solo l'ancora, quindi si chiude il menu
    el.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("a")) setTimeout(chiudi, 0); });
  }

  function schedaNovita(n, v) {
    var letta = v.indexOf(n.id) >= 0, link = radice + "novita.html?app=" + encodeURIComponent(n.app || "");
    return '<div class="obp-scheda' + (letta ? " letta" : "") + '" data-id="' + esc(n.id) + '"><button type="button" class="obp-via" title="' + t("Segna come letta", "Mark as read") + '">&times;</button><small>' + esc(giorni(n.data)) + " · " + esc(APP[n.app] || "OBO Hub") + "</small><b>" + esc(n.titolo) + "</b><p>" + esc((n.voci && n.voci[0]) || "") + '</p><a href="' + esc(link) + '">' + t("Apri le novità", "Open what's new") + "</a></div>";
  }
  function pNotifiche(el) {
    el.className += " obp-alto";
    el.innerHTML = "<h2>" + t("Notifiche", "Notifications") + '</h2><div class="obp-conto"><a data-tutte>' + t("Segna tutte come lette", "Dismiss all") + '</a></div><div data-elenco><p class="obp-vuoto">' + t("Carico…", "Loading…") + "</p></div>";
    var elenco = el.querySelector("[data-elenco]");
    caricaNovita(function (l) {
      var v = viste();
      elenco.innerHTML = l.length ? l.map(function (n) { return schedaNovita(n, v); }).join("") : '<p class="obp-vuoto">' + t("Nessuna notifica.", "No notifications.") + "</p>";
    });
    el.addEventListener("click", function (e) {
      var tg = e.target, v = viste();
      if (tg.closest && tg.closest("[data-tutte]")) { (novita || []).forEach(function (n) { if (v.indexOf(n.id) < 0) v.push(n.id); }); scrivi("obo-notifiche-viste", JSON.stringify(v.slice(-80))); Array.prototype.forEach.call(elenco.querySelectorAll(".obp-scheda"), function (s) { s.classList.add("letta"); }); avvisa(); return; }
      var s = tg.closest && tg.closest(".obp-scheda"); if (!s) return;
      var id = s.getAttribute("data-id"); if (v.indexOf(id) < 0) { v.push(id); scrivi("obo-notifiche-viste", JSON.stringify(v.slice(-80))); }
      s.classList.add("letta"); avvisa();
    });
  }
  function avvisa() { try { document.dispatchEvent(new CustomEvent("obo-notifiche")); } catch (e) {} }

  function elencoVoci(l, vuoto) {
    return l.length ? l.map(function (x) { return '<a class="obp-riga" href="' + esc(x.h) + '">' + esc(x.e) + (x.a ? ' <span style="color:#616161">· ' + esc(x.a) + "</span>" : "") + "</a>"; }).join("") : '<p class="obp-vuoto">' + vuoto + "</p>";
  }
  function pAssistente(el) {
    el.className += " obp-alto obp-largo";
    el.innerHTML = "<h2>" + t("Assistente", "Assistant") + "</h2><h3>" + t("Notifiche", "Notifications") + '</h3><div data-n><p class="obp-vuoto">' + t("Carico…", "Loading…") + "</p></div><h3>" + t("Fissati", "Pinned") + "</h3>" +
      elencoVoci(json("obo-menu-fissati", []) || [], t("Nessuna pagina fissata: nel menu a sinistra passa su una voce e tocca la puntina.", "Nothing pinned yet: hover an item in the left menu and click the pin.")) +
      "<h3>" + t("Recenti", "Recent") + "</h3>" + elencoVoci((json("obo-menu-recenti", []) || []).slice(0, 8), t("Ancora nessuna pagina aperta dal menu.", "No pages opened from the menu yet."));
    var box = el.querySelector("[data-n]");
    caricaNovita(function (l) {
      var v = viste(), nuove = l.filter(function (n) { return v.indexOf(n.id) < 0; });
      box.innerHTML = nuove.length ? nuove.slice(0, 3).map(function (n) { return schedaNovita(n, v); }).join("") + (nuove.length > 3 ? '<a data-tutte-n>' + t("Vedi tutte le " + nuove.length + " notifiche", "See all " + nuove.length + " notifications") + "</a>" : "") : '<p class="obp-vuoto">' + t("Sei in pari: nessuna novità da leggere.", "You're up to date.") + "</p>";
    });
    el.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-tutte-n]")) { var a = ancoraAperta; chiudi(); apri("notifiche", a); } });
  }

  var PASSI = [0.9, 1, 1.1, 1.2, 1.35, 1.5];
  /* testo e tema si applicano subito, senza ricaricare: il pannello resta aperto e non si perde quello che si stava scrivendo */
  function avvisa(chiave) { try { window.dispatchEvent(new StorageEvent("storage", { key: chiave, newValue: leggi(chiave) })); } catch (e) {} }
  function applicaTesto(z) { var st = document.documentElement.style; st.setProperty("--zoom", String(z)); st.setProperty("--obo-zoom", String(z)); avvisa("obo-zoom"); }
  function applicaTema(v) { var h = document.documentElement; h.dataset.theme = v; h.dataset.tema = v === "dark" ? "scuro" : "chiaro"; h.classList.toggle("dark", v === "dark"); avvisa("obo-tema"); }
  function pImpostazioni(el) {
    el.className += " obp-alto";
    var corpo = document.createElement("div"); el.appendChild(corpo);
    var tema = leggi("obo-tema"), z = Number(leggi("obo-zoom")) || 1, iz = PASSI.indexOf(z) < 0 ? 1 : PASSI.indexOf(z);
    function disegna() {
    corpo.innerHTML = "<h2>" + t("Impostazioni", "Settings") + "</h2><h3>" + t("Generale", "General") + '</h3>' +
      '<a class="obp-riga" href="' + radice + 'novita.html">' + t("Informazioni e novità delle app", "About and what's new") + '</a><a class="obp-riga" href="' + radice + 'privacy.html">Privacy</a><a class="obp-riga" href="' + radice + 'condizioni.html">' + t("Condizioni d'uso", "Terms of use") + "</a>" +
      "<h3>" + t("Altre impostazioni", "More settings") + "</h3><div>" + t("Aspetto", "Theme") + '</div><div class="obp-scelte" data-tema><button data-v="light" aria-pressed="' + (tema !== "dark") + '">' + t("Chiaro (come il CRM)", "Light") + '</button><button data-v="dark" aria-pressed="' + (tema === "dark") + '">' + t("Scuro", "Dark") + "</button></div>" +
      '<div style="margin-top:10px">' + t("Dimensione del testo", "Text size") + '</div><div class="obp-scelte" data-zoom><button data-v="-"' + (iz <= 0 ? " disabled" : "") + '>A−</button><button disabled>' + Math.round(PASSI[iz] * 100) + '%</button><button data-v="+"' + (iz >= PASSI.length - 1 ? " disabled" : "") + ">A+</button></div>" +
      '<div style="margin-top:10px">' + t("Lingua", "Language") + '</div><div class="obp-scelte" data-lingua><button data-v="it" aria-pressed="' + !en + '">Italiano</button><button data-v="en" aria-pressed="' + en + '">English</button></div>' +
      (conf.impostazioni ? '<a class="obp-riga" style="margin-top:10px" href="' + esc(conf.impostazioni) + '">' + t("Impostazioni personali", "Personal settings") + "</a>" : "");
    }
    disegna();
    corpo.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-v]"); if (!b) return;
      var g = b.parentNode, v = b.getAttribute("data-v");
      var gruppo = g.hasAttribute("data-tema") ? "data-tema" : g.hasAttribute("data-zoom") ? "data-zoom" : "data-lingua";
      if (gruppo === "data-lingua") {
        scrivi("obo-lingua", v); try { sessionStorage.setItem("obo-riapri", "impostazioni"); } catch (e0) {}
        location.reload(); return;
      }
      if (gruppo === "data-tema") { tema = v; scrivi("obo-tema", v); scrivi("obo-tema-crm", "1"); applicaTema(v); }
      else { iz = Math.max(0, Math.min(PASSI.length - 1, iz + (v === "+" ? 1 : -1))); scrivi("obo-zoom", String(PASSI[iz])); applicaTesto(PASSI[iz]); }
      disegna();
      var f = corpo.querySelector("[" + gruppo + '] button[data-v="' + v + '"]'); if (f && !f.disabled) f.focus({ preventScroll: true }); else el.focus({ preventScroll: true });
    });
  }

  function pAiuto(el) {
    el.className += " obp-menu";
    var v = [[t("Istruzioni e download", "Instructions and downloads"), radice + "appOBOtechHUB/download-cad"], [t("Guida di Progettazione LPS", "LPS design guide"), radice + "appOBOtechHUB/guida"],
      [t("Novità delle app", "What's new"), radice + "novita.html"], ["Privacy", radice + "privacy.html"], [t("Condizioni d'uso", "Terms of use"), radice + "condizioni.html"]];
    if (!haApp("appOBOtechHUB")) v = v.slice(2);
    el.innerHTML = '<div class="obp-tit">' + t("Aiuto", "Help") + "</div>" + v.map(function (x) { return '<a class="obp-voce" href="' + esc(x[1]) + '">' + IC.pagina + "<span>" + esc(x[0]) + "</span></a>"; }).join("");
  }

  function esci() {
    if (typeof conf.esci === "function") { conf.esci(); return; }
    // pulsante «Esci» che la pagina ha già (nascosto nella barra): fa l'uscita vera dell'app
    var tutti = document.querySelectorAll("button, a"), i, e;
    for (i = 0; i < tutti.length; i++) { e = tutti[i]; if (e.closest && e.closest(".obp")) continue; if (/^(esci|sign out|log ?out)$/i.test((e.textContent || e.title || "").trim()) || /^esci/i.test(e.title || "")) { e.click(); return; } }
    try { var via = []; for (i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^sb-.*-auth-token$/.test(k) || k === "obo-nome" || k === "obo-utente") via.push(k); } via.forEach(function (k2) { localStorage.removeItem(k2); }); } catch (e3) {}
    location.href = radice;
  }
  function pAccount(el) {
    var u = utente();
    el.innerHTML = '<div class="obp-conto" style="margin:0 28px 16px 0"><span>OBO Hub</span><a data-esci>' + t("Esci", "Sign out") + "</a></div>" +
      (u.nome || u.email ? '<div class="obp-chi"><div class="obp-tondo">' + esc(u.sigla) + "</div><div><b>" + esc(u.nome || u.email) + "</b><span>" + esc(u.email) + '</span><a href="' + esc(conf.profilo || radice + "appOBOtechHUB/profilo") + '">' + t("Vedi account", "View account") + '</a><br><a href="https://myaccount.microsoft.com/" target="_blank" rel="noopener" style="font-size:12px">' + t("Account Microsoft aziendale", "Microsoft work account") + " ↗</a></div></div>"
        : '<p class="obp-vuoto">' + t("Non hai fatto l'accesso.", "You are not signed in.") + '</p><a href="' + radice + '">' + t("Accedi a OBO Hub", "Sign in to OBO Hub") + "</a>");
    el.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-esci]")) { chiudi(); esci(); } });
  }

  /* ---------- suggerimenti al passaggio del mouse, come nel CRM: riquadro bianco con titolo e spiegazione ----------
     Vale per gli elementi con data-st (titolo) e data-sd (spiegazione) e per i riquadri delle app della pagina iniziale,
     dove la descrizione è tagliata a due righe: passando sopra si legge tutta. */
  var sugg = null, suggT = null, suggEl = null;
  function zoomPagina() { try { return Number(getComputedStyle(document.documentElement).zoom) || 1; } catch (e) { return 1; } }
  function nascondiSugg() { clearTimeout(suggT); suggEl = null; if (sugg) sugg.style.display = "none"; }
  function datiSugg(el) {
    if (el.hasAttribute("data-st")) return { t: el.getAttribute("data-st"), d: el.getAttribute("data-sd") || "" };
    var h = el.querySelector("h3"), p = el.querySelector("p");
    return h ? { t: h.textContent, d: p ? p.textContent : "" } : null;
  }
  function mostraSugg(el) {
    var d = datiSugg(el); if (!d || !d.t || aperto && el === ancoraAperta) return;
    stili();
    if (!sugg) { sugg = document.createElement("div"); sugg.className = "obp-sugg"; sugg.setAttribute("role", "tooltip"); document.body.appendChild(sugg); }
    sugg.innerHTML = "<b>" + esc(d.t) + "</b>" + (d.d ? "<span>" + esc(d.d) + "</span>" : "");
    sugg.style.display = "block"; sugg.style.left = "0px"; sugg.style.top = "0px";
    var z = zoomPagina(), r = el.getBoundingClientRect(), w = sugg.offsetWidth, h2 = sugg.offsetHeight, vw = window.innerWidth / z, vh = window.innerHeight / z;
    var x = Math.max(4, Math.min(r.left / z, vw - w - 4)), y = r.bottom / z + 4;
    if (y + h2 > vh - 4) y = Math.max(4, r.top / z - h2 - 4);
    sugg.style.left = Math.round(x) + "px"; sugg.style.top = Math.round(y) + "px";
  }
  function cercaSugg(t) { return t && t.closest ? t.closest("[data-st], #griglia .app") : null; }
  /* I suggerimenti scuri del browser (attributo title) diventano i nostri, uguali dappertutto:
     «Titolo: spiegazione» → titolo in grassetto e spiegazione sotto. */
  function titoloNostro(t) {
    var ct = t && t.closest ? t.closest("[title]") : null; if (!ct || !ct.getAttribute) return;
    var tt = (ct.getAttribute("title") || "").trim(), i = tt.indexOf(": ");
    ct.removeAttribute("title"); if (!tt) return;
    if (!ct.getAttribute("aria-label") && !(ct.textContent || "").trim()) ct.setAttribute("aria-label", tt);
    ct.setAttribute("data-st", i > 0 ? tt.slice(0, i) : tt);
    if (i > 0) ct.setAttribute("data-sd", tt.slice(i + 2)); else ct.removeAttribute("data-sd");
  }
  document.addEventListener("mouseover", function (e) {
    try { titoloNostro(e.target); } catch (e0) {}
    var el = cercaSugg(e.target); if (el === suggEl) return;
    nascondiSugg(); if (!el) return;
    suggEl = el; suggT = setTimeout(function () { if (suggEl === el) mostraSugg(el); }, 350);
  });
  document.addEventListener("mouseout", function (e) { var el = cercaSugg(e.target); if (el && !(e.relatedTarget && el.contains(e.relatedTarget))) nascondiSugg(); });
  ["mousedown", "keydown", "scroll", "touchstart"].forEach(function (n) { document.addEventListener(n, nascondiSugg, true); });

  window.oboPannelli = { apri: apri, chiudi: chiudi, utente: utente, nonLette: nonLette, configura: function (o) { for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) conf[k] = o[k]; } };
  try { document.dispatchEvent(new CustomEvent("obo-pannelli-pronti")); } catch (e) {}
  // Progettazione LPS non carica registro.js: l'avviso «database non raggiungibile» arriva da qui (avviso-rete.js si avvia una volta sola)
  try { if (!window.oboAvvisoRete && !document.querySelector('script[src*="avviso-rete.js"]')) { var ar = document.createElement("script"); ar.src = "/avviso-rete.js?v=" + Math.floor(Date.now() / 300000); document.head.appendChild(ar); } } catch (e) {}
  // dopo il cambio di lingua la pagina si ricarica: le impostazioni si riaprono da sole
  try { if (sessionStorage.getItem("obo-riapri") === "impostazioni") { sessionStorage.removeItem("obo-riapri"); setTimeout(function () { if (!aperto) apri("impostazioni", null); }, 600); } } catch (e) {}
})();
