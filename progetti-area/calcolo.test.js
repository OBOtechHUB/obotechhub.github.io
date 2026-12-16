// Prove dei calcoli di «Progetti in area» (si lanciano da sole prima di ogni pubblicazione: node --test).
// Se una regola cambia apposta (gruppi A/B/C, ultima versione per progetto, importanti) si aggiorna qui nello stesso lavoro.
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { versioneDaNome, normReg, regKey, parseDate, isGrande, leggiXlsx, unisci, preparaDati, calcola, ordina, raggruppaAziende, raggruppaTutte, IMPOSTAZIONI } from "./calcolo.js";

/* ---- xlsx minimo costruito qui (zip + xml), senza file nel repository ---- */
function zip(files) {
  const parti = [], centrale = []; let off = 0;
  for (const [nome, testo] of Object.entries(files)) {
    const dati = Buffer.from(testo), comp = zlib.deflateRawSync(dati), nb = Buffer.from(nome);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(dati.length, 22); lh.writeUInt16LE(nb.length, 26);
    parti.push(lh, nb, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(dati.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    centrale.push(ch, nb);
    off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(centrale), fine = Buffer.alloc(22);
  fine.writeUInt32LE(0x06054b50, 0); fine.writeUInt16LE(centrale.length / 2, 8); fine.writeUInt16LE(centrale.length / 2, 10);
  fine.writeUInt32LE(cd.length, 12); fine.writeUInt32LE(off, 16);
  const tutto = Buffer.concat([...parti, cd, fine]);
  return tutto.buffer.slice(tutto.byteOffset, tutto.byteOffset + tutto.length);
}
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const lettera = (i) => String.fromCharCode(65 + i);
function foglio(righe, condivise) {
  const riga = (r, n) => `<row r="${n}">` + r.map((v, i) => {
    const ref = lettera(i) + n;
    if (v === null || v === undefined) return `<c r="${ref}"/>`;
    if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
    if (condivise) { let k = condivise.indexOf(v); if (k < 0) k = condivise.push(v) - 1; return `<c r="${ref}" t="s"><v>${k}</v></c>`; }
    return `<c r="${ref}" t="inlineStr"><is><t>${esc(v)}</t></is></c>`;
  }).join("") + "</row>";
  return `<worksheet><sheetData>${righe.map((r, i) => riga(r, i + 1)).join("")}</sheetData></worksheet>`;
}
function xlsx({ opp, az, bds }) {
  const sst = [];
  const files = {
    "xl/workbook.xml": `<workbook><sheets>${opp ? '<sheet name="Opportunita" sheetId="1" r:id="rId1"/>' : ""}${az ? '<sheet name="Aziende" sheetId="2" r:id="rId2"/>' : ""}<sheet name="Dettagli" sheetId="3" r:id="rId3"/>${bds ? '<sheet name="Foglio1" sheetId="4" r:id="rId4"/>' : ""}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Target="worksheets/sheet4.xml"/></Relationships>`,
  };
  if (opp) files["xl/worksheets/sheet1.xml"] = foglio(opp, sst);   // testi condivisi (come Excel)
  if (az) files["xl/worksheets/sheet2.xml"] = foglio(az, null);     // testi inline
  if (bds) files["xl/worksheets/sheet4.xml"] = foglio(bds, null);
  files["xl/sharedStrings.xml"] = `<sst>${sst.map((t) => `<si><t>${esc(t)}</t></si>`).join("")}<si/></sst>`;
  return zip(files);   // il foglio Dettagli non c'è: se il lettore lo aprisse darebbe errore
}
const OPP_H = ["ID_PROGETTO", "NUM", "TITOLO", "REGIONE_C", "AVANZAMENTO", "VALORE_STIMATO", "DATA", "GRANDE_PROGETTO", "COMUNE_C", "CATEGORIA", "SETTORE"];
const AZ_H = ["ID_PROGETTO", "NUM", "RUOLO", "RAGSOC", "REGIONE_NOME", "PIVA", "COMUNE_NOME"];
const AS = "Appalto assegnato";
const o = (id, num, tit, reg, av, val, data = "15/03/2026", grande = null) => [id, num, tit, reg, av, val, data, grande, "Comune", "Cat A", "ENG"];
const a = (id, num, ruolo, rag, reg, piva = null) => [id, num, ruolo, rag, reg, piva, "Comune " + rag];

/* dati: due mesi, stesso progetto in versioni diverse */
const MARZO = { opp: [OPP_H, o(1, 1, "P1 vecchio", "02 Piemonte", "Allestimento cantiere", 700000), o(9, 90, "Solo marzo", "20 Sardegna", AS, 60000)],
  az: [AZ_H, a(1, 1, "Appalto", "Vecchia Srl", "04 Lombardia"), a(9, 90, "Appalto", "Solo Marzo Spa", "20 Sardegna", "IT9")] };
const APRILE = { opp: [OPP_H,
    o(1, 2, "P1 Tunnel & co", "02 Piemonte", AS, 743437),
    o(1, 3, "P1 riga vecchia", "02 Piemonte", AS, 1, "01/01/2025"),
    o(2, 4, "P2 Ospedale", "03 Liguria", AS, 520000),
    o(3, 5, "P3 Capannone", "20 Sardegna", AS, 10000),
    o(4, 6, "P4 piccolo grande", "01 Valle d’Aosta", AS, 2000, "15/03/2026", "SI"),
    o(5, 7, "P5 Lombardia", "04 Lombardia", AS, 90000),
    o(6, 8, "P6 non assegnato", "02 Piemonte", "Allestimento cantiere", 90000)],
  az: [AZ_H,
    a(1, 2, "Appalto", "Alfa Costruzioni", "02 Piemonte", "IT1"), a(1, 2, "Appalto", "Alfa Costruzioni", "02 Piemonte", "IT1"),
    a(1, 2, "Committenza", "Ente Lombardo", "04 Lombardia", "IT2"),
    a(2, 4, "Appalto", "Beta Lombarda", "04 Lombardia", "IT3"), a(2, 4, "Progettazione", "Estera Ltd", "21 Estero"),
    a(3, 5, "Appalto", "Gamma Veneta", "06 Veneto", "IT4"),
    a(5, 7, "Appalto", "Delta Piemonte", "02 Piemonte", "IT5"), a(6, 8, "Appalto", "Epsilon", "02 Piemonte", "IT6")] };

async function dati() {
  const m = await leggiXlsx(xlsx(MARZO)), ap = await leggiXlsx(xlsx(APRILE));
  const U = unisci([{ ver: versioneDaNome("OBOBETT1__Marzo_2026.XLSX"), ...m }, { ver: versioneDaNome("OBOBETT1__Aprile_2026.XLSX"), ...ap }]);
  return preparaDati(U, new Map([["Cat A", "Infrastructure"]]));
}
const ids = (R, t) => R.list.filter((p) => p.tier === t).map((p) => p.id).sort();
const imp = (extra) => ({ ...IMPOSTAZIONI, regAz: IMPOSTAZIONI.regProj.slice(), ...extra });

test("nomi e date", () => {
  assert.equal(versioneDaNome("OBOBETT1__Aprile_2026.XLSX"), Date.UTC(2026, 3, 1));
  assert.equal(versioneDaNome("export.xlsx"), null);
  assert.equal(regKey("01 Valle d’Aosta"), "valle d'aosta");
  assert.equal(normReg("21 Estero"), "Estero");
  assert.equal(parseDate("15/03/2026"), Date.UTC(2026, 2, 15));
  assert.equal(isGrande("SI"), true); assert.equal(isGrande(""), false); assert.equal(isGrande("No"), false);
});

test("lettura xlsx: testi condivisi e inline, entità, foglio Dettagli saltato", async () => {
  const w = await leggiXlsx(xlsx(APRILE));
  assert.equal(w.opp.length, 7); assert.equal(w.az.length, 8);
  assert.equal(w.opp[0].TITOLO, "P1 Tunnel & co");
  assert.equal(w.opp[0].VALORE_STIMATO, 743437);
  assert.equal(w.opp[0].ID_PROGETTO, "1"); assert.equal(typeof w.opp[0].NUM, "string");
  assert.deepEqual(w.fogli, ["Opportunita → Opportunità", "Aziende → Aziende"]);
  const b = await leggiXlsx(xlsx({ bds: [["COD_CATEGORIA", "CATEGORIA", "SETTORE"], ["C1", "Cat A", "Infrastructure"]] }));
  assert.deepEqual(b.bds, [{ COD_CATEGORIA: "C1", CATEGORIA: "Cat A", SETTORE: "Infrastructure" }]);
});

test("ultima versione per progetto (come la query del report)", async () => {
  const D = await dati();
  const p1 = D.opp.filter((r) => r.id === "1");
  assert.deepEqual(p1.map((r) => r.NUM).sort(), ["2", "3"], "del progetto 1 restano solo le righe di aprile");
  assert.ok(D.opp.some((r) => r.id === "9"), "un progetto presente solo a marzo resta con i dati di marzo");
  assert.equal((D.azById.get("1") || []).filter((c) => c.RAGSOC === "Alfa Costruzioni").length, 1, "azienda doppia contata una volta");
  assert.ok(!(D.azById.get("1") || []).some((c) => c.RAGSOC === "Vecchia Srl"), "le aziende di marzo sono sostituite da quelle di aprile");
});

test("gruppi A, B, C con le impostazioni di partenza", async () => {
  const R = calcola(await dati(), imp());
  assert.deepEqual(ids(R, "A"), ["1", "9"]);   // 1: Alfa in Piemonte; 9: solo marzo, azienda sarda
  assert.deepEqual(ids(R, "B"), ["2"]);        // importante (520000 >= 50000), aziende lombarde ed estere
  assert.deepEqual(ids(R, "C"), ["3", "4"]);   // sotto soglia / nessuna azienda
  assert.equal(R.total, 5);                    // 5 (Lombardia) e 6 (Allestimento, azienda in area) restano fuori
  const p1 = R.list.find((p) => p.id === "1");
  assert.equal(p1.val, 743437, "vale la riga più recente (data), non la più vecchia");
  assert.equal(p1.inA.length, 1); assert.equal(p1.outA.length, 1);
  assert.equal(R.tot.A.v, 743437 + 60000);
  assert.equal(R.grandeExtra, 1);              // il progetto 4 sarebbe importante con GRANDE_PROGETTO
});

test("impostazioni: GRANDE_PROGETTO, Lombardia, aziende e ruoli, ricerca", async () => {
  const D = await dati();
  assert.deepEqual(ids(calcola(D, imp({ grande: true })), "B"), ["2", "4"]);
  const lomb = calcola(D, imp({ regProj: [...IMPOSTAZIONI.regProj, "lombardia"], regAz: [...IMPOSTAZIONI.regProj, "lombardia"] }));
  assert.deepEqual(ids(lomb, "A"), ["1", "2", "5", "9"]);
  const soloAz = calcola(D, imp({ azSame: false, regAz: [...IMPOSTAZIONI.regProj, "lombardia"] }));
  assert.deepEqual(ids(soloAz, "A"), ["1", "2", "9"]); assert.ok(!soloAz.list.some((p) => p.id === "5"));
  const ruolo = calcola(D, imp({ roles: ["Committenza"] }));
  assert.deepEqual(ids(ruolo, "B"), ["1", "2", "9"], "con il solo ruolo Committenza: 1 ha solo l'ente lombardo, 2 e 9 nessuna azienda ma valori sopra soglia");
  assert.deepEqual(calcola(D, imp({ q: "alfa" })).list.map((p) => p.id), ["1"]);
  assert.deepEqual(calcola(D, imp({ avanz: "" })).list.map((p) => p.id).sort(), ["1", "2", "3", "4", "6", "9"]);
  assert.deepEqual(calcola(D, imp({ soglia: 1000000 })).list.filter((p) => p.tier === "B").map((p) => p.id), []);
});

test("importanti con aziende fuori area: valgono anche gli altri avanzamenti (es. Programmazione)", async () => {
  const m = await leggiXlsx(xlsx({ opp: [OPP_H, o(7, 70, "Tav Avigliana", "02 Piemonte", "Programmazione", 3000000), o(8, 80, "Prog. piccolo", "02 Piemonte", "Programmazione", 1000), o(10, 100, "Prog. con azienda in area", "02 Piemonte", "Programmazione", 3000000)],
    az: [AZ_H, a(7, 70, "Progettazione", "FS Engineering", "12 Lazio"), a(7, 70, "Committenza", "RFI", "12 Lazio"), a(8, 80, "Appalto", "Piccola", "12 Lazio"), a(10, 100, "Appalto", "Locale", "02 Piemonte")] }));
  const D = preparaDati(unisci([{ ver: 1, ...m }]), new Map());
  const R = calcola(D, imp());
  assert.deepEqual(ids(R, "B"), ["7"]);                        // importante, aziende solo nel Lazio
  assert.ok(R.list.find((p) => p.id === "7").altroAvanz);
  assert.ok(!R.list.some((p) => p.id === "8" || p.id === "10"), "sotto soglia o con azienda in area: non sono assegnati, quindi fuori");
  assert.deepEqual(ids(calcola(D, imp({ avanzB: "__no" })), "B"), [], "con «solo quello sopra» non compare");
  assert.deepEqual(ids(calcola(D, imp({ avanzB: "Programmazione" })), "B"), ["7"]);
  assert.deepEqual(ids(calcola(D, imp({ avanzB: "Altro" })), "B"), []);
});

test("«solo sopra la soglia» filtra anche le aziende in area", async () => {
  const D = await dati();
  const R = calcola(D, imp({ soloSopra: true, soglia: 600000 }));
  assert.deepEqual(R.list.map((p) => p.id), ["1"], "restano solo i progetti da almeno 600.000: il 1 vale 743.437, il 2 vale 520.000");
  assert.equal(calcola(D, imp({ soloSopra: false, soglia: 600000 })).total, 5, "senza la spunta l'elenco in area è completo");
});

test("ordinamento e aziende da visitare", async () => {
  const R = calcola(await dati(), imp());
  assert.deepEqual(ordina(R.list, { k: "val", dir: -1 }).map((p) => p.id), ["1", "2", "9", "3", "4"]);
  const az = raggruppaAziende(R.list.filter((p) => p.tier === "A"));
  assert.deepEqual(az.map((e) => e.c.RAGSOC), ["Alfa Costruzioni", "Solo Marzo Spa"]);
  assert.equal(az[0].n, 1); assert.equal(az[0].val, 743437);
});

test("raggruppaTutte: ogni azienda con i suoi progetti, in area prima, i tre gruppi insieme", () => {
  const aset = new Set(["piemonte"]);
  const az = (nome, reg, piva) => ({ RAGSOC: nome, PIVA: piva, regKey: reg, RUOLO: "Appalto" });
  const A = az("Alfa", "piemonte", "1"), L = az("Lazio Srl", "lazio", "2"), B = az("Beta", "piemonte", "3");
  const p = (id, tier, val, comps) => ({ id, tier, val, comps, inA: comps.filter((c) => aset.has(c.regKey)), outA: comps.filter((c) => !aset.has(c.regKey)) });
  const l = raggruppaTutte([p("1", "A", 100, [A, L]), p("2", "B", 500, [L]), p("3", "A", 50, [A, B]), p("4", "C", 10, [])], aset);
  assert.deepEqual(l.map((e) => e.c.RAGSOC), ["Alfa", "Beta", "Lazio Srl"], "in area prima (Alfa ha 2 progetti), poi fuori area");
  assert.deepEqual(l.map((e) => e.n), [2, 1, 2]);
  assert.equal(l[2].inArea, false); assert.equal(l[2].val, 600); assert.deepEqual([...l[2].projs.keys()].sort(), ["1", "2"]);
  assert.equal(l[0].val, 150);
});
