/*
 * Progetti in area (OBO Hub, solo amministratore, 16/12/2026) – calcoli e lettura dei file.
 * Nessun accesso alla rete e nessun dato nel repository: i file mensili del report 06-BI-505 (OBOBETT1__Mese_Anno.XLSX)
 * si caricano dal browser e restano nel browser. Le regole sono quelle delle query Power Query del report:
 *  - per ogni ID_PROGETTO si tengono solo le righe del mese più recente (mese e anno stanno nel nome del file);
 *  - Opportunita senza doppioni su ID_PROGETTO + NUM.
 * Tre gruppi per i progetti della tua area (regioni dei progetti + avanzamento scelto):
 *  A) almeno un'azienda nelle regioni delle aziende (dove puoi andare a trovarle);
 *  B) nessuna azienda in area, ma progetto importante (valore >= soglia, o GRANDE_PROGETTO se attivato);
 *  C) tutto il resto.
 * Le regole si cambiano qui, insieme al test (calcolo.test.js). Usato dal browser (app.js) e da node --test.
 */

export const MESI = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12 };

/* ===== testo e regioni ===== */
export const norm = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const normReg = (s) => String(s || "").replace(/^\s*\d+\s*/, "").replace(/[’‘`´]/g, "'").trim();
export const regKey = (s) => normReg(s).toLowerCase();
export const regOrd = (s) => { const m = /^\s*(\d+)/.exec(String(s || "")); return m ? +m[1] : 99; };
export const isGrande = (v) => { const s = String(v == null ? "" : v).trim().toLowerCase(); return s !== "" && !["no", "n", "0", "false", "null", "-", "non"].includes(s); };
export function parseDate(v) {
  if (v == null || v === "") return 0;
  if (/^\d+(\.\d+)?$/.test(String(v))) return Math.round((parseFloat(v) - 25569) * 86400000);
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(v));
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : 0;
}
/* mese e anno dal nome del file (OBOBETT1__Aprile_2026.XLSX), come fa la query del report; null se non si legge */
export function versioneDaNome(name) {
  const m = /_([A-Za-zÀ-ÿ]+)_(\d{4})\.xlsx$/i.exec(String(name || ""));
  if (m) { const mo = MESI[m[1].toLowerCase()]; if (mo) return Date.UTC(+m[2], mo - 1, 1); }
  return null;
}

/* ===== colonne usate (come nelle query del report) ===== */
export const COLS_OPP = ["ID_PROGETTO", "NUM", "TITOLO", "DESCRIZIONE", "GRANDE_PROGETTO", "COMUNE_C", "PR_C", "REGIONE_C", "DATA", "GENERE_COSTRUZIONE", "GENERE_COMMITTENZA", "APPALTO", "FINE_LAVORI", "REALIZZAZIONE", "STADIO", "FASE", "AVANZAMENTO", "SETTORE", "COD_CATEGORIA", "CATEGORIA", "VALORE_STIMATO"];
export const COLS_AZ = ["ID_PROGETTO", "NUM", "RUOLO", "RAGSOC", "PRESSO", "INDIR_NOME", "CAP_NOME", "COMUNE_NOME", "PROV_NOME", "REGIONE_NOME", "TEL", "EMAIL", "WEB", "PIVA"];
export const COLS_BDS = ["COD_CATEGORIA", "CATEGORIA", "SETTORE"];
const ALL_COLS = new Set([...COLS_OPP, ...COLS_AZ, ...COLS_BDS]);

/* ===== lettura xlsx senza librerie (zip + xml) ===== */
async function inflateRaw(u8) {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([u8]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function readZip(buf) {
  const dv = new DataView(buf);
  let i = buf.byteLength - 22;
  while (i >= 0 && dv.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error("Non è un file xlsx valido");
  const n = dv.getUint16(i + 10, true);
  let p = dv.getUint32(i + 16, true);
  const dec = new TextDecoder();
  const entries = new Map();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    entries.set(dec.decode(new Uint8Array(buf, p + 46, nl)), { method, csize, lho });
    p += 46 + nl + el + cl;
  }
  return {
    has: (nome) => entries.has(nome),
    async text(nome) {
      const e = entries.get(nome);
      if (!e) throw new Error("Parte mancante nel file: " + nome);
      const nl = dv.getUint16(e.lho + 26, true), el = dv.getUint16(e.lho + 28, true);
      const raw = new Uint8Array(buf, e.lho + 30 + nl + el, e.csize);
      return dec.decode(e.method === 0 ? raw : await inflateRaw(raw));
    },
  };
}
function decodeXml(s) {
  if (s.indexOf("&") < 0 && s.indexOf("_x") < 0) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, g) => {
    if (g[0] === "#") return String.fromCodePoint(g[1] === "x" ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10));
    return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[g];
  }).replace(/_x([0-9A-Fa-f]{4})_/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
}
const RE_T = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
function textOf(inner) {
  inner = inner.replace(/<rPh[\s\S]*?<\/rPh>/g, "");
  let out = "", m; RE_T.lastIndex = 0;
  while ((m = RE_T.exec(inner))) out += m[1];
  return decodeXml(out);
}
function parseSST(xml) {
  const out = [], re = /<si(?:\s[^>]*)?(?:\/>|>([\s\S]*?)<\/si>)/g; let m;
  while ((m = re.exec(xml))) out.push(m[1] ? textOf(m[1]) : "");
  return out;
}
const RE_CELLREF = /\br="([A-Z]+)\d+"/, RE_CELLT = /\bt="(\w+)"/, RE_V = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/;
function colIdx(a) { let n = 0; for (let i = 0; i < a.length; i++) n = n * 26 + a.charCodeAt(i) - 64; return n - 1; }
function cellVal(attrs, inner, sst) {
  if (inner == null) return undefined;
  const tm = RE_CELLT.exec(attrs), t = tm ? tm[1] : "";
  if (t === "inlineStr") return textOf(inner);
  const vm = RE_V.exec(inner);
  if (!vm) return undefined;
  const raw = vm[1];
  if (t === "s") return sst[+raw];
  if (t === "str") return decodeXml(raw);
  if (t === "b") return raw === "1" ? "TRUE" : "FALSE";
  if (t === "e") return undefined;
  const n = parseFloat(raw);
  return isNaN(n) ? decodeXml(raw) : n;
}
function parseSheet(xml, sst) {
  const rowRe = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g;
  const cellRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  let header = null, names = null, m;
  const rows = [];
  while ((m = rowRe.exec(xml))) {
    const body = m[1]; if (!body) continue;
    cellRe.lastIndex = 0;
    let c, seq = 0;
    if (!header) {
      header = [];
      while ((c = cellRe.exec(body))) {
        const rm = RE_CELLREF.exec(c[1]); const idx = rm ? colIdx(rm[1]) : seq; seq = idx + 1;
        const v = cellVal(c[1], c[2], sst);
        header[idx] = String(v == null ? "" : v).trim().toUpperCase();
      }
      names = header.map((h) => (ALL_COLS.has(h) ? h : null));
      continue;
    }
    const o = {}; let any = false;
    while ((c = cellRe.exec(body))) {
      const rm = RE_CELLREF.exec(c[1]); const idx = rm ? colIdx(rm[1]) : seq; seq = idx + 1;
      const nm = names[idx]; if (!nm) continue;
      const v = cellVal(c[1], c[2], sst);
      if (v !== undefined && v !== "") { o[nm] = v; any = true; }
    }
    if (any) rows.push(o);
  }
  return { header: header || [], rows };
}
function pulisciRiga(o, cols) {
  const r = {};
  for (const k of cols) {
    const v = o[k]; if (v === undefined) continue;
    if (k === "VALORE_STIMATO") r[k] = typeof v === "number" ? v : (Number(String(v).replace(/\./g, "").replace(",", ".")) || 0);
    else r[k] = typeof v === "number" ? String(v) : String(v).trim();
  }
  return r;
}
const pausa = () => new Promise((r) => setTimeout(r, 0));
/* legge un file xlsx (ArrayBuffer): fogli Opportunita e Aziende (e l'eventuale mappa BDS); il foglio Dettagli si salta */
export async function leggiXlsx(buf) {
  const zip = readZip(buf);
  const wb = await zip.text("xl/workbook.xml");
  const relsXml = zip.has("xl/_rels/workbook.xml.rels") ? await zip.text("xl/_rels/workbook.xml.rels") : "";
  const rels = new Map();
  for (const t of relsXml.match(/<Relationship\b[^>]*>/g) || []) {
    const id = /\bId="([^"]*)"/.exec(t), tg = /\bTarget="([^"]*)"/.exec(t);
    if (id && tg) rels.set(id[1], tg[1].startsWith("/") ? tg[1].slice(1) : "xl/" + tg[1]);
  }
  const sst = zip.has("xl/sharedStrings.xml") ? parseSST(await zip.text("xl/sharedStrings.xml")) : [];
  const out = { opp: [], az: [], bds: [], fogli: [] };
  let k = 0;
  for (const t of wb.match(/<sheet\b[^>]*>/g) || []) {
    k++;
    const nm = /\bname="([^"]*)"/.exec(t), rid = /\br:id="([^"]*)"/.exec(t);
    const nome = nm ? decodeXml(nm[1]) : "Foglio" + k;
    if (/^dettagli/i.test(nome)) continue;
    const path = rid && rels.get(rid[1]) ? rels.get(rid[1]) : "xl/worksheets/sheet" + k + ".xml";
    if (!zip.has(path)) continue;
    const { header, rows } = parseSheet(await zip.text(path), sst);
    const ha = (c) => header.includes(c);
    if (ha("ID_PROGETTO") && ha("TITOLO")) { for (const r of rows) out.opp.push(pulisciRiga(r, COLS_OPP)); out.fogli.push(nome + " → Opportunità"); }
    else if (ha("ID_PROGETTO") && ha("RAGSOC")) { for (const r of rows) out.az.push(pulisciRiga(r, COLS_AZ)); out.fogli.push(nome + " → Aziende"); }
    else if (ha("CATEGORIA") && ha("SETTORE") && !ha("ID_PROGETTO")) { for (const r of rows) out.bds.push(pulisciRiga(r, COLS_BDS)); out.fogli.push(nome + " → BDS"); }
    await pausa();
  }
  return out;
}

/* ===== più file: ultima versione per progetto ===== */
/* lista: [{ ver, opp, az, bds }] (ver = timestamp del mese del file) → { opp, az, bds } */
export function unisci(lista) {
  const oppMap = new Map(), azMap = new Map(); let bds = [];
  const tieni = (map, rows, ver) => {
    for (const r of rows) {
      const id = r.ID_PROGETTO; if (!id) continue;
      const cur = map.get(id);
      if (!cur || ver > cur.ver) map.set(id, { ver, rows: [r] });
      else if (ver === cur.ver) cur.rows.push(r);
    }
  };
  for (const f of lista) { tieni(oppMap, f.opp || [], f.ver); tieni(azMap, f.az || [], f.ver); if (f.bds && f.bds.length) bds = f.bds; }
  const opp = [], visti = new Set();
  for (const { rows } of oppMap.values()) for (const r of rows) {
    const k = r.ID_PROGETTO + "_" + (r.NUM == null ? "" : r.NUM);
    if (visti.has(k)) continue; visti.add(k); opp.push(r);
  }
  const az = []; for (const { rows } of azMap.values()) for (const r of rows) az.push(r);
  return { opp, az, bds };
}

/* ===== preparazione: campi derivati, aziende per progetto, elenchi dei filtri ===== */
const coll = new Intl.Collator("it", { numeric: true, sensitivity: "base" });
export const confronta = coll.compare;
export function preparaDati(grezzi, bdsMap) {
  const D = { opp: grezzi.opp, az: grezzi.az, bds: bdsMap || new Map(), azById: new Map(), opts: {} };
  const regs = new Map(), regsAz = new Map();
  for (const r of D.opp) {
    r.id = r.ID_PROGETTO; r.regKey = regKey(r.REGIONE_C);
    r.avKey = (r.AVANZAMENTO || "").trim().toLowerCase();
    r.dt = parseDate(r.DATA); r.val = r.VALORE_STIMATO || 0; r.bds = D.bds.get(r.CATEGORIA) || "";
    if (r.REGIONE_C && !regs.has(r.regKey)) regs.set(r.regKey, { name: normReg(r.REGIONE_C), ord: regOrd(r.REGIONE_C) });
  }
  const visti = new Set();
  for (const c of D.az) {
    c.regKey = regKey(c.REGIONE_NOME);
    const k = c.ID_PROGETTO + "|" + (c.RUOLO || "") + "|" + (c.RAGSOC || "") + "|" + (c.INDIR_NOME || "");
    if (visti.has(k)) continue; visti.add(k);
    if (!D.azById.has(c.ID_PROGETTO)) D.azById.set(c.ID_PROGETTO, []);
    D.azById.get(c.ID_PROGETTO).push(c);
    if (c.REGIONE_NOME && !regsAz.has(c.regKey)) regsAz.set(c.regKey, { name: normReg(c.REGIONE_NOME), ord: regOrd(c.REGIONE_NOME) });
  }
  for (const [k, v] of regs) if (!regsAz.has(k)) regsAz.set(k, v);
  const uniq = (f) => [...new Set(D.opp.map(f).filter(Boolean))].sort(coll.compare);
  const ruoli = new Set(); for (const c of D.az) if (c.RUOLO) ruoli.add(c.RUOLO);
  const ordina = (m) => [...m].sort((a, b) => a[1].ord - b[1].ord || coll.compare(a[1].name, b[1].name));
  D.opts = { avanz: uniq((r) => r.AVANZAMENTO), sett: uniq((r) => r.SETTORE), bds: uniq((r) => r.bds), cat: uniq((r) => r.CATEGORIA),
    roles: [...ruoli].sort(coll.compare), regProj: ordina(regs), regAz: ordina(regsAz) };
  return D;
}

/* ===== impostazioni di partenza ===== */
export const IMPOSTAZIONI = {
  avanz: "Appalto assegnato",
  avanzB: "",   // avanzamento dei progetti importanti con aziende tutte fuori area: "" = tutti, "__no" = solo quello sopra
  // le regioni del filtro del report 06-BI-505 (01, 02, 03, 20); la Lombardia si attiva con un clic
  regProj: ["valle d'aosta", "piemonte", "liguria", "sardegna"],
  azSame: true, regAz: [],
  sett: "", bds: "", cat: "", roles: [],
  soglia: 50000, grande: false, soloSopra: false, q: "",
};

/* ===== classificazione ===== */
export function calcola(D, st) {
  const pset = new Set(st.regProj), aset = new Set(st.azSame ? st.regProj : st.regAz), roles = new Set(st.roles);
  const q = norm(st.q), avk = String(st.avanz || "").toLowerCase();
  const avB = st.avanzB === "__no" ? null : String(st.avanzB || "").toLowerCase();   // "" = tutti gli avanzamenti, null = nessuno
  const byA = new Map(), byB = new Map();
  const aggiungi = (map, r, g) => {
    const p = map.get(r.id);
    if (!p) map.set(r.id, { id: r.id, rep: r, rows: 1, grande: g });
    else {
      p.rows++; if (g) p.grande = true;
      if (r.dt > p.rep.dt || (r.dt === p.rep.dt && (+r.NUM || 0) > (+p.rep.NUM || 0))) p.rep = r;
    }
  };
  for (const r of D.opp) {
    if (!pset.has(r.regKey)) continue;
    if (st.sett && r.SETTORE !== st.sett) continue;
    if (st.bds && r.bds !== st.bds) continue;
    if (st.cat && r.CATEGORIA !== st.cat) continue;
    const g = isGrande(r.GRANDE_PROGETTO);
    if (!avk || r.avKey === avk) aggiungi(byA, r, g);
    if (avB !== null && (avB === "" || r.avKey === avB)) aggiungi(byB, r, g);
  }
  // progetti che hanno una riga con l'avanzamento scelto: gruppi A, B, C; gli altri avanzamenti (es. Programmazione) possono solo essere B
  const byId = new Map(byA);
  for (const [id, p] of byB) if (!byId.has(id)) { p.soloB = true; byId.set(id, p); }
  const list = [], tot = { A: { n: 0, v: 0 }, B: { n: 0, v: 0 }, C: { n: 0, v: 0 } }; let grandeExtra = 0;
  for (const p of byId.values()) {
    const rep = p.rep;
    let comps = D.azById.get(p.id) || [];
    if (roles.size) comps = comps.filter((c) => roles.has(c.RUOLO || ""));
    if (q) {
      const hay = norm(p.id + " " + (rep.TITOLO || "") + " " + (rep.COMUNE_C || "") + " " + comps.map((c) => c.RAGSOC).join(" "));
      if (!hay.includes(q)) continue;
    }
    const inA = [], outA = [];
    for (const c of comps) (aset.has(c.regKey) ? inA : outA).push(c);
    const byVal = rep.val >= st.soglia, important = byVal || (st.grande && p.grande);
    if (st.soloSopra && !important) continue;   // «mostra solo i progetti sopra la soglia»: vale per tutti i gruppi
    let tier;
    if (p.soloB) { if (inA.length || !outA.length || !important) continue; tier = "B"; }
    else tier = inA.length ? "A" : (important ? "B" : "C");
    if (tier !== "A" && !byVal && p.grande && !st.grande) grandeExtra++;
    tot[tier].n++; tot[tier].v += rep.val;
    list.push({ id: p.id, rep, val: rep.val, comps, inA, outA, tier, important, grande: p.grande, rows: p.rows, altroAvanz: !!p.soloB });
  }
  return { list, tot, grandeExtra, aset, total: list.length };
}

const ORDINATORI = {
  val: (p) => p.val,
  titolo: (p) => norm(p.rep.TITOLO),
  luogo: (p) => norm(normReg(p.rep.REGIONE_C) + " " + (p.rep.COMUNE_C || "")),
  avanz: (p) => norm((p.rep.AVANZAMENTO || "") + (p.rep.FASE || "")),
  data: (p) => p.rep.dt, fine: (p) => p.rep.FINE_LAVORI || "", bds: (p) => norm(p.rep.bds || p.rep.SETTORE),
  az: (p) => p.inA.length * 1000 + p.comps.length,
};
export function ordina(list, sort) {
  const f = ORDINATORI[sort.k] || ORDINATORI.val;
  return list.slice().sort((a, b) => { const x = f(a), y = f(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir || (b.val - a.val); });
}

/* aziende in area dei progetti dati, raggruppate (partita IVA, altrimenti nome + comune) */
export function chiaveAzienda(c) {
  return c.PIVA ? "p" + c.PIVA : "n" + norm((c.RAGSOC || "") + "|" + (c.COMUNE_NOME || "")).replace(/[^a-z0-9|]/g, "");
}
export function raggruppaAziende(list) {
  const m = new Map();
  for (const p of list) for (const c of p.inA) {
    const k = chiaveAzienda(c); let e = m.get(k);
    if (!e) { e = { k, c, projs: new Map(), ruoli: new Set() }; m.set(k, e); }
    e.ruoli.add(c.RUOLO || "–");
    const pe = e.projs.get(p.id) || { p, ruoli: new Set() }; pe.ruoli.add(c.RUOLO || "–"); e.projs.set(p.id, pe);
  }
  return [...m.values()].map((e) => ({ ...e, n: e.projs.size, val: [...e.projs.values()].reduce((s, x) => s + x.p.val, 0) }))
    .sort((a, b) => b.val - a.val || b.n - a.n);
}

/* tutte le aziende (in area e fuori area) dei progetti dati, ognuna con i suoi lavori: la vista «al contrario» (per azienda).
 * Prima le aziende in area, poi quelle con più progetti, poi per valore. */
export function raggruppaTutte(list, aset) {
  const m = new Map();
  for (const p of list) for (const c of p.comps) {
    const k = chiaveAzienda(c); let e = m.get(k);
    if (!e) { e = { k, c, inArea: aset.has(c.regKey), projs: new Map(), ruoli: new Set() }; m.set(k, e); }
    if (aset.has(c.regKey)) e.inArea = true;
    e.ruoli.add(c.RUOLO || "–");
    const pe = e.projs.get(p.id) || { p, ruoli: new Set() }; pe.ruoli.add(c.RUOLO || "–"); e.projs.set(p.id, pe);
  }
  return [...m.values()].map((e) => ({ ...e, n: e.projs.size, val: [...e.projs.values()].reduce((s, x) => s + x.p.val, 0) }))
    .sort((a, b) => (b.inArea - a.inArea) || b.n - a.n || b.val - a.val || String(a.c.RAGSOC || "").localeCompare(String(b.c.RAGSOC || ""), "it"));
}
