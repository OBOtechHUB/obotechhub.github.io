/*
 * Avviso comune a tutte le app di OBO Hub: il sito si apre ma il database non risponde (Marco 23/12/2026: la protezione
 * di rete dell'ufficio, Cisco Umbrella, bloccava l'indirizzo di Supabase e le pagine restavano su «Caricamento…»).
 * Prova il collegamento all'apertura e, se fallisce due volte, spiega che cosa succede e che cosa dire all'IT.
 * Quando il database torna a rispondere l'avviso sparisce. Non manda nessun dato e non cerca altre strade: avvisa e basta.
 * Caricato da registro.js (app di questo sito) e da pannelli-crm.js (Progettazione LPS). ES5, nessuna dipendenza.
 */
(function () {
  if (window.oboAvvisoRete) return;
  var DB = "https://qzfosidvjsyivaibnadf.supabase.co", ID = "obo-avviso-rete", falliti = 0, timer = null;
  function T(it, eng) { try { return localStorage.getItem("obo-lingua") === "en" ? eng : it; } catch (e) { return it; } }
  // La stessa chiamata che fanno le app (stato della manutenzione, aperta a tutti, nessun dato). Conta solo una risposta leggibile:
  // la pagina di blocco di Umbrella risponde al posto del database, ma senza il permesso CORS, e il browser la scarta.
  var CHIAVE = "sb_publishable_4ZA8X-l1eNBTfhLahViHdg_Ih3aO38L";
  var CHIAMATA = { method: "POST", mode: "cors", headers: { apikey: CHIAVE, "Content-Type": "application/json" }, body: "{}" };
  function prova(indirizzo, opz) {
    return new Promise(function (ok) {
      var fine = false, t = setTimeout(function () { esito(false); }, 12000);
      function esito(v) { if (!fine) { fine = true; clearTimeout(t); ok(v); } }
      try { fetch(indirizzo, opz).then(function () { esito(true); }, function () { esito(false); }); } catch (e) { esito(false); }
    });
  }
  function togli() { var v = document.getElementById(ID); if (v) v.parentNode.removeChild(v); }
  function mostra(senzaInternet) {
    if (!document.body) return;
    togli();
    var f = document.createElement("div"), t = document.createElement("div"), b = document.createElement("button"), s = document.createElement("strong"), p = document.createElement("span");
    f.id = ID; f.setAttribute("role", "alert");
    f.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:2147483000;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:12px 16px;background:#282A31;color:#fff;border-top:3px solid #F39B00;font:14px/1.45 'Segoe UI',system-ui,sans-serif;text-align:left";
    t.style.cssText = "flex:1 1 260px;min-width:0;overflow-wrap:anywhere";
    s.style.cssText = "display:block;color:#fff";
    if (senzaInternet) {
      s.textContent = T("Manca il collegamento a internet", "No internet connection");
      p.textContent = T("Controlla la rete: i dati salvati non sono persi.", "Check your network: saved data is not lost.");
    } else {
      s.textContent = T("Il database di OBO Hub non si raggiunge", "The OBO Hub database cannot be reached");
      p.textContent = T("Il sito funziona, ma questa rete non lascia passare il collegamento ai dati, oppure il servizio è fermo. I dati salvati non sono persi. Se succede in ufficio, chiedi all'IT di verificare questo indirizzo: ", "The site works, but this network does not allow the connection to the data, or the service is down. Saved data is not lost. If you are in the office, ask IT to check this address: ") + DB.slice(8);
    }
    b.type = "button"; b.textContent = T("Riprova", "Try again");
    b.style.cssText = "flex:none;height:32px;padding:0 16px;border:0;border-radius:4px;background:#F39B00;color:#282A31;font:600 14px 'Segoe UI',system-ui,sans-serif;cursor:pointer";
    b.onclick = function () { location.reload(); };
    t.appendChild(s); t.appendChild(p); f.appendChild(t); f.appendChild(b); document.body.appendChild(f);
  }
  function controlla() {
    clearTimeout(timer);
    return prova(DB + "/rest/v1/rpc/stato_manutenzione", CHIAMATA).then(function (ok) {
      if (ok) { falliti = 0; togli(); return true; }
      falliti++;
      if (falliti < 2) { timer = setTimeout(controlla, 2000); return false; }
      return prova("/favicon-32.png?rete=" + Date.now(), { cache: "no-store" }).then(function (sito) { mostra(!sito); timer = setTimeout(controlla, 60000); return false; });
    });
  }
  window.oboAvvisoRete = { controlla: controlla };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", controlla); else controlla();
})();
