# Piano 53: le uscite «Tasse» assegnate a cedolare o registro (Tasse e stime)

Chiesto da user1 il 3 dicembre 2026 («IMU e pagamenti»), dopo i piani 51 e 52. Terza delle tre scritture: `assignTaxPayment`.

## Dove

In «Tasse e stime», sotto la tabella del contribuente: è lì che una voce resta «da verificare» perché «un'uscita «Tasse» dell'anno non è assegnata a una voce», e finora non c'era modo di assegnarla.

## Che cosa dà il core

- `assignTaxPayment`: scrive le parti di un'uscita «Tasse» (voce cedolare o registro, anno, importo) in un'operazione annullabile (`tax.assign`). Scrivere di nuovo sostituisce le parti di prima.
- Le parti devono fare l'importo dell'uscita. Su un F24 che paga anche una rata dell'IMU devono restare sotto: il resto è la rata (R307).
- Rifiuta: parti non valide (nessuna, importo non positivo, stessa voce e anno due volte), movimento che non c'è, movimento che non è un'uscita «Tasse» contabilizzata, somma sbagliata, cartella da controllare.
- Non c'è un comando che toglie un'assegnazione: si annulla da Notifiche.

## Che cosa si aggiunge

### L'elenco «Uscite «Tasse» del {anno}»

Sotto la tabella, per il contribuente scelto. Una riga per uscita: giorno, parole della banca e appartamento, importo, «Assegnata a», azione.

- Le uscite che il core segnala come non assegnate: classe «Tasse» (anche F24 senza rata) di un appartamento del contribuente, contabilizzate, dell'anno, che non pagano una voce di «Scadenze e pagamenti». «Assegnata a»: «da assegnare».
- Gli F24 dell'anno su una rata dell'IMU: «rata IMU», più le parti se ce ne sono. Azione «Dividi»: il resto dell'F24 è la rata, che il core confronta di nuovo con il suo importo atteso.
- Le uscite già assegnate, del giorno o con una parte dell'anno scelto: le parti («Cedolare secca 2026 € 67,00»). Se il core non le conta più: «non più valida».
- Senza uscite l'elenco non c'è.

### Il pannello «Assegna»

- Una o più parti: **Voce \*** (Cedolare secca, Imposta di registro e proroghe; nessuna scelta in partenza), **Anno di riferimento \*** (mai proposto), **Importo \***. «Aggiungi una parte», «Togli l'ultima parte».
- Con una sola parte possibile e un'uscita senza rata IMU, l'importo parte dall'importo dell'uscita: è l'unico che il core accetta. Su un F24 con rata IMU non parte da nulla.
- Le parti già scritte sono nei campi: «Salva» le sostituisce.
- Su un F24 senza rata: si dice di assegnarlo prima alla rata in «Scadenze e pagamenti», se paga anche l'IMU.
- La somma la controlla il core; il rifiuto dice quanto devono fare le parti.

### Annulla

- Notifiche offre «Annulla» per `tax.assign`, con parole sue.
- Annullare la classificazione di un'uscita assegnata a una tassa è rifiutato dal core: la frase ora lo dice (prima parlava della regola ricordata).

## Che cosa resta fuori

- Togliere un'assegnazione senza Notifiche (manca il comando: R-G24).
- Un'uscita «Tasse» che paga altro (bollo, TARI): il core la toglie dalla segnalazione solo se una voce di «Scadenze e pagamenti» è segnata pagata con quel movimento, e l'app oggi segna pagato solo con una data. Resta «da assegnare» e tiene le tre voci «da verificare»: vicolo cieco, in R-G24.
- La somma in diretta mentre si scrive: il front end non calcola.

## Dati inventati

- Nella cartella di prova nessuna uscita «Tasse» da assegnare. Per provare: in «Da rivedere» si classifica l'uscita senza documento come «Tasse» per il suo appartamento; in «Tasse e stime» cedolare, IMU e registro del contribuente diventano «da verificare» e l'uscita compare nell'elenco; assegnata, la segnalazione sparisce e il pagato della voce sale.
- Con i dati fissi l'elenco porta solo gli F24 della prima rata dell'IMU («rata IMU»); «Salva» dice che i dati fissi non si scrivono.

## File

- `apps/desktop/src/taxes-data.ts`: le uscite nella vista, `assignTaxParts`.
- `apps/desktop/src/taxes.ts`, `taxes.css`: elenco e pannello.
- `apps/desktop/src/payables.ts`: `yearField` anche obbligatorio, esportato.
- `apps/desktop/src/notifications.ts`: «Annulla» per `tax.assign`; frase per la classificazione tenuta da una tassa.
- `apps/desktop/src/demo-data.ts`, `shell-demo.ts`: vista e collegamento.
- Test: `taxes-data.test.ts`, `taxes.test.ts`, `notifications.test.ts`, `trial-folder.test.ts` (anche Notifiche, sul core vero).

## Test

- La vista: l'uscita non assegnata c'è, e non ci sono quella di un altro anno, di un altro contribuente, non contabilizzata, un'entrata, una pagata da una voce, una classe non «Tasse»; l'F24 con rata è «rata IMU»; l'assegnata porta le parti, anche se del giorno di un altro anno; quella con somma sbagliata è «non più valida».
- `assignTaxParts`: scrive, «già così», ogni rifiuto con le sue parole.
- Il pannello: campi vuoti fermano; che cosa manda; parti di prima nei campi; aggiungi e togli.
- Notifiche: «Annulla» di `tax.assign`; la classificazione tenuta da una tassa.
- Cartella di prova: classificare, vedere la segnalazione, assegnare, vederla sparire.
