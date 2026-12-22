// Configurazione di OBO Hub.
// URL e chiave PUBBLICA (publishable) del progetto Supabase di Progettazione LPS: è pensata per stare nel sito,
// i dati sono protetti dalle regole RLS. Non mettere MAI qui la chiave "secret" o "service_role".
export const CONFIG = {
  supabaseUrl: "https://qzfosidvjsyivaibnadf.supabase.co",
  supabaseKey: "sb_publishable_4ZA8X-l1eNBTfhLahViHdg_Ih3aO38L",
  lps: "/appOBOtechHUB/",
};

// Le app di OBO Hub. Per aggiungerne una nuova basta un elemento in più.
// L'ordine qui è quello predefinito: l'amministratore lo cambia in Amministrazione → Impostazioni → Ordine delle app
// (trascinando i riquadri); un'app nuova compare in fondo finché non viene ordinata.
// abilitataSe: riceve le sezioni abilitate all'utente (Admin → Utenti → Cambia sezioni).
// intro / intro_en: cosa fa l'app, per chi non l'ha ancora abilitata (scheda bloccata con «Richiedi l'accesso»).
// richiesta: id dell'app nella richiesta all'amministratore (tabella richieste_app, SQL 21); senza, l'app non si richiede.
// App nuova abilitata persona per persona: abilitataSe: (sezioni) => sezioni.includes("app_<id>") — compare da sola in
// Amministrazione (Cambia sezioni, App che può usare, richieste), che legge questo file. abilitataSe: () => true = per tutti.
export const APP = [
  {
    id: "progetti",
    nome: "Progetti",
    nome_en: "Projects",
    descrizione: "Un solo progetto per tutte le app (con il numero CRM, se esiste): LPS, zavorra WRR, torrette e carichi della Mappa, condiviso con i colleghi.",
    descrizione_en: "One project with the CRM number for all apps: LPS, WRR ballast, service outlets and workload map, shared with colleagues.",
    icona: "cartella",
    url: "progetti.html",
    visitatori: false,
    abilitataSe: () => true,
  },
  {
    id: "lps",
    nome: "Progettazione LPS",
    nome_en: "LPS Design",
    descrizione_en: "Lightning protection to CEI EN IEC 62305: risk assessment, 3D air-termination, down conductors, earthing, SPD, bill of materials and OBO details.",
    descrizione: "Protezione contro i fulmini secondo CEI EN IEC 62305: analisi del rischio, captazione 3D, calate, terra, SPD, computo e particolari OBO.",
    icona: "fulmine",
    url: "/appOBOtechHUB/",
    richiesta: "lps",
    intro: ["Analisi del rischio secondo CEI EN IEC 62305-2 e Guida CEI 81-29, con la relazione in Word.", "Edificio in 3D da disegni CAD, PDF, IFC o dalla mappa; captazione con sfera rotolante, maglia e aste OBO.", "Calate, distanza di separazione, isCon, impianto di terra e scelta degli SPD.", "Computo dei materiali con i codici OBO, particolari costruttivi e tavole per AutoCAD e ZWCAD.", "Impianti d'antenna su palo con calate isolate isCon."],
    intro_en: ["Risk assessment to IEC 62305-2 and the Italian CEI 81-29 guide, with the Word report.", "3D building from CAD, PDF, IFC or the map; air-termination with rolling sphere, mesh and OBO rods.", "Down conductors, separation distance, isCon, earthing and SPD selection.", "Bill of materials with OBO codes, construction details and drawings for AutoCAD and ZWCAD.", "Antenna masts with isCon insulated down conductors."],
    abilitataSe: (sezioni) => sezioni.some((s) => !s.startsWith("app_")),
  },
  {
    id: "mappa",
    nome: "Mappa carichi ufficio tecnico",
    nome_en: "Technical office workload map",
    descrizione_en: "Who is working on what, how busy everyone is and where there is room to help: projects, days, hours and quotes.",
    descrizione: "Chi lavora su cosa, quanto è carico e dove c'è spazio per darsi una mano: progetti, giorni, ore e offerte.",
    icona: "carichi",
    url: "mappa-carichi/",
    richiesta: "mappa",
    intro: ["Progetti dell'ufficio tecnico con giorni e ore per persona.", "Mappa dei carichi, calendario e cruscotto: chi è libero e chi è pieno.", "Daily task: le mail tecniche e commerciali gestite ogni giorno.", "Offerte e report delle attività dal CRM."],
    intro_en: ["Technical office projects with days and hours per person.", "Workload map, calendar and dashboard: who is free and who is busy.", "Daily tasks: technical and sales emails handled each day.", "Quotes and activity reports from the CRM."],
    abilitataSe: (sezioni) => sezioni.includes("app_mappa"),
  },
  {
    id: "prodotti",
    nome: "Prodotti OBO",
    nome_en: "OBO products",
    descrizione: "Tutto il catalogo di obo.it aggiornato ogni notte: ricerca di prodotti, articoli e notizie, più codici insieme e novità in evidenza.",
    descrizione_en: "The whole obo.it catalogue updated every night: search products, articles and news, several codes at once and new items highlighted.",
    icona: "prodotti",
    url: "prodotti/",
    // si abilita per persona (Amministrazione → Utenti → Cambia sezioni → Prodotti OBO); i visitatori la vedono
    richiesta: "prodotti",
    intro: ["Tutto il catalogo obo.it, aggiornato ogni notte.", "Ricerca per nome, codice o più codici insieme.", "Nuovi prodotti in evidenza e download in Excel."],
    intro_en: ["The whole obo.it catalogue, updated every night.", "Search by name, code or several codes at once.", "New products highlighted and Excel download."],
    abilitataSe: (sezioni) => sezioni.includes("app_prodotti"),
  },
  {
    id: "torrette",
    nome: "Configuratore torrette",
    nome_en: "Service outlet configurator",
    descrizione: "Torrette a pavimento OBO (GES R2, GESR9…): scegli famiglia, modello e configurazione e scarica la distinta con i codici.",
    descrizione_en: "OBO floor service outlets (GES R2, GESR9…): choose family, model and configuration and download the parts list with codes.",
    icona: "torretta",
    url: "torrette/",
    // si abilita per persona (Amministrazione → Utenti → Cambia sezioni → Configuratore torrette); i visitatori non la vedono
    visitatori: false,
    abilitataSe: (sezioni) => sezioni.includes("app_torrette"),
  },
  {
    id: "zavorra",
    nome: "Zavorra telai inverter WRR",
    nome_en: "WRR inverter frame ballast",
    descrizione: "Zavorra dei telai OBO Magic PV Mount WRR F e WRR D (tabelle delle istruzioni OBO): vento, apparecchi, controllo del telaio e archivio dei calcoli.",
    descrizione_en: "Ballast for OBO Magic PV Mount WRR F and WRR D frames (OBO tables): wind, devices, frame check and calculation archive.",
    icona: "zavorra",
    url: "zavorra-wrr/",
    // si abilita per persona (Amministrazione → Utenti → Cambia sezioni → Zavorra telai inverter WRR)
    richiesta: "zavorra",
    intro: ["Zavorra dei telai OBO Magic PV Mount WRR con le tabelle delle istruzioni OBO.", "Vento della località, apparecchiature appese al telaio e controllo del carico.", "Calcoli salvati nei progetti e relazione per il cliente in Word."],
    intro_en: ["Ballast for OBO Magic PV Mount WRR frames using the OBO instruction tables.", "Local wind, equipment hung on the frame and load check.", "Calculations saved in projects and a Word report for the customer."],
    abilitataSe: (sezioni) => sezioni.includes("app_zavorra"),
  },
  {
    id: "spd",
    nome: "Conversione SPD",
    nome_en: "SPD conversion",
    descrizione: "Dal codice di uno scaricatore DEHN o di altre marche all'equivalente OBO, confrontando tipo, poli, Uc, Up e correnti.",
    descrizione_en: "From a DEHN or other brand's surge arrester code to the OBO equivalent, by comparing type, poles, Uc, Up and currents.",
    icona: "spd",
    url: "spd/",
    // si abilita per persona (Amministrazione → Utenti → Cambia sezioni → Conversione SPD); solo Progetti è per tutti
    richiesta: "spd",
    intro: ["Dal codice di uno scaricatore di un'altra marca all'equivalente OBO.", "Confronto voce per voce di tipo, poli, Uc, Up e correnti.", "Ricerca anche per dati tecnici, copiati dalla scheda."],
    intro_en: ["From another brand's surge arrester code to the OBO equivalent.", "Item-by-item comparison of type, poles, Uc, Up and currents.", "Search by technical data too, copied from the datasheet."],
    abilitataSe: (sezioni) => sezioni.includes("app_spd"),
  },
  {
    id: "antincendio",
    nome: "Antincendio",
    nome_en: "Fire protection",
    descrizione: "Sopralluogo antincendio da telefono o tablet: foto di attraversamenti, compartimentazioni e canaline, con note, appunti e vocali, anche senza rete.",
    descrizione_en: "Fire protection site survey from phone or tablet: photos of penetrations, compartments and cable trays, with notes and voice memos, even offline.",
    icona: "fiamma",
    // vive nel sito di Progettazione LPS (stesse foto e vocali del sopralluogo LPS), con barra e menu suoi (Marco 14/12/2026)
    url: "/appOBOtechHUB/antincendio",
    // si abilita per persona (Amministrazione → Utenti → Cambia sezioni → Antincendio)
    richiesta: "antincendio",
    intro: ["Sopralluogo da telefono o tablet, anche senza rete.", "Foto per tipo: attraversamenti da sigillare, compartimentazioni, canaline e cavi.", "Note scritte o dettate, appunti e messaggi vocali, nello stesso progetto (numero CRM) delle altre app."],
    intro_en: ["Site survey from phone or tablet, even offline.", "Photos by type: penetrations to seal, compartments, cable trays and cables.", "Written or dictated notes and voice memos, in the same project (CRM number) as the other apps."],
    abilitataSe: (sezioni) => sezioni.includes("app_antincendio"),
  },
  {
    id: "staffaggi",
    nome: "Staffaggi OBO",
    nome_en: "OBO support systems",
    descrizione: "Staffaggi con binari MS, mensole e passerelle OBO: configura il supporto, verifica i carichi e scarica distinta, relazione e tavole DXF/PDF.",
    descrizione_en: "Supports with OBO MS rails, brackets and cable trays: configure the support, check the loads and download parts list, report and DXF/PDF drawings.",
    icona: "staffaggi",
    // vive nel sito di Progettazione LPS, con barra e menu suoi; tolta il 22/11/2026, ripristinata il 22/12/2026 (Marco)
    url: "/appOBOtechHUB/staffaggi",
    // si abilita per persona (Amministrazione → Utenti → Cambia sezioni → Staffaggi OBO)
    richiesta: "staffaggi",
    intro: ["Scegli il tipo di supporto e i piani di passerelle.", "Verifica di profilati, mensole e pendini con le tabelle OBO.", "Distinta, relazione Word e tavole DXF e PDF."],
    intro_en: ["Choose the support type and the cable tray levels.", "Rails, brackets and hangers checked with the OBO tables.", "Parts list, Word report and DXF and PDF drawings."],
    abilitataSe: (sezioni) => sezioni.includes("app_staffaggi"),
  },
  {
    id: "antisismico",
    nome: "Antisismico",
    nome_en: "Seismic bracing",
    descrizione: "Azione sismica sugli impianti sospesi (NTC 2018): forza sismica, controventi, disposizione lungo il tratto e carichi sugli ancoranti, con relazione Word.",
    descrizione_en: "Seismic action on suspended services (NTC 2018): seismic force, bracing, layout along the run and anchor loads, with Word report.",
    icona: "onda",
    // vive nel sito di Progettazione LPS, con barra e menu suoi (Marco 21/12/2026); in prova: amministratore e chi viene abilitato
    url: "/appOBOtechHUB/antisismico",
    // si abilita per persona (Amministrazione → Utenti → Cambia sezioni → Antisismico)
    richiesta: "antisismico",
    intro: ["Dai dati sismici del sito alla forza sull'impianto.", "Controventi trasversali e longitudinali: sforzi, numero e posizioni.", "Carichi sugli ancoranti e relazione tecnica in Word."],
    intro_en: ["From the site's seismic data to the force on the services.", "Transverse and longitudinal bracing: forces, number and positions.", "Anchor loads and technical report in Word."],
    abilitataSe: (sezioni) => sezioni.includes("app_antisismico"),
  },
  {
    id: "progetti-area",
    nome: "Progetti in area",
    nome_en: "Projects in my area",
    descrizione: "Progetti del report 06-BI-505 nella mia area, con le aziende che posso andare a trovare. I file restano nel browser.",
    descrizione_en: "Projects from report 06-BI-505 in my area, with the companies I can visit. Files stay in the browser.",
    icona: "cartella",
    url: "progetti-area/",
    soloAdmin: true,
  },
  {
    id: "nota-spese",
    nome: "Nota spese",
    nome_en: "Expense report",
    descrizione: "Nota spese mensile dai PDF delle ricevute, con il modello Excel aziendale compilato. Dati nel mio Google Drive.",
    descrizione_en: "Monthly expense report from receipt PDFs, filled into the company Excel template. Data in my Google Drive.",
    icona: "scontrino",
    url: "nota-spese/",
    soloAdmin: true,
  },
  {
    id: "manutenzione",
    nome: "Manutenzione app",
    nome_en: "App maintenance",
    descrizione: "Metti in manutenzione un'app di OBO Hub o una sezione di Progettazione LPS, senza toccare i dati salvati.",
    descrizione_en: "Put an OBO Hub app or a section of LPS Design under maintenance, without touching saved data.",
    icona: "manutenzione",
    url: "manutenzione-admin.html",
    soloAdmin: true,
  },
  {
    id: "admin",
    nome: "Amministrazione",
    nome_en: "Administration",
    descrizione_en: "For all OBO Hub apps: access requests, users, enabled apps and sections, saved projects, access log, backups and settings.",
    descrizione: "Per tutte le app di OBO Hub: richieste di accesso, utenti, app e sezioni abilitate, progetti salvati, registro degli accessi, copie di sicurezza e impostazioni.",
    icona: "admin",
    url: "/appOBOtechHUB/admin",
    soloAdmin: true,
  },
];
