/*
 * Conversione SPD – «Scegli per impianto» (Marco 06/12/2026, sull'esempio di un configuratore SPD a passi):
 * dai dati dell'impianto (che cosa si protegge, sistema, dove si mette lo SPD, LPS esterno) ai criteri tecnici
 * (tipo EN 61643-11, poli, Uc, Up, Iimp, In) usati poi da proposte() di confronto.js.
 * Regole semplificate, scritte con parole nostre: la scelta finale resta del progettista (relazione LPS e CEI 64-8).
 */

export const COSA = [
  ["ac3", "Rete trifase 230/400 V", "Three-phase mains 230/400 V"],
  ["ac1", "Rete monofase 230 V", "Single-phase mains 230 V"],
  ["ev", "Colonnina di ricarica veicoli", "EV charging point"],
  ["pv", "Fotovoltaico (lato DC)", "Photovoltaic (DC side)"],
  ["dc", "Corrente continua fino a 60 V", "Direct current up to 60 V"],
  ["dati", "Linea dati o segnali", "Data or signal line"],
];
export const PUNTI = [
  ["ingresso", "Quadro generale, dove entra la linea", "Main board, where the line enters"],
  ["sotto", "Sottoquadro (a più di 10 m dal primo SPD)", "Sub-board (more than 10 m from the first SPD)"],
  ["apparecchio", "Vicino all'apparecchio da proteggere", "Next to the equipment to protect"],
];
export const LPS = [
  ["si", "Sì, c'è un LPS esterno (parafulmine)", "Yes, there is an external LPS"],
  ["aerea", "No, ma la linea arriva aerea", "No, but the line arrives overhead"],
  ["no", "No", "No"],
];
export const LPL = [["I", "I"], ["II", "II"], ["III-IV", "III o IV"]];
export const SEGNALI = [["5", "5 V (RS485, bus)"], ["12", "12 V"], ["24", "24 V (4–20 mA, bus di campo)"], ["48", "48 V (PoE, telefonia)"], ["230", "230 V (segnali in tensione di rete)"]];
const IIMP_LPL = { I: 25, II: 18.75, "III-IV": 12.5 }; // kA per polo, stima d'uso comune: metà della corrente del fulmine del livello divisa su 4 conduttori

export const IMPIANTO_INIZIALE = { cosa: "ac3", sistema: "TN-S", fasi: "3", punto: "ingresso", lps: "si", lpl: "III-IV", voc: "1000", distanza: "no", segnale: "24", segnalazione: "" };

const nota = (it, en) => ({ it, en });

/**
 * Criteri dello SPD per l'impianto scelto.
 * @returns {{ criteri: object, ucMin?: number, ucMax?: number, note: {it:string,en:string}[], riassunto: {it:string,en:string}[] }}
 */
export function criteriImpianto(i) {
  const note = [], riassunto = [];
  const seg = i.segnalazione === "si" ? true : i.segnalazione === "no" ? false : null;
  const c = { applicazione: "ac", tipo: "", poli: "", uc: "", up_kv: "", iimp_polo: "", in_ka: "", imax_ka: "", segnalazione: seg, sistema: "" };
  const fulmine = i.lps === "si" || i.lps === "aerea";

  if (i.cosa === "ac3" || i.cosa === "ac1" || i.cosa === "ev") {
    const tri = i.cosa === "ac3" || (i.cosa === "ev" && i.fasi === "3");
    const sistema = !tri && i.sistema === "TN-C" ? "TN-S" : i.sistema;
    c.sistema = sistema;
    c.uc = 255; // almeno 1,1 × 230 V
    if (i.punto === "ingresso") c.tipo = fulmine ? "1+2" : "2";
    else if (i.punto === "sotto") c.tipo = "2";
    else c.tipo = "3";
    if (c.tipo === "3") {
      c.up_kv = 1.5;
      note.push(nota("Tipo 3: va sempre dopo uno SPD di tipo 2 a monte (coordinato) e il più vicino possibile all'apparecchio.", "Type 3: always after an upstream type 2 SPD (coordinated) and as close as possible to the equipment."));
    } else {
      c.poli = tri ? (sistema === "TN-C" ? "3" : "3+N") : "1+N";
      c.up_kv = c.tipo === "1+2" ? 2.5 : 1.5;
      c.in_ka = 5;
      if (sistema === "TT") note.push(nota("Sistema TT: serve lo schema 3+1 / 1+1 (SPD tra fasi e neutro e spinterometro tra neutro e PE).", "TT system: use the 3+1 / 1+1 scheme (SPDs between phases and neutral plus a spark gap between neutral and PE)."));
      if (sistema === "TN-S" && tri) note.push(nota("TN-S: vanno bene sia 3+N (3+1) sia 4 poli.", "TN-S: both 3+N (3+1) and 4-pole versions are fine."));
      if (sistema === "TN-C") note.push(nota("TN-C: 3 poli tra fasi e PEN, senza neutro separato.", "TN-C: 3 poles between phases and PEN, no separate neutral."));
    }
    if (c.tipo === "1+2" && i.lps === "si") {
      c.iimp_polo = IIMP_LPL[i.lpl] ?? 12.5;
      note.push(nota(`Iimp per polo ≥ ${String(c.iimp_polo).replace(".", ",")} kA: stima d'uso comune per il livello ${i.lpl} (metà della corrente del fulmine che entra dagli impianti, divisa su 4 conduttori). Se la relazione LPS dà un valore diverso, vale quello.`, `Iimp per pole ≥ ${c.iimp_polo} kA: common estimate for LPL ${i.lpl} (half of the lightning current entering through the services, shared among 4 conductors). If the LPS report gives another value, use that one.`));
    } else if (c.tipo === "1+2") {
      note.push(nota("Linea aerea senza LPS: tipo 1+2 per le scariche che arrivano dalla linea; l'Iimp la indica la valutazione del rischio.", "Overhead line without LPS: type 1+2 for surges coming along the line; Iimp comes from the risk assessment."));
    }
    if (i.punto === "ingresso" && !fulmine) note.push(nota("Senza LPS e con linea interrata basta il tipo 2 al quadro generale.", "Without LPS and with an underground line, type 2 at the main board is enough."));
    if (i.cosa === "ev") note.push(nota("Colonnina di ricarica: SPD nel suo quadro o nella colonnina; se la colonnina è lontana dal quadro (oltre 10 m) serve anche lì.", "EV charging point: SPD in its board or in the charger; if the charger is far from the board (over 10 m) one is needed there too."));
    riassunto.push(nota(tri ? "trifase 230/400 V" : "monofase 230 V", tri ? "three-phase 230/400 V" : "single-phase 230 V"));
  } else if (i.cosa === "pv") {
    c.applicazione = "pv";
    const voc = Number(String(i.voc).replace(",", ".")) || 1000;
    c.uc = voc;
    c.tipo = i.lps === "si" && i.distanza !== "si" ? "1+2" : "2";
    note.push(nota(`Uc dello SPD ≥ tensione a vuoto massima della stringa (${voc} V, a freddo).`, `SPD Uc ≥ maximum open-circuit voltage of the string (${voc} V, at low temperature).`));
    if (c.tipo === "1+2") note.push(nota("Con LPS esterno e distanza di sicurezza non rispettata: tipo 1+2 sul lato DC.", "With external LPS and separation distance not kept: type 1+2 on the DC side."));
    else if (i.lps === "si") note.push(nota("Con LPS esterno e distanza di sicurezza rispettata: basta il tipo 2.", "With external LPS and separation distance kept: type 2 is enough."));
    note.push(nota("Lato AC dell'inverter: scegli di nuovo con «Rete trifase» o «Rete monofase».", "Inverter AC side: choose again with «Three-phase» or «Single-phase mains»."));
    riassunto.push(nota(`${voc} V DC`, `${voc} V DC`));
  } else if (i.cosa === "dc") {
    c.applicazione = "dc";
    c.uc = 60;
    c.tipo = i.punto === "ingresso" && fulmine ? "1+2" : "2";
    riassunto.push(nota("fino a 60 V DC", "up to 60 V DC"));
  } else {
    c.applicazione = "dati";
    const un = Number(i.segnale) || 24;
    c.tipo = i.punto === "apparecchio" ? "3" : i.punto === "ingresso" && fulmine ? "1+2" : "2";
    note.push(nota("Linee dati: controlla anche il tipo di connessione (morsetti, RJ45, coassiale) e la velocità della linea sulla scheda OBO.", "Data lines: also check the connection type (terminals, RJ45, coaxial) and the line speed on the OBO datasheet."));
    riassunto.push(nota(`segnale ${un} V`, `signal ${un} V`));
    return { criteri: c, ucMin: un * 0.8, ucMax: un * 2.5, tensioneNome: un, note, riassunto };
  }
  return { criteri: c, note, riassunto };
}
