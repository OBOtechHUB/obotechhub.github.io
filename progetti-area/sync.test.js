// Prove della sincronizzazione cifrata: cifratura, password sbagliata, pezzi, versioni, doppioni, rubrica.
import test from "node:test";
import assert from "node:assert/strict";
import { derivaChiave, nuovoSale, cifra, decifra, dividi, salva, ultima, leggi, unisciRubrica, impronta } from "./sync.js";

/* finto Supabase in memoria (solo aggiungere, come il database vero) */
function finto() {
  const t = { app_pa_versione: [], app_pa_pezzo: [] };
  let n = 0;
  return { t, from(nome) {
    const q = { f: [], ord: null, lim: null };
    const o = {
      insert: async (r) => {
        if (nome === "app_pa_pezzo" && !t.app_pa_versione.some((v) => v.id === r.versione_id))   // come il database vero
          return { data: null, error: { message: 'insert or update on table "app_pa_pezzo" violates foreign key constraint "app_pa_pezzo_versione_id_fkey"' } };
        t[nome].push({ ...r, creato_at: new Date(Date.now() + ++n).toISOString() }); return { data: null, error: null }; },
      select: () => o, eq: (k, v) => { q.f.push([k, v]); return o; }, order: (k, a) => { q.ord = [k, a.ascending]; return o; }, limit: (l) => { q.lim = l; return o; },
      then: (res, rej) => { let r = t[nome].filter((x) => q.f.every(([k, v]) => x[k] === v));
        if (q.ord) r = r.sort((a, b) => (a[q.ord[0]] < b[q.ord[0]] ? -1 : 1) * (q.ord[1] ? 1 : -1)); if (q.lim) r = r.slice(0, q.lim);
        return Promise.resolve({ data: r, error: null }).then(res, rej); },
    }; return o; } };
}
const ITER = 1000;      // veloce nei test
const grande = { opp: Array.from({ length: 3000 }, (_, i) => ({ id: String(i), TITOLO: "Progetto à è ù " + i, VALORE_STIMATO: i * 1000 })), az: [{ RAGSOC: "Azienda Srl" }], bds: [["a", "b"]], files: [] };

test("cifra e decifra; il testo cifrato non contiene i dati; password sbagliata = errore chiaro", async () => {
  const sale = nuovoSale(), k = await derivaChiave("una password lunga", sale, ITER), k2 = await derivaChiave("password sbagliata", sale, ITER);
  const c = await cifra(grande, k);
  assert.ok(!c.includes("Azienda") && !Buffer.from(c, "base64").toString("latin1").includes("Azienda"), "non deve essere leggibile");
  assert.deepEqual(await decifra(c, k), grande);
  await assert.rejects(decifra(c, k2), (e) => e.code === "PASSWORD_ERRATA");
  assert.notEqual(await cifra(grande, k), c, "IV diverso a ogni salvataggio");
});

test("salva a pezzi, rilegge uguale; stesso contenuto non crea una seconda versione; contenuto nuovo sì e lo storico resta", async () => {
  const sb = finto(), sale = nuovoSale(), chiave = await derivaChiave("pw lunga 12345", sale, ITER), o = { chiave, sale, iterazioni: ITER };
  const r1 = await salva(sb, "dati", grande, o);
  assert.equal(r1.salvata, true);
  const head = await ultima(sb, "dati");
  assert.ok(head.n_pezzi >= 1 && sb.t.app_pa_pezzo.length === head.n_pezzi);
  assert.deepEqual(await leggi(sb, head, chiave), grande);
  assert.equal((await salva(sb, "dati", grande, o)).salvata, false, "doppione");
  assert.equal(sb.t.app_pa_versione.length, 1);
  const nuovo = { ...grande, az: [...grande.az, { RAGSOC: "Altra" }] };
  assert.equal((await salva(sb, "dati", nuovo, o)).salvata, true);
  assert.equal(sb.t.app_pa_versione.length, 2, "la versione vecchia resta");
  assert.deepEqual(await leggi(sb, await ultima(sb, "dati"), chiave), nuovo);
  assert.equal(await ultima(sb, "rubrica"), null);
});

test("versione rimasta a metà (testata senza tutti i pezzi): si salta e si salva di nuovo", async () => {
  const sb = finto(), sale = nuovoSale(), chiave = await derivaChiave("pw lunga 12345", sale, ITER), o = { chiave, sale, iterazioni: ITER };
  const imp = await impronta(JSON.stringify(grande));
  await sb.from("app_pa_versione").insert({ id: "rotta", tipo: "dati", n_pezzi: 2, byte: 1, sale, iterazioni: ITER, impronta: imp });
  assert.equal(await ultima(sb, "dati"), null, "senza pezzi non è valida");
  assert.equal((await salva(sb, "dati", grande, o)).salvata, true, "non deve fermarsi per l'impronta della versione rotta");
  assert.deepEqual(await leggi(sb, await ultima(sb, "dati"), chiave), grande);
});

test("dividi: pezzi che rimettono insieme il testo", () => {
  const s = "x".repeat(2500); const p = dividi(s, 1000);
  assert.deepEqual(p.map((x) => x.length), [1000, 1000, 500]); assert.equal(p.join(""), s); assert.deepEqual(dividi("", 10), [""]);
});

test("unisciRubrica: niente si perde tra i dispositivi", () => {
  const rem = { c: { a: { p: [{ i: "x1", n: "Laura ROSSI", t: "347 555 5555", m: "", u: 5 }] } }, r: {} };
  const loc = { c: { a: { p: [{ i: "x2", n: "Mario BIANCHI", t: "", m: "", u: 6 }] }, b: { n: "Paolo NERI" } }, r: {} };
  const u = unisciRubrica(loc, rem);
  assert.deepEqual(u.c.a.p.map((p) => p.n), ["Laura ROSSI", "Mario BIANCHI"]); assert.equal(u.c.b.p[0].n, "Paolo NERI");
  assert.deepEqual(unisciRubrica(null, undefined), { c: {}, r: {} });
});

test("impronta stabile", async () => { assert.equal(await impronta("a"), await impronta("a")); assert.notEqual(await impronta("a"), await impronta("b")); });
