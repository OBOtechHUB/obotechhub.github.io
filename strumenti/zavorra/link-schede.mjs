// Elenco dei link alle schede tecniche di inverter e quadri di stringa (Zavorra WRR), per il controllo mensile
// dei link con lychee (.github/workflows/controllo-schede.yml). Uso: node strumenti/zavorra/link-schede.mjs > link-schede.md
import { DATI } from '../../zavorra-wrr/dati.js';

const righe = new Map();
for (const [tipo, lista] of [['Inverter', DATI.inverter || []], ['Quadro di stringa', DATI.quadri || []]]) {
  for (const x of lista) {
    if (!x.fonte) continue;
    const r = righe.get(x.fonte) || []; r.push(`${tipo} ${x.marca} ${x.modello}`); righe.set(x.fonte, r);
  }
}
console.log('# Schede tecniche di Zavorra WRR\n');
for (const [url, chi] of righe) console.log(`- ${chi.join('; ')}: <${url}>`);
