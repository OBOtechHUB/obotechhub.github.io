// Dati delle cassette: box portafrutti alle disaccoppiate e coperchio TUK2 GV (7428140) automatico con il tubo.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, 'sorgente/dati-sistemi.json'), 'utf8'));
const codici = (s) => (s.box || []).map((b) => b.codice);
test('disaccoppiate: box MT4 6I (dim. 4) e MT9 12I / GTI 14 (dim. 9)', () => {
  assert.ok(codici(D.DISACC_4).includes('7407577'));
  assert.ok(codici(D.DISACC_9).includes('7407579') && codici(D.DISACC_9).includes('7429196'));
});
test('con il tubo telescopico entra sempre 7428140', () => {
  for (const k of ['DISACC_4', 'DISACC_9', 'CASS_LIV_4', 'CASS_LIV_9'])
    assert.strictEqual(D[k].accessorio_obbligatorio_per_uscita.tubo.codice, k && '7428140', k);
  for (const g of D.SEMINATO.gruppi) assert.strictEqual(g.accessorio_obbligatorio_per_uscita.tubo.codice, '7428140');
});
