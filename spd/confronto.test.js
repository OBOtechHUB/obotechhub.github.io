// Regole del confronto tra SPD (Conversione SPD): node --test spd/confronto.test.js
// Gira anche da solo prima di ogni pubblicazione (strumenti/controllo/prima-di-pubblicare.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numero, normPoli, normTipo, compatTipo, confronta, proposte, comeAlternativa, chiaveCodice, UC_RETE } from './confronto.js';

// uno SPD OBO «tipo» come esce da spdObo(): tipo 1+2, 3+N, 280 V
const obo = (extra = {}) => ({
  codice: '5093000', nome: 'OBO di prova', applicazione: 'ac', tipo: '1+2', poli: '3+N', uc: 280, upKv: 1.5,
  iimpPolo: 12.5, iimpTot: 50, inKa: 20, imaxKa: 50, segnalazione: false, reti: ['TT', 'TN-S'], ...extra,
});
// lo SPD di un'altra marca come sta nella tabella condivisa
const altro = (extra = {}) => ({
  codice: 'X1', marca: 'Altra', applicazione: 'ac', tipo: '1+2', poli: '3+N', uc: 280, up_kv: 1.5,
  iimp_polo: 12.5, iimp_tot: 50, in_ka: 20, imax_ka: 50, segnalazione: false, sistema: 'TT', ...extra,
});
const voce = (r, nome) => r.voci.find((v) => v.nome === nome);

test('numero: legge i valori con unità e virgola', () => {
  assert.equal(numero('280 V'), 280);
  assert.equal(numero('1,5 kV'), 1.5);
  assert.equal(numero('12.5 kA'), 12.5);
  assert.equal(numero(''), null);
  assert.equal(numero(null), null);
  assert.equal(numero('n.d.'), null);
  assert.equal(numero(40), 40);
});

test('poli e tipo in forma unica', () => {
  assert.equal(normPoli('3+NPE'), '3+N');
  assert.equal(normPoli('3+N-PE'), '3+N');
  assert.equal(normPoli('3+1'), '3+N');
  assert.equal(normPoli('1+NPE'), '1+N');
  assert.equal(normPoli('4'), '4');
  assert.equal(normPoli(''), '');
  assert.equal(normTipo('Type 1+2'), '1+2');
  assert.equal(normTipo('T1+T2'), '1+2');
  assert.equal(normTipo('Classe I+II'), '1+2');
  assert.equal(normTipo('B+C'), '1+2');
  assert.equal(normTipo('Tipo 2'), '2');
  assert.equal(normTipo('C'), '2');
  assert.equal(normTipo('III'), '3');
  assert.equal(normTipo(''), '');
});

test('tipo: uguale, superiore (fa di più) o non adatto', () => {
  assert.equal(compatTipo('2', '2'), 'uguale');
  assert.equal(compatTipo('1', '1+2'), 'superiore');
  assert.equal(compatTipo('2', '1+2'), 'superiore');
  assert.equal(compatTipo('2', '2+3'), 'superiore');
  assert.equal(compatTipo('1+2', '2'), null);   // un tipo 2 non sostituisce un tipo 1+2
  assert.equal(compatTipo('1', '2'), null);
  assert.equal(compatTipo('', '2'), null);
});

test('SPD con gli stessi dati: equivalente, 100 punti', () => {
  const r = confronta(altro(), obo());
  assert.equal(r.punteggio, 100);
  assert.equal(r.esito, 'equivalente');
  assert.ok(r.voci.every((v) => v.stato === 'ok'));
});

test('non si confrontano applicazioni diverse, tipi non adatti e poli diversi', () => {
  assert.equal(confronta(altro({ applicazione: 'pv' }), obo()), null);
  assert.equal(confronta(altro({ tipo: '1+2' }), obo({ tipo: '2' })), null);
  assert.equal(confronta(altro({ poli: '1+N' }), obo()), null);
  assert.equal(confronta(null, obo()), null);
});

test('3+N al posto di 4 poli: si propone con attenzione al sistema', () => {
  const r = confronta(altro({ poli: '4' }), obo());
  assert.equal(voce(r, 'Poli').stato, 'attenzione');
  assert.equal(r.punteggio, 85);
});

test('regola dei 280 V: un OBO da 275 V o più va bene al posto di una Uc più alta sulle reti AC non IT', () => {
  assert.equal(UC_RETE, 275);
  const r = confronta(altro({ uc: 350 }), obo({ uc: 280 }));
  assert.ok(r, 'deve essere proposto');
  assert.equal(voce(r, 'Uc').stato, 'attenzione');
  assert.match(voce(r, 'Uc').testo, /253 V/);
  assert.equal(r.esito, 'equivalente');
  // sistema IT: la regola non vale
  assert.equal(confronta(altro({ uc: 350, sistema: 'IT' }), obo({ uc: 280 })), null);
  // oltre 440 V non vale
  assert.equal(confronta(altro({ uc: 600 }), obo({ uc: 280 })), null);
  // OBO sotto 275 V: non vale
  assert.equal(confronta(altro({ uc: 350 }), obo({ uc: 255 })), null);
  // nel fotovoltaico non vale
  assert.equal(confronta(altro({ uc: 1000, applicazione: 'pv', sistema: '' }), obo({ uc: 600, applicazione: 'pv' })), null);
});

test('Uc dell’OBO troppo alta (oltre 2,5 volte): scartato; un po’ più alta: informazione', () => {
  assert.equal(confronta(altro({ uc: 150 }), obo({ uc: 600 })), null);
  const r = confronta(altro({ uc: 255 }), obo({ uc: 385 }));
  assert.equal(voce(r, 'Uc').stato, 'info');
});

test('Iimp per polo più bassa: diverso; Iimp totale fino al 10 % in meno: attenzione', () => {
  const basso = confronta(altro({ iimp_polo: 25 }), obo({ iimpPolo: 12.5 }));
  assert.equal(voce(basso, 'Iimp').stato, 'no');
  assert.equal(basso.esito, 'diverso');
  const poco = confronta(altro({ iimp_tot: 50 }), obo({ iimpTot: 46 }));
  assert.equal(voce(poco, 'Iimp totale').stato, 'attenzione');
  const troppo = confronta(altro({ iimp_tot: 100 }), obo({ iimpTot: 50 }));
  assert.equal(voce(troppo, 'Iimp totale').stato, 'no');
});

test('Up: più basso protegge meglio; molto più alto: diverso', () => {
  assert.match(voce(confronta(altro({ up_kv: 2.5 }), obo({ upKv: 1.5 })), 'Up').testo, /protegge meglio/);
  assert.equal(voce(confronta(altro({ up_kv: 1.5 }), obo({ upKv: 1.7 })), 'Up').stato, 'attenzione');
  assert.equal(confronta(altro({ up_kv: 1.5 }), obo({ upKv: 2.5 })).esito, 'diverso');
});

test('segnalazione a distanza e sistema di rete', () => {
  assert.equal(voce(confronta(altro({ segnalazione: true }), obo({ segnalazione: false })), 'Segnalazione').stato, 'attenzione');
  assert.equal(voce(confronta(altro({ segnalazione: false }), obo({ segnalazione: true })), 'Segnalazione').stato, 'info');
  assert.equal(voce(confronta(altro({ sistema: 'TN-C' }), obo()), 'Sistema').stato, 'attenzione');
});

test('proposte: al massimo n, in ordine di punteggio, senza i «diversi»; prima quella confermata', () => {
  const lista = [obo({ codice: 'A', upKv: 1.7 }), obo({ codice: 'B' }), obo({ codice: 'C', iimpPolo: 5 }), obo({ codice: 'D', segnalazione: true })];
  const p = proposte(altro(), lista, 3);
  assert.equal(p.length, 3);
  assert.equal(p[0].obo.codice, 'B');
  assert.ok(!p.some((x) => x.obo.codice === 'C'), 'quello con Iimp bassa non va proposto');
  for (let i = 1; i < p.length; i++) assert.ok(p[i - 1].punteggio >= p[i].punteggio);
  const conf = proposte(altro({ codice_obo: 'A' }), lista, 3);
  assert.equal(conf[0].obo.codice, 'A');
  assert.equal(conf[0].confermato, true);
});

test('uno SPD di altra marca come alternativa (confronto tra marche)', () => {
  const x = comeAlternativa({ codice: 'Z9', marca: 'Zotup', tipo: 'T1+T2', poli: '3+NPE', uc: '320 V', iimp_polo: '12,5', sistema: 'TT', segnalazione: true });
  assert.equal(x.tipo, '1+2'); assert.equal(x.poli, '3+N'); assert.equal(x.uc, 320); assert.equal(x.iimpPolo, 12.5);
  assert.deepEqual(x.reti, ['TT', 'TN-S']); assert.equal(x.upKv, null); assert.equal(x.applicazione, 'ac');
  assert.ok(confronta(altro({ uc: 320 }), x));
});

test('codice in forma confrontabile', () => {
  assert.equal(chiaveCodice(' dg m-tt 275 '), 'DGMTT275');
  assert.equal(chiaveCodice('952.310'), '952310');
  assert.equal(chiaveCodice(null), '');
});
