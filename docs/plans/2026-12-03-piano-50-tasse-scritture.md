# Piano 50: Tasse e stime, le scritture (Figma 17)

Chiesto da user1 il 3 dicembre 2026 («Scritture di Tasse»), dopo il piano 49. Primo giro delle scritture: **le stime, la copia dell'anno prima, la conferma di una discrepanza, l'esportazione per il commercialista**. Restano al piano dopo: il pagamento assegnato a una voce (`assignTaxPayment`), l'IMU attesa (`setImuYear`) e l'F24 sulla rata (`assignImuF24`).

Figma 17 disegna solo «Esporta per il commercialista»: il resto segue i pannelli di «Scadenze e pagamenti» (piano 44).

## Che cosa dà il core

- `setTaxEstimate`: una stima per **appartamento**, anno e voce; un'operazione per stima. Zero è una stima valida. Una stima non si toglie: si cambia.
- `copyPreviousTaxYear`: copia le stime dell'anno prima di un appartamento (o di tutti); rifiuta se l'anno ha già una stima (`year-not-empty`) o se non c'è nulla da copiare.
- `confirmTaxDiscrepancy`: una nota su una riga in «Discrepanza»; tiene la differenza di oggi, così una differenza nuova avvisa di nuovo.
- `writeTaxExcel` (già in `documents.ts`): il file in `Riservato_proprietari/Tasse/<anno>`, mai sopra uno che c'è.
- Ogni scrittura dei dati è un'operazione del registro, annullabile.

## Che cosa si aggiunge

### Stima di una voce

- Una colonna in fondo alla tabella: «Stima» su ogni riga (una azione per riga).
- Il pannello sotto la tabella, «Stima di inizio anno: IMU, 2026»: **un campo per appartamento** del contribuente, con la stima che c'è.
  - Vuoto, dove non c'è una stima: resta senza. Dove c'è, il campo è obbligatorio: una stima non si toglie.
  - Zero vale: «€ 0,00» è una stima.
  - Per la cedolare, sotto il campo, la proposta dei contratti (R182): si legge, non si precompila.
- Si scrive solo ciò che cambia, un appartamento dopo l'altro; al primo rifiuto ci si ferma, si dice che cosa è stato salvato e la pagina si rilegge.
- Una voce alla volta, non tutta la griglia: dieci operazioni in un salvataggio riempirebbero Notifiche e potrebbero fermarsi a metà.

### Copia dell'anno prima

- Nell'avviso di inizio anno («nessuna stima»), quando l'anno prima ne ha: «Copia le stime del 2025».
- Una chiamata per appartamento del contribuente (il comando non ha il contribuente): mai «tutti», che toccherebbe l'altro contribuente.
- Dice che cosa ha copiato e per chi non c'era nulla; le stime copiate vanno controllate.

### Conferma di una discrepanza

- Nell'avviso di ogni discrepanza: «Conferma la differenza».
- Pannello con una nota obbligatoria. La riga diventa «Differenza confermata» e l'avviso sparisce; se la differenza cambia, Robin avvisa di nuovo.
- Se intanto la riga non è più una discrepanza, lo dice e rilegge.
- Cambiare la nota di una riga già confermata resta fuori: la riga non porta la nota.

### Esporta per il commercialista

- Il pulsante della testata (Figma), per l'anno scelto. Non rilegge la pagina: un pannello aperto resta. Dice dove ha salvato il file; se c'è già, di spostarlo o rinominarlo.
- Il file porta dati personali: va solo in `Riservato_proprietari`. Non è un dato: non si annulla, si cancella il file.

### Annulla

- Notifiche offre «Annulla» per `tax.estimate`, `tax.copy`, `tax.confirm`, come le altre scritture a mano. Un cambio successivo della stessa stima lo rifiuta il core, e la riga lo dice.

### Frasi

- «Stima salvata. Si annulla da Notifiche.»; più d'una: «Stime salvate: 2. Si annullano da Notifiche, una per una.»; a metà: «Salvata la stima di X; quella di Y no. …», con tutti gli appartamenti non scritti.
- «Nessuna stima cambiata.»
- Rifiuti: cartella da controllare; appartamento che non c'è più; anno che ha già una stima; nulla da copiare.

## Dati inventati

- I dati fissi e la cartella di prova hanno già le stime 2026 di tutti: l'avviso di inizio anno, e quindi «Copia», **non si vedono su `?prova`**. La copia è provata dai test, sul core vero.
- Con i dati fissi nessuna scrittura: i pannelli si aprono, il salvataggio lo dice.

## Che cosa resta fuori

- `assignTaxPayment`, `setImuYear`, `assignImuF24`.
- Cambiare la nota di una conferma; togliere una stima (il core non lo fa: R-G21).
- Una sola operazione per le stime di una voce o per la copia di un contribuente (R-G21).

## File

- `apps/desktop/src/taxes-data.ts`: appartamenti con `id`, stime per appartamento, «si può copiare»; `saveEstimates`, `copyEstimates`, `confirmDifference`, `exportTaxes`.
- `apps/desktop/src/taxes.ts`, `taxes.css`: colonna, pannelli, pulsanti.
- `apps/desktop/src/payables.ts`: il campo dell'importo accetta lo zero e un'altra etichetta; il campo di testo.
- `apps/desktop/src/notifications.ts`: «Annulla» per le tre operazioni.
- `apps/desktop/src/demo-data.ts`, `shell-demo.ts`: la vista e il collegamento.
- Test: `taxes-data.test.ts` (anche gli annulli), `taxes.test.ts`, `trial-folder.test.ts`.

## Test

- La vista porta gli `id` degli appartamenti, le stime per appartamento e «si può copiare».
- Stime: solo i campi cambiati; zero; vuoto senza stima; vuoto con stima rifiutato dal campo; rifiuto a metà.
- Copia: per appartamento; nulla da copiare per uno; anno non vuoto.
- Conferma: nota obbligatoria; la riga diventa confermata; non più discrepanza.
- Esporta: scritto, c'è già.
- Annullo da Notifiche di stima, copia e conferma.
- Cartella di prova: le scritture sul core vero.

## Fatto quando

- `?prova#/tasse`: cambio una stima e la riga cambia; confermo la discrepanza di Paolo e l'avviso sparisce; Notifiche le annulla; l'esportazione dice dove ha salvato.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; 1440 e 1024, due temi.
