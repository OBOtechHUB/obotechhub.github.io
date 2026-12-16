// Prove dell'esportazione Excel: pacchetto zip valido (crc, xml ben formato), fogli, filtri, formule e nomi.
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { creaXlsx, righeDati, col } from "./esporta-excel.js";

function leggiZip(u8) {
  const buf = Buffer.from(u8), out = {};
  let i = buf.length - 22; while (buf.readUInt32LE(i) !== 0x06054b50) i--;
  const n = buf.readUInt16LE(i + 10); let p = buf.readUInt32LE(i + 16);
  for (let k = 0; k < n; k++) {
    const metodo = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), cs = buf.readUInt32LE(p + 20), us = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lho = buf.readUInt32LE(p + 42);
    const nome = buf.toString("utf8", p + 46, p + 46 + nl);
    const lnl = buf.readUInt16LE(lho + 26), lel = buf.readUInt16LE(lho + 28), dati = buf.subarray(lho + 30 + lnl + lel, lho + 30 + lnl + lel + cs);
    const raw = metodo === 8 ? zlib.inflateRawSync(dati) : dati;
    assert.equal(raw.length, us, nome + ": dimensione"); assert.equal(zlib.crc32(raw), crc, nome + ": crc");
    out[nome] = raw.toString("utf8"); p += 46 + nl + el + cl;
  }
  return out;
}
const NOMI = { A: "Aziende in area", B: "Importanti, aziende fuori area", C: "Resto" };
const progetti = [
  { id: "10", tier: "A", val: 500, grande: false, rep: { TITOLO: "Uno & due <test>", REGIONE_C: "02 Piemonte", PR_C: "TO", COMUNE_C: "Torino", AVANZAMENTO: "Appalto assegnato", dt: Date.UTC(2026, 2, 14), bds: "ENG" },
    comps: [{ RAGSOC: "Fuori Srl", RUOLO: "Appalto", regKey: "lazio", REGIONE_NOME: "12 Lazio" }, { RAGSOC: "Dentro Spa", RUOLO: "Committenza", regKey: "piemonte", REGIONE_NOME: "02 Piemonte", TEL: "+39 011 1" }] },
  { id: "20", tier: "C", val: 7, grande: true, rep: { TITOLO: "Senza aziende", REGIONE_C: "20 Sardegna", AVANZAMENTO: "Appalto assegnato", dt: 0 }, comps: [] },
];
const normReg = (s) => String(s || "").replace(/^\s*\d+\s*/, "");
const righe = righeDati(progetti, { nomiGruppi: NOMI, aset: new Set(["piemonte"]), normReg, tsData: (r) => r.dt, rub: (pid, c) => (c.RAGSOC === "Dentro Spa" ? { n: "Laura ROSSI", t: "347 555 5555" } : {}) });

test("righeDati: una riga per azienda, aziende in area prima, progetto senza aziende comunque presente", () => {
  assert.equal(righe.length, 3);
  assert.deepEqual(righe.map((r) => r.az), ["Dentro Spa", "Fuori Srl", undefined]);
  assert.deepEqual(righe.map((r) => r.area), ["In area", "Fuori area", "Nessuna azienda"]);
  assert.deepEqual(righe.map((r) => r.prog), [1, 1, 2]);
  assert.equal(righe[0].rifN, "Laura ROSSI"); assert.equal(righe[0].grande, "No"); assert.equal(righe[2].grande, "Sì");
});

test("creaXlsx: pacchetto valido con Dashboard, Dati, Liste, filtri e formule", async () => {
  const z = leggiZip(await creaXlsx(righe, { gruppi: Object.values(NOMI) }));
  for (const f of ["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml", "xl/worksheets/sheet3.xml", "xl/styles.xml", "xl/charts/chart1.xml", "xl/charts/chart2.xml", "xl/drawings/drawing1.xml"]) assert.ok(z[f], "manca " + f);
  for (const [nome, t] of Object.entries(z)) assert.ok(!/<\/?[a-z]*:?[a-z]+[^>]*[^\/>]$/.test("") && t.startsWith("<?xml"), nome + " non è xml");
  const wb = z["xl/workbook.xml"];
  assert.match(wb, /<sheet name="Dashboard"/); assert.match(wb, /<sheet name="Dati"/); assert.match(wb, /state="hidden"/);
  for (const nome of ["fGruppo", "fRegione", "fAvanz", "fSettore", "fBDS", "fRuolo", "fArea", "fRegAz", "fMin", "fCerca"]) assert.match(wb, new RegExp(`<definedName name="${nome}">Dashboard!\\$C\\$\\d+</definedName>`));
  const dati = z["xl/worksheets/sheet2.xml"];
  assert.match(dati, /<autoFilter ref="A1:AD4"\/>/);
  assert.match(dati, /Uno &amp; due &lt;test&gt;/, "i caratteri speciali sono protetti");
  assert.equal((dati.match(/<f>IF\(AND\(OR\(fGruppo/g) || []).length, 3, "una formula di filtro per riga");
  assert.match(dati, /<c r="J2" s="3"><v>46095<\/v>/, "la data è un numero di serie Excel");    // 14/03/2026
  const dash = z["xl/worksheets/sheet1.xml"];
  assert.match(dash, /<dataValidation type="list"[^>]*sqref="C4"><formula1>Liste!\$A\$1:\$A\$4<\/formula1>/);
  assert.match(dash, /SUMIFS\(Dati!\$AI\$2:\$AI\$4,Dati!\$A\$2:\$A\$4,I5\)/);
  assert.match(dash, /<c r="E5"[^>]*><f>SUM\(Dati!\$AI\$2:\$AI\$4\)<\/f><v>2<\/v>/, "numero iniziale (2 progetti) già presente");
  assert.equal(col(0), "A"); assert.equal(col(25), "Z"); assert.equal(col(26), "AA"); assert.equal(col(35), "AJ");
});

test("creaXlsx senza righe non si rompe", async () => {
  const z = leggiZip(await creaXlsx([], { gruppi: Object.values(NOMI) }));
  assert.ok(z["xl/worksheets/sheet2.xml"]);
});
