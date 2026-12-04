// Tabella dei dati di Zavorra WRR: zavorra-wrr/dati.js ↔ fogli «WRR telai» e «WRR zavorra» della tabella condivisa.
// Uso:  node strumenti/zavorra/tabella.mjs esporta <cartella>            → wrr_telai.csv, wrr_zavorra.csv
//       node strumenti/zavorra/tabella.mjs importa-json <file.json> [--prova]   (file: { wrr_telai, wrr_zavorra, wrr_inverter, wrr_quadri_di_stringa: <lettura> })
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { daLettura } from '../torrette/tabella.mjs';

const QUI = path.dirname(fileURLToPath(import.meta.url));
export const FILE_DATI = path.join(QUI, '../../zavorra-wrr/dati.js');
const INTESTAZIONE = "// Dati di Zavorra WRR (telai e tabelle OBO cap. 11, tab. 5-8): file generato da strumenti/zavorra/tabella.mjs\n// dalla tabella condivisa «Torrette OBO – Dati dei sistemi» (fogli WRR telai, WRR zavorra, WRR inverter e WRR quadri di stringa). Valori tra parentesi = pubblicati da OBO tra parentesi (da verificare).\n";
const si = (v) => (v ? 'sì' : 'no'), eSi = (v) => /^s[iì]|^true|^x$/i.test(String(v).trim());

// Inverter e quadri di stringa: valgono solo le schede dei siti ufficiali dei costruttori (regola di Marco, 04/12/2026).
// Una riga con la scheda di un distributore resta nella tabella ma l'app non la propone.
const SITI_UFFICIALI = {
  huawei: ['huawei.com'], sma: ['sma.de', 'sma-italia.com', 'sma.it'], sungrow: ['sungrowpower.com'], fronius: ['fronius.com'],
  solis: ['solisinverters.com', 'ginlong.com'], goodwe: ['goodwe.com'], growatt: ['growatt.com', 'ginverter.com'], solaredge: ['solaredge.com'],
  kostal: ['kostal-solar-electric.com', 'kostal.com'], 'zcs azzurro': ['zcsazzurro.com'], zcs: ['zcsazzurro.com'], fimer: ['fimer.com'],
  ingeteam: ['ingeteam.com'], delta: ['deltaww.com', 'delta-emea.com'],
  // quadri di stringa
  'weidmüller': ['weidmueller.com', 'weidmuller.com'], weidmuller: ['weidmueller.com', 'weidmuller.com'], 'phoenix contact': ['phoenixcontact.com'],
  'contact italia': ['contactitalia.it'], cabur: ['cabur.it'], italweber: ['italweber.it'], conchiglia: ['conchiglia.it', 'dkc.eu'],
  'dkc europe divisione conchiglia': ['conchiglia.it', 'dkc.eu'], abb: ['abb.com'], hager: ['hager.com', 'hager.it'], gewiss: ['gewiss.com'],
  bticino: ['bticino.it', 'bticino.com'], taru: [],
};
export function sitoUfficiale(marca, url) {
  const siti = SITI_UFFICIALI[String(marca).trim().toLowerCase()]; if (!siti) return false;
  let host = ''; try { host = new URL(url).hostname.toLowerCase(); } catch { return false; }
  return siti.some((d) => host === d || host.endsWith('.' + d));
}
const COLONNE_COMUNI = ['Larghezza mm', 'Altezza mm', 'Profondità mm', 'Peso kg', 'Fonte (scheda tecnica)', 'Verificato il', 'Nota'];
// elenchi di apparecchiature proposte al passo «Apparecchiature»: stessa forma, cambia solo la terza colonna
const ELENCHI = [
  { foglio: 'wrr_inverter', chiave: 'inverter', titolo: 'WRR inverter', terza: 'kw', soloUfficiali: true, intestazione: ['Marca', 'Modello', 'Potenza AC kW', ...COLONNE_COMUNI] },
  { foglio: 'wrr_quadri_di_stringa', chiave: 'quadri', titolo: 'WRR quadri di stringa', terza: 'ingressi', pesoFacoltativo: true, soloUfficiali: true, intestazione: ['Marca', 'Modello', 'Stringhe e MPPT', ...COLONNE_COMUNI] },
];
const num = (v) => { const t = String(v ?? '').trim().replace(',', '.'); return t === '' ? undefined : Number(t); };
export function esporta(D) {
  const telai = [['Chiave', 'Nome', 'Codice OBO', 'Larghezza mm', 'Bifacciale', 'A parete', 'Altezza mm', 'Ingombro profondità mm', 'Ingombro larghezza mm', 'Nota', 'Peso telaio kg', 'Fonte peso (scheda tecnica OBO)']];
  for (const [k, f] of Object.entries(D.telai)) telai.push([k, f.name, f.code, f.w, si(f.double), si(f.wall), f.h ?? '', f.prof ?? '', f.largh ?? '', '', f.kg ?? '', f.fonteKg || '']);
  const zav = [['Tabella (larghezza-inclinazione)', 'N. tabella OBO', 'Vento km/h', 'Pressione kN/m²', ...D.colonne.map((c) => `${c} cm²`)]];
  for (const [k, righe] of Object.entries(D.tabelle)) righe.forEach((r, i) => zav.push([k, D.numeroTabella[k] ?? '', D.velocita[i], D.pressioni[i], ...r]));
  const out = { wrr_telai: telai, wrr_zavorra: zav };
  for (const L of ELENCHI) {
    const t = [L.intestazione];
    for (const x of D[L.chiave] || []) t.push([x.marca, x.modello, x[L.terza] ?? '', x.w, x.h, x.p ?? '', x.kg ?? '', x.fonte || '', x.verificato || '', x.nota || '']);
    out[L.foglio] = t;
  }
  return out;
}
export function importa(base, F) {
  const D = structuredClone(base), diff = [], errori = [];
  const cambia = (dove, vecchio, nuovo, applica) => { if (String(vecchio ?? '') !== String(nuovo ?? '')) { applica(); diff.push(`${dove}: «${vecchio ?? ''}» → «${nuovo ?? ''}»`); } };
  (F.wrr_telai || []).slice(1).forEach((r, n) => {
    const k = String(r[0] || '').trim(); if (!k && r.every((x) => !String(x || '').trim())) return;
    if (!/^[A-Z][A-Z0-9]{1,11}$/.test(k)) { errori.push(`WRR telai, riga ${n + 2}: chiave «${k}» non valida (lettere maiuscole e cifre, es. F1500)`); return; }
    const w = Number(String(r[3]).replace(',', '.')), h = String(r[6] || '').trim() === '' ? undefined : Number(String(r[6]).replace(',', '.'));
    if (!(w > 0) || (h !== undefined && !(h > 0))) { errori.push(`WRR telai, riga ${n + 2}: larghezza o altezza non valida`); return; }
    const f = D.telai[k] || (D.telai[k] = {}), dove = `WRR telai ${k}`;
    cambia(`${dove} · Nome`, f.name, String(r[1]).trim(), () => { f.name = String(r[1]).trim(); });
    cambia(`${dove} · Codice`, f.code, String(r[2]).trim(), () => { f.code = String(r[2]).trim(); });
    cambia(`${dove} · Larghezza`, f.w, w, () => { f.w = w; });
    cambia(`${dove} · Bifacciale`, si(f.double), si(eSi(r[4])), () => { f.double = eSi(r[4]); });
    cambia(`${dove} · A parete`, si(f.wall), si(eSi(r[5])), () => { if (eSi(r[5])) f.wall = true; else delete f.wall; });
    cambia(`${dove} · Altezza`, f.h ?? '', h ?? '', () => { if (h === undefined) delete f.h; else f.h = h; });
    // ingombro in pianta (tabella 4 del manuale OBO): serve ai dati per le verifiche statiche della relazione
    const [prof, largh] = [7, 8].map((c) => (String(r[c] ?? '').trim() === '' ? undefined : Number(String(r[c]).replace(',', '.'))));
    if ([prof, largh].some((x) => x !== undefined && !(x > 0))) { errori.push(`WRR telai, riga ${n + 2}: ingombro non valido`); return; }
    cambia(`${dove} · Ingombro profondità`, f.prof ?? '', prof ?? '', () => { if (prof === undefined) delete f.prof; else f.prof = prof; });
    cambia(`${dove} · Ingombro larghezza`, f.largh ?? '', largh ?? '', () => { if (largh === undefined) delete f.largh; else f.largh = largh; });
    // peso del telaio (scheda tecnica OBO, colonne K-L): serve alla verifica a ribaltamento della relazione
    const kg = String(r[10] ?? '').trim() === '' ? undefined : Number(String(r[10]).replace(',', '.')), fonteKg = String(r[11] ?? '').trim();
    if (kg !== undefined && !(kg > 0)) { errori.push(`WRR telai, riga ${n + 2}: peso del telaio non valido`); return; }
    if (kg !== undefined && !/^https:\/\//.test(fonteKg)) { errori.push(`WRR telai, riga ${n + 2}: manca il link alla scheda tecnica del peso`); return; }
    cambia(`${dove} · Peso telaio`, f.kg ?? '', kg ?? '', () => { if (kg === undefined) delete f.kg; else f.kg = kg; });
    cambia(`${dove} · Fonte peso`, f.fonteKg ?? '', fonteKg || '', () => { if (!fonteKg) delete f.fonteKg; else f.fonteKg = fonteKg; });
  });
  (F.wrr_zavorra || []).slice(1).forEach((r, n) => {
    const k = String(r[0] || '').trim(), v = Number(r[2]); if (!k) return;
    const i = D.velocita.indexOf(v);
    if (!D.tabelle[k] || i < 0) { errori.push(`WRR zavorra, riga ${n + 2}: tabella «${k}» o velocità «${r[2]}» non previste (righe nuove non ammesse: scrivere a Claude)`); return; }
    D.colonne.forEach((c, j) => {
      const nuovo = String(r[4 + j] ?? '').trim().replace(',', '.');
      if (!/^\(?\d+(\.\d+)?\)?$/.test(nuovo)) { errori.push(`WRR zavorra, riga ${n + 2}, colonna ${c} cm²: «${nuovo}» non è un numero (le parentesi sono ammesse)`); return; }
      cambia(`WRR zavorra ${k} · ${v} km/h · ${c} cm²`, D.tabelle[k][i][j], nuovo, () => { D.tabelle[k][i][j] = nuovo; });
    });
  });
  // Inverter e quadri di stringa: l'elenco intero viene dalla tabella (righe nuove ammesse, ognuna con la sua scheda tecnica)
  for (const L of ELENCHI) {
    const righe = F[L.foglio]; if (!righe) continue;
    const nuovi = [], visti = new Set(), nome = L.titolo;
    righe.slice(1).forEach((r, n) => {
      if (r.every((x) => !String(x ?? '').trim())) return;
      const marca = String(r[0] ?? '').trim(), modello = String(r[1] ?? '').trim(), dove = `${nome}, riga ${n + 2}`;
      const [w, h, p, kg] = [3, 4, 5, 6].map((c) => num(r[c])), fonte = String(r[7] ?? '').trim();
      const terza = L.terza === 'kw' ? num(r[2]) : String(r[2] ?? '').trim() || undefined;
      if (!marca || !modello) { errori.push(`${dove}: mancano marca o modello`); return; }
      if (!(w > 0 && h > 0 && (kg > 0 || (L.pesoFacoltativo && kg === undefined))) || (p !== undefined && !(p > 0)) || (L.terza === 'kw' && terza !== undefined && !(terza > 0))) { errori.push(`${dove} (${marca} ${modello}): larghezza, altezza e peso devono essere numeri maggiori di zero${L.pesoFacoltativo ? ' (il peso si può lasciare vuoto se la scheda non lo dice)' : ''}`); return; }
      if (!/^https:\/\//.test(fonte)) { errori.push(`${dove} (${marca} ${modello}): manca il link alla scheda tecnica (https://…)`); return; }
      const chiave = `${marca}|${modello}`.toLowerCase(); if (visti.has(chiave)) { errori.push(`${dove}: ${marca} ${modello} è già nell'elenco`); return; } visti.add(chiave);
      const v = r[8], verificato = v && typeof v === 'object' && v.date ? v.date : String(v ?? '').trim();
      const x = { marca, modello, [L.terza]: terza, w, h, p, kg, fonte, verificato, nota: String(r[9] ?? '').trim() };
      if (L.soloUfficiali && !sitoUfficiale(marca, fonte)) x.ufficiale = false;
      Object.keys(x).forEach((k) => x[k] === undefined && delete x[k]);
      nuovi.push(x);
    });
    const prima = new Map((D[L.chiave] || []).map((x) => [`${x.marca}|${x.modello}`.toLowerCase(), x]));
    for (const x of nuovi) {
      const k = `${x.marca}|${x.modello}`.toLowerCase(), v = prima.get(k);
      if (!v) diff.push(`${nome}: nuovo ${x.marca} ${x.modello} (${x.w}×${x.h} mm, ${x.kg ?? 'peso non indicato'}${x.kg ? ' kg' : ''})`);
      else for (const c of [L.terza, 'w', 'h', 'p', 'kg', 'fonte', 'nota', 'ufficiale']) if (String(v[c] ?? '') !== String(x[c] ?? '')) diff.push(`${nome} ${x.marca} ${x.modello} · ${c}: «${v[c] ?? ''}» → «${x[c] ?? ''}»`);
      prima.delete(k);
    }
    for (const v of prima.values()) diff.push(`${nome}: tolto dall'elenco ${v.marca} ${v.modello}`);
    if (nuovi.length || !(D[L.chiave] || []).length) D[L.chiave] = nuovi;
  }
  return { D, diff, errori };
}
const csv = (righe) => righe.map((r) => r.map((v) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n') + '\n';
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , azione, arg = '.'] = process.argv, { DATI } = await import(pathToFileURL(FILE_DATI).href);
  if (azione === 'esporta') { const F = esporta(DATI); fs.mkdirSync(arg, { recursive: true }); Object.entries(F).forEach(([n, r]) => fs.writeFileSync(path.join(arg, `${n}.csv`), csv(r))); console.log(Object.entries(F).map(([n, r]) => `${n}: ${r.length - 1} righe`).join(', ')); }
  else if (azione === 'importa-json') {
    const letto = JSON.parse(fs.readFileSync(arg, 'utf8')), F = {}; ['wrr_telai', 'wrr_zavorra', 'wrr_inverter', 'wrr_quadri_di_stringa'].forEach((n) => { if (letto[n]) F[n] = daLettura(letto[n]); });
    const { D, diff, errori } = importa(DATI, F);
    console.log(diff.length ? diff.join('\n') : 'Nessuna differenza.'); if (errori.length) console.log('\nDA CONTROLLARE:\n' + errori.join('\n'));
    if (diff.length && !errori.length && !process.argv.includes('--prova')) { fs.writeFileSync(FILE_DATI, INTESTAZIONE + 'export const DATI = ' + JSON.stringify(D, null, 1) + ';\n'); console.log('\nAggiornato zavorra-wrr/dati.js: esegui node zavorra-wrr/calc.test.js'); }
  } else console.log('Uso: node strumenti/zavorra/tabella.mjs esporta <cartella> | importa-json <file.json> [--prova]');
}
