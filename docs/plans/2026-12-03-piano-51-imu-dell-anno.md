# Piano 51: l'IMU dell'anno (Scadenze e pagamenti)

Chiesto da user1 il 3 dicembre 2026 («IMU e pagamenti»), dopo il piano 50. Tre scritture restavano: l'IMU attesa (`setImuYear`), l'F24 sulla rata (`assignImuF24`), il pagamento assegnato a cedolare o registro (`assignTaxPayment`). **Questo piano fa la prima**; le altre due hanno ognuna il suo piano (52 e 53), perché ogni scrittura ha i suoi rifiuti e il suo annullo da rivedere.

## Dove

In «Scadenze e pagamenti», non in «Tasse e stime»: le rate dell'IMU sono già righe di quella pagina, e Figma 17 non disegna l'IMU. Finora una cartella nuova non aveva modo di inserirle dall'app.

## Che cosa dà il core

- `setImuYear`: un record per **appartamento e anno**: con chi è pagato (`f24Group`), le rate (indice, importo atteso, scadenza: questi due facoltativi), il totale annuo (facoltativo). Una sola operazione, annullabile.
- Un F24 paga la stessa rata di tutti gli appartamenti del gruppo: nello stesso gruppo e anno il numero di rate è uno (`rates-mismatch`).
- Con un F24 già assegnato, gruppo e numero di rate non si cambiano (`has-dependents`); importi e date sì.
- Nessun importo si calcola: né il totale diviso tra le rate, né le scadenze.

## Che cosa si aggiunge

### Entrate

- Nella testata: «IMU dell'anno» (secondario, accanto ad «Aggiungi voce»).
- Nel menu di una riga IMU: «Modifica l'IMU», anche su una rata pagata (correggere l'importo atteso è il rimedio a «diverso dall'atteso»).

### Il pannello «IMU dell'anno»

- **Appartamento \*** e **Anno \***. Se per quella coppia l'IMU c'è già, i campi sotto la mostrano: si modifica, non se ne crea un'altra.
- **Pagato con**: «Un F24 solo per questo appartamento», oppure «Lo stesso F24 di X e Y» per ogni gruppo che ha l'IMU di quell'anno. Il nome del gruppo non si mostra mai: si mostrano gli appartamenti. Di partenza: il gruppo che l'appartamento ha già (quell'anno, o l'ultimo anno prima); senza, uno suo. Se quello di partenza è comune, c'è anche «Un F24 solo per questo appartamento», per uscirne.
- **Rate**: una riga per rata, con **Importo atteso** e **Scadenza**, tutti e due facoltativi. «Aggiungi una rata», «Togli l'ultima rata». Di partenza una rata: nessun numero di rate deciso da Robin. Con altri appartamenti nel gruppo le rate sono quante le loro, e i due pulsanti non ci sono.
- **Totale dell'anno**, facoltativo: per chi conosce solo quello. Allora Robin confronta la somma degli F24 con il totale.
- Importi maggiori di zero; date vere; anno di quattro cifre: il comando non li controlla tutti, quindi li controllano i campi.

### Frasi

- «IMU del 2026 salvata per X.»; «Niente da salvare: l'IMU è già così.» Che si annulla da Notifiche lo dice il pannello, con il suo limite: con un F24 già assegnato alle rate, solo se non cambia il numero di rate né con chi è pagata.
- Rifiuti: una rata ha già il suo F24 (si cambiano importi e scadenze, non il numero di rate né il gruppo); numero di rate diverso da quello del gruppo (solo con una pagina letta prima di una modifica: «I dati sono cambiati»); cartella da controllare; appartamento che non c'è più.

### Annulla

- Notifiche offre «Annulla» per `imu.expected`, con parole sue. Il core lo rifiuta se l'annullo cambierebbe gruppo o numero di rate sotto un F24 assegnato.

### Frasi che cambiano

- Il pannello «Aggiungi voce» e l'elenco vuoto dicevano che l'IMU «arriva dai suoi documenti»: ora dicono dove si inserisce.

## Dati inventati

- I tre appartamenti hanno già l'IMU 2026, due rate, ognuno con il suo F24: «Modifica l'IMU» la mostra. Un altro anno, o un gruppo di due appartamenti, si prova inserendoli.
- Con i dati fissi nessuna scrittura.

## Che cosa resta fuori

- L'F24 sulla rata (piano 52), il pagamento assegnato (piano 53).
- Togliere l'IMU di un anno: il core non lo fa.
- Cambiare la soglia di controllo (impostazione dell'area di lavoro).

## File

- `apps/desktop/src/payables-data.ts`: gli anni IMU nella vista, appartamenti e anno sulla riga, `saveImuYear`.
- `apps/desktop/src/payables.ts`, `payables.css`: il pannello, le entrate.
- `apps/desktop/src/notifications.ts`: «Annulla» per `imu.expected`.
- `apps/desktop/src/demo-data.ts`, `shell-demo.ts`: vista e collegamento.
- Test: `payables-data.test.ts`, `payables.test.ts`, `trial-folder.test.ts`.

## Test

- La vista porta gli anni IMU e, sulla riga, appartamenti e anno.
- Il pannello: mostra l'IMU che c'è al cambio di appartamento o anno; gruppo di partenza; rate bloccate al numero del gruppo; aggiungi e togli; importi, date e anno sbagliati fermati dai campi; che cosa manda.
- `saveImuYear`: salvata, nessuna modifica, i rifiuti.
- Annullo da Notifiche; rifiuto dell'annullo sotto un F24 assegnato.
- Cartella di prova: un anno nuovo compare tra le scadenze.

## Fatto quando

- `?prova#/scadenze`: inserisco l'IMU 2027 di un appartamento e le sue rate compaiono; la modifico; Notifiche la annulla.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; 1440 e 1024, due temi.
