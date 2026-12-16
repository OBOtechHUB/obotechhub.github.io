/*
 * Progetti in area – rubrica scritta a mano: più persone per riga, suggerimenti dalle altre righe della stessa azienda.
 * Forma dei dati: { c: { <aziendaKey>: Voce }, r: { "<numeroProgetto>|<aziendaKey>": Voce } }
 *   Voce    = { p: [Persona], a: "nome azienda normalizzato" (solo per le righe di progetto) }
 *   Persona = { i: id, n: nome, t: cellulare, m: email, u: ultima modifica (ms), x: 1 se tolta }
 * Una persona tolta resta (con x) così la sincronizzazione tra dispositivi non la fa ricomparire e lo storico non perde niente.
 * Il vecchio formato { n, t, m } per voce si converte da solo in una persona con id «legacy».
 */
const CAMPI = ["n", "t", "m"];
export const nuovoId = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const ha = (o) => !!(o && (o.n || o.t || o.m));
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
export const identita = (p) => (norm(p.n) || "") + "|" + norm(p.t) + "|" + norm(p.m);

function voce(o) {
  if (!o) return null;
  const v = { p: [] };
  if (Array.isArray(o.p)) v.p = o.p.filter((x) => x && (ha(x) || x.x)).map((x) => ({ i: x.i || nuovoId(), n: x.n || "", t: x.t || "", m: x.m || "", u: x.u || 0, ...(x.x ? { x: 1 } : {}) }));
  else if (ha(o)) v.p = [{ i: "legacy", n: o.n || "", t: o.t || "", m: o.m || "", u: 0 }];
  if (o.a) v.a = o.a;
  return v.p.length ? v : null;
}
export function normalizza(raw) {
  const out = { c: {}, r: {} };
  for (const sc of ["c", "r"]) for (const [k, o] of Object.entries((raw && raw[sc]) || {})) { const v = voce(o); if (v) out[sc][k] = v; }
  return out;
}
export const attive = (v) => (v && v.p ? v.p.filter((x) => !x.x && ha(x)) : []);

/* unione di due rubriche: per ogni persona (stesso id) vince la modifica più recente; niente si perde */
export function unisci(a, b) {
  const A = normalizza(a), B = normalizza(b), out = { c: {}, r: {} };
  for (const sc of ["c", "r"]) {
    for (const k of [...new Set([...Object.keys(A[sc]), ...Object.keys(B[sc])])].sort()) {
      const mappa = new Map(); let nome = "";
      for (const v of [B[sc][k], A[sc][k]]) {
        if (!v) continue; if (v.a) nome = v.a;
        for (const p of v.p) { const o = mappa.get(p.i); if (!o || (p.u || 0) >= (o.u || 0)) mappa.set(p.i, { ...p }); }
      }
      out[sc][k] = { p: [...mappa.values()].sort((x, y) => (x.i < y.i ? -1 : 1)), ...(nome ? { a: nome } : {}) };
    }
  }
  return out;
}

/* modifiche (mutano la rubrica r). Ritorna l'id della persona toccata */
export function imposta(r, scope, key, id, campo, val, nomeAz) {
  val = String(val || "").trim().slice(0, 80);
  let v = r[scope][key], p = id && v && v.p.find((x) => x.i === id);
  if (!p) { if (!val) return id || ""; v = v || (r[scope][key] = { p: [] }); p = { i: nuovoId(), n: "", t: "", m: "", u: 0 }; v.p.push(p); }
  if (scope === "r" && nomeAz) v.a = nomeAz;
  p[campo] = val; p.u = Date.now(); delete p.x;
  if (!ha(p)) { p.x = 1; }                   // svuotata del tutto = tolta
  return p.i;
}
export function togli(r, scope, key, id) { const v = r[scope][key], p = v && v.p.find((x) => x.i === id); if (p) { p.x = 1; p.u = Date.now(); } }
export function aggiungiCopia(r, scope, key, persona, nomeAz) {
  const v = r[scope][key] || (r[scope][key] = { p: [] });
  if (scope === "r" && nomeAz) v.a = nomeAz;
  const ex = v.p.find((x) => x.i === persona.i);
  if (ex) { Object.assign(ex, { n: persona.n, t: persona.t, m: persona.m, u: Date.now() }); delete ex.x; }
  else v.p.push({ i: persona.i, n: persona.n, t: persona.t, m: persona.m, u: Date.now() });
}
/* chi è già stato indicato per la stessa azienda (altre righe e livello azienda), senza chi è già qui */
export function suggerimenti(r, { scope, key, ckey, nomeAz }) {
  const qui = new Set(), viste = new Map();
  for (const p of attive(r[scope][key])) { qui.add(p.i); qui.add(identita(p)); }
  const fonti = [];
  if (r.c[ckey] && !(scope === "c" && key === ckey)) fonti.push([r.c[ckey], 1]);
  for (const [k, v] of Object.entries(r.r)) { if (scope === "r" && k === key) continue; if (k.endsWith("|" + ckey) || (nomeAz && v.a === nomeAz)) fonti.push([v, 1]); }
  for (const [v] of fonti) for (const p of attive(v)) {
    if (qui.has(p.i) || qui.has(identita(p))) continue;
    const e = viste.get(identita(p)); if (e) e.volte++; else viste.set(identita(p), { ...p, volte: 1 });
  }
  return [...viste.values()].sort((a, b) => b.volte - a.volte || String(a.n).localeCompare(String(b.n), "it"));
}
/* testo per Excel: più persone separate da «; » (le tre colonne restano allineate) */
export function perExcel(rigaVoce, aziendaVoce) {
  const l = attive(rigaVoce).length ? attive(rigaVoce) : attive(aziendaVoce);
  return { n: l.map((p) => p.n).join("; "), t: l.map((p) => p.t).join("; "), m: l.map((p) => p.m).join("; ") };
}
