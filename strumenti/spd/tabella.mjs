#!/usr/bin/env node
/*
 * Conversione SPD: dalla tabella condivisa «Conversione SPD – SPD di altre marche» (Claude Sheets,
 * https://claude.ai/artifact/UnGw3MgDUeQM7u6STJVqvM, foglio «SPD altre marche») a spd/dati/altre-marche.json.
 *   node strumenti/spd/tabella.mjs importa-json <lettura.json> [--prova]
 * <lettura.json> = { "SPD altre marche": <risposta di readCells> }. Con --prova mostra solo le differenze.
 * Controlla che i codici OBO confermati esistano nel catalogo (prodotti/dati/prodotti.json).
 * Fonte ufficiale (Marco 06/12/2026): i dati delle altre marche vanno presi dal sito del produttore; una fonte su un altro sito
 * (distributori, raccolte di schede) resta ma la riga esce con ufficiale=false e l'app scrive «da verificare sul sito ufficiale».
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RADICE = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const USCITA = join(RADICE, "spd", "dati", "altre-marche.json");
const FOGLIO = "SPD altre marche";
const APPLICAZIONI = { "rete ac": "ac", ac: "ac", fotovoltaico: "pv", pv: "pv", dc: "dc", "dati / segnali": "dati", dati: "dati" };
const COLONNE = ["marca", "codice", "applicazione", "tipo", "poli", "uc", "up_kv", "iimp_polo", "iimp_tot", "in_ka", "imax_ka", "segnalazione", "sistema", "codice_obo", "verificato_da", "nome", "fonte", "note", "verificato_il"];
/** siti ufficiali dei produttori (anche sottodomini): solo da qui si prendono i dati delle altre marche */
export const SITI_UFFICIALI = { DEHN: ["dehn-international.com", "dehn.it", "dehn.de", "dehn.com"], LOVATO: ["lovatoelectric.com"], ZOTUP: ["zotup.com", "zotup.it"] };
export function fonteUfficiale(marca, url) {
  let host = ""; try { host = new URL(url).hostname.toLowerCase(); } catch { return false; }
  const siti = SITI_UFFICIALI[String(marca).toUpperCase().split(/\s/)[0]] ?? Object.values(SITI_UFFICIALI).flat();
  return siti.some((d) => host === d || host.endsWith("." + d));
}
const INTESTAZIONI = ["marca", "codice", "applicazione", "tipo", "poli", "uc", "up", "iimp per polo", "iimp totale", "in per polo", "imax", "segnalazione", "sistema", "codice obo", "verificato", "nome", "fonte", "note"];

/** valore di una cella come lo dà readCells: testo senza l'apostrofo iniziale, numeri, formule col loro valore */
function cella(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "object") { if ("value" in v) return cella(v.value); if ("number" in v) return v.number; if ("markdown" in v) return String(v.markdown); if ("date" in v) return String(v.date); if ("dateTime" in v) return String(v.dateTime); return null; }
  if (typeof v === "string") { const s = v.replace(/^'/, "").trim(); return s === "" ? null : s; }
  return v;
}
const testo = (v) => { const c = cella(v); if (c === null) return ""; return typeof c === "number" ? String(Number.isInteger(c) ? c : c) : String(c); };
const numero = (v) => { const c = cella(v); if (c === null) return null; if (typeof c === "number") return c; const m = /-?\d+(?:[.,]\d+)?/.exec(String(c)); return m ? Number(m[0].replace(",", ".")) : null; };

/** data della colonna «Verificato il»: numero di serie del foglio o testo gg/mm/aaaa → aaaa-mm-gg */
function data(v) {
  const c = cella(v);
  if (c === null) return "";
  if (typeof c === "number") return new Date(Date.UTC(1899, 11, 30) + c * 864e5).toISOString().slice(0, 10);
  const m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(String(c)), iso = /^\d{4}-\d{2}-\d{2}/.exec(String(c));
  return iso ? iso[0] : m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
}

export function convertiFoglio(lettura) {
  const righe = lettura?.rows ?? {}, numeri = Object.keys(righe).map(Number).sort((a, b) => a - b);
  if (!numeri.length) throw new Error("Il foglio è vuoto");
  const testa = (righe[numeri[0]] || []).map((h) => testo(h).toLowerCase());
  INTESTAZIONI.forEach((h, i) => { if (!(testa[i] || "").startsWith(h)) throw new Error(`Colonna ${String.fromCharCode(65 + i)}: mi aspettavo «${h}…», trovo «${testa[i] || ""}». Le colonne della tabella sono cambiate: aggiorna questo strumento.`); });
  const spd = [], avvisi = [], visti = new Set();
  for (const n of numeri.slice(1)) {
    const r = righe[n] || [], x = {};
    COLONNE.forEach((k, i) => { x[k] = r[i]; });
    const marca = testo(x.marca), codice = testo(x.codice);
    if (!marca && !codice) continue;
    if (!marca || !codice) { avvisi.push(`Riga ${n}: manca ${marca ? "il codice" : "la marca"}, la salto`); continue; }
    const chiave = `${marca}|${codice}`.toUpperCase();
    if (visti.has(chiave)) { avvisi.push(`Riga ${n}: ${marca} ${codice} è già in un'altra riga, tengo la prima`); continue; }
    visti.add(chiave);
    const app = APPLICAZIONI[testo(x.applicazione).toLowerCase()];
    if (testo(x.fonte) && !fonteUfficiale(marca, testo(x.fonte))) avvisi.push(`Riga ${n} (${marca} ${codice}): la fonte non è il sito ufficiale del produttore, da sostituire`);
    if (!app) avvisi.push(`Riga ${n} (${marca} ${codice}): applicazione «${testo(x.applicazione)}» non riconosciuta, uso Rete AC`);
    const seg = testo(x.segnalazione).toLowerCase();
    const url = testo(x.fonte);
    spd.push({
      marca, codice, nome: testo(x.nome), applicazione: app || "ac", tipo: testo(x.tipo), poli: testo(x.poli),
      uc: numero(x.uc), up_kv: numero(x.up_kv), iimp_polo: numero(x.iimp_polo), iimp_tot: numero(x.iimp_tot), in_ka: numero(x.in_ka), imax_ka: numero(x.imax_ka),
      segnalazione: /^(sì|si|yes|true)$/.test(seg) ? true : /^(no|false)$/.test(seg) ? false : null,
      sistema: testo(x.sistema), codice_obo: testo(x.codice_obo).replace(/\D/g, ""), verificato_da: testo(x.verificato_da),
      fonte: /^https:\/\//.test(url) ? url : "", ufficiale: /^https:\/\//.test(url) && fonteUfficiale(marca, url), verificato_il: data(x.verificato_il), note: testo(x.note), riga: n,
    });
  }
  spd.sort((a, b) => a.marca.localeCompare(b.marca) || a.codice.localeCompare(b.codice));
  return { spd, avvisi };
}

function codiciCatalogo() {
  const f = join(RADICE, "prodotti", "dati", "prodotti.json");
  if (!existsSync(f)) return null;
  const d = JSON.parse(readFileSync(f, "utf8")), s = new Set();
  const visita = (o) => { if (Array.isArray(o)) o.forEach(visita); else if (o && typeof o === "object") { for (const [k, v] of Object.entries(o)) { if (/^(codice|artnr|art)$/i.test(k) && v) s.add(String(v).replace(/\D/g, "")); else visita(v); } } };
  visita(d);
  return s;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) principale();
function principale() {
const [, , comando, file, ...altro] = process.argv;
if (comando !== "importa-json" || !file) { console.log("uso: node strumenti/spd/tabella.mjs importa-json <lettura.json> [--prova]"); process.exit(1); }
const lettura = JSON.parse(readFileSync(file, "utf8"));
const { spd, avvisi } = convertiFoglio(lettura[FOGLIO] ?? lettura);
const cat = codiciCatalogo();
if (cat) for (const s of spd) if (s.codice_obo && !cat.has(s.codice_obo)) avvisi.push(`Riga ${s.riga} (${s.marca} ${s.codice}): il codice OBO ${s.codice_obo} non è nel catalogo obo.it, da controllare`);
const prima = existsSync(USCITA) ? JSON.parse(readFileSync(USCITA, "utf8")).spd ?? [] : [];
const k = (s) => `${s.marca}|${s.codice}`;
const pm = new Map(prima.map((s) => [k(s), JSON.stringify({ ...s, riga: 0 })]));
const nuovi = spd.filter((s) => !pm.has(k(s))).map(k), cambiati = spd.filter((s) => pm.has(k(s)) && pm.get(k(s)) !== JSON.stringify({ ...s, riga: 0 })).map(k);
const tolti = prima.filter((s) => !spd.some((x) => k(x) === k(s))).map(k);
console.log(`SPD di altre marche: ${spd.length} (prima ${prima.length}) · nuovi ${nuovi.length} · cambiati ${cambiati.length} · non più in tabella ${tolti.length}`);
for (const [t, l] of [["nuovi", nuovi], ["cambiati", cambiati], ["non più in tabella", tolti]]) if (l.length) console.log(`  ${t}: ${l.slice(0, 30).join(", ")}${l.length > 30 ? " …" : ""}`);
for (const a of avvisi) console.log("  ! " + a);
if (altro.includes("--prova")) return;
writeFileSync(USCITA, JSON.stringify({ fonte: "https://claude.ai/artifact/UnGw3MgDUeQM7u6STJVqvM", spd }, null, 1) + "\n");
console.log("Scritto " + USCITA.slice(RADICE.length + 1));
}
