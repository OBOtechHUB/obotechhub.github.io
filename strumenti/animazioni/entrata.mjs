// Punto di ingresso del file unico per il browser (comune/animazioni-lib.js), creato dal flusso «Librerie grafiche».
// Le pagine non usano mai le librerie direttamente: passano da comune/animazioni.js, che funziona anche se questo file manca.
import autoAnimate from "@formkit/auto-animate";
import "number-flow"; // registra l'elemento <number-flow>
import { canAnimate } from "number-flow";

window.oboAnimazioniLib = { autoAnimate: autoAnimate, numeriAnimabili: !!canAnimate, versioni: __VERSIONI__ };
