// Attività esterne (KPI, moduli precompilati, calendario .ics): node --test mappa-carichi/esterni.test.js
// Gira anche da solo prima di ogni pubblicazione (strumenti/controllo/prima-di-pubblicare.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const ctx = { globalThis: null };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('./esterni.js', import.meta.url), 'utf8'), ctx);
const E = ctx.oboEsterni;

const r = (o) => Object.assign({ id: 'x', tipo: 'telefonata', quando: '2026-12-16T09:00:00+01:00', durata_min: 15, stato: 'svolta', esito: null }, o);

test('moduli precompilati: durata e oggetto del tipo', () => {
  const b = E.bozza('visita', 0, '2026-12-17T09:00');
  assert.equal(b.tipo, 'visita'); assert.equal(b.durata_min, 120); assert.equal(b.oggetto, 'Sopralluogo in cantiere'); assert.equal(b.stato, 'programmata');
  assert.equal(E.bozza('telefonata', 2).durata_min, 10);
  assert.equal(E.bozza('inesistente').tipo, 'appuntamento');       // tipo sconosciuto: si parte da appuntamento
});

test('campo data e ora ↔ Date locale', () => {
  const d = E.daCampo('2026-12-17T09:30');
  assert.equal(d.getHours(), 9); assert.equal(d.getMinutes(), 30); assert.equal(d.getDate(), 17);
  assert.equal(E.perCampo(d), '2026-12-17T09:30');
  assert.equal(E.daCampo(''), null);
});

test('KPI: conteggi, raggiunti, positivi, quota e contatti al giorno', () => {
  const righe = [
    r({ tipo: 'telefonata', esito: 'positivo' }),
    r({ tipo: 'telefonata', esito: 'non_raggiunto' }),
    r({ tipo: 'appuntamento', durata_min: 60, esito: 'offerta_richiesta' }),
    r({ tipo: 'visita', durata_min: 120, esito: 'da_ricontattare' }),
    r({ tipo: 'visita', durata_min: 120, esito: null }),
    r({ tipo: 'appuntamento', stato: 'annullata' }),
    r({ tipo: 'appuntamento', stato: 'programmata', quando: '2026-12-10T10:00:00+01:00' }),
    r({ tipo: 'appuntamento', stato: 'programmata', quando: '2027-01-10T10:00:00+01:00' })
  ];
  const k = E.kpi(righe, 5, new Date('2026-12-16T12:00:00+01:00'));
  assert.equal(k.tot, 7); assert.equal(k.svolte, 5); assert.equal(k.annullate, 1); assert.equal(k.programmate, 2); assert.equal(k.scadute, 1);
  assert.equal(k.telefonate, 2); assert.equal(k.appuntamenti, 1); assert.equal(k.visite, 2);
  assert.equal(k.raggiunti, 3); assert.equal(k.non_raggiunti, 1); assert.equal(k.senza_esito, 1);
  assert.equal(k.positivi, 2); assert.equal(k.offerte, 1); assert.equal(k.da_ricontattare, 1);
  assert.equal(k.ore, 5.5);                                  // 15+15+60+120+120 = 330 minuti
});

test('KPI: nessuna attività, nessuna divisione per zero', () => {
  const k = E.kpi([], 0);
  assert.equal(k.tot, 0); assert.equal(k.quota_positivi, null); assert.equal(k.al_giorno, null); assert.equal(k.ore, 0);
});

test('periodo: filtra per giorno locale', () => {
  const righe = [r({ quando: '2026-12-14T09:00:00+01:00' }), r({ quando: '2026-12-19T17:00:00+01:00' }), r({ quando: '2026-12-21T09:00:00+01:00' })];
  assert.equal(E.perPeriodo(righe, '2026-12-14', '2026-12-18').length, 1);
});

test('calendario: evento con orari in UTC, luogo, esito, promemoria; le annullate non entrano', () => {
  const t = E.ics([
    r({ id: 'a1', tipo: 'visita', quando: '2026-12-17T09:00:00+01:00', durata_min: 90, cliente: 'Rossi, srl', oggetto: 'Sopralluogo', luogo: 'Via Roma 1; Milano', stato: 'svolta', esito: 'positivo', esito_note: 'ok' }),
    r({ id: 'a2', stato: 'annullata' })
  ], 'Andrea', new Date('2026-12-16T10:00:00Z'));
  assert.ok(t.startsWith('BEGIN:VCALENDAR\r\n')); assert.ok(t.endsWith('END:VCALENDAR\r\n'));
  assert.equal((t.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.ok(t.includes('DTSTART:20261217T080000Z')); assert.ok(t.includes('DTEND:20261217T093000Z'));
  assert.ok(t.includes('UID:a1@obo-attivita-esterne')); assert.ok(t.includes('DTSTAMP:20261216T100000Z'));
  assert.ok(t.includes('LOCATION:Via Roma 1\\; Milano')); assert.ok(t.includes('SUMMARY:Visita / sopralluogo · Rossi\\, srl – Sopralluogo'));
  assert.ok(t.includes('Esito: Positivo (interessato)')); assert.ok(t.includes('TRIGGER:-PT15M')); assert.ok(t.includes('STATUS:CONFIRMED'));
});

test('calendario: righe lunghe spezzate a 75 byte (anche con lettere accentate) e ricomponibili', () => {
  const lungo = 'Attività più importante, è così: ' + 'à'.repeat(100);
  const f = E.fold('DESCRIPTION:' + lungo);
  f.split('\r\n').forEach((p) => assert.ok(Buffer.byteLength(p, 'utf8') <= 75, 'riga troppo lunga: ' + Buffer.byteLength(p, 'utf8')));
  assert.equal(f.replace(/\r\n /g, ''), 'DESCRIPTION:' + lungo);
});

test('controlli prima di salvare', () => {
  assert.equal(E.controlla({ tipo: 'telefonata', quando: '2026-12-16T09:00:00+01:00', durata_min: 15, stato: 'programmata' }), '');
  assert.match(E.controlla({ tipo: 'telefonata', durata_min: 15 }), /data e ora/);
  assert.match(E.controlla({ tipo: 'telefonata', quando: '2026-12-16T09:00:00+01:00', durata_min: 2 }), /durata/);
  assert.match(E.controlla({ tipo: 'telefonata', quando: '2026-12-16T09:00:00+01:00', durata_min: 15, stato: 'svolta' }), /esito/);
});
