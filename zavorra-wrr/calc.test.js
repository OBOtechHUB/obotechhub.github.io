// Verifica dei valori rispetto alle tabelle OBO: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, windTable, frameFit, ribaltamento, defaultState } from './calc.js';

const base = (devs, extra = {}) => ({ frame: 'F1500', pitch: 30, wind: 120, calcMode: 'obo', devs, ...extra });
const SG125 = [{ d: 'Inverter', w: 1020, h: 795, kg: 95, q: 1 }];
const ZCS80 = [{ d: 'Inverter', w: 687, h: 561, kg: 50, q: 1 }];
const ZCS100 = [{ d: 'Inverter', w: 970, h: 695, kg: 75, q: 1 }];

test('SG125CX-P2 su F1500, 30°, metodo OBO: tabella vento', () => {
  const kg = windTable(base(SG125)).map((r) => r.ballast);
  assert.deepEqual(kg, [0, 9, 50, 96, 146, 200, 259, 322, 390, 461]);
});

test('ZCS 80KTL su F1000 e ZCS 100KTL su F1500 a 120 km/h', () => {
  assert.equal(Math.ceil(compute(base(ZCS80, { frame: 'F1000' })).total), 78);
  assert.equal(Math.ceil(compute(base(ZCS100)).total), 166);
});

test('Bifacciale: zavorra divisa per 2', () => {
  const r = compute(base([{ w: 640, h: 530, kg: 49, q: 1, side: 'A' }, { w: 640, h: 530, kg: 49, q: 1, side: 'B' }], { frame: 'D1500', pitch: 45, wind: 140 }));
  assert.equal(r.table, 297);
  assert.equal(r.total, 199);
  assert.equal(r.perSide, 99.5);
});

test('Controllo telaio', () => {
  assert.equal(frameFit(compute(base(ZCS100, { frame: 'F1000' }))).level, 'warn');
  assert.equal(frameFit(compute(base(ZCS80))).switchTo, 'F1000');
  const big = compute(base([{ w: 1700, h: 600, kg: 80, q: 1 }]));
  assert.equal(big.errCode, 'width');
  assert.equal(frameFit(big).level, 'crit');
});

test('Ribaltamento indicativo: peso del telaio dalla scheda OBO, zavorra OBO sufficiente', () => {
  const st = { ...defaultState(), frame: 'D1500', pitch: 45, wind: 140, devs: [{ d: 'A', side: 'A', w: 640, h: 530, kg: 49, q: 1 }, { d: 'B', side: 'B', w: 640, h: 530, kg: 49, q: 1 }] };
  const r = compute(st), v = ribaltamento(st, r);
  assert.equal(Math.ceil(r.total), 199);
  assert.equal(v.telaioKg, 72.6);
  assert.ok(v.ok && v.zavMin <= 199);
  const f = { ...defaultState(), frame: 'F1500', wind: 120 };
  const rf = compute(f), vf = ribaltamento(f, rf);
  assert.ok(Math.abs(vf.zc - 1.026) < 0.01); // 1554 - 130 - 795/2 mm
  assert.ok(vf.ok && vf.zavMin < Math.ceil(rf.total));
  assert.equal(ribaltamento({ ...f, frame: 'W1500' }, compute({ ...f, frame: 'W1500' })), null);
});

import { pioggiaDiTraverso } from './calc.js';
test('pioggia di traverso: gronda dal disegno OBO (447 mm, montante 10 mm), F assunto uguale, W senza tettoia', () => {
  const inv = { w: 640, h: 530, p: 270, kg: 49, q: 1, side: 'A' };
  const d = pioggiaDiTraverso(compute(base([inv], { frame: 'D1000' })));
  assert.equal(d.applicabile, true);
  // sporgenza = 447 − 10 − 270 = 167 mm; vento 50 km/h, pioggia 6 m/s → tanθ = 2,315 → riparati 72 mm
  assert.equal(Math.round(d.righe[0].sporg), 167);
  assert.equal(Math.round(d.righe[0].protetto), 72);
  assert.equal(d.righe[0].vLim, Infinity); // prima fila: il bordo alto è alla gronda
  assert.equal(Math.round(d.righe[0].esposto), 530 - 72);
  assert.equal(d.righe[0].stato, 'parziale');
  // faccia intera asciutta fino a v = 167/530 × 6 × 3,6 ≈ 6,8 km/h
  assert.equal(Math.round(d.righe[0].vTot * 10) / 10, 6.8);
  const f = pioggiaDiTraverso(compute(base([inv], { frame: 'F1500' })));
  assert.equal(f.applicabile, true); assert.equal(f.assunta, true);
  const w = pioggiaDiTraverso(compute(base([inv], { frame: 'W1000' })));
  assert.equal(w.wall, true); assert.equal(w.righe[0].stato, 'esposta');
  // inverter più profondo della gronda: nessuna protezione sulla faccia
  const fondo = pioggiaDiTraverso(compute(base([{ ...inv, p: 450 }], { frame: 'D1000' })));
  assert.ok(fondo.righe[0].sporg < 0); assert.equal(fondo.righe[0].stato, 'esposta');
  // piccolo apparecchio vicino alla gronda e poco profondo: protetto
  const picc = pioggiaDiTraverso(compute(base([{ w: 300, h: 40, p: 60, kg: 1, q: 1, side: 'A' }], { frame: 'D1000' })));
  assert.equal(picc.righe[0].stato, 'protetta');
});
