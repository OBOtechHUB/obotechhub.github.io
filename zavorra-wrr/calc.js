// Calcolo zavorra telai inverter OBO Magic PV Mount (WRR F / WRR D)
// Fonte: istruzioni di montaggio OBO "Magic PV Mount inverter frame" (EN, 28/07/2026), cap. 11, tab. 5-8.
// Modulo puro: nessun accesso al DOM, usabile anche lato server o nei test.

import { DATI } from './dati.js';
// I numeri (telai, colonne, velocità, tabelle) stanno in dati.js, aggiornato dalla tabella condivisa: qui solo il calcolo.
export const COLS = DATI.colonne; // area frontale cm²
export const SPEEDS = DATI.velocita; // km/h
export const PRESS = DATI.pressioni; // kN/m²
export const FRAME_HEIGHT = DATI.altezzaTelaio; // mm, altezza totale telaio autoportante

// Valori tra parentesi = come pubblicati da OBO tra parentesi (da verificare)
export const TABLES = Object.fromEntries(
  Object.entries(DATI.tabelle).map(([k, righe]) => [k, righe.map((r) => r.map((c) => ({ v: parseFloat(String(c).replace(/[()]/g, '')), p: String(c).trim().startsWith('(') })))])
);

export const TABNO = DATI.numeroTabella;

// Probabili errori di stampa nelle tabelle pubblicate [riga, colonna, messaggio]
export const ANOM = {
  '1500-30': [[9, 5, '170 km/h / 11.500 cm²: 470 kg è inferiore al valore a 160 km/h (647); probabile errore di stampa (atteso ≈ 740)']],
  '1000-45': [[0, 1, '80 km/h / 2.500 cm²: 54 kg è superiore al valore della colonna 3.500 cm² (52); possibile errore di stampa']],
};

export const FRAMES = DATI.telai;
/** pressione cinetica del vento (kN/m²) = ½ · 1,25 kg/m³ · v² (stessi valori della colonna "Pressione" delle tabelle OBO) */
export const pressioneVento = (kmh) => 0.625 * (kmh / 3.6) ** 2 / 1000;
const famiglia = (fr) => (fr.wall ? 'W' : fr.double ? 'D' : 'F');

// Metodo di calcolo -> [scelta colonna area, scelta riga vento]
export const MODES = {
  prudent: ['upper', 'upper'],
  obo: ['closest', 'upper'],
  interp: ['interp', 'interp'],
};
export const MODE_LABELS = { prudent: 'Prudente', obo: 'Metodo OBO', interp: 'Intermedio' };

export const fmt = (n, d = 0) => Number(n).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });

export function defaultState() {
  return {
    frame: 'F1500',
    pitch: 30,
    wind: 120,
    calcMode: 'obo',
    devs: [{ d: 'Inverter', side: 'A', w: 1020, h: 795, kg: 95, q: 1 }],
  };
}

function colPick(area, mode) {
  if (area <= COLS[0]) return { kind: 'single', i: 0, note: area < COLS[0] ? 'area inferiore a 2.000 cm²: usata la colonna 2.000' : null };
  if (area > COLS[COLS.length - 1]) return { kind: 'out' };
  const hi = COLS.findIndex((c) => c >= area);
  const lo = hi - 1;
  if (COLS[hi] === area || mode === 'upper') return { kind: 'single', i: hi };
  if (mode === 'closest') return { kind: 'single', i: area - COLS[lo] <= COLS[hi] - area ? lo : hi };
  return { kind: 'interp', lo, hi, t: (area - COLS[lo]) / (COLS[hi] - COLS[lo]) };
}

function rowPick(v, mode) {
  if (v > SPEEDS[SPEEDS.length - 1]) return { kind: 'out' };
  if (v <= SPEEDS[0]) return { kind: 'single', i: 0, note: v < SPEEDS[0] ? 'vento inferiore a 80 km/h: usata la riga 80 km/h' : null };
  const hi = SPEEDS.findIndex((s) => s >= v);
  const lo = hi - 1;
  if (SPEEDS[hi] === v || mode === 'upper') return { kind: 'single', i: hi };
  return { kind: 'interp', lo, hi, t: (v * v - SPEEDS[lo] ** 2) / (SPEEDS[hi] ** 2 - SPEEDS[lo] ** 2) };
}

const weights = (pick) => (pick.kind === 'single' ? [[pick.i, 1]] : [[pick.lo, 1 - pick.t], [pick.hi, pick.t]]);

function lookup(tab, rp, cp) {
  let v = 0, p = false;
  const used = [];
  for (const [r, wr] of weights(rp))
    for (const [c, wc] of weights(cp)) {
      const w = wr * wc;
      if (w <= 0) continue;
      const cell = TABLES[tab][r][c];
      v += cell.v * w;
      p = p || cell.p;
      used.push([r, c]);
    }
  return { v, p, used };
}

/**
 * Calcola la zavorra.
 * @param {object} state  { frame, pitch, wind, calcMode, devs[] }
 * @param {number} [windOverride] velocità alternativa (per la tabella completa)
 */
export function compute(state, windOverride) {
  const fr = FRAMES[state.frame];
  const tab = `${fr.w}-${state.pitch}`;
  const [areaMode, windMode] = MODES[state.calcMode] || MODES.obo;
  const devs = (state.devs || []).filter((d) => d.w > 0 && d.h > 0 && d.q > 0);
  const sideArea = { A: 0, B: 0 };
  let weight = 0, maxW = 0, maxH = 0;
  devs.forEach((d) => {
    const s = fr.double ? d.side || 'A' : 'A';
    sideArea[s] += (d.w * d.h / 100) * d.q;
    weight += (+d.kg || 0) * d.q;
    maxW = Math.max(maxW, d.w);
    maxH = Math.max(maxH, d.h);
  });
  const area = Math.max(sideArea.A, sideArea.B);
  const wind = windOverride ?? state.wind;
  const cp = colPick(area, areaMode);
  const rp = rowPick(wind, windMode);
  const out = { fr, tab, devs, sideArea, area, weight, maxW, maxH, cp, rp, wind, areaMode, windMode };

  if (!devs.length) return { ...out, errCode: 'empty', err: "Inserisci almeno un'apparecchiatura con dimensioni e quantità." };
  if (maxW > fr.w)
    return {
      ...out,
      errCode: 'width',
      err: `Telaio ${fr.name} non idoneo: apparecchiatura larga ${fmt(maxW)} mm, telaio ${fmt(fr.w)} mm.`,
      suggest: maxW <= 1500 && fr.w < 1500 ? famiglia(fr) + '1500' : null,
    };
  if (fr.wall) {
    const q = pressioneVento(wind);
    return { ...out, wall: true, errCode: 'wall', err: null, q, force: q * area / 10000, total: 0, table: null, paren: false, used: [], raw: 0, perSide: null };
  }
  if (cp.kind === 'out')
    return { ...out, errCode: 'area', err: `Area frontale ${fmt(area)} cm² oltre la tabella OBO (max 11.500 cm²): calcolo non possibile con il metodo del manuale.` };
  if (rp.kind === 'out')
    return { ...out, errCode: 'wind', err: `Vento ${fmt(wind)} km/h oltre la tabella OBO (max 170 km/h): serve un calcolo strutturale specifico.` };

  const lk = lookup(tab, rp, cp);
  const raw = lk.v - weight;
  const total = Math.max(0, raw);
  return { ...out, table: lk.v, paren: lk.p, used: lk.used, raw, total, perSide: fr.double ? total / 2 : null };
}

/** Tabella completa 80-170 km/h con lo stesso metodo. */
export function windTable(state) {
  return SPEEDS.map((s, i) => {
    const r = compute(state, s);
    return {
      kmh: s,
      pressure: PRESS[i],
      table: r.err || r.wall ? null : r.table,
      ballast: r.err ? null : r.wall ? 0 : Math.ceil(r.total),
      force: r.wall ? r.force : null,
      perSide: r.err || !r.fr.double ? null : Math.ceil(r.perSide),
      verify: !r.err && r.paren,
    };
  });
}

/** Controllo dimensionale del telaio scelto. level: ok | warn | crit */
export function frameFit(r) {
  if (!r.devs.length) return null;
  const fr = r.fr;
  const side = (fr.w - r.maxW) / 2;
  const big = famiglia(fr) + '1500';
  const small = famiglia(fr) + '1000';
  const msgs = [];
  let level = 'ok', switchTo = null;
  if (r.maxW > fr.w) {
    level = 'crit';
    if (r.suggest) {
      const s = FRAMES[r.suggest];
      msgs.push(`✕ ${fr.name} non adatto: l'apparecchiatura più larga misura ${fmt(r.maxW)} mm, il telaio ${fmt(fr.w)} mm. Usa il ${s.name} (${s.code}).`);
      switchTo = r.suggest;
    } else msgs.push(`✕ Nessun telaio WRR adatto: l'apparecchiatura più larga misura ${fmt(r.maxW)} mm, oltre il massimo disponibile (1.500 mm). Contatta l'ufficio tecnico OBO.`);
  } else if (side < 50) {
    level = 'warn';
    msgs.push(`! ${fr.name} adatto in larghezza, ma con margine ridotto: ${fmt(r.maxW)} mm su ${fmt(fr.w)} mm, circa ${fmt(side)} mm liberi per lato. Verifica larghezza utile interna e spazi di ventilazione richiesti dal costruttore dell'inverter.`);
    if (fr.w < 1500) switchTo = big;
  } else {
    msgs.push(`✓ ${fr.name} adatto in larghezza: apparecchiatura più larga ${fmt(r.maxW)} mm su ${fmt(fr.w)} mm, circa ${fmt(side)} mm liberi per lato.`);
    if (fr.w === 1500 && r.maxW <= 900) {
      msgs.push(`Basta anche il telaio più piccolo ${FRAMES[small].name} (${FRAMES[small].code}): confronta la zavorra prima di scegliere.`);
      switchTo = small;
    }
  }
  if (r.errCode === 'area') {
    level = 'crit';
    msgs.push(`✕ Area frontale troppo grande per le tabelle OBO: ${fmt(r.area)} cm², massimo 11.500 cm²${fr.double ? ' per lato' : ''}.`);
  }
  const H = fr.h || FRAME_HEIGHT;
  if (r.maxH >= H) {
    level = 'crit';
    msgs.push(`✕ Troppo alta: l'apparecchiatura più alta misura ${fmt(r.maxH)} mm, il telaio è alto ${fmt(H)} mm in tutto.`);
  }
  const pg = pioggiaDiTraverso(r);
  if (pg.applicabile && pg.righe.length) {
    const rif = `pioggia ${PIOGGIA.caduta} m/s con vento ${PIOGGIA.vento} km/h`;
    const noP = pg.righe.filter((x) => x.stato !== 'protetta');
    if (pg.wall) {
      if (level === 'ok') level = 'warn';
      msgs.push(`! Pioggia di traverso: il telaio a parete non ha la tettoia, le apparecchiature non sono riparate dal telaio. Prevedi una protezione (tettuccio o riparo della parete).`);
    } else if (noP.length) {
      if (level === 'ok') level = 'warn';
      const p0 = noP.reduce((a, b) => (b.perc > a.perc ? b : a));
      msgs.push(`! Pioggia di traverso (${rif}${pg.assunta ? '; sezione della tettoia F assunta come quella del D, da confermare con OBO' : ''}): ${noP.length} apparecchiature su ${pg.righe.length} non riparate del tutto. La più esposta è la n. ${p0.n}: ${fmt(p0.perc)} % della faccia bagnata (da ${fmt(p0.da)} a ${fmt(p0.a)} mm sotto la gronda). Le facce laterali restano aperte.`);
    } else {
      msgs.push(`✓ Pioggia di traverso (${rif}${pg.assunta ? '; sezione della tettoia F assunta come quella del D, da confermare con OBO' : ''}): la faccia frontale di tutte le apparecchiature è riparata dalla tettoia. Le facce laterali restano aperte.`);
    }
  }
  return { level, msgs, switchTo, note: `Altezza: apparecchiatura più alta ${fmt(r.maxH)} mm. Il telaio è alto ${fmt(H)} mm${fr.wall ? '' : ' compresi piedi e tettoia'}; l'altezza utile ${fr.wall ? 'del telaio' : 'sotto la tettoia'} non è dichiarata da OBO, quindi va verificata.` };
}

/** Dispone le apparecchiature di un lato sotto la tettoia: file da sinistra a destra, dall'alto verso il basso. */
export function disposizione(devs, larghezza) {
  const gap = 40, posti = [], file = [];
  let x = 0, y = 0, hFila = 0;
  devs.forEach((d, i) => {
    for (let k = 0; k < (d.q || 0); k++) {
      const w = d.w || 0, h = d.h || 0;
      if (x > 0 && x + w > larghezza) { file.push(hFila); y += hFila + gap; x = 0; hFila = 0; }
      posti.push({ x, y, w, h, nome: d.d || 'Apparecchiatura', kg: d.kg || 0, prof: d.p || 0, i: d._i ?? i, n: d._da != null ? d._da + k : posti.length + 1 });
      x += w + gap; hFila = Math.max(hFila, h);
    }
  });
  file.push(hFila);
  // centra ogni fila nel telaio
  const righe = {};
  posti.forEach((p) => { (righe[p.y] = righe[p.y] || []).push(p); });
  Object.values(righe).forEach((r) => { const usato = r[r.length - 1].x + r[r.length - 1].w, dx = Math.max(0, (larghezza - usato) / 2); r.forEach((p) => (p.x += dx)); });
  return { posti, altezza: y + (file[file.length - 1] || 0) };
}


/**
 * Sezione della tettoia dei telai autoportanti. D: misurata sul disegno quotato OBO del D1000 (17/12/2026, Marco):
 * tettoia a doppia falda larga 894 mm (447 mm per lato dall'asse del montante), gronda 433 mm sotto il colmo (circa 45°).
 * F: manca il disegno quotato, si assume la stessa sezione per lato (da confermare con OBO). W (a parete): senza tettoia.
 */
export const TETTOIA_D = { semiLarghezza: 447, quotaGronda: 433, spessoreMontante: 10 };
/** Pioggia di riferimento per la verifica indicativa: velocità di caduta (m/s) e vento che la spinge di traverso (km/h). */
export const PIOGGIA = { caduta: 6, vento: 50 };

/**
 * Verifica indicativa della protezione dalla pioggia di traverso sotto la tettoia (tutti i telai).
 * Sulla faccia frontale di un'apparecchiatura, a profondità z sotto la gronda, la pioggia arriva se z · tanθ supera
 * la sporgenza della gronda davanti alla faccia (tanθ = vento ÷ velocità di caduta). Le facce laterali restano aperte:
 * la pioggia dai lati non è coperta dalla tettoia. Profondità dell'apparecchiatura mancante: 250 mm (da inserire).
 * Per ogni apparecchiatura: zona non protetta (da/a mm sotto la gronda) e vento oltre il quale il bordo alto (vLim)
 * e la faccia intera (vTot) si bagnano.
 */
export function pioggiaDiTraverso(r, pioggia = PIOGGIA) {
  const fr = r.fr;
  if (!fr) return { applicabile: false, motivo: 'telaio non scelto' };
  const wall = !!fr.wall;
  const T = TETTOIA_D, tan = pioggia.vento / 3.6 / pioggia.caduta;
  const righe = [];
  (fr.double ? ['A', 'B'] : ['A']).forEach((lato) => {
    const devs = r.devs.filter((d) => !fr.double || (d.side || 'A') === lato);
    disposizione(devs, fr.w).posti.forEach((p) => {
      const prof = p.prof || 250;
      const sporg = wall ? -Infinity : T.semiLarghezza - T.spessoreMontante - prof; // gronda davanti alla faccia frontale
      const protetto = sporg > 0 ? sporg / tan : 0;                                // profondità sotto la gronda riparata
      const z0 = p.y, z1 = p.y + p.h;                                              // dalla gronda al bordo alto e basso
      const da = Math.max(z0, protetto), esposto = Math.max(0, z1 - da);
      const vDi = (z) => (z <= 0 ? Infinity : sporg > 0 ? (sporg / z) * pioggia.caduta * 3.6 : 0);
      const stato = esposto <= 0.5 ? 'protetta' : esposto >= p.h - 0.5 ? 'esposta' : 'parziale';
      righe.push({ n: p.n, nome: p.nome, lato, prof, sporg: wall ? null : sporg, protetto, esposto, da: esposto > 0 ? da : null, a: esposto > 0 ? z1 : null,
        perc: p.h ? (esposto / p.h) * 100 : 0, vLim: vDi(z0), vTot: vDi(z1), stato });
    });
  });
  return { applicabile: true, wall, assunta: !fr.double && !wall, righe, pioggia, tan };
}

/** Distanza (mm) tra la sommità del telaio autoportante e la prima fila di apparecchiature (tettoia 90 mm + 40 mm), come nel disegno della relazione. */
export const SOTTO_TETTOIA = 130;
/** Coefficienti parziali EN 1990, tab. A1.2(A) (EQU): azioni permanenti stabilizzanti e azioni variabili sfavorevoli. */
export const GAMMA_STB = 0.9, GAMMA_Q = 1.5;

/**
 * Verifica indicativa a ribaltamento di un telaio autoportante (F o D) sotto la spinta del vento.
 * Ipotesi (scritte nella relazione): vento perpendicolare alla faccia delle apparecchiature del lato più carico;
 * spinta = pressione × area frontale (senza coefficienti di forza, come le tabelle OBO), applicata nel baricentro
 * delle apparecchiature disposte come nel disegno; ribaltamento attorno al bordo dell'ingombro in pianta (profondità);
 * peso di telaio (scheda tecnica OBO: articolo completo, tettoia e passerelle comprese), apparecchiature e zavorra (sulle passerelle dei piedi) al centro dell'ingombro.
 * @param {object} state stato del calcolo
 * @param {object} r risultato di compute(state)
 * @param {number} [q] pressione del vento kN/m² (predefinita: quella della velocità di progetto)
 */
export function ribaltamento(state, r, q) {
  const fr = r.fr;
  if (fr.wall || r.err || !fr.prof || !fr.kg) return null;
  const g = 9.81, H = FRAME_HEIGHT, b = fr.prof / 1000;
  const lato = fr.double && r.sideArea.B > r.sideArea.A ? 'B' : 'A';
  const devs = r.devs.filter((d) => !fr.double || (d.side || 'A') === lato);
  const { posti } = disposizione(devs, fr.w);
  const aTot = posti.reduce((s, p) => s + p.w * p.h, 0);
  if (!aTot) return null;
  const zc = posti.reduce((s, p) => s + p.w * p.h * (H - SOTTO_TETTOIA - p.y - p.h / 2), 0) / aTot / 1000; // m dal piano di appoggio
  const pv = q ?? pressioneVento(r.wind);
  const F = pv * aTot / 1e6; // kN
  const zavorra = Math.ceil(r.total);
  const pesoKg = fr.kg + r.weight + zavorra;
  const Mrib = F * zc, Mstab = pesoKg * g / 1000 * b / 2; // kNm, valori caratteristici
  const MribD = GAMMA_Q * Mrib, MstabD = GAMMA_STB * Mstab;
  // zavorra minima perché la verifica sia soddisfatta (kg)
  const zavMin = Math.max(0, Math.ceil((MribD / (GAMMA_STB * g / 1000 * b / 2)) - fr.kg - r.weight));
  return { lato, b, zc, q: pv, F, pesoKg, telaioKg: fr.kg, zavorra, Mrib, Mstab, MribD, MstabD, sicurezza: Mrib > 0 ? Mstab / Mrib : Infinity, ok: MstabD >= MribD, zavMin };
}

/** Testo pronto da incollare nella mail al cliente. */
export function emailText(state) {
  const fr = FRAMES[state.frame];
  const devs = state.devs
    .filter((d) => d.q > 0)
    .map((d) => `${d.q} × ${d.d || 'apparecchiatura'} (${fmt(d.w)}×${fmt(d.h)} mm, ${fmt(d.kg, 1)} kg)`)
    .join(', ');
  if (fr.wall) {
    const l = [`Il calcolo considera: ${devs}; telaio a parete ${fr.name} (${fr.code}): non si zavorra, va fissato alla parete.`, '', 'km/h\tPressione kN/m²\tSpinta del vento sulle apparecchiature kN'];
    for (const row of windTable(state)) l.push(`${row.kmh}\t${fmt(row.pressure, 2)}\t${row.force == null ? '–' : fmt(row.force, 2)}`);
    l.push('', 'Spinta = pressione cinetica × area frontale, senza coefficienti di forza e di esposizione: indicativa, per scegliere tasselli e verificare la parete con il costruttore del fissaggio. Eventuali carichi da neve da valutare.');
    return l.join('\n');
  }
  const lines = [`Il calcolo considera: ${devs}; telaio ${fr.name} (${fr.code}); inclinazione ${state.pitch}°.`, ''];
  lines.push(fr.double ? 'km/h\tKg zavorra totale\tKg per lato' : 'km/h\tKg zavorra');
  let anyP = false;
  for (const row of windTable(state)) {
    if (row.ballast == null) { lines.push(`${row.kmh}\t–`); continue; }
    const st = row.verify ? '*' : '';
    anyP = anyP || row.verify;
    lines.push(fr.double ? `${row.kmh}\t${fmt(row.ballast)} kg${st}\t${fmt(row.perSide)} kg${st}` : `${row.kmh}\t${fmt(row.ballast)} kg${st}`);
  }
  lines.push('', 'Valori riferiti al solo carico del vento, eventuali carichi da neve da valutare' + (anyP ? '; i valori contrassegnati con * sono da verificare mediante calcolo strutturale specifico.' : '.'));
  return lines.join('\n');
}
