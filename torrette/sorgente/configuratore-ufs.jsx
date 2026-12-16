import React, { useState, useEffect, useContext, createContext } from "react";
import { createPortal } from "react-dom";
// Dati dei sistemi corretti dai colleghi nella tabella condivisa (strumenti/torrette/tabella.mjs): sostituiscono quelli scritti qui sotto.
import DATI_TABELLA from "./dati-sistemi.json";
import Guida, { VistaComposta, DisegnoPavimento, DisegnoRivestimento } from "./guida.jsx";
import { Icona, PERCORSI, FiguraUscita, DESCR_USCITA, Numero, elencoAnimato } from "./icone.jsx";
import CODICI_SISTEMI from "./codici-sistemi.json";
import PAGINE_OBO from "./pagine-obo.json";
import NOMI_OBO from "./nomi-obo.json";
/** descrizione dell'articolo dal catalogo obo.it (se manca, quella del configuratore) */
const nomeObo = (cod, altrimenti) => NOMI_OBO[String(cod ?? "").replace(/[^\d]/g, "")] || altrimenti || "";
import FOTO_OBO from "./foto-obo.json";

// ─────────────────────────────────────────────────────────────────
// RESPONSIVE — hook e helpers
// ─────────────────────────────────────────────────────────────────
function useBreakpoint() {
  const [w, setW] = useState(() => typeof window !== "undefined" ? window.innerWidth : 1024);
  useEffect(() => {
    const handler = () => setW(window.innerWidth);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);
  return {
    isMobile:  w < 600,
    isTablet:  w >= 600 && w < 960,
    isDesktop: w >= 960,
    w,
  };
}
// Shorthand usato ovunque nei componenti
const useM = useBreakpoint;

// ─────────────────────────────────────────────────────────────────
// PALETTE CORPORATE OBO BETTERMANN
// ─────────────────────────────────────────────────────────────────
const OBO = {
  orange:  "#C9400A",  // Primary — OBO Orange
  dark:    "#282a31",  // Secondary 1 — Dark Navy
  slate:   "#41525d",  // Secondary 2 — Slate
  mist:    "#7694a4",  // Secondary 3 — Mist Blue
  frost:   "#c5d9de",  // Secondary 4 — Frost
  cloud:   "#e4ebed",  // Secondary 5 — Cloud
  white:   "#ffffff",  // White
};


// ─────────────────────────────────────────────────────────────────
// DATABASE PRODOTTI
// Estratto da: Tab_-_torrette_-_31_07_24.xlsb
// Codici verificati dal file sono indicati senza asterisco.
// Codici con ⚠ = da verificare sul listino aggiornato.
// ─────────────────────────────────────────────────────────────────

// Piedini alternativi per cassette livellabili — sostituiscono i piedini standard
// quando l'altezza del massetto richiede un range di livellamento maggiore
const PIEDINI_RK_NEV2 = [
  { codice: "7405814", tipo: "RK NEV2 70",  hMin: 100, hMax: 150, desc: "Piedini alternativi — livellamento 100–150mm" },
  { codice: "7405815", tipo: "RK NEV2 110", hMin: 140, hMax: 190, desc: "Piedini alternativi — livellamento 140–190mm" },
  { codice: "7405816", tipo: "RK NEV2 150", hMin: 180, hMax: 230, desc: "Piedini alternativi — livellamento 180–230mm" },
  { codice: "7405817", tipo: "RK NEV2 190", hMin: 220, hMax: 270, desc: "Piedini alternativi — livellamento 220–270mm" },
  { codice: "7405818", tipo: "RK NEV2 230", hMin: 260, hMax: 310, desc: "Piedini alternativi — livellamento 260–310mm" },
  { codice: "7405819", tipo: "RK NEV2 270", hMin: 300, hMax: 355, desc: "Piedini alternativi — livellamento 300–355mm" },
];

const DB = {

  // ── GES 4 ──────────────────────────────────────────────────────
  // Dati verificati manualmente (2024-07)
  GES4: {
    label: "GES 4",
    famiglia: "GES",
    forma: "quadrata",
    dimensione: "217×217 mm",
    ip_chiuso: "IP40",
    ip_aperto: "IP20",
    carico: "2 kN (plastica) / 3 kN (acciaio)",
    rivestimento_max: "5 mm",
    note: "Plastica: 3 colori. Acciaio: variante M-2. Box GT I4 utilizzabile solo su flottante (h min. 110mm). Box MT4 6I utilizzabile anche su massetto (h 95–100mm).",
    pavimenti: ["massetto", "flottante"],
    // colonne: Torretta | Box portafrutti | Scatola massetto (solo se massetto + MT4 6I)
    colonne: ["Torretta", "Box portafrutti", "Scatola massetto"],
    righe: [
      {
        label: "GES4 U 7011 – Grigio ferro RAL 7011",
        finitura: "grigio", colore_ral: "RAL 7011", materiale: "plastica",
        codici: ["7405196", null, null],
        note_righe: ["GES4 U 7011", "scegli sotto ↓", "solo con MT4 6I (95–100mm)"]
      },
      {
        label: "GES4 U 9011 – Nero grafite RAL 9011",
        finitura: "nero", colore_ral: "RAL 9011", materiale: "plastica",
        codici: ["7405200", null, null],
        note_righe: ["GES4 U 9011", "scegli sotto ↓", "solo con MT4 6I (95–100mm)"]
      },
      {
        label: "GES4 U 1019 – Grigio beige RAL 1019",
        finitura: "beige", colore_ral: "RAL 1019", materiale: "plastica",
        codici: ["7405204", null, null],
        note_righe: ["GES4 U 1019", "scegli sotto ↓", "solo con MT4 6I (95–100mm)"]
      },
      {
        label: "GES4M-2 10U – Acciaio",
        finitura: "acciaio", colore_ral: "—", materiale: "acciaio",
        codici: ["7405191", null, null],
        note_righe: ["GES4M-2 10U", "scegli sotto ↓", "solo con MT4 6I (95–100mm)"]
      },
    ],
    // Logica box: MT4 6I → flottante + massetto; GT I4 → solo flottante
    box: [
      {
        codice: "7407577", tipo: "MT4 6I", desc: "6 moduli Modul45®",
        pavimenti_ok: ["flottante", "massetto"],
        nota: "Compatibile con massetto (h 95–100mm) e flottante (h min. 110mm)"
      },
      {
        codice: "7429194", tipo: "GT I4", desc: "4 prese standard italiano",
        pavimenti_ok: ["flottante"],
        nota: "Solo su pavimento flottante (h min. 110mm). Non installabile su massetto."
      },
    ],
    scatola_massetto: { codice: "7427430", tipo: "UDHOME BOX 4", desc: "Scatola per installazione su massetto" },
    altezze: {
      flottante: "min. 110 mm",
      massetto:  "95–100 mm (solo con MT4 6I)"
    },
  },

  // ── GES 9 ──────────────────────────────────────────────────────
  // Dati verificati manualmente (2024-07)
  // 3 gruppi: GT (box GTI14 fisso), 55U (MT45V0 fisso), VUOTA (box a scelta)
  GES9: {
    label: "GES 9",
    famiglia: "GES",
    forma: "quadrata",
    dimensione: "264×264 mm",
    ip_chiuso: "IP40",
    ip_aperto: "IP20",
    carico: "2 kN (plastica) / 3 kN (acciaio)",
    rivestimento_max: "10 mm (5 mm System55)",
    note: null,
    pavimenti: ["massetto", "flottante"],
    tipo: "gruppi",

    gruppi: [
      // ── GRUPPO 1: box GTI 14I pre-montato ─────────────────────
      {
        id: "GT",
        label: "Con box GTI 14I pre-montato",
        sottotitolo: "14 dispositivi standard Italia — box incluso, nessuna scelta aggiuntiva",
        righe: [
          { label: "GES9-3B U9011 GT — Nero grafite RAL 9011", finitura: "nero", colore_ral: "RAL 9011", materiale: "plastica", codice: "7405093" },
        ],
        box_fisso: { codice: null, tipo: "GTI 14I", desc: "14 dispositivi standard Italia (pre-montato)" },
        scatola_massetto: { codice: "7427434", tipo: "UDHOME BOX 9 EX", desc: "Regolazione h 110–125mm" },
        altezze: { flottante: "min. 110 mm", massetto: "110–125 mm" },
      },

      // ── GRUPPO 2: box MT45 V0 pre-montato (System55) ──────────
      {
        id: "55U",
        label: "Con box MT45 V0 pre-montato — System55",
        sottotitolo: "8 moduli Modul45® — richiede 2× telaio 7408670 (obbligatorio). Min. 55mm: soluzione unica nel mercato italiano.",
        righe: [
          { label: "GES9 55U V 7011 — Grigio ferro RAL 7011",  finitura: "grigio", colore_ral: "RAL 7011", materiale: "plastica", codice: "7405037" },
          { label: "GES9 55U V 9011 — Nero grafite RAL 9011",  finitura: "nero",   colore_ral: "RAL 9011", materiale: "plastica", codice: "7405039" },
        ],
        box_fisso: { codice: null, tipo: "MT45 V0", desc: "8 moduli Modul45® (pre-montato)" },
        accessorio_obbligatorio: { codice: "7408670", tipo: "Telaio MT45", desc: "Telaio 4 moduli Modul45®", qty: 2, nota: "Obbligatori 2 pezzi per completare il box" },
        scatola_massetto: { codice: "7410060", tipo: "UGD55 250-3 9R", desc: "Regolazione h 55–80mm" },
        altezze: { flottante: "min. 55 mm", massetto: "55–80 mm" },
      },

      // ── GRUPPO 3: torrette vuote, box a scelta ─────────────────
      {
        id: "VUOTA",
        label: "Vuota — scelta libera del box",
        sottotitolo: "Scegli il box e la scatola massetto in base all'altezza disponibile in cantiere",
        righe: [
          { label: "GES9-3B U 7011 — Grigio ferro RAL 7011", finitura: "grigio",  colore_ral: "RAL 7011", materiale: "plastica", codice: "7405077" },
          { label: "GES9-3B U 9011 — Nero grafite RAL 9011", finitura: "nero",    colore_ral: "RAL 9011", materiale: "plastica", codice: "7405079" },
          { label: "GES9M-2 10U — Acciaio inox",             finitura: "acciaio", colore_ral: "—",        materiale: "acciaio",  codice: "7405371" },
        ],
        box: [
          { codice: "7407578", tipo: "MT9 9I",  desc: "9 moduli Modul45®",                altezza_min: 105, pavimenti_ok: ["flottante","massetto"], nota: "Altezza min. installazione: 105mm" },
          { codice: "7407579", tipo: "MT9 12I", desc: "3 file da 4 Modul45® (12 totali)", altezza_min: 95,  pavimenti_ok: ["flottante","massetto"], nota: "Altezza min. installazione: 95mm" },
        ],
        scatole_massetto: [
          { codice: "7410068", tipo: "UZD 80125 250-4",   desc: "Regolazione h 80–125mm",  h_min: 80,  h_max: 125 },
          { codice: "7410070", tipo: "UZD 120165 250-4M", desc: "Regolazione h 120–165mm", h_min: 120, h_max: 165 },
          { codice: "7410072", tipo: "UZD 160205 250-4",  desc: "Regolazione h 160–205mm", h_min: 160, h_max: 205 },
        ],
        altezze: { flottante: "min. 95mm (MT9 12I) oppure min. 105mm (MT9 9I)" },
      },
    ],
  },

  // ── GRAF 9 ─────────────────────────────────────────────────────
  // Dati verificati manualmente (2024-07)
  // Solo massetto. DUG 350-3 R9 sempre obbligatorio.
  // Versione BA3: rivestibile 4mm inox, richiede coperchio 7428140 obbligatorio.
  GRAF9: {
    label: "GRAF 9",
    famiglia: "GRAF",
    forma: "rotonda",
    dimensione: "Ø 325 mm",
    ip_chiuso: "IP45",
    ip_aperto: "IP20",
    carico: "5 kN",
    rivestimento_max: "4 mm (solo versione BA3)",
    note: "Solo massetto. Uscita cavi tubo telescopico. DUG 350-3 R9 sempre obbligatorio.",
    pavimenti: ["massetto"],
    tipo: "gruppi",

    gruppi: [
      // ── GRUPPO 1: coperchio non rivestibile ───────────────────
      {
        id: "NR",
        label: "Coperchio non rivestibile",
        sottotitolo: "Finitura colore — nessun accessorio coperchio aggiuntivo",
        righe: [
          { label: "GRAF9-2 U 7011 — Grigio ferro RAL 7011", finitura: "grigio", colore_ral: "RAL 7011", materiale: "plastica", codice: "7405746" },
          { label: "GRAF9-2 U 9011 — Nero grafite RAL 9011", finitura: "nero",   colore_ral: "RAL 9011", materiale: "plastica", codice: "7405750" },
        ],
        box: [
          { codice: "7429196", tipo: "GTI 14I",  desc: "14 dispositivi standard Italia", altezza_min: 110, pavimenti_ok: ["massetto"], nota: "Altezza min. installazione: 110mm" },
          { codice: "7407579", tipo: "MT9 12I",  desc: "3 file da 4 Modul45® (12 totali)",             altezza_min: 100, pavimenti_ok: ["massetto"], nota: "Altezza min. installazione: 100mm (ipotetico)" },
        ],
        scatole_massetto: [
          { codice: "7410074", tipo: "UZD 80125 350-4",   desc: "Regolazione h 80–125mm",  h_min: 80,  h_max: 125 },
          { codice: "7410076", tipo: "UZD 120165 350-4M", desc: "Regolazione h 120–165mm", h_min: 120, h_max: 165 },
          { codice: "7410078", tipo: "UZD 160205 350-4",  desc: "Regolazione h 160–205mm", h_min: 160, h_max: 205 },
        ],
        accessorio_sempre: { codice: "7400549", tipo: "DUG 350-3 R9", desc: "Telaio di montaggio — sempre obbligatorio" },
        altezze: { massetto: "dipende da box e scatola scelti" },
      },

      // ── GRUPPO 2: coperchio rivestibile BA3 ───────────────────
      {
        id: "BA3",
        label: "Coperchio rivestibile — BA3",
        sottotitolo: "Inox rivestibile fino a 4mm — richiede coperchio 7428140 (obbligatorio)",
        righe: [
          { label: "GRAF9-2 BA3 — Inox rivestibile 4mm", finitura: "inox", colore_ral: "—", materiale: "acciaio inox", codice: "7405743" },
        ],
        accessorio_obbligatorio: { codice: "7428140", tipo: "Coperchio uscita cavi telescopica", desc: "Obbligatorio con versione BA3", qty: 1, nota: "Coperchio uscita cavi telescopica — obbligatorio con BA3" },
        box: [
          { codice: "7429196", tipo: "GTI 14I",  desc: "14 dispositivi standard Italia", altezza_min: 110, pavimenti_ok: ["massetto"], nota: "Altezza min. installazione: 110mm" },
          { codice: "7407579", tipo: "MT9 12I",  desc: "3 file da 4 Modul45® (12 totali)",             altezza_min: 100, pavimenti_ok: ["massetto"], nota: "Altezza min. installazione: 100mm (ipotetico)" },
        ],
        scatole_massetto: [
          { codice: "7410074", tipo: "UZD 80125 350-4",   desc: "Regolazione h 80–125mm",  h_min: 80,  h_max: 125 },
          { codice: "7410076", tipo: "UZD 120165 350-4M", desc: "Regolazione h 120–165mm", h_min: 120, h_max: 165 },
          { codice: "7410078", tipo: "UZD 160205 350-4",  desc: "Regolazione h 160–205mm", h_min: 160, h_max: 205 },
        ],
        accessorio_sempre: { codice: "7400549", tipo: "DUG 350-3 R9", desc: "Telaio di montaggio — sempre obbligatorio" },
        altezze: { massetto: "dipende da box e scatola scelti" },
      },
    ],
  },

  // ── UDHOME-ONE ─────────────────────────────────────────────────
  // Dati verificati (2024-07)
  // Torretta predisposta internamente per 1 Modul45.
  // Accessori interni: DTP UH1 C (aggiunge 1 keystone dati) oppure
  //   MT UH1 2M45 (sostituisce telaio → 2 Modul45).
  // Accessorio altezza: HE 60UH2 (7368418) aggiunge +10÷+60 mm.
  // Uscita Angel-Hair solo in versione Inox (BN / BN15).
  UDHOME_ONE: {
    label: "UDHOME-ONE",
    famiglia: "UDHOME",
    forma: "quadrata",
    dimensione: "140×140 mm",
    ip_chiuso: "IP40",
    ip_aperto: "IP20",
    carico: "15 kN",
    rivestimento_max: "Non rivestibile o 15 mm (per variante)",
    note: "All-in-one. 1 Modul45 preinstallato. Uscita laterale classica (GV/GM) o Angel-Hair spazzola ruotabile (BN). Accessori interni opzionali: DTP UH1 C (keystone dati) o MT UH1 2M45 (2 Modul45). Accessorio H: HE 60UH2 per +10÷+60 mm.",
    pavimenti: ["massetto", "flottante"],
    colonne: ["Torretta", "Accessori interni", "Accessorio H"],
    righe: [
      // ── Uscita laterale classica ────────────────────────────────
      {
        label: "Inox – Riv. 15mm – Uscita laterale classica",
        finitura: "inox", riv: 15, uscita: "laterale",
        codici: ["7368282", "—", "—"],
        note_righe: ["UDHOME-ONE GV15", "DTP UH1 C / MT UH1 2M45 (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Inox – Non rivestibile – Uscita laterale classica",
        finitura: "inox", riv: 0, uscita: "laterale",
        codici: ["7368280", "—", "—"],
        note_righe: ["UDHOME-ONE GV", "DTP UH1 C / MT UH1 2M45 (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Ottone – Riv. 15mm – Uscita laterale classica",
        finitura: "ottone", riv: 15, uscita: "laterale",
        codici: ["7368286", "—", "—"],
        note_righe: ["UDHOME-ONE GM15", "DTP UH1 C / MT UH1 2M45 (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Ottone – Non rivestibile – Uscita laterale classica",
        finitura: "ottone", riv: 0, uscita: "laterale",
        codici: ["7368284", "—", "—"],
        note_righe: ["UDHOME-ONE GM", "DTP UH1 C / MT UH1 2M45 (opz.)", "HE 60UH2 (opz.)"]
      },
      // ── Uscita Angel-Hair (spazzola ruotabile) — solo Inox ──────
      {
        label: "Inox – Riv. 15mm – Uscita Angel-Hair (spazzola ruotabile)",
        finitura: "inox", riv: 15, uscita: "angel-hair",
        codici: ["7368357", "—", "—"],
        note_righe: ["UDHOME-ONE BN15", "DTP UH1 C / MT UH1 2M45 (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Inox – Non rivestibile – Uscita Angel-Hair (spazzola ruotabile)",
        finitura: "inox", riv: 0, uscita: "angel-hair",
        codici: ["7368356", "—", "—"],
        note_righe: ["UDHOME-ONE BN", "DTP UH1 C / MT UH1 2M45 (opz.)", "HE 60UH2 (opz.)"]
      },
    ],
    accessori_interni: [
      { codice: "7368494", tipo: "DTP UH1 C", desc: "Aggiunge 1 presa dati keystone (affianca il Modul45)" },
      { codice: "7368485", tipo: "MT UH1 2M45", desc: "Sostituisce il telaio interno — permette 2 Modul45" },
    ],
    accessori_interni_esclusivi: true,
    accessorio_h: { codice: "7368418", tipo: "HE 60UH2", desc: "Accessorio altezza: +10÷+60 mm" },
    altezze: { massetto: "75–105 mm (+ HE 60UH2: fino a +60 mm)", flottante: "75–105 mm (+ HE 60UH2: fino a +60 mm)" },
  },

  // ── UDHOME 2 ───────────────────────────────────────────────────
  UDHOME2: {
    label: "UDHOME 2",
    famiglia: "UDHOME",
    forma: "quadrata",
    dimensione: "140×140 mm",
    ip_chiuso: "IP40 (lat.) / IP65 (tubo teles.)",
    ip_aperto: "IP20",
    carico: "15 kN",
    rivestimento_max: "Non rivestibile o 15 mm (per variante)",
    note: "All-in-one. 2 Modul45 preinstallati. Versione tubo telescopico: IP65 anche con spina inserita. Accessorio opzionale: DT UH2 C (aggiunge 2 keystone dati).",
    pavimenti: ["massetto", "flottante"],
    colonne: ["Torretta", "Accessori interni", "Accessori H"],
    righe: [
      // ── Uscita laterale classica ────────────────────────────────
      {
        label: "Inox – Riv. 15mm – Uscita laterale classica",
        finitura: "inox", riv: 15, uscita: "laterale",
        codici: ["7368340", "—", "—"],
        note_righe: ["UDHOME2 GV15", "DT UH2 C (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Inox – Non rivestibile – Uscita laterale classica",
        finitura: "inox", riv: 0, uscita: "laterale",
        codici: ["7368342", "—", "—"],
        note_righe: ["UDHOME2 GV", "DT UH2 C (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Ottone – Riv. 15mm – Uscita laterale classica",
        finitura: "ottone", riv: 15, uscita: "laterale",
        codici: ["7368346", "—", "—"],
        note_righe: ["UDHOME2 GM15", "DT UH2 C (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Ottone – Non rivestibile – Uscita laterale classica",
        finitura: "ottone", riv: 0, uscita: "laterale",
        codici: ["7368348", "—", "—"],
        note_righe: ["UDHOME2 GM", "DT UH2 C (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Inox – Non rivestibile – Uscita laterale VT2 (IP superiore)",
        finitura: "inox", riv: 0, uscita: "laterale-vt2",
        codici: ["7427097", "—", "—"],
        note_righe: ["UDHOME2 VT2 — IP superiore", "DT UH2 C (opz.)", "HE 60UH2 (opz.)"]
      },
      // ── Uscita Angel-Hair — solo Inox ───────────────────────────
      {
        label: "Inox – Riv. 15mm – Uscita Angel-Hair (spazzola ruotabile)",
        finitura: "inox", riv: 15, uscita: "angel-hair",
        codici: ["7368353", "—", "—"],
        note_righe: ["UDHOME2 BN15", "DT UH2 C (opz.)", "HE 60UH2 (opz.)"]
      },
      {
        label: "Inox – Non rivestibile – Uscita Angel-Hair (spazzola ruotabile)",
        finitura: "inox", riv: 0, uscita: "angel-hair",
        codici: ["7368352", "—", "—"],
        note_righe: ["UDHOME2 BN", "DT UH2 C (opz.)", "HE 60UH2 (opz.)"]
      },
    ],
    accessori_interni: [
      { codice: "7368474", tipo: "DT UH2 C", desc: "Aggiunge 2 prese dati keystone (affianca i 2 Modul45 preinstallati)" },
    ],
    accessorio_h: { codice: "7368418", tipo: "HE 60UH2", desc: "Accessorio altezza: +10÷+60 mm" },
    altezze: { massetto: "100–130 mm (+ HE 60UH2: fino a +60 mm)", flottante: "100–130 mm (+ HE 60UH2: fino a +60 mm)" },
  },

  // ── UDHOME 4 ───────────────────────────────────────────────────
  // Dati verificati (2024-07)
  // Versioni Inox: box pre-montato (I4 o 6I), nessuna scelta aggiuntiva.
  // Versione Ottone: vuota, box MT4 6I a scelta separata.
  // Accessorio altezza: HE60 UDHOME4 (7427440) +10÷+60 mm.
  UDHOME4: {
    label: "UDHOME 4",
    famiglia: "UDHOME",
    forma: "quadrata",
    dimensione: "199×199 mm",
    ip_chiuso: "IP40",
    ip_aperto: "IP20",
    carico: "3 kN",
    rivestimento_max: "15 mm",
    note: "Versioni Inox con box pre-montato (4 disp. ITA o 6 Modul45). Versione Ottone vuota, equipaggiabile con MT4 6I. Coperchio rivestibile 15 mm. Accessorio altezza HE60 UDHOME4 per +10÷+60 mm.",
    pavimenti: ["massetto", "flottante"],
    tipo: "gruppi",
    gruppi: [
      // ── GRUPPO 1: Inox con box I4 pre-montato (4 ITA) ──────────
      {
        id: "I4",
        label: "Inox – Box 4 dispositivi ITA pre-montato",
        sottotitolo: "4 prese standard italiano — box incluso, nessuna scelta aggiuntiva",
        righe: [
          { label: "Inox – Riv. 15mm – 4 disp. ITA", finitura: "inox", riv: 15, codice: "7427074" },
        ],
        box_fisso: { codice: null, tipo: "Box I4", desc: "4 dispositivi standard Italia (pre-montato)" },
        altezze: { massetto: "110–140 mm", flottante: "110–140 mm" },
      },
      // ── GRUPPO 2: Inox con box 6I pre-montato (6 Modul45) ──────
      {
        id: "6I",
        label: "Inox – Box 6 Modul45 pre-montato",
        sottotitolo: "6 Modul45® — box incluso, nessuna scelta aggiuntiva",
        righe: [
          { label: "Inox – Riv. 15mm – 6 Modul45", finitura: "inox", riv: 15, codice: "7427230" },
        ],
        box_fisso: { codice: null, tipo: "MT4 6I", desc: "6 Modul45® (pre-montato)" },
        altezze: { massetto: "110–125 mm", flottante: "110–125 mm" },
      },
      // ── GRUPPO 3: Ottone vuota — box a scelta ───────────────────
      {
        id: "VUOTA",
        label: "Ottone – Vuota (box a scelta)",
        sottotitolo: "Coperchio ottone riv. 15mm — scegli il box portafrutti",
        righe: [
          { label: "Ottone – Riv. 15mm – Vuota", finitura: "ottone", riv: 15, codice: "7427236" },
        ],
        box: [
          { codice: "7407577", tipo: "MT4 6I", desc: "6 Modul45®", altezza_min: 110, pavimenti_ok: ["massetto", "flottante"] },
        ],
        altezze: { massetto: "110–125 mm", flottante: "110–125 mm" },
      },
    ],
    accessorio_h: { codice: "7427440", tipo: "HE60 UDHOME4", desc: "Accessorio altezza: +10÷+60 mm" },
  },

  // ── UDHOME 9 ───────────────────────────────────────────────────
  // Dati verificati (2024-07)
  // Versioni Inox con box pre-montato: I14 (14 ITA, h max 140mm) e I12 (12 Modul45, h max 125mm).
  // Versioni vuote Ottone e Inox: box MT45 v0 + n.2 pz 7408670 (max 8 Modul45)
  //   oppure Ottone anche con GTI 14I (12 disp. ITA).
  // Accessorio altezza: HE60 UDHOME9 (7427444) +10÷+60 mm.
  UDHOME9: {
    label: "UDHOME 9",
    famiglia: "UDHOME",
    forma: "quadrata",
    dimensione: "243×243 mm",
    ip_chiuso: "IP40",
    ip_aperto: "IP20",
    carico: "3 kN",
    rivestimento_max: "15 mm",
    note: "Versioni Inox con box pre-montato (14 ITA o 12 Modul45). Versioni vuote (Ottone/Inox) equipaggiabili con MT45 v0 + ×2 7408670 (8 Modul45) o GTI 14I (12 ITA, solo Ottone). Coperchio rivestibile 15 mm.",
    pavimenti: ["massetto", "flottante"],
    tipo: "gruppi",
    gruppi: [
      // ── GRUPPO 1: Inox con box I14 pre-montato (14 ITA) ────────
      {
        id: "I14",
        label: "Inox – Box 14 dispositivi ITA pre-montato",
        sottotitolo: "Fino a 14 prese standard italiano — box incluso, nessuna scelta aggiuntiva",
        righe: [
          { label: "Inox – Riv. 15mm – 14 disp. ITA", finitura: "inox", riv: 15, codice: "7427076" },
        ],
        box_fisso: { codice: null, tipo: "Box I14", desc: "Fino a 14 dispositivi standard Italia (pre-montato)" },
        altezze: { massetto: "110–140 mm", flottante: "110–140 mm" },
      },
      // ── GRUPPO 2: Inox con box I12 pre-montato (12 Modul45) ────
      {
        id: "I12",
        label: "Inox – Box 12 Modul45 pre-montato",
        sottotitolo: "3 file da 4 Modul45® (12 totali) — box incluso, nessuna scelta aggiuntiva",
        righe: [
          { label: "Inox – Riv. 15mm – 12 Modul45", finitura: "inox", riv: 15, codice: "7427323" },
        ],
        box_fisso: { codice: null, tipo: "MT9 I12", desc: "3 file da 4 Modul45® — 12 totali (pre-montato)" },
        altezze: { massetto: "110–125 mm", flottante: "110–125 mm" },
      },
      // ── GRUPPO 3: Ottone vuota — MT45v0 o GTI14I a scelta ──────
      {
        id: "VUOTA_OTT",
        label: "Ottone – Vuota (box a scelta)",
        sottotitolo: "Coperchio ottone riv. 15mm — scegli il box portafrutti",
        righe: [
          { label: "Ottone – Riv. 15mm – Vuota", finitura: "ottone", riv: 15, codice: "7427328" },
        ],
        box: [
          {
            codice: "7408698", tipo: "MT45 v0", desc: "Fino a 8 Modul45® (richiede ×2 pz art. 7408670)",
            altezza_min: 110, pavimenti_ok: ["massetto", "flottante"],
          },
          {
            codice: "7407579", tipo: "MT9 12I", desc: "3 file da 4 Modul45® (12 totali)",
            altezza_min: 110, pavimenti_ok: ["massetto", "flottante"],
          },
          {
            codice: "7429196", tipo: "GTI 14I", desc: "Fino a 14 dispositivi standard Italia",
            altezza_min: 110, pavimenti_ok: ["massetto", "flottante"],
          },
        ],
        accessorio_obbligatorio_per_box: {
          "7408698": { codice: "7408670", tipo: "Acc. MT45 v0", desc: "Accessorio completamento MT45 v0", qty: 2 },
        },
        altezze: { massetto: "110–125 mm", flottante: "110–125 mm" },
      },

    ],
    accessorio_h: { codice: "7427444", tipo: "HE60 UDHOME9", desc: "Accessorio altezza: +10÷+60 mm" },
  },

  // ── CASSETTE LIVELLABILI dim. 4 / R4 ───────────────────────────
  // Codici verificati 2026-03
  CASS_LIV_4: {
    label: "Cassetta livellabile 4 / R4",
    famiglia: "Cassette livellabili",
    forma: "quadrata o rotonda",
    dimensione: "4: 199×199mm  |  R4: Ø 214mm",
    ip_chiuso: "IP40 (lat.) / IP66 (tubo teles.)",
    ip_aperto: "IP20",
    carico: "3 kN / 20 kN heavy",
    rivestimento_max: "20 o 25 mm",
    note: "Con piedini. Altezza regolazione: riv. 20mm → 105–150mm; riv. 25mm → 110–155mm. Versione tubo telescopico da completare con coperchio TUK2 GV art. 7428140.",
    pavimenti: ["massetto", "flottante"],
    colonne: ["Torretta", "Cop. tubo (se tubo)", "Box portafrutti", "Accessori massetto"],
    righe: [
      // ── QUADRATE dim. 4 (199×199mm) ─────────────────────────────
      // Inox
      {
        label: "Dim. 4 quadrata – Inox – Cieca (RKN3) – Riv. 20mm",
        forma: "quadrata", finitura: "inox", riv: 20, uscita: "cieca",
        codici: ["7408950", "—", "—", "7400467"],
        note_righe: ["RKN3 4 VS 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 4 quadrata – Inox – Cieca (RKN3) – Riv. 25mm",
        forma: "quadrata", finitura: "inox", riv: 25, uscita: "cieca",
        codici: ["7408954", "—", "—", "7400467"],
        note_righe: ["RKN3 4 VS 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 4 quadrata – Inox – Uscita laterale (RKSN2) – Riv. 20mm",
        forma: "quadrata", finitura: "inox", riv: 20, uscita: "laterale",
        codici: ["7409208", "—", "—", "7400467"],
        note_righe: ["RKSN2 4 VS 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 4 quadrata – Inox – Uscita laterale (RKSN2) – Riv. 25mm",
        forma: "quadrata", finitura: "inox", riv: 25, uscita: "laterale",
        codici: ["7409210", "—", "—", "7400467"],
        note_righe: ["RKSN2 4 VS 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 4 quadrata – Inox – Tubo telescopico (RKFN3) – Riv. 20mm",
        forma: "quadrata", finitura: "inox", riv: 20, uscita: "tubo",
        codici: ["7408960", "7428140", "—", "7400467"],
        note_righe: ["RKFN3 4 VS 20", "TUK2 GV (obbl.)", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 4 quadrata – Inox – Tubo telescopico (RKFN3) – Riv. 25mm",
        forma: "quadrata", finitura: "inox", riv: 25, uscita: "tubo",
        codici: ["7408962", "7428140", "—", "7400467"],
        note_righe: ["RKFN3 4 VS 25", "TUK2 GV (obbl.)", "scegli box ↓", "DUG 250-3 9"]
      },
      // Ottone
      {
        label: "Dim. 4 quadrata – Ottone – Cieca (RKN3) – Riv. 20mm",
        forma: "quadrata", finitura: "ottone", riv: 20, uscita: "cieca",
        codici: ["7408952", "—", "—", "7400467"],
        note_righe: ["RKN3 4 MS 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 4 quadrata – Ottone – Cieca (RKN3) – Riv. 25mm",
        forma: "quadrata", finitura: "ottone", riv: 25, uscita: "cieca",
        codici: ["7408956", "—", "—", "7400467"],
        note_righe: ["RKN3 4 MS 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 4 quadrata – Ottone – Uscita laterale (RKSN2) – Riv. 20mm",
        forma: "quadrata", finitura: "ottone", riv: 20, uscita: "laterale",
        codici: ["7409202", "—", "—", "7400467"],
        note_righe: ["RKSN2 4 MS 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 4 quadrata – Ottone – Uscita laterale (RKSN2) – Riv. 25mm",
        forma: "quadrata", finitura: "ottone", riv: 25, uscita: "laterale",
        codici: ["7409204", "—", "—", "7400467"],
        note_righe: ["RKSN2 4 MS 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      // ── ROTONDE dim. R4 (Ø 214mm) ───────────────────────────────
      // Inox
      {
        label: "Dim. R4 rotonda – Inox – Cieca (RKR2) – Riv. 20mm",
        forma: "rotonda", finitura: "inox", riv: 20, uscita: "cieca",
        codici: ["7409088", "—", "—", "7400467"],
        note_righe: ["RKR2 4V 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. R4 rotonda – Inox – Cieca (RKR2) – Riv. 25mm",
        forma: "rotonda", finitura: "inox", riv: 25, uscita: "cieca",
        codici: ["7409090", "—", "—", "7400467"],
        note_righe: ["RKR2 4V 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. R4 rotonda – Inox – Uscita laterale (RKS2) – Riv. 20mm",
        forma: "rotonda", finitura: "inox", riv: 20, uscita: "laterale",
        codici: ["7409258", "—", "—", "7400467"],
        note_righe: ["RKS2 R4 V20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. R4 rotonda – Inox – Uscita laterale (RKS2) – Riv. 25mm",
        forma: "rotonda", finitura: "inox", riv: 25, uscita: "laterale",
        codici: ["7409260", "—", "—", "7400467"],
        note_righe: ["RKS2 R4 V25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. R4 rotonda – Inox – Tubo telescopico (RKFR2) – Riv. 20mm",
        forma: "rotonda", finitura: "inox", riv: 20, uscita: "tubo",
        codici: ["7409422", "7428140", "—", "7400467"],
        note_righe: ["RKFR2 4 V20", "TUK2 GV (obbl.)", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. R4 rotonda – Inox – Tubo telescopico (RKFR2) – Riv. 25mm",
        forma: "rotonda", finitura: "inox", riv: 25, uscita: "tubo",
        codici: ["7409424", "7428140", "—", "7400467"],
        note_righe: ["RKFR2 4 V25", "TUK2 GV (obbl.)", "scegli box ↓", "DUG 250-3 9"]
      },
      // Ottone
      {
        label: "Dim. R4 rotonda – Ottone – Cieca (RKR2) – Riv. 20mm",
        forma: "rotonda", finitura: "ottone", riv: 20, uscita: "cieca",
        codici: ["7409082", "—", "—", "7400467"],
        note_righe: ["RKR2 4M 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. R4 rotonda – Ottone – Cieca (RKR2) – Riv. 25mm",
        forma: "rotonda", finitura: "ottone", riv: 25, uscita: "cieca",
        codici: ["7409084", "—", "—", "7400467"],
        note_righe: ["RKR2 4M 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. R4 rotonda – Ottone – Uscita laterale (RKS2) – Riv. 20mm",
        forma: "rotonda", finitura: "ottone", riv: 20, uscita: "laterale",
        codici: ["7409252", "—", "—", "7400467"],
        note_righe: ["RKS2 R4 M20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. R4 rotonda – Ottone – Uscita laterale (RKS2) – Riv. 25mm",
        forma: "rotonda", finitura: "ottone", riv: 25, uscita: "laterale",
        codici: ["7409254", "—", "—", "7400467"],
        note_righe: ["RKS2 R4 M25", "", "scegli box ↓", "DUG 250-3 9"]
      },
    ],
    box: [
      { codice: "7429194", tipo: "GTI 4",  desc: "Fino a 4 dispositivi standard Italia", pavimenti_ok: ["massetto", "flottante"] },
      { codice: "7407577", tipo: "MT4 6I", desc: "Fino a 6 Modul45®",                   pavimenti_ok: ["massetto", "flottante"] },
    ],
    estensioni: [
      { codice: "⚠7410134", desc: "Accessorio altezza fino a 240mm" },
      { codice: "⚠7410136", desc: "Accessorio altezza fino a 320mm" },
    ],
    piedini: PIEDINI_RK_NEV2,
    altezze: {
      flottante: "riv. 20mm: 105–150mm  |  riv. 25mm: 110–155mm",
      massetto:  "riv. 20mm: 105–150mm  |  riv. 25mm: 110–155mm"
    },
  },

  // ── CASSETTE LIVELLABILI dim. 9 / R9 ───────────────────────────
  // Codici verificati 2026-03
  CASS_LIV_9: {
    label: "Cassetta livellabile 9 / R9",
    famiglia: "Cassette livellabili",
    forma: "quadrata o rotonda",
    dimensione: "9: 243×243mm  |  R9: Ø 304mm",
    ip_chiuso: "IP40 (lat.) / IP66 (tubo teles.)",
    ip_aperto: "IP20",
    carico: "3 kN / 20 kN heavy",
    rivestimento_max: "20 o 25 mm",
    note: "Con piedini. Altezza regolazione: riv. 20mm → 105–150mm; riv. 25mm → 110–155mm. Versione tubo telescopico da completare con coperchio TUK2 GV art. 7428140.",
    pavimenti: ["massetto", "flottante"],
    colonne: ["Torretta", "Cop. tubo (se tubo)", "Box portafrutti", "Accessori flottante", "Accessori massetto"],
    righe: [
      // ── QUADRATE dim. 9 (243×243mm) ─────────────────────────────
      // Inox
      {
        label: "Dim. 9 quadrata – Inox – Cieca (RKN3) – Riv. 20mm",
        forma: "quadrata", finitura: "inox", riv: 20, uscita: "cieca",
        codici: ["7408970", "—", "—", "7400467"],
        note_righe: ["RKN3 9 VS 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 9 quadrata – Inox – Cieca (RKN3) – Riv. 25mm",
        forma: "quadrata", finitura: "inox", riv: 25, uscita: "cieca",
        codici: ["7408974", "—", "—", "7400467"],
        note_righe: ["RKN3 9 VS 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 9 quadrata – Inox – Uscita laterale (RKSN2) – Riv. 20mm",
        forma: "quadrata", finitura: "inox", riv: 20, uscita: "laterale",
        codici: ["7409218", "—", "—", "7400467"],
        note_righe: ["RKSN2 9 VS 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 9 quadrata – Inox – Uscita laterale (RKSN2) – Riv. 25mm",
        forma: "quadrata", finitura: "inox", riv: 25, uscita: "laterale",
        codici: ["7409220", "—", "—", "7400467"],
        note_righe: ["RKSN2 9 VS 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 9 quadrata – Inox – Tubo telescopico (RKFN3) – Riv. 20mm",
        forma: "quadrata", finitura: "inox", riv: 20, uscita: "tubo",
        codici: ["7408980", "7428140", "—", "7400467"],
        note_righe: ["RKFN3 9 VS 20", "TUK2 GV (obbl.)", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 9 quadrata – Inox – Tubo telescopico (RKFN3) – Riv. 25mm",
        forma: "quadrata", finitura: "inox", riv: 25, uscita: "tubo",
        codici: ["7408982", "7428140", "—", "7400467"],
        note_righe: ["RKFN3 9 VS 25", "TUK2 GV (obbl.)", "scegli box ↓", "DUG 250-3 9"]
      },
      // Ottone
      {
        label: "Dim. 9 quadrata – Ottone – Cieca (RKN3) – Riv. 20mm",
        forma: "quadrata", finitura: "ottone", riv: 20, uscita: "cieca",
        codici: ["7408972", "—", "—", "7400467"],
        note_righe: ["RKN3 9 MS 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 9 quadrata – Ottone – Cieca (RKN3) – Riv. 25mm",
        forma: "quadrata", finitura: "ottone", riv: 25, uscita: "cieca",
        codici: ["7408976", "—", "—", "7400467"],
        note_righe: ["RKN3 9 MS 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 9 quadrata – Ottone – Uscita laterale (RKSN2) – Riv. 20mm",
        forma: "quadrata", finitura: "ottone", riv: 20, uscita: "laterale",
        codici: ["7409212", "—", "—", "7400467"],
        note_righe: ["RKSN2 9 MS 20", "", "scegli box ↓", "DUG 250-3 9"]
      },
      {
        label: "Dim. 9 quadrata – Ottone – Uscita laterale (RKSN2) – Riv. 25mm",
        forma: "quadrata", finitura: "ottone", riv: 25, uscita: "laterale",
        codici: ["7409214", "—", "—", "7400467"],
        note_righe: ["RKSN2 9 MS 25", "", "scegli box ↓", "DUG 250-3 9"]
      },
      // ── ROTONDE dim. R9 (Ø 304mm) ───────────────────────────────
      // Inox
      {
        label: "Dim. R9 rotonda – Inox – Cieca (RKR2) – Riv. 20mm",
        forma: "rotonda", finitura: "inox", riv: 20, uscita: "cieca",
        codici: ["7409128", "—", "—", "7400549"],
        note_righe: ["RKR2 9V 20", "", "scegli box ↓", "DUG 350-3 R9"]
      },
      {
        label: "Dim. R9 rotonda – Inox – Cieca (RKR2) – Riv. 25mm",
        forma: "rotonda", finitura: "inox", riv: 25, uscita: "cieca",
        codici: ["7409130", "—", "—", "7400549"],
        note_righe: ["RKR2 9V 25", "", "scegli box ↓", "DUG 350-3 R9"]
      },
      {
        label: "Dim. R9 rotonda – Inox – Uscita laterale (RKS2) – Riv. 20mm",
        forma: "rotonda", finitura: "inox", riv: 20, uscita: "laterale",
        codici: ["7409278", "—", "—", "7400549"],
        note_righe: ["RKS2 R9 V20", "", "scegli box ↓", "DUG 350-3 R9"]
      },
      {
        label: "Dim. R9 rotonda – Inox – Uscita laterale (RKS2) – Riv. 25mm",
        forma: "rotonda", finitura: "inox", riv: 25, uscita: "laterale",
        codici: ["7409280", "—", "—", "7400549"],
        note_righe: ["RKS2 R9 V25", "", "scegli box ↓", "DUG 350-3 R9"]
      },
      {
        label: "Dim. R9 rotonda – Inox – Tubo telescopico (RKFR2) – Riv. 20mm",
        forma: "rotonda", finitura: "inox", riv: 20, uscita: "tubo",
        codici: ["7409430", "7428140", "—", "7400549"],
        note_righe: ["RKFR2 9 V20", "TUK2 GV (obbl.)", "scegli box ↓", "DUG 350-3 R9"]
      },
      {
        label: "Dim. R9 rotonda – Inox – Tubo telescopico (RKFR2) – Riv. 25mm",
        forma: "rotonda", finitura: "inox", riv: 25, uscita: "tubo",
        codici: ["7409432", "7428140", "—", "7400549"],
        note_righe: ["RKFR2 9 V25", "TUK2 GV (obbl.)", "scegli box ↓", "DUG 350-3 R9"]
      },
      // Ottone
      {
        label: "Dim. R9 rotonda – Ottone – Cieca (RKR2) – Riv. 20mm",
        forma: "rotonda", finitura: "ottone", riv: 20, uscita: "cieca",
        codici: ["7409122", "—", "—", "7400549"],
        note_righe: ["RKR2 9M 20", "", "scegli box ↓", "DUG 350-3 R9"]
      },
      {
        label: "Dim. R9 rotonda – Ottone – Cieca (RKR2) – Riv. 25mm",
        forma: "rotonda", finitura: "ottone", riv: 25, uscita: "cieca",
        codici: ["7409124", "—", "—", "7400549"],
        note_righe: ["RKR2 9M 25", "", "scegli box ↓", "DUG 350-3 R9"]
      },
      {
        label: "Dim. R9 rotonda – Ottone – Uscita laterale (RKS2) – Riv. 20mm",
        forma: "rotonda", finitura: "ottone", riv: 20, uscita: "laterale",
        codici: ["7409272", "—", "—", "7400549"],
        note_righe: ["RKS2 R9 M20", "", "scegli box ↓", "DUG 350-3 R9"]
      },
      {
        label: "Dim. R9 rotonda – Ottone – Uscita laterale (RKS2) – Riv. 25mm",
        forma: "rotonda", finitura: "ottone", riv: 25, uscita: "laterale",
        codici: ["7409274", "—", "—", "7400549"],
        note_righe: ["RKS2 R9 M25", "", "scegli box ↓", "DUG 350-3 R9"]
      },
    ],
    box: [
      { codice: "7429196", tipo: "GTI 14",   desc: "Fino a 14 dispositivi standard Italia",                         pavimenti_ok: ["massetto", "flottante"] },
      { codice: "7407579", tipo: "MT9 12I",  desc: "3 file da 4 Modul45® (12 totali)",                              pavimenti_ok: ["massetto", "flottante"] },
      { codice: "7408698", tipo: "MT45 V0",  desc: "Fino a 8 Modul45® (richiede ×2 pz art. 7408670)",              pavimenti_ok: ["massetto", "flottante"] },
    ],
    accessorio_obbligatorio_per_box: {
      "7408698": { codice: "7408670", tipo: "Acc. MT45 V0", desc: "Completamento MT45 V0", qty: 2 },
    },
    estensioni: [
      { codice: "⚠7410134", desc: "Accessorio altezza fino a 240mm" },
      { codice: "⚠7410136", desc: "Accessorio altezza fino a 320mm" },
    ],
    piedini: PIEDINI_RK_NEV2,
    altezze: {
      flottante: "riv. 20mm: 105–150mm  |  riv. 25mm: 110–155mm",
      massetto:  "riv. 20mm: 105–150mm  |  riv. 25mm: 110–155mm"
    },
  },

  // ── CASSETTE DISACCOPPIATE 4 / R4 ─────────────────────────────
  DISACC_4: {
    label: "Cassetta disaccoppiata 4 / R4",
    famiglia: "Cassette disaccoppiate",
    forma: "quadrata o rotonda",
    dimensione: "4: 199×199mm  |  R4: Ø 214mm",
    ip_chiuso: "IP40 (lat.) / IP66 (tubo teles.)",
    ip_aperto: "IP20",
    carico: "3 kN",
    rivestimento_max: "20 o 25 mm",
    note: "Senza piedini. Altezza min. 90mm. Flottante: culla DUG OBBLIGATORIA. ⚠ Accessorio flottante NON disponibile per versione R4 rotonda.",
    pavimenti: ["massetto", "flottante"],
    colonne: ["Torretta", "Cop. tubo (se tubo)", "Box portafrutti", "Accessori flottante", "Accessori massetto"],
    righe: [
      // verificato dal file: accessorio flottante 7428544 (DUG RK UAN 5)
      {
        label: "Dim. 4 quadrata – Inox – Uscita laterale – Riv. 20mm",
        forma: "quadrata", finitura: "inox", riv: 20, uscita: "laterale",
        codici: ["⚠7408810", "—", "⚠7407577", "7428544", "⚠7410540"],
        note_righe: ["", "", "MT4 6I / GT I4", "DUG RK UAN 5 (verificato)", "NW 250-3 QK"]
      },
      {
        label: "Dim. 4 quadrata – Inox – Uscita laterale – Riv. 25mm",
        forma: "quadrata", finitura: "inox", riv: 25, uscita: "laterale",
        codici: ["⚠7408812", "—", "⚠7407577", "7428544", "⚠7410540"],
        note_righe: ["", "", "MT4 6I / GT I4", "DUG RK UAN 5", "NW 250-3 QK"]
      },
      {
        label: "Dim. R4 rotonda – Inox – Uscita laterale – Riv. 25mm",
        forma: "rotonda", finitura: "inox", riv: 25, uscita: "laterale",
        codici: ["⚠7408820", "—", "⚠7407577", "⚠N/D", "⚠7410556"],
        note_righe: ["", "", "MT4 6I / GT I4", "NON DISPONIBILE per rotonda", "NW 350-3 RK"]
      },
    ],
    avviso_rotonda_flottante: true,
    altezze: { massetto: "90mm min.", flottante: "90mm min." },
  },

  // ── CASSETTE DISACCOPPIATE 9 / R9 ─────────────────────────────
  DISACC_9: {
    label: "Cassetta disaccoppiata 9 / R9",
    famiglia: "Cassette disaccoppiate",
    forma: "quadrata o rotonda",
    dimensione: "9: 243×243mm  |  R9: Ø 304mm",
    ip_chiuso: "IP40 (lat.) / IP66 (tubo teles.)",
    ip_aperto: "IP20",
    carico: "3 kN",
    rivestimento_max: "20 o 25 mm",
    note: "Senza piedini. Altezza min. 90mm. ⚠ Accessorio flottante NON disponibile per versione R9 rotonda.",
    pavimenti: ["massetto", "flottante"],
    colonne: ["Torretta", "Cop. tubo (se tubo)", "Box portafrutti", "Accessori flottante", "Accessori massetto"],
    righe: [
      // verificato: 7409232
      {
        label: "Dim. 9 quadrata – Inox – Uscita laterale – Riv. 20mm",
        forma: "quadrata", finitura: "inox", riv: 20, uscita: "laterale",
        codici: ["7409232", "—", "⚠7407578", "⚠7428547", "⚠7410540"],
        note_righe: ["verificato", "", "MT9 9I / GT I14", "DUG RK UAN 9", "NW 250-3 QK"]
      },
      {
        label: "Dim. 9 quadrata – Inox – Uscita laterale – Riv. 25mm",
        forma: "quadrata", finitura: "inox", riv: 25, uscita: "laterale",
        codici: ["⚠7409234", "—", "⚠7407578", "⚠7428547", "⚠7410540"],
        note_righe: ["", "", "MT9 9I / GT I14", "DUG RK UAN 9", "NW 250-3 QK"]
      },
      {
        label: "Dim. R9 rotonda – Inox – Uscita laterale – Riv. 25mm",
        forma: "rotonda", finitura: "inox", riv: 25, uscita: "laterale",
        codici: ["⚠7409260", "—", "⚠7407578", "⚠N/D", "⚠7410556"],
        note_righe: ["", "", "MT9 9I / GT I14", "NON DISPONIBILE per rotonda", "NW 350-3 RK"]
      },
    ],
    avviso_rotonda_flottante: true,
    altezze: { massetto: "90mm min.", flottante: "90mm min." },
  },

  // ── CASSETTE PAVIMENTO SEMINATO ────────────────────────────────
  // Dati verificati 2026-03
  // Solo massetto. Inox, rivestibile 25 mm nella levigatura.
  // Scatola massetto dipende dalla dim. (250 o 350) della torretta scelta.
  // Altezza totale = reg. cassetta (73–113 mm) + 12,5 mm fisso + h scatola massetto.
  // Coperchio tubo 7428140 obbligatorio solo con versioni tubo telescopico.
  SEMINATO: {
    label: "Cassetta pav. seminato",
    famiglia: "Seminato",
    forma: "rotonda o quadrata",
    dimensione: "Rotonda: Ø ~250 mm  |  Quadrata: ~250×250 mm",
    ip_chiuso: "IP40 (lat./cieco) / IP66 (tubo teles.)",
    ip_aperto: "IP20",
    carico: "20 kN",
    rivestimento_max: "25 mm (nella levigatura)",
    note: "Solo installazione su MASSETTO. Acciaio inox. Rivestimento 25 mm nella levigatura a filo. Coperchio tubo telescopico (Art. 7428140) obbligatorio con versioni tubo.",
    pavimenti: ["massetto"],
    tipo: "gruppi",

    gruppi: [
      // ── GRUPPO 1: QUADRATA ────────────────────────────────────
      {
        id: "QUADRATA",
        label: "Quadrata",
        sottotitolo: "Scegli la variante di coperchio e la scatola massetto in base all'altezza disponibile",
        righe: [
          {
            label: "TRKN 9 VS 250 — Coperchio cieco – Dim. 250",
            finitura: "inox", uscita: "cieco", dim: "250",
            codice: "7409601",
          },
          {
            label: "TRKN 9 VS 350 — Coperchio cieco – Dim. 350",
            finitura: "inox", uscita: "cieco", dim: "350",
            codice: "7409621",
          },
          {
            label: "TRKSN 9 VS 250 — Uscita cavi laterale – Dim. 250",
            finitura: "inox", uscita: "laterale", dim: "250",
            codice: "7409603",
          },
          {
            label: "TRKSN 9 VS 350 — Uscita cavi laterale – Dim. 350",
            finitura: "inox", uscita: "laterale", dim: "350",
            codice: "7409623",
          },
          {
            label: "TRKFN 9 VS 250 — Tubo telescopico – Dim. 250",
            finitura: "inox", uscita: "tubo", dim: "250",
            codice: "7409605",
          },
          {
            label: "TRKFN 9 VS 350 — Tubo telescopico – Dim. 350",
            finitura: "inox", uscita: "tubo", dim: "350",
            codice: "7409625",
          },
        ],
        accessorio_obbligatorio_per_uscita: {
          tubo: { codice: "7428140", tipo: "TUK2 GV", desc: "Coperchio per tubo telescopico — obbligatorio", qty: 1 },
        },
        box: [
          { codice: "7408698", tipo: "MT45 V0",  desc: "8 Modul45® (richiede ×2 pz art. 7408670)", altezza_min: 85, pavimenti_ok: ["massetto"], nota: "⚠ Completare con 2× art. 7408670" },
          { codice: "7429196", tipo: "GT I14",   desc: "14 dispositivi standard Italia",            altezza_min: 85, pavimenti_ok: ["massetto"], nota: "" },
          { codice: "7407578", tipo: "MT9 9I",   desc: "9 Modul45®",                               altezza_min: 85, pavimenti_ok: ["massetto"], nota: "" },
          { codice: "7407579", tipo: "MT9 12I",  desc: "3 file da 4 Modul45® (12 totali)",                              altezza_min: 85, pavimenti_ok: ["massetto"], nota: "" },
        ],
        accessorio_obbligatorio_per_box: {
          "7408698": { codice: "7408670", tipo: "Acc. MT45 V0", desc: "Accessorio completamento MT45 V0", qty: 2 },
        },
        scatole_massetto: [
          // dim 250
          { codice: "7410060", tipo: "UGD55 250-3 9R",   desc: "h 55–80 mm",     h_min: 55,  h_max: 80,  dim: "250" },
          { codice: "7410068", tipo: "UZD 80125 250-4",  desc: "h 80–125 mm",    h_min: 80,  h_max: 125, dim: "250" },
          { codice: "7410070", tipo: "UZD 120165 250-4M",desc: "h 120–165 mm",   h_min: 120, h_max: 165, dim: "250" },
          { codice: "7410072", tipo: "UZD 160205 250-4", desc: "h 160–205 mm",   h_min: 160, h_max: 205, dim: "250" },
          // dim 350
          { codice: "7410062", tipo: "UGD55 350-3 9R",   desc: "h 55–80 mm",     h_min: 55,  h_max: 80,  dim: "350" },
          { codice: "7410074", tipo: "UZD 80125 350-4",  desc: "h 80–125 mm",    h_min: 80,  h_max: 125, dim: "350" },
          { codice: "7410076", tipo: "UZD 120165 350-4M",desc: "h 120–165 mm",   h_min: 120, h_max: 165, dim: "350" },
          { codice: "7410078", tipo: "UZD 160205 350-4", desc: "h 160–205 mm",   h_min: 160, h_max: 205, dim: "350" },
        ],
        altezze: { massetto: "dipende da scatola scelta (cassetta: 73–113 mm + 12,5 mm fisso + h scatola)" },
      },

      // ── GRUPPO 2: ROTONDA ─────────────────────────────────────
      {
        id: "ROTONDA",
        label: "Rotonda",
        sottotitolo: "Scegli la variante di coperchio e la scatola massetto in base all'altezza disponibile",
        righe: [
          {
            label: "TRKRN 9 VS 250 — Coperchio cieco – Dim. 250",
            finitura: "inox", uscita: "cieco", dim: "250",
            codice: "7409495",
          },
          {
            label: "TRKRN 9 VS 350 — Coperchio cieco – Dim. 350",
            finitura: "inox", uscita: "cieco", dim: "350",
            codice: "7409650",
          },
          {
            label: "TRKRFN 9 VS 250 — Tubo telescopico – Dim. 250",
            finitura: "inox", uscita: "tubo", dim: "250",
            codice: "7409497",
          },
          {
            label: "TRKRFN 9 VS 350 — Tubo telescopico – Dim. 350",
            finitura: "inox", uscita: "tubo", dim: "350",
            codice: "7409651",
          },
        ],
        accessorio_obbligatorio_per_uscita: {
          tubo: { codice: "7428140", tipo: "TUK2 GV", desc: "Coperchio per tubo telescopico — obbligatorio", qty: 1 },
        },
        box: [
          { codice: "7408698", tipo: "MT45 V0",  desc: "8 Modul45® (richiede ×2 pz art. 7408670)", altezza_min: 85, pavimenti_ok: ["massetto"], nota: "⚠ Completare con 2× art. 7408670" },
          { codice: "7429196", tipo: "GT I14",   desc: "14 dispositivi standard Italia",            altezza_min: 85, pavimenti_ok: ["massetto"], nota: "" },
          { codice: "7407578", tipo: "MT9 9I",   desc: "9 Modul45®",                               altezza_min: 85, pavimenti_ok: ["massetto"], nota: "" },
          { codice: "7407579", tipo: "MT9 12I",  desc: "3 file da 4 Modul45® (12 totali)",                              altezza_min: 85, pavimenti_ok: ["massetto"], nota: "" },
        ],
        accessorio_obbligatorio_per_box: {
          "7408698": { codice: "7408670", tipo: "Acc. MT45 V0", desc: "Accessorio completamento MT45 V0", qty: 2 },
        },
        scatole_massetto: [
          // dim 250
          { codice: "7410060", tipo: "UGD55 250-3 9R",   desc: "h 55–80 mm",     h_min: 55,  h_max: 80,  dim: "250" },
          { codice: "7410068", tipo: "UZD 80125 250-4",  desc: "h 80–125 mm",    h_min: 80,  h_max: 125, dim: "250" },
          { codice: "7410070", tipo: "UZD 120165 250-4M",desc: "h 120–165 mm",   h_min: 120, h_max: 165, dim: "250" },
          { codice: "7410072", tipo: "UZD 160205 250-4", desc: "h 160–205 mm",   h_min: 160, h_max: 205, dim: "250" },
          // dim 350
          { codice: "7410062", tipo: "UGD55 350-3 9R",   desc: "h 55–80 mm",     h_min: 55,  h_max: 80,  dim: "350" },
          { codice: "7410074", tipo: "UZD 80125 350-4",  desc: "h 80–125 mm",    h_min: 80,  h_max: 125, dim: "350" },
          { codice: "7410076", tipo: "UZD 120165 350-4M",desc: "h 120–165 mm",   h_min: 120, h_max: 165, dim: "350" },
          { codice: "7410078", tipo: "UZD 160205 350-4", desc: "h 160–205 mm",   h_min: 160, h_max: 205, dim: "350" },
        ],
        altezze: { massetto: "dipende da scatola scelta (cassetta: 73–113 mm + 12,5 mm fisso + h scatola)" },
      },
    ],
  },

  // ── GES R2 ─────────────────────────────────────────────────────
  // Dati verificati (2024-07)
  // Metallo: IP66, carico 20 kN. Plastica: IP40, carico 500 N.
  // Coperchio non rivestibile. Telaio integrato.
  GES_R2: {
    label: "GES R2",
    famiglia: "GES R2",
    forma: "rotonda",
    dimensione: "Ø 140 mm",
    ip_chiuso: "IP66 (metallo) / IP40 (plastica)",
    ip_aperto: "IP20",
    carico: "20 kN (metallo) / 500 N (plastica)",
    rivestimento_max: "Non rivestibile",
    note: "Versioni metallo: IP66, carico 20 kN — finiture Nero, Nichel ossidato, Nichel, Ottonato, Ramato, Cromato. Versioni plastica: IP40, 500 N — Grigio ferro RAL 7011 o Nero grafite RAL 9011.",
    pavimenti: ["massetto", "flottante"],
    tipo: "gruppi",
    gruppi: [
      // ── GRUPPO 1: Uscita laterale — metallo ─────────────────────
      {
        id: "LAT",
        label: "Uscita laterale — metallo (IP66 / 20 kN)",
        sottotitolo: "6 finiture disponibili — Nero, Nichel ox., Nichel, Ottonato, Ramato, Cromato",
        righe: [
          { label: "Nero RAL 9005",      finitura: "nero",    codice: "7408847" },
          { label: "Nichel ossidato",     finitura: "ni-o",    codice: "7408849" },
          { label: "Nichel",             finitura: "nichel",  codice: "7408850" },
          { label: "Ottonato",           finitura: "ottone",  codice: "7408852" },
          { label: "Ramato",             finitura: "rame",    codice: "7408854" },
          { label: "Cromato",            finitura: "cromo",   codice: "7408856" },
        ],
        altezze: { massetto: "85–130 mm", flottante: "85–130 mm" },
      },
      // ── GRUPPO 2: Tubo telescopico — metallo ────────────────────
      {
        id: "TUBO",
        label: "Tubo telescopico — metallo (IP66 / 20 kN)",
        sottotitolo: "6 finiture disponibili — Nero, Nichel ox., Nichel, Ottonato, Ramato, Cromato",
        righe: [
          { label: "Nero RAL 9005",      finitura: "nero",    codice: "7408857" },
          { label: "Nichel ossidato",     finitura: "ni-o",    codice: "7408859" },
          { label: "Nichel",             finitura: "nichel",  codice: "7408860" },
          { label: "Ottonato",           finitura: "ottone",  codice: "7408862" },
          { label: "Ramato",             finitura: "rame",    codice: "7408864" },
          { label: "Cromato",            finitura: "cromo",   codice: "7408866" },
        ],
        altezze: { massetto: "85–130 mm", flottante: "85–130 mm" },
      },
      // ── GRUPPO 3: Cieco con chiave sicurezza — metallo ──────────
      {
        id: "CIECO",
        label: "Cieco con chiave sicurezza ottagonale — metallo (IP66 / 20 kN)",
        sottotitolo: "5 finiture disponibili — Nichel ox., Nichel, Ottonato, Ramato, Cromato",
        righe: [
          { label: "Nichel ossidato",     finitura: "ni-o",    codice: "7408869" },
          { label: "Nichel",             finitura: "nichel",  codice: "7408870" },
          { label: "Ottonato",           finitura: "ottone",  codice: "7408872" },
          { label: "Ramato",             finitura: "rame",    codice: "7408874" },
          { label: "Cromato",            finitura: "cromo",   codice: "7408876" },
        ],
        altezze: { massetto: "85–130 mm", flottante: "85–130 mm" },
      },
      // ── GRUPPO 4: Plastica (IP40 / 500N) ────────────────────────
      {
        id: "PLAST",
        label: "Versione plastica (IP40 / 500 N)",
        sottotitolo: "Grigio ferro RAL 7011 o Nero grafite RAL 9011 — uscita laterale o cieco",
        righe: [
          { label: "Grigio ferro RAL 7011 – Uscita laterale", finitura: "grigio", uscita: "laterale", codice: "7405082" },
          { label: "Nero grafite RAL 9011 – Uscita laterale", finitura: "nero",   uscita: "laterale", codice: "7408084" },
          { label: "Grigio ferro RAL 7011 – Cieco",           finitura: "grigio", uscita: "cieco",    codice: "7405086" },
          { label: "Nero grafite RAL 9011 – Cieco",           finitura: "nero",   uscita: "cieco",    codice: "7405088" },
        ],
        altezze: { massetto: "85–130 mm", flottante: "85–130 mm" },
      },
    ],
  },
  // ── CASSETTE TELAIO ────────────────────────────────────────────
  // Solo massetto. Coperchio 288×288mm. Codici verificati 2026-05
  CASS_TEL: {
    label: "Cassette telaio",
    famiglia: "Cassette telaio",
    forma: "quadrata",
    dimensione: "288×288mm (coperchio)",
    ip_laterale: "IP40",
    ip_tubo: "IP44",
    ip_cieco: "IP44",
    carico: "⚠ da verificare",
    rivestimento_max: "fino a 28mm",
    note: "Solo pavimento massetto. Da completare con scatola da massetto. " +
          "Altezza totale = altezza scatola massetto + spessore rivestimento cassetta. " +
          "Uscita laterale: integrare con Art. 7407995 (uscita cavi inox). " +
          "Tubo telescopico: integrare con Art. 7428140 (coperchio TUK2 GV). " +
          "Coperchio cieco: solo pozzetto di ispezione, nessun box portafrutti.",
    pavimenti: ["massetto"],

    scatole_massetto: [
      { codice: "7410060", tipo: "UGD55 250-3 9R",   desc: "H 55–80mm",    h_min: 55,  h_max: 80  },
      { codice: "7410068", tipo: "UZD 80125 250-4",  desc: "H 80–125mm",   h_min: 80,  h_max: 125 },
      { codice: "7410070", tipo: "UZD 120165 250-4", desc: "H 120–165mm",  h_min: 120, h_max: 165 },
      { codice: "7410072", tipo: "UZD 160205 250-4", desc: "H 160–205mm",  h_min: 160, h_max: 205 },
    ],

    // Box portafrutti: da completare (in attesa di specifica OBO)
    box: [],
    box_note: "Da definire — in attesa di specifica compatibilità dispositivi.",

    colonne: ["Torretta", "Accessorio uscita", "Scatola massetto", "Box portafrutti"],
    righe: [
      // ── Inox – Uscita cavi laterale (IP40) ──────────────────────
      {
        label: "Inox – Uscita laterale (RKS 2V2) – Riv. fino a 13mm",
        uscita: "laterale", riv_max: 13,
        codici: ["7406550", "7407995", "→ scegli", "⚠ da definire"],
        note_righe: ["RKS 2V2 15", "Uscita cavi inox (obbl.)", "", ""]
      },
      {
        label: "Inox – Uscita laterale (RKS 2V2) – Riv. fino a 18mm",
        uscita: "laterale", riv_max: 18,
        codici: ["7406554", "7407995", "→ scegli", "⚠ da definire"],
        note_righe: ["RKS 2V2 20", "Uscita cavi inox (obbl.)", "", ""]
      },
      {
        label: "Inox – Uscita laterale (RKS 2V2) – Riv. fino a 23mm",
        uscita: "laterale", riv_max: 23,
        codici: ["7406558", "7407995", "→ scegli", "⚠ da definire"],
        note_righe: ["RKS 2V2 25", "Uscita cavi inox (obbl.)", "", ""]
      },
      {
        label: "Inox – Uscita laterale (RKS 2V2) – Riv. fino a 28mm",
        uscita: "laterale", riv_max: 28,
        codici: ["7406560", "7407995", "→ scegli", "⚠ da definire"],
        note_righe: ["RKS 2V2 30", "Uscita cavi inox (obbl.)", "", ""]
      },
      // ── Inox – Uscita tubo telescopico (IP44) ───────────────────
      {
        label: "Inox – Tubo telescopico (RKF3 V2) – Riv. fino a 8mm",
        uscita: "tubo", riv_max: 8,
        codici: ["7409402", "7428140", "→ scegli", "⚠ da definire"],
        note_righe: ["RKF3 V2 10", "TUK2 GV (obbl.)", "", ""]
      },
      {
        label: "Inox – Tubo telescopico (RKF3 V2) – Riv. fino a 13mm",
        uscita: "tubo", riv_max: 13,
        codici: ["7409404", "7428140", "→ scegli", "⚠ da definire"],
        note_righe: ["RKF3 V2 15", "TUK2 GV (obbl.)", "", ""]
      },
      {
        label: "Inox – Tubo telescopico (RKF3 V2) – Riv. fino a 18mm",
        uscita: "tubo", riv_max: 18,
        codici: ["7409406", "7428140", "→ scegli", "⚠ da definire"],
        note_righe: ["RKF3 V2 20", "TUK2 GV (obbl.)", "", ""]
      },
      {
        label: "Inox – Tubo telescopico (RKF3 V2) – Riv. fino a 23mm",
        uscita: "tubo", riv_max: 23,
        codici: ["7409408", "7428140", "→ scegli", "⚠ da definire"],
        note_righe: ["RKF3 V2 25", "TUK2 GV (obbl.)", "", ""]
      },
      {
        label: "Inox – Tubo telescopico (RKF3 V2) – Riv. fino a 28mm",
        uscita: "tubo", riv_max: 28,
        codici: ["7409410", "7428140", "→ scegli", "⚠ da definire"],
        note_righe: ["RKF3 V2 30", "TUK2 GV (obbl.)", "", ""]
      },
      // ── Inox – Coperchio cieco (IP44) — solo pozzetto ispezione ─
      {
        label: "Inox – Coperchio cieco (RK V2) – Riv. fino a 8mm",
        uscita: "cieco", riv_max: 8,
        codici: ["7406000", "—", "→ scegli", "—"],
        note_righe: ["RK V2 10", "Solo ispezione", "", "Nessun box"]
      },
      {
        label: "Inox – Coperchio cieco (RK V2) – Riv. fino a 13mm",
        uscita: "cieco", riv_max: 13,
        codici: ["7406004", "—", "→ scegli", "—"],
        note_righe: ["RK V2 15", "Solo ispezione", "", "Nessun box"]
      },
      {
        label: "Inox – Coperchio cieco (RK V2) – Riv. fino a 18mm",
        uscita: "cieco", riv_max: 18,
        codici: ["7406008", "—", "→ scegli", "—"],
        note_righe: ["RK V2 20", "Solo ispezione", "", "Nessun box"]
      },
      {
        label: "Inox – Coperchio cieco (RK V2) – Riv. fino a 23mm",
        uscita: "cieco", riv_max: 23,
        codici: ["7406012", "—", "→ scegli", "—"],
        note_righe: ["RK V2 25", "Solo ispezione", "", "Nessun box"]
      },
      {
        label: "Inox – Coperchio cieco (RK V2) – Riv. fino a 28mm",
        uscita: "cieco", riv_max: 28,
        codici: ["7406016", "—", "→ scegli", "—"],
        note_righe: ["RK V2 30", "Solo ispezione", "", "Nessun box"]
      },
    ],
  },
};
Object.keys(DATI_TABELLA).forEach(k => { DB[k] = DATI_TABELLA[k]; });
// righe della tabella segnate «Da non proporre»: restano nei dati (non si cancella nulla) ma l'app non le mostra
/** accessori obbligatori legati a una scatola da massetto: codice della scatola → accessorio */
const CON_SCATOLA = { "7410026": { codice: "7400467", tipo: "Coperchio di montaggio 250 per torretta dimensione 9", qty: 1 } };
const escluso = (x) => x && /^s[iì]/i.test(String(x.escluso || "").trim());
Object.values(DB).forEach(s => { [s, ...(s.gruppi || [])].forEach(o => { if (Array.isArray(o.box)) o.box = o.box.filter(b => !escluso(b)); }); });

// Frutti: Modul45 oppure standard Italia. Una volta scelto (nella guida o nel passo 3) si vedono solo i box di quel tipo.
const FruttiCtx = createContext(["", () => {}]);
function tipoFrutti(b) {
  const t = `${b?.tipo || ""} ${b?.desc || ""}`;
  if (/modul ?45/i.test(t)) return "modul45";
  if (BOX_ITA.has(b?.tipo) || /ital/i.test(t)) return "ita";
  return "";
}
const okFrutti = (b, f) => !f || !tipoFrutti(b) || tipoFrutti(b) === f;
function SceltaFrutti({ box }) {
  const [f, setF] = useContext(FruttiCtx);
  const tipi = new Set((box || []).map(tipoFrutti).filter(Boolean));
  if (tipi.size < 2) return null;
  return (
    <div className="ufs-frutti" role="group" aria-label="Sistema dei frutti">
      <span>Frutti:</span>
      {[["modul45", "Modul45®"], ["ita", "Standard Italia"], ["", "Tutti"]].map(([k, t]) => <button type="button" key={k || "tutti"} aria-pressed={f === k} onClick={() => setF(k)}>{t}</button>)}
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────
// CONFIGURAZIONE UI
// ─────────────────────────────────────────────────────────────────

const FAMIGLIE = [
  {
    id: "GES", label: "Torrette GES", colore: "#F39B00",
    sistemi: ["GES4","GES9"],
    icona: "quadrata",
    descrizione: "Il grande classico delle installazioni sottopavimento: torrette quadrate per uffici e ambienti professionali. Installabili su massetto o flottante, in plastica o metallo. Compatibili con Modul45® e standard Italia. Ideale per uffici, aree commerciali e showroom.",
    tag: ["Uffici","Plastica","Massetto/Flottante"],
  },
  // GRAF 9 separata dalle GES (Marco 04/12/2026): famiglia tutta sua
  {
    id: "GRAF", label: "Torrette tonde GRAF 9", colore: "#8D5524",
    sistemi: ["GRAF9"],
    icona: "rotonda",
    descrizione: "Torretta rotonda Ø 325 mm per il massetto: uscita dei cavi a tubo telescopico, IP45, carico 5 kN. Coperchio non rivestibile in plastica (grigio ferro o nero grafite) oppure in inox rivestibile fino a 4 mm (BA3). Scatola DUG 350-3 R9 sempre necessaria.",
    tag: ["Rotonda Ø 325 mm","Tubo telescopico","5 kN","Solo massetto"],
  },
  {
    id: "UDHOME", label: "UDHOME (All-in-one)", colore: "#1A6EA0",
    sistemi: ["UDHOME_ONE","UDHOME2","UDHOME4","UDHOME9"],
    icona: "ufficio",
    descrizione: "La torretta all-in-one per ambienti residenziali, hotel e uffici di rappresentanza. Scatola da incasso integrata con le stesse dimensioni del coperchio. Finiture in inox satinato o ottone massiccio. Coperchio rivestibile (4/9) o prefinito (ONE/2). Spazzola reversibile IP40.",
    tag: ["All-in-one","Inox/Ottone","Hotel","Residenziale","Filo pavimento"],
  },
  {
    id: "Cassette livellabili", label: "Cassette livellabili", colore: "#2E7D32",
    sistemi: ["CASS_LIV_4","CASS_LIV_9"],
    icona: "livella",
    descrizione: "Cassette con piedini di regolazione per una perfetta integrazione in pavimentazioni di pregio: marmo, cotto, legno, seminato alla veneziana. Altezza min. 105 mm. IP66 con tubo telescopico. Versione heavy-duty fino a 20 kN (2.000 kg) per showroom, stazioni e aeroporti.",
    tag: ["Con piedini","Lavaggio secco/umido","Carichi pesanti","Pavimenti di pregio","Massetto","Filo pavimento"],
  },
  {
    id: "Cassette telaio", label: "Cassette telaio", colore: "#00695C",
    sistemi: ["CASS_TEL"],
    icona: "telaio",
    descrizione: "Cassette a telaio inox per pavimento massetto. Coperchio 288×288mm rivestibile. " +
                 "Disponibili con uscita cavi laterale (IP40), tubo telescopico (IP44) o coperchio cieco (IP44 — solo ispezione). " +
                 "Da abbinare a scatola da massetto con range di altezza da 55 a 205mm.",
    tag: ["Inox","Solo massetto","Rivestibile","Ispezione","IP40/IP44"],
  },
  {
    id: "Cassette disaccoppiate", label: "Cassette disaccoppiate", colore: "#6A1EA0",
    sistemi: ["DISACC_4","DISACC_9"],
    icona: "disaccoppiata",
    descrizione: "Variante senza piedini: il telaio superiore è separato dalla scatola da incasso, con regolazione possibile a pavimento finito. Altezza min. 90 mm, ideale quando l'altezza struttura è ridotta. Solo quadrata e solo per pavimento flottante, con coperchio di montaggio DUG obbligatorio; per il massetto si usa la cassetta livellabile.",
    tag: ["Senza piedini","Solo flottante","Filo pavimento","Inox o ottone"],
  },
  {
    id: "Seminato", label: "Cassette pav. seminato", colore: "#9C2A2A",
    sistemi: ["SEMINATO"],
    icona: "seminato",
    descrizione: "Cassetta dedicata al pavimento seminato levigato alla veneziana. Solo massetto. Range di altezza 126–442 mm con recesso di 25 mm per la levigatura a filo. Versioni con uscita laterale, tubo telescopico o coperchio cieco.",
    tag: ["Massetto","Riv. 25 mm","Levigato","Filo pavimento"],
  },
  {
    id: "GES R2", label: "Torrette tonde GES R2", colore: "#006060",
    sistemi: ["GES_R2"],
    icona: "rotonda",
    descrizione: "Torretta rotonda compatta Ø 140 mm: aspetto discreto, capacità di carico elevatissima e design ricercato. Metallo: IP66, 20 kN, 6 finiture pregiate (cromo, nichel, ottone, rame, nero, nichel ossidato). Plastica: IP40, 500 N. Ideale per showroom, supermercati e spazi comuni.",
    tag: ["Rotonda Ø 140 mm","IP66","2 tonnellate","6 finiture metallo"],
  },
];

function getColore(key) {
  for (const f of FAMIGLIE) if (f.sistemi.includes(key)) return f.colore;
  return "#282a31";
}
function getFamiglia(key) {
  for (const f of FAMIGLIE) if (f.sistemi.includes(key)) return f;
  return null;
}

function isBadge(codice) { return codice && codice.startsWith("⚠"); }
function cleanCode(codice) { return codice ? codice.replace(/^⚠/, "") : "—"; }

// ─────────────────────────────────────────────────────────────────
// PANNELLO DEV — stato sviluppo (solo per uso interno)
// ─────────────────────────────────────────────────────────────────

const DEV_STATO = {
  GES4:       { ok: true,  note: "Dati verificati 2024-07" },
  GES9:       { ok: true,  note: "Dati verificati 2024-07" },
  GRAF9:      { ok: true,  note: "Dati verificati 2024-07" },
  UDHOME_ONE: { ok: true,  note: "Dati verificati 2024-07" },
  UDHOME2:    { ok: true,  note: "Dati verificati 2024-07" },
  UDHOME4:    { ok: true,  note: "Dati verificati 2024-07" },
  UDHOME9:    { ok: true,  note: "Dati verificati 2024-07" },
  GES_R2:     { ok: true,  note: "Dati verificati 2024-07" },
  CASS_LIV_4: { ok: true,  note: "✓ Codici verificati 2026-05 — accessori massetto confermati, DUG RK rimosso" },
  CASS_LIV_9: { ok: true,  note: "✓ Codici verificati 2026-05 — accessori massetto confermati, DUG RK rimosso" },
  CASS_TEL:   { ok: false, note: "⚠ Box portafrutti da definire — torrette verificate 2026-05" },
  DISACC_4:   { ok: true,  note: "✓ Codici indicati da Marco 2026-12 e controllati su obo.it — solo quadrata, solo flottante" },
  DISACC_9:   { ok: true,  note: "✓ Codici indicati da Marco 2026-12 e controllati su obo.it — solo quadrata, solo flottante" },
  SEMINATO:   { ok: true,  note: "Dati verificati 2026-03" },
};

function DevLegenda({ righe, sistemaKey }) {
  const [aperto, setAperto] = useState(false);
  const stato = DEV_STATO[sistemaKey] || { ok: false, note: "Sistema non mappato" };

  // Conta codici verificati vs da verificare nella configurazione corrente
  const tuttiCodici = (righe || []).map(r => r.codice).filter(Boolean);
  const daVerif = tuttiCodici.filter(c => c.startsWith("⚠")).length;
  const verificati = tuttiCodici.filter(c => !c.startsWith("⚠") && c !== "—").length;

  return (
    <div style={{ marginTop: 20, border: "1px solid #2a2a2a", borderRadius: 3, fontSize: 11, fontFamily: "monospace" }}>
      {/* Intestazione cliccabile */}
      <div
        onClick={() => setAperto(v => !v)}
        style={{ background: "#282a31", color: "#7694a4", padding: "7px 14px", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", userSelect: "none" }}
      >
        <span style={{ letterSpacing: 1.5, textTransform: "uppercase", fontSize: 10 }}>
          🛠 Dev — Stato sistema{" "}
          <span style={{ color: stato.ok ? "#66BB6A" : "#FFCA28", fontWeight: 700 }}>
            {stato.ok ? "✓ COMPLETO" : "⚠ INCOMPLETO"}
          </span>
          {" "}·{" "}
          <span style={{ color: "#66BB6A" }}>{verificati} verificati</span>
          {daVerif > 0 && <span style={{ color: "#FFCA28" }}> · {daVerif} da verificare</span>}
        </span>
        <span style={{ color: "#888" }}>{aperto ? "▲" : "▼"}</span>
      </div>

      {aperto && (
        <div style={{ background: "#282a31", padding: "10px 14px", color: "#7694a4", lineHeight: 2 }}>
          {/* Nota sistema */}
          <div style={{ marginBottom: 8, color: stato.ok ? "#66BB6A" : "#FFCA28" }}>
            {stato.note}
          </div>

          {/* Legenda pill */}
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap", borderTop: "1px solid #222", paddingTop: 8 }}>
            <span>
              <span style={{ background: "#1B3A20", border: "1px solid #2E7D32", padding: "1px 7px", borderRadius: 3, color: "#81C784" }}>1234567</span>
              {" "}= codice verificato sul listino
            </span>
            <span>
              <span style={{ background: "#3A2A00", border: "1px solid #FFCA28", padding: "1px 7px", borderRadius: 3, color: "#FFD54F" }}>⚠ 1234567</span>
              {" "}= da verificare sul listino
            </span>
            <span>
              <span style={{ background: "#444", border: "1px solid #555", padding: "1px 7px", borderRadius: 3, color: "#aaa" }}>—</span>
              {" "}= voce senza codice (incluso nel sistema)
            </span>
          </div>

          {/* Stato tutti i sistemi */}
          <div style={{ borderTop: "1px solid #222", paddingTop: 8, marginTop: 8 }}>
            <div style={{ color: "#888", marginBottom: 6, letterSpacing: 1, textTransform: "uppercase", fontSize: 10 }}>Avanzamento globale</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {Object.entries(DEV_STATO).map(([key, s]) => (
                <span key={key} style={{
                  background: key === sistemaKey ? (s.ok ? "#1B3A20" : "#3A2800") : "#282a31",
                  border: `1px solid ${key === sistemaKey ? (s.ok ? "#2E7D32" : "#FFCA28") : "#41525d"}`,
                  color: s.ok ? "#66BB6A" : "#FFCA28",
                  padding: "2px 9px", borderRadius: 3,
                  fontWeight: key === sistemaKey ? 700 : 400,
                }}>
                  {s.ok ? "✓" : "⚠"} {key}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}



function Badge({ children, variant = "ok" }) {
  const styles = {
    ok:      { bg: "#E6F4EA", color: "#1B5E20", border: "#81C784" },
    warn:    { bg: "#FFF8E1", color: "#7A4F00", border: "#FFD54F" },
    neutral: { bg: "#e8e8e8", color: "#444",    border: "#CCC" },
    red:     { bg: "#FFEBEE", color: "#8B0000", border: "#EF9A9A" },
  };
  const s = styles[variant] || styles.neutral;
  return (
    <span style={{
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 3, padding: "1px 6px", fontSize: 11, fontWeight: 600,
      letterSpacing: 0.3, whiteSpace: "nowrap"
    }}>{children}</span>
  );
}

// codice articolo: etichetta moderna «Art. 7408847»; tocca per copiarlo, icona per la scheda tecnica
function CodicePill({ codice, piccolo }) {
  const [copiato, setCopiato] = useState(false);
  if (!codice || codice === "—") return <span className="cod-vuoto">—</span>;
  const isWarn = isBadge(codice), clean = cleanCode(codice), isNA = clean === "N/D", dsUrl = paginaObo(clean);
  const copia = (e) => {
    e.stopPropagation(); if (isNA) return;
    const fatto = () => { setCopiato(true); setTimeout(() => setCopiato(false), 1400); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(clean).then(fatto).catch(() => {});
  };
  return (
    <span className={"cod" + (piccolo ? " piccolo" : "")}>
      <span role="button" tabIndex={0} className={"cod-chip" + (isNA ? " na" : isWarn ? " warn" : "")} onClick={copia} onKeyDown={e => (e.key === "Enter" || e.key === " ") && copia(e)}
        title={isNA ? "Codice non disponibile" : (isWarn ? "Da verificare sul listino OBO prima di ordinare · " : "") + "Tocca per copiare il codice"}>
        {isWarn && <Icona nome="avviso" size={12} />}
        <small>Art.</small><b>{copiato ? "Copiato" : clean}</b>
        {!isNA && <Icona nome={copiato ? "ok" : "copia"} size={12} />}
      </span>
      {dsUrl && <a className="cod-ds" href={dsUrl} target="_blank" rel="noreferrer" title="Pagina del prodotto su obo.it: scheda tecnica, disegni e BIM" onClick={e => e.stopPropagation()}><Icona nome="documento" size={14} /></a>}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────
// STEP COMPONENTS
// ─────────────────────────────────────────────────────────────────

function StepFamiglia({ onSelect }) {
  const [hover, setHover] = useState(null);
  const { isMobile, isTablet } = useM();
  return (
    <div>
      <div style={{ marginBottom: isMobile ? 20 : 32 }}>
        <div style={{ fontSize: 11, color: "#F39B00", fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", marginBottom: 6 }}>Step 1 di 3</div>
        <h2 style={{ fontSize: isMobile ? 20 : 28, fontWeight: 900, color: "#282a31", margin: "0 0 6px", letterSpacing: -0.5 }}>Quale sistema stai cercando?</h2>
        {!isMobile && <p style={{ color: "#555", fontSize: 14, margin: 0, maxWidth: 520 }}>Seleziona la famiglia di prodotti. Ogni categoria è pensata per un tipo di installazione e ambiente specifico.</p>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2,1fr)" : "repeat(auto-fill,minmax(300px,1fr))", gap: isMobile ? 10 : 16 }}>
        {FAMIGLIE.map(f => (
          <button key={f.id} onClick={() => onSelect(f.id)}
            onMouseEnter={() => setHover(f.id)}
            onMouseLeave={() => setHover(null)}
            style={{
              background: "#fff", border: `1px solid ${hover === f.id ? f.colore : "#c5d9de"}`,
              borderTop: `3px solid ${f.colore}`, padding: 0, textAlign: "left", cursor: "pointer",
              transition: "all 0.15s", borderRadius: 3,
              boxShadow: hover === f.id ? `0 6px 24px ${f.colore}22` : "0 1px 4px rgba(0,0,0,0.06)",
              display: "flex", flexDirection: isMobile ? "row" : "column", alignItems: isMobile ? "center" : "stretch",
            }}>
            {/* Foto di come rimane installata (dalla brochure OBO "Soluzioni di design") */}
            {FAMIGLIA_FOTO[f.id] ? (
              <div style={{ height: isMobile ? 84 : 150, width: isMobile ? 112 : "auto", flexShrink: 0, overflow: "hidden", borderRadius: isMobile ? "0 0 0 3px" : 0, background: "#e9eef0" }}>
                <img loading="lazy" src={FAMIGLIA_FOTO[f.id].scheda} alt={"Come rimane installata: " + f.label} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} onError={e => { e.target.parentElement.style.display="none"; }} />
              </div>
            ) : (!isMobile && FAMIGLIA_IMG[f.id] && (
              <div style={{ height: 80, overflow: "hidden", borderRadius: "3px 3px 0 0", background: "#f5f5f5", display: "flex", alignItems: "center", justifyContent: "center", borderBottom: "1px solid #f0f0f0" }}>
                <img referrerPolicy="no-referrer" loading="lazy" src={FAMIGLIA_IMG[f.id]} alt={f.label} style={{ maxHeight: 70, maxWidth: "100%", objectFit: "contain", padding: 6 }} onError={e => { e.target.parentElement.style.display="none"; }} />
              </div>
            ))}
            {/* Icona + titolo */}
            <div style={{ padding: isMobile ? "12px 14px" : "14px 18px 10px", display: "flex", alignItems: "center", gap: 10, flex: isMobile ? 1 : undefined }}>
              <div style={{ width: isMobile ? 32 : 38, height: isMobile ? 32 : 38, borderRadius: "50%", background: `${f.colore}15`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: isMobile ? 16 : 20, flexShrink: 0 }}>
                <Icona nome={f.icona} size={isMobile ? 18 : 21} colore={f.colore} />
              </div>
              <div>
                <div style={{ fontSize: isMobile ? 13 : 15, fontWeight: 800, color: "#282a31" }}>{f.label}</div>
                <div style={{ fontSize: 10, color: "#888", marginTop: 1 }}>{f.sistemi.length} modell{f.sistemi.length > 1 ? "i" : "o"}</div>
              </div>
            </div>
            {/* Descrizione e tag — nascosti su mobile */}
            {!isMobile && <>
              <div style={{ padding: "0 18px 12px", fontSize: 12, color: "#555", lineHeight: 1.6, borderBottom: "1px solid #f0f0f0" }}>{f.descrizione}</div>
              <Caratteristiche chiavi={f.sistemi} stile={{ padding: "10px 18px 12px" }} />
            </>}
            {/* Arrow su mobile */}
            {isMobile && <span style={{ fontSize: 18, color: f.colore, paddingRight: 14 }}>›</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

// Descrizioni brevi per ciascun modello nel configuratore step 2
const SISTEMA_DESC = {
  GES4:
    "Torretta quadrata 217×217 mm, soluzione classica per uffici e ambienti professionali. " +
    "Installabile su massetto o pavimento flottante a partire da 55 mm. " +
    "Disponibile in plastica (carico 2 kN) o metallo (carico 3 kN). Rivestimento fino a 10 mm con moquette, linoleum o gres. " +
    "Adatta a lavaggio a secco; testata per non degradare l'isolamento acustico del solaio.",
  GES9:
    "Torretta quadrata grande 264×264 mm per massima capacità dispositivi: fino a 12 Modul45® o 14 prese standard Italia. " +
    "Installabile su massetto o flottante. Disponibile con box GTI 14I pre-montato, versione System55 (altezza min. 55 mm) o vuota. " +
    "In plastica (carico 2 kN) o metallo (carico 3 kN). Rivestimento fino a 10 mm. Adatta a lavaggio a secco.",
  GRAF9:
    "Torretta rotonda Ø 325 mm in alluminio pressofuso, ideale per showroom auto e aree commerciali ad alto traffico. " +
    "Solo massetto. Carico 5 kN. Versione con coperchio rivestibile (BA3) idonea alla pulizia a umido, anche a macchina (IP65): " +
    "il tubo telescopico sporge di 10 mm garantendo tenuta ai liquidi anche con spina inserita. " +
    "Stesso equipaggiamento dispositivi della GES9.",
  UDHOME_ONE:
    "Torretta all-in-one compatta 140×140 mm, la più sottile della gamma UDHOME: altezza min. 75 mm. " +
    "1 Modul45® + 1 presa dati preinstallati con separatore linee energia/dati già incluso. " +
    "Coperchio prefinito in inox satinato o ottone. Nuova uscita cavi con spazzola reversibile 180° che ripristina IP40 a torretta chiusa. " +
    "Carico fino a 15 kN. Lavaggio a secco. Adatta a residenziale, hotel e uffici di rappresentanza.",
  UDHOME2:
    "Torretta all-in-one 140×140 mm con 2 Modul45® preinstallati e separatore linee incluso. Altezza min. 95 mm. " +
    "Coperchio prefinito in inox satinato o ottone. Versione con tubo telescopico idonea alla pulizia a umido (IP65). " +
    "Telaio dati opzionale installabile frontalmente per aggiungere 2 prese keystone. " +
    "Carico fino a 15 kN. Adatta a uffici, hotel e ambienti con esigenze di tenuta ai liquidi.",
  UDHOME4:
    "Torretta all-in-one 199×199 mm con coperchio rivestibile (recesso 15 mm) per gres, laminato o resina. Altezza min. 95 mm. " +
    "Versioni con box pre-montato ITA (4 prese) o Modul45® (6 moduli), oppure versione vuota con box a scelta. " +
    "Regolazione in altezza integrata +30 mm; ulteriori 60 mm con accessorio HE60. " +
    "Carico fino a 3 kN. Lavaggio a secco. Ideale per uffici e aree commerciali con pavimentazioni di pregio.",
  UDHOME9:
    "Torretta all-in-one 243×243 mm, la più capiente della gamma: fino a 14 prese standard Italia o 12 Modul45®. " +
    "Coperchio rivestibile (recesso 15 mm) per integrazione totale con il pavimento. Altezza min. 95 mm. " +
    "Disponibile con box pre-montato o versione vuota con box a scelta (incluso MT45 v0 fino a 24 moduli ITA). " +
    "Regolazione integrata +30 mm, espandibile +60 mm con accessorio HE60. " +
    "Carico fino a 3 kN. Lavaggio a secco. Adatta a open space, sale riunioni e aree con elevata richiesta di connessioni.",
  CASS_LIV_4:
    "Cassetta livellabile 6 Modul45® con piedini di regolazione: altezza min. 105 mm (cieco: 100 mm). " +
    "Disponibile quadrata 199×199 mm o rotonda Ø 214 mm, con finiture raffinate per marmo, cotto e pietra naturale. " +
    "Versione heavy-duty testata fino a 20 kN (2.000 kg), ideale per showroom, stazioni e aeroporti. " +
    "IP66 con coperchio tubo telescopico: idonea al lavaggio bagnato meccanizzato. " +
    "Testata per non degradare l'isolamento acustico del solaio.",
  CASS_LIV_9:
    "Cassetta livellabile 12 Modul45® con piedini di regolazione: altezza min. 105 mm (cieco: 100 mm). " +
    "Disponibile quadrata 243×243 mm o rotonda Ø 304 mm. " +
    "Versione heavy-duty testata fino a 20 kN (2.000 kg). " +
    "IP66 con coperchio tubo telescopico: idonea al lavaggio bagnato meccanizzato. " +
    "Perfetta per ambienti di pregio con pavimentazioni in pietra, marmo o ceramica.",
  DISACC_4:
    "Cassetta disaccoppiata 6 Modul45®: priva di piedini, il telaio superiore è separato dalla scatola da incasso. " +
    "Altezza min. 90 mm. La regolazione avviene a pavimento finito, riducendo l'altezza di installazione necessaria. " +
    "Quadrata 199×199 mm, in inox o ottone, per pavimento flottante: il coperchio di montaggio DUG è obbligatorio. " +
    "Non è adatta al massetto: lì si usa la cassetta livellabile. Carico 3 kN.",
  DISACC_9:
    "Cassetta disaccoppiata 12 Modul45®: priva di piedini, il telaio superiore è separato dalla scatola da incasso. " +
    "Altezza min. 90 mm. La regolazione avviene a pavimento finito. " +
    "Quadrata 243×243 mm, in inox o ottone, per pavimento flottante: il coperchio di montaggio DUG è obbligatorio. " +
    "Non è adatta al massetto: lì si usa la cassetta livellabile. Carico 3 kN.",
  SEMINATO:
    "Cassetta specifica per pavimento seminato levigato alla veneziana. Solo massetto. " +
    "Range di altezza 126–442 mm, con recesso di 25 mm per la levigatura. " +
    "Versioni con uscita laterale, tubo telescopico o coperchio cieco. " +
    "La struttura consente la levigatura del massetto fino a filo coperchio senza danni al sistema.",
  GES_R2:
    "Torretta rotonda compatta Ø 140 mm: la soluzione ideale dove servono aspetto discreto, elevata capacità di carico e versatilità. " +
    "Versione metallo: IP66 a coperchio chiuso, carico fino a 20 kN (2.000 kg), 6 finiture pregiate (cromo, nichel, ottone, rame, nero, nichel ossidato). " +
    "Versione plastica: IP40, carico 500 N, finitura grigio ferro o nero grafite. " +
    "Box pre-montato MT R2 1-1 per 2 Modul45®. Altezza min. 85 mm. Idonea alla pulizia a umido, anche a macchina. " +
    "Ideale per showroom auto, aree commerciali, supermercati e spazi comuni ad alta frequentazione.",
  CASS_TEL:
    "Cassetta a telaio inox per pavimento massetto: coperchio quadrato 288×288mm rivestibile con marmo, ceramica, parquet o qualsiasi finitura fino a 28mm. " +
    "Tre configurazioni: uscita cavi laterale (IP40, con Art. 7407995), tubo telescopico (IP44, con TUK2 GV) o coperchio cieco (IP44 — esclusivamente come pozzetto di ispezione). " +
    "Da abbinare obbligatoriamente a una scatola da massetto (UGD/UZD): altezza totale sistema = scatola + spessore rivestimento cassetta, " +
    "con range complessivo da 65mm (UGD55 + riv. 10mm) fino a oltre 230mm (UZD160205 + riv. 30mm). " +
    "Box portafrutti: disponibile per uscita laterale e tubo telescopico (in definizione).",
};

// URL immagini prodotto da obo.it — grafici prodotto ufficiali
// foto prodotto di obo.it (stesso indirizzo usato da Prodotti OBO e Zavorra WRR)
const OBO_IMG = (codice) => `https://www.obo.it/out/pictures/generated/product/1/794_794_75/${codice}_PG1.jpg`;

const SISTEMA_IMG = {
  GES4:       OBO_IMG("7405196"),   // GES4 (modulo apparecchi: la torretta non ha foto su obo.it)
  GES9:       OBO_IMG("7405077"),   // GES9-3B plastica grigio ferro (richiesta ufficio 04/12/2026: non la versione in metallo)
  GRAF9:      OBO_IMG("7405746"),   // GRAF9
  UDHOME_ONE: OBO_IMG("7368280"),   // UDHOME-ONE GV inox
  UDHOME2:    OBO_IMG("7368340"),   // UDHOME2 GV15 inox
  UDHOME4:    OBO_IMG("7427232"),   // UDHOME4 2V inox
  UDHOME9:    OBO_IMG("7427324"),   // UDHOME9 2V inox
  CASS_LIV_4: OBO_IMG("7408960"),   // cassetta livellabile 4
  CASS_LIV_9: OBO_IMG("7408976"),   // cassetta livellabile 9
  DISACC_4:   OBO_IMG("7409228"),   // disaccoppiata (RKSNUZD3 inox)
  DISACC_9:   OBO_IMG("7409238"),   // disaccoppiata 9 (RKSNUZD3 inox)
  SEMINATO:   OBO_IMG("7409601"),   // seminato quadrata
  GES_R2:     OBO_IMG("7408847"),   // GES R2 Nero (uscita laterale)
  CASS_TEL:   OBO_IMG("7406550"),   // RKS 2V2 15 — cassetta telaio uscita laterale
};

const FAMIGLIA_IMG = {
  "GES":                  OBO_IMG("7405077"),
  "GRAF":                 OBO_IMG("7405746"),
  "UDHOME":               OBO_IMG("7368340"),
  "Cassette livellabili": OBO_IMG("7408960"),
  "Cassette disaccoppiate": OBO_IMG("7409232"),
  "Seminato":             OBO_IMG("7409601"),
  "GES R2":               OBO_IMG("7408847"),
  "Cassette telaio":      OBO_IMG("7406550"),
};

// ─────────────────────────────────────────────────────────────────
// DATASHEET — mappa codice articolo → URL PDF OBO
// Pattern: https://www.obo.it/datasheet/?file=SLUG-CODICE-it_IT.pdf
// ─────────────────────────────────────────────────────────────────
const DS_BASE = "https://www.obo.it/datasheet/?file=";
// pagina del prodotto su obo.it (scheda tecnica, disegni, BIM), dal catalogo prodotti.json: i vecchi link ai PDF non funzionano più
const paginaObo = (cod) => (PAGINE_OBO[cod] ? "https://www.obo.it" + PAGINE_OBO[cod] : null);
const DATASHEET = {
  // ── UDHOME-ONE ──────────────────────────────────────────────────
  "7368282": DS_BASE + "UDHOME-ONE_GV15-7368282-it_IT.pdf",
  "7368280": DS_BASE + "UDHOME-ONE_GV-7368280-it_IT.pdf",
  "7368286": DS_BASE + "UDHOME-ONE_GM15-7368286-it_IT.pdf",
  "7368284": DS_BASE + "UDHOME-ONE_GM-7368284-it_IT.pdf",
  "7368357": DS_BASE + "UDHOME-ONE_BN15-7368357-en_GB.pdf",
  "7368356": DS_BASE + "UDHOME-ONE_BN-7368356-en_GB.pdf",
  "7368494": DS_BASE + "DTP_UH1_C-7368494-it_IT.pdf",
  "7368485": DS_BASE + "MT_UH1_2M45-7368485-en_GB.pdf",
  "7368418": DS_BASE + "HE_60UH2-7368418-it_IT.pdf",
};


// ── Caratteristiche con icona: sempre le stesse cinque, nello stesso ordine, calcolate dai dati dei sistemi (DB).
// Se cambiano i dati di un sistema, le etichette cambiano da sole in tutte le schede (famiglie, modelli, ricerca).
const ICONE_CAR = PERCORSI; // stesse icone in tutta l'app (icone.jsx)
// altezza minima e regolazione lette dai testi delle altezze (sistema e gruppi): «75–105 mm», «min. 110 mm»
function altezzeDa(s) {
  const testi = [s.altezze, ...(s.gruppi || []).map(g => g.altezze)].filter(Boolean).flatMap(a => Object.values(a)).map(String);
  const minimi = [], reg = [];
  testi.forEach(t => {
    (t.match(/(\d{2,3})\s*[–-]\s*(\d{2,3})\s*mm/g) || []).forEach(m => { const [a, b] = m.match(/\d+/g).map(Number); if (b > a) { minimi.push(a); reg.push(b - a); } });
    (t.match(/min\.?\s*(\d{2,3})/gi) || []).forEach(m => minimi.push(Number(m.match(/\d+/)[0])));
  });
  return minimi.length ? { min: Math.min(...minimi), reg: reg.length ? Math.max(...reg) : 0 } : null;
}
function caratteristiche(chiavi) {
  const sis = chiavi.map(k => DB[k]).filter(Boolean);
  if (!sis.length) return [];
  const out = [];
  const testoForma = sis.map(x => x.forma || "").join(" ").toLowerCase();
  const q = testoForma.includes("quadrat"), r = testoForma.includes("rotond");
  if (q || r) out.push({ k: q && r ? "forma" : q ? "quadrata" : "rotonda", t: q && r ? "Quadrata o rotonda" : q ? "Quadrata" : "Rotonda", d: "Forma del coperchio" });
  const ip = [];
  sis.forEach(x => [x.ip_chiuso, x.ip_laterale, x.ip_tubo, x.ip_cieco].forEach(v => (String(v || "").match(/IP\s?(\d{2})/g) || []).forEach(m => ip.push(parseInt(m.replace(/\D/g, ""), 10)))));
  const ipUso = []; sis.forEach(x => (String(x.ip_aperto || "").match(/IP\s?(\d{2})/g) || []).forEach(m => ipUso.push(parseInt(m.replace(/\D/g, ""), 10))));
  if (ip.length) { const a = Math.min(...ip), b = Math.max(...ip), u = ipUso.length ? Math.min(...ipUso) : null; out.push({ k: "ip", t: (a === b ? `IP${a}` : `IP${a}–IP${b}`) + (u ? ` · in uso IP${u}` : ""), d: "Grado di protezione a coperchio chiuso (dal minimo al massimo secondo la variante)" + (u ? ` e in uso, con i cavi collegati (IP${u})` : "") + ". Pulizia a umido: serve IP65/IP66 a coperchio chiuso." }); }
  const kn = [];
  sis.forEach(x => { const c = String(x.carico || ""); (c.match(/(\d+(?:[.,]\d+)?)\s*kN/gi) || []).forEach(m => kn.push(parseFloat(m.replace(",", ".")))); (c.match(/(\d+)\s*N\b/g) || []).forEach(m => kn.push(parseFloat(m) / 1000)); });
  if (kn.length) { const a = Math.min(...kn), b = Math.max(...kn), f = v => String(v).replace(".", ","); out.push({ k: "carico", t: a === b ? `${f(b)} kN` : `fino a ${f(b)} kN`, d: "Carico ammesso sul coperchio (valore massimo tra le varianti)" }); }
  const pav = new Set(); sis.forEach(x => (x.pavimenti || []).forEach(v => pav.add(v)));
  if (pav.size) out.push({ k: "pavimento", t: pav.has("massetto") && pav.has("flottante") ? "Massetto e flottante" : pav.has("flottante") ? "Solo flottante" : "Solo massetto", d: "Tipo di pavimento in cui si installa" });
  const mm = [];
  sis.forEach(x => (String(x.rivestimento_max || "").match(/(\d+)\s*mm/g) || []).forEach(m => mm.push(parseInt(m, 10))));
  if (mm.length) out.push({ k: "rivestimento", t: `Rivestibile fino a ${Math.max(...mm)} mm`, d: "Spessore massimo del rivestimento nel coperchio" });
  else if (sis.some(x => /non rivest/i.test(x.rivestimento_max || ""))) out.push({ k: "rivestimento", t: "Non rivestibile", d: "Il coperchio non prende il rivestimento del pavimento" });
  const hh = sis.map(altezzeDa).filter(Boolean);
  if (hh.length) { const m = Math.min(...hh.map(h => h.min)), r = Math.max(...hh.map(h => h.reg)); out.push({ k: "altezza", t: `Da ${m} mm` + (r ? ` · regolabile ${r} mm` : ""), d: "Altezza minima del pavimento (dal solaio al pavimento finito) e campo di regolazione senza prolunghe" }); }
  if (sis.some(x => /^s[iì]/i.test(String(x.acustica || "").trim()))) out.push({ k: "acustica", t: "Testata acustica", d: "Provata per non peggiorare l'isolamento acustico del solaio (rumore da calpestio)" });
  return out;
}
function Caratteristiche({ chiavi, stile }) {
  return (
    <div className="ufs-car" style={{ display: "flex", flexWrap: "wrap", gap: 6, ...(stile || {}) }}>
      {caratteristiche(chiavi).map(c => (
        <span key={c.k + c.t} title={c.d} style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "#eef2f4", color: "#282a31", border: "1px solid #c5d9de", fontSize: 12, fontWeight: 600, padding: "3px 9px 3px 7px", borderRadius: 20, lineHeight: 1.3 }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#41525d" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONE_CAR[c.k]}</svg>{c.t}
        </span>
      ))}
    </div>
  );
}

// Foto di ambiente e di posa prese dalla brochure OBO "Soluzioni di design per l'installazione elettrica"
// (ritagli in torrette/img/): scheda = foto sulla scheda della famiglia, ambiente = foto larga nel passo 2.
const FAMIGLIA_FOTO = {
  "GES": { scheda: "img/g-ges-flottante.jpg", ambiente: "img/ges-ambiente.jpg", testo: "Torretta a filo pavimento: chiusa resta solo il coperchio con il rivestimento del pavimento." },
  "GRAF": { scheda: "img/g-graf9.jpg", ambiente: "img/ges-ambiente.jpg", testo: "Torretta rotonda a filo pavimento: chiusa resta solo il coperchio, con il tubo telescopico per i cavi." },
  "UDHOME": { scheda: "img/udhome-scheda.jpg", ambiente: "img/udhome-ambiente.jpg", dettaglio: "img/udhome-dettaglio.jpg", testo: "Presa a pavimento a scomparsa: a coperchio chiuso si vede solo la cornice e l'uscita dei cavi." },
  "Cassette livellabili": { scheda: "img/livellabili-scheda.jpg", ambiente: "img/cassette-ambiente.jpg", dettaglio: "img/cassette-sezione.jpg", testo: "Cassetta nel massetto, regolata in altezza: il coperchio prende lo stesso rivestimento del pavimento." },
  "Cassette telaio": { scheda: "img/telaio-scheda.jpg", ambiente: "img/cassette-ambiente.jpg", testo: "Coperchio a filo, calpestabile, con lo stesso rivestimento del pavimento." },
  "Cassette disaccoppiate": { scheda: "img/disaccoppiate-scheda.jpg", ambiente: "img/cassette-ambiente.jpg", testo: "Cassetta con coperchio a filo del pavimento finito." },
  "Seminato": { scheda: "img/seminato-scheda.jpg", ambiente: "img/cassette-ambiente.jpg", testo: "A pavimento finito resta visibile solo l'uscita dei cavi." },
  "GES R2": { scheda: "img/gesr2-scheda.jpg", ambiente: "img/gesr2-ambiente.jpg", dettaglio: "img/gesr2-sezione.jpg", testo: "Torretta rotonda in metallo per carichi pesanti: a filo pavimento, ci si passa sopra anche con i veicoli." },
};

// Galleria del passo 3: com'è il sistema (particolari) e installazioni (ambienti), dalla stessa brochure OBO.
// i: installato · s: il sistema. Le doppie pagine sono unite in una foto larga.
const G = (src, testo, i) => ({ src: "img/" + src, testo, tipo: i ? "Installato" : "Il sistema" });
const GALLERIA = {
  "GES": [G("g-ges-palestra.jpg", "Palestra: torretta GES chiusa nel pavimento in gomma, con i cavi in uso", 1), G("g-ges-moquette.jpg", "Ufficio con moquette: il coperchio prende lo stesso rivestimento", 1),
    G("g-ges-flottante.jpg", "GES su pavimento flottante, coperchio aperto con i frutti"), G("g-ges-massetto.jpg", "GES su massetto, vista in sezione")],
  "GRAF": [G("g-ges-rotonda.jpg", "Coperchio rotondo nella moquette", 1), G("g-graf9.jpg", "GRAF 9 rotonda con uscita dei cavi a tubo telescopico")],
  "Cassette livellabili": [G("g-cassette-ufficio.jpg", "Loft con pavimento in resina: a coperchio chiuso resta solo la cornice", 1), G("g-cass-piastrelle.jpg", "Cassetta rotonda nel gres: ci si cammina sopra", 1), G("g-cass-marmo.jpg", "Due cassette quadrate nel marmo, una con il coperchio rivestito", 1),
    G("g-cass-piedini.jpg", "Cassetta con piedini di regolazione nel massetto, coperchio aperto"), G("g-cass-rotonda.jpg", "Cassetta rotonda nella piastrella"), G("g-cass-tubo.jpg", "Uscita dei cavi a tubo telescopico (adatta alla pulizia a umido)")],
  "Cassette disaccoppiate": [G("g-cassette-ufficio.jpg", "Coperchio a filo nel pavimento finito", 1), G("g-cass-marmo.jpg", "Coperchi quadrati nel marmo", 1), G("g-disacc.jpg", "Cassetta senza piedini, coperchio aperto con i frutti"), G("g-cass-tubo.jpg", "Uscita dei cavi a tubo telescopico")],
  "Cassette telaio": [G("g-cass-marmo.jpg", "Coperchi quadrati con il rivestimento del pavimento", 1), G("g-cassette-ufficio.jpg", "A coperchio chiuso resta solo la cornice", 1), G("g-cass-piastrelle.jpg", "Coperchio calpestabile nel gres", 1)],
  "Seminato": [G("g-cass-piastrelle.jpg", "Coperchio a filo del pavimento (esempio su gres)", 1), G("g-cass-rotonda.jpg", "Versione rotonda"), G("g-cass-tubo.jpg", "Uscita dei cavi a tubo telescopico")],
  "GES R2": [G("g-gesr2-showroom.jpg", "Showroom auto: torretta rotonda a filo del pavimento", 1), G("g-gesr2-auto.jpg", "Versione in metallo da 20 kN: ci passano sopra i veicoli", 1), G("g-gesr2-lavaggio.jpg", "Pulizia a umido con la macchina: versione metallo IP66", 1),
    G("g-gesr2.jpg", "Coperchio aperto con uscita dei cavi laterale"), G("g-gesr2-flottante.jpg", "Su pavimento flottante, in sezione"), G("g-gesr2-massetto.jpg", "Su massetto con la scatola, in sezione")],
  "UDHOME": [G("g-udhome-hall.jpg", "Hall d'albergo: la torretta alimenta la lampada da terra", 1), G("g-udhome-parquet.jpg", "Nel parquet con i cavi delle scrivanie", 1), G("g-udhome-corridoio.jpg", "A coperchio chiuso nel corridoio", 1),
    G("g-udhome-spazzola.jpg", "Uscita dei cavi con spazzola: chiusa anche con la spina inserita"), G("g-udhome-one.jpg", "UDHOME-ONE con uscita laterale"), G("g-udhome9.jpg", "UDHOME 9 aperta con i frutti"), G("g-udhome-sezione.jpg", "Montaggio nel massetto, in sezione"), G("g-udhome-spazzola2.jpg", "La spazzola si gira di 180°")],
};

// ---------- scelte del passo 3 con le icone comuni ----------
const NOMI_PAV = { massetto: ["Massetto", "Nel massetto, sul solaio"], flottante: ["Pavimento flottante", "Sospeso"], seminato: ["Seminato", "Pavimento alla veneziana"] };
function SceltaPavimento({ pavimenti, sel, onSel }) {
  return (
    <div className="ufs-scelte due">
      {pavimenti.map(p => (
        <button key={p} type="button" className="ufs-scelta" aria-pressed={sel === p} onClick={() => onSel(p)}>
          <Icona nome={p} size={30} spessore={1.5} />
          <span><b>{(NOMI_PAV[p] || [p])[0]}</b><small>{(NOMI_PAV[p] || [])[1]}</small></span>
        </button>
      ))}
    </div>
  );
}
function SceltaUscita({ uscite, sel, onSel, etichette, righe }) {
  return (
    <div className="ufs-uscite">
      {uscite.map(u => {
        const n = (righe || []).filter(r => r.uscita === u).length;
        return (
          <button key={u} type="button" className="ufs-uscita" aria-pressed={sel === u} onClick={() => onSel(u)}>
            <FiguraUscita tipo={u} size={140} />
            <b>{etichette[u] ?? (String(u).charAt(0).toUpperCase() + String(u).slice(1))}</b>
            <small>{DESCR_USCITA(u)}</small>
            <em>{n} {n === 1 ? "variante" : "varianti"}</em>
          </button>
        );
      })}
    </div>
  );
}
// elenco delle torrette: se sono tante si sceglie per forma, finitura e rivestimento, e si vede solo quella che serve
const ATTR = [["forma", "Forma"], ["finitura", "Finitura"], ["riv", "Rivestimento"], ["colore", "Colore"]];
const NOMI_FINITURA = { "ni-o": "Nichel ossidato", nero: "Nero", nichel: "Nichel", ottone: "Ottone", rame: "Rame", cromo: "Cromo" };
const nomeAttr = (k, v) => k === "riv" ? `${v} mm` : (k === "finitura" && NOMI_FINITURA[String(v).toLowerCase()]) || String(v).charAt(0).toUpperCase() + String(v).slice(1);
// colori dei quadratini delle finiture (indicazione di Marco, 03/12/2026): nichel chiaro, ottone giallo, cromo grigio, rame arancio, nichel ossidato grigio scuro, nero RAL 9005
const SWATCH = { inox: "linear-gradient(135deg,#e9edf0,#aab4bb)", nichel: "#c9cdd0", ottone: "#e8c400", cromo: "#8c8c8c", rame: "#d2622a", "ni-o": "#7d7d7d", nero: "#0a0a0d", grigio: "#8a949b" };
function ElencoTorrette({ righe, sel, onSel }) {
  const attivi = ATTR.filter(([k]) => new Set(righe.map(r => r[k]).filter(v => v != null && v !== "")).size > 1);
  const [f, setF] = useState({});
  const chiaveRighe = righe.map(r => r.label).join("|");
  useEffect(() => { setF({}); }, [chiaveRighe]);
  const vale = (r) => attivi.every(([k]) => f[k] == null || String(r[k]) === String(f[k]));
  const visibili = righe.map((r, i) => [r, i]).filter(([r]) => vale(r));
  useEffect(() => { if (attivi.length && visibili.length === 1 && sel !== visibili[0][1] && Object.keys(f).length) onSel(visibili[0][1]); }, [f]);
  return (
    <div>
      {righe.length > 3 && attivi.map(([k, t]) => {
        const valori = [...new Set(righe.map(r => r[k]).filter(v => v != null && v !== ""))];
        return (
          <div key={k} className="ufs-attr" role="group" aria-label={t}>
            <span>{t}</span>
            {valori.map(v => (
              <button key={String(v)} type="button" aria-pressed={String(f[k]) === String(v)} onClick={() => setF(o => ({ ...o, [k]: String(o[k]) === String(v) ? undefined : v }))}>
                {k === "forma" && <Icona nome={/rotond/i.test(v) ? "rotonda" : "quadrata"} size={15} />}
                {k === "finitura" && <i className="ufs-sw" style={{ background: SWATCH[String(v).toLowerCase()] || "#c5d9de", ...(String(v).toLowerCase() === "nero" ? { boxShadow: "0 0 0 1px #fff, 0 0 0 2px #605e5c" } : null) }} />}
                {k === "riv" && <Icona nome="rivestimento" size={15} />}
                {nomeAttr(k, v)}
              </button>
            ))}
          </div>
        );
      })}
      <div className="ufs-varianti" ref={elencoAnimato}>
        {visibili.map(([r, i]) => (
          <button key={i} type="button" className="ufs-variante" aria-pressed={sel === i} onClick={() => onSel(i)}>
            <span className="ufs-radio" />
            <span className="ufs-var-t"><b>{r.label}</b>{(r.materiale || r.colore_ral) && <small>{[r.materiale, r.colore_ral].filter(Boolean).join(" · ")}</small>}</span>
            {sel === i && (r.codice || r.codici?.[0]) && <CodicePill codice={r.codice || r.codici[0]} />}
          </button>
        ))}
        {!visibili.length && <p className="ufs-nessuna">Nessuna torretta con queste scelte.</p>}
      </div>
    </div>
  );
}

// foto a schermo intero (sopra tutto, anche nel tema scuro: va nel body)
function Lightbox({ foto, indice, setIndice, nome }) {
  useEffect(() => {
    if (indice < 0) return;
    const tasto = e => { if (e.key === "Escape") setIndice(-1); if (e.key === "ArrowRight") setIndice(i => (i + 1) % foto.length); if (e.key === "ArrowLeft") setIndice(i => (i - 1 + foto.length) % foto.length); };
    document.addEventListener("keydown", tasto); return () => document.removeEventListener("keydown", tasto);
  }, [indice, foto.length]);
  const f = foto[indice];
  if (!f) return null;
  return createPortal(
    <div className="ufs-gal-lb" role="dialog" aria-modal="true" aria-label={f.testo} onClick={() => setIndice(-1)}>
      <figure onClick={e => e.stopPropagation()}>
        <img src={f.src} alt={f.testo} referrerPolicy="no-referrer" className={f.sito ? "sito" : ""} />
        <figcaption><span className={"ufs-gal-tipo" + (f.tipo === "Installato" ? " inst" : f.sito ? " sito" : "")}>{f.tipo}</span> {f.testo} <small>· {nome} · foto OBO Bettermann{f.sito ? " (obo.it)" : ""} · {indice + 1}/{foto.length}</small></figcaption>
      </figure>
      <button type="button" className="ufs-gal-x" aria-label="Chiudi" onClick={() => setIndice(-1)}>✕</button>
      {foto.length > 1 && <>
        <button type="button" className="ufs-gal-fr sx" aria-label="Foto precedente" onClick={e => { e.stopPropagation(); setIndice((indice - 1 + foto.length) % foto.length); }}>‹</button>
        <button type="button" className="ufs-gal-fr dx" aria-label="Foto successiva" onClick={e => { e.stopPropagation(); setIndice((indice + 1) % foto.length); }}>›</button>
      </>}
    </div>, document.body);
}
// prima le installazioni, poi le viste del sistema
// foto per sistema: dove la famiglia non basta valgono queste (GRAF 9 ha ora la sua famiglia «GRAF»)
const GALLERIA_SISTEMA = {};
const SCHEDA_SISTEMA = { GRAF9: "img/g-graf9.jpg" };
// le foto di obo.it delle torrette e dei coperchi del sistema (torrette/sorgente/foto-obo.json, generato da compila.sh)
const NON_FOTO = /supporto di montaggio|profilo|angolare|coperchio di montaggio|uscita ?cavo in|scatola/i;
const fotoSito = (key) => (FOTO_OBO[key] || []).filter(x => !NON_FOTO.test(x.nome)).slice(0, 6).map(x => ({ src: x.foto, testo: `${x.nome} · art. ${x.codice}`, tipo: "Dal sito OBO", sito: true }));
// prima le installazioni, poi le viste del sistema, poi le foto del sito
function fotoSistema(key, famigliaId) {
  const g = GALLERIA_SISTEMA[key] || GALLERIA[famigliaId] || [];
  return [...g.filter(x => x.tipo === "Installato"), ...g.filter(x => x.tipo !== "Installato"), ...fotoSito(key)];
}

// ---------- Scheda per l'architetto: una pagina da mostrare o salvare in PDF (idea presa dalle pagine «soluzione» dei siti dei produttori) ----------
const leggiLS = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
const scriviLS = (k, v) => { try { localStorage.setItem(k, v); } catch { /* niente */ } };
// i 4 punti forti si calcolano dai dati del sistema (tabella condivisa): cambiano da soli quando cambiano i dati
function puntiForti(key) {
  const s = DB[key] || {}, car = caratteristiche([key]), c = (k) => car.find(x => x.k === k);
  const out = [], ip = c("ip"), kn = c("carico"), riv = c("rivestimento"), h = c("altezza"), pav = c("pavimento");
  const ipMax = Math.max(0, ...((ip?.t || "").match(/IP(\d{2})/g) || []).map(x => parseInt(x.slice(2), 10)));
  if (riv) out.push({ k: "rivestimento", t: /non/i.test(riv.t) ? "Coperchio a vista" : "Sparisce nel pavimento", d: /non/i.test(riv.t) ? "Finitura del coperchio scelta tra le varianti" : `Il coperchio prende lo stesso rivestimento del pavimento: ${riv.t.toLowerCase()}` });
  if (kn) out.push({ k: "carico", t: "Calpestabile", d: `Carico sul coperchio ${kn.t}${/20 kN/.test(kn.t) ? ": ci passano anche carrelli e veicoli" : ""}` });
  if (ip) out.push({ k: "ip", t: ipMax >= 65 ? "Pulizia a umido" : "Pulizia a secco", d: ipMax >= 65 ? `Versioni fino a IP${ipMax}: adatta anche alla lavasciuga` : `${ip.t.split(" · ")[0]} a coperchio chiuso` });
  if (h) out.push({ k: "altezza", t: "Pavimenti bassi", d: `${h.t.replace("Da", "Da")} di pavimento${pav ? ", " + pav.t.toLowerCase() : ""}` });
  else if (pav) out.push({ k: "pavimento", t: pav.t, d: "Tipo di pavimento in cui si installa" });
  if (out.length < 4 && c("acustica")) out.push({ k: "acustica", t: "Silenziosa", d: "Testata per non peggiorare l'isolamento acustico del solaio" });
  return out.slice(0, 4);
}
function SchedaArchitetto({ sistemaKey, onChiudi }) {
  const s = DB[sistemaKey]; const fam = FAMIGLIE.find(f => f.sistemi.includes(sistemaKey));
  const [per, setPer] = useState(() => leggiLS("obo-scheda-per")), [da, setDa] = useState(() => leggiLS("obo-scheda-da"));
  useEffect(() => { const t = e => e.key === "Escape" && onChiudi(); document.addEventListener("keydown", t); document.body.classList.add("scheda-aperta"); return () => { document.removeEventListener("keydown", t); document.body.classList.remove("scheda-aperta"); }; }, []);
  if (!s) return null;
  const foto = fotoSistema(sistemaKey, s.famiglia), prima = foto.find(x => x.tipo === "Installato") || foto[0];
  const altre = foto.filter(x => x !== prima).slice(0, 6);
  const codici = (CODICI_SISTEMI[sistemaKey] || []).filter(x => !NON_FOTO.test(x.nome)).slice(0, 12);
  const mm = Math.max(0, ...((s.rivestimento_max || "").match(/(\d+)\s*mm/g) || []).map(x => parseInt(x, 10)));
  const h = altezzeDa(s), pavimenti = (s.pavimenti || []).filter(p => p === "massetto" || p === "flottante");
  const testo = SISTEMA_DESC[sistemaKey] || FAMIGLIA_FOTO[s.famiglia]?.testo || fam?.descrizione || "";
  const oggi = new Date().toLocaleDateString("it-IT");
  return createPortal(
    <div className="sa-sfondo" role="dialog" aria-modal="true" aria-label={"Scheda per l'architetto: " + s.label}>
      <div className="sa-comandi">
        <label>Preparata per <input value={per} maxLength={80} placeholder="es. Studio Bianchi – Uffici Rossi" onChange={e => { setPer(e.target.value); scriviLS("obo-scheda-per", e.target.value); }} /></label>
        <label>Preparata da <input value={da} maxLength={80} placeholder="Nome, telefono, email" onChange={e => { setDa(e.target.value); scriviLS("obo-scheda-da", e.target.value); }} /></label>
        <button type="button" className="sa-btn primario" onClick={() => window.print()}>Stampa o salva PDF</button>
        <button type="button" className="sa-btn" onClick={onChiudi}>Chiudi</button>
      </div>
      <article className="sa-foglio">
        <header className="sa-testa">
          <img src="img/logo-obo.png" alt="OBO Bettermann" className="sa-logo" />
          <div><small>{fam?.label || s.famiglia} · sistema sottopavimento</small><h1>{s.label}</h1>{s.dimensione && <p>{s.forma ? s.forma.charAt(0).toUpperCase() + s.forma.slice(1) + " · " : ""}{s.dimensione}</p>}</div>
        </header>
        {prima && <figure className="sa-eroe"><img src={prima.src} alt={prima.testo} referrerPolicy="no-referrer" /><figcaption>{prima.testo}</figcaption></figure>}
        <section className="sa-punti">
          {puntiForti(sistemaKey).map(p => (
            <div key={p.k} className="sa-punto"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#f39b00" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONE_CAR[p.k]}</svg><b>{p.t}</b><span>{p.d}</span></div>
          ))}
        </section>
        {testo && <p className="sa-testo">{testo}</p>}
        <section className="sa-blocco"><h2>Caratteristiche</h2><Caratteristiche chiavi={[sistemaKey]} /></section>
        {(pavimenti.length > 0 || mm > 0) && (
          <section className="sa-blocco sa-disegni"><h2>Come si installa</h2>
            <div className="sa-griglia">
              {pavimenti.map(p => <figure key={p}><DisegnoPavimento tipo={p} h={h?.min} compatto /><figcaption>{p === "flottante" ? "Su pavimento flottante" : "Nel massetto"}{h ? ` · altezza da ${h.min} mm` : ""}</figcaption></figure>)}
              {mm > 0 && <figure><DisegnoRivestimento mm={mm} /><figcaption>Rivestimento nel coperchio fino a {mm} mm</figcaption></figure>}
            </div>
          </section>
        )}
        {altre.length > 0 && (
          <section className="sa-blocco"><h2>Il sistema e le installazioni</h2>
            <div className="sa-foto">{altre.map((f, i) => <figure key={f.src + i}><img src={f.src} alt={f.testo} referrerPolicy="no-referrer" className={f.sito ? "sito" : ""} onError={e => { e.currentTarget.closest("figure").style.display = "none"; }} /><figcaption>{f.testo}</figcaption></figure>)}</div>
          </section>
        )}
        {codici.length > 0 && (
          <section className="sa-blocco"><h2>Articoli principali</h2>
            <table className="sa-codici"><thead><tr><th>Codice</th><th>Articolo</th><th>Scheda, disegni e BIM</th></tr></thead>
              <tbody>{codici.map(c => <tr key={c.codice}><td><CodicePill codice={c.codice} /></td><td>{c.nome}</td><td>{c.pagina ? <a href={c.pagina} target="_blank" rel="noopener">obo.it</a> : "—"}</td></tr>)}</tbody></table>
          </section>
        )}
        {s.note && <section className="sa-blocco"><h2>Note</h2><p>{s.note}</p></section>}
        <footer className="sa-piede">
          <div>{per && <><b>Per:</b> {per}<br /></>}{da && <><b>Contatto:</b> {da}<br /></>}OBO Bettermann Italia · {oggi}</div>
          <small>Dati dal catalogo OBO; finiture, codici e prezzi da confermare sul listino in vigore. Foto OBO Bettermann.</small>
        </footer>
      </article>
    </div>, document.body);
}

function GalleriaSistema({ sistemaKey, famigliaId, nome }) {
  const foto = fotoSistema(sistemaKey, famigliaId);
  const [aperta, setAperta] = useState(-1), [scheda, setScheda] = useState(false);
  if (!foto.length) return null;
  return (
    <section className="ufs-galleria" aria-label={"Foto di " + nome}>
      <div className="ufs-gal-testa"><b>Com'è e dove si installa</b><small>Tocca una foto per ingrandirla e mostrarla al cliente</small>
        <button type="button" className="ufs-scheda-btn" onClick={() => setScheda(true)}><Icona nome="documento" size={15} stile={{ verticalAlign: "-3px", marginRight: 5 }} />Scheda per l'architetto (PDF)</button></div>
      {scheda && <SchedaArchitetto sistemaKey={sistemaKey} onChiudi={() => setScheda(false)} />}
      <div className="ufs-gal-nastro">
        {foto.map((x, i) => (
          <button type="button" key={x.src + i} className={"ufs-gal-foto" + (i === 0 ? " larga" : "")} onClick={() => setAperta(i)}>
            <img src={x.src} alt={x.testo} loading="lazy" referrerPolicy="no-referrer" className={x.sito ? "sito" : ""} onError={e => { e.currentTarget.closest("button").style.display = "none"; }} />
            <span className={"ufs-gal-tipo" + (x.tipo === "Installato" ? " inst" : x.sito ? " sito" : "")}>{x.tipo}</span>
            <span className="ufs-gal-did">{x.testo}</span>
          </button>
        ))}
      </div>
      <Lightbox foto={foto} indice={aperta} setIndice={setAperta} nome={nome} />
    </section>
  );
}

function FotoInstallata({ famigliaId, isMobile }) {
  const f = FAMIGLIA_FOTO[famigliaId];
  if (!f) return null;
  return (
    <div style={{ margin: "0 0 " + (isMobile ? 14 : 22) + "px", border: "1px solid #c5d9de", borderRadius: 3, overflow: "hidden", background: "#fff" }}>
      <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row" }}>
        <img loading="lazy" src={f.ambiente} alt="Come rimane installata" style={{ flex: "1 1 0", minWidth: 0, width: isMobile ? "100%" : undefined, height: isMobile ? 150 : 230, objectFit: "cover", display: "block" }} onError={e => { e.target.style.display="none"; }} />
        {f.dettaglio && !isMobile && <img loading="lazy" src={f.dettaglio} alt="Particolare" style={{ width: 300, height: 230, objectFit: "cover", display: "block", borderLeft: "3px solid #fff" }} onError={e => { e.target.style.display="none"; }} />}
      </div>
      <div style={{ padding: isMobile ? "8px 12px" : "10px 16px", fontSize: 13, color: "#41525d" }}><b style={{ color: "#282a31" }}>Come rimane installata.</b> {f.testo}</div>
    </div>
  );
}

function StepSistema({ famigliaId, onSelect, onBack }) {
  const fam = FAMIGLIE.find(f => f.id === famigliaId);
  const [hover, setHover] = useState(null);
  const { isMobile, isTablet } = useM();
  return (
    <div>
      <button onClick={onBack} style={{ background:"none", border:"none", color:"#F39B00", cursor:"pointer", fontSize:13, padding:"0 0 16px", fontWeight:700 }}>← Torna alla scelta famiglia</button>
      <div style={{ marginBottom: isMobile ? 16 : 28 }}>
        <div style={{ fontSize:11, color:"#F39B00", fontWeight:700, letterSpacing:3, textTransform:"uppercase", marginBottom:4 }}>Step 2 di 3</div>
        <h2 style={{ fontSize: isMobile ? 20 : 28, fontWeight:900, color:"#282a31", margin:"0 0 4px" }}>{fam.label}</h2>
        {!isMobile && <p style={{ color:"#555", fontSize:14, margin:0 }}>Scegli il modello più adatto alle tue esigenze</p>}
      </div>
      <FotoInstallata famigliaId={famigliaId} isMobile={isMobile} />
      <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2,1fr)" : "repeat(auto-fill,minmax(300px,1fr))", gap: isMobile ? 10 : 16 }}>
        {fam.sistemi.map(key => {
          const s = DB[key];
          const specs = [
            { l:"IP chiuso", v: s.ip_chiuso || (s.ip_laterale ? `${s.ip_laterale}/${s.ip_tubo}` : "—") },
            { l:"Carico",    v: s.carico || "—" },
            { l:"Riv. max",  v: s.rivestimento_max || "—" },
            { l:"Altezza",   v: s.altezze ? Object.values(s.altezze)[0] : "—" },
          ];
          const isHover = hover === key;
          return (
            <button key={key} onClick={() => onSelect(key)}
              onMouseEnter={() => setHover(key)}
              onMouseLeave={() => setHover(null)}
              style={{
                background:"white", border:`1px solid ${isHover ? fam.colore : "#c5d9de"}`,
                borderTop:`3px solid ${fam.colore}`, padding:0, textAlign:"left", cursor:"pointer",
                transition:"all 0.15s", borderRadius:3,
                boxShadow: isHover ? `0 8px 28px ${fam.colore}25` : "0 1px 4px rgba(0,0,0,0.06)",
                display:"flex", flexDirection: isMobile ? "row" : "column", alignItems: isMobile ? "center" : "stretch",
              }}>
              {/* Immagine — solo tablet+ */}
              {!isMobile && SISTEMA_IMG[key] && (
                <div style={{ height:100, overflow:"hidden", borderRadius:"3px 3px 0 0", background:"#f5f5f5", display:"flex", alignItems:"center", justifyContent:"center", borderBottom:"1px solid #f0f0f0" }}>
                  <img referrerPolicy="no-referrer" loading="lazy" src={SISTEMA_IMG[key]} alt={s.label} style={{ maxHeight:90, maxWidth:"100%", objectFit:"contain", padding:8 }} onError={e => { e.target.parentElement.style.display="none"; }} />
                </div>
              )}
              {/* Header */}
              <div style={{ padding: isMobile ? "12px 14px" : "14px 18px 8px", flex: isMobile ? 1 : undefined }}>
                <div style={{ fontSize: isMobile ? 14 : 20, fontWeight:900, color:"#282a31" }}>{s.label}</div>
                {!isMobile && <div style={{ fontSize:12, color:"#888", marginTop:2 }}>{s.forma} · {s.dimensione}</div>}
                {!isMobile && <div style={{ fontSize:12, color:"#555", lineHeight:1.5, marginTop:6 }}>{SISTEMA_DESC[key]}</div>}
              </div>
              {/* Specs — solo tablet+ */}
              {!isMobile && (
                <Caratteristiche chiavi={[key]} stile={{ padding:"10px 18px", borderTop:"1px solid #f0f0f0", marginTop:"auto" }} />
              )}
              {/* CTA / arrow */}
              {isMobile
                ? <span style={{ fontSize:18, color:fam.colore, paddingRight:14 }}>›</span>
                : <div style={{ padding:"9px 18px", background: isHover ? `${fam.colore}0D` : "transparent" }}>
                    <span style={{ fontSize:12, color: isHover ? fam.colore : "#999", fontWeight:700 }}>
                      Configura →
                    </span>
                  </div>
              }
            </button>
          );
        })}
      </div>
    </div>
  );
}

function RigaTabella({ label, codice, nota, bg, qta }) {
  const { isMobile } = useM();
  return isMobile ? (
    <div style={{ padding:"10px 12px", borderTop:"1px solid #f0f0f0", background: bg||"white" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
        <span style={{ fontSize:12, fontWeight:700, color:"#282a31", flex:1, paddingRight:8 }}>{label}</span>
        {qta != null && <b style={{ fontSize:13, color:"#282a31", marginRight:8, whiteSpace:"nowrap" }}>{qta} pz</b>}
        <CodicePill codice={codice} />
      </div>
      {nota && <div style={{ fontSize:11, color:"#888" }}>{nota}</div>}
    </div>
  ) : (
    <div style={{ display:"grid", gridTemplateColumns: qta != null ? "1fr 150px 64px 1fr" : "1fr 150px 1fr", padding:"10px 16px", borderTop:"1px solid #f0f0f0", background: bg||"white" }}>
      <span style={{ fontSize:13, fontWeight:600, color:"#282a31" }}>{label}</span>
      <span style={{ textAlign:"center" }}><CodicePill codice={codice} /></span>
      {qta != null && <b style={{ fontSize:13, color:"#282a31", textAlign:"center" }}>{qta}</b>}
      <span style={{ fontSize:12, color:"#555" }}>{nota}</span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// CONFIGURATORE BOX PORTAFRUTTI — dispositivi Modul45
// ─────────────────────────────────────────────────────────────────

// Elenco completo dei dispositivi Modul45 (lista di Marco, 03/12/2026): tipo, descrizione e colore come da listino.
// slot: 1 = un Modul45 (45×45), 0.5 = mezzo modulo (45×22,5), 0 = non occupa posto (moduli RJ45 che si montano nei supporti dati).
const DISPOSITIVI_M45 = [
  // ── ENERGIA (ordine di Marco 04/12/2026: P40 UNEL, P17/11 bipasso, USB, IMT/IMTD, equipotenziale) ──
  { id: "unel_w", cat: "energia", label: "Presa P40 UNEL", tipo: "STD-IT0 RW1", desc: "Presa 0°, singola, Italia P40, cavo flessibile — bianco puro RAL 9010", codice: "6120760", slot: 1, fin: "bianco", colore: "#1565C0", emoji: "presa" },
  { id: "unel_r", cat: "energia", label: "Presa P40 UNEL", tipo: "STD-IT0 SRO1", desc: "Presa 0°, singola, Italia P40, cavo flessibile — rosso segnale RAL 3001", codice: "6120761", slot: 1, fin: "rosso", colore: "#C62828", emoji: "presa" },
  { id: "unel_b", cat: "energia", label: "Presa P40 UNEL", tipo: "STD-IT0 SWGR1", desc: "Presa 0°, singola — Nero-grigio RAL 7021", codice: "6120762", slot: 1, fin: "nero", colore: "#303236", emoji: "presa" },
  { id: "unel_a", cat: "energia", label: "Presa P40 UNEL", tipo: "STD-IT0 AL1", desc: "Presa 0°, singola — alluminio laccato", codice: "6120763", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "presa" },
  { id: "bip_w", cat: "energia", label: "Presa P17/11 bipasso", tipo: "STD-IT0 RW0.5", desc: "Presa 0°, singola, Italia, P17 / 11 — bianco puro RAL 9010", codice: "6120746", slot: 0.5, fin: "bianco", colore: "#1565C0", emoji: "presa" },
  { id: "bip_r", cat: "energia", label: "Presa P17/11 bipasso", tipo: "STD-IT0 SRO0.5", desc: "Presa 0°, singola, Italia, P17 / 11 — rosso segnale RAL 3001", codice: "6120747", slot: 0.5, fin: "rosso", colore: "#C62828", emoji: "presa" },
  { id: "m6120758", cat: "energia", label: "Presa P17/11 bipasso", tipo: "STD-IT0 SWGR0.5", desc: "Presa 0°, singola — Nero-grigio RAL 7021", codice: "6120758", slot: 0.5, fin: "nero", colore: "#303236", emoji: "presa" },
  { id: "m6120759", cat: "energia", label: "Presa P17/11 bipasso", tipo: "STD-IT0 AL0.5", desc: "Presa 0°, singola — alluminio laccato", codice: "6120759", slot: 0.5, fin: "alluminio", colore: "#78909C", emoji: "presa" },
  { id: "m6105300", cat: "energia", label: "USB charger", tipo: "MTG-2UC2.1 RW1", desc: "USB Charger, con 2,1 A corrente di carica — bianco puro RAL 9010", codice: "6105300", slot: 1, fin: "bianco", colore: "#1565C0", emoji: "usb" },
  { id: "usbc", cat: "energia", label: "USB charger", tipo: "MTG-2UC2.1 RW0.5", desc: "USB Charger 2.1A Tipo A-C, con corrente di ricarica 2,1 A — bianco puro RAL 9010", codice: "6105306", slot: 0.5, fin: "bianco", colore: "#1565C0", emoji: "usb" },
  { id: "m6105310", cat: "energia", label: "USB charger", tipo: "MTG-2UC QC RW1", desc: "Presa USB charger — bianco puro RAL 9010", codice: "6105310", slot: 1, fin: "bianco", colore: "#1565C0", emoji: "usb" },
  { id: "m6105312", cat: "energia", label: "USB charger", tipo: "MTG-2UC QC SWGR1", desc: "Presa USB charger — Nero-grigio RAL 7021", codice: "6105312", slot: 1, fin: "nero", colore: "#303236", emoji: "usb" },
  { id: "m6105314", cat: "energia", label: "USB charger", tipo: "MTG-2UC QC AL1", desc: "Presa USB charger — alluminio laccato", codice: "6105314", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "usb" },
  { id: "m6117189", cat: "energia", label: "IMT 2P 16A", tipo: "FI/LS-IT", desc: "Interruttore IMT 2P 16A — bianco puro", codice: "6117189", slot: 1, fin: "bianco", colore: "#1565C0", emoji: "energia" },
  { id: "m6117199", cat: "energia", label: "IMTD 30 mA", tipo: "FILS-IT", desc: "Interruttore IMTD, 2P 16A, Idn 30mA — bianco puro RAL 9010", codice: "6117199", slot: 1, fin: "bianco", colore: "#1565C0", emoji: "energia" },
  { id: "m6120001", cat: "energia", label: "Equipotenziale", tipo: "PAD-ID6 SWGR1", desc: "Presa equipotenziale — Nero-grigio RAL 7021", codice: "6120001", slot: 1, fin: "nero", colore: "#303236", emoji: "presa" },
  { id: "m6120003", cat: "energia", label: "Equipotenziale", tipo: "PAD-ID6 RW1", desc: "Presa equipotenziale — bianco puro RAL 9010", codice: "6120003", slot: 1, fin: "bianco", colore: "#1565C0", emoji: "presa" },
  { id: "m6120005", cat: "energia", label: "Equipotenziale", tipo: "PAD-ID6 AL1", desc: "Presa equipotenziale — alluminio laccato", codice: "6120005", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "presa" },
  // ── DATI / MULTIMEDIALE ────────────────────────────────────────
  { id: "m6104805", cat: "dati", label: "HDMI", tipo: "MTG-HD S SWGR1", desc: "Supporto multimediale, HDMI, presa con collegamento a vite — Nero-grigio RAL 7021", codice: "6104805", slot: 1, fin: "nero", colore: "#303236", emoji: "hdmi" },
  { id: "m6104817", cat: "dati", label: "HDMI", tipo: "MTS-HD S SWGR1", desc: "Supporto multimediale, HDMI, presa con collegamento a vite — Nero-grigio RAL 7021", codice: "6104817", slot: 1, fin: "nero", colore: "#303236", emoji: "hdmi" },
  { id: "hdmi", cat: "dati", label: "HDMI", tipo: "MTG-HD F RW1", desc: "Supporto multim., HDMI, con cavo, presa-presa — bianco puro RAL 9010", codice: "6104826", slot: 1, fin: "bianco", colore: "#2E7D32", emoji: "hdmi" },
  { id: "m6104829", cat: "dati", label: "HDMI", tipo: "MTG-HD F SWGR1", desc: "Supporto multim., HDMI, con cavo, presa-presa — Nero-grigio RAL 7021", codice: "6104829", slot: 1, fin: "nero", colore: "#303236", emoji: "hdmi" },
  { id: "m6104832", cat: "dati", label: "HDMI", tipo: "MTG-HD F AL1", desc: "Supporto multim., HDMI, con cavo, presa-presa — alluminio laccato", codice: "6104832", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "hdmi" },
  { id: "m6104838", cat: "dati", label: "HDMI", tipo: "MTS-HD F RW1", desc: "Supporto multim., HDMI, con cavo, presa-presa — bianco puro RAL 9010", codice: "6104838", slot: 1, fin: "bianco", colore: "#2E7D32", emoji: "hdmi" },
  { id: "m6104841", cat: "dati", label: "HDMI", tipo: "MTS-HD F SWGR1", desc: "Supporto multim., HDMI, con cavo, presa-presa — Nero-grigio RAL 7021", codice: "6104841", slot: 1, fin: "nero", colore: "#303236", emoji: "hdmi" },
  { id: "m6104844", cat: "dati", label: "HDMI", tipo: "MTS-HD F AL1", desc: "Supporto multim., HDMI, con cavo, presa-presa — alluminio laccato", codice: "6104844", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "hdmi" },
  { id: "m6104848", cat: "dati", label: "HDMI", tipo: "MTG-HD F RW0.5", desc: "Presa HDMI, presa-presa — bianco puro RAL 9010", codice: "6104848", slot: 0.5, fin: "bianco", colore: "#2E7D32", emoji: "hdmi" },
  { id: "m6104874", cat: "dati", label: "USB 3.0", tipo: "MTG-U3A S RW1", desc: "Supporto multim., USB 3.0 A, con collegamento a vite — bianco puro RAL 9010", codice: "6104874", slot: 1, fin: "bianco", colore: "#2E7D32", emoji: "usb" },
  { id: "m6104877", cat: "dati", label: "USB 3.0", tipo: "MTG-U3A S SWGR1", desc: "Supporto multim., USB 3.0 A, con collegamento a vite — Nero-grigio RAL 7021", codice: "6104877", slot: 1, fin: "nero", colore: "#303236", emoji: "usb" },
  { id: "m6104880", cat: "dati", label: "USB 3.0", tipo: "MTG-U3A S AL1", desc: "Supporto multim., USB 3.0 A, con collegamento a vite — alluminio laccato", codice: "6104880", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "usb" },
  { id: "m6104889", cat: "dati", label: "USB 3.0", tipo: "MTS-U3A S SWGR1", desc: "Supporto multimediale, USB 3.0 A, presa con collegamento a vite — Nero-grigio RAL 7021", codice: "6104889", slot: 1, fin: "nero", colore: "#303236", emoji: "usb" },
  { id: "m6104922", cat: "dati", label: "USB 3.0", tipo: "MTG-U3A F RW1", desc: "Supporto multim., USB 3.0 A-A, con cavo, presa-presa — bianco puro RAL 9010", codice: "6104922", slot: 1, fin: "bianco", colore: "#2E7D32", emoji: "usb" },
  { id: "m6104925", cat: "dati", label: "USB 3.0", tipo: "MTG-U3A F SWGR1", desc: "Supporto multim., USB 3.0 A-A, con cavo, presa-presa — Nero-grigio RAL 7021", codice: "6104925", slot: 1, fin: "nero", colore: "#303236", emoji: "usb" },
  { id: "m6104928", cat: "dati", label: "USB 3.0", tipo: "MTG-U3A F AL1", desc: "Supporto multim., USB 3.0 A-A, con cavo, presa-presa — alluminio laccato", codice: "6104928", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "usb" },
  { id: "tv", cat: "dati", label: "Radio/TV/SAT", tipo: "ANT-3SD RW1", desc: "Presa antenna, singola, Radio-TV-SAT — bianco puro RAL 9010", codice: "6105282", slot: 1, fin: "bianco", colore: "#2E7D32", emoji: "antenna" },
  { id: "m6105284", cat: "dati", label: "Radio/TV/SAT", tipo: "ANT-3SD SWGR1", desc: "Presa antenna, singola, Radio-TV-SAT — Nero-grigio RAL 7021", codice: "6105284", slot: 1, fin: "nero", colore: "#303236", emoji: "antenna" },
  { id: "m6105286", cat: "dati", label: "Radio/TV/SAT", tipo: "ANT-3SD AL1", desc: "Presa antenna, singola, Radio-TV-SAT — alluminio laccato", codice: "6105286", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "antenna" },
  { id: "m6105288", cat: "dati", label: "TV/SAT", tipo: "ANT-2SD RW0.5", desc: "Presa antenna, singola, TV/SAT — bianco puro RAL 9010", codice: "6105288", slot: 0.5, fin: "bianco", colore: "#2E7D32", emoji: "antenna" },
  { id: "m6105332", cat: "dati", label: "Dati 1× tipo C", tipo: "MTG-KC RW0.5", desc: "Supporto presa dati, 1x Tipo C — bianco puro RAL 9010", codice: "6105332", slot: 0.5, fin: "bianco", colore: "#2E7D32", emoji: "dati" },
  { id: "m6117346", cat: "dati", label: "Modulo RJ45 Cat.6A schermato", tipo: "ASM-C6A G", desc: "Modulo connessione CAT 6A, schermato — grigio", codice: "6117346", slot: 0, fin: "grigio", colore: "#607D8B", emoji: "dati" },
  { id: "m6117348", cat: "dati", label: "Modulo RJ45 Cat.6A non schermato", tipo: "ASM-C6A", desc: "Modulo connessione CAT 6A, non schermato — grigio", codice: "6117348", slot: 0, fin: "grigio", colore: "#607D8B", emoji: "dati" },
  { id: "rj45", cat: "dati", label: "Dati 2× tipo C", tipo: "DTG-2C RW1", desc: "Supporto presa dati, 2x Tipo C — bianco puro RAL 9010", codice: "6119214", slot: 1, fin: "bianco", colore: "#2E7D32", emoji: "dati" },
  { id: "m6119216", cat: "dati", label: "Dati 2× tipo C", tipo: "DTG-2C SWGR1", desc: "Supporto presa dati, 2x Tipo C — Nero-grigio RAL 7021", codice: "6119216", slot: 1, fin: "nero", colore: "#303236", emoji: "dati" },
  { id: "m6119282", cat: "dati", label: "Supporto RJ45", tipo: "DTG-02C SWGR1", desc: "Supporto per moduli RJ45 — Nero-grigio RAL 7021", codice: "6119282", slot: 1, fin: "nero", colore: "#303236", emoji: "dati" },
  { id: "m6119288", cat: "dati", label: "Supporto RJ45", tipo: "DTS-02C SWGR1", desc: "Supporto per moduli RJ45 — Nero-grigio RAL 7021", codice: "6119288", slot: 1, fin: "nero", colore: "#303236", emoji: "dati" },
  // ── CIECHI ────────────────────────────────────────
  { id: "ciec1", cat: "cieco", label: "Cieco", tipo: "ADP-B RW1", desc: "Coperchio cieco 1 modulo — bianco puro RAL 9010", codice: "6117406", slot: 1, fin: "bianco", colore: "#90A4AE", emoji: "cieco" },
  { id: "m6117407", cat: "cieco", label: "Cieco", tipo: "ADP-B SWGR1", desc: "Coperchio cieco 1 modulo — Nero-grigio RAL 7021", codice: "6117407", slot: 1, fin: "nero", colore: "#303236", emoji: "cieco" },
  { id: "m6117408", cat: "cieco", label: "Cieco", tipo: "ADP-B AL1", desc: "Coperchio cieco 1 modulo — alluminio laccato", codice: "6117408", slot: 1, fin: "alluminio", colore: "#78909C", emoji: "cieco" },
  { id: "ciec05", cat: "cieco", label: "Cieco", tipo: "ADP-B RW0.5", desc: "Coperchio cieco 1/2 modulo — bianco puro RAL 9010", codice: "6117414", slot: 0.5, fin: "bianco", colore: "#90A4AE", emoji: "cieco" },
  { id: "m6117415", cat: "cieco", label: "Cieco", tipo: "ADP-B SWGR0.5", desc: "Coperchio cieco 1/2 modulo — Nero-grigio RAL 7021", codice: "6117415", slot: 0.5, fin: "nero", colore: "#303236", emoji: "cieco" },
  { id: "m6117416", cat: "cieco", label: "Cieco", tipo: "ADP-B AL0.5", desc: "Coperchio cieco 1/2 modulo — alluminio laccato", codice: "6117416", slot: 0.5, fin: "alluminio", colore: "#78909C", emoji: "cieco" },
];

const CAT_DI = Object.fromEntries(DISPOSITIVI_M45.map(d => [d.id, d.cat]));
const NOMI_FIN_M45 = { bianco: "Bianco puro", nero: "Nero-grigio", alluminio: "Alluminio", rosso: "Rosso segnale", grigio: "Grigio" };
const COL_FIN_M45 = { bianco: "#ffffff", nero: "#303236", alluminio: "#b8c0c6", rosso: "#C62828", grigio: "#8a949b" };

// Struttura box: file × mezzi slot (ogni mezzo = ½ Modul45)
const BOX_LAYOUT = {
  "7407577": { label: "MT4 6I",        file: 2, mezziPerFila: 6  }, // 6 M45
  "7407578": { label: "MT9 9I",        file: 2, mezziPerFila: 9  }, // 9 M45
  "7407579": { label: "MT9 12I",       file: 3, mezziPerFila: 8  }, // 3 file × 4 M45
  "7408698": { label: "MT45 V0",       file: 2, mezziPerFila: 8, richiede_setto: true  }, // 8 M45
  "7427230": { label: "UDHOME4 6M45",  file: 2, mezziPerFila: 6  }, // 6 M45
  "7427323": { label: "UDHOME9 12M45", file: 3, mezziPerFila: 8  }, // 3 file × 4 M45
};

// Per box pre-montati senza codice articolo — mappa dal tipo
const BOX_LAYOUT_BY_TIPO = {
  "MT45 V0":       { label: "MT45 V0",      file: 2, mezziPerFila: 8, richiede_setto: true  },
  "MT4 6I":        { label: "MT4 6I",        file: 2, mezziPerFila: 6  },
  "MT9 I12":       { label: "MT9 12I",       file: 3, mezziPerFila: 8  },
  "MT9 12I":       { label: "MT9 12I",       file: 3, mezziPerFila: 8  },
  "MT9 9I":        { label: "MT9 9I",        file: 2, mezziPerFila: 9  },
  "UDHOME-ONE 1M": { label: "UDHOME-ONE",    file: 1, mezziPerFila: 2  },
  "UDHOME-ONE+K":  { label: "UDHOME-ONE + keystone", file: 1, mezziPerFila: 4, separatorePrima: 2  },
  "UDHOME-ONE 2M": { label: "UDHOME-ONE 2M", file: 1, mezziPerFila: 4  },
  "UDHOME2":       { label: "UDHOME 2",      file: 1, mezziPerFila: 4  },
  "UDHOME2+K":     { label: "UDHOME 2 + keystone",   file: 1, mezziPerFila: 6, separatorePrima: 4  },
  "MT R2 1-1":     { label: "MT R2 1-1",     file: 1, mezziPerFila: 4  },
  "MT R2 1-1+2C":  { label: "MT R2 1-1 + keystone",  file: 1, mezziPerFila: 6, separatorePrima: 4  },
};

// Tipi standard Italia — NON configurabili con Modul45
const BOX_ITA = new Set(["GTI 14I","GT I4","Box I4","Box I14","GT I14","GT I12"]);

// Risolve layout da codice o tipo; null se ITA o sconosciuto
function getBoxLayout(box) {
  if (!box) return null;
  if (BOX_ITA.has(box.tipo)) return null;
  const cod = box.codice ? cleanCode(box.codice) : null;
  const base = (cod && BOX_LAYOUT[cod]) ? BOX_LAYOUT[cod]
             : (box.tipo && BOX_LAYOUT_BY_TIPO[box.tipo]) ? BOX_LAYOUT_BY_TIPO[box.tipo]
             : null;
  if (!base) return null;
  return { ...base, slotFissi: box.slotFissi ?? [] };
}



function ConfiguratoreBox({ layout, onConferma, onAnnulla, colore }) {
  if (!layout) return null;

  const totMezzi = layout.file * layout.mezziPerFila;
  const slotFissi = layout.slotFissi ?? [];
  const { isMobile } = useM();

  const [slots, setSlots] = useState(() => {
    const arr = Array(totMezzi).fill(null);
    slotFissi.forEach(sf => { if (sf.idx < totMezzi) arr[sf.idx] = "__fisso__"; });
    return arr;
  });
  const [selDispositivo, setSelDispositivo] = useState(null); // id dispositivo selezionato dalla palette
  const [catAperta, setCatAperta] = useState("energia"); // categoria palette aperta
  const [finitura, setFinitura] = useState("tutti");      // colore dei frutti mostrati nell'elenco
  const [extra, setExtra] = useState({});                  // articoli che non occupano posto (moduli RJ45): id → quantità

  const CAT_LABELS = { energia: "Energia", dati: "Dati / AV", cieco: "Ciechi" };
  const CAT_ICONE = { energia: "energia", dati: "dati", cieco: "cieco" };
  const devPerCat = cat => DISPOSITIVI_M45.filter(d => d.cat === cat && (finitura === "tutti" || d.fin === finitura || d.slot === 0));
  const finDisponibili = [...new Set(DISPOSITIVI_M45.filter(d => d.cat === catAperta && d.slot !== 0).map(d => d.fin))];

  const assegna = (idx) => {
    if (!selDispositivo) return;
    const dev = DISPOSITIVI_M45.find(d => d.id === selDispositivo);
    if (!dev) return;
    const n = dev.slot === 1 ? 2 : 1;
    // Verifica spazio
    for (let j = idx; j < idx + n; j++) {
      if (j >= totMezzi || (slots[j] !== null)) return;
    }
    setSlots(prev => {
      const next = [...prev];
      next[idx] = dev.id;
      for (let j = idx + 1; j < idx + n; j++) next[j] = "__cont__";
      return next;
    });
  };

  const rimuovi = (idx) => {
    setSlots(prev => {
      const next = [...prev];
      // Trova inizio del dispositivo (potrebbe essere __cont__)
      let start = idx;
      while (start > 0 && next[start] === "__cont__") start--;
      const dev = DISPOSITIVI_M45.find(d => d.id === next[start]);
      const n = dev?.slot === 1 ? 2 : 1;
      for (let j = start; j < start + n; j++) next[j] = null;
      return next;
    });
  };

  const svuota = () => {
    setSlots(prev => prev.map((v, i) => slotFissi.find(sf => sf.idx === i) ? "__fisso__" : null));
    setExtra({});
  };

  const slotsLiberi = slots.filter(v => v === null).length;

  const getRigheDispositivi = () => {
    const cont = {};
    slots.forEach(s => { if (s && s !== "__cont__" && s !== "__fisso__") cont[s] = (cont[s] || 0) + 1; });
    const righe = Object.entries(cont).map(([id, qty]) => {
      const dev = DISPOSITIVI_M45.find(d => d.id === id);
      return { label: `${dev.label} ×${qty}`, codice: dev.codice, nota: `${dev.tipo} – ${dev.desc} — ${qty} pz`, bg: "#F8F0FF", qty };
    });
    Object.entries(extra).forEach(([id, qty]) => {
      const dev = DISPOSITIVI_M45.find(d => d.id === id);
      if (dev && qty > 0) righe.push({ label: `${dev.label} ×${qty}`, codice: dev.codice, nota: `${dev.tipo} – ${dev.desc} — ${qty} pz`, bg: "#F8F0FF", qty });
    });
    // Setto separatore MT45 V0
    if (layout.richiede_setto) {
      const ENERGIA = { has: (id) => CAT_DI[id] === "energia" }, DATI = { has: (id) => CAT_DI[id] === "dati" };
      let settiNecessari = 0;
      for (let fila = 0; fila < layout.file; fila++) {
        const start = fila * layout.mezziPerFila;
        const devFila = [];
        for (let i = start; i < start + layout.mezziPerFila; i++) {
          const v = slots[i];
          if (v && v !== "__cont__" && v !== "__fisso__") devFila.push(v);
        }
        for (let j = 0; j < devFila.length - 1; j++) {
          const a = devFila[j], b = devFila[j + 1];
          if ((ENERGIA.has(a) && DATI.has(b)) || (DATI.has(a) && ENERGIA.has(b))) settiNecessari++;
        }
      }
      if (settiNecessari > 0) {
        righe.push({ label: `Setto separatore ×${settiNecessari}`, codice: "7408693", nota: `Obbligatorio tra energia e dati adiacenti — ${settiNecessari} pz`, bg: "#FFF8E1", qty: settiNecessari });
      }
    }
    return righe;
  };

  const renderSlot = (idx) => {
    const val = slots[idx];
    if (val === "__cont__") return null;
    if (val === "__fisso__") {
      const sf = slotFissi.find(s => s.idx === idx);
      return (
        <div className="bx-slot fisso" style={{ "--c": sf?.colore ?? "#7694a4" }} title={sf?.label ?? "Posto fisso"}>
          <Icona nome={sf?.emoji || "cieco"} size={14} colore="currentColor" />
          <small>{sf?.label ?? "fisso"}</small>
        </div>
      );
    }
    const dev = val ? DISPOSITIVI_M45.find(d => d.id === val) : null;
    const doppio = dev?.slot === 1;
    if (dev) return (
      <button type="button" className={"bx-slot pieno" + (doppio ? " doppio" : "")} style={{ "--c": dev.colore }} onClick={() => rimuovi(idx)} title={`${dev.label}: tocca per togliere`}>
        <Icona nome={dev.emoji} size={doppio ? 18 : 14} colore="currentColor" />
        <small>{dev.label}</small>
      </button>
    );
    return (
      <button type="button" className={"bx-slot" + (selDispositivo ? " pronto" : "")} onClick={() => assegna(idx)} disabled={!selDispositivo}
        title={selDispositivo ? "Tocca per mettere qui il dispositivo scelto" : "Scegli prima un dispositivo dall'elenco"} aria-label="Posto libero">
        +
      </button>
    );
  };

  const renderGriglia = () =>
    Array.from({ length: layout.file }, (_, fila) => (
      <div key={fila} className="bx-fila">
        {Array.from({ length: layout.mezziPerFila }, (_, i) => {
          const idx = fila * layout.mezziPerFila + i;
          const sep = layout.separatorePrima && i === layout.separatorePrima;
          return (
            <React.Fragment key={idx}>
              {sep && <span className="bx-sep" aria-hidden="true" />}
              {renderSlot(idx)}
            </React.Fragment>
          );
        })}
      </div>
    ));

  // Setto live check
  const settiVivi = (() => {
    if (!layout.richiede_setto) return 0;
    const ENERGIA = { has: (id) => CAT_DI[id] === "energia" }, DATI = { has: (id) => CAT_DI[id] === "dati" };
    let n = 0;
    for (let fila = 0; fila < layout.file; fila++) {
      const start = fila * layout.mezziPerFila;
      const devFila = [];
      for (let i = start; i < start + layout.mezziPerFila; i++) {
        const v = slots[i];
        if (v && v !== "__cont__" && v !== "__fisso__") devFila.push(v);
      }
      for (let j = 0; j < devFila.length - 1; j++) {
        const a = devFila[j], b = devFila[j + 1];
        if ((ENERGIA.has(a) && DATI.has(b)) || (DATI.has(a) && ENERGIA.has(b))) n++;
      }
    }
    return n;
  })();

  const selDev = selDispositivo ? DISPOSITIVI_M45.find(d => d.id === selDispositivo) : null;

  return (
    <section className="bx" aria-label="Dispositivi nel box">
      <div className="bx-testa">
        <div>
          <div className="bx-titolo"><Icona nome="configura" size={18} />Dispositivi nel box <span>{layout.label}</span></div>
          <div className="bx-sotto">
            {slotsLiberi > 0 ? `${Math.floor(slotsLiberi/2)} posti Modul45 liberi su ${totMezzi/2}` : "Box completo"}
          </div>
        </div>
        <button type="button" className="bx-btn piccolo" onClick={svuota}>Svuota</button>
      </div>

      <div className="bx-corpo">
        <div className="bx-telaio">
          <div className="bx-telaio-t">{selDev ? <>Tocca un posto libero per mettere <b>{selDev.label}</b></> : "Vista del box: scegli un dispositivo a destra, poi tocca un posto"}</div>
          {renderGriglia()}
        </div>

        <div className="bx-elenco">
          <div className="bx-cat" role="tablist">
            {Object.entries(CAT_LABELS).map(([cat, lbl]) => (
              <button type="button" key={cat} role="tab" aria-selected={catAperta === cat} className={"bx-pill" + (catAperta === cat ? " attiva" : "")} onClick={() => setCatAperta(cat)}>
                <Icona nome={CAT_ICONE[cat]} size={14} />{lbl}
              </button>
            ))}
          </div>
          {finDisponibili.length > 1 && (
            <div className="ufs-attr" role="group" aria-label="Colore dei frutti">
              <span>Colore</span>
              {["tutti", ...finDisponibili].map(v => (
                <button key={v} type="button" aria-pressed={finitura === v} onClick={() => setFinitura(v)}>
                  {v !== "tutti" && <i className="ufs-sw" style={{ background: COL_FIN_M45[v], boxShadow: "0 0 0 1px #8a949b" }} />}
                  {v === "tutti" ? "Tutti" : NOMI_FIN_M45[v]}
                </button>
              ))}
            </div>
          )}
          <div className="bx-dispositivi">
            {devPerCat(catAperta).map(d => {
              if (d.slot === 0) {
                const n = extra[d.id] || 0;
                const cambia = (dn) => setExtra(o => ({ ...o, [d.id]: Math.max(0, Math.min(99, (o[d.id] || 0) + dn)) }));
                return (
                  <div key={d.id} className="ufs-scelta bx-disp" style={{ "--c": d.colore, display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="bx-campione" aria-hidden="true"><Icona nome={d.emoji} size={14} colore="currentColor" /></span>
                    <span className="bx-disp-t"><b>{d.label}</b><small>{d.tipo} · non occupa posto: si monta nei supporti dati</small></span>
                    <CodicePill codice={d.codice} piccolo />
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, marginLeft: "auto" }}>
                      <button type="button" className="bx-btn piccolo" aria-label={`Togli un ${d.label}`} disabled={!n} onClick={() => cambia(-1)}>−</button>
                      <b style={{ minWidth: 18, textAlign: "center" }}>{n}</b>
                      <button type="button" className="bx-btn piccolo" aria-label={`Aggiungi un ${d.label}`} onClick={() => cambia(1)}>+</button>
                    </span>
                  </div>
                );
              }
              const nSlot = d.slot === 1 ? 2 : 1;
              const haSpazio = slots.some((v, i) => {
                if (v !== null) return false;
                for (let j = i; j < i + nSlot; j++) { if (j >= totMezzi || slots[j] !== null) return false; }
                return true;
              });
              const isActive = selDispositivo === d.id;
              return (
                <button type="button" key={d.id} className="ufs-scelta bx-disp" aria-pressed={isActive} disabled={!haSpazio} onClick={() => setSelDispositivo(isActive ? null : d.id)} style={{ "--c": d.colore }}>
                  <span className={"bx-campione" + (d.slot === 1 ? " doppio" : "")} aria-hidden="true"><Icona nome={d.emoji} size={14} colore="currentColor" /></span>
                  <span className="bx-disp-t"><b>{d.label}</b><small>{d.tipo} · {NOMI_FIN_M45[d.fin]} · {d.slot === 1 ? "1 Modul45" : "½ Modul45"}{!haSpazio ? " · non c'è più posto" : ""}</small></span>
                  {d.codice ? <CodicePill codice={d.codice} piccolo /> : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {settiVivi > 0 && (
        <div className="bx-avviso">
          <Icona nome="consiglio" size={16} />
          <span><b>Serve il setto separatore</b>: {settiVivi} {settiVivi > 1 ? "coppie" : "coppia"} energia/dati vicine. Aggiunto al riepilogo ({settiVivi} × ART. 7408693).</span>
        </div>
      )}

      <div className="bx-azioni">
        <button type="button" className="bx-btn primario" onClick={() => onConferma(getRigheDispositivi())}>Conferma i dispositivi</button>
        <button type="button" className="bx-btn" onClick={onAnnulla}>Salta</button>
      </div>
    </section>
  );
}
function Riepilogo({ righe, altezza, estensioni, piedini, colore, onReset, onAddToCart, sistemaLabel, sistemaKey, boxScelto }) {
  const [statoBox, setStatoBox] = useState("idle");
  const [righeDispositivi, setRigheDispositivi] = useState([]);
  const [piediniAperti, setPiediniAperti] = useState(false);
  const [quante, setQuante] = useState(1);
  const [copiata, setCopiata] = useState(false);
  const { isMobile } = useM();
  const nTorrette = Math.max(1, parseInt(quante, 10) || 1);
  const conCodice = (r) => { const c = cleanCode(r.codice); return c && c !== "—" && c !== "N/D"; };
  const qtaRiga = (r) => (conCodice(r) ? nTorrette * (parseInt(r.qty, 10) || 1) : null);

  const handleConfermaDispositivi = (rd) => { setRigheDispositivi(rd); setStatoBox("done"); };
  const righeFinali = statoBox === "done" && righeDispositivi.length > 0 ? [...righe, ...righeDispositivi] : righe;
  const boxLayout = getBoxLayout(boxScelto);
  const haLayoutBox = !!boxLayout;

  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:12 }}>
        <div style={{ width:4, height:20, background:"#f39b00", borderRadius:2 }} />
        <div style={{ fontSize: isMobile ? 11 : 13, fontWeight:800, color:"#282a31", letterSpacing:1, textTransform:"uppercase" }}>Riepilogo articoli</div>
        <label style={{ marginLeft:"auto", display:"flex", alignItems:"center", gap:6, fontSize:13, color:"#41525d" }}>Quante torrette così?
          <input type="number" min="1" max="999" inputMode="numeric" value={quante} onChange={e => setQuante(e.target.value)} onBlur={() => setQuante(nTorrette)} style={{ width:64, padding:"5px 8px", border:"1px solid #c5d9de", borderRadius:2, fontSize:14, background:"#fff", color:"#282a31" }} /></label>
      </div>

      {/* Tabella — intestazione solo su desktop */}
      <div style={{ border:"1px solid #e0e0e0", borderRadius:2, overflow:"hidden" }}>
        {!isMobile && (
          <div style={{ background:"#f5f5f5", display:"grid", gridTemplateColumns:"1fr 150px 64px 1fr", padding:"8px 16px", fontSize:11, fontWeight:700, color:"#888", letterSpacing:1, textTransform:"uppercase" }}>
            <span>Componente</span><span style={{textAlign:"center"}}>Codice</span><span style={{textAlign:"center"}}>Q.tà</span><span>Note</span>
          </div>
        )}
        {righeFinali.map((r, i) => <RigaTabella key={i} label={r.label} codice={r.codice} nota={r.nota} bg={r.bg} qta={qtaRiga(r)} />)}
      </div>

      {altezza && (
        <div className="bx-info"><Icona nome="altezza" size={16} /><span>Altezza regolabile: <b>{altezza}</b></span></div>
      )}

      {estensioni && estensioni.length > 0 && (
        <div style={{ marginTop:14 }}>
          <div style={{ fontSize:10, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:6 }}>Accessori opzionali — aumento altezza</div>
          <div style={{ fontSize:12, color:"#7a4b00", marginBottom:6 }}>⚠ davanti a un codice = da verificare sul listino OBO prima di ordinare.</div>
          {estensioni.map((e, i) => (
            <div key={i} style={{ background:"#f5f5f5", border:"1px solid #EEE", padding:"7px 12px", marginBottom:4, display:"flex", alignItems:"center", gap:10, borderRadius:2 }}>
              <CodicePill codice={e.codice} />
              <span style={{ fontSize:12, color:"#555" }}>{e.desc}</span>
            </div>
          ))}
        </div>
      )}

      {/* PIEDINI ALTERNATIVI — solo per CASS_LIV */}
      {piedini && piedini.length > 0 && (
        <div style={{ marginTop:14 }}>
          <button onClick={() => setPiediniAperti(v => !v)}
            style={{ width:"100%", background:"#F3F8FF", border:"1px solid #BBDEFB", borderRadius: piediniAperti ? "3px 3px 0 0" : 3, padding:"9px 14px", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8 }}>
            <div style={{ display:"flex", alignItems:"center", gap:8 }}>
              <Icona nome="altezza" size={15} colore="#41525d" />
              <span style={{ fontSize:10, fontWeight:700, color:"#1565C0", letterSpacing:1.5, textTransform:"uppercase" }}>
                Piedini alternativi (opzionale)
              </span>
              <span style={{ fontSize:10, color:"#555", fontWeight:400, textTransform:"none", letterSpacing:0 }}>
                — sostituire se l'altezza di livellamento richiesta supera il range standard
              </span>
            </div>
            <span style={{ fontSize:13, color:"#1565C0", transform: piediniAperti?"rotate(180deg)":"none", transition:"transform 0.2s", display:"inline-block", flexShrink:0 }}>▾</span>
          </button>
          {piediniAperti && (
            <div style={{ border:"1px solid #BBDEFB", borderTop:"none", borderRadius:"0 0 3px 3px", overflow:"hidden" }}>
              {!isMobile && (
                <div style={{ display:"grid", gridTemplateColumns:"130px 1fr 120px", padding:"6px 14px", background:"#E3F2FD", fontSize:9, fontWeight:700, color:"#1565C0", letterSpacing:1.5, textTransform:"uppercase" }}>
                  <span>Codice</span><span>Tipo / Range</span><span>Livellamento</span>
                </div>
              )}
              {piedini.map((p, i) => (
                isMobile ? (
                  <div key={i} style={{ padding:"9px 14px", borderTop: i>0?"1px solid #E3F2FD":"none", background:"white", display:"flex", alignItems:"center", gap:10 }}>
                    <CodicePill codice={p.codice} />
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:12, fontWeight:600, color:"#282a31" }}>{p.tipo}</div>
                      <div style={{ fontSize:10, color:"#555" }}>{p.hMin}–{p.hMax}mm</div>
                    </div>
                  </div>
                ) : (
                  <div key={i} style={{ display:"grid", gridTemplateColumns:"130px 1fr 120px", padding:"9px 14px", borderTop: i>0?"1px solid #EEF5FF":"none", background: i%2===0?"white":"#F8FBFF", alignItems:"center" }}>
                    <CodicePill codice={p.codice} />
                    <span style={{ fontSize:12, color:"#282a31", fontWeight:500 }}>{p.tipo} — {p.desc}</span>
                    <span style={{ fontSize:12, color:"#1565C0", fontWeight:700 }}>{p.hMin}–{p.hMax}mm</span>
                  </div>
                )
              ))}
            </div>
          )}
        </div>
      )}

      {haLayoutBox && statoBox === "idle" && (
        <div className="bx-invito">
          <div><b>Vuoi scegliere i dispositivi nel box?</b><small>Facoltativo: prese, interruttori, USB, HDMI, antenna, dati RJ45, ciechi (tutti i frutti Modul45).</small></div>
          <button type="button" className="bx-btn primario" onClick={() => setStatoBox("configuring")}><Icona nome="configura" size={16} />Configura il box</button>
        </div>
      )}
      {haLayoutBox && statoBox === "configuring" && (
        <ConfiguratoreBox key={`${boxLayout.label}-${boxLayout.mezziPerFila}`} layout={boxLayout} colore={colore} onConferma={handleConfermaDispositivi} onAnnulla={() => setStatoBox("idle")} />
      )}
      {haLayoutBox && statoBox === "done" && (
        <div className="bx-invito fatto">
          <div><b>Dispositivi nel box: {righeDispositivi.length} {righeDispositivi.length === 1 ? "articolo" : "articoli"}</b><small>Sono nel riepilogo qui sopra.</small></div>
          <button type="button" className="bx-btn" onClick={() => setStatoBox("configuring")}><Icona nome="modifica" size={15} />Modifica</button>
        </div>
      )}

      {typeof location !== "undefined" && /[?&]dev\b/.test(location.search) && <DevLegenda righe={righe} sistemaKey={sistemaKey} />}

      <div className="bx-azioni grandi">
        {/* la distinta con le quantità si scarica o si copia subito, senza passare dal carrello */}
        {typeof window !== "undefined" && window.oboDistintaExcel && (
          <button type="button" className="bx-btn primario" onClick={() => window.oboDistintaExcel([{ label: sistemaLabel, righe: righeFinali, altezza, qta: nTorrette, stanza: "" }])}>Scarica distinta Excel</button>
        )}
        <button type="button" className="bx-btn" onClick={() => {
          // tabella con le intestazioni: incollata in Excel o in una mail si capisce che cosa sono i numeri (richiesta ufficio 04/12/2026)
          const testo = ["Codice\tQuantità\tDescrizione articolo\tComponente", ...righeFinali.filter(conCodice).map(r => `${cleanCode(r.codice)}\t${qtaRiga(r)}\t${nomeObo(r.codice, r.label)}\t${r.label}`)].join("\n");
          const fatto = () => { setCopiata(true); setTimeout(() => setCopiata(false), 2000); };
          if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(testo).then(fatto).catch(() => {});
          else { const ta = document.createElement("textarea"); ta.value = testo; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); fatto(); } catch (e) { /* niente */ } ta.remove(); }
        }}>{copiata ? "✓ Copiata" : "Copia codici e quantità"}</button>
        {onAddToCart && (
          <button type="button" className="bx-btn" onClick={() => onAddToCart(righeFinali, sistemaLabel, altezza, nTorrette)}><Icona nome="carrello" size={18} />Aggiungi al carrello</button>
        )}
        <button type="button" className="bx-btn" onClick={onReset}>Ricomincia questa configurazione</button>
      </div>
    </div>
  );
}


function AccessorioCheckbox({ acc, checked, onChange, colore, radio = false }) {
  const { isMobile } = useM();
  return (
    <button onClick={() => onChange(acc.codice)}
      style={{ background: checked?`${colore}0D`:"white", border:`2px solid ${checked?colore:"#c5d9de"}`, padding: isMobile ? "9px 12px" : "11px 16px", textAlign:"left", cursor:"pointer", transition:"all 0.12s", borderRadius:2, display:"flex", alignItems:"center", gap:10, width:"100%" }}>
      <div style={{ width:16, height:16, borderRadius: radio?"50%":3, flexShrink:0, border:`2px solid ${checked?colore:"#c5d9de"}`, background:checked?colore:"white", display:"flex", alignItems:"center", justifyContent:"center" }}>
        {checked && !radio && <span style={{ color:"white", fontSize:10, fontWeight:900 }}>✓</span>}
        {checked && radio  && <div style={{ width:5, height:5, borderRadius:"50%", background:"white" }} />}
      </div>
      <div style={{ flex:1 }}>
        <div style={{ fontSize: isMobile ? 12 : 13, fontWeight:checked?700:500, color:"#282a31" }}>{acc.tipo}</div>
        <div style={{ fontSize:10, color:"#666", marginTop:1 }}>{acc.desc}</div>
      </div>
      <CodicePill codice={acc.codice} />
    </button>
  );
}


function StepRigaGruppi({ s, colore, fam, onReset, onAddToCart, sistemaKey }) {
  const [selGruppo, setSelGruppo]   = useState(null);
  const [selUscita, setSelUscita]   = useState(null);
  const [selRiga,   setSelRiga]     = useState(null);
  const [selPav,    setSelPav]      = useState(null);
  const [selBox,    setSelBox]      = useState(null);
  const [selScatola,setSelScatola]  = useState(null);
  const [accH,      setAccH]        = useState(false);
  const [accInterni, setAccInterni]  = useState([]);

  const LABEL_USCITA = {
    "laterale":     "Uscita cavi laterale",
    "tubo":         "Tubo telescopico",
    "cieco":        "Coperchio cieco",
    "angel-hair":   "Uscita cavi con spazzola",
    "laterale-vt2": "Tubo telescopico centrale (VT2)",
  };

  const gruppo = s.gruppi[selGruppo] ?? null;

  // Uscite distinte nel gruppo corrente
  const usciteDisponibili = gruppo?.righe
    ? [...new Set(gruppo.righe.map(r => r.uscita).filter(Boolean))]
    : [];
  const hasUscitaStep = usciteDisponibili.length > 1;
  const righeFiltrate = hasUscitaStep && selUscita
    ? gruppo.righe.filter(r => r.uscita === selUscita)
    : gruppo?.righe ?? [];

  const riga   = righeFiltrate[selRiga] ?? null;
  const hasAccH        = !!s.accessorio_h;
  const hasAccInterni  = !!(s.accessori_interni?.length);
  const hasBFGlobale   = !!s.box_fisso_globale;
  const hasScatolaSist = !!s.scatola_massetto;

  const toggleAccInterno = (codice) => setAccInterni(prev => prev.includes(codice) ? prev.filter(c => c !== codice) : [...prev, codice]);

  const handleGruppo  = (i) => { setSelGruppo(i); setSelUscita(null); setSelRiga(null); setSelPav(null); setSelBox(null); setSelScatola(null); setAccH(false); setAccInterni([]); };
  const handleUscita  = (u) => { setSelUscita(u); setSelRiga(null);   setSelPav(null);  setSelBox(null); setSelScatola(null); setAccH(false); setAccInterni([]); };
  const handleRiga    = (i) => { setSelRiga(i);   setSelPav(null);    setSelBox(null);  setSelScatola(null); setAccH(false); setAccInterni([]); };
  const handlePav     = (p) => { setSelPav(p);    setSelBox(null);    setSelScatola(null); };
  const handleBox     = (c) => { setSelBox(c);    setSelScatola(null); };
  const [frutti] = useContext(FruttiCtx);
  useEffect(() => { const b = gruppo?.box?.find(x => x.codice === selBox); if (b && !okFrutti(b, frutti)) handleBox(null); }, [frutti]);

  // hasBoxLibero = gruppo con box a scelta (id VUOTA oppure qualsiasi gruppo con .box e senza .box_fisso)
  const hasBoxLibero    = !!(gruppo?.box && !gruppo?.box_fisso);
  // con un solo pavimento (seminato: solo massetto) selPav resta vuoto: conta il pavimento effettivo, altrimenti la scatola scelta non entra nella distinta
  const hasScatola      = (selPav ?? (s.pavimenti?.length === 1 ? s.pavimenti[0] : null)) === "massetto";
  const boxScelto       = hasBoxLibero ? gruppo?.box?.find(b => b.codice === selBox) : null;

  // Box per configuratore dispositivi
  const boxPerConf = (() => {
    if (boxScelto) return boxScelto;
    if (gruppo?.box_fisso) return gruppo.box_fisso;
    if (s.box_fisso_globale) {
      // GES R2: MT R2 1-1 con eventuale MP R2 2C (2 keystone dati agli slot 4 e 5)
      if (s.box_fisso_globale.tipo === "MT R2 1-1") {
        const haKeystone = accInterni.includes("7408806"); // MP R2 2C
        return {
          ...s.box_fisso_globale,
          tipo: haKeystone ? "MT R2 1-1+2C" : "MT R2 1-1",
          slotFissi: haKeystone
            ? [{ idx: 4, label: "Keystone", colore: "#2E7D32", emoji: "dati" },
               { idx: 5, label: "Keystone", colore: "#2E7D32", emoji: "dati" }]
            : [],
        };
      }
      return s.box_fisso_globale;
    }
    return null;
  })();

  // Scatole filtrate per dim della riga (se la riga ha .dim), altrimenti tutte
  const rigaDim = riga?.dim ?? null;
  const scatoleFiltrate = gruppo?.scatole_massetto
    ? (rigaDim ? gruppo.scatole_massetto.filter(sc => sc.dim === rigaDim) : gruppo.scatole_massetto)
    : [];

  const scatolaSelta    = hasScatola && scatoleFiltrate.length > 0 ? scatoleFiltrate.find(sc => sc.codice === selScatola) : null;
  const scatolaFissa    = hasScatola && !hasBoxLibero ? gruppo?.scatola_massetto : null;

  // Se il sistema ha un solo pavimento (es. solo massetto), lo pre-selezioniamo
  const soloPavimento   = s.pavimenti?.length === 1 ? s.pavimenti[0] : null;
  const pavEffettivo    = selPav ?? soloPavimento;

  // Accessorio obbligatorio per uscita cavi (es. coperchio tubo seminato)
  const accPerUscita = riga?.uscita ? gruppo?.accessorio_obbligatorio_per_uscita?.[riga.uscita] : null;

  // Altezza effettiva — logica speciale per SEMINATO (cassetta: 73–113 + 12,5 fisso)
  const hasDimRiga = !!rigaDim;
  const getAltezza = () => {
    if (!pavEffettivo || !gruppo) return null;
    if (hasDimRiga && scatolaSelta) {
      // Seminato: altezza totale = (73–113) + 12.5 + h_scatola
      const hMin = Math.round(73 + 12.5 + scatolaSelta.h_min);
      const hMax = Math.round(113 + 12.5 + scatolaSelta.h_max);
      return `${hMin}–${hMax} mm`;
    }
    if (hasBoxLibero) {
      if (pavEffettivo === "flottante" && boxScelto) return `min. ${boxScelto.altezza_min}mm`;
      if (pavEffettivo === "massetto" && boxScelto && scatolaSelta) {
        const minEff = Math.max(boxScelto.altezza_min, scatolaSelta.h_min);
        return `${minEff}–${scatolaSelta.h_max}mm`;
      }
      return gruppo.altezze?.flottante ?? null;
    }
    return gruppo.altezze?.[pavEffettivo] ?? null;
  };

  // Costruisci righe riepilogo
  const getRigheRiepilogo = () => {
    if (!riga || !gruppo) return null;
    if (!pavEffettivo) return null;
    // Per sistemi con dim (seminato): serve la scatola per completare
    const needsScatolaDim = hasDimRiga && pavEffettivo === "massetto" && scatoleFiltrate.length > 0;
    if (hasDimRiga && hasBoxLibero && !selBox) return null;
    if (needsScatolaDim && !selScatola) return null;
    // Per sistemi con box libero classico: serve box + scatola
    const needsScatola = hasBoxLibero && !hasDimRiga && pavEffettivo === "massetto" && scatoleFiltrate.length > 0;
    if (hasBoxLibero && !hasDimRiga && (!selBox || (needsScatola && !selScatola))) return null;

    const rows = [];
    rows.push({ label: "Torretta", codice: riga.codice, nota: riga.label, bg: "white" });

    // Accessorio obbligatorio per tipo uscita (es. coperchio tubo seminato)
    if (accPerUscita) {
      rows.push({ label: `${accPerUscita.tipo}${accPerUscita.qty > 1 ? ` ×${accPerUscita.qty}` : ""} (obbligatorio)`, codice: accPerUscita.codice, nota: accPerUscita.desc, bg: "#FFF8E1", qty: accPerUscita.qty || 1 });
    }

    // Box fisso a livello sistema (comune a tutti i gruppi, es. GES R2)
    if (hasBFGlobale) {
      const bf = s.box_fisso_globale;
      rows.push({ label: "Box portafrutti", codice: bf.codice, nota: `${bf.tipo} – ${bf.desc}`, bg: "#f0f5f6" });
    }

    // Accessori interni opzionali a livello sistema
    if (hasAccInterni) {
      s.accessori_interni.filter(a => accInterni.includes(a.codice)).forEach(a =>
        rows.push({ label: "Accessorio interno", codice: a.codice, nota: `${a.tipo} – ${a.desc}`, bg: "#F0F7FF" })
      );
    }

    // Scatola massetto a livello sistema (obbligatoria se massetto)
    if (hasScatolaSist && pavEffettivo === "massetto") {
      const sc = s.scatola_massetto;
      rows.push({ label: "Scatola massetto (obbligatoria)", codice: sc.codice, nota: `${sc.tipo} – ${sc.desc}`, bg: "#FFF8E1" });
    }

    if (gruppo.box_fisso) {
      rows.push({ label: "Box portafrutti", codice: gruppo.box_fisso.codice || "—", nota: `${gruppo.box_fisso.tipo} – ${gruppo.box_fisso.desc}`, bg: "#f0f5f6" });
    }
    if (gruppo.accessorio_obbligatorio) {
      const a = gruppo.accessorio_obbligatorio;
      rows.push({ label: `${a.tipo}${a.qty > 1 ? ` ×${a.qty}` : ""} (obbligatorio)`, codice: a.codice, nota: a.nota, bg: "#FFF8E1", qty: a.qty || 1 });
    }
    if (boxScelto) {
      rows.push({ label: "Box portafrutti", codice: boxScelto.codice, nota: `${boxScelto.tipo} – ${boxScelto.desc}`, bg: "#f0f5f6" });
      const accPerBox = gruppo.accessorio_obbligatorio_per_box?.[boxScelto.codice];
      if (accPerBox) {
        rows.push({ label: `${accPerBox.tipo} ×${accPerBox.qty} (obbligatorio)`, codice: accPerBox.codice, nota: accPerBox.desc, bg: "#FFF8E1", qty: accPerBox.qty || 1 });
      }
    }
    if (scatolaFissa) {
      rows.push({ label: "Scatola massetto", codice: scatolaFissa.codice, nota: `${scatolaFissa.tipo} – ${scatolaFissa.desc}`, bg: "white" });
    }
    if (scatolaSelta) {
      rows.push({ label: "Scatola massetto", codice: scatolaSelta.codice, nota: `${scatolaSelta.tipo} – ${scatolaSelta.desc}`, bg: "white" });
      // accessorio che va sempre ordinato con quella scatola (richiesta ufficio 04/12/2026: UZD250-4 80–160 + coperchio di montaggio 250)
      const conScatola = CON_SCATOLA[scatolaSelta.codice];
      if (conScatola) rows.push({ label: "Coperchio di montaggio", codice: conScatola.codice, nota: `${conScatola.tipo} – obbligatorio con ${scatolaSelta.tipo} (${conScatola.qty} pz)`, bg: "#FFF8E1", qty: conScatola.qty });
    }
    if (gruppo.accessorio_sempre) {
      const a = gruppo.accessorio_sempre;
      rows.push({ label: `${a.tipo} (sempre obbligatorio)`, codice: a.codice, nota: a.desc, bg: "#FFF3E0" });
    }
    if (hasAccH && accH) {
      const a = s.accessorio_h;
      rows.push({ label: "Accessorio altezza", codice: a.codice, nota: `${a.tipo} – ${a.desc}`, bg: "#F5FFF0" });
    }
    return rows;
  };

  const righeRiepilogo = getRigheRiepilogo();

  return (
    <div>
      <GalleriaSistema sistemaKey={sistemaKey} famigliaId={s.famiglia} nome={s.label} />
      <VistaComposta pavimento={pavEffettivo} box={boxScelto || gruppo?.box_fisso || s.box_fisso_globale || null} sistema={s.label} />
      {/* SCHEDA TECNICA */}
      <div style={{ background:"white", border:"1px solid #e0e0e0", padding:"16px 20px", marginBottom:20, display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(155px,1fr))", gap:12, borderRadius:3 }}>
        {[ {l:"Forma",v:s.forma},{l:"Dimensioni",v:s.dimensione},{l:"IP chiuso",v:s.ip_chiuso},{l:"Carico",v:s.carico},{l:"Riv. max",v:s.rivestimento_max} ].map((it,i)=>(
          <div key={i}>
            <div style={{ fontSize:10, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:2 }}>{it.l}</div>
            <div style={{ fontSize:14, fontWeight:700, color:colore }}>{it.v}</div>
          </div>
        ))}
      </div>

      {/* A — GRUPPO */}
      <div style={{ marginBottom:20 }}>
        <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:10 }}>Tipo di configurazione</div>
        <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
          {s.gruppi.map((g, i) => (
            <button key={i} onClick={() => handleGruppo(i)}
              style={{ background:selGruppo===i?`${colore}12`:"white", border:`2px solid ${selGruppo===i?colore:"#c5d9de"}`, padding:"14px 18px", textAlign:"left", cursor:"pointer", transition:"all 0.12s", borderRadius:2 }}>
              <div style={{ display:"flex", alignItems:"center", gap:12 }}>
                <div style={{ width:18, height:18, borderRadius:"50%", border:`2px solid ${selGruppo===i?colore:"#c5d9de"}`, background:selGruppo===i?colore:"white", flexShrink:0 }} />
                <div>
                  <div style={{ fontSize:14, fontWeight:selGruppo===i?700:500, color:"#282a31" }}>{g.label}</div>
                  <div style={{ fontSize:11, color:"#666", marginTop:3 }}>{g.sottotitolo}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* B — USCITA CAVI (solo se il gruppo ha più varianti di uscita) */}
      {selGruppo !== null && hasUscitaStep && (
        <div style={{ marginBottom:20 }}>
          <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:10 }}>Tipo di uscita cavi</div>
          <SceltaUscita uscite={usciteDisponibili} sel={selUscita} onSel={handleUscita} etichette={LABEL_USCITA} righe={gruppo.righe} />
        </div>
      )}

      {/* B/C — TORRETTA (filtrata per uscita se selezionata) */}
      {selGruppo !== null && (!hasUscitaStep || selUscita !== null) && (
        <div style={{ marginBottom:20 }}>
          <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:10 }}>Scegli la torretta</div>
          <ElencoTorrette righe={righeFiltrate} sel={selRiga} onSel={handleRiga} />
        </div>
      )}

      {/* C/D — PAVIMENTO (solo se più di un pavimento disponibile) */}
      {selRiga !== null && !soloPavimento && (
        <div style={{ marginBottom:20 }}>
          <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:10 }}>Tipo di pavimento</div>
          <SceltaPavimento pavimenti={s.pavimenti} sel={selPav} onSel={handlePav} />
        </div>
      )}

      {/* C nota: se solo massetto, mostrare avviso */}
      {selRiga !== null && soloPavimento && (
        <div style={{ marginBottom:20, background:"#F3F8FF", border:"1px solid #BBDEFB", padding:"10px 14px", borderRadius:2, fontSize:12, color:"#1565C0" }}>
          <Icona nome="massetto" size={15} stile={{ verticalAlign: "-3px", marginRight: 6 }} />Questo sistema è installabile <strong>solo su massetto</strong>.
        </div>
      )}

      {/* D — BOX portafrutti (tutti i sistemi con box libero) */}
      {hasBoxLibero && selRiga !== null && (selPav !== null || soloPavimento) && (
        <div style={{ marginBottom:20 }}>
          <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:10 }}>
            Scegli il box portafrutti
          </div>
          <SceltaFrutti box={gruppo.box} />
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {gruppo.box.filter(b => okFrutti(b, frutti)).map(b => (
              <button key={b.codice} onClick={() => handleBox(b.codice)}
                style={{ background:selBox===b.codice?`${colore}12`:"white", border:`2px solid ${selBox===b.codice?colore:"#c5d9de"}`, padding:"12px 16px", textAlign:"left", cursor:"pointer", transition:"all 0.12s", borderRadius:2, display:"flex", alignItems:"center", gap:12 }}>
                <div style={{ width:16, height:16, borderRadius:"50%", border:`2px solid ${selBox===b.codice?colore:"#c5d9de"}`, background:selBox===b.codice?colore:"white", flexShrink:0 }} />
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:13, fontWeight:selBox===b.codice?700:500, color:"#282a31" }}>{b.tipo} — {b.desc}</div>
                  <div style={{ fontSize:11, color:"#666" }}>{b.nota}</div>
                </div>
                <CodicePill codice={b.codice} />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* E — SCATOLA MASSETTO classica (box libero, scatole non filtrate per dim) */}
      {hasBoxLibero && !hasDimRiga && selBox && pavEffettivo === "massetto" && scatoleFiltrate.length > 0 && (
        <div style={{ marginBottom:20 }}>
          <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:6 }}>Scatola massetto</div>
          <div style={{ fontSize:11, color:"#666", marginBottom:10 }}>
            Scegli in base all'altezza disponibile in cantiere. Min. effettivo = max(altezza box, h_min scatola).
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {scatoleFiltrate.map(sc => {
              const minEff = Math.max(boxScelto?.altezza_min ?? 0, sc.h_min);
              const disabled = boxScelto && sc.h_max < boxScelto.altezza_min;
              return (
                <button key={sc.codice} onClick={() => !disabled && setSelScatola(sc.codice)}
                  style={{ background:selScatola===sc.codice?`${colore}12`:disabled?"#e4ebed":"white", border:`2px solid ${selScatola===sc.codice?colore:"#c5d9de"}`, padding:"12px 16px", textAlign:"left", cursor:disabled?"not-allowed":"pointer", opacity:disabled?0.45:1, transition:"all 0.12s", borderRadius:2, display:"flex", alignItems:"center", gap:12 }}>
                  <div style={{ width:16, height:16, borderRadius:"50%", border:`2px solid ${selScatola===sc.codice?colore:"#c5d9de"}`, background:selScatola===sc.codice?colore:"white", flexShrink:0 }} />
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:selScatola===sc.codice?700:500, color:disabled?"#7694a4":"#282a31" }}>{sc.tipo} — {sc.desc}</div>
                    {!disabled && <div style={{ fontSize:11, color:"#666" }}>Altezza effettiva: {minEff}–{sc.h_max}mm</div>}
                    {disabled && <div style={{ fontSize:11, color:"#c0392b" }}>Non compatibile con {boxScelto?.tipo}</div>}
                  </div>
                  <CodicePill codice={sc.codice} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* D — SCATOLA MASSETTO seminato (logica dim: filtrata per dim riga, senza dipendenza da box) */}
      {hasDimRiga && selBox && pavEffettivo === "massetto" && scatoleFiltrate.length > 0 && (
        <div style={{ marginBottom:20 }}>
          <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:6 }}>
            Scatola massetto{" "}
            <span style={{ fontWeight:400, color:"#888", fontSize:10, letterSpacing:0, textTransform:"none" }}>
              dim. {rigaDim} — altezza totale = 73–113 mm (cassetta) + 12,5 mm + h scatola
            </span>
          </div>
          <div style={{ fontSize:11, color:"#666", marginBottom:10 }}>
            Scegli in base all'altezza totale disponibile in cantiere.
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {scatoleFiltrate.map(sc => {
              const hTotMin = Math.round(73 + 12.5 + sc.h_min);
              const hTotMax = Math.round(113 + 12.5 + sc.h_max);
              return (
                <button key={sc.codice} onClick={() => setSelScatola(sc.codice)}
                  style={{ background:selScatola===sc.codice?`${colore}12`:"white", border:`2px solid ${selScatola===sc.codice?colore:"#c5d9de"}`, padding:"12px 16px", textAlign:"left", cursor:"pointer", transition:"all 0.12s", borderRadius:2, display:"flex", alignItems:"center", gap:12 }}>
                  <div style={{ width:16, height:16, borderRadius:"50%", border:`2px solid ${selScatola===sc.codice?colore:"#c5d9de"}`, background:selScatola===sc.codice?colore:"white", flexShrink:0 }} />
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:selScatola===sc.codice?700:500, color:"#282a31" }}>{sc.tipo} — {sc.desc}</div>
                    <div style={{ fontSize:11, color:"#666" }}>Altezza totale sistema: {hTotMin}–{hTotMax} mm</div>
                  </div>
                  <CodicePill codice={sc.codice} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ACC INTERNI — opzionali a livello sistema, checkbox multi */}
      {hasAccInterni && righeRiepilogo && (
        <div style={{ marginBottom:20 }}>
          <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>
            Accessori interni{" "}
            <span style={{ fontSize:10, fontWeight:400, color:"#888", letterSpacing:0, textTransform:"none" }}>(opzionali)</span>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {s.accessori_interni.map(acc => (
              <AccessorioCheckbox key={acc.codice} acc={acc} checked={accInterni.includes(acc.codice)} onChange={toggleAccInterno} colore={colore} />
            ))}
          </div>
        </div>
      )}

      {/* ACC H — opzionale, appare quando il riepilogo è pronto */}
      {hasAccH && righeRiepilogo && (
        <div style={{ marginBottom:20 }}>
          <div className="ufs-passo" style={{ fontSize:12, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>
            Accessorio altezza{" "}
            <span style={{ fontSize:10, fontWeight:400, color:"#888", letterSpacing:0, textTransform:"none" }}>(opzionale — solo se serve maggiore altezza)</span>
          </div>
          <div style={{ fontSize:11, color:"#666", marginBottom:10 }}>
            Con {s.accessorio_h.tipo} si estende il range di +10÷+60 mm aggiuntivi.
          </div>
          <AccessorioCheckbox
            acc={s.accessorio_h}
            checked={accH}
            onChange={() => setAccH(v => !v)}
            colore={colore}
          />
        </div>
      )}

      {/* RIEPILOGO */}
      {righeRiepilogo && (
        <Riepilogo key={`r-${boxPerConf?.codice || boxPerConf?.tipo || "nessun-box"}`} righe={righeRiepilogo} altezza={getAltezza()} estensioni={s.estensioni} colore={colore} onReset={onReset} onAddToCart={onAddToCart} sistemaLabel={s.label} sistemaKey={sistemaKey} boxScelto={boxPerConf} />
      )}
    </div>
  );
}

// ── Checkbox accessorio opzionale ────────────────────────────────
// ── Configuratore standard (sistemi senza gruppi) ─────────────────
function StepRiga({ sistemaKey, onBack, onReset, onAddToCart }) {
  const [selectedRiga,      setSelectedRiga]      = useState(null);
  const [selectedPav,       setSelectedPav]       = useState(null);
  const [selectedBox,       setSelectedBox]       = useState(null);
  const [selUscita,         setSelUscita]         = useState(null);
  const [selScatola,        setSelScatola]        = useState(null);
  const [accInterni,        setAccInterni]        = useState([]);
  const [accHSelezionato,   setAccHSelezionato]   = useState(false);
  const [noteAperte,        setNoteAperte]        = useState(false);
  const { isMobile } = useM();

  const s      = DB[sistemaKey];
  const colore = getColore(sistemaKey);
  const fam    = getFamiglia(sistemaKey);

  // Se sistema usa logica "gruppi", delega a StepRigaGruppi
  if (s.tipo === "gruppi") {
    return (
      <div>
        <button onClick={onBack} style={{ background:"none", border:"none", color:"#F39B00", cursor:"pointer", fontSize:13, padding:"0 0 16px", fontWeight:600 }}>← Torna ai modelli</button>
        <div style={{ marginBottom:24 }}>
          <div style={{ fontSize:13, color:"#F39B00", fontWeight:700, letterSpacing:3, textTransform:"uppercase", marginBottom:4 }}>Step 3 di 3 — {fam.label}</div>
          <div style={{ display:"flex", alignItems:"flex-start", gap:20 }}>
            {SISTEMA_IMG[sistemaKey] && (
              <img referrerPolicy="no-referrer" src={SISTEMA_IMG[sistemaKey]} alt={s.label}
                style={{ width:90, height:90, objectFit:"contain", background:"#f5f5f5", borderRadius:4, flexShrink:0, border:"1px solid #eee" }}
                onError={e => { e.target.style.display = "none"; }}
              />
            )}
            <div>
              <h2 style={{ fontSize:30, fontWeight:900, color:"#282a31", margin:"0 0 6px" }}>{s.label}</h2>
              {SISTEMA_DESC[sistemaKey] && (
                <p style={{ fontSize:13, color:"#333", margin:0, maxWidth:540, lineHeight:1.55 }}>{SISTEMA_DESC[sistemaKey]}</p>
              )}
            </div>
          </div>
        </div>
        <StepRigaGruppi s={s} colore={colore} fam={fam} onReset={onReset} onAddToCart={onAddToCart} sistemaKey={sistemaKey} />
      </div>
    );
  }

  // Uscite distinte disponibili nelle righe (se le righe hanno la prop .uscita)
  const LABEL_USCITA = {
    "laterale":     "Uscita cavi laterale",
    "tubo":         "Tubo telescopico",
    "cieco":        "Coperchio cieco",
    "angel-hair":   "Uscita cavi con spazzola",
    "laterale-vt2": "Tubo telescopico centrale (VT2)",
  };
  const usciteDisponibili = s.righe
    ? [...new Set(s.righe.map(r => r.uscita).filter(Boolean))]
    : [];
  const hasUscitaStep = usciteDisponibili.length > 1;
  const righeFiltrate = hasUscitaStep && selUscita
    ? s.righe.filter(r => r.uscita === selUscita)
    : s.righe;

  const handleUscita = (u) => { setSelUscita(u); setSelectedRiga(null); setSelectedPav(null); setSelectedBox(null); setSelScatola(null); setAccInterni([]); setAccHSelezionato(false); };
  const riga = righeFiltrate ? righeFiltrate[selectedRiga] : null;

  const handleRiga = (i) => { setSelectedRiga(i); setSelectedPav(null); setSelectedBox(null); setSelScatola(null); setAccInterni([]); setAccHSelezionato(false); };
  const handlePav  = (pav) => { setSelectedPav(pav); setSelectedBox(null); setSelScatola(null); setAccInterni([]); setAccHSelezionato(false); };

  const accEsclusivi = !!s.accessori_interni_esclusivi;
  const toggleAccInterno = (codice) => {
    if (accEsclusivi) {
      setAccInterni(prev => prev.includes(codice) ? [] : [codice]);
    } else {
      setAccInterni(prev => prev.includes(codice) ? prev.filter(c => c !== codice) : [...prev, codice]);
    }
  };

  const [frutti] = useContext(FruttiCtx);
  const boxDisponibili = s.box ? s.box.filter(b => (!selectedPav || b.pavimenti_ok.includes(selectedPav)) && okFrutti(b, frutti)) : [];
  useEffect(() => { const b = s.box?.find(x => x.codice === selectedBox); if (b && !okFrutti(b, frutti)) setSelectedBox(null); }, [frutti]);
  const hasBoxStep     = s.box && s.box.length > 0;
  const hasAccInterni  = s.accessori_interni && s.accessori_interni.length > 0;
  const hasAccH        = !!s.accessorio_h;

  const avviso = s.avviso_rotonda_flottante && riga?.forma === "rotonda" && selectedPav === "flottante"
    ? "⚠ Accessorio per pavimento flottante NON disponibile per la versione rotonda. Usare solo con massetto."
    : null;

  // Scatola a scelta (array) — usata da CASS_TEL — dichiarata prima di getAltezza che la usa
  const hasScatolaScelta = !!(s.scatole_massetto?.length);
  const scatolaSeltaTel  = hasScatolaScelta ? s.scatole_massetto.find(sc => sc.codice === selScatola) : null;

  const getAltezza = () => {
    if (!selectedPav || !s.altezze) {
      // CASS_TEL: calcola da scatola + riv_max riga
      if (hasScatolaScelta && scatolaSeltaTel && riga?.riv_max != null) {
        return `${scatolaSeltaTel.h_min + riga.riv_max}–${scatolaSeltaTel.h_max + riga.riv_max}mm`;
      }
      return null;
    }
    return s.altezze[selectedPav] ?? null;
  };

  const boxScelto       = s.box ? s.box.find(b => b.codice === selectedBox) : null;
  const scatolaMassetto = selectedPav === "massetto" && s.scatola_massetto ? s.scatola_massetto : null;

  // Accessorio obbligatorio legato al tipo di uscita — solo per CASS_TEL
  const ACC_USCITA_TEL = {
    "laterale": { codice: "7407995", tipo: "Uscita cavi inox",  desc: "Art. 7407995 — obbligatorio con uscita laterale" },
    "tubo":     { codice: "7428140", tipo: "Coperchio TUK2 GV", desc: "Art. 7428140 — obbligatorio con tubo telescopico" },
    "cieco":    null,
  };
  const accUscitaTel = sistemaKey === "CASS_TEL" && riga?.uscita
    ? (ACC_USCITA_TEL[riga.uscita] ?? null)
    : null;

  // Box per configuratore dispositivi con gestione keystone UDHOME-ONE e UDHOME2
  const boxPerConf = (() => {
    if (boxScelto) return boxScelto;
    if (s.box?.[0]) return s.box[0];
    if (sistemaKey === "UDHOME_ONE") {
      const haDTP  = accInterni.includes("7368494"); // DTP UH1 C — keystone dati
      const ha2M45 = accInterni.includes("7368485"); // MT UH1 2M45 — 2 Modul45
      if (ha2M45)  return { tipo: "UDHOME-ONE 2M", codice: null, slotFissi: [] };
      if (haDTP)   return { tipo: "UDHOME-ONE+K",  codice: null, slotFissi: [{ idx: 2, label: "Keystone", colore: "#2E7D32", emoji: "dati" }] };
      return { tipo: "UDHOME-ONE 1M", codice: null, slotFissi: [] };
    }
    if (sistemaKey === "UDHOME2") {
      const haDT = accInterni.includes("7368474"); // DT UH2 C — 2 keystone
      return {
        tipo: haDT ? "UDHOME2+K" : "UDHOME2", codice: null,
        slotFissi: haDT
          ? [{ idx: 4, label: "Keystone", colore: "#2E7D32", emoji: "dati" },
             { idx: 5, label: "Keystone", colore: "#2E7D32", emoji: "dati" }]
          : [],
      };
    }
    return null;
  })();

  // Il riepilogo appare dopo: uscita (se necessario) + torretta + pavimento + eventuale box + eventuale scatola
  const showRiepilogo = (!hasUscitaStep || selUscita !== null) &&
    selectedRiga !== null && (selectedPav !== null || s.pavimenti?.length === 1) &&
    (!hasBoxStep || selectedBox !== null) &&
    (!hasScatolaScelta || selScatola !== null) &&
    !avviso;

  // Lettera progressiva per le sezioni opzionali
  const letteraPav  = hasUscitaStep ? "B" : "A";
  const letteraBox  = hasUscitaStep ? (hasBoxStep ? "D" : "—") : (hasBoxStep ? "C" : "—");
  const letteraBase = hasUscitaStep ? (hasBoxStep ? "E" : "D") : (hasBoxStep ? "D" : "C");
  const letteraH    = hasUscitaStep ? (hasBoxStep ? "F" : "E") : (hasBoxStep ? "E" : "D");

  const getRigheRiepilogo = () => {
    if (!showRiepilogo || !riga) return [];
    const rows = [];
    rows.push({ label: "Torretta", codice: riga.codici?.[0] ?? riga.codice, nota: riga.label, bg: "white" });
    if (accUscitaTel) {
      rows.push({ label: `${accUscitaTel.tipo} (obbligatorio)`, codice: accUscitaTel.codice, nota: accUscitaTel.desc, bg: "#FFF8E1" });
    }
    // accessori obbligatori scritti nei dati del sistema (tabella condivisa): legati all'uscita dei cavi, oppure sempre compresi
    const accUscitaSis = riga.uscita ? s.accessorio_obbligatorio_per_uscita?.[riga.uscita] : null;
    if (accUscitaSis && accUscitaSis.codice !== accUscitaTel?.codice) {
      rows.push({ label: `${accUscitaSis.tipo} (obbligatorio)`, codice: accUscitaSis.codice, nota: accUscitaSis.desc, qty: accUscitaSis.qty || 1, bg: "#FFF8E1" });
    }
    if (s.accessorio_sempre) {
      rows.push({ label: `${s.accessorio_sempre.tipo} (obbligatorio)`, codice: s.accessorio_sempre.codice, nota: s.accessorio_sempre.desc, qty: s.accessorio_sempre.qty || 1, bg: "#FFF8E1" });
    }
    if (boxScelto) rows.push({ label: "Box portafrutti", codice: boxScelto.codice, nota: `${boxScelto.tipo} – ${boxScelto.desc}`, bg: "#f0f5f6" });
    if (s.box_note && riga?.uscita !== "cieco" && (!s.box || s.box.length === 0)) {
      rows.push({ label: "Box portafrutti", codice: "⚠ TBD", nota: s.box_note, bg: "#FFF3E0" });
    }
    if (scatolaMassetto) rows.push({ label: "Scatola massetto", codice: scatolaMassetto.codice, nota: `${scatolaMassetto.tipo} – ${scatolaMassetto.desc}`, bg: "white" });
    if (scatolaSeltaTel) {
      rows.push({ label: "Scatola massetto (obbligatoria)", codice: scatolaSeltaTel.codice, nota: `${scatolaSeltaTel.tipo} – ${scatolaSeltaTel.desc}`, bg: "#FFF8E1" });
    }
    if (selectedPav === "flottante") s.accessori_flottante?.forEach(a => rows.push({ label: "Accessorio flottante", codice: a.codice, nota: `${a.tipo} – ${a.desc}`, bg: "#F3F8FF" }));
    if (hasAccInterni) {
      s.accessori_interni.filter(a => accInterni.includes(a.codice)).forEach(a =>
        rows.push({ label: "Accessorio interno", codice: a.codice, nota: `${a.tipo} – ${a.desc}`, bg: "#F0F7FF" })
      );
    }
    if (hasAccH && accHSelezionato) {
      rows.push({ label: "Accessorio altezza", codice: s.accessorio_h.codice, nota: `${s.accessorio_h.tipo} – ${s.accessorio_h.desc}`, bg: "#F5FFF0" });
    }
    return rows;
  };

  return (
    <div>
      <button onClick={onBack} style={{ background:"none", border:"none", color:"#F39B00", cursor:"pointer", fontSize:13, padding:"0 0 12px", fontWeight:600 }}>← Torna ai modelli</button>

      {/* INTESTAZIONE */}
      <div style={{ marginBottom: isMobile ? 14 : 24 }}>
        <div style={{ fontSize:10, color:"#F39B00", fontWeight:700, letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>Step 3 di 3 — {fam.label}</div>
        <div style={{ display:"flex", alignItems:"flex-start", gap: isMobile ? 10 : 20 }}>
          {SISTEMA_IMG[sistemaKey] && !isMobile && (
            <img referrerPolicy="no-referrer" src={SISTEMA_IMG[sistemaKey]} alt={s.label}
              style={{ width:80, height:80, objectFit:"contain", background:"#f5f5f5", borderRadius:4, flexShrink:0, border:"1px solid #eee" }}
              onError={e => { e.target.style.display="none"; }} />
          )}
          <div>
            <h2 style={{ fontSize: isMobile ? 20 : 28, fontWeight:900, color:"#282a31", margin:"0 0 6px", letterSpacing:-0.5 }}>{s.label}</h2>
            {!isMobile && SISTEMA_DESC[sistemaKey] && (
              <p style={{ fontSize:13, color:"#333", margin:0, maxWidth:540, lineHeight:1.55 }}>{SISTEMA_DESC[sistemaKey]}</p>
            )}
          </div>
        </div>
      </div>

      <GalleriaSistema sistemaKey={sistemaKey} famigliaId={s.famiglia} nome={s.label} />
      <VistaComposta pavimento={selectedPav ?? (s.pavimenti && s.pavimenti.length === 1 ? s.pavimenti[0] : null)} box={boxScelto || s.box_fisso || null} sistema={s.label} />
      {/* SCHEDA TECNICA */}
      <div style={{ background:"white", border:"1px solid #e0e0e0", padding: isMobile ? "12px" : "16px 20px", marginBottom: s.note ? 0 : 16, display:"grid", gridTemplateColumns: isMobile ? "repeat(2,1fr)" : "repeat(auto-fill,minmax(140px,1fr))", gap: isMobile ? 10 : 12, borderRadius: s.note ? "3px 3px 0 0" : 3 }}>
        {(() => {
          const ipCampi = s.ip_chiuso
            ? [{ l:"IP chiuso", v: s.ip_chiuso }]
            : riga?.uscita
              ? [{ l:"IP", v: riga.uscita==="laterale" ? s.ip_laterale : riga.uscita==="tubo" ? s.ip_tubo : s.ip_cieco }]
              : [
                  s.ip_laterale && { l:"IP lat.", v: s.ip_laterale },
                  s.ip_tubo    && { l:"IP tubo", v: s.ip_tubo },
                  s.ip_cieco   && { l:"IP cieco", v: s.ip_cieco },
                ].filter(Boolean);
          const rivVal = riga?.riv_max != null ? `${riga.riv_max}mm` : s.rivestimento_max ?? null;
          const altVal = getAltezza() || (hasScatolaScelta
            ? `${s.scatole_massetto[0].h_min}–${s.scatole_massetto[s.scatole_massetto.length-1].h_max + (riga?.riv_max ?? 28)}mm`
            : null);
          return [
            { l:"Forma",      v: s.forma },
            { l:"Dim.",       v: s.dimensione },
            ...ipCampi,
            { l:"Carico",     v: s.carico ?? "—" },
            rivVal ? { l:"Riv. max", v: rivVal } : null,
            altVal ? { l:"Altezza",  v: altVal } : null,
          ].filter(Boolean).map((it, i) => (
            <div key={i}>
              <div style={{ fontSize:9, color:"#555", letterSpacing:1.5, textTransform:"uppercase", marginBottom:2, fontWeight:700 }}>{it.l}</div>
              <div style={{ fontSize: isMobile ? 12 : 14, fontWeight:700, color:colore }}>{it.v}</div>
            </div>
          ));
        })()}
      </div>

      {/* NOTE collassabili */}
      {s.note && (
        <div style={{ marginBottom:16, border:"1px solid #ddd", borderTop:"none", borderRadius:"0 0 2px 2px", overflow:"hidden" }}>
          <button onClick={() => setNoteAperte(v => !v)}
            style={{ width:"100%", background:"#f5f5f5", border:"none", borderTop:"1px solid #e8e8e8", padding:"8px 14px", cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <span style={{ fontSize:10, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase" }}>ℹ Note di sistema</span>
            <span style={{ fontSize:13, color:"#888", transform: noteAperte?"rotate(180deg)":"none", transition:"transform 0.2s", display:"inline-block" }}>▾</span>
          </button>
          {noteAperte && <div style={{ background:"#FFFDF5", padding:"10px 14px", fontSize:12, color:"#7A4F00", lineHeight:1.7, borderTop:"1px solid #FFE082" }}>{s.note}</div>}
        </div>
      )}

      {/* A — USCITA CAVI */}
      {hasUscitaStep && (
        <div style={{ marginBottom:16 }}>
          <div className="ufs-passo" style={{ fontSize:11, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:8 }}>Tipo di uscita cavi</div>
          <SceltaUscita uscite={usciteDisponibili} sel={selUscita} onSel={handleUscita} etichette={LABEL_USCITA} righe={s.righe} />
        </div>
      )}

      {/* B — TORRETTA */}
      {s.righe && (!hasUscitaStep || selUscita !== null) && (
        <div style={{ marginBottom:16 }}>
          <div className="ufs-passo" style={{ fontSize:11, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:8 }}>Scegli la torretta</div>
          <ElencoTorrette righe={righeFiltrate} sel={selectedRiga} onSel={handleRiga} />
        </div>
      )}

      {/* PAVIMENTO */}
      {selectedRiga !== null && s.pavimenti?.length > 0 && (
        <div style={{ marginBottom:16 }}>
          <div className="ufs-passo" style={{ fontSize:11, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:8 }}>Tipo di pavimento</div>
          <SceltaPavimento pavimenti={s.pavimenti} sel={selectedPav} onSel={handlePav} />
        </div>
      )}

      {avviso && <div style={{ background:"#FFEBEE", border:"1px solid #EF9A9A", padding:"10px 12px", marginBottom:16, fontSize:12, color:"#8B0000", borderRadius:2, fontWeight:600 }}>{avviso}</div>}

      {/* BOX portafrutti */}
      {hasBoxStep && selectedPav !== null && !avviso && (
        <div style={{ marginBottom:16 }}>
          <div className="ufs-passo" style={{ fontSize:11, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:8 }}>Box portafrutti</div>
          <SceltaFrutti box={s.box} />
          {boxDisponibili.length === 0
            ? <div style={{ background:"#FFEBEE", border:"1px solid #EF9A9A", padding:"10px 12px", fontSize:12, color:"#8B0000", borderRadius:2 }}>Nessun box disponibile per questa combinazione.</div>
            : <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
                {boxDisponibili.map(b => (
                  <button key={b.codice} onClick={() => setSelectedBox(b.codice)}
                    style={{ background:selectedBox===b.codice?`${colore}12`:"white", border:`2px solid ${selectedBox===b.codice?colore:"#c5d9de"}`, padding: isMobile ? "10px 12px" : "12px 16px", textAlign:"left", cursor:"pointer", borderRadius:2, display:"flex", alignItems:"center", gap:10 }}>
                    <div style={{ width:16, height:16, borderRadius:"50%", border:`2px solid ${selectedBox===b.codice?colore:"#c5d9de"}`, background:selectedBox===b.codice?colore:"white", flexShrink:0 }} />
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontSize: isMobile ? 12 : 13, fontWeight:selectedBox===b.codice?700:500, color:"#282a31" }}>{b.tipo} — {b.desc}</div>
                      {b.nota && <div style={{ fontSize:10, color:"#666", marginTop:1 }}>{b.nota}</div>}
                    </div>
                    <CodicePill codice={b.codice} />
                  </button>
                ))}
              </div>
          }
        </div>
      )}

      {/* SCATOLA MASSETTO (CASS_TEL) */}
      {hasScatolaScelta && selectedRiga !== null && (
        <div style={{ marginBottom:16 }}>
          <div className="ufs-passo" style={{ fontSize:11, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>
            Scatola da massetto
            {!isMobile && <span style={{ fontWeight:400, color:"#888", fontSize:10, letterSpacing:0, textTransform:"none", marginLeft:8 }}>h scatola + {riga?.riv_max != null ? `${riga.riv_max}mm riv.` : "riv. cassetta"}</span>}
          </div>
          {isMobile && <div style={{ fontSize:10, color:"#888", marginBottom:8 }}>Altezza tot. = h scatola + {riga?.riv_max != null ? `${riga.riv_max}mm` : "riv."}</div>}
          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            {s.scatole_massetto.map(sc => {
              const hTotMin = sc.h_min + (riga?.riv_max ?? 0);
              const hTotMax = sc.h_max + (riga?.riv_max ?? 0);
              return (
                <button key={sc.codice} onClick={() => setSelScatola(sc.codice)}
                  style={{ background:selScatola===sc.codice?`${colore}12`:"white", border:`2px solid ${selScatola===sc.codice?colore:"#c5d9de"}`, padding: isMobile ? "10px 12px" : "12px 16px", textAlign:"left", cursor:"pointer", borderRadius:2, display:"flex", alignItems:"center", gap:10 }}>
                  <div style={{ width:16, height:16, borderRadius:"50%", border:`2px solid ${selScatola===sc.codice?colore:"#c5d9de"}`, background:selScatola===sc.codice?colore:"white", flexShrink:0 }} />
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize: isMobile ? 12 : 13, fontWeight:selScatola===sc.codice?700:500, color:"#282a31" }}>{sc.tipo} — {sc.desc}</div>
                    <div style={{ fontSize:10, color:"#666", marginTop:1 }}>Altezza tot.: {hTotMin}–{hTotMax}mm</div>
                  </div>
                  <CodicePill codice={sc.codice} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ACCESSORI INTERNI */}
      {hasAccInterni && showRiepilogo && (
        <div style={{ marginBottom:16 }}>
          <div className="ufs-passo" style={{ fontSize:11, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>
            Accessori interni <span style={{ fontSize:10, fontWeight:400, color:"#888", letterSpacing:0, textTransform:"none" }}>(opzionali)</span>
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
            {s.accessori_interni.map(acc => (
              <AccessorioCheckbox key={acc.codice} acc={acc} checked={accInterni.includes(acc.codice)} onChange={toggleAccInterno} colore={colore} radio={accEsclusivi} />
            ))}
          </div>
        </div>
      )}

      {/* ACCESSORIO ALTEZZA */}
      {hasAccH && showRiepilogo && (
        <div style={{ marginBottom:16 }}>
          <div className="ufs-passo" style={{ fontSize:11, fontWeight:700, color:"#555", letterSpacing:2, textTransform:"uppercase", marginBottom:4 }}>
            Accessorio altezza <span style={{ fontSize:10, fontWeight:400, color:"#888", letterSpacing:0, textTransform:"none" }}>(opzionale)</span>
          </div>
          <AccessorioCheckbox acc={s.accessorio_h} checked={accHSelezionato} onChange={() => setAccHSelezionato(v => !v)} colore={colore} />
        </div>
      )}

      {showRiepilogo && <Riepilogo key={`r-${boxPerConf?.codice || boxPerConf?.tipo || "nessun-box"}`} righe={getRigheRiepilogo()} altezza={getAltezza()} estensioni={s.estensioni} piedini={s.piedini} colore={colore} onReset={onReset} onAddToCart={onAddToCart} sistemaLabel={s.label} sistemaKey={sistemaKey} boxScelto={boxPerConf} />}
    </div>
  );
}


// ── Carrello virtuale ─────────────────────────────────────────────
// quante torrette uguali e dove (come i programmi di progetto: tipo di torretta × stanza)
const pezzi = (v) => Math.max(1, parseInt(v.qta, 10) || 1);
function QuantitaStanza({ v, onModifica }) {
  const st = { padding: "5px 8px", border: "1px solid #c5d9de", borderRadius: 8, fontSize: 14, background: "#fff", color: "#282a31" };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", margin: "6px 0" }}>
      <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "#41525d" }}>Pezzi
        <input type="number" min="1" max="999" inputMode="numeric" value={v.qta ?? 1} onChange={e => onModifica(v.id, { qta: e.target.value })} onBlur={e => onModifica(v.id, { qta: pezzi({ qta: e.target.value }) })} style={{ ...st, width: 64 }} /></label>
      <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "#41525d", flex: "1 1 160px", minWidth: 0 }}>Stanza
        <input type="text" maxLength="60" placeholder="es. Ufficio 1, Sala riunioni" value={v.stanza || ""} onChange={e => onModifica(v.id, { stanza: e.target.value })} style={{ ...st, flex: 1, minWidth: 0 }} /></label>
    </div>
  );
}

// Carrello: pannello a parte che si apre dall'icona in alto (non più la barra scura in fondo)
function Carrello({ voci, onRimuovi, onModifica, onSvuota, onChiudi, onSalva, onTrova }) {
  const [copiato, setCopiato] = useState("");
  const [aperta, setAperta] = useState(null);
  const [vista, setVista] = useState("config");
  useEffect(() => {
    const t = e => e.key === "Escape" && onChiudi();
    document.addEventListener("keydown", t); document.body.classList.add("carrello-aperto");
    return () => { document.removeEventListener("keydown", t); document.body.classList.remove("carrello-aperto"); };
  }, []);

  const distinta = {};
  voci.forEach(voce => voce.righe.forEach(r => {
    const cod = cleanCode(r.codice);
    if (!cod || cod === "—" || cod === "N/D") return;
    if (!distinta[cod]) distinta[cod] = { codice: r.codice, label: r.label, nota: r.nota, qty: 0 };
    distinta[cod].qty += pezzi(voce) * (parseInt(r.qty, 10) || 1);
  }));
  const righe = Object.values(distinta);
  const totPezzi = voci.reduce((a, v) => a + pezzi(v), 0);
  const codiciDi = v => v.righe.filter(r => { const c = cleanCode(r.codice); return c && c !== "—" && c !== "N/D"; });

  const testoDistinta = () => {
    const l = ["DISTINTA MATERIALI — OBO Bettermann", "=".repeat(44), ""];
    voci.forEach((v, i) => {
      l.push(`[${i + 1}] ${v.label}${v.altezza ? "  |  " + v.altezza : ""}  |  ${pezzi(v)} pz${v.stanza ? "  |  " + v.stanza : ""}`);
      codiciDi(v).forEach(r => l.push(`    ${cleanCode(r.codice).padEnd(10)}  ${r.label}`));
      l.push("");
    });
    l.push("RIEPILOGO PER CODICE", "-".repeat(44));
    righe.forEach(r => l.push(`  ${cleanCode(r.codice).padEnd(10)}  x${r.qty}  ${r.label}`));
    return l.join("\n");
  };
  const testoQuantita = () => ["Codice\tQuantità\tDescrizione articolo", ...righe.map(r => `${cleanCode(r.codice)}\t${r.qty}\t${nomeObo(r.codice, r.label)}`)].join("\n");
  const copia = (chi, testo) => {
    const fatto = () => { setCopiato(chi); setTimeout(() => setCopiato(""), 2000); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(testo).then(fatto).catch(() => {});
    else { const ta = document.createElement("textarea"); ta.value = testo; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); fatto(); } catch (e) { /* niente */ } ta.remove(); }
  };
  const ds = righe.map(r => ({ cod: cleanCode(r.codice), label: r.label, url: paginaObo(cleanCode(r.codice)) })).filter(x => x.url);
  const excel = () => { const b = document.getElementById("csv"); if (b) b.click(); };
  const cambiaPezzi = (v, d) => onModifica(v.id, { qta: Math.min(999, Math.max(1, pezzi(v) + d)) });

  return createPortal(
    <div className="cr-sfondo" onClick={onChiudi}>
      <aside className="cr-pannello" role="dialog" aria-modal="true" aria-label="Carrello" onClick={e => e.stopPropagation()}>
        <header className="cr-testa">
          <div><h2>Carrello</h2><small>{voci.length ? `${voci.length} ${voci.length === 1 ? "configurazione" : "configurazioni"} · ${totPezzi} ${totPezzi === 1 ? "pezzo" : "pezzi"} · ${righe.length} codici` : "Ancora vuoto"}</small></div>
          <button type="button" className="cr-x" aria-label="Chiudi il carrello" onClick={onChiudi}>✕</button>
        </header>

        {!voci.length ? (
          <div className="cr-vuoto">
            <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#c5d9de" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.2a2 2 0 002 1.6h8.2a2 2 0 002-1.5L21.5 8H6"/></svg>
            <b>Nessuna configurazione</b>
            <p>Scegli un sistema, completa la configurazione e premi «Aggiungi al carrello».</p>
            <button type="button" className="cr-btn primario" onClick={() => { onChiudi(); onTrova(); }}>Trova la torretta giusta</button>
          </div>
        ) : (<>
          <div className="cr-schede" role="tablist">
            <button type="button" role="tab" aria-selected={vista === "config"} onClick={() => setVista("config")}>Configurazioni</button>
            <button type="button" role="tab" aria-selected={vista === "codici"} onClick={() => setVista("codici")}>Distinta per codice</button>
          </div>
          <div className="cr-corpo" ref={elencoAnimato}>
            {vista === "config" ? voci.map((v, i) => {
              const cod = codiciDi(v), ap = aperta === v.id;
              return (
                <article key={v.id} className="cr-voce">
                  <div className="cr-voce-t">
                    <span className="cr-num">{i + 1}</span>
                    <div className="cr-voce-n"><b>{v.label}</b>{v.altezza && <small>Altezza {v.altezza}</small>}</div>
                    <button type="button" className="cr-togli" onClick={() => onRimuovi(v.id)} aria-label={"Togli " + v.label}>Togli</button>
                  </div>
                  <div className="cr-voce-c">
                    <div className="cr-pezzi" aria-label="Pezzi">
                      <button type="button" onClick={() => cambiaPezzi(v, -1)} aria-label="Un pezzo in meno">−</button>
                      <input type="number" min="1" max="999" inputMode="numeric" value={v.qta ?? 1} onChange={e => onModifica(v.id, { qta: e.target.value })} onBlur={e => onModifica(v.id, { qta: pezzi({ qta: e.target.value }) })} aria-label="Numero di pezzi" />
                      <button type="button" onClick={() => cambiaPezzi(v, 1)} aria-label="Un pezzo in più">+</button>
                      <span>pz</span>
                    </div>
                    <input className="cr-stanza" type="text" maxLength="60" placeholder="Stanza (es. Ufficio 1)" value={v.stanza || ""} onChange={e => onModifica(v.id, { stanza: e.target.value })} aria-label="Stanza" />
                  </div>
                  <button type="button" className="cr-apri" aria-expanded={ap} onClick={() => setAperta(ap ? null : v.id)}>{ap ? "Nascondi i codici" : `Vedi i ${cod.length} codici`}</button>
                  {ap && <ul className="cr-codici">{cod.map((r, j) => <li key={j}><CodicePill codice={r.codice} /><span>{r.label}{r.nota ? <small>{r.nota}</small> : null}</span></li>)}</ul>}
                </article>
              );
            }) : (
              <table className="cr-tab"><thead><tr><th>Codice</th><th>Articolo</th><th>Q.tà</th></tr></thead>
                <tbody>{righe.map(r => <tr key={cleanCode(r.codice)}><td><CodicePill codice={r.codice} /></td><td>{r.label}{r.nota ? <small style={{ display: "block", color: "#7694a4" }}>{r.nota}</small> : null}</td><td className="q">{r.qty}</td></tr>)}</tbody></table>
            )}
            {ds.length > 0 && vista === "codici" && (
              <details className="cr-ds"><summary>Pagine dei prodotti su obo.it ({ds.length})</summary>
                <ul>{ds.map(x => <li key={x.cod}><CodicePill codice={x.cod} piccolo /> <a href={x.url} target="_blank" rel="noopener">{x.label}</a></li>)}</ul></details>
            )}
          </div>
          <footer className="cr-piede">
            <button type="button" className="cr-btn primario" onClick={excel}>Scarica distinta Excel</button>
            <button type="button" className="cr-btn" onClick={() => { onChiudi(); onSalva(); }}>Salva nel progetto</button>
            <div className="cr-piede-r">
              <button type="button" className="cr-link" onClick={() => copia("d", testoDistinta())}>{copiato === "d" ? "✓ Copiata" : "Copia distinta"}</button>
              <button type="button" className="cr-link" onClick={() => copia("q", testoQuantita())}>{copiato === "q" ? "✓ Copiati" : "Copia codici e quantità"}</button>
              <button type="button" className="cr-link rosso" onClick={() => { if (confirm("Svuotare il carrello? Le configurazioni salvate nel progetto restano nello storico.")) onSvuota(); }}>Svuota</button>
            </div>
          </footer>
        </>)}
      </aside>
    </div>, document.body);
}

// ─────────────────────────────────────────────────────────────────
// TROVA SISTEMA — ricerca inversa da vincoli di cantiere
// ─────────────────────────────────────────────────────────────────

const TUTTI_SISTEMI = Object.entries(DB).map(([key, s]) => ({ key, ...s }));

function punteggio(key, s, filtri) {
  const problemi = [];
  const rinunce  = [];

  // Altezza struttura pavimento
  if (filtri.altezza) {
    const h = parseInt(filtri.altezza);
    // Cerca altezza minima nel sistema
    let hMin = null;
    if (s.altezze) {
      const vals = Object.values(s.altezze).join(" ");
      const m = vals.match(/(\d+)/);
      if (m) hMin = parseInt(m[1]);
    }
    if (s.tipo === "gruppi" && s.gruppi) {
      s.gruppi.forEach(g => {
        if (g.altezze) {
          const vals = Object.values(g.altezze).join(" ");
          const m = vals.match(/(\d+)/);
          if (m && (hMin === null || parseInt(m[1]) < hMin)) hMin = parseInt(m[1]);
        }
        if (g.scatole_massetto) {
          g.scatole_massetto.forEach(sc => {
            const tot = sc.h_min + (key === "SEMINATO" ? Math.round(73 + 12.5) : 0);
            if (hMin === null || tot < hMin) hMin = tot;
          });
        }
      });
    }
    if (hMin !== null && h < hMin) {
      problemi.push({ campo: "Altezza struttura", motivo: `Altezza minima richiesta: ${hMin} mm (inserita: ${h} mm)` });
    }
  }

  // Pavimento (include seminato veneziano)
  if (filtri.pavimento && s.pavimenti) {
    if (filtri.pavimento === "seminato") {
      // Solo il sistema SEMINATO supporta il seminato veneziano
      if (key !== "SEMINATO") {
        problemi.push({ campo: "Pavimento", motivo: "Non compatibile con seminato veneziano" });
      }
    } else {
      // Se scelgo massetto o flottante, il sistema SEMINATO non è proponibile
      if (key === "SEMINATO") {
        problemi.push({ campo: "Pavimento", motivo: "Dedicato esclusivamente al seminato veneziano" });
      } else if (!s.pavimenti.includes(filtri.pavimento)) {
        problemi.push({ campo: "Pavimento", motivo: s.famiglia === "Cassette disaccoppiate" && filtri.pavimento === "massetto" ? "Non adatta al massetto: usare la cassetta livellabile" : `Non compatibile con ${filtri.pavimento === "flottante" ? "pavimento flottante" : filtri.pavimento}` });
      }
    }
  }

  // Lavaggio
  if (filtri.lavaggio === "umido") {
    const ip = s.ip_chiuso ?? "";
    const ok = ip.includes("IP65") || ip.includes("IP66");
    if (!ok) rinunce.push({ campo: "Lavaggio", motivo: "Non idoneo alla pulizia a umido, anche a macchina (serve IP65/IP66 a coperchio chiuso)" });
  }

  // Requisito acustico: valgono i sistemi segnati «sì» nella colonna «Isolamento acustico» della tabella
  if (filtri.acustica === "si" && !/^s[iì]/i.test(String(s.acustica || "").trim()))
    rinunce.push({ campo: "Acustica", motivo: s.acustica ? `Isolamento acustico: ${s.acustica}` : "Prova acustica non dichiarata per questo sistema" });

  // Carico minimo — converte in kN se inserito in kg
  if (filtri.carico) {
    const valRaw = parseFloat(filtri.carico);
    const richKN = filtri.unitaCarico === "kg" ? valRaw / 100 : valRaw;
    const allKN = [...((s.carico ?? "").matchAll(/([\d.]+)\s*kN/g))].map(x => parseFloat(x[1]));
    const maxDisp = allKN.length ? Math.max(...allKN) : null;
    if (maxDisp !== null && richKN > maxDisp) {
      const dispLabel = filtri.unitaCarico === "kg" ? `${maxDisp * 100} kg` : `${maxDisp} kN`;
      const richLabel = filtri.unitaCarico === "kg" ? `${valRaw} kg` : `${valRaw} kN`;
      problemi.push({ campo: "Carico", motivo: `Max disponibile: ${dispLabel} (richiesto: ${richLabel})` });
    }
  }

  // Forma
  if (filtri.forma && filtri.forma !== "indifferente") {
    const f = (s.forma ?? "").toLowerCase();
    if (!f.includes(filtri.forma)) {
      rinunce.push({ campo: "Forma", motivo: `Disponibile in: ${s.forma}` });
    }
  }

  // Rivestimento
  if (filtri.rivestimento) {
    const riv = parseInt(filtri.rivestimento);
    const rv = s.rivestimento_max ?? "";
    if (rv === "Non rivestibile" && riv > 0) {
      problemi.push({ campo: "Rivestimento", motivo: `Non rivestibile (richiesto: ${riv} mm)` });
    } else {
      // contano solo i numeri seguiti da «mm»: in «10 mm (5 mm System55)» il 55 è il nome del sistema, non uno spessore
      const m = rv.match(/(\d+)\s*mm/gi);
      const maxRiv = m ? Math.max(...m.map(x => parseInt(x, 10))) : null;
      if (maxRiv !== null && riv > maxRiv) {
        problemi.push({ campo: "Rivestimento", motivo: `Rivestimento max: ${maxRiv} mm (richiesto: ${riv} mm)` });
      }
    }
  }

  // Prese — legge la capacità reale dai box del sistema
  if (filtri.moduli || filtri.tipoPrese) {
    const rich = filtri.moduli ? parseInt(filtri.moduli) : 0;

    // Raccoglie tutti i box disponibili nel sistema (fissi + liberi, in tutti i gruppi)
    const tuttiBox = [];
    const aggiungiBox = (b) => { if (b) tuttiBox.push(b); };

    if (s.box) s.box.forEach(aggiungiBox);
    if (s.box_fisso_globale) aggiungiBox(s.box_fisso_globale);
    if (s.tipo === "gruppi" && s.gruppi) {
      s.gruppi.forEach(g => {
        if (g.box) g.box.forEach(aggiungiBox);
        if (g.box_fisso) aggiungiBox(g.box_fisso);
      });
    }

    // Capacità da descrizione box: legge il numero dal desc/tipo
    // es. "14 dispositivi standard Italia" → {ita:14}, "12 moduli Modul45" → {m45:12}
    const capacita = { m45: 0, ita: 0 };
    tuttiBox.forEach(b => {
      const d = ((b.desc ?? "") + " " + (b.tipo ?? "")).toLowerCase();
      // Modul45
      const mM = d.match(/(\d+)\s*modul/);
      if (mM) capacita.m45 = Math.max(capacita.m45, parseInt(mM[1]));
      // Standard Italia
      const mI = d.match(/(\d+)\s*(?:dispositiv|prese?\s*standard|ita\b)/);
      if (mI) capacita.ita = Math.max(capacita.ita, parseInt(mI[1]));
    });

    // Aggiunta speciale: UDHOME-ONE e UDHOME2 hanno 1-2 Modul45 fissi (no box libero)
    if (key === "UDHOME_ONE") { capacita.m45 = Math.max(capacita.m45, 2); capacita.ita = 0; }
    if (key === "UDHOME2")    { capacita.m45 = Math.max(capacita.m45, 2); capacita.ita = 0; }

    if (filtri.tipoPrese === "ita") {
      if (capacita.ita === 0) {
        problemi.push({ campo: "Tipo prese", motivo: "Non compatibile con standard Italia" });
      } else if (rich > 0 && rich > capacita.ita) {
        problemi.push({ campo: "N. prese", motivo: `Max standard Italia: ${capacita.ita} (richieste: ${rich})` });
      }
    } else if (filtri.tipoPrese === "modul45") {
      if (capacita.m45 === 0) {
        problemi.push({ campo: "Tipo prese", motivo: "Non compatibile con Modul45®" });
      } else if (rich > 0 && rich > capacita.m45) {
        problemi.push({ campo: "N. prese", motivo: `Max Modul45®: ${capacita.m45} (richieste: ${rich})` });
      }
    } else if (rich > 0) {
      // Nessun tipo specificato: usa il massimo tra i due
      const maxDisp = Math.max(capacita.m45, capacita.ita);
      if (maxDisp > 0 && rich > maxDisp) {
        problemi.push({ campo: "N. prese", motivo: `Max dispositivi disponibili: ${maxDisp} (richieste: ${rich})` });
      }
    }
  }

  return { key, label: s.label, famiglia: s.famiglia, problemi, rinunce };
}

function FiltraSistema({ onSeleziona, filtri, setFiltri, risultati, setRisultati, mostraRinunce, setMostraRinunce }) {

  const set = (k, v) => setFiltri(prev => ({ ...prev, [k]: v }));
  const hasFiltri = Object.values(filtri).some(v => v !== "");

  const cerca = () => {
    const res = TUTTI_SISTEMI.map(({ key, ...s }) => punteggio(key, s, filtri));

    const ok       = res.filter(r => r.problemi.length === 0 && r.rinunce.length === 0);
    const parziali = res.filter(r => r.problemi.length === 0 && r.rinunce.length > 0);
    const ko       = res.filter(r => r.problemi.length > 0);

    setRisultati({ ok, parziali, ko });
    setMostraRinunce(ok.length === 0);
  };

  const reset = () => { setFiltri({ altezza:"", pavimento:"", lavaggio:"", carico:"", unitaCarico:"kN", forma:"", rivestimento:"", moduli:"", tipoPrese:"" }); setRisultati(null); setMostraRinunce(false); };

  const colFam = (fam) => { const f = FAMIGLIE.find(x => x.id === fam || x.sistemi.some(s => DB[s]?.famiglia === fam)); return f?.colore ?? "#7694a4"; };

  const CardRisultato = ({ r, tipo }) => {
    const colore = colFam(r.famiglia);
    const bg = tipo === "ok" ? "#F0FFF4" : tipo === "parziale" ? "#FFFDE7" : "#FFF0F0";
    const border = tipo === "ok" ? "#A5D6A7" : tipo === "parziale" ? "#FFE082" : "#FFCDD2";
    const fam = FAMIGLIE.find(f => f.sistemi.includes(r.key));
    return (
      <div style={{ background: bg, border: `1px solid ${border}`, borderLeft: `4px solid ${colore}`, borderRadius: 3, padding: "14px 16px", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: "#282a31" }}>{r.label}</span>
              <span style={{ fontSize: 10, background: `${colore}22`, color: colore, border: `1px solid ${colore}44`, borderRadius: 10, padding: "1px 8px", fontWeight: 700 }}>{r.famiglia}</span>
              {tipo === "ok"      && <span style={{ fontSize: 10, color: "#2E7D32", fontWeight: 700 }}>✓ Compatibile</span>}
              {tipo === "parziale"&& <span style={{ fontSize: 10, color: "#F57F17", fontWeight: 700 }}>⚠ Compatibile con rinunce</span>}
            </div>
            <Caratteristiche chiavi={[r.key]} stile={{ margin: "6px 0 4px" }} />
            {tipo !== "ok" && r.rinunce.map((rn, i) => (
              <div key={i} style={{ fontSize: 11, color: "#7A4F00", background: "#FFF8E1", border: "1px solid #FFE082", borderRadius: 2, padding: "3px 8px", marginTop: 4, display: "inline-block", marginRight: 4 }}>
                ⚠ {rn.campo}: {rn.motivo}
              </div>
            ))}
            {r.problemi.map((p, i) => (
              <div key={i} style={{ fontSize: 11, color: "#8B0000", background: "#FFEBEE", border: "1px solid #FFCDD2", borderRadius: 2, padding: "3px 8px", marginTop: 4, display: "inline-block", marginRight: 4 }}>
                ✕ {p.campo}: {p.motivo}
              </div>
            ))}
          </div>
          {(tipo === "ok" || tipo === "parziale") && (
            <button onClick={() => onSeleziona(r.key)}
              style={{ background: colore, color: "white", border: "none", padding: "8px 16px", cursor: "pointer", fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", borderRadius: 2, flexShrink: 0, whiteSpace: "nowrap" }}>
              Configura →
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 28px 60px" }}>
      <div style={{ marginBottom: 28 }}>
        <div style={{ fontSize: 11, color: "#F39B00", fontWeight: 700, letterSpacing: 4, textTransform: "uppercase", marginBottom: 6 }}>🔍 Trova sistema</div>
        <h2 style={{ fontSize: 28, fontWeight: 900, color: "#282a31", margin: "0 0 6px" }}>Ricerca per vincoli di cantiere</h2>
        <p style={{ color: "#555", fontSize: 14, margin: 0 }}>Inserisci i requisiti del tuo progetto. Lascia vuoto ciò che è indifferente.</p>
      </div>

      {/* GRIGLIA FILTRI */}
      <div style={{ background: "white", border: "1px solid #e0e0e0", borderRadius: 3, padding: "24px", marginBottom: 20 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 20 }}>

          {/* Altezza struttura */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#555", letterSpacing: 1.5, textTransform: "uppercase", display: "block", marginBottom: 6 }}>Altezza struttura pavimento (mm)</label>
            <input type="number" min="0" placeholder="es. 120"
              value={filtri.altezza} onChange={e => set("altezza", e.target.value)}
              style={{ width: "100%", padding: "9px 12px", border: "2px solid #ddd", borderRadius: 2, fontSize: 13, outline: "none", boxSizing: "border-box", borderColor: filtri.altezza ? "#F39B00" : "#c5d9de" }} />
            <div style={{ fontSize: 10, color: "#888", marginTop: 4 }}>Dal piano grezzo al piano finito</div>
          </div>

          {/* Tipo pavimento */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#555", letterSpacing: 1.5, textTransform: "uppercase", display: "block", marginBottom: 6 }}>Tipo di pavimento</label>
            <select value={filtri.pavimento} onChange={e => set("pavimento", e.target.value)}
              style={{ width: "100%", padding: "9px 12px", border: `2px solid ${filtri.pavimento ? "#F39B00" : "#c5d9de"}`, borderRadius: 2, fontSize: 13, outline: "none", background: "white" }}>
              <option value="">Indifferente</option>
              <option value="massetto">Massetto</option>
              <option value="flottante">Flottante</option>
              <option value="seminato">Seminato veneziano</option>
            </select>
          </div>

          {/* Lavaggio */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#555", letterSpacing: 1.5, textTransform: "uppercase", display: "block", marginBottom: 6 }}>Tipo di lavaggio</label>
            <select value={filtri.lavaggio} onChange={e => set("lavaggio", e.target.value)}
              style={{ width: "100%", padding: "9px 12px", border: `2px solid ${filtri.lavaggio ? "#F39B00" : "#c5d9de"}`, borderRadius: 2, fontSize: 13, outline: "none", background: "white" }}>
              <option value="">Indifferente</option>
              <option value="secco">Secco</option>
              <option value="umido">A umido, anche a macchina (IP65+)</option>
            </select>
          </div>

          {/* Carico */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#555", letterSpacing: 1.5, textTransform: "uppercase", display: "block", marginBottom: 6 }}>Carico minimo richiesto</label>
            <div style={{ display: "flex", gap: 6 }}>
              <input type="number" min="0" placeholder={filtri.unitaCarico === "kg" ? "es. 500" : "es. 5"}
                value={filtri.carico} onChange={e => set("carico", e.target.value)}
                style={{ flex: 1, padding: "9px 12px", border: `2px solid ${filtri.carico ? "#F39B00" : "#c5d9de"}`, borderRadius: 2, fontSize: 13, outline: "none", boxSizing: "border-box" }} />
              <select value={filtri.unitaCarico} onChange={e => set("unitaCarico", e.target.value)}
                style={{ width: 64, padding: "9px 6px", border: `2px solid ${filtri.carico ? "#F39B00" : "#c5d9de"}`, borderRadius: 2, fontSize: 13, outline: "none", background: "white", cursor: "pointer", textAlign: "center" }}>
                <option value="kN">kN</option>
                <option value="kg">kg</option>
              </select>
            </div>
          </div>

          {/* Forma */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#555", letterSpacing: 1.5, textTransform: "uppercase", display: "block", marginBottom: 6 }}>Forma preferita</label>
            <select value={filtri.forma} onChange={e => set("forma", e.target.value)}
              style={{ width: "100%", padding: "9px 12px", border: `2px solid ${filtri.forma ? "#F39B00" : "#c5d9de"}`, borderRadius: 2, fontSize: 13, outline: "none", background: "white" }}>
              <option value="">Indifferente</option>
              <option value="quadrata">Quadrata</option>
              <option value="rotonda">Rotonda</option>
            </select>
          </div>

          {/* Rivestimento */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#555", letterSpacing: 1.5, textTransform: "uppercase", display: "block", marginBottom: 6 }}>Spessore rivestimento (mm)</label>
            <input type="number" min="0" placeholder="es. 10"
              value={filtri.rivestimento} onChange={e => set("rivestimento", e.target.value)}
              style={{ width: "100%", padding: "9px 12px", border: `2px solid ${filtri.rivestimento ? "#F39B00" : "#c5d9de"}`, borderRadius: 2, fontSize: 13, outline: "none", boxSizing: "border-box" }} />
            <div style={{ fontSize: 10, color: "#888", marginTop: 4 }}>Spessore della finitura pavimento</div>
          </div>

          {/* Tipo prese */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#555", letterSpacing: 1.5, textTransform: "uppercase", display: "block", marginBottom: 6 }}>Tipo prese richieste</label>
            <select value={filtri.tipoPrese} onChange={e => set("tipoPrese", e.target.value)}
              style={{ width: "100%", padding: "9px 12px", border: `2px solid ${filtri.tipoPrese ? "#F39B00" : "#c5d9de"}`, borderRadius: 2, fontSize: 13, outline: "none", background: "white" }}>
              <option value="">Indifferente</option>
              <option value="modul45">Modul45®</option>
              <option value="ita">Standard italiano (BTicino, Vimar, ecc.)</option>
            </select>
          </div>

          {/* N. prese */}
          <div>
            <label style={{ fontSize: 11, fontWeight: 700, color: "#555", letterSpacing: 1.5, textTransform: "uppercase", display: "block", marginBottom: 6 }}>N. prese richieste</label>
            <input type="number" min="1" placeholder="es. 6"
              value={filtri.moduli} onChange={e => set("moduli", e.target.value)}
              style={{ width: "100%", padding: "9px 12px", border: `2px solid ${filtri.moduli ? "#F39B00" : "#c5d9de"}`, borderRadius: 2, fontSize: 13, outline: "none", boxSizing: "border-box" }} />
            <div style={{ fontSize: 10, color: "#888", marginTop: 4 }}>Modul45® o standard Italia in base alla scelta sopra</div>
          </div>

          {/* Seminato — campo rimosso dal pannello, gestito dal select pavimento */}

        </div>

        {/* BOTTONI */}
        <div style={{ display: "flex", gap: 12, marginTop: 24, alignItems: "center" }}>
          <button onClick={cerca} disabled={!hasFiltri}
            style={{ background: hasFiltri ? "#F39B00" : "#ccc", color: "white", border: "none", padding: "12px 32px", cursor: hasFiltri ? "pointer" : "not-allowed", fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", borderRadius: 2 }}>
            🔍 Cerca sistemi compatibili
          </button>
          {hasFiltri && (
            <button onClick={reset} style={{ background: "transparent", border: "1px solid #ddd", color: "#666", padding: "12px 20px", cursor: "pointer", fontSize: 12, borderRadius: 2 }}>
              ✕ Azzera filtri
            </button>
          )}
        </div>
      </div>

      {/* RISULTATI */}
      {risultati && (
        <div>
          {/* Compatibili */}
          {risultati.ok.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#2E7D32", letterSpacing: 2, textTransform: "uppercase", marginBottom: 12 }}>
                ✓ Sistemi completamente compatibili ({risultati.ok.length})
              </div>
              {risultati.ok.map(r => <CardRisultato key={r.key} r={r} tipo="ok" />)}
            </div>
          )}

          {/* Parziali — mostrati sempre se non ci sono ok, o su richiesta */}
          {risultati.parziali.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#F57F17", letterSpacing: 2, textTransform: "uppercase" }}>
                  ⚠ Compatibili con qualche rinuncia ({risultati.parziali.length})
                </div>
                {risultati.ok.length > 0 && (
                  <button onClick={() => setMostraRinunce(v => !v)}
                    style={{ background: "none", border: "1px solid #FFE082", color: "#F57F17", padding: "3px 10px", cursor: "pointer", fontSize: 11, borderRadius: 2 }}>
                    {mostraRinunce ? "Nascondi" : "Mostra"}
                  </button>
                )}
              </div>
              {(mostraRinunce || risultati.ok.length === 0) &&
                risultati.parziali.map(r => <CardRisultato key={r.key} r={r} tipo="parziale" />)
              }
            </div>
          )}

          {/* Nessun risultato */}
          {risultati.ok.length === 0 && risultati.parziali.length === 0 && (
            <div style={{ background: "#FFEBEE", border: "1px solid #FFCDD2", borderRadius: 3, padding: "20px 24px", textAlign: "center" }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: "#8B0000", marginBottom: 8 }}>Nessun sistema compatibile</div>
              <div style={{ fontSize: 13, color: "#c0392b" }}>Prova a rilassare uno o più vincoli (es. carico, rivestimento o altezza) per trovare soluzioni alternative.</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}



// OBO Hub: il carrello arriva dal progetto (carrelloIniziale) e a ogni modifica viene passato alla pagina (onCarrello),
// che lo salva nel progetto unico e nel browser.
export default function Configuratore({ carrelloIniziale = [], onCarrello } = {}) {
  const [step, setStep] = useState(1);
  const [famiglia, setFamiglia] = useState(null);
  const [sistema, setSistema] = useState(null);
  const [carrello, setCarrello] = useState(carrelloIniziale);
  useEffect(() => { if (onCarrello) onCarrello(carrello); }, [carrello]);
  const [carrelloAperto, setCarrelloAperto] = useState(false);
  const [fotoGuida, setFotoGuida] = useState({ fam: null, nome: "", i: -1 });
  const [schedaGuida, setSchedaGuida] = useState(null);
  const [modalita, setModalita] = useState("trova");
  const [passoGuida, setPassoGuida] = useState(0);
  const { isMobile, isTablet } = useM();

  // dal Sopralluogo («Trova la torretta per questo punto»): altezza, pavimento e rivestimento già compilati
  const [filtri, setFiltri] = useState(() => {
    let da = {};
    try { da = JSON.parse(sessionStorage.getItem("obo-torrette-filtri") || "null") || {}; sessionStorage.removeItem("obo-torrette-filtri"); } catch { da = {}; }
    return { altezza: "", pavimento: "", lavaggio: "", carico: "", unitaCarico: "kN", forma: "", rivestimento: "", moduli: "", tipoPrese: "",
      ...Object.fromEntries(Object.entries(da).filter(([k]) => ["altezza", "pavimento", "rivestimento"].includes(k)).map(([k, v]) => [k, String(v ?? "")])) };
  });
  const [frutti, setFrutti] = useState(filtri.tipoPrese || "");
  useEffect(() => { setFrutti(filtri.tipoPrese || ""); }, [filtri.tipoPrese]);
  const [risultatiTrova, setRisultatiTrova] = useState(null);
  const [mostraRinunceTrova, setMostraRinunceTrova] = useState(false);

  const reset = () => { setStep(1); setFamiglia(null); setSistema(null); };

  const vaiASistema = (key) => {
    const fam = getFamiglia(key);
    if (!fam) return;
    setFamiglia(fam.id);
    setSistema(key);
    setStep(3);
    setModalita("wizard");
  };

  const addToCart = (righe, label, altezza, qta = 1) => {
    const id = Date.now();
    setCarrello(prev => [...prev, { id, label, righe, altezza, qta, stanza: "" }]);
    setCarrelloAperto(true);
  };

  const removeFromCart = (id) => setCarrello(prev => prev.filter(v => v.id !== id));
  const modificaVoce = (id, patch) => setCarrello(prev => prev.map(v => v.id === id ? { ...v, ...patch } : v));
  const famAttiva = FAMIGLIE.find(f => f.sistemi.includes(sistema));

  return (
    <FruttiCtx.Provider value={[frutti, setFrutti]}>
    <div className="ufs-radice" style={{ fontFamily: "var(--font, Helvetica, Arial, sans-serif)", background: "var(--sfondo, #fff)" }}>

      {/* BARRA (stile OBO Hub: schede chiare con pillole arancio; il titolo è nella fascia della pagina) */}
      <div className="ufs-barra" style={{ background: "var(--carta, #fff)", borderBottom: "1px solid var(--bordo, #dee2e6)", position: "sticky", top: 56, zIndex: 20 }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", padding: isMobile ? "8px 12px" : "10px 28px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div role="tablist" style={{ display: "flex", gap: 6 }}>
            {[["trova", "Trova la torretta giusta"], ["wizard", "Scegli dal catalogo"]].map(([k, t]) => (
              <button key={k} role="tab" aria-selected={modalita === k} onClick={() => setModalita(k)}
                style={{ padding: "7px 14px", borderRadius: 999, border: `1px solid ${modalita === k ? "#F39B00" : "var(--bordo, #dee2e6)"}`, background: modalita === k ? "#F39B00" : "var(--carta, #fff)", color: modalita === k ? "#fff" : "var(--testo, #212529)", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                {t}
              </button>
            ))}
          </div>
          {famAttiva && !isMobile && (
            <span style={{ border: `1px solid ${famAttiva.colore}55`, color: famAttiva.colore, borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 600 }}>{famAttiva.label}</span>
          )}
          <span style={{ flex: 1 }} />
          {/* un passo indietro, sempre nello stesso punto (richiesta ufficio 04/12/2026) */}
          {modalita === "wizard" && step > 1 && (
            <button onClick={() => { if (step === 3) { setStep(2); setSistema(null); } else { setStep(1); setFamiglia(null); setSistema(null); } }} title={step === 3 ? "Torna alla scelta del modello" : "Torna alla scelta della famiglia"} style={{ padding: "7px 12px", borderRadius: 4, border: "1px solid var(--bordo, #dee2e6)", background: "var(--carta, #fff)", color: "var(--testo, #212529)", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>← Indietro</button>
          )}
          {modalita === "wizard" && step > 1 && (
            <button onClick={reset} title="Ricomincia" style={{ padding: "7px 12px", borderRadius: 999, border: "1px solid var(--bordo, #dee2e6)", background: "var(--carta, #fff)", color: "var(--testo, #212529)", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>↺ Ricomincia</button>
          )}
          <button onClick={() => setCarrelloAperto(v => !v)} aria-label={`Carrello: ${carrello.length} configurazioni`} title="Carrello"
            style={{ padding: "7px 14px", borderRadius: 999, border: "1px solid #F39B00", background: carrello.length > 0 ? "#F39B00" : "var(--carta, #fff)", color: carrello.length > 0 ? "#fff" : "#d98a00", cursor: "pointer", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.2a2 2 0 002 1.6h8.2a2 2 0 002-1.5L21.5 8H6"/></svg>
            {!isMobile && "Carrello"}{carrello.length > 0 && <span style={{ background: "#fff", color: "#d98a00", borderRadius: 999, padding: "0 7px", fontSize: 12 }}><Numero valore={carrello.reduce((a, v) => a + pezzi(v), 0)} /></span>}
          </button>
        </div>
        {modalita === "wizard" && (
          <div style={{ maxWidth: 1100, margin: "0 auto", padding: isMobile ? "0 12px" : "0 28px", display: "flex", alignItems: "center", gap: 4 }}>
            {["Famiglia", "Modello", "Configurazione"].map((label, i) => {
              const active = step === i + 1, done = step > i + 1;
              return (
                <div key={i} style={{ display: "flex", alignItems: "center" }}>
                  <div style={{ padding: "8px 8px 7px", display: "flex", alignItems: "center", gap: 6, borderBottom: active ? "3px solid #F39B00" : "3px solid transparent", cursor: done ? "pointer" : "default" }}
                    onClick={() => { if (done && i === 0) { setStep(1); setFamiglia(null); setSistema(null); } else if (done && i === 1) { setStep(2); setSistema(null); } }}>
                    <span style={{ width: 20, height: 20, borderRadius: "50%", background: done ? "#1d7a45" : active ? "#F39B00" : "var(--bordo, #dee2e6)", color: done || active ? "#fff" : "var(--tenue, #6c757d)", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>{done ? "✓" : i + 1}</span>
                    <span style={{ fontSize: 13, fontWeight: active ? 700 : 600, color: active ? "var(--testo, #212529)" : "var(--tenue, #6c757d)" }}>{label}</span>
                  </div>
                  {i < 2 && <span style={{ color: "var(--tenue, #6c757d)", margin: "0 2px" }}>›</span>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CONTENUTO */}
      {modalita === "trova" ? (
        <Guida sistemi={TUTTI_SISTEMI} punteggio={punteggio} famiglie={FAMIGLIE} foto={FAMIGLIA_FOTO} Caratteristiche={Caratteristiche} filtri={filtri} setFiltri={setFiltri} passo={passoGuida} setPasso={setPassoGuida} onSeleziona={vaiASistema} onCatalogo={() => { setModalita("wizard"); reset(); }} onFoto={(key, fam, nome) => setFotoGuida({ key, fam, nome, i: 0 })} haFoto={(key, fam) => fotoSistema(key, fam)} fotoScheda={key => SCHEDA_SISTEMA[key]} onScheda={key => setSchedaGuida(key)} />
      ) : (
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: isMobile ? "16px 12px 140px" : isTablet ? "24px 20px 130px" : "32px 28px 120px" }}>
        {step === 1 && <StepFamiglia onSelect={f => { setFamiglia(f); setStep(2); }} />}
        {step === 2 && <StepSistema famigliaId={famiglia} onSelect={s => { setSistema(s); setStep(3); }} onBack={() => setStep(1)} />}
        {step === 3 && <StepRiga sistemaKey={sistema} onBack={() => setStep(2)} onReset={reset} onAddToCart={addToCart} />}
      </div>
      )}

      {schedaGuida && <SchedaArchitetto sistemaKey={schedaGuida} onChiudi={() => setSchedaGuida(null)} />}
      {fotoGuida.key && <Lightbox foto={fotoSistema(fotoGuida.key, fotoGuida.fam)} indice={fotoGuida.i} setIndice={v => setFotoGuida(g => ({ ...g, i: typeof v === "function" ? v(g.i) : v }))} nome={fotoGuida.nome} />}
      {/* CARRELLO — pannello a parte, si apre dall'icona in alto */}
      {carrelloAperto && (
        <Carrello
          voci={carrello}
          onRimuovi={removeFromCart}
          onModifica={modificaVoce}
          onSvuota={() => setCarrello([])}
          onChiudi={() => setCarrelloAperto(false)}
          onTrova={() => setModalita("trova")}
          onSalva={() => { setModalita("wizard"); setTimeout(() => document.getElementById("boxProgetto")?.scrollIntoView({ behavior: "smooth", block: "center" }), 80); }}
        />
      )}
    </div>
    </FruttiCtx.Provider>
  );
}
