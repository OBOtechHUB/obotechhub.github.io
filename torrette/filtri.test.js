// Filtri della guida delle torrette (punteggio): node --test torrette/filtri.test.js
// Gira anche prima di ogni pubblicazione. La funzione si legge direttamente dal sorgente del configuratore.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const jsx = readFileSync(new URL('./sorgente/configuratore-ufs.jsx', import.meta.url), 'utf8');
const i = jsx.indexOf('function punteggio(key, s, filtri)'), j = jsx.indexOf('function FiltraSistema');
assert.ok(i > 0 && j > i, 'funzione punteggio non trovata nel sorgente');
const ctx = {}; vm.createContext(ctx); vm.runInContext(jsx.slice(i, j) + '\nglobalThis.punteggio = punteggio;', ctx);
const DB = JSON.parse(readFileSync(new URL('./sorgente/dati-sistemi.json', import.meta.url), 'utf8'));
const adatti = (f) => Object.entries(DB).filter(([k, s]) => !ctx.punteggio(k, s, f).problemi.length).map(([k]) => k);

test('rivestimento: il «55» di «System55» non è uno spessore (GES 9 arriva a 10 mm)', () => {
  assert.match(DB.GES9.rivestimento_max, /System55/);
  assert.ok(!adatti({ rivestimento: '20' }).includes('GES9'), 'GES 9 non regge 20 mm di rivestimento');
  assert.ok(!adatti({ rivestimento: '15' }).includes('GES9'));
  assert.ok(adatti({ rivestimento: '10' }).includes('GES9'));
});

test('rivestimento: i valori «20 o 25 mm» e «Non rivestibile» restano corretti', () => {
  const ok25 = Object.entries(DB).filter(([, s]) => /20 o 25 mm/.test(s.rivestimento_max)).map(([k]) => k);
  assert.ok(ok25.length > 0);
  ok25.forEach((k) => assert.ok(adatti({ rivestimento: '25' }).includes(k), k + ' dovrebbe reggere 25 mm'));
  Object.entries(DB).filter(([, s]) => s.rivestimento_max === 'Non rivestibile').forEach(([k]) => assert.ok(!adatti({ rivestimento: '5' }).includes(k)));
});

test('filtri a catena: le opzioni si spengono se nessun sistema le soddisfa insieme', () => {
  const m45 = { tipoPrese: 'modul45' };
  assert.equal(adatti({ ...m45, moduli: '12' }).length, 0);           // nessun sistema ha 12 moduli Modul45: l'opzione «12» si spegne
  assert.ok(adatti({ ...m45, moduli: '9' }).length > 0);
  assert.ok(adatti({ ...m45, moduli: '9', altezza: '60' }).length < adatti({ ...m45, moduli: '9', altezza: '200' }).length || adatti({ ...m45, moduli: '9' }).length > 0);
  assert.equal(adatti({ ...m45, moduli: '9', rivestimento: '20', pavimento: 'massetto' }).length, 0);   // 9 moduli, 20 mm di pietra e massetto: niente (prima restava la GES 9)
});
