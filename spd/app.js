/*
 * Conversione SPD in OBO Hub (ripresa il 06/12/2026 su richiesta di Marco).
 * - SPD OBO: catalogo di Progettazione LPS (../appOBOtechHUB/dati/obo-prodotti.json, dati tecnici di obo-bettermann.com).
 * - SPD di altre marche: tabella condivisa «Conversione SPD – SPD di altre marche» (Claude Sheets), copiata nell'app a mano quando Marco lo chiede (niente aggiornamento automatico, Marco 06/12/2026)
 *   in dati/altre-marche.json da strumenti/spd/tabella.mjs. Qui si legge soltanto: i dati si cambiano nella tabella.
 * L'equivalente OBO nasce dal confronto dei valori tecnici (confronto.js); quello confermato da una persona viene prima.
 */
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { CONFIG } from "../config.js";
import { TIPI, POLI, APPLICAZIONI, spdObo, proposte, chiaveCodice, numero, comeAlternativa } from "./confronto.js";
import { COSA, PUNTI, LPS, LPL, SEGNALI, IMPIANTO_INIZIALE, criteriImpianto } from "./impianto.js";

const TABELLA = "https://claude.ai/artifact/UnGw3MgDUeQM7u6STJVqvM";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const leggi = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const scrivi = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

// ---------- lingua, tema e testo condivisi con le altre app ----------
const en = () => leggi("obo-lingua") === "en";
const T = (it, eng) => (en() ? eng : it);
const PASSI_ZOOM = [0.85, 0.9, 1, 1.1, 1.2, 1.3, 1.45];
const zoom = () => { const v = Number(leggi("obo-zoom")); return PASSI_ZOOM.includes(v) ? v : 1; };
const applicaZoom = () => document.documentElement.style.setProperty("--zoom", String(zoom()));
const applicaTema = () => { const t = leggi("obo-tema"); document.documentElement.dataset.theme = (t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches)) ? "dark" : "light"; };
function testiFissi() {
  document.documentElement.lang = en() ? "en" : "it";
  document.querySelectorAll("[data-t]").forEach((el) => { const [i, e] = el.dataset.t.split("|"); el.textContent = en() ? e : i; });
  $("aspetto").title = T("Aspetto", "Display"); $("aspetto").setAttribute("aria-label", $("aspetto").title);
  pannelloAspetto();
}
function pannelloAspetto() {
  const p = $("pannelloAspetto"), t = leggi("obo-tema") || "auto", l = en() ? "en" : "it", z = Math.round(zoom() * 100);
  const seg = (voci, att) => `<span class="seg">${voci.map(([k, x]) => `<button type="button" data-k="${k}" aria-pressed="${k === att}">${x}</button>`).join("")}</span>`;
  p.innerHTML = `<div class="riga"><span>${T("Lingua", "Language")}</span>${seg([["it", "IT"], ["en", "EN"]], l)}</div>
    <div class="riga"><span>${T("Tema", "Theme")}</span>${seg([["auto", "Auto"], ["light", T("Chiaro", "Light")], ["dark", T("Scuro", "Dark")]], t)}</div>
    <div class="riga"><span>${T("Testo", "Text")}</span><span class="seg"><button type="button" data-z="-1">A−</button><span class="zv">${z}%</span><button type="button" data-z="1">A+</button></span></div>`;
}
$("aspetto").onclick = (e) => { e.stopPropagation(); $("pannelloAspetto").hidden = !$("pannelloAspetto").hidden; };
$("pannelloAspetto").onclick = (e) => {
  e.stopPropagation(); const x = e.target.closest("button"); if (!x) return;
  const k = x.dataset.k;
  if (k === "it" || k === "en") scrivi("obo-lingua", k === "en" ? "en" : null);
  else if (k) { scrivi("obo-tema", k === "auto" ? null : k); applicaTema(); }
  else if (x.dataset.z) { const i = PASSI_ZOOM.indexOf(zoom()); const z = PASSI_ZOOM[Math.min(PASSI_ZOOM.length - 1, Math.max(0, i + Number(x.dataset.z)))]; scrivi("obo-zoom", z === 1 ? null : String(z)); applicaZoom(); }
  testiFissi(); disegna();
};
document.addEventListener("click", () => { $("pannelloAspetto").hidden = true; });
addEventListener("storage", (e) => { if (["obo-lingua", "obo-tema", "obo-zoom"].includes(e.key)) { applicaTema(); applicaZoom(); testiFissi(); disegna(); } });
testiFissi();

// ---------- dati ----------
let OBO = [], ALTRI = [], vista = "converti", codiciTesto = "", filtroMarca = "", filtroTesto = "";
const imp = { ...IMPIANTO_INIZIALE };
const ricerca = { applicazione: "ac", tipo: "", poli: "", uc: "", up_kv: "", iimp_polo: "", in_ka: "", imax_ka: "", segnalazione: "", sistema: "" };
const nomeApp = (k) => { const n = (APPLICAZIONI.find(([x]) => x === k) || [k, k])[1]; return en() ? ({ "Rete AC": "AC mains", Fotovoltaico: "Photovoltaic", DC: "DC", "Dati / segnali": "Data / signals" }[n] || n) : n; };
const fmt = (n, u) => (n === null || n === undefined || n === "" ? "" : `${String(n).replace(".", en() ? "." : ",")} ${u}`);
function riassunto(a) {
  return [nomeApp(a.applicazione), a.tipo && `${T("tipo", "type")} ${a.tipo}`, a.poli && `${a.poli} ${T("poli", "poles")}`, a.sistema, a.uc && `Uc ${fmt(a.uc, "V")}`, a.iimp_polo && `Iimp ${vista === "impianto" ? "≥ " : ""}${fmt(a.iimp_polo, "kA")}`, a.in_ka && `In ${vista === "impianto" ? "≥ " : ""}${fmt(a.in_ka, "kA")}`, a.imax_ka && `Imax ${fmt(a.imax_ka, "kA")}`, a.up_kv && `Up ${vista === "impianto" ? "≤ " : ""}${fmt(a.up_kv, "kV")}`, a.segnalazione === true && T("segnalazione a distanza", "remote signalling")].filter(Boolean).join(" · ");
}
// fonte: link alla scheda; se non è il sito del produttore l'app lo dice (Marco 06/12/2026: solo siti ufficiali)
const fonteDi = (a) => (a.fonte ? ` · <a href="${esc(a.fonte)}" target="_blank" rel="noopener">${T("scheda", "datasheet")}</a>` : "") + (a.ufficiale ? (a.verificato_il ? ` · ${T("verificato sul sito ufficiale il", "checked on the official site on")} ${esc(a.verificato_il.split("-").reverse().join("/"))}` : "") : ` · <span class="esito simile">${T("dati da verificare sul sito ufficiale", "data to be checked on the official site")}</span>`);
const codice = (c, pagina) => (window.oboCodice ? window.oboCodice.html(c, { pagina }) : `<b>${esc(c)}</b>`);

// ---------- viste ----------
function cartaProposta(r, i) {
  const o = r.obo;
  const etichetta = r.confermato ? `<span class="esito conf">${T("Confermato da una persona", "Confirmed by a person")}</span>` : r.esito === "equivalente" ? `<span class="esito">${T("Equivalente", "Equivalent")} · ${r.punteggio}%</span>` : `<span class="esito simile">${T("Simile, da verificare", "Similar, to check")} · ${r.punteggio}%</span>`;
  return `<div class="proposta ${i === 0 ? "prima" : ""}">
    <div class="testa">${o.foto && /^https:\/\//.test(o.foto) ? `<img src="${esc(o.foto)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}<div>${codice(o.codice, o.url)}<b>${esc(o.nome)}</b></div></div>
    <div>${etichetta}</div>
    <ul class="voci">${r.voci.map((v) => `<li class="${v.stato}"><strong>${esc(v.nome)}</strong> ${esc(v.testo)}</li>`).join("")}</ul>
    ${o.scheda && /^https:\/\//.test(o.scheda) ? `<div class="azioni-r"><a class="btn" href="${esc(o.scheda)}" target="_blank" rel="noopener">${T("Scheda tecnica OBO", "OBO datasheet")}</a></div>` : ""}
  </div>`;
}
function elencoProposte(a, lista = OBO, n = 3) {
  const p = proposte(a, lista, n);
  if (!p.length) return `<p class="msg">${T("Nessuno SPD OBO compatibile con questi dati: controlla tipo, poli e Uc, oppure chiedi all'ufficio tecnico.", "No compatible OBO SPD for these data: check type, poles and Uc, or ask the technical office.")}</p>`;
  return `<div class="proposte">${p.map((r, i) => cartaProposta(r, i)).join("")}</div>`;
}
// alternative di altre marche concorrenti (stessi dati della tabella, sempre da controllare)
function cartaAlternativa(r) {
  const o = r.obo;
  return `<div class="proposta">
    <div><span class="marca">${esc(o.marca)}</span> <b>${esc(o.codice)}</b>${o.nome && o.nome !== o.codice ? `<br><span>${esc(o.nome)}</span>` : ""}</div>
    <div><span class="esito simile">${T("Da controllare", "To be checked")} · ${r.punteggio}%</span></div>
    <ul class="voci">${r.voci.map((v) => `<li class="${v.stato}"><strong>${esc(v.nome)}</strong> ${esc(v.testo)}</li>`).join("")}</ul>
    ${o.fonte && /^https:\/\//.test(o.fonte) ? `<div class="azioni-r"><a class="btn" href="${esc(o.fonte)}" target="_blank" rel="noopener">${T("Scheda", "Datasheet")} ${esc(o.marca)}</a></div>` : ""}
  </div>`;
}
function elencoAlternative(a) {
  const altre = ALTRI.filter((x) => x.marca !== a.marca).map(comeAlternativa);
  const p = proposte({ ...a, codice_obo: "" }, altre, 4);
  if (!p.length) return "";
  return `<h2 style="margin-top:16px">${T("Alternative di altre marche (da controllare)", "Alternatives from other brands (to be checked)")}</h2><div class="proposte">${p.map(cartaAlternativa).join("")}</div>`;
}
function trova(c) {
  const k = chiaveCodice(c);
  if (!k) return { esatti: [], simili: [] };
  const esatti = ALTRI.filter((x) => chiaveCodice(x.codice) === k);
  const simili = esatti.length ? [] : ALTRI.filter((x) => chiaveCodice(`${x.codice}${x.nome}`).includes(k) || (k.length >= 4 && k.includes(chiaveCodice(x.codice)))).slice(0, 6);
  return { esatti, simili };
}
const codiciDa = (testo) => [...new Set(testo.split(/[\n;,\t]+/).map((x) => x.trim()).filter(Boolean))].slice(0, 50);

function vistaConverti() {
  const codici = codiciDa(codiciTesto);
  let html = `<div class="blocco"><label class="campo"><span>${T("Codici di altre marche", "Other brands' codes")} <small>${T("uno per riga (o separati da virgola); puoi incollare una colonna da Excel", "one per line (or comma separated); you can paste a column from Excel")}</small></span>
    <textarea id="codiciIn" placeholder="${T("es. 952300", "e.g. 952300")}">${esc(codiciTesto)}</textarea></label>
    <p class="msg">${T(`Nella tabella ci sono ${ALTRI.length} SPD di altre marche; nel catalogo ${OBO.length} articoli SPD OBO.`, `The table has ${ALTRI.length} other brands' SPDs; the catalogue has ${OBO.length} OBO SPD items.`)}</p></div>`;
  if (!codici.length) return html;
  const righe = [];
  for (const c of codici) {
    const { esatti, simili } = trova(c);
    if (!esatti.length) {
      righe.push([c, "", "", T("non nella tabella", "not in the table")]);
      html += `<section class="blocco risultato"><header><h3>${esc(c)}</h3><span class="dati">${T("Non è ancora nella tabella degli SPD di altre marche.", "Not yet in the table of other brands' SPDs.")}</span></header>
        ${simili.length ? `<p class="msg">${T("Forse cercavi:", "Did you mean:")} ${simili.map((s) => `<button class="btn" data-azione="usa" data-codice="${esc(s.codice)}">${esc(s.marca)} ${esc(s.codice)}</button>`).join(" ")}</p>` : ""}
        <p class="msg">${T("Aggiungilo nella", "Add it to the")} <a href="${TABELLA}" target="_blank" rel="noopener">${T("tabella condivisa", "shared table")}</a> ${T("(l'app si aggiorna quando i dati vengono riportati dalla tabella), oppure cerca subito l'equivalente con", "(the app is updated when the table data is brought in), or find the equivalent now with")} <button class="btn" data-azione="dati">${T("Cerca per dati tecnici", "Search by technical data")}</button></p></section>`;
      continue;
    }
    for (const a of esatti) {
      const p = proposte(a, OBO);
      righe.push([a.codice, a.marca, p[0] ? p[0].obo.codice : "", p[0] ? `${p[0].obo.nome} (${p[0].confermato ? T("confermato", "confirmed") : `${p[0].esito} ${p[0].punteggio}%`})` : T("nessun equivalente", "no equivalent")]);
      html += `<section class="blocco risultato"><header><span class="marca">${esc(a.marca)}</span><h3>${esc(a.codice)}</h3>${a.nome ? `<span>${esc(a.nome)}</span>` : ""}</header>
        <p class="dati">${esc(riassunto(a))}${fonteDi(a)}${a.verificato_da && a.codice_obo ? ` · ${T("equivalente confermato da", "equivalent confirmed by")} ${esc(a.verificato_da)}` : ""}${a.note ? ` · ${esc(a.note)}` : ""}</p>
        ${elencoProposte(a)}${elencoAlternative(a)}</section>`;
    }
  }
  if (codici.length > 1) html += `<div class="blocco"><h2>${T("Riepilogo", "Summary")}</h2><div class="scorri"><table class="elenco"><thead><tr><th>${T("Codice", "Code")}</th><th>${T("Marca", "Brand")}</th><th>${T("Codice OBO", "OBO code")}</th><th>${T("Prodotto OBO", "OBO product")}</th></tr></thead><tbody>${righe.map((r) => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${r[2] ? codice(r[2]) : ""}</td><td>${esc(r[3])}</td></tr>`).join("")}</tbody></table></div>
    <p><button class="btn" data-azione="copia">${T("Copia il riepilogo (per Excel)", "Copy the summary (for Excel)")}</button> <span id="copiato" class="msg"></span></p></div>`;
  RIEPILOGO = righe;
  return html;
}
let RIEPILOGO = [];

function vistaDati() {
  const r = ricerca;
  const sel = (campo, valori, nomi, vuoto) => `<select data-campo="${campo}">${vuoto !== undefined ? `<option value="">${esc(vuoto)}</option>` : ""}${valori.map((v, i) => `<option value="${esc(v)}" ${String(r[campo]) === String(v) ? "selected" : ""}>${esc(nomi ? nomi[i] : v)}</option>`).join("")}</select>`;
  const num = (campo, nome, unita) => `<label class="campo"><span>${nome} <small>${unita}</small></span><input inputmode="decimal" data-campo="${campo}" value="${esc(r[campo])}"></label>`;
  const a = { ...r, uc: numero(r.uc), up_kv: numero(r.up_kv), iimp_polo: numero(r.iimp_polo), in_ka: numero(r.in_ka), imax_ka: numero(r.imax_ka), segnalazione: r.segnalazione === "si" ? true : r.segnalazione === "no" ? false : null };
  return `<div class="blocco"><h2>${T("Dati dello SPD da sostituire", "Data of the SPD to replace")}</h2>
    <p class="msg">${T("Copia i valori dalla scheda tecnica: l'equivalente OBO si aggiorna mentre scrivi. Niente viene salvato: per tenerlo, aggiungi lo SPD alla", "Copy the values from the datasheet: the OBO equivalent updates as you type. Nothing is saved: to keep it, add the SPD to the")} <a href="${TABELLA}" target="_blank" rel="noopener">${T("tabella condivisa", "shared table")}</a>.</p>
    <form id="modulo" class="modulo" autocomplete="off" onsubmit="return false">
      <label class="campo"><span>${T("Dove si usa", "Application")}</span>${sel("applicazione", APPLICAZIONI.map(([k]) => k), APPLICAZIONI.map(([k]) => nomeApp(k)))}</label>
      <label class="campo"><span>${T("Tipo (EN 61643-11)", "Type (EN 61643-11)")}</span>${sel("tipo", TIPI, null, T("non so", "unknown"))}</label>
      <label class="campo"><span>${T("Poli", "Poles")}</span>${sel("poli", POLI, null, T("non so", "unknown"))}</label>
      <label class="campo"><span>${T("Sistema", "System")}</span>${sel("sistema", ["TN-C", "TN-S", "TN-C-S", "TT", "IT"], null, T("qualsiasi", "any"))}</label>
      ${num("uc", "Uc", r.applicazione === "pv" || r.applicazione === "dc" ? "V DC" : "V AC")}
      ${num("up_kv", "Up", "kV")}
      ${num("iimp_polo", "Iimp", T("kA per polo, 10/350", "kA per pole, 10/350"))}
      ${num("in_ka", "In", T("kA per polo, 8/20", "kA per pole, 8/20"))}
      ${num("imax_ka", "Imax", T("kA per polo, 8/20", "kA per pole, 8/20"))}
      <label class="campo"><span>${T("Segnalazione a distanza", "Remote signalling")}</span>${sel("segnalazione", ["si", "no"], [T("sì", "yes"), "no"], T("non so", "unknown"))}</label>
    </form></div>
    <div class="blocco" id="anteprima"><h2>${T("Equivalente OBO", "OBO equivalent")}</h2>${!a.tipo && !a.uc && !a.poli ? `<p class="msg">${T("Indica almeno tipo, poli e Uc.", "Enter at least type, poles and Uc.")}</p>` : elencoProposte(a)}</div>`;
}

// ---------- scegli per impianto: dai dati dell'impianto ai criteri, poi le stesse proposte ----------
function vistaImpianto() {
  const i = imp;
  const sel = (campo, voci) => `<select data-imp="${campo}">${voci.map((v) => `<option value="${esc(v[0])}" ${String(i[campo]) === String(v[0]) ? "selected" : ""}>${esc(en() && v[2] ? v[2] : v[1])}</option>`).join("")}</select>`;
  const campo = (nome, html, aiuto) => `<label class="campo"><span>${nome}${aiuto ? ` <small>${aiuto}</small>` : ""}</span>${html}</label>`;
  const rete = i.cosa === "ac3" || i.cosa === "ac1" || i.cosa === "ev";
  const tri = i.cosa === "ac3" || (i.cosa === "ev" && i.fasi === "3");
  const sistemi = (tri ? ["TN-C", "TN-S", "TT"] : ["TN-S", "TT"]).map((x) => [x, x]);
  let campi = campo(T("Che cosa proteggi", "What you protect"), sel("cosa", COSA));
  if (i.cosa === "ev") campi += campo(T("Alimentazione", "Supply"), sel("fasi", [["3", "Trifase", "Three-phase"], ["1", "Monofase", "Single-phase"]]));
  if (rete) campi += campo(T("Sistema", "System"), sel("sistema", sistemi));
  if (i.cosa === "pv") campi += campo(T("Tensione a vuoto massima", "Maximum open-circuit voltage"), `<input inputmode="decimal" data-imp="voc" value="${esc(i.voc)}">`, "V DC");
  if (i.cosa === "dati") campi += campo(T("Tensione del segnale", "Signal voltage"), sel("segnale", SEGNALI));
  if (i.cosa !== "pv") campi += campo(T("Dove va lo SPD", "Where the SPD goes"), sel("punto", PUNTI));
  campi += campo(T("Fulmine", "Lightning"), sel("lps", LPS));
  if (i.cosa === "pv" && i.lps === "si") campi += campo(T("Distanza di sicurezza dall'LPS", "Separation distance from the LPS"), sel("distanza", [["no", "Non rispettata", "Not kept"], ["si", "Rispettata", "Kept"]]));
  if (rete && i.lps === "si" && i.punto === "ingresso") campi += campo(T("Livello di protezione (LPL)", "Lightning protection level (LPL)"), sel("lpl", LPL), T("dalla relazione LPS", "from the LPS report"));
  campi += campo(T("Segnalazione a distanza", "Remote signalling"), sel("segnalazione", [["", T("indifferente", "any")], ["si", T("sì", "yes")], ["no", "no"]]));
  const r = criteriImpianto(i), c = r.criteri;
  let lista = r.ucMin == null ? OBO : OBO.filter((o) => o.uc != null && o.uc >= r.ucMin && o.uc <= r.ucMax);
  // linee dati: se ci sono articoli con la tensione nel nome (PDP-2-24…) si propongono quelli
  if (r.tensioneNome) { const re = new RegExp(`(^|[^0-9.,])${r.tensioneNome}([^0-9]|$)`), n = lista.filter((o) => re.test(o.nome)); if (proposte(c, n).length) lista = n; }
  let senzaTipo = false, risultato = proposte(c, lista, 6).length ? elencoProposte(c, lista, 6) : "";
  if (!risultato && c.applicazione === "dati") { senzaTipo = proposte({ ...c, tipo: "" }, lista, 6).length > 0; if (senzaTipo) risultato = elencoProposte({ ...c, tipo: "" }, lista, 6); }
  if (!risultato) risultato = elencoProposte(c, lista, 6);
  const criteri = [riassunto(c), ...r.riassunto.map((x) => (en() ? x.en : x.it))].filter(Boolean).join(" · ");
  return `<div class="blocco"><h2>${T("Il tuo impianto", "Your installation")}</h2>
    <p class="msg">${T("Rispondi alle domande: l'app ricava tipo, poli e valori dello SPD e propone gli articoli OBO adatti.", "Answer the questions: the app works out SPD type, poles and values and proposes suitable OBO items.")}</p>
    <form id="moduloImp" class="modulo" autocomplete="off" onsubmit="return false">${campi}</form></div>
    <div class="blocco"><h2>${T("Che cosa serve", "What is needed")}</h2><p><b>${esc(criteri)}</b></p>
    ${r.note.length ? `<ul class="voci">${r.note.map((x) => `<li class="info">${esc(en() ? x.en : x.it)}</li>`).join("")}</ul>` : ""}</div>
    <div class="blocco"><h2>${T("SPD OBO adatti", "Suitable OBO SPDs")}</h2>${senzaTipo ? `<p class="avviso">${T("Nessuno del tipo richiesto con questa tensione: ecco quelli con la tensione giusta, controlla il tipo sulla scheda.", "None of the required type at this voltage: here are those with the right voltage, check the type on the datasheet.")}</p>` : ""}${risultato}</div>`;
}

function vistaElenco() {
  const k = chiaveCodice(filtroTesto);
  const marche = [...new Set(ALTRI.map((x) => x.marca))].sort((a, b) => a.localeCompare(b));
  const l = ALTRI.filter((x) => (!filtroMarca || x.marca === filtroMarca) && (!k || chiaveCodice(`${x.codice}${x.nome}`).includes(k)));
  return `<div class="blocco"><div class="filtri">
      <label class="campo" style="width:200px"><span>${T("Marca", "Brand")}</span><select id="filtroMarca"><option value="">${T("Tutte", "All")} (${ALTRI.length})</option>${marche.map((m) => `<option ${m === filtroMarca ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>
      <label class="campo" style="flex:1;min-width:200px"><span>${T("Cerca", "Search")}</span><input id="filtroTesto" type="search" placeholder="${T("codice o nome", "code or name")}" value="${esc(filtroTesto)}"></label>
      <a class="btn" href="${TABELLA}" target="_blank" rel="noopener">${T("Apri la tabella condivisa", "Open the shared table")}</a></div>
    ${l.length ? `<div class="scorri"><table class="elenco"><thead><tr><th>${T("Marca", "Brand")}</th><th>${T("Codice", "Code")}</th><th class="lungo">${T("Dati", "Data")}</th><th>${T("Equivalente OBO", "OBO equivalent")}</th></tr></thead><tbody>
      ${l.slice(0, 500).map((a) => { const p = proposte(a, OBO, 1)[0]; return `<tr><td>${esc(a.marca)}</td><td><button class="btn" data-azione="apri" data-codice="${esc(a.codice)}" title="${T("Converti", "Convert")}">${esc(a.codice)}</button>${a.nome ? `<br><small>${esc(a.nome)}</small>` : ""}</td><td class="lungo"><small>${esc(riassunto(a))}${fonteDi(a)}</small></td>
        <td>${p ? `${codice(p.obo.codice, p.obo.url)}<br>${esc(p.obo.nome)}<br><small>${p.confermato ? T("confermato", "confirmed") : `${p.esito} ${p.punteggio}%`}</small>` : `<small>${T("nessuno", "none")}</small>`}</td></tr>`; }).join("")}
    </tbody></table></div>${l.length > 500 ? `<p class="msg">${T("Mostrati i primi 500: restringi con la ricerca.", "First 500 shown: narrow with the search.")}</p>` : ""}` : `<p class="msg">${T("Nessuno SPD in questo elenco.", "No SPD in this list.")}</p>`}</div>`;
}

// ---------- disegno ed eventi ----------
function disegna() {
  if ($("app").hidden) return;
  document.querySelectorAll("[data-vista]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.vista === vista)));
  $("vista").innerHTML = vista === "converti" ? vistaConverti() : vista === "impianto" ? vistaImpianto() : vista === "dati" ? vistaDati() : vistaElenco();
  $("piedeNota").innerHTML = `${T("Gli SPD delle altre marche stanno nella", "Other brands' SPDs are kept in the")} <a href="${TABELLA}" target="_blank" rel="noopener">${T("tabella condivisa «Conversione SPD – SPD di altre marche»", "shared table «Conversione SPD – SPD di altre marche»")}</a>${T(": i dati sono da controllare e vengono riportati nell'app a mano. Gli SPD OBO vengono dal catalogo di Progettazione LPS. La proposta confronta i valori tecnici: verifica sempre la scheda prima di ordinare.", ": the data are to be checked and are brought into the app by hand. OBO SPDs come from the LPS Design catalogue. The proposal compares technical values: always check the datasheet before ordering.")}`;
  try { window.OBORegistro?.uso(vista); } catch {}
}
document.querySelectorAll("[data-vista]").forEach((b) => { b.onclick = () => { vista = b.dataset.vista; disegna(); }; });
$("vista").addEventListener("input", (e) => {
  const t = e.target;
  if (t.id === "codiciIn") { codiciTesto = t.value; const pos = t.selectionStart; disegna(); const n = $("codiciIn"); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch {} } return; }
  if (t.id === "filtroTesto") { filtroTesto = t.value; disegna(); const n = $("filtroTesto"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } return; }
  if (t.dataset.campo && t.closest("#modulo")) { ricerca[t.dataset.campo] = t.value; const tmp = document.createElement("div"); tmp.innerHTML = vistaDati(); $("anteprima").innerHTML = tmp.querySelector("#anteprima").innerHTML; }
});
$("vista").addEventListener("change", (e) => {
  if (e.target.id === "filtroMarca") { filtroMarca = e.target.value; disegna(); }
  else if (e.target.dataset.imp) { imp[e.target.dataset.imp] = e.target.value; disegna(); }
  else if (e.target.dataset.campo === "applicazione") { ricerca.applicazione = e.target.value; disegna(); }
});
$("vista").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-azione]"); if (!b) return;
  const az = b.dataset.azione;
  if (az === "usa" || az === "apri") { codiciTesto = b.dataset.codice; vista = "converti"; disegna(); scrollTo(0, 0); }
  else if (az === "dati") { vista = "dati"; disegna(); }
  else if (az === "copia") {
    const tsv = [[T("Codice", "Code"), T("Marca", "Brand"), T("Codice OBO", "OBO code"), T("Prodotto OBO", "OBO product")], ...RIEPILOGO].map((r) => r.join("\t")).join("\n");
    try { await navigator.clipboard.writeText(tsv); $("copiato").textContent = T("Copiato: incollalo in Excel.", "Copied: paste it into Excel."); } catch { $("copiato").textContent = T("Copia non riuscita.", "Copy failed."); }
  }
});

// ---------- accesso con la sessione di OBO Hub (utenti e visitatori) ----------
const supabase = createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true } });
function fuori(msg) { $("cancelloMsg").textContent = msg; $("cancelloBtn").hidden = false; }
async function caricaDati() {
  const [o, a] = await Promise.allSettled([
    fetch("../appOBOtechHUB/dati/obo-prodotti.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)),
    fetch("./dati/altre-marche.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)),
  ]);
  OBO = o.status === "fulfilled" && o.value ? spdObo(o.value) : [];
  ALTRI = a.status === "fulfilled" && a.value ? a.value.spd || [] : [];
}
(async () => {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      let vis = null; try { vis = JSON.parse(leggi("obo-visitatore") || "null"); } catch {}
      if (!vis?.token) return fuori(T("Entra da OBO Hub per usare la Conversione SPD.", "Sign in from OBO Hub to use SPD conversion."));
    } else {
      // entrano l'amministratore e chi ha la sezione «app_spd» (Amministrazione → Utenti → Cambia sezioni)
      const [{ data: aal }, { data: profilo }] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.from("accessi_profili").select("ruolo, sezioni").eq("utente", session.user.id).maybeSingle(),
      ]);
      if (aal?.nextLevel === "aal2" && aal?.currentLevel !== "aal2") return fuori(T("Completa l'accesso con Authenticator da OBO Hub.", "Complete the Authenticator sign-in from OBO Hub."));
      if (!profilo || (profilo.ruolo !== "admin" && !(profilo.sezioni || []).some((s) => s === "app_spd" || s === "tutte"))) return fuori(T("Non hai accesso a questa app: chiedila da OBO Hub o all'amministratore.", "You don't have access to this app: request it from OBO Hub or ask the administrator."));
    }
    await caricaDati();
    $("cancello").hidden = true; $("app").hidden = false;
    const c = new URLSearchParams(location.search).get("codice");
    if (c) codiciTesto = c;
    disegna();
  } catch { fuori(T("Accesso non riuscito: riprova da OBO Hub.", "Sign-in failed: try again from OBO Hub.")); }
})();
