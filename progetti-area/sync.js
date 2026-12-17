/*
 * Progetti in area – sincronizzazione cifrata tra i dispositivi dell'amministratore.
 * I dati si comprimono e si cifrano NEL BROWSER (AES-256-GCM, chiave dalla password con PBKDF2-SHA256):
 * in Supabase arriva solo testo cifrato e la password non lascia mai il dispositivo.
 * Ogni salvataggio è una nuova versione: le vecchie restano (nessuna modifica, nessuna cancellazione).
 */
const ITER = 250000, PEZZO = 900000;          // caratteri base64 per pezzo
const enc = new TextEncoder(), dec = new TextDecoder();

export const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

async function flusso(u8, stream) {
  const s = new Blob([u8]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
export const comprimi = (u8) => flusso(u8, new CompressionStream("gzip"));
export const decomprimi = (u8) => flusso(u8, new DecompressionStream("gzip"));

export const nuovoSale = () => b64(crypto.getRandomValues(new Uint8Array(16)));
export async function derivaChiave(password, saleB64, iterazioni) {
  const base = await crypto.subtle.importKey("raw", enc.encode(String(password).normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: unb64(saleB64), iterations: iterazioni || ITER, hash: "SHA-256" }, base,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);   // non estraibile: si può tenere nel browser senza poterla leggere
}
export async function impronta(testo) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(testo)));
  return Array.from(h, (x) => x.toString(16).padStart(2, "0")).join("");
}
/* oggetto → testo cifrato base64 (IV di 12 byte davanti) */
export async function cifra(oggetto, chiave) {
  const chiaro = enc.encode(JSON.stringify(oggetto)), iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chiave, await comprimi(chiaro)));
  const out = new Uint8Array(12 + c.length); out.set(iv, 0); out.set(c, 12);
  return b64(out);
}
export async function decifra(testo, chiave) {
  const u = unb64(testo);
  let chiaro;
  try { chiaro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12) }, chiave, u.subarray(12)); }
  catch (e) { const er = new Error("PASSWORD_ERRATA"); er.code = "PASSWORD_ERRATA"; throw er; }
  return JSON.parse(dec.decode(await decomprimi(new Uint8Array(chiaro))));
}
export const dividi = (s, n = PEZZO) => { const p = []; for (let i = 0; i < s.length; i += n) p.push(s.slice(i, i + n)); return p.length ? p : [""]; };

/* ===== Supabase ===== */
const ok = (r) => { if (r.error) throw new Error(r.error.message || String(r.error)); return r.data; };

/* una versione è valida solo se ha tutti i suoi pezzi (la testata si scrive per prima, i pezzi dopo) */
async function completa(sb, head) {
  const d = ok(await sb.from("app_pa_pezzo").select("n").eq("versione_id", head.id));
  return !!d && d.length === head.n_pezzi;
}
/* ultima versione COMPLETA di un tipo (solo intestazione) o null; una versione rimasta a metà si salta */
export async function ultima(sb, tipo) {
  const d = ok(await sb.from("app_pa_versione").select("id,tipo,creato_at,n_pezzi,byte,sale,iterazioni,impronta,nota").eq("tipo", tipo).order("creato_at", { ascending: false }).limit(10));
  for (const h of d || []) if (await completa(sb, h)) return h;
  return null;
}
/* salva una nuova versione cifrata. impronta uguale all'ultima → non salva (evita doppioni). Ritorna {salvata, id} */
export async function salva(sb, tipo, oggetto, { chiave, sale, iterazioni, nota }) {
  const chiaro = JSON.stringify(oggetto), imp = await impronta(chiaro);
  const last = await ultima(sb, tipo);
  if (last && last.impronta === imp) return { salvata: false, id: last.id };
  const testo = await cifra(oggetto, chiave), pezzi = dividi(testo), id = crypto.randomUUID();
  // prima la testata (i pezzi la richiedono), poi i pezzi: chi legge usa solo versioni con tutti i pezzi
  ok(await sb.from("app_pa_versione").insert({ id, tipo, n_pezzi: pezzi.length, byte: testo.length, sale, iterazioni: iterazioni || ITER, impronta: imp, nota: nota || null }));
  for (let i = 0; i < pezzi.length; i++) ok(await sb.from("app_pa_pezzo").insert({ versione_id: id, n: i, dati: pezzi[i] }));
  return { salvata: true, id };
}
/* legge e decifra una versione (intestazione già letta con ultima()) */
export async function leggi(sb, head, chiave) {
  const d = ok(await sb.from("app_pa_pezzo").select("n,dati").eq("versione_id", head.id).order("n", { ascending: true }));
  if (!d || d.length !== head.n_pezzi) throw new Error("Versione incompleta");
  return decifra(d.map((x) => x.dati).join(""), chiave);
}

/* rubrica: unione, non sostituzione (così non si perde niente) – vedi rubrica.js */
export { unisci as unisciRubrica } from "./rubrica.js";
