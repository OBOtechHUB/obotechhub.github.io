import test from "node:test";
import assert from "node:assert/strict";
import { normalizza, unisci, imposta, togli, aggiungiCopia, suggerimenti, attive, perExcel } from "./rubrica.js";

test("il vecchio formato diventa una persona; il nuovo resta com'è", () => {
  const n = normalizza({ c: { a: { n: "Laura ROSSI", t: "347 555 5555" } }, r: { "1|a": { n: "Mario BIANCHI", a: "alfa" }, "2|b": { x: 1 } } });
  assert.deepEqual(attive(n.c.a).map((p) => p.n), ["Laura ROSSI"]); assert.equal(n.c.a.p[0].i, "legacy");
  assert.equal(n.r["1|a"].a, "alfa"); assert.equal(n.r["2|b"], undefined);
  assert.deepEqual(normalizza(n), n);
});

test("più persone sulla stessa riga; svuotare una persona la toglie; togli non cancella", () => {
  const r = { c: {}, r: {} };
  const a = imposta(r, "r", "10|pX", "", "n", "Laura ROSSI", "alfa");
  imposta(r, "r", "10|pX", a, "t", "347 555 5555", "alfa");
  const b = imposta(r, "r", "10|pX", "", "n", "Mario BIANCHI", "alfa");
  assert.deepEqual(attive(r.r["10|pX"]).map((p) => p.n), ["Laura ROSSI", "Mario BIANCHI"]); assert.notEqual(a, b);
  togli(r, "r", "10|pX", b); assert.equal(attive(r.r["10|pX"]).length, 1); assert.equal(r.r["10|pX"].p.length, 2, "la persona tolta resta registrata");
  imposta(r, "r", "10|pX", a, "n", "", "alfa"); imposta(r, "r", "10|pX", a, "t", "", "alfa"); assert.equal(attive(r.r["10|pX"]).length, 0);
  assert.equal(imposta(r, "r", "11|pX", "", "n", "", "alfa"), "", "campo vuoto su riga nuova non crea niente"); assert.equal(r.r["11|pX"], undefined);
});

test("suggerimenti: persone già indicate per la stessa azienda in altri progetti, senza duplicati e senza chi è già qui", () => {
  const r = { c: {}, r: {} };
  const l = imposta(r, "r", "1|pX", "", "n", "Laura ROSSI", "alfa"); imposta(r, "r", "1|pX", l, "t", "347 555 5555", "alfa");
  imposta(r, "r", "2|pX", "", "n", "Mario BIANCHI", "alfa");
  imposta(r, "r", "9|pAltra", "", "n", "Giulia VERDI", "beta");
  const s = suggerimenti(r, { scope: "r", key: "3|pX", ckey: "pX", nomeAz: "alfa" });
  assert.deepEqual(s.map((p) => p.n).sort(), ["Laura ROSSI", "Mario BIANCHI"], "solo l'azienda giusta");
  aggiungiCopia(r, "r", "3|pX", s.find((p) => p.n === "Laura ROSSI"), "alfa");
  assert.deepEqual(suggerimenti(r, { scope: "r", key: "3|pX", ckey: "pX", nomeAz: "alfa" }).map((p) => p.n), ["Mario BIANCHI"], "chi è già sulla riga non si ripropone");
  // anche se la chiave dell'azienda è cambiata, il nome la ritrova
  assert.equal(suggerimenti(r, { scope: "r", key: "4|pNUOVA", ckey: "pNUOVA", nomeAz: "alfa" }).length, 2);
  // persone a livello di azienda sono suggerimenti per le righe
  imposta(r, "c", "pX", "", "n", "Paolo NERI"); assert.ok(suggerimenti(r, { scope: "r", key: "5|pX", ckey: "pX", nomeAz: "alfa" }).some((p) => p.n === "Paolo NERI"));
});

test("unione tra dispositivi: vince la modifica più recente per persona, le tolte restano tolte, i campi non si perdono", () => {
  const A = { c: {}, r: { "1|a": { a: "alfa", p: [{ i: "x1", n: "Laura ROSSI", t: "", m: "", u: 100 }, { i: "x2", n: "Mario BIANCHI", t: "333 1", m: "", u: 100 }] } } };
  const B = { c: {}, r: { "1|a": { p: [{ i: "x1", n: "Laura ROSSI", t: "347 555 5555", m: "", u: 200 }, { i: "x2", n: "Mario BIANCHI", t: "333 1", m: "", u: 300, x: 1 }, { i: "x3", n: "Nuova PERSONA", t: "", m: "", u: 50 }] } } };
  const u = unisci(A, B), v = u.r["1|a"];
  assert.equal(v.a, "alfa"); assert.deepEqual(attive(v).map((p) => p.n).sort(), ["Laura ROSSI", "Nuova PERSONA"]);
  assert.equal(v.p.find((p) => p.i === "x1").t, "347 555 5555"); assert.equal(v.p.find((p) => p.i === "x2").x, 1);
  assert.deepEqual(unisci(u, A), u, "riunire con una versione vecchia non cambia niente");
});

test("perExcel: persone separate da punto e virgola, altrimenti quelle dell'azienda", () => {
  const r = { c: {}, r: {} };
  imposta(r, "r", "1|a", "", "n", "Laura ROSSI"); imposta(r, "r", "1|a", "", "n", "Mario BIANCHI"); imposta(r, "c", "a", "", "n", "Paolo NERI");
  assert.equal(perExcel(r.r["1|a"], r.c.a).n, "Laura ROSSI; Mario BIANCHI");
  assert.equal(perExcel(undefined, r.c.a).n, "Paolo NERI"); assert.equal(perExcel(undefined, undefined).n, "");
});
