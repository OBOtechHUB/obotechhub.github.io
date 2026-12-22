// Scrive in ogni pagina HTML del sito la regola di sicurezza del browser (CSP) che sta in comune/registro.js: un solo elenco
// di siti permessi per tutte le app, comprese quelle nuove (Marco 22/12/2026). Le pagine che ne hanno già una loro restano come sono.
// Uso: node strumenti/controllo/protezione.mjs [cartella]   (predefinita: site)
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** La regola, letta da registro.js così non esistono due elenchi diversi. */
export function regola(sorgente) {
  const sb = /var SB = ["']([^"']+)["']/.exec(sorgente)?.[1], elenco = /csp\.content = \[([\s\S]*?)\]\.join/.exec(sorgente)?.[1];
  if (!sb || !elenco) throw new Error("Regola di sicurezza non trovata in comune/registro.js");
  return [...elenco.replace(/" \+ SB \+ "/g, sb).matchAll(/"([^"]+)"/g)].map((m) => m[1]).join("; ");
}
/** Mette la regola prima di ogni script, dopo la dichiarazione dei caratteri. */
export function proteggi(html, csp) {
  if (/http-equiv=["']Content-Security-Policy["']/i.test(html)) return html;
  const meta = `<meta http-equiv="Content-Security-Policy" content="${csp}">`, script = html.search(/<script\b/i);
  for (const re of [/<meta\s+charset=[^>]*>/i, /<head[^>]*>/i, /<html[^>]*>/i, /<!doctype[^>]*>/i]) {
    const m = re.exec(html);
    if (m && (script < 0 || m.index < script)) return html.slice(0, m.index + m[0].length) + "\n" + meta + html.slice(m.index + m[0].length);
  }
  return meta + "\n" + html;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const csp = regola(readFileSync(new URL("../../comune/registro.js", import.meta.url), "utf8"));
  const tutti = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? tutti(p) : [p]; });
  let n = 0;
  for (const f of tutti(process.argv[2] || "site").filter((x) => x.endsWith(".html"))) { const h = readFileSync(f, "utf8"), p = proteggi(h, csp); if (p !== h) { writeFileSync(f, p); n++; } }
  console.log(`Protezione scritta in ${n} pagine.`);
}
