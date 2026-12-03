# Piano 47: giroconti da confermare (Da rivedere · Movimenti)

Chiesto da user1 il 3 dicembre 2026 («Prima i giroconti»), dopo il piano 46. **Solo i giroconti**: le uscite da confermare (categoria, appartamento, regola, F24) sono un lavoro a parte, più grande, e restano al piano dopo. Finché mancano, il saldo tra conti non conta le uscite pagate per un altro appartamento né gli F24 da ripartire.

## Che cosa dà il core

- Un movimento la cui controparte ha l'IBAN di un altro conto del gruppo è un giroconto. La prova senza scrivere della riconciliazione (`runReconciliation`, `dryRun`) lo dà come proposta (`transfers.proposals`): da quale conto a quale, i movimenti possibili dall'altra parte («gambe»), il motivo (`new-pair`, `several-legs`, `purpose-conflict`).
- `confirmTransfer`: lo conferma con uno scopo (`saldo`, `mutuo`, `altro`), l'altra gamba e «ricorda la coppia». Solo `saldo` tocca il saldo tra conti. Con «ricorda», finché la coppia ha un solo scopo, gli altri giroconti con gli stessi conti e lo stesso verso (quelli in attesa e quelli dopo) si scrivono da soli alla prossima apertura.
- Un giroconto confermato con una gamba sola si completa da solo solo se l'altro movimento nomina questo conto con l'IBAN, ha lo stesso importo e una data entro i giorni del core (`TRANSFER_LEG_DAYS`).
- La conferma è un'operazione del registro (`transfer.confirm`), che il core sa annullare.
- Figma 04 non disegna questa riga: si usa la forma delle altre righe della tabella.

## Che cosa si aggiunge

### La riga

- In «Da rivedere · Movimenti», una riga per ogni proposta di giroconto, sul suo movimento: «Da confermare», «Giroconto da A · Conto a B · Conto», e il motivo:
  - `new-pair`: «nessuno scopo ricordato tra questi due conti in questo verso»;
  - `several-legs`: «più movimenti possibili sull'altro conto»;
  - `purpose-conflict`: «tra questi conti ci sono giroconti con scopi diversi».
- Azione: «Conferma» (per i lettori di schermo «Conferma il giroconto del … di …»).
- Il core non chiede mai «da chi?» per un bonifico che arriva da un conto del gruppo. Se lo stesso movimento avesse anche un abbinamento proposto a una bolletta, vince il giroconto: la controparte è un conto del gruppo. Le righe delle gambe restano come sono: spariscono da sole quando il giroconto le prende.

### Il pannello

Sotto la tabella, come «Scegli i mesi»: titolo, il movimento di cui parla, Esc e «Annulla» chiudono, il fuoco torna al pulsante.

- **Scopo \***: «Restituzione tra conti», «Mutuo», «Altro». Nessuna scelta di partenza, salvo lo scopo che la coppia ha già (lo dà il core). Sotto la scelta: «Conta in «Saldo tra conti» come restituzione dal primo conto al secondo» oppure «Non tocca il saldo tra conti» (sempre così tra due conti dello stesso appartamento).
- **L'altro movimento**:
  - nessuna gamba: «Robin non trova l'altro movimento negli estratti. Se l'altro estratto lo riporta come giroconto da questo conto, con lo stesso importo e una data entro 5 giorni da questo movimento, si collega da solo.» (i giorni sono quelli del core);
  - una: «Va insieme al movimento del … sull'altro conto.»;
  - più d'una: scelta obbligatoria fra le gambe. Niente «Nessuno di questi»: una gamba che nomina questo conto con l'IBAN sarebbe collegata dal core all'apertura dopo (R-G18). Se nessuna è quella giusta, l'aiuto dice di sistemare prima quei movimenti nelle loro righe.
- **«Ricorda questi due conti»**, acceso di partenza come nella riga di comando (spento = «solo questa volta»). La frase dice che, finché in questo verso i due conti hanno un solo scopo, gli altri giroconti tra loro (quelli già in elenco, alla prossima apertura, e i prossimi) si registrano da soli con quello, e che non hanno «Annulla» (R422, R-G9).
- **Avviso di doppio conteggio**: se tra gli stessi due conti, nello stesso verso, c'è una restituzione registrata a mano dello stesso importo, il pannello lo dice con la sua data: se è lo stesso giroconto va annullata da Notifiche prima di confermare come restituzione, oppure il giroconto si conferma come «Altro» senza «Ricorda questi due conti». Solo un avviso: niente si blocca né si collega.
- «Conferma il giroconto» resta spento finché manca lo scopo (o la gamba, se va scelta).
- La conferma manda le gambe come mostrate: se la proposta è cambiata il core la rifiuta, e la frase dice di ricaricare.

### Frasi

- Confermato: «Giroconto confermato. Si annulla da Notifiche.»
- Rifiuti: cartella da controllare; proposta cambiata («La proposta non c'è più: ricarica la pagina.»); gamba non ammessa.
- Annullato da Notifiche: «Annullato: il giroconto torna in Da rivedere.» Se Robin ha poi collegato l'altro movimento, l'annullo si rifiuta con una frase sua (non «annulla prima le modifiche fatte dopo», che non hanno «Annulla»).

### Saldo tra conti (piano 46)

Due frasi diventano false e si correggono:

- la nota in fondo: i giroconti letti dagli estratti si confermano in Da rivedere, e come restituzione riducono il saldo;
- il pannello «Registra restituzione»: è per una restituzione che non passa da un estratto; un giroconto dell'estratto si conferma in Da rivedere, e registrato anche qui conterebbe due volte.

## Dati inventati

- I tre conti inventati prendono un IBAN di prova (quelli di `fixtures/README.md`).
- Un movimento in uscita dal conto di Corte degli Olmi 2 verso l'IBAN del conto di Via dei Tigli 4, € 100,00, senza l'altra gamba: così non tocca il bonifico da confermare su Via dei Tigli 4.
- Nella cartella di prova la riga compare in Movimenti; confermata come restituzione, il saldo della coppia scende di € 100,00.
- Dati fissi: la stessa riga, e la conferma risponde come le altre («con i dati fissi non si salva»).

## Che cosa resta fuori

- **Uscite da confermare** e **F24 da ripartire**: piano a parte.
- **«Annulla» dei giroconti scritti da soli** (`transfer.reconcile`): il core non ha la cancellazione uno per uno (R-G9).
- **Collegare una restituzione a mano al suo giroconto**: solo l'avviso; lo decida il core (R-G18).
- **Cambiare lo scopo** di un giroconto già confermato: si annulla da Notifiche e si conferma di nuovo, finché Robin non gli ha collegato l'altro movimento; dopo, dall'app non si cambia più (R-G9).
- **L'altro movimento che arriva dopo i giorni del core**: con la coppia ricordata diventa un secondo giroconto e conta due volte (R-G18).

## File

- `apps/desktop/src/movements-data.ts`: la proposta di giroconto nelle righe, `confirmGiro`.
- `apps/desktop/src/movements.ts`, `movements.css`: riga e pannello.
- `apps/desktop/src/notifications.ts`: «Annulla» per `transfer.confirm`.
- `apps/desktop/src/balances.ts`: le due frasi.
- `apps/desktop/src/demo-data.ts`, `trial-folder.ts`, `shell-demo.ts`: IBAN, movimento, riga fissa, collegamento.
- Test: `movements-data.test.ts`, `movements.test.ts`, `balances.test.ts`, `trial-folder.test.ts`.

## Test

- Un movimento verso l'IBAN di un altro conto dà la riga del giroconto con conti, gambe e motivo; niente si scrive.
- Anche la sola gamba in entrata dà la riga, e l'incasso degli inquilini resta com'è.
- Confermato come restituzione, il saldo tra conti della coppia scende; come «altro» no.
- La restituzione a mano dello stesso importo tra gli stessi conti è segnalata nella riga.
- Proposta cambiata: rifiuto con la sua frase.
- Annullo da Notifiche: il giroconto torna in Da rivedere; dopo il completamento dell'altra gamba l'annullo si rifiuta con la frase giusta.
- Il pannello: senza scopo non conferma; con più gambe chiede la scelta; manda scopo, gamba, «ricorda».

## Fatto quando

- `?prova#/movimenti` mostra il giroconto; confermato come restituzione, «Saldo tra conti» scende da € 463,04 a € 363,04; Notifiche lo annulla.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; confronto a 1440 e a 1024, nei due temi.
