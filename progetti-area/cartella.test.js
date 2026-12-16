// Prove della lettura della cartella con una cartella finta (niente rete, niente file veri).
import test from "node:test";
import assert from "node:assert/strict";
import { scansiona, leggiCartella } from "./cartella.js";
import { versioneDaNome } from "./calcolo.js";

const file = (nome, contenuto, mod) => ({ kind: "file", nome, getFile: async () => Object.assign(new Blob([contenuto]), { name: nome, lastModified: mod }) });
const cartella = (voci) => ({ kind: "directory", async *entries() { for (const v of voci) yield [v.nome, v]; } });
const dir = (nome, voci) => Object.assign(cartella(voci), { nome });
const albero = () => cartella([
  file("OBOBETT1__Marzo_2026.XLSX", "aaa", 1000),
  file("~$OBOBETT1__Aprile_2026.XLSX", "tmp", 1),
  file("note.txt", "x", 1),
  file("Altro_report.xlsx", "x", 1),
  file("OBOBETTE__Agosto_2025.XLSX", "ee", 700),
  dir("File incrementali", [file("OBOBETT1__Aprile_2026.XLSX", "bbbb", 2000), dir("a", [dir("b", [dir("c", [file("OBOBETT1__Maggio_2026.XLSX", "profondo", 1)])])])]),
  dir("Altro", [file("Transcodifica_Categorie_BDS.xlsx", "bds", 500)]),
]);
const memoria = () => { const m = new Map(); return { m, get: async (k) => m.get(k), set: async (k, v) => { m.set(k, v); } }; };

test("scansiona: trova mensili e BDS, salta temporanei e cartelle troppo profonde", async () => {
  const r = await scansiona(albero());
  assert.deepEqual(r.mensili.map((x) => x.nome).sort(), ["OBOBETT1__Aprile_2026.XLSX", "OBOBETT1__Marzo_2026.XLSX", "OBOBETTE__Agosto_2025.XLSX"]);
  assert.deepEqual(r.bds.map((x) => x.nome), ["Transcodifica_Categorie_BDS.xlsx"]);
  assert.deepEqual(r.altri, ["Altro_report.xlsx"], "i file Excel con altri nomi si segnalano, non si leggono");
});

test("leggiCartella: rilegge solo i file nuovi o cambiati", async () => {
  const cache = memoria(); let chiamate = 0;
  const leggi = async (buf) => { chiamate++; return { opp: [{ ID_PROGETTO: "1", n: buf.byteLength }], az: [], bds: [{ CATEGORIA: "C", SETTORE: "S" }], fogli: ["x"] }; };
  const opz = { cache, leggi, versione: versioneDaNome };
  let r = await leggiCartella(albero(), opz);
  assert.equal(r.trovati, 3); assert.equal(r.letti, 3); assert.equal(chiamate, 4, "due mensili + il BDS");
  assert.deepEqual(r.lista.map((x) => x.nome), ["OBOBETT1__Aprile_2026.XLSX", "OBOBETT1__Marzo_2026.XLSX", "OBOBETTE__Agosto_2025.XLSX"]);
  assert.equal(r.lista[0].ver, Date.UTC(2026, 3, 1));
  assert.equal(r.bds.length, 1);
  r = await leggiCartella(albero(), opz);
  assert.equal(r.letti, 0); assert.equal(r.riusati, 3); assert.equal(chiamate, 4, "seconda volta: niente da rileggere");
  const modificata = cartella([file("OBOBETT1__Marzo_2026.XLSX", "aaaNUOVO", 3000)]);
  r = await leggiCartella(modificata, opz);
  assert.equal(r.letti, 1); assert.equal(chiamate, 5);
});
