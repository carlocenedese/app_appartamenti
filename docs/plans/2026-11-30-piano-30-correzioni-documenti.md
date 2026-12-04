# Piano 30: correzioni a mano e «Non è una bolletta» (core)

Richiesto dalla schermata 03 «Da rivedere · Documenti». Scelta di user1 del 30 novembre 2026: prima
il core, poi la schermata. Ramo `feat/core-correzioni`, da `main`.

Oggi `importBill` in modo `manual` conferma la lettura così com'è: un campo letto male (la scadenza
«2O/12/2026» della schermata 03) non si corregge, e un documento che non è una bolletta resta «da
rivedere» per sempre.

## Che cosa entra

1. **Correzioni** (`BillCorrectionsSchema`, `correctedReading`): i campi di una bolletta che la
   persona scrive a mano (tipo, fornitore, numero, data di emissione, scadenza, inizio e fine del
   periodo, importo). `correctedReading(result, corrections)` dà la lettura con quei valori al
   posto di quelli letti, sicurezza `high` e senza fonte; con un tipo scritto a mano una lettura
   non riconosciuta diventa una bolletta da confermare.
2. **`importBill`** accetta `corrections`, solo in modo `manual` (in `auto` è un errore del
   chiamante): la proposta nasce dalla lettura corretta, il controllo dei byte resta sulla lettura
   originale. Il registro dice quali campi sono stati scritti a mano (`reason` dell'operazione).
3. **`dismissPendingDocument`**: «Non è una bolletta». Il documento in attesa diventa `deleted`
   con un'operazione `document.dismiss` che si può annullare; il PDF resta dov'è.
4. **`inboxFileState(store, fileHash, pages?)`**: per la lettura di Da_smistare, che cosa sa già
   il gruppo di un PDF: `registered`, `partial`, `waiting`, `dismissed`, `undone`, `new` (R418).
5. **`holdForReview`** in `importBill`: il file di una registrazione annullata va a una persona.

## Che cosa resta fuori

- Correzioni degli avvisi TARI (parti e rate): non disegnate.
- Il consumo: non è nella schermata 03.
- «Va bene così» sull'allarme consumi: nessun modello (R332).

## Decisioni

R418 in `docs/progress.md`.
