/*
 * Progetti in area – lettura automatica della cartella dei file mensili (File System Access API, Chrome/Edge).
 * Marco sceglie la cartella una sola volta (di rete o sincronizzata): il browser ne ricorda il collegamento e,
 * con la VPN aziendale attiva, a ogni apertura rilegge solo i file nuovi o cambiati.
 * Qui non c'è nulla del browser a parte l'oggetto «cartella» passato dalla pagina: si prova con cartella finta (cartella.test.js).
 */
// i file mensili si chiamano OBOBETT1__Mese_Anno.XLSX oppure OBOBETTE__Mese_Anno.XLSX (due serie nella stessa cartella)
export const RE_MENSILE = /^OBOBETT[A-Z0-9]__.*\.xlsx$/i;
export const RE_BDS = /^Transcodifica_Categorie_BDS\.xlsx$/i;

/* cerca nella cartella (e in 2 livelli di sottocartelle) i file mensili e il file BDS; salta i file temporanei di Excel (~$) */
export async function scansiona(dir, livello = 0) {
  const mensili = [], bds = [], altri = [];
  for await (const [nome, h] of dir.entries()) {
    if (nome.startsWith("~$") || nome.startsWith(".")) continue;
    if (h.kind === "file") {
      if (RE_MENSILE.test(nome)) mensili.push({ nome, h });
      else if (RE_BDS.test(nome)) bds.push({ nome, h });
      else if (/\.xls[xmb]?$/i.test(nome)) altri.push(nome);
    } else if (h.kind === "directory" && livello < 2) {
      const r = await scansiona(h, livello + 1);
      mensili.push(...r.mensili); bds.push(...r.bds); altri.push(...r.altri);
    }
  }
  return { mensili, bds, altri };
}

/*
 * Legge i file trovati. `cache` = { get(chiave), set(chiave, valore) } (IndexedDB nella pagina); `leggi(buffer)` = leggiXlsx.
 * Un file già letto con stessa dimensione e data di modifica non si rilegge. Se due file hanno lo stesso nome in cartelle diverse vince quello modificato per ultimo.
 * Ritorna { lista:[{ver,opp,az,nome}], infos, bds:[righe], riusati, letti }.
 */
export async function leggiCartella(dir, { cache, leggi, versione, avanza }) {
  const { mensili, bds, altri } = await scansiona(dir);
  const perNome = new Map();
  for (const m of mensili) {
    const f = await m.h.getFile();
    const cur = perNome.get(m.nome.toLowerCase());
    if (!cur || f.lastModified > cur.f.lastModified) perNome.set(m.nome.toLowerCase(), { ...m, f });
  }
  const trovati = [...perNome.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  const lista = [], infos = []; let riusati = 0, letti = 0;
  for (let i = 0; i < trovati.length; i++) {
    const { nome, f } = trovati[i];
    const sig = f.size + ":" + f.lastModified;
    if (avanza) avanza(`Leggo ${nome} (${i + 1}/${trovati.length})…`);
    let c = await cache.get("f:" + nome);
    if (c && c.sig === sig) riusati++;
    else {
      const w = await leggi(await f.arrayBuffer());
      c = { sig, opp: w.opp, az: w.az, bds: w.bds, fogli: w.fogli }; await cache.set("f:" + nome, c); letti++;
    }
    let ver = versione(nome), guessed = false;
    if (ver == null) { ver = f.lastModified; guessed = true; }
    lista.push({ ver, opp: c.opp, az: c.az, nome });
    infos.push({ name: nome, ver, guessed, opp: c.opp.length, az: c.az.length, bds: (c.bds || []).length, sheets: c.fogli, modificato: f.lastModified });
  }
  let bdsRows = [];
  if (bds.length) {
    let ultimo = null;
    for (const b of bds) { const f = await b.h.getFile(); if (!ultimo || f.lastModified > ultimo.f.lastModified) ultimo = { b, f }; }
    const sig = ultimo.f.size + ":" + ultimo.f.lastModified;
    let c = await cache.get("f:" + ultimo.b.nome);
    if (!(c && c.sig === sig)) { const w = await leggi(await ultimo.f.arrayBuffer()); c = { sig, opp: [], az: [], bds: w.bds, fogli: w.fogli }; await cache.set("f:" + ultimo.b.nome, c); }
    bdsRows = c.bds || [];
  }
  return { lista, infos, bds: bdsRows, riusati, letti, trovati: trovati.length, altri };
}
