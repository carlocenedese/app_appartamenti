# Piano 52: l'F24 sulla rata dell'IMU (Scadenze e pagamenti)

Chiesto da user1 il 3 dicembre 2026 («IMU e pagamenti»), dopo il piano 51. Seconda delle tre scritture: `assignImuF24`. Il pagamento assegnato a cedolare o registro è il piano 53.

## Dove

Sulla riga della rata, in «Scadenze e pagamenti»: è la rata che aspetta il suo F24. Finora una rata dell'IMU non aveva modo di diventare pagata dall'app.

## Che cosa dà il core

- `assignImuF24`: assegna un movimento a una rata (gruppo, anno, indice), sempre a mano, in un'operazione annullabile (`imu.assign`).
- Il movimento è un F24 proposto (il profilo della banca lo riconosce) oppure un F24 già confermato in «Da rivedere» per l'appartamento del suo conto, senza rata.
- Rifiuta: movimento che non è un F24 da assegnare; rata che non c'è; appartamento del conto fuori dal gruppo della rata; rata che ha già un F24; movimento che paga già una voce scritta a mano o una tassa.
- Lo stato della rata dopo è del core: pagata, oppure pagata con importo diverso dall'atteso.

## Che cosa si aggiunge

### Entrata

- Nel menu di una riga IMU non pagata: «Assegna F24», prima di «Modifica l'IMU». Solo se c'è almeno un F24 da assegnare da un conto degli appartamenti della rata.

### Il pannello «Assegna F24 · IMU, rata 2/2 2026»

- **F24 \***: un elenco, uno per movimento: giorno, importo, parole della banca, appartamento del conto. Dal più recente. Nessuno è scelto per importo o data: se ce n'è uno solo è quello, se sono di più si sceglie.
- «Assegna». La pagina si rilegge: la rata prende lo stato che dà il core.

### Frasi

- «F24 assegnato alla rata. Si annulla da Notifiche.»; «Questo F24 è già assegnato a questa rata.»
- Rifiuti: la rata ha già il suo F24; il movimento paga già un'altra voce; dati cambiati (movimento non più da assegnare, rata che non c'è più, conto fuori dal gruppo); cartella da controllare.
- In «Da rivedere», sotto «È un F24»: se paga l'IMU, si conferma per l'appartamento del conto e poi si assegna alla rata in «Scadenze e pagamenti».

### Annulla

- Notifiche offre «Annulla» per `imu.assign`, con parole sue.

## Che cosa resta fuori

- «Ricorda il gruppo per i prossimi F24» (`rememberRule`) e il suggerimento della rata (`imuSuggestion`): senza la regola non c'è suggerimento da mostrare.
- Assegnare dall'altra parte, dal movimento in «Da rivedere».
- Il pagamento assegnato a cedolare o registro (piano 53).

## Dati inventati

- Nella cartella di prova gli F24 della prima rata sono già assegnati e il profilo della banca non riconosce gli F24. Per provare: in «Da rivedere» si conferma l'uscita senza documento come «È un F24» per il suo appartamento; poi in «Scadenze e pagamenti» la rata di dicembre di quell'appartamento offre «Assegna F24». L'importo è diverso dall'atteso, e la rata lo dice.
- Con i dati fissi nessun F24 da assegnare: la voce di menu non c'è.

## File

- `apps/desktop/src/payables-data.ts`: gli F24 da assegnare nella vista, gruppo e indice sulla riga, `assignF24`.
- `apps/desktop/src/payables.ts`: voce di menu e pannello.
- `apps/desktop/src/notifications.ts`: «Annulla» per `imu.assign`.
- `apps/desktop/src/movements.ts`: la frase sotto «È un F24».
- `apps/desktop/src/demo-data.ts`, `shell-demo.ts`: vista e collegamento.
- Test: `payables-data.test.ts`, `payables.test.ts`, `trial-folder.test.ts`.

## Test

- La vista porta gli F24 da assegnare (confermati senza rata, e proposti) e non gli altri movimenti.
- Il pannello: solo gli F24 dei conti degli appartamenti della rata; che cosa manda; la voce di menu manca senza F24 o su una rata pagata.
- `assignF24`: assegnato, già così, i rifiuti.
- Annullo da Notifiche.
- Cartella di prova: confermo l'uscita come F24, la assegno alla rata, la rata è pagata; Notifiche lo annulla.

## Fatto quando

- `?prova`: il percorso dei dati inventati, e l'annullo.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; 1440 e 1024, due temi.
