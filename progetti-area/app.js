/*
 * Progetti in area – pagina solo per l'amministratore (OBO Hub).
 * Accesso: sessione + Microsoft Authenticator (aal2) + e_admin, come Manutenzione app.
 * I file del report (aziende, contatti) si leggono nel browser e restano nel browser (IndexedDB): niente invio, niente GitHub.
 * I calcoli stanno in calcolo.js (con calcolo.test.js).
 */
import { CONFIG } from "../config.js";
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { leggiCartella } from "./cartella.js";
import { creaXlsx, righeDati } from "./esporta-excel.js";
import * as SY from "./sync.js";
import * as RB from "./rubrica.js";
import { leggiXlsx, versioneDaNome, unisci, preparaDati, calcola, ordina, raggruppaAziende, raggruppaTutte, chiaveAzienda, normReg, IMPOSTAZIONI } from "./calcolo.js";

/* ===== utilità ===== */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const punti = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');   // sempre i punti delle migliaia (it-IT non li mette sotto 10.000)
const fmt = n => (n == null || isNaN(n)) ? '–' : punti(n);
const fmtDate = ts => ts ? new Date(ts).toLocaleDateString('it-IT', {timeZone: 'UTC'}) : '';
const tick = () => new Promise(r => setTimeout(r, 0));
const coll = new Intl.Collator('it', {numeric: true, sensitivity: 'base'});

/* ===== archivio nel browser (IndexedDB) ===== */
const idb = {
  open(){ return new Promise((res, rej) => { const r = indexedDB.open('progetti-area', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get(k){ const db = await this.open(); return new Promise((res, rej) => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
  async set(k, v){ const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); },
  async del(k){ const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); }
};
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

/* ===== stato ===== */
const S = {files: [], grezzi: null, bds: new Map(), D: null, set: Object.assign({}, IMPOSTAZIONI, lsGet('pa.set', {})),
           tab: 'A', sub: 'prog', sort: {k: 'val', dir: -1}, open: new Set(), page: 1, R: null};
const PAGE = 150;

/* ===== rubrica a mano: nome di riferimento e cellulare, per azienda (c) e per azienda dentro un progetto (r) =====
 * Resta solo in questo browser (localStorage), separata dai dati dei file: «Dimentica i dati» non la tocca. Si può salvare in un file da «Controlli sui dati». */

/* formati automatici: nome «Laura ROSSI» (regola comune di OBO Hub, ../nomi.js), cellulare «347 555 5555», email in minuscolo */
function formatNome(v){ v = String(v || '').trim(); return window.oboNome ? window.oboNome(v) : v; }
function formatTel(v){
  v = String(v || '').trim(); if (!v) return '';
  let d = v.replace(/[^\d+]/g, ''), pre = '';
  if (d.startsWith('+39') || d.startsWith('0039')) { pre = '+39 '; d = d.replace(/^(\+39|0039)/, ''); }
  else if (d.startsWith('+')) return v.replace(/\s+/g, ' ');       // numero estero: lo lascio come scritto
  d = d.replace(/\D/g, '');
  if (d.length < 6) return v;                                        // troppo corto per capirlo
  return pre + (d.length === 10 ? d.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3') : d.replace(/^(\d{3})(\d{3})(\d+)$/, '$1 $2 $3'));
}
function formatMail(v){ return String(v || '').trim().toLowerCase().replace(/\s+/g, ''); }
const FORMATO = {n: formatNome, t: formatTel, m: formatMail};
const RUB = RB.normalizza(lsGet('pa.contatti', {}));
const nomeAz = c => String(c.RAGSOC || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/* il riferimento di riga si aggancia al NUMERO DI PROGETTO + azienda. Se la chiave dell'azienda cambia da un mese all'altro
 * (P.IVA aggiunta, comune corretto), lo ritrovo dal numero di progetto e dal nome dell'azienda. */
function rubKey(pid, c){
  const k = pid + '|' + chiaveAzienda(c);
  if (RUB.r[k]) return k;
  const a = nomeAz(c), pre = pid + '|';
  if (a) for (const [kk, o] of Object.entries(RUB.r)) if (kk.startsWith(pre) && o.a === a) return kk;
  return k;
}
const rubSalva = () => { lsSet('pa.contatti', RUB); pianificaRub(); };
/* una riga può avere più persone di riferimento; sotto compaiono, da confermare con un tocco, quelle già indicate per la stessa azienda in altri progetti */
function rubPersona(p){
  const inp = (f, tipo, label, pl) => `<input type="${tipo}" class="rub-i" data-f="${f}" maxlength="80" aria-label="${label}" placeholder="${pl}" value="${esc(p[f] || '')}">`;
  return `<div class="rub" data-i="${esc(p.i || '')}">${inp('n', 'text', 'Nome di riferimento', 'Nome COGNOME')}${inp('t', 'tel', 'Cellulare', 'Cellulare')}${inp('m', 'email', 'Email', 'Email')}`
    + `<span class="rub-l">${p.t ? `<a class="s" href="tel:${esc(p.t.replace(/[^\d+]/g, ''))}">chiama</a>` : ''}${p.m ? `<a class="s" href="mailto:${esc(p.m)}">scrivi</a>` : ''}</span>`
    + `<button type="button" class="btn rub-x" data-rub="togli" title="Togli questa persona (resta nello storico)" aria-label="Togli questa persona">×</button></div>`;
}
function rubCell(scope, key, nomeCorr, ckey){
  const ps = RB.attive(RUB[scope][key]), sug = RB.suggerimenti(RUB, {scope, key, ckey, nomeAz: nomeCorr});
  return `<div class="rubs" data-s="${scope}" data-k="${esc(key)}" data-a="${esc(nomeCorr || '')}" data-ck="${esc(ckey || '')}">`
    + (ps.length ? ps.map(rubPersona).join('') : rubPersona({i: '', n: '', t: '', m: ''}))
    + `<button type="button" class="btn rub-add" data-rub="agg">＋ Un'altra persona</button>`
    + (sug.length ? `<div class="rub-sug"><span class="muted">Già indicate per questa azienda, tocca per aggiungere:</span> ${sug.map((p, k) => `<button type="button" class="btn" data-rub="sug" data-si="${k}" title="Aggiungi a questa riga">＋ ${esc([p.n, p.t].filter(Boolean).join(' · ') || p.m)}${p.volte > 1 ? ' (' + p.volte + ' progetti)' : ''}</button>`).join('')}</div>` : '')
    + `</div>`;
}
function rubEsporta(){
  const blob = new Blob([JSON.stringify({versione: 2, salvato: new Date().toISOString(), c: RUB.c, r: RUB.r}, null, 1)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'rubrica-progetti-area-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
async function rubImporta(file){
  try {
    const d = JSON.parse(await file.text()), m = RB.unisci(RUB, d);
    const n = Object.values(m.c).concat(Object.values(m.r)).reduce((s, v) => s + RB.attive(v).length, 0);
    RUB.c = m.c; RUB.r = m.r; rubSalva();
    setStatus(`Rubrica caricata: ${n} persone in totale (le tue non sono state toccate)`); setTimeout(() => setStatus(''), 3000); renderView();
  } catch (e) { setStatus('File della rubrica non valido'); setTimeout(() => setStatus(''), 3000); }
}
function setStatus(msg){ const el = $('#status'); el.textContent = msg || ''; el.classList.toggle('on', !!msg); }
function prepara(){ S.D = preparaDati(S.grezzi, S.bds); }

/* ===== caricamento file ===== */
async function elabora(lista, infos, bdsRows){
  const gotData = infos.some(i => i.opp || i.az);
  if (!gotData && bdsRows.length && S.grezzi){           // solo il file BDS: aggiorno la mappa, tengo il resto
    S.bds = new Map(bdsRows.map(r => [r.CATEGORIA, r.SETTORE || '']));
    S.files = S.files.concat(infos); await persist(); prepara(); buildFilters(); refresh();
    setStatus('Mappa BDS aggiornata'); setTimeout(() => setStatus(''), 2000); return;
  }
  if (!gotData){ setStatus('Nei file non trovo i fogli Opportunita e Aziende'); setTimeout(() => setStatus(''), 6000); return; }
  const U = unisci(lista);
  S.grezzi = {opp: U.opp, az: U.az}; S.files = infos;
  if (bdsRows.length) S.bds = new Map(bdsRows.map(r => [r.CATEGORIA, r.SETTORE || '']));
  setStatus('Preparo i dati…'); await tick();
  await persist();
  prepara(); buildFilters(); refresh(); showApp();
  setStatus('');
}
async function persist(daCloud){
  try { await idb.set('data', {opp: S.grezzi.opp, az: S.grezzi.az, bds: [...S.bds], files: S.files, savedAt: Date.now()}); } catch (e) { console.warn('Salvataggio nel browser non riuscito', e); }
  if (!daCloud){ lsSet('pa.sporco', true); pianificaSync(); }
}
async function restore(){
  try {
    const d = await idb.get('data');
    if (!d || !d.opp || !d.opp.length) return false;
    S.grezzi = {opp: d.opp, az: d.az || []}; S.bds = new Map(d.bds || []); S.files = d.files || [];
    prepara(); buildFilters(); refresh(); showApp(); return true;
  } catch (e) { return false; }
}
function showApp(){
  renderSync();
  $('#drop').hidden = true; $('#dati').hidden = false; $('#forget').hidden = false;
  const vers = S.files.filter(f => !f.guessed && f.ver).map(f => f.ver);
  const last = vers.length ? new Date(Math.max(...vers)).toLocaleDateString('it-IT', {month: 'long', year: 'numeric', timeZone: 'UTC'}) : '';
  const ids = new Set(S.D.opp.map(r => r.id)).size;
  $('#sub').textContent = `${fmt(ids)} progetti · ${fmt(S.D.az.length)} righe aziende · ${S.files.length} file${last ? ' · ultimo mese: ' + last : ''}`;
}

/* ===== filtri ===== */
function fillSelect(el, values, cur, all){
  el.innerHTML = `<option value="">${esc(all)}</option>` + values.map(v => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
}
function drawChips(el, opts, selected, onToggle){
  el.innerHTML = opts.map(([k, v]) => `<button type="button" class="chip" data-k="${esc(k)}" aria-pressed="${selected.has(k)}">${esc(v.name)}</button>`).join('');
  el.onclick = e => { const b = e.target.closest('.chip'); if (!b) return; onToggle(b.dataset.k); };
}
function toggleIn(arr, k){ const i = arr.indexOf(k); if (i >= 0) arr.splice(i, 1); else arr.push(k); }
function buildFilters(){
  const st = S.set;
  fillSelect($('#f-avanz'), S.D.opts.avanz, st.avanz, 'Tutti');
  $('#f-avanzB').innerHTML = `<option value="">Tutti gli avanzamenti</option><option value="__no">Solo quello scelto a sinistra</option>` + S.D.opts.avanz.map(v => `<option value="${esc(v)}"${v === st.avanzB ? ' selected' : ''}>${esc(v)}</option>`).join('');
  $('#f-avanzB').value = st.avanzB || '';
  fillSelect($('#f-sett'), S.D.opts.sett, st.sett, 'Tutti');
  fillSelect($('#f-bds'), S.D.opts.bds, st.bds, 'Tutti');
  fillSelect($('#f-cat'), S.D.opts.cat, st.cat, 'Tutte');
  $('#w-bds').hidden = !S.D.opts.bds.length;
  $('#f-azsame').checked = st.azSame;
  $('#f-soglia').value = fmt(st.soglia); $('#f-solosopra').checked = !!st.soloSopra;
  $('#f-grande').checked = st.grande;
  $('#f-q').value = st.q;
  drawChips($('#c-proj'), S.D.opts.regProj, new Set(st.regProj), k => { toggleIn(st.regProj, k); if (st.azSame) st.regAz = st.regProj.slice(); buildChips(); refresh(); });
  drawChips($('#c-az'), S.D.opts.regAz, new Set(st.azSame ? st.regProj : st.regAz), k => {
    if (st.azSame){ st.azSame = false; $('#f-azsame').checked = false; st.regAz = st.regProj.slice(); }
    toggleIn(st.regAz, k); buildChips(); refresh();
  });
  $('#roles').innerHTML = S.D.opts.roles.map(r => `<label class="chk"><input type="checkbox" data-role="${esc(r)}"${st.roles.includes(r) ? ' checked' : ''}> ${esc(r)}</label>`).join('') || '<span class="muted small">Nessun ruolo</span>';
  roleCount();
}
function buildChips(){
  const st = S.set;
  for (const b of $('#c-proj').children) b.setAttribute('aria-pressed', st.regProj.includes(b.dataset.k));
  const a = st.azSame ? st.regProj : st.regAz;
  for (const b of $('#c-az').children) b.setAttribute('aria-pressed', a.includes(b.dataset.k));
}
function roleCount(){ const n = S.set.roles.length; $('#roleCount').textContent = n ? `(${n})` : '(tutti)'; }
function bindFilters(){
  const st = S.set;
  const bind = (id, key) => $(id).addEventListener('change', e => { st[key] = e.target.value; S.open.clear(); refresh(); });
  bind('#f-avanz', 'avanz'); bind('#f-avanzB', 'avanzB'); bind('#f-sett', 'sett'); bind('#f-bds', 'bds'); bind('#f-cat', 'cat');
  $('#f-azsame').addEventListener('change', e => { st.azSame = e.target.checked; if (st.azSame) st.regAz = st.regProj.slice(); buildChips(); refresh(); });
  $('#f-solosopra').addEventListener('change', e => { st.soloSopra = e.target.checked; refresh(); });
  $('#f-soglia').addEventListener('input', e => {   // si scrive anche con i punti (2.000.000): li tolgo, calcolo e rimetto i punti
    const n = parseInt(String(e.target.value).replace(/\D/g, ''), 10) || 0;
    st.soglia = n; e.target.value = n ? punti(n) : ''; refresh();
  });
  $('#f-grande').addEventListener('change', e => { st.grande = e.target.checked; refresh(); });
  let t; $('#f-q').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; S.open.clear(); refresh(); }, 200); });
  $('#roles').addEventListener('change', e => { const r = e.target.dataset.role; if (r == null) return; toggleIn(st.roles, r); roleCount(); refresh(); });
}

/* ===== schede e viste ===== */
const TIERS = {
  A: {name: 'Aziende in area', color: 'var(--a)', desc: 'Progetti nella tua area con almeno un\'azienda nella tua area: tutti, senza limiti.'},
  B: {name: 'Importanti, aziende fuori area', color: 'var(--b)', desc: 'Progetti importanti nella tua area le cui aziende sono tutte fuori area, anche se non ancora assegnati (l’avanzamento si sceglie nel filtro dedicato).'},
  C: {name: 'Resto', color: 'var(--c)', desc: 'Gli altri progetti nella tua area: aziende solo fuori area (sotto soglia) o nessuna azienda indicata.'},
  Z: {name: 'Per azienda', color: 'var(--muted, #6c757d)', desc: 'La vista al contrario: ogni azienda con tutti i suoi lavori, in area e fuori area, di tutti e tre i gruppi. Valgono gli stessi filtri e la stessa ricerca.'}
};
function refresh(){
  S.R = calcola(S.D, S.set); S.page = 1; S.Z = null;
  const st = S.set;
  $('#grandeLbl').textContent = 'Conta come importante anche GRANDE_PROGETTO' + (!st.grande && S.R.grandeExtra ? ` (+${S.R.grandeExtra})` : '');
  renderKpis(); renderView(); renderDiag(); lsSet('pa.set', st);
}
const aziendeTutte = () => S.Z || (S.Z = raggruppaTutte(S.R.list, S.R.aset));
function tileZ(){
  const z = aziendeTutte(), dentro = z.filter(e => e.inArea).length;
  return `<button class="kpi" role="tab" data-tier="Z" aria-selected="${S.tab === 'Z'}">
      <div class="l"><span class="dot" style="background:${TIERS.Z.color}"></span>${esc(TIERS.Z.name)}</div>
      <div class="n">${fmt(z.length)}</div><div class="kv">aziende · ${fmt(dentro)} in area · ${fmt(z.length - dentro)} fuori</div></button>`;
}
function renderKpis(){
  const R = S.R, T = R.tot, tot = R.total || 1;
  const pct = n => Math.round(n / tot * 100) + '%';
  const tile = k => `<button class="kpi" role="tab" data-tier="${k}" aria-selected="${S.tab === k}">
      <div class="l"><span class="dot" style="background:${TIERS[k].color}"></span>${esc(TIERS[k].name)}</div>
      <div class="n">${fmt(T[k].n)}</div><div class="kv">${pct(T[k].n)} · valore ${fmt(T[k].v)}</div></button>`;
  $('#kpis').innerHTML = `<div class="kpi"><div class="l">Progetti nella tua area</div><div class="n">${fmt(R.total)}</div>
      <div class="kv">valore ${fmt(T.A.v + T.B.v + T.C.v)}</div></div>` + tile('A') + tile('B') + tile('C') + tileZ();
  $('#split').innerHTML = ['A', 'B', 'C'].filter(k => T[k].n).map(k => `<i style="background:${TIERS[k].color};flex:${T[k].n}"></i>`).join('');
}
function aziendeCell(p){
  const tags = [];
  if (p.inA.length){
    for (const c of p.inA.slice(0, 2)) tags.push(`<span class="tag in" title="${esc(c.RUOLO)}">${esc(c.RAGSOC)}</span>`);
    if (p.inA.length > 2) tags.push(`<span class="tag">+${p.inA.length - 2}</span>`);
    tags.push(`<div class="s">${p.inA.length} in area · ${p.outA.length} fuori</div>`);
  } else if (p.outA.length){
    const by = new Map(); for (const c of p.outA){ const n = normReg(c.REGIONE_NOME) || 'n.d.'; by.set(n, (by.get(n) || 0) + 1); }
    tags.push([...by].map(([n, c]) => `<span class="tag">${esc(n)} ${c}</span>`).join(''));
    tags.push(`<div class="s">tutte fuori area</div>`);
  } else tags.push('<span class="s">nessuna azienda indicata</span>');
  return tags.join('');
}
function companyTable(p, aset){
  const cs = p.comps.slice().sort((a, b) => (aset.has(b.regKey) - aset.has(a.regKey)) || coll.compare(a.RUOLO || '', b.RUOLO || ''));
  if (!cs.length) return '<p class="muted">Nessuna azienda indicata per questo progetto.</p>';
  return `<table><thead><tr><th>Ruolo</th><th>Azienda</th><th>Sede</th><th>Contatti</th><th>Riferimento, cellulare, email (a mano)</th><th>Area</th></tr></thead><tbody>${cs.map(c => `<tr>
    <td>${esc(c.RUOLO)}</td><td><b>${esc(c.RAGSOC)}</b>${c.PRESSO ? `<div class="s">${esc(c.PRESSO)}</div>` : ''}${c.PIVA ? `<div class="s">P.IVA ${esc(c.PIVA)}</div>` : ''}</td>
    <td>${esc(c.INDIR_NOME)}<div class="s">${esc([c.CAP_NOME, c.COMUNE_NOME, c.PROV_NOME ? '(' + c.PROV_NOME + ')' : ''].filter(Boolean).join(' '))} · ${esc(normReg(c.REGIONE_NOME) || 'regione n.d.')}</div></td>
    <td>${contacts(c)}</td><td>${rubCell('r', rubKey(p.id, c), nomeAz(c), chiaveAzienda(c))}</td><td>${aset.has(c.regKey) ? '<span class="tag in">in area</span>' : '<span class="tag">fuori area</span>'}</td></tr>`).join('')}</tbody></table>`;
}
function contacts(c){
  const out = [];
  if (c.TEL) out.push(`<a href="tel:${esc(String(c.TEL).replace(/\s/g, ''))}">${esc(c.TEL)}</a>`);
  if (c.EMAIL) out.push(`<a href="mailto:${esc(c.EMAIL)}">${esc(c.EMAIL)}</a>`);
  if (c.WEB) out.push(esc(c.WEB));
  return out.join('<br>') || '<span class="s">–</span>';
}
function detailRow(p, aset){
  const r = p.rep;
  const facts = [['Committenza', r.GENERE_COMMITTENZA], ['Costruzione', r.GENERE_COSTRUZIONE], ['Realizzazione', r.REALIZZAZIONE], ['Stadio', r.STADIO], ['Appalto', r.APPALTO], ['Categoria', r.CATEGORIA], ['Settore', r.SETTORE]]
    .filter(f => f[1]).map(f => `<span>${esc(f[0])}: <b>${esc(f[1])}</b></span>`).join('');
  return `<tr class="drow"><td colspan="8">${r.DESCRIZIONE ? `<p>${esc(r.DESCRIZIONE)}</p>` : ''}<div class="facts">${facts}${p.rows > 1 ? `<span>${p.rows} righe nel file per questo progetto (uso la più recente)</span>` : ''}</div>${companyTable(p, aset)}</td></tr>`;
}
function th(k, label, cls){
  const on = S.sort.k === k;
  return `<th data-sort="${k}" class="${cls || ''}${on ? ' sorted' + (S.sort.dir > 0 ? ' asc' : '') : ''}">${label}</th>`;
}
function currentList(){ return S.tab === 'Z' ? S.R.list : S.R.list.filter(p => p.tier === S.tab); }
function renderView(){
  const T = TIERS[S.tab], list = currentList(), isA = S.tab === 'A', isZ = S.tab === 'Z';
  if (!isA) S.sub = 'prog';
  const head = `<div class="vhead"><div><h2>${esc(T.name)} <span class="muted">· ${isZ ? fmt(aziendeTutte().length) + ' aziende' : fmt(list.length) + ' progetti'}</span></h2><p class="muted">${esc(T.desc)}</p></div>
    <div class="actions">${isA ? `<div class="seg"><button data-sub="prog" aria-pressed="${S.sub === 'prog'}">Progetti</button><button data-sub="az" aria-pressed="${S.sub === 'az'}">Aziende da visitare</button></div>` : ''}
    <button class="btn" id="export" title="Excel con solo i dati di questa scheda e dei filtri impostati: foglio Dashboard con filtri e foglio Dati" ${list.length ? '' : 'disabled'}>Esporta Excel</button></div></div>`;
  let body;
  if (!list.length) body = '<div class="empty">Nessun progetto con questi filtri.</div>';
  else if (isZ) body = renderAziende(list, true);
  else if (isA && S.sub === 'az') body = renderAziende(list);
  else body = renderProjects(list);
  $('#view').innerHTML = head + body;
}
function renderProjects(list){
  const sorted = ordina(list, S.sort), shown = sorted.slice(0, S.page * PAGE), aset = S.R.aset;
  const rows = shown.map(p => {
    const r = p.rep, open = S.open.has(p.id);
    return `<tr class="prow${open ? ' open' : ''}" data-id="${esc(p.id)}" tabindex="0" aria-expanded="${open}">
      <td class="num">${fmt(p.val)}</td>
      <td><div class="t">${esc(r.TITOLO)}</div><div class="s">#${esc(p.id)}${p.important ? ' · importante' : ''}${p.grande ? ' · grande progetto' : ''}</div></td>
      <td>${esc(r.COMUNE_C)}${r.PR_C ? ' (' + esc(r.PR_C) + ')' : ''}<div class="s">${esc(normReg(r.REGIONE_C))}</div></td>
      <td>${esc(r.AVANZAMENTO)}<div class="s">${esc(r.FASE)}</div></td>
      <td>${fmtDate(r.dt)}</td><td>${esc(r.FINE_LAVORI)}</td><td>${esc(r.bds || r.SETTORE)}</td>
      <td>${aziendeCell(p)}</td></tr>${open ? detailRow(p, aset) : ''}`;
  }).join('');
  const more = sorted.length > shown.length ? `<button class="btn more" id="more">Mostra altri ${Math.min(PAGE, sorted.length - shown.length)} (restano ${fmt(sorted.length - shown.length)})</button>` : '';
  return `<div class="tw"><table><thead><tr>${th('val', 'Valore stimato', 'num')}${th('titolo', 'Progetto')}${th('luogo', 'Dove')}${th('avanz', 'Avanzamento / fase')}${th('data', 'Data')}${th('fine', 'Fine lavori')}${th('bds', 'BDS')}${th('az', 'Aziende')}</tr></thead><tbody>${rows}</tbody></table></div>${more}`;
}
function renderAziende(list, tutte){
  const comps = tutte ? aziendeTutte() : raggruppaAziende(list), shown = comps.slice(0, S.page * PAGE);
  const rows = shown.map(e => {
    const c = e.c, open = S.open.has('c' + e.k);
    const det = open ? `<tr class="drow"><td colspan="6"><table><thead><tr><th>Progetto</th>${tutte ? '<th>Gruppo</th>' : ''}<th>Dove</th><th>Ruolo dell'azienda</th><th>Riferimento per questo progetto (a mano)</th><th class="num">Valore</th></tr></thead><tbody>${[...e.projs.values()].sort((a, b) => b.p.val - a.p.val).map(x => `<tr><td><b>${esc(x.p.rep.TITOLO)}</b><div class="s">#${esc(x.p.id)} · ${esc(x.p.rep.AVANZAMENTO)}</div></td>${tutte ? `<td><span class="tag"><span class="dot" style="background:${TIERS[x.p.tier].color}"></span> ${esc(TIERS[x.p.tier].name)}</span></td>` : ''}<td>${esc(x.p.rep.COMUNE_C)} ${x.p.rep.PR_C ? '(' + esc(x.p.rep.PR_C) + ')' : ''}</td><td>${esc([...x.ruoli].join(', '))}</td><td>${rubCell('r', rubKey(x.p.id, e.c), nomeAz(e.c), e.k)}</td><td class="num">${fmt(x.p.val)}</td></tr>`).join('')}</tbody></table></td></tr>` : '';
    return `<tr class="prow${open ? ' open' : ''}" data-cid="${esc(e.k)}" tabindex="0" aria-expanded="${open}">
      <td><div class="t">${esc(c.RAGSOC)}</div>${tutte ? (e.inArea ? '<span class="tag in">in area</span> ' : '<span class="tag">fuori area</span> ') : ''}<span class="s">${esc([...e.ruoli].join(', '))}</span></td>
      <td>${esc(c.INDIR_NOME)}<div class="s">${esc([c.CAP_NOME, c.COMUNE_NOME, c.PROV_NOME ? '(' + c.PROV_NOME + ')' : ''].filter(Boolean).join(' '))} · ${esc(normReg(c.REGIONE_NOME))}</div></td>
      <td>${contacts(c)}</td><td>${rubCell('c', e.k, '', e.k)}</td><td class="num">${e.n}</td><td class="num">${fmt(e.val)}</td></tr>${det}`;
  }).join('');
  const more = comps.length > shown.length ? `<button class="btn more" id="more">Mostra altre (restano ${fmt(comps.length - shown.length)})</button>` : '';
  return `<p class="muted small">${tutte ? `Prima le aziende in area, poi quelle con più progetti. Tocca un'azienda per vedere i suoi lavori.` : `${fmt(comps.length)} aziende in area legate ai progetti di questa scheda, ordinate per valore dei progetti.`} Il valore somma i progetti in cui compare l'azienda.</p>
    <div class="tw"><table style="min-width:980px"><thead><tr><th>Azienda</th><th>Sede</th><th>Contatti</th><th>Riferimento, cellulare, email (a mano)</th><th class="num">Progetti</th><th class="num">Valore progetti</th></tr></thead><tbody>${rows}</tbody></table></div>${more}`;
}

/* righe e valore del report con i filtri attuali, contando ogni riga (ID+NUM), per confrontare con il numero di Power BI */
function contaRighe(){
  const st = S.set, pset = new Set(st.regProj), avk = String(st.avanz || '').toLowerCase(); let n = 0, v = 0;
  for (const r of S.D.opp){
    if (!pset.has(r.regKey) || (avk && r.avKey !== avk)) continue;
    if (st.sett && r.SETTORE !== st.sett) continue; if (st.bds && r.bds !== st.bds) continue; if (st.cat && r.CATEGORIA !== st.cat) continue;
    n++; v += r.val;
  }
  return {n, v};
}
function renderDiag(){
  const R = S.R, ids = new Set(S.D.opp.map(r => r.id));
  const multi = new Map(); for (const r of S.D.opp) multi.set(r.id, (multi.get(r.id) || 0) + 1);
  const nMulti = [...multi.values()].filter(n => n > 1).length;
  const noReg = S.D.az.filter(c => !c.REGIONE_NOME).length;
  const withComp = R.list.filter(p => p.comps.length).length;
  const righeFiltrate = contaRighe();
  const altri = lsGet('pa.altri', []);
  const files = S.files.map(f => `<div><span>${esc(f.name)}${f.guessed ? ' (mese non nel nome: uso la data del file)' : ''}</span><b>${fmt(f.opp)} opp. · ${fmt(f.az)} az.</b></div>`).join('');
  $('#diagbody').innerHTML = `<div class="dg">
    <div><span>Righe opportunità (ultima versione)</span><b>${fmt(S.D.opp.length)}</b></div>
    <div><span>Progetti distinti</span><b>${fmt(ids.size)}</b></div>
    <div><span>Progetti con più righe (NUM)</span><b>${fmt(nMulti)}</b></div>
    <div><span>Righe aziende (senza doppioni)</span><b>${fmt([...S.D.azById.values()].reduce((s, a) => s + a.length, 0))}</b></div>
    <div><span>Aziende senza regione</span><b>${fmt(noReg)}</b></div>
    <div><span>Progetti in area con almeno un'azienda</span><b>${fmt(withComp)} / ${fmt(R.total)}</b></div>
    <div><span>Righe (ID+NUM) con questi filtri, tutti i gruppi</span><b>${fmt(righeFiltrate.n)} · valore ${fmt(righeFiltrate.v)}</b></div>
    <div><span>Progetti distinti con questi filtri</span><b>${fmt(R.total)} · valore ${fmt(R.tot.A.v + R.tot.B.v + R.tot.C.v)}</b></div>
    <div><span>Mappa BDS caricata</span><b>${S.D.bds.size ? fmt(S.D.bds.size) + ' categorie' : 'no'}</b></div>
  </div><div class="dg" style="margin-top:14px">${files}</div>
  ${altri.length ? `<p class="small"><b>File Excel nella cartella che NON leggo</b> (il nome non inizia con OBOBETT1__ o OBOBETTE__): ${altri.map(esc).join(', ')}</p>` : ''}
  <p class="muted small">Le aziende senza regione contano come fuori area. Il valore di un progetto è quello della riga più recente (data, poi NUM più alto).</p>`;
}


/* ===== verifica di un progetto: dice in quale gruppo cade e, se manca, quale filtro lo esclude ===== */
function spiega(id){
  const D = S.D, st = S.set; id = String(id || '').trim();
  if (!id) return '';
  const rows = D.opp.filter(r => r.id === id);
  if (!rows.length) return `<b>#${esc(id)}</b>: non c'è nei file letti (nemmeno tra le versioni più recenti). Controlla l'ID o che il file del mese giusto sia nella cartella.`;
  const rep = rows.slice().sort((a, b) => b.dt - a.dt || (+b.NUM || 0) - (+a.NUM || 0))[0];
  const pset = new Set(st.regProj), aset = new Set(st.azSame ? st.regProj : st.regAz);
  const comps = D.azById.get(id) || [], inA = comps.filter(c => aset.has(c.regKey)), outA = comps.filter(c => !aset.has(c.regKey));
  const motivi = [];
  if (!pset.has(rep.regKey)) motivi.push(`la regione del progetto (${esc(normReg(rep.REGIONE_C) || 'n.d.')}) non è tra le «Regioni dei progetti» selezionate`);
  if (st.soloSopra && rep.val < st.soglia && !(st.grande && isGrande(rep.GRANDE_PROGETTO))) motivi.push(`è attiva la spunta «Mostra solo i progetti sopra la soglia» e il valore ${fmt(rep.val)} è sotto ${fmt(st.soglia)}`);
  const altroAv = st.avanz && rep.avKey !== String(st.avanz).toLowerCase();
  if (altroAv){
    const avB = st.avanzB === '__no' ? null : String(st.avanzB || '').toLowerCase();
    const r = [];
    if (avB === null || (avB !== '' && rep.avKey !== avB)) r.push(`il filtro «Avanzamento dei progetti importanti» non ammette «${esc(rep.AVANZAMENTO || 'n.d.')}»`);
    if (inA.length) r.push(`ha ${inA.length} azienda/e in area ma non è «${esc(st.avanz)}», quindi non può stare tra le aziende in area`);
    if (!comps.length) r.push('non ha aziende nel foglio Aziende');
    if (rep.val < st.soglia && !(st.grande && isGrande(rep.GRANDE_PROGETTO))) r.push(`il valore ${fmt(rep.val)} è sotto la soglia ${fmt(st.soglia)}`);
    motivi.push(`l'avanzamento è «${esc(rep.AVANZAMENTO || 'n.d.')}»: lì conta solo come «importante con aziende fuori area» e` + (r.length ? ' ' + r.join('; ') : ' dovrebbe esserci'));
  }
  if (st.sett && rep.SETTORE !== st.sett) motivi.push(`il settore è «${esc(rep.SETTORE || 'n.d.')}», filtro «${esc(st.sett)}»`);
  if (st.bds && rep.bds !== st.bds) motivi.push(`il BDS è «${esc(rep.bds || 'n.d.')}», filtro «${esc(st.bds)}»`);
  if (st.cat && rep.CATEGORIA !== st.cat) motivi.push(`la categoria è «${esc(rep.CATEGORIA || 'n.d.')}», filtro «${esc(st.cat)}»`);
  const trovato = S.R.list.find(p => p.id === id);
  let esito;
  if (trovato) esito = `è nel gruppo <b>${esc(TIERS[trovato.tier].name)}</b>` + (trovato.tier === 'C' && trovato.comps.length && !trovato.inA.length ? ` (valore ${fmt(trovato.val)} sotto la soglia ${fmt(st.soglia)})` : '');
  else if (motivi.length) esito = '<b>non è in elenco</b> perché ' + motivi.join('; ');
  else {
    const f = [];
    if (st.q) f.push(`il campo <b>Cerca</b> contiene «${esc(st.q)}», che non corrisponde a questo progetto: svuotalo`);
    if (st.roles.length) f.push(`il filtro <b>Ruolo</b> è attivo (${st.roles.map(esc).join(', ')})`);
    esito = '<b>non è in elenco</b>' + (f.length ? ' perché ' + f.join('; ') : ' per un altro filtro');
  }
  const cl = c => `${esc(c.RAGSOC)} (${esc(c.RUOLO || '–')}, ${esc(normReg(c.REGIONE_NOME) || 'regione n.d.')}) ${aset.has(c.regKey) ? '→ in area' : '→ fuori area'}`;
  return `<b>#${esc(id)} ${esc(rep.TITOLO)}</b><br>Regione ${esc(normReg(rep.REGIONE_C))} · avanzamento ${esc(rep.AVANZAMENTO || 'n.d.')} · valore ${fmt(rep.val)} · ${rows.length} riga/e nel file<br>`
    + `Aziende: ${comps.length} (${inA.length} in area, ${outA.length} fuori area)${comps.length ? '<br>' + comps.map(cl).join('<br>') : ' — nessuna azienda trovata per questo ID nel foglio Aziende'}<br>Risultato: ${esito}.`;
}

/* ===== esportazione ===== */
async function exportExcel(){
  if (!S.R || !currentList().length) return;
  setStatus('Creo il file Excel…'); await tick();
  try {
    const nomi = {A: TIERS.A.name, B: TIERS.B.name, C: TIERS.C.name};
    const righe = righeDati(currentList(), {nomiGruppi: nomi, aset: S.R.aset, normReg, soloInArea: S.tab === 'A' && S.sub === 'az', tsData: r => r.dt,
      rub: (pid, c) => RB.perExcel(RUB.r[rubKey(pid, c)], RUB.c[chiaveAzienda(c)])});
    const st = S.set, trova = (k, v) => { const w = String(v || '').toLowerCase(); const r = righe.find(x => String(x[k] || '').toLowerCase() === w); return r ? r[k] : ''; };
    const inizio = {gruppo: nomi[S.tab]}, note = [];
    if (st.regProj.length === 1) inizio.regione = trova('regione', st.regProj[0]);
    if (st.sett) inizio.settore = trova('settore', st.sett);
    if (st.bds) inizio.bds = trova('bds', st.bds);
    if (st.roles.length === 1) inizio.ruolo = trova('ruolo', st.roles[0]);
    if (st.soloSopra && st.soglia) inizio.min = +st.soglia;
    if (st.q) inizio.cerca = st.q;
    Object.keys(inizio).forEach(k => { if (!inizio[k]) delete inizio[k]; });
    note.push('Regioni dei progetti: ' + st.regProj.map(r => r.replace(/\b\w/g, c => c.toUpperCase())).join(', '));
    note.push('Soglia importanti: ' + punti(st.soglia));
    if (st.cat) note.push('Categoria: ' + st.cat);
    if (st.roles.length > 1) note.push('Ruoli: ' + st.roles.join(', '));
    const buf = await creaXlsx(righe, {gruppi: [nomi.A, nomi.B, nomi.C], inizio, nota: 'Impostazioni dell\'app all\'esportazione – ' + note.join(' · ')});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    a.download = 'progetti-in-area-' + new Date().toISOString().slice(0, 10) + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    setStatus(`Excel creato: ${fmt(currentList().length)} progetti, ${fmt(righe.length)} righe`); setTimeout(() => setStatus(''), 3500);
  } catch (e) { console.error(e); setStatus('Non riesco a creare il file Excel: ' + (e.message || e)); setTimeout(() => setStatus(''), 6000); }
}

/* ===== eventi ===== */
function bindUi(){
  bindFilters();
  $('#chk').addEventListener('input', e => { $('#chkOut').innerHTML = S.D ? spiega(e.target.value) : ''; });
  $('#rubSalva').addEventListener('click', rubEsporta);
  $('#rubCarica').addEventListener('change', e => { if (e.target.files[0]) rubImporta(e.target.files[0]); e.target.value = ''; });
  $('#forget').addEventListener('click', async () => {
    if (!confirm('Cancello i dati salvati in questo browser? I filtri restano.')) return;
    try { indexedDB.deleteDatabase('progetti-area'); } catch (e) {}
    setTimeout(() => location.reload(), 300);
  });
  $('#kpis').addEventListener('click', e => { const b = e.target.closest('[data-tier]'); if (!b) return; S.tab = b.dataset.tier; S.page = 1; renderKpis(); renderView(); });
  const view = $('#view');
  view.addEventListener('click', e => {
    const sub = e.target.closest('[data-sub]'); if (sub){ S.sub = sub.dataset.sub; S.page = 1; return renderView(); }
    if (e.target.closest('#export')) return exportExcel();
    if (e.target.closest('#more')){ S.page++; return renderView(); }
    const h = e.target.closest('th[data-sort]');
    if (h){ const k = h.dataset.sort; S.sort = S.sort.k === k ? {k, dir: -S.sort.dir} : {k, dir: k === 'val' || k === 'data' || k === 'az' ? -1 : 1}; return renderView(); }
    const rb = e.target.closest('[data-rub]');
    if (rb){
      const box = rb.closest('.rubs'), s = box.dataset.s, k = box.dataset.k, azn = box.dataset.a, ck = box.dataset.ck, act = rb.dataset.rub;
      if (act === 'agg'){ rb.insertAdjacentHTML('beforebegin', rubPersona({i: '', n: '', t: '', m: ''})); const n = rb.previousElementSibling.querySelector('input'); if (n) n.focus(); return; }
      if (act === 'togli'){ const id = rb.closest('.rub').dataset.i; if (id) RB.togli(RUB, s, k, id); rubSalva(); }
      if (act === 'sug'){ const p = RB.suggerimenti(RUB, {scope: s, key: k, ckey: ck, nomeAz: azn})[+rb.dataset.si]; if (p){ RB.aggiungiCopia(RUB, s, k, p, azn); rubSalva(); } }
      box.outerHTML = rubCell(s, k, azn, ck); return;
    }
    if (e.target.closest('a, input')) return;
    const row = e.target.closest('tr.prow'); if (!row) return;
    const id = row.dataset.id != null ? row.dataset.id : 'c' + row.dataset.cid;
    if (S.open.has(id)) S.open.delete(id); else S.open.add(id);
    const y = view.scrollTop; renderView(); view.scrollTop = y;
  });
  view.addEventListener('change', e => { const i = e.target.closest('input.rub-i'); if (!i) return;
    const box = i.closest('.rubs'), riga = i.closest('.rub'), f = i.dataset.f, v = FORMATO[f](i.value); i.value = v;
    riga.dataset.i = RB.imposta(RUB, box.dataset.s, box.dataset.k, riga.dataset.i, f, v, box.dataset.a); rubSalva();
    const p = (RUB[box.dataset.s][box.dataset.k] && RUB[box.dataset.s][box.dataset.k].p.find(x => x.i === riga.dataset.i)) || {};
    riga.querySelector('.rub-l').innerHTML = (p.t ? `<a class="s" href="tel:${esc(String(p.t).replace(/[^\d+]/g, ''))}">chiama</a>` : '') + (p.m ? `<a class="s" href="mailto:${esc(p.m)}">scrivi</a>` : ''); });
  view.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr.prow')){ e.preventDefault(); e.target.click(); } });
}

/* ===== cartella dei file mensili (VPN): si sceglie una volta, poi si aggiorna da sola ===== */
const haCartella = typeof window.showDirectoryPicker === 'function';
let dirH = null;
const statoCartella = t => { $('#cartellaMsg').textContent = t || ''; };
async function leggiDaCartella(h){
  const r = await leggiCartella(h, {cache: idb, leggi: leggiXlsx, versione: versioneDaNome, avanza: setStatus});
  if (!r.trovati){ setStatus(''); statoCartella('Nella cartella non trovo file OBOBETT1__… o OBOBETTE__….XLSX: scegli la cartella «File incrementali».'); return false; }
  setStatus('Preparo i dati…'); await tick();
  await elabora(r.lista, r.infos, r.bds);
  setStatus('');
  const ora = new Date().toLocaleString('it-IT', {dateStyle: 'short', timeStyle: 'short'});
  lsSet('pa.agg', {quando: ora, letti: r.letti, riusati: r.riusati}); lsSet('pa.altri', r.altri || []);
  statoCartella(`Aggiornato dalla cartella il ${ora}: ${r.trovati} file (${r.letti} nuovi o cambiati).`);
  return true;
}
async function collegaCartella(){
  try {
    dirH = await window.showDirectoryPicker({id: 'progetti-area', mode: 'read'});
    try { await idb.set('cartella', dirH); } catch (e) { console.warn('Collegamento non salvato', e); statoCartella('Cartella letta, ma il browser non ricorda il collegamento: dovrai sceglierla di nuovo.'); }
    $('#aggiorna').hidden = false;
    await leggiDaCartella(dirH);
  } catch (e){ if (e && e.name === 'AbortError') return; console.error(e); setStatus(''); statoCartella('Cartella non leggibile: ' + (e.message || e)); }
}
async function aggiornaCartella(gesto){
  if (!dirH) return;
  try {
    let p = await dirH.queryPermission({mode: 'read'});
    if (p !== 'granted'){
      if (!gesto){ statoCartella('Premi «Aggiorna dalla cartella» per rileggere i file (serve la VPN aziendale).'); return; }
      p = await dirH.requestPermission({mode: 'read'});
      if (p !== 'granted'){ statoCartella('Permesso negato: senza non posso leggere la cartella.'); return; }
    }
    statoCartella('Leggo la cartella…');
    await leggiDaCartella(dirH);
  } catch (e){
    console.error(e); setStatus('');
    statoCartella('Cartella non raggiungibile: controlla di essere collegato alla VPN aziendale e riprova. Intanto vedi gli ultimi dati salvati.');
  }
}
async function avviaCartella(){
  if (!haCartella){ $('#collega2').disabled = true; statoCartella('Per scegliere la cartella serve Chrome o Edge su computer.'); return; }
  $('#collega').hidden = false;
  try { dirH = await idb.get('cartella') || null; } catch (e) { dirH = null; }
  if (dirH){ $('#aggiorna').hidden = false; const a = lsGet('pa.agg', null); if (a) statoCartella('Ultimo aggiornamento dalla cartella: ' + a.quando + '.'); await aggiornaCartella(false); }
}


/* ===== sincronizzazione cifrata tra i dispositivi (Supabase) =====
 * I dati si cifrano qui nel browser con la password dei dati: in Supabase c'è solo testo cifrato. Ogni salvataggio è una nuova versione (le vecchie restano). */
let sb = null, CH = null, headDati = null, syncMsg = '', syncOcc = false, tSync = null, tRub = null;
const datiCloud = () => ({opp: S.grezzi.opp, az: S.grezzi.az, bds: [...S.bds], files: S.files});
async function chiaveSalvata(){ try { return await idb.get('chiave') || null; } catch (e) { return null; } }
function quando(iso){ return iso ? new Date(iso).toLocaleString('it-IT', {dateStyle: 'short', timeStyle: 'short'}) : ''; }
function renderSync(){
  const el = $('#sync'); if (!sb) { el.hidden = true; return; }
  el.hidden = false;
  const tieni = ['syPw', 'syPw2'].map(i => $('#' + i) ? $('#' + i).value : '');       // non cancello quello che stai scrivendo
  const pw = (id, ph) => `<input type="password" id="${id}" autocomplete="new-password" data-lpignore="true" data-1p-ignore="true" name="${id}" placeholder="${ph}" style="min-width:220px">`;
  let h = '<h2>Sincronizzazione cifrata tra i tuoi dispositivi</h2>';
  if (CH) h += `<p class="small">I dati sono <b>cifrati</b> e sincronizzati${headDati ? ' (ultimo salvataggio nel cloud: ' + esc(quando(headDati.creato_at)) + ')' : ''}. Su ogni dispositivo serve la password dei dati.</p>
    <div class="vazioni"><button class="btn btn-primario" data-sy="ora" ${syncOcc ? 'disabled' : ''}>Sincronizza ora</button><button class="btn" data-sy="scarica" ${headDati && !syncOcc ? '' : 'disabled'}>Scarica dal cloud</button><button class="btn" data-sy="blocca">Dimentica la password su questo dispositivo</button></div>`;
  else if (headDati) h += `<p class="small">Nel cloud ci sono dati cifrati. Scrivi la <b>password dei dati</b> per vederli su questo dispositivo.</p>
    <div class="vazioni">${pw('syPw', 'Password dei dati')}<label class="chk"><input type="checkbox" id="syRicorda" checked> Ricorda su questo dispositivo</label><button class="btn btn-primario" data-sy="sblocca" ${syncOcc ? 'disabled' : ''}>Sblocca</button></div>`;
  else if (S.grezzi) h += `<p class="small">Attiva la sincronizzazione: scegli una <b>password dei dati</b> (almeno 10 caratteri). Serve per vedere i dati sull'iPhone o su altri computer. <b>Non si può recuperare</b>: se la perdi, i dati nel cloud non si leggono più (quelli già in questo browser restano). Niente viene cancellato: ogni salvataggio è una nuova versione.</p>
    <div class="vazioni">${pw('syPw', 'Password dei dati')}${pw('syPw2', 'Ripetila')}<button class="btn btn-primario" data-sy="attiva" ${syncOcc ? 'disabled' : ''}>Attiva</button></div>`;
  else h += '<p class="small">Nel cloud non ci sono ancora dati. Da un computer con la VPN scegli la cartella dei file: poi qui potrai attivare la sincronizzazione.</p>';
  if (syncMsg) h += `<p class="small" role="status"><b>${esc(syncMsg)}</b></p>`;
  el.innerHTML = h;
  ['syPw', 'syPw2'].forEach((i, k) => { if ($('#' + i) && tieni[k]) $('#' + i).value = tieni[k]; });
}
function sincMsg(m){ syncMsg = m || ''; renderSync(); }
async function sincIniziale(){
  CH = await chiaveSalvata();
  try { headDati = await SY.ultima(sb, 'dati'); } catch (e) { headDati = null; syncMsg = 'Cloud non raggiungibile: uso i dati salvati in questo browser.'; }
  renderSync();
  if (CH) await sincronizza();
}
async function attiva(){
  const p1 = $('#syPw').value, p2 = $('#syPw2').value;
  if (p1.length < 10) return sincMsg('La password deve avere almeno 10 caratteri.');
  if (p1 !== p2) return sincMsg('Le due password non coincidono.');
  syncOcc = true; sincMsg('Attivo e salvo i dati cifrati…');
  try {
    const sale = SY.nuovoSale(), iter = 250000;
    CH = {key: await SY.derivaChiave(p1, sale, iter), sale, iter};
    try { await idb.set('chiave', CH); } catch (e) {}
    await sincronizza(false, true);
  } catch (e) { CH = null; sincMsg('Non riesco ad attivare: ' + (e.message || e)); }
  syncOcc = false; renderSync();
}
async function sblocca(){
  const p = $('#syPw').value; if (!p) return sincMsg('Scrivi la password dei dati.');
  syncOcc = true; sincMsg('Controllo la password…');
  try {
    CH = {key: await SY.derivaChiave(p, headDati.sale, headDati.iterazioni), sale: headDati.sale, iter: headDati.iterazioni};
    await SY.leggi(sb, headDati, CH.key);                              // se la password è sbagliata, qui dà errore
    if ($('#syRicorda').checked) { try { await idb.set('chiave', CH); } catch (e) {} }
    await sincronizza(true);
  } catch (e) { CH = null; sincMsg(e.code === 'PASSWORD_ERRATA' ? 'Password errata.' : 'Non riesco: ' + (e.message || e)); }
  syncOcc = false; renderSync();
}
async function scaricaDalCloud(head){
  setStatus('Scarico e decifro i dati…'); await tick();
  const d = await SY.leggi(sb, head, CH.key);
  S.grezzi = {opp: d.opp, az: d.az || []}; S.bds = new Map(d.bds || []); S.files = d.files || [];
  await persist(true); lsSet('pa.sincId', head.id); lsSet('pa.sporco', false);
  prepara(); buildFilters(); refresh(); showApp(); setStatus('');
}
/* un solo giro: se qui ci sono dati nuovi li salvo nel cloud, se nel cloud c'è di più lo scarico */
async function sincronizza(forzaPull, primo){
  if (!sb || !CH) return;
  const occ = syncOcc; syncOcc = true; syncMsg = 'Sincronizzo…'; renderSync();
  try {
    const head = await SY.ultima(sb, 'dati'), sincId = lsGet('pa.sincId', null);
    if (S.grezzi && (lsGet('pa.sporco', false) || !head || primo) && !forzaPull) {
      const r = await SY.salva(sb, 'dati', datiCloud(), {chiave: CH.key, sale: CH.sale, iterazioni: CH.iter, nota: 'Progetti in area'});
      lsSet('pa.sincId', r.id); lsSet('pa.sporco', false);
    } else if (head && (head.id !== sincId || forzaPull || !S.grezzi)) await scaricaDalCloud(head);
    await sincRubrica();
    headDati = await SY.ultima(sb, 'dati');
    syncMsg = 'Sincronizzato il ' + quando(new Date().toISOString()) + '.';
  } catch (e) {
    if (e.code === 'PASSWORD_ERRATA') { CH = null; try { await idb.del('chiave'); } catch (x) {} syncMsg = 'La password salvata non vale più: scrivila di nuovo.'; }
    else syncMsg = 'Sincronizzazione non riuscita (i dati in questo browser sono al sicuro): ' + (e.message || e);
    setStatus('');
  }
  syncOcc = occ; renderSync();
}
async function sincRubrica(){
  if (!sb || !CH) return;
  const head = await SY.ultima(sb, 'rubrica'); let remota = null;
  if (head) remota = await SY.leggi(sb, head, CH.key);
  const m = SY.unisciRubrica(RUB, remota);
  const cambiata = JSON.stringify(m) !== JSON.stringify({c: RUB.c, r: RUB.r});
  if (cambiata){ RUB.c = m.c; RUB.r = m.r; lsSet('pa.contatti', RUB); if (S.R) renderView(); }
  if (Object.keys(m.c).length || Object.keys(m.r).length) await SY.salva(sb, 'rubrica', m, {chiave: CH.key, sale: CH.sale, iterazioni: CH.iter, nota: 'Rubrica a mano'});
}
function pianificaSync(){ if (!sb || !CH) return; clearTimeout(tSync); tSync = setTimeout(() => sincronizza(), 1500); }
function pianificaRub(){ if (!sb || !CH) return; clearTimeout(tRub); tRub = setTimeout(async () => { try { await sincRubrica(); } catch (e) { syncMsg = 'Rubrica non sincronizzata: ' + (e.message || e); renderSync(); } }, 4000); }
function bindSync(){
  $('#sync').addEventListener('click', async e => {
    const b = e.target.closest('[data-sy]'); if (!b) return; const k = b.dataset.sy;
    if (k === 'attiva') return attiva();
    if (k === 'sblocca') return sblocca();
    if (k === 'ora') return sincronizza();
    if (k === 'scarica') return sincronizza(true);
    if (k === 'blocca'){ CH = null; try { await idb.del('chiave'); } catch (x) {} sincMsg('Password dimenticata su questo dispositivo: i dati nel cloud restano intatti.'); }
  });
}

/* ===== accesso: solo amministratore, con Microsoft Authenticator ===== */
async function accesso(){
  const msg = t => { $('#cancelloMsg').innerHTML = t; $('#cancelloBtn').hidden = false; };
  try {
    const supabase = sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey, {auth: {persistSession: true, autoRefreshToken: true}});
    const {data: s} = await supabase.auth.getSession();
    if (!s.session) return msg('Questa pagina è solo per gli amministratori. Entra da OBO Hub.');
    const {data: aal} = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const {data: admin} = await supabase.rpc('e_admin');
    if (aal?.currentLevel !== 'aal2' || admin !== true) return msg('Questa pagina è solo per gli amministratori, con l\'accesso confermato da Microsoft Authenticator.');
  } catch (e) { return msg('Non riesco a verificare l\'accesso. Riprova da OBO Hub.'); }
  $('#cancello').hidden = true; $('#app').hidden = false;
  bindUi();
  $('#collega').addEventListener('click', collegaCartella); $('#collega2').addEventListener('click', collegaCartella);
  $('#aggiorna').addEventListener('click', () => aggiornaCartella(true));
  bindSync(); await restore();
  sincIniziale();
  avviaCartella();
}
accesso();
