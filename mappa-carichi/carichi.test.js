// Calcoli della Mappa carichi (calendario, festività, distribuzione delle ore): node --test mappa-carichi/carichi.test.js
// Gira anche da solo prima di ogni pubblicazione (strumenti/controllo/prima-di-pubblicare.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

// carichi.js è un file «classico» della pagina (window.oboCarichi): qui lo si carica in un ambiente separato
const ambiente = {}; vm.createContext(ambiente);
vm.runInContext(readFileSync(new URL('./carichi.js', import.meta.url), 'utf8'), ambiente);
const C = ambiente.oboCarichi;
const giorno = (s) => C.parse(s);
const lavorativo = C.creaIsWork({});               // solo festività nazionali
const chiavi = (m) => Object.keys(m).sort();

test('Pasqua: date note', () => {
  assert.equal(C.iso(C.pasqua(2024)), '2024-03-31');
  assert.equal(C.iso(C.pasqua(2025)), '2025-04-20');
  assert.equal(C.iso(C.pasqua(2026)), '2026-04-05');
  assert.equal(C.iso(C.pasqua(2027)), '2027-03-28');
  assert.equal(C.iso(C.pasqua(2038)), '2038-04-25');   // la più tarda possibile
});

test('festività nazionali e Pasquetta', () => {
  const f = C.festiviAnno(2026, {});
  assert.equal(Object.keys(f).length, 11);            // 10 fisse + Pasquetta
  assert.equal(f['2026-01-01'], 'Capodanno');
  assert.equal(f['2026-04-25'], 'Festa della Liberazione');
  assert.equal(f['2026-12-08'], 'Immacolata');
  assert.match(f['2026-04-06'], /Pasquetta/);
  assert.equal(f['2026-04-05'], undefined);           // la domenica di Pasqua non serve: è già domenica
});

test('santo patrono e chiusure aziendali; una festa nazionale non viene sostituita', () => {
  const f = C.festiviAnno(2026, { patrono: '12-07', chiusure: [
    { dal: '2026-08-10', al: '2026-08-21', nome: 'Chiusura estiva' },
    { dal: '2026-12-24', al: '', nome: '' },
    { dal: '2026-11-02', al: '2026-11-03', nome: 'Annullata', annullata: true },
    { dal: '2025-12-29', al: '2026-01-02', nome: 'Fine anno' },
  ] });
  assert.equal(f['2026-12-07'], 'Santo patrono');
  assert.equal(f['2026-08-10'], 'Chiusura estiva');
  assert.equal(f['2026-08-21'], 'Chiusura estiva');
  assert.equal(f['2026-08-15'], 'Ferragosto');        // resta la festa nazionale
  assert.equal(f['2026-12-24'], 'Chiusura aziendale');
  assert.equal(f['2026-11-02'], undefined);           // chiusura annullata
  assert.equal(f['2026-01-02'], 'Fine anno');         // chiusura a cavallo d'anno: solo i giorni di quest'anno
  assert.equal(f['2026-01-01'], 'Capodanno');
  assert.equal(f['2025-12-29'], undefined);
  // patrono scritto male: ignorato; patrono su una festa nazionale: resta la festa
  assert.equal(Object.keys(C.festiviAnno(2026, { patrono: '7 dicembre' })).length, 11);
  assert.equal(C.festiviAnno(2026, { patrono: '12-08' })['2026-12-08'], 'Immacolata');
});

test('giorno lavorativo: non sabato, domenica, festivi, chiusure', () => {
  assert.equal(lavorativo(giorno('2026-12-09')), true);     // mercoledì
  assert.equal(lavorativo(giorno('2026-12-12')), false);    // sabato
  assert.equal(lavorativo(giorno('2026-12-13')), false);    // domenica
  assert.equal(lavorativo(giorno('2026-12-08')), false);    // Immacolata (martedì)
  assert.equal(lavorativo(giorno('2026-04-06')), false);    // Pasquetta
  const conPonte = C.creaIsWork({ chiusure: [{ dal: '2026-12-07', al: '2026-12-07', nome: 'Ponte' }] });
  assert.equal(conPonte(giorno('2026-12-07')), false);
  assert.equal(lavorativo(giorno('2026-12-07')), true);
});

test('primo giorno lavorativo utile e lunedì della settimana', () => {
  assert.equal(C.iso(C.nextWork(giorno('2026-12-09'), lavorativo)), '2026-12-09');   // già lavorativo
  assert.equal(C.iso(C.nextWork(giorno('2026-12-12'), lavorativo)), '2026-12-14');   // sabato → lunedì
  assert.equal(C.iso(C.nextWork(giorno('2026-12-25'), lavorativo)), '2026-12-28');   // Natale ven., S. Stefano sab. → lunedì
  assert.equal(C.iso(C.mondayOf(giorno('2026-12-10'))), '2026-12-07');
  assert.equal(C.iso(C.mondayOf(giorno('2026-12-12'))), '2026-12-14');               // sabato → lunedì dopo
  assert.equal(C.iso(C.mondayOf(giorno('2026-12-13'))), '2026-12-14');
});

test('ore totali e ore del giorno', () => {
  assert.equal(C.totalH({ days: 5, hpd: 4 }), 20);
  assert.equal(C.totalH({ days: 3, dates: { '2026-12-09': 2, '2026-12-10': '3.5' } }), 5.5);
  assert.equal(C.projHours({ hpd: '6' }, '2026-12-09'), 6);
  assert.equal(C.projHours({ dates: { '2026-12-09': 2 } }, '2026-12-09'), 2);
  assert.equal(C.projHours({ dates: { '2026-12-09': 2 } }, '2026-12-10'), 0);
});

test('fine del progetto: salta fine settimana e festivi', () => {
  // 5 giorni da venerdì 4 dicembre 2026: 4, 7, (8 Immacolata) 9, 10, 11
  assert.equal(C.iso(C.endDate({ start: '2026-12-04', days: 5, hpd: 8 }, lavorativo)), '2026-12-11');
  // inizio di sabato: parte lunedì
  assert.equal(C.iso(C.endDate({ start: '2026-12-12', days: 1, hpd: 8 }, lavorativo)), '2026-12-14');
  // giorni 0 o frazioni: almeno un giorno, arrotondato
  assert.equal(C.iso(C.endDate({ start: '2026-12-09', days: 0, hpd: 8 }, lavorativo)), '2026-12-09');
  assert.equal(C.iso(C.endDate({ start: '2026-12-09', days: 2.4, hpd: 8 }, lavorativo)), '2026-12-10');
  // giorni scelti: l'ultimo scritto
  assert.equal(C.iso(C.endDate({ start: '2026-12-01', days: 2, dates: { '2026-12-20': 4, '2026-12-03': 4 } }, lavorativo)), '2026-12-20');
});

test('distribuzione delle ore: giorni consecutivi lavorativi, somma per persona e giorno', () => {
  const a = { id: 'a', person: 'Anna', start: '2026-12-04', days: 3, hpd: 4 };       // 4, 7, 9 dicembre
  const b = { id: 'b', person: 'Anna', start: '2026-12-07', days: 1, hpd: 6 };       // 7 dicembre
  const c = { id: 'c', person: 'Bruno', start: '2026-12-07', days: 2, hpd: 8 };      // 7, 9 dicembre
  const m = C.distribuisci([a, b, c], lavorativo);
  assert.deepEqual(chiavi(m), ['Anna|2026-12-04', 'Anna|2026-12-07', 'Anna|2026-12-09', 'Bruno|2026-12-07', 'Bruno|2026-12-09']);
  assert.equal(m['Anna|2026-12-07'].h, 10);                                          // 4 + 6: sovraccarico oltre 8 ore
  assert.equal(m['Anna|2026-12-07'].items.map((x) => x.id).join(','), 'a,b');
  assert.equal(m['Bruno|2026-12-09'].h, 8);
  assert.equal(m['Anna|2026-12-08'], undefined);                                     // Immacolata
});

test('distribuzione: i giorni scelti restano come sono, anche di sabato o festivi', () => {
  const p = { id: 'p', person: 'Anna', start: '2026-12-01', days: 2, dates: { '2026-12-12': 3, '2026-12-08': '2' } };
  const m = C.distribuisci([p], lavorativo);
  assert.deepEqual(chiavi(m), ['Anna|2026-12-08', 'Anna|2026-12-12']);
  assert.equal(m['Anna|2026-12-08'].h, 2);
});

test('distribuzione: il totale delle ore distribuite è uguale alle ore del progetto; una chiusura sposta la fine', () => {
  const p = { id: 'p', person: 'Anna', start: '2026-08-03', days: 12, hpd: 7.5 };
  const somma = (m) => Object.keys(m).reduce((t, k) => t + m[k].h, 0);
  assert.equal(somma(C.distribuisci([p], lavorativo)), C.totalH(p));
  const chiuso = C.creaIsWork({ chiusure: [{ dal: '2026-08-10', al: '2026-08-21', nome: 'Chiusura estiva' }] });
  assert.equal(somma(C.distribuisci([p], chiuso)), C.totalH(p));
  assert.equal(C.iso(C.endDate(p, lavorativo)), '2026-08-18');
  assert.equal(C.iso(C.endDate(p, chiuso)), '2026-09-01');
  assert.equal(C.distribuisci([], lavorativo) && chiavi(C.distribuisci([], lavorativo)).length, 0);
});

test('giorni lavorativi in un periodo', () => {
  assert.equal(C.giorniLavorativi('2026-12-07', '2026-12-13', lavorativo), 4);       // settimana dell'Immacolata
  assert.equal(C.giorniLavorativi('2026-12-14', '2026-12-18', lavorativo), 5);
  assert.equal(C.giorniLavorativi('2026-12-12', '2026-12-13', lavorativo), 0);
});

test('ore fatte mancanti: settimane finite, solo chi aveva ore pianificate, non chi è assente', () => {
  const conf = { 'Rossi|2026-11-30': 1 }, pian = { Rossi: 40, Bianchi: 32, Verdi: 0, Neri: 20, Gialli: 16 };
  const ass = (n, g) => (n === 'Neri' && g >= '2026-11-30' && g <= '2026-12-04') || (n === 'Gialli' && g === '2026-12-10');
  const base = { oggi: giorno('2026-12-10'), dal: '2026-11-30', persone: ['Rossi', 'Bianchi', 'Verdi', 'Neri', 'Gialli'],
    confermata: (n, s) => !!conf[n + '|' + s], pianificate: (n) => pian[n], assente: ass, isWork: lavorativo };
  const m = C.oreMancanti(base);
  assert.equal(m.length, 1);                                   // la settimana in corso (07/12) non conta
  assert.equal(m[0].sett, '2026-11-30');
  assert.equal(Array.from(m[0].persone).join(','), 'Bianchi'); // Rossi ha confermato, Verdi senza ore, Neri in ferie, Gialli assente oggi
  // lunedì 14/12: entra anche la settimana del 07/12
  const m2 = C.oreMancanti({ ...base, oggi: giorno('2026-12-14') });
  assert.equal(m2.map((x) => x.sett).join(','), '2026-11-30,2026-12-07');
  assert.equal(Array.from(m2[0].persone).join(','), 'Bianchi,Gialli');
  assert.equal(Array.from(m2[1].persone).join(','), 'Rossi,Bianchi,Neri,Gialli');
  // tutto confermato: nessun blocco
  assert.equal(C.oreMancanti({ ...base, confermata: () => true }).length, 0);
});

test('dati del CRM mancanti: devono arrivare fino in fondo alla settimana scorsa', () => {
  const base = { oggi: giorno('2026-12-10'), dal: '2026-11-30', isWork: lavorativo };
  const m = C.crmMancante({ ...base, ultimo: '2026-11-24' });
  assert.equal(m.manca, true); assert.equal(m.finoA, '2026-12-04'); assert.equal(Array.from(m.settimane).join(','), '2026-11-30');
  assert.equal(C.crmMancante({ ...base, ultimo: '2026-12-03' }).manca, true);    // manca il venerdì
  assert.equal(C.crmMancante({ ...base, ultimo: '2026-12-04' }).manca, false);
  assert.equal(C.crmMancante({ ...base, ultimo: '2026-12-09' }).manca, false);
  assert.equal(C.crmMancante({ ...base, ultimo: '' }).manca, true);              // mai caricato niente
  // lunedì 14/12: serve fino a venerdì 11/12 (l'8 è festa, la settimana conta lo stesso)
  const m2 = C.crmMancante({ ...base, oggi: giorno('2026-12-14'), ultimo: '2026-11-24' });
  assert.equal(m2.finoA, '2026-12-11'); assert.equal(Array.from(m2.settimane).join(','), '2026-11-30,2026-12-07');
  // settimana di Natale: se venerdì 25/12 è festa basta arrivare a giovedì 24
  assert.equal(C.crmMancante({ ...base, oggi: giorno('2026-12-28'), ultimo: '2026-12-24' }).manca, false);
  // prima della data di partenza la regola non vale
  assert.equal(C.crmMancante({ ...base, oggi: giorno('2026-12-04'), ultimo: '' }).manca, false);
});
