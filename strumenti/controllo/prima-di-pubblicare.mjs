// Controllo PRIMA della pubblicazione (workflow pubblica.yml): lavora sulla cartella "site" appena preparata.
// Se qualcosa non va la pubblicazione si ferma e il sito resta quello di prima.
//  1. ogni .js è sintatticamente valido, ogni .json si legge; nessun file contiene chiavi segrete;
//  2. ogni file locale richiamato da una pagina HTML (script, css, immagini, link) esiste davvero in "site"
//     (es. crm-import.js non copiato = 404, 25/11/2026);
//  3. le pagine principali si aprono in Chromium senza errori JavaScript e senza file dello stesso sito mancanti
//     (le chiamate esterne, Supabase compreso, vengono bloccate: si controlla solo il codice).
// Uso: node strumenti/controllo/prima-di-pubblicare.mjs [cartella]   (predefinita: site)
import { readFileSync, readdirSync, statSync, existsSync, appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, dirname, extname, resolve, relative } from "node:path";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";

const SITE = resolve(process.argv[2] || "site");
const problemi = [];
const tutti = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? tutti(p) : [p]; });
const files = tutti(SITE);
const rel = (p) => relative(SITE, p);

// 1. sintassi
for (const f of files) {
  if (extname(f) === ".js") {
    try { execFileSync(process.execPath, ["--check", f], { stdio: "pipe" }); }
    catch (e) { problemi.push(`JavaScript non valido in ${rel(f)}: ${String(e.stderr || e.message).split("\n").slice(0, 4).join(" ")}`); }
  } else if (extname(f) === ".json" || extname(f) === ".webmanifest") {
    try { JSON.parse(readFileSync(f, "utf8")); } catch (e) { problemi.push(`JSON non valido in ${rel(f)}: ${e.message}`); }
  }
}
// script dentro le pagine HTML
for (const f of files.filter((f) => extname(f) === ".html")) {
  const html = readFileSync(f, "utf8");
  const blocchi = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type=["'](?:application\/(?:ld\+)?json|importmap|text\/template)["'])[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  blocchi.forEach((codice, i) => {
    if (!codice.trim()) return;
    try { new Function(codice); } catch (e) {
      // i moduli ES (import/export) non si possono provare con new Function: si saltano
      if (!/\b(import|export)\b/.test(codice)) problemi.push(`Script ${i + 1} non valido in ${rel(f)}: ${e.message}`);
    }
  });
}

// 1b. chiavi segrete (Marco 08/12/2026, sicurezza): il sito è pubblico, quindi una chiave segreta finita in un file
// pubblicato sarebbe leggibile da chiunque. Se se ne trova una la pubblicazione si ferma (la chiave pubblica sb_publishable va bene).
const SEGRETI = [
  [/sb_secret_[A-Za-z0-9_-]{10,}/, "chiave segreta Supabase (sb_secret)"],
  [/-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/, "chiave privata"],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,})/, "token GitHub"],
  [/\bAKIA[0-9A-Z]{16}\b/, "chiave AWS"],
  [/\bsk_live_[A-Za-z0-9]{20,}/, "chiave Stripe"],
];
const TESTO = /\.(?:js|mjs|html|json|css|txt|md|map|webmanifest|svg|csv|xml)$/i;
for (const f of files.filter((f) => TESTO.test(f))) {
  const t = readFileSync(f, "utf8");
  for (const [re, nome] of SEGRETI) if (re.test(t)) problemi.push(`Possibile ${nome} nel file pubblicato ${rel(f)}: toglierla e cambiarla subito`);
  // i token JWT con ruolo service_role (chiave di amministrazione vecchio formato)
  for (const m of t.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try { if (JSON.parse(Buffer.from(m[1], "base64url").toString()).role === "service_role") problemi.push(`Chiave service_role Supabase nel file pubblicato ${rel(f)}: toglierla e cambiarla subito`); } catch { /* non è un JWT */ }
  }
}

// 1d. protezione (Marco 22/12/2026: «tutte le app, vecchie e nuove, sempre con firewall e crittografia»): ogni pagina deve avere
// la regola del browser che blocca i siti non autorizzati e usare solo collegamenti cifrati (https).
for (const f of files.filter((f) => extname(f) === ".html")) {
  const html = readFileSync(f, "utf8"), testa = html.slice(0, html.search(/<script\b/i) < 0 ? undefined : html.search(/<script\b/i));
  if (!/http-equiv="Content-Security-Policy"/i.test(testa)) problemi.push(`${rel(f)} non ha la protezione del browser (CSP) prima degli script: manca il passaggio strumenti/controllo/protezione.mjs`);
}
for (const f of files.filter((f) => /\.(?:js|html|css)$/.test(f) && !/vendor|bundle|\.min\./.test(f))) {
  const t = readFileSync(f, "utf8");
  for (const m of t.matchAll(/(?:\bsrc|\baction)=["']http:\/\/[^"']+|\bfetch\(\s*["'`]http:\/\/[^"'`]+|\burl\(["']?http:\/\/[^"')]+|\bimport\(\s*["']http:\/\/[^"']+|["']ws:\/\/[^"']+/g)) problemi.push(`${rel(f)} usa un collegamento non cifrato: ${m[0].slice(0, 90)} (serve https)`);
}

// 1c. test dei calcoli (Marco 10/12/2026, controllo completo): le regole della Zavorra e del confronto SPD si provano
// ad ogni pubblicazione; se un test fallisce il sito non si pubblica. I file .test.js stanno nel repository, non nel sito.
{
  const radice = new URL("../../", import.meta.url).pathname;
  const { existsSync, readdirSync: leggi } = await import("node:fs");
  const { spawnSync } = await import("node:child_process");
  const prove = ["zavorra-wrr", "spd", "mappa-carichi", "torrette", "comune", "progetti-area"].flatMap((c) => existsSync(radice + c) ? leggi(radice + c).filter((n) => n.endsWith(".test.js")).map((n) => radice + c + "/" + n) : []);
  if (prove.length) {
    const r = spawnSync(process.execPath, ["--test", ...prove], { encoding: "utf8" });
    if (r.status !== 0) problemi.push("Test dei calcoli falliti:\n" + String(r.stdout || "").split("\n").filter((l) => /^not ok|^# fail|expected|actual/.test(l.trim())).slice(0, 12).join("\n"));
    else console.log(`Test dei calcoli: ${prove.length} file, tutti passati.`);
  }
}

// 2. riferimenti locali
const ESTERNI = /^(?:[a-z]+:|\/\/|#|data:|mailto:|tel:|javascript:|\{|\$|'|")/i;
const ALTRO_REPO = /^\/(?:appOBOtechHUB|Lighting|lps-app)\b/; // pubblicati da altri repository
for (const f of files.filter((f) => extname(f) === ".html")) {
  const html = readFileSync(f, "utf8").replace(/<!--[\s\S]*?-->/g, "");
  const refs = [...html.matchAll(/<(?:script|img|link|source|iframe)\b[^>]*?\s(?:src|href)=["']([^"']+)["']/gi)].map((m) => m[1]);
  for (let r of new Set(refs)) {
    r = r.split(/[?#]/)[0];
    if (!r || ESTERNI.test(r) || ALTRO_REPO.test(r) || r.includes("__")) continue;
    const dest = r.startsWith("/") ? join(SITE, r) : join(dirname(f), r);
    const ok = existsSync(dest) && (statSync(dest).isFile() || existsSync(join(dest, "index.html")));
    if (!ok) problemi.push(`${rel(f)} richiama "${r}" che non è nel sito pubblicato (manca in pubblica.yml?)`);
  }
}


// 4. Telefono (390 px) e accessibilità (axe-core, se installato): solo AVVISI, non fermano la pubblicazione.
//    Lo stesso controllo è in scripts/prova-build.mjs di Progettazione LPS.
const avvisi = [];
let AXE = null;
try { AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"); } catch { /* axe-core non installato: solo il controllo dei 390 px */ }
async function provaTelefono(b, origine, url, nome) {
  const ctx = await b.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  await p.route("**/*", (r) => (r.request().url().startsWith(origine) ? r.continue() : r.abort()));
  try {
    await p.goto(url, { waitUntil: "load", timeout: 30000 }); await p.waitForTimeout(1500);
    const m = await p.evaluate(() => {
      const w = window.innerWidth, sw = document.documentElement.scrollWidth;
      const chi = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > w + 1 && getComputedStyle(e).position !== "fixed"; })
        .slice(0, 3).map((e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\s+/)[0] : ""));
      return { w, sw, chi };
    });
    if (m.sw > m.w + 1) avvisi.push(`${nome}: a 390 px la pagina è larga ${m.sw} px e scorre di lato (${m.chi.join(", ") || "elemento non trovato"})`);
    if (AXE) {
      await p.addScriptTag({ content: AXE });
      const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] }, resultTypes: ["violations"] }))
        .violations.filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => `${x.id} (${x.nodes.length})`));
      if (v.length) avvisi.push(`${nome}: accessibilità – ${v.slice(0, 6).join(", ")}`);
    }
  } catch (e) { avvisi.push(`${nome}: prova a 390 px non riuscita (${e.message.split("\n")[0]})`); }
  await ctx.close();
}
function scriviAvvisi() {
  if (!avvisi.length) { console.log(`\nTelefono (390 px)${AXE ? " e accessibilità" : ""}: nessun avviso.`); return; }
  const testo = `Avvisi (non fermano la pubblicazione):\n- ` + avvisi.join("\n- ");
  console.log("\n" + testo);
  if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, "### Telefono e accessibilità\n\n" + avvisi.map((a) => `- ${a}`).join("\n") + "\n"); } catch { /* niente riepilogo */ } }
}

// 3. pagine aperte nel browser
let chromium = null;
try { ({ chromium } = await import("playwright")); } catch { console.log("Playwright non disponibile: salto la prova nel browser."); }
if (chromium) {
  const TIPI = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".woff2": "font/woff2" };
  const server = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let f = join(SITE, p);
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
    if (!f.startsWith(SITE) || !existsSync(f)) { res.writeHead(404); res.end("404"); return; }
    res.writeHead(200, { "content-type": TIPI[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const BASE = `http://127.0.0.1:${server.address().port}`;
  const b = await chromium.launch();
  const PAGINE = ["/", "/novita.html", "/privacy.html", "/condizioni.html", "/hub/progetti.html", "/progetti.html", "/mappa-carichi/", "/prodotti/", "/torrette/", "/zavorra-wrr/", "/spd/", "/progetti-area/", "/nota-spese/"]
    .filter((p) => existsSync(join(SITE, p.endsWith("/") ? p + "index.html" : p)));
  for (const percorso of PAGINE) {
    const ctx = await b.newContext({ serviceWorkers: "block" });
    const p = await ctx.newPage();
    const errori = [];
    await p.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));
    p.on("pageerror", (e) => errori.push("errore JavaScript: " + e.message));
    p.on("response", (r) => { const u = r.url(); if (u.startsWith(BASE) && r.status() === 404 && !/favicon|version\.json|\/(appOBOtechHUB|Lighting)\//.test(u)) errori.push("file mancante: " + u.slice(BASE.length)); });
    try { await p.goto(BASE + percorso + "?nofx", { waitUntil: "load", timeout: 30000 }); await p.waitForTimeout(1500); }
    catch (e) { errori.push("la pagina non si apre: " + e.message.split("\n")[0]); }
    // gli errori dovuti solo alle chiamate esterne bloccate (rete, Supabase) non contano
    const veri = [...new Set(errori)].filter((e) => !/Failed to fetch|NetworkError|ERR_FAILED|net::|Load failed|supabase/i.test(e));
    if (veri.length) problemi.push(`Pagina ${percorso}: ${veri.slice(0, 4).join(" · ")}`);
    else console.log(`ok  ${percorso}`);
    await ctx.close();
    await provaTelefono(b, BASE, BASE + percorso + "?nofx", `Pagina ${percorso}`);
  }
  await b.close(); server.close();
  scriviAvvisi();
}

if (problemi.length) {
  console.error(`\n${problemi.length} problemi trovati: la pubblicazione si ferma.\n- ` + problemi.join("\n- "));
  process.exit(1);
}
console.log(`\nTutto a posto: ${files.length} file controllati.`);
