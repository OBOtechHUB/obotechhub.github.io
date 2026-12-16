/*
 * Progetti in area – esportazione in Excel (.xlsx) scritta a mano, senza librerie: gira nel browser (o in node per i test).
 * Il file ha:
 *  - «Dashboard»: filtri a tendina (caselle arancioni), numeri, due grafici ed elenco che si aggiornano da soli con le formule;
 *  - «Dati»: tutte le informazioni, una riga per progetto e azienda, con filtro automatico (si può usare anche da solo);
 *  - «Liste» (nascosto): gli elenchi delle tendine.
 * Colonne di calcolo nascoste a destra di «Dati»: Vis (riga che passa i filtri), Pos (numero progressivo delle righe visibili),
 * Prog (numero del progetto), Ult (ultimo progetto visibile), Nuovo (1 alla prima riga visibile di ogni progetto), ValProg (valore contato una volta per progetto).
 * Nessun dato viene inviato: il file si crea nel browser e si scarica.
 */

/* ===== zip (solo scrittura) ===== */
const TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = TAB[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
async function deflateRaw(u8) {
  if (typeof CompressionStream === "undefined") return null;
  const s = new Blob([u8]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export async function zip(files) {          // files: [{ nome, testo }]
  const enc = new TextEncoder(), parti = [], centrale = []; let off = 0;
  for (const f of files) {
    const nome = enc.encode(f.nome), dati = enc.encode(f.testo), crc = crc32(dati);
    let comp = await deflateRaw(dati), metodo = 8;
    if (!comp) { comp = dati; metodo = 0; }
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, metodo, true);
    lh.setUint16(10, 0, true); lh.setUint16(12, 0x21, true);                 // data fissa 01/01/1980
    lh.setUint32(14, crc, true); lh.setUint32(18, comp.length, true); lh.setUint32(22, dati.length, true); lh.setUint16(26, nome.length, true);
    parti.push(new Uint8Array(lh.buffer), nome, comp);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, metodo, true);
    ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, comp.length, true); ch.setUint32(24, dati.length, true);
    ch.setUint16(28, nome.length, true); ch.setUint32(42, off, true);
    centrale.push(new Uint8Array(ch.buffer), nome);
    off += 30 + nome.length + comp.length;
  }
  let cdLen = 0; for (const p of centrale) cdLen += p.length;
  const fine = new DataView(new ArrayBuffer(22));
  fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, files.length, true); fine.setUint16(10, files.length, true); fine.setUint32(12, cdLen, true); fine.setUint32(16, off, true);
  const tutti = [...parti, ...centrale, new Uint8Array(fine.buffer)];
  let tot = 0; for (const p of tutti) tot += p.length;
  const out = new Uint8Array(tot); let o = 0; for (const p of tutti) { out.set(p, o); o += p.length; }
  return out;
}

/* ===== utilità xml e celle ===== */
const x = (s) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function col(i) { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
const cStr = (ref, t, s) => (t === "" || t == null) ? "" : `<c r="${ref}"${s ? ` s="${s}"` : ""} t="inlineStr"><is><t xml:space="preserve">${x(t)}</t></is></c>`;
const cNum = (ref, n, s) => (n === "" || n == null || isNaN(n)) ? "" : `<c r="${ref}"${s ? ` s="${s}"` : ""}><v>${n}</v></c>`;
const cBlank = (ref, s) => `<c r="${ref}" s="${s}"/>`;
function cFml(ref, f, cache, s) {
  const st = s ? ` s="${s}"` : "";
  if (cache === undefined) return `<c r="${ref}"${st}><f>${x(f)}</f></c>`;
  if (typeof cache === "string") return `<c r="${ref}"${st} t="str"><f>${x(f)}</f><v>${x(cache)}</v></c>`;
  return `<c r="${ref}"${st}><f>${x(f)}</f><v>${cache}</v></c>`;
}
const serialeData = (ts) => ts ? ts / 86400000 + 25569 : "";

/* ===== colonne di «Dati» ===== */
export const COLONNE = [
  ["gruppo", "Gruppo", 26], ["id", "ID progetto", 11], ["titolo", "Titolo", 44], ["val", "Valore stimato", 15], ["regione", "Regione", 16], ["prov", "Provincia", 9],
  ["comune", "Comune", 20], ["avanz", "Avanzamento", 20], ["fase", "Fase", 22], ["data", "Data", 12], ["fine", "Fine lavori", 11], ["settore", "Settore", 12],
  ["bds", "BDS", 20], ["cat", "Categoria", 22], ["grande", "Grande progetto", 10], ["az", "Azienda", 34], ["ruolo", "Ruolo", 24], ["regAz", "Regione azienda", 16],
  ["comuneAz", "Comune azienda", 20], ["indirizzo", "Indirizzo", 30], ["cap", "CAP", 8], ["provAz", "Prov. azienda", 8], ["tel", "Telefono", 16], ["email", "Email", 28],
  ["web", "Web", 24], ["piva", "P.IVA", 14], ["area", "Area", 14], ["rifN", "Riferimento (a mano)", 22], ["rifT", "Cellulare (a mano)", 16], ["rifM", "Email riferimento (a mano)", 26],
];
const IDX = Object.fromEntries(COLONNE.map((c, i) => [c[0], i]));
const L = (k) => col(IDX[k]);
const NCOL = COLONNE.length;                 // 30 → helper da AE
const H = { vis: col(NCOL), pos: col(NCOL + 1), prog: col(NCOL + 2), ult: col(NCOL + 3), nuovo: col(NCOL + 4), valprog: col(NCOL + 5) };

/* nomi dei filtri → cella nella Dashboard (C4…C13) */
const FILTRI = [
  ["fGruppo", "Gruppo", "gruppo", "Tutti"], ["fRegione", "Regione del progetto", "regione", "Tutte"], ["fAvanz", "Avanzamento", "avanz", "Tutti"],
  ["fSettore", "Settore", "settore", "Tutti"], ["fBDS", "BDS", "bds", "Tutti"], ["fRuolo", "Ruolo dell'azienda", "ruolo", "Tutti"],
  ["fArea", "Azienda in area o fuori area", "area", "Tutte"], ["fRegAz", "Regione dell'azienda", "regAz", "Tutte"],
];
const R0 = 4;                                  // prima riga dei filtri
const RIGA_MIN = R0 + FILTRI.length, RIGA_CERCA = RIGA_MIN + 1;
const LISTA_MAX = 500, RIGA_INTEST = 25, RIGA_LISTA = 26;

/* ===== il file ===== */
export async function creaXlsx(righe, opz) {
  opz = opz || {};
  const cache = opz.cache !== false, inizio = opz.inizio || {};
  const gruppi = opz.gruppi || ["Aziende in area", "Importanti, aziende fuori area", "Resto"];
  const n = righe.length, ultima = n + 1;
  const distinti = (k) => [...new Set(righe.map((r) => r[k]).filter((v) => v !== "" && v != null))].sort((a, b) => String(a).localeCompare(String(b), "it", { numeric: true }));
  const liste = {
    gruppo: ["Tutti", ...gruppi], regione: ["Tutte", ...distinti("regione")], avanz: ["Tutti", ...distinti("avanz")], settore: ["Tutti", ...distinti("settore")],
    bds: ["Tutti", ...distinti("bds")], ruolo: ["Tutti", ...distinti("ruolo")], area: ["Tutte", "In area", "Fuori area", "Nessuna azienda"], regAz: ["Tutte", ...distinti("regAz")],
  };
  const rng = (c) => `Dati!$${c}$2:$${c}$${Math.max(ultima, 2)}`;

  /* --- foglio Dati --- */
  const datiRows = [];
  const hdr = COLONNE.map((c, i) => cStr(col(i) + "1", c[1], 1)).join("") +
    [["Vis", H.vis], ["Pos", H.pos], ["Prog", H.prog], ["Ult", H.ult], ["Nuovo", H.nuovo], ["ValProg", H.valprog]].map(([t, c]) => cStr(c + "1", t, 8)).join("");
  datiRows.push(`<row r="1" ht="30" customHeight="1">${hdr}</row>`);
  const visF = (r) => `IF(AND(OR(fGruppo="Tutti",$${L("gruppo")}${r}=fGruppo),OR(fRegione="Tutte",$${L("regione")}${r}=fRegione),OR(fAvanz="Tutti",$${L("avanz")}${r}=fAvanz),`
    + `OR(fSettore="Tutti",$${L("settore")}${r}=fSettore),OR(fBDS="Tutti",$${L("bds")}${r}=fBDS),OR(fRuolo="Tutti",$${L("ruolo")}${r}=fRuolo),`
    + `OR(fArea="Tutte",$${L("area")}${r}=fArea),OR(fRegAz="Tutte",$${L("regAz")}${r}=fRegAz),$${L("val")}${r}>=N(fMin),`
    + `OR(fCerca="",ISNUMBER(SEARCH(fCerca,$${L("titolo")}${r}&" "&$${L("id")}${r}&" "&$${L("az")}${r}&" "&$${L("comune")}${r})))),1,0)`;
  const nuovi = new Array(n).fill(0);
  for (let i = 0; i < n; i++) nuovi[i] = (i === 0 || righe[i].prog !== righe[i - 1].prog) ? 1 : 0;
  for (let i = 0; i < n; i++) {
    const r = righe[i], e = i + 2; let c = "";
    COLONNE.forEach(([k], j) => {
      const ref = col(j) + e, v = r[k];
      if (k === "val") c += cNum(ref, v, 2);
      else if (k === "id") c += (/^\d+$/.test(String(v)) ? cNum(ref, +v, 0) : cStr(ref, v));
      else if (k === "data") c += cNum(ref, serialeData(v), 3);
      else c += cStr(ref, v);
    });
    c += cFml(H.vis + e, visF(e), cache ? 1 : undefined);
    c += cFml(H.pos + e, i === 0 ? `${H.vis}${e}` : `${H.pos}${e - 1}+${H.vis}${e}`, cache ? i + 1 : undefined);
    c += cNum(H.prog + e, r.prog);
    c += cFml(H.ult + e, i === 0 ? `IF(${H.vis}${e}=1,${H.prog}${e},0)` : `IF(${H.vis}${e}=1,${H.prog}${e},${H.ult}${e - 1})`, cache ? r.prog : undefined);
    c += cFml(H.nuovo + e, i === 0 ? `IF(${H.vis}${e}=1,1,0)` : `IF(${H.vis}${e}=1,IF(${H.prog}${e}=${H.ult}${e - 1},0,1),0)`, cache ? nuovi[i] : undefined);
    c += cFml(H.valprog + e, `$${L("val")}${e}*${H.nuovo}${e}`, cache ? (r.val || 0) * nuovi[i] : undefined);
    datiRows.push(`<row r="${e}">${c}</row>`);
  }
  const cols = COLONNE.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[2]}" customWidth="1"/>`).join("") + `<col min="${NCOL + 1}" max="${NCOL + 6}" width="9" hidden="1" customWidth="1"/>`;
  const sheetDati = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + `<dimension ref="A1:${H.valprog}${Math.max(ultima, 1)}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/></sheetView></sheetViews>`
    + `<sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${datiRows.join("")}</sheetData>`
    + `<autoFilter ref="A1:${col(NCOL - 1)}${Math.max(ultima, 2)}"/><pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`;

  /* --- foglio Liste --- */
  const keysListe = ["gruppo", "regione", "avanz", "settore", "bds", "ruolo", "area", "regAz"];
  const maxL = Math.max(...keysListe.map((k) => liste[k].length));
  let lr = "";
  for (let i = 0; i < maxL; i++) lr += `<row r="${i + 1}">${keysListe.map((k, j) => cStr(col(j) + (i + 1), liste[k][i])).join("")}</row>`;
  const sheetListe = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${lr}</sheetData></worksheet>`;
  const listaRef = (k) => `Liste!$${col(keysListe.indexOf(k))}$1:$${col(keysListe.indexOf(k))}$${liste[k].length}`;

  /* --- numeri iniziali (senza filtri) per le celle con la copia dei valori --- */
  const totVal = righe.reduce((s, r, i) => s + (r.val || 0) * nuovi[i], 0), totProg = nuovi.reduce((s, v) => s + v, 0);
  const perGruppo = gruppi.map((g) => { let p = 0, v = 0; righe.forEach((r, i) => { if (r.gruppo === g) { p += nuovi[i]; v += (r.val || 0) * nuovi[i]; } }); return [g, p, v]; });
  const perReg = new Map(); righe.forEach((r, i) => { if (!r.regione) return; const o = perReg.get(r.regione) || [0, 0]; o[0] += nuovi[i]; o[1] += (r.val || 0) * nuovi[i]; perReg.set(r.regione, o); });
  let regOrd = [...perReg].sort((a, b) => b[1][0] - a[1][0] || a[0].localeCompare(b[0], "it"));
  const NREG = 9, haAltre = regOrd.length > NREG;
  const regMostrate = regOrd.slice(0, haAltre ? NREG : regOrd.length);
  const GR0 = 5, RG0 = 11;                      // righe di partenza delle tabelle (gruppi / regioni)

  /* --- foglio Dashboard --- */
  const rows = new Map(); const add = (r, c) => { if (c) rows.set(r, (rows.get(r) || "") + c); };
  add(1, cStr("B1", opz.titolo || "Progetti in area – Dashboard", 4));
  add(2, cStr("B2", "Scegli i filtri nelle caselle arancioni: numeri, grafici ed elenco si aggiornano da soli. Se non vedi i numeri, in Excel premi «Abilita modifica».", 8));
  add(3, cStr("B3", "FILTRI", 9) + cBlank("C3", 9) + cStr("E3", "RISULTATI", 9) + cBlank("F3", 9) + cBlank("G3", 9) + cBlank("H3", 9) + cStr("I3", "PER GRUPPO E PER REGIONE", 9) + cBlank("J3", 9) + cBlank("K3", 9));
  FILTRI.forEach(([nome, et, k, tutti], i) => { add(R0 + i, cStr("B" + (R0 + i), et, 5) + cStr("C" + (R0 + i), inizio[k] || tutti, 6)); });
  add(RIGA_MIN, cStr("B" + RIGA_MIN, "Valore minimo del progetto", 5) + (inizio.min ? cNum("C" + RIGA_MIN, inizio.min, 12) : cBlank("C" + RIGA_MIN, 12)));
  add(RIGA_CERCA, cStr("B" + RIGA_CERCA, "Cerca (titolo, ID, azienda, comune)", 5) + (inizio.cerca ? cStr("C" + RIGA_CERCA, inizio.cerca, 6) : cBlank("C" + RIGA_CERCA, 6)));
  add(RIGA_CERCA + 2, cStr("B" + (RIGA_CERCA + 2), "Il valore minimo e i valori sono nella stessa unità del report.", 8));
  if (opz.nota) add(RIGA_CERCA + 3, cStr("B" + (RIGA_CERCA + 3), opz.nota, 8));
  // KPI
  const media = totProg ? totVal / totProg : 0;
  add(4, cStr("E4", "Progetti", 13) + cStr("F4", "Valore progetti", 13) + cStr("G4", "Righe azienda", 13) + cStr("H4", "Valore medio", 13));
  add(5, cFml("E5", `SUM(${rng(H.nuovo)})`, cache ? totProg : undefined, 7) + cFml("F5", `SUM(${rng(H.valprog)})`, cache ? totVal : undefined, 7)
    + cFml("G5", `SUM(${rng(H.vis)})`, cache ? n : undefined, 7) + cFml("H5", `IFERROR(F5/E5,0)`, cache ? media : undefined, 7));
  // tabella gruppi (I4:K8)
  add(4, cStr("I4", "Gruppo", 10) + cStr("J4", "Progetti", 10) + cStr("K4", "Valore", 10));
  perGruppo.forEach(([g, p, v], i) => {
    const r = GR0 + i;
    add(r, cStr("I" + r, g, 14) + cFml("J" + r, `SUMIFS(${rng(H.nuovo)},${rng(L("gruppo"))},I${r})`, cache ? p : undefined, 15) + cFml("K" + r, `SUMIFS(${rng(H.valprog)},${rng(L("gruppo"))},I${r})`, cache ? v : undefined, 15));
  });
  const rt = GR0 + gruppi.length;
  add(rt, cStr("I" + rt, "Totale", 5) + cFml("J" + rt, `SUM(J${GR0}:J${rt - 1})`, cache ? totProg : undefined, 15) + cFml("K" + rt, `SUM(K${GR0}:K${rt - 1})`, cache ? totVal : undefined, 15));
  // tabella regioni (I10:K20)
  add(RG0 - 1, cStr("I" + (RG0 - 1), "Regione del progetto", 10) + cStr("J" + (RG0 - 1), "Progetti", 10) + cStr("K" + (RG0 - 1), "Valore", 10));
  regMostrate.forEach(([nome, [p, v]], i) => {
    const r = RG0 + i;
    add(r, cStr("I" + r, nome, 14) + cFml("J" + r, `SUMIFS(${rng(H.nuovo)},${rng(L("regione"))},I${r})`, cache ? p : undefined, 15) + cFml("K" + r, `SUMIFS(${rng(H.valprog)},${rng(L("regione"))},I${r})`, cache ? v : undefined, 15));
  });
  if (haAltre) {
    const r = RG0 + NREG, sp = regMostrate.reduce((s, [, [p]]) => s + p, 0), sv = regMostrate.reduce((s, [, [, v]]) => s + v, 0);
    add(r, cStr("I" + r, "Altre regioni", 14) + cFml("J" + r, `E5-SUM(J${RG0}:J${r - 1})`, cache ? totProg - sp : undefined, 15) + cFml("K" + r, `F5-SUM(K${RG0}:K${r - 1})`, cache ? totVal - sv : undefined, 15));
  }
  // elenco
  add(RIGA_INTEST - 1, cFml("B" + (RIGA_INTEST - 1), `"Righe trovate: "&G5&IF(G5>${LISTA_MAX}," – qui le prime ${LISTA_MAX}: l'elenco completo è nel foglio Dati","")`, cache ? `Righe trovate: ${n}${n > LISTA_MAX ? ` – qui le prime ${LISTA_MAX}: l'elenco completo è nel foglio Dati` : ""}` : undefined, 5));
  const LCOL = [["#", null, 5], ["Gruppo", "gruppo", 26], ["Titolo", "titolo", 44], ["ID", "id", 11], ["Valore", "val", 14], ["Regione", "regione", 16], ["Comune", "comune", 20], ["Avanzamento", "avanz", 20],
    ["Azienda", "az", 34], ["Ruolo", "ruolo", 24], ["Area", "area", 14], ["Regione azienda", "regAz", 16], ["Telefono", "tel", 16], ["Email", "email", 28],
    ["Riferimento", "rifN", 22], ["Cellulare", "rifT", 16], ["Email rif.", "rifM", 26]];
  const HELP = col(LCOL.length + 1);            // colonna di appoggio nascosta (riga trovata)
  add(RIGA_INTEST, LCOL.map(([t], i) => cStr(col(i) + RIGA_INTEST, t, 10)).join(""));
  const m = Math.min(LISTA_MAX, Math.max(n, 0));
  for (let k = 1; k <= LISTA_MAX; k++) {
    const r = RIGA_LISTA + k - 1, ok = k <= m; let c = cNum("A" + r, k, 16);
    LCOL.forEach(([t, key], i) => {
      if (!key) return;
      const f = `IF($${HELP}${r}="","",INDEX(Dati!$${L(key)}$2:$${L(key)}$${Math.max(ultima, 2)},$${HELP}${r})${["id", "val"].includes(key) ? "" : '&""'})`;
      const raw = ok ? righe[k - 1][key] : "";
      const cv = !ok ? "" : (key === "val" ? (+raw || 0) : (key === "id" && /^\d+$/.test(String(raw)) ? +raw : String(raw == null ? "" : raw)));
      c += cFml(col(i) + r, f, cache ? cv : undefined, key === "val" ? 2 : 17);
    });
    c += cFml(HELP + r, `IFERROR(MATCH($A${r},${rng(H.pos)},0),"")`, cache ? (ok ? k : "") : undefined);
    add(r, c);
  }
  const ultimaRigaD = RIGA_LISTA + LISTA_MAX - 1;
  const sheetData = [...rows.keys()].sort((a, b) => a - b).map((r) => `<row r="${r}"${r === 1 ? ' ht="26" customHeight="1"' : ""}>${rows.get(r)}</row>`).join("");
  const widthsTop = { A: 5, B: 30, C: 44, D: 11, E: 14, F: 16, G: 20, H: 20, I: 34, J: 24, K: 14, L: 16, M: 16, N: 28, O: 22, P: 16, Q: 26 };
  const dcols = Object.entries(widthsTop).map(([c, w]) => { const i = c.charCodeAt(0) - 64; return `<col min="${i}" max="${i}" width="${w}" customWidth="1"/>`; }).join("")
    + `<col min="${LCOL.length + 1}" max="${LCOL.length + 1}" width="9" hidden="1" customWidth="1"/>`;
  const dv = FILTRI.map(([nome, , k], i) => `<dataValidation type="list" allowBlank="0" showErrorMessage="1" sqref="C${R0 + i}"><formula1>${listaRef(k)}</formula1></dataValidation>`).join("")
    + `<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Valore minimo" error="Scrivi un numero (o lascia vuoto)." sqref="C${RIGA_MIN}"><formula1>0</formula1></dataValidation>`;
  const cf = `<conditionalFormatting sqref="J${GR0}:J${rt - 1}"><cfRule type="dataBar" priority="1"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF257DE0"/></dataBar></cfRule></conditionalFormatting>`
    + `<conditionalFormatting sqref="J${RG0}:J${RG0 + NREG}"><cfRule type="dataBar" priority="2"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF257DE0"/></dataBar></cfRule></conditionalFormatting>`
    + `<conditionalFormatting sqref="B${RIGA_LISTA}:B${ultimaRigaD}">`
    + `<cfRule type="cellIs" dxfId="0" priority="3" operator="equal"><formula>"${x(gruppi[0])}"</formula></cfRule>`
    + `<cfRule type="cellIs" dxfId="1" priority="4" operator="equal"><formula>"${x(gruppi[1])}"</formula></cfRule>`
    + `<cfRule type="cellIs" dxfId="2" priority="5" operator="equal"><formula>"${x(gruppi[2])}"</formula></cfRule></conditionalFormatting>`;
  const sheetDash = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + `<sheetPr><tabColor rgb="FFF39B00"/></sheetPr><dimension ref="A1:${HELP}${ultimaRigaD}"/><sheetViews><sheetView showGridLines="0" tabSelected="1" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="15"/>`
    + `<cols>${dcols}</cols><sheetData>${sheetData}</sheetData>${cf}<dataValidations count="${FILTRI.length + 1}">${dv}</dataValidations>`
    + `<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" paperSize="9" fitToHeight="0"/><drawing r:id="rId1"/></worksheet>`;

  /* --- grafici --- */
  const chart = (titolo, catRef, valRef, colori) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/>`
    + `<c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr><a:r><a:rPr lang="it-IT" sz="1200" b="1"/><a:t>${x(titolo)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    + `<c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>Progetti</c:v></c:tx>`
    + `<c:spPr><a:solidFill><a:srgbClr val="257DE0"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>`
    + (colori || []).map((cl, i) => `<c:dPt><c:idx val="${i}"/><c:invertIfNegative val="0"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="${cl}"/></a:solidFill></c:spPr></c:dPt>`).join("")
    + `<c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`
    + `<c:cat><c:strRef><c:f>${catRef}</c:f></c:strRef></c:cat><c:val><c:numRef><c:f>${valRef}</c:f></c:numRef></c:val></c:ser><c:gapWidth val="60"/><c:axId val="50010"/><c:axId val="50020"/></c:barChart>`
    + `<c:catAx><c:axId val="50010"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50020"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>`
    + `<c:valAx><c:axId val="50020"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="DEE2E6"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="50010"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx></c:plotArea>`
    + `<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>`;
  const chart1 = chart("Progetti per gruppo", `Dashboard!$I$${GR0}:$I$${rt - 1}`, `Dashboard!$J$${GR0}:$J$${rt - 1}`, ["257DE0", "F47230", "A6A6A6"]);
  const chart2 = chart("Progetti per regione", `Dashboard!$I$${RG0}:$I$${RG0 + NREG}`, `Dashboard!$J$${RG0}:$J$${RG0 + NREG}`, []);
  const anchor = (id, c0, r0, c1, r1, nome) => `<xdr:twoCellAnchor><xdr:from><xdr:col>${c0}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r0}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>${c1}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r1}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>`
    + `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${id + 1}" name="${nome}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId${id}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>`;
  const drawing = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">`
    + anchor(1, 4, 7, 8, 23, "Grafico gruppi") + anchor(2, 11, 2, 17, 23, "Grafico regioni") + `</xdr:wsDr>`;

  /* --- stili --- */
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>`
    + `<fonts count="7"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>`
    + `<font><b/><sz val="16"/><color rgb="FF41525D"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FF41525D"/><name val="Calibri"/><family val="2"/></font>`
    + `<font><b/><sz val="16"/><color rgb="FF212529"/><name val="Calibri"/><family val="2"/></font><font><sz val="9"/><color rgb="FF6C757D"/><name val="Calibri"/><family val="2"/></font>`
    + `<font><b/><sz val="10"/><color rgb="FF6C757D"/><name val="Calibri"/><family val="2"/></font></fonts>`
    + `<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF41525D"/><bgColor indexed="64"/></patternFill></fill>`
    + `<fill><patternFill patternType="solid"><fgColor rgb="FFFFF4E0"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0F0F0"/><bgColor indexed="64"/></patternFill></fill></fills>`
    + `<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFDEE2E6"/></left><right style="thin"><color rgb="FFDEE2E6"/></right><top style="thin"><color rgb="FFDEE2E6"/></top><bottom style="thin"><color rgb="FFDEE2E6"/></bottom><diagonal/></border>`
    + `<border><left/><right/><top/><bottom style="medium"><color rgb="FFF39B00"/></bottom><diagonal/></border></borders>`
    + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="18">`
    + `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>`                                                                                                   // 0
    + `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>` // 1 intestazione Dati
    + `<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`                                                                           // 2 numero
    + `<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`                                                                         // 3 data
    + `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>`                                                                                   // 4 titolo
    + `<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>`                              // 5 etichetta
    + `<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>`            // 6 filtro
    + `<xf numFmtId="3" fontId="4" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment horizontal="left"/></xf>`        // 7 kpi
    + `<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>`                                                                                   // 8 nota
    + `<xf numFmtId="0" fontId="6" fillId="0" borderId="2" xfId="0" applyFont="1" applyBorder="1"/>`                                                                   // 9 sezione
    + `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>`               // 10 intestazione tabella
    + `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>`                                  // 11
    + `<xf numFmtId="3" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` // 12 filtro numero
    + `<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1"/>`                                                                                   // 13 etichetta kpi
    + `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>`                                                                                 // 14 cella tabella
    + `<xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>`                                                           // 15 numero tabella
    + `<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center"/></xf>`                          // 16 # elenco
    + `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>`                                                                                 // 17 elenco
    + `</cellXfs><cellStyles count="1"><cellStyle name="Normale" xfId="0" builtinId="0"/></cellStyles>`
    + `<dxfs count="3"><dxf><fill><patternFill><bgColor rgb="FFDCEBFB"/></patternFill></fill></dxf><dxf><fill><patternFill><bgColor rgb="FFFDE3D4"/></patternFill></fill></dxf><dxf><fill><patternFill><bgColor rgb="FFEDEDED"/></patternFill></fill></dxf></dxfs></styleSheet>`;
  // lo stile 8 della riga di intestazione dei calcoli (grigio) riusa la nota; l'elenco usa lo stile 17 con bordo

  /* --- cartella del pacchetto --- */
  const nomi = FILTRI.map(([nome], i) => `<definedName name="${nome}">Dashboard!$C$${R0 + i}</definedName>`).join("")
    + `<definedName name="fMin">Dashboard!$C$${RIGA_MIN}</definedName><definedName name="fCerca">Dashboard!$C$${RIGA_CERCA}</definedName>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
    + `<bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Dashboard" sheetId="1" r:id="rId1"/><sheet name="Dati" sheetId="2" r:id="rId2"/><sheet name="Liste" sheetId="3" state="hidden" r:id="rId3"/></sheets>`
    + `<definedNames>${nomi}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
  const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const file = [
    { nome: "[Content_Types].xml", testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
      + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
      + [1, 2, 3].map((i) => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")
      + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`
      + [1, 2].map((i) => `<Override PartName="/xl/charts/chart${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`).join("") + `</Types>` },
    { nome: "_rels/.rels", testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nome: "xl/workbook.xml", testo: workbook },
    { nome: "xl/_rels/workbook.xml.rels", testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + [1, 2, 3].map((i) => `<Relationship Id="rId${i}" Type="${REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`).join("") + `<Relationship Id="rId4" Type="${REL}/styles" Target="styles.xml"/></Relationships>` },
    { nome: "xl/styles.xml", testo: styles },
    { nome: "xl/worksheets/sheet1.xml", testo: sheetDash },
    { nome: "xl/worksheets/sheet2.xml", testo: sheetDati },
    { nome: "xl/worksheets/sheet3.xml", testo: sheetListe },
    { nome: "xl/worksheets/_rels/sheet1.xml.rels", testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/drawing" Target="../drawings/drawing1.xml"/></Relationships>` },
    { nome: "xl/drawings/drawing1.xml", testo: drawing },
    { nome: "xl/drawings/_rels/drawing1.xml.rels", testo: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/chart" Target="../charts/chart1.xml"/><Relationship Id="rId2" Type="${REL}/chart" Target="../charts/chart2.xml"/></Relationships>` },
    { nome: "xl/charts/chart1.xml", testo: chart1 },
    { nome: "xl/charts/chart2.xml", testo: chart2 },
  ];
  return zip(file);
}

/* ===== dalle liste dell'app alle righe di «Dati» ===== */
/* ordine: gruppo A, B, C; dentro il gruppo, valore decrescente; per ogni progetto prima le aziende in area. rub(pid, c) → {n,t,m} scritti a mano */
export function righeDati(progetti, { nomiGruppi, aset, rub, normReg, tsData, soloInArea }) {
  const ord = { A: 0, B: 1, C: 2 };
  const lista = progetti.slice().sort((a, b) => ord[a.tier] - ord[b.tier] || b.val - a.val);
  const out = []; let prog = 0;
  for (const p of lista) {
    prog++;
    const r = p.rep;
    const base = { gruppo: nomiGruppi[p.tier], id: p.id, titolo: r.TITOLO || "", val: p.val || 0, regione: normReg(r.REGIONE_C), prov: r.PR_C || "", comune: r.COMUNE_C || "", avanz: r.AVANZAMENTO || "",
      fase: r.FASE || "", data: tsData(r), fine: r.FINE_LAVORI || "", settore: r.SETTORE || "", bds: r.bds || "", cat: r.CATEGORIA || "", grande: p.grande ? "Sì" : "No", prog };
    const cs = (soloInArea ? p.inA : p.comps).slice().sort((a, b) => (aset.has(b.regKey) - aset.has(a.regKey)) || String(a.RUOLO || "").localeCompare(String(b.RUOLO || ""), "it"));
    if (!cs.length) { out.push({ ...base, area: "Nessuna azienda" }); continue; }
    for (const c of cs) {
      const m = rub(p.id, c) || {};
      out.push({ ...base, az: c.RAGSOC || "", ruolo: c.RUOLO || "", regAz: normReg(c.REGIONE_NOME), comuneAz: c.COMUNE_NOME || "", indirizzo: c.INDIR_NOME || "", cap: c.CAP_NOME || "",
        provAz: c.PROV_NOME || "", tel: c.TEL || "", email: c.EMAIL || "", web: c.WEB || "", piva: c.PIVA || "", area: aset.has(c.regKey) ? "In area" : "Fuori area",
        rifN: m.n || "", rifT: m.t || "", rifM: m.m || "" });
    }
  }
  return out;
}
