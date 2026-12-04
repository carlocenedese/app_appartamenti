# Piano 48: uscite da confermare (Da rivedere · Movimenti)

Chiesto da user1 il 3 dicembre 2026 («Le uscite»), dopo il piano 47. Un solo comando del core entra: `confirmOutgoing`, la classificazione di un'uscita. **Restano fuori**, ognuno con il suo piano: il pagamento a un inquilino (`confirmTenantOutgoing`: caparra restituita, conguaglio a credito), l'assegnazione di un F24 a una rata dell'IMU (`assignImuF24`, schermata Tasse), il rimborso in entrata di un fornitore.

## Che cosa dà il core

- Un'uscita che nessuna fase prima ha usato (né bolletta, né rata, né giroconto) è una proposta della prova senza scrivere (`outgoing.proposals`): `p-uscita-` con un motivo (`new-counterparty`, `no-counterparty`, `rule-conflict`, `undone`) e a volte un tipo suggerito; `p-f24-` se il profilo della banca la riconosce come F24.
- `confirmOutgoing`: tipo (`utenze`, `tasse`, `condominio`, `altro`), appartamento a cui la spesa appartiene (uno qualunque del gruppo), «ricorda» (una regola per quella controparte su quel conto), e «è un F24» (allora il tipo è `tasse` e nessuna regola).
- Una classificazione è un'informazione: **non crea costi nel conguaglio** e non registra pagamenti.
- Nel saldo tra conti conta solo se l'appartamento scelto non è quello del conto: allora quell'appartamento deve l'importo all'altro. Un F24 del proprio appartamento resta tra le voci da ripartire: esce da lì solo se paga l'IMU, è assegnato alla sua rata e la rata lo conta.
- Una regola ricordata classifica da sola le uscite dopo (`outgoing.reconcile`), all'apertura. Mai per un F24, mai verso l'IBAN di un pagante di un inquilino.
- `cancelAutomaticClass`: toglie una classificazione automatica; il movimento torna da rivedere (`undone`) e non è più automatico.

## Che cosa si aggiunge

### La riga

- Una riga per ogni proposta, sul suo movimento: «Da classificare» e il motivo a parole («nessuna regola ricordata per questa controparte su questo conto», «senza controparte», «regole diverse ricordate per questa controparte», «una classificazione automatica è stata annullata»); per un F24 «F24 · sempre da confermare».
- Azione: «Classifica».
- Un addebito che ha anche una bolletta proposta tiene la riga «Abbina»: una azione per riga. Classificarlo da lì non si può ancora (R-G19).

### Il pannello

Sotto la tabella, come per i giroconti. Prima frase: una classificazione dice di che cosa è la spesa e di quale appartamento; non crea costi nel conguaglio e non registra pagamenti agli inquilini; l'addebito di una bolletta o di una rata che Robin non ha ancora va lasciato in attesa del documento, perché classificato a mano non si abbina più senza annullare la classificazione.

- **Tipo \***: «Utenze», «Tasse», «Condominio», «Altro». Nessuna scelta di partenza; il tipo suggerito dal core sta solo per primo nell'elenco.
- **«È un F24»**, prima del tipo: acceso sulle proposte `p-f24-`, si può accendere a mano sulle altre (un profilo della banca senza il suo testo non li riconosce). Acceso: il tipo è «Tasse», «Ricorda» sparisce; sotto la casella c'è scritto perché.
- **Appartamento \***: di partenza quello del conto. Sotto, che cosa fa al saldo:
  - quello del conto: «Non tocca il saldo tra conti.»;
  - un altro: «Entra in «Saldo tra conti»: X deve questo importo a Y.»;
  - F24 del proprio appartamento: resta tra le voci da chiarire del saldo; se paga l'IMU di più appartamenti andrà diviso tra loro dalla rata dell'IMU, cosa che Robin non fa ancora;
  - F24 di un altro appartamento: conta per intero nel saldo e non si potrà più assegnare a una rata.
- **«Ricorda questa controparte»**: solo quando il core può salvare la regola (c'è una controparte, non è un F24, non è l'IBAN di un inquilino). Acceso di partenza, come la riga di comando. La frase dice che le altre uscite uguali su questo conto si classificano da sole (quelle già in elenco alla prossima apertura), tranne quelle di cui è stata annullata una classificazione automatica, e che da Notifiche si annullano tutte quelle di un'apertura insieme, anche di altre controparti, per poi classificarle a mano. Se una regola può esserci già (in conflitto, o una classificazione automatica annullata) dice che una regola diversa ricordata prima finisce il giorno prima di questo movimento e la nuova vale da lì in poi.
- **Verso un inquilino**: se la controparte è l'IBAN di un pagante di un inquilino, un avviso dice di non classificare qui una restituzione di caparra o di conguaglio.
- Mentre la conferma è in corso pulsante e scelte restano spenti.

### Frasi

- Classificato: «Movimento classificato. Si annulla da Notifiche.»; con la regola salvata (lo dice il core): «Movimento classificato e controparte ricordata. Si annulla da Notifiche.»
- Rifiuti: cartella da controllare; proposta cambiata; appartamento non più nel gruppo; una regola per questa controparte comincia da quel giorno o dopo («conferma senza «Ricorda»»).

### Annulla

- Notifiche offre «Annulla» per la classificazione fatta a mano (`outgoing.confirm`): il movimento torna in Da rivedere e le regole tornano com'erano prima. Se la regola salvata con essa ha già classificato altre uscite, il core rifiuta l'annullo finché quelle restano: la frase dice di annullare prima le righe «Classificate le uscite», e che così tornano da classificare a mano tutte le uscite di quell'apertura.
- E per quelle che Robin ha classificato da solo (`outgoing.reconcile`): una per una con `cancelAutomaticClass`, come per gli incassi. R422 le aveva lasciate senza «Annulla» perché, annullate, non avevano dove ricomparire: ora tornano in questa pagina.

## Dati inventati

- Un'uscita di € 120,00 dal conto di Via dei Tigli 4 verso una ditta inventata: nella cartella di prova è una riga da classificare. Classificata per Vicolo del Pozzo 7, apre la coppia in «Saldo tra conti».
- La cartella di prova non ha un profilo della banca: un F24 si prova accendendo «È un F24».
- Dati fissi: la stessa riga.

## Contatore

Il numero accanto a «Da rivedere» è del core e conta già le uscite. Con questo piano l'elenco le mostra, quindi il numero e l'elenco si avvicinano. In una cartella vera con molti addebiti mai classificati le righe possono essere tante: ogni controparte ricordata toglie le sue all'apertura dopo.

## Che cosa resta fuori

- Pagamento a un inquilino, assegnazione di un F24 a una rata, rimborso in entrata.
- Classificare un addebito che ha una bolletta proposta.
- «Documento mancante» per una classificazione «Utenze» o «Condominio» senza bolletta.
- Cambiare una classificazione: si annulla e si rifà.

## File

- `apps/desktop/src/movements-data.ts`: la proposta `outgoing` nelle righe, `confirmExpense`.
- `apps/desktop/src/movements.ts`: riga e pannello.
- `apps/desktop/src/notifications.ts`: «Annulla» per `outgoing.confirm` e, una per una, per `outgoing.reconcile`.
- `apps/desktop/src/demo-data.ts`, `trial-folder.ts`, `shell-demo.ts`: movimento inventato, riga fissa, collegamento.
- Test: `movements-data.test.ts`, `movements.test.ts`, `trial-folder.test.ts`.

## Test

- Un'uscita senza bolletta dà la riga con motivo, appartamenti e «si può ricordare»; niente si scrive.
- Un addebito con una bolletta proposta resta «Abbina».
- Classificata per un altro appartamento entra nel saldo tra conti; per il proprio no.
- F24: proprio appartamento tra le voci da ripartire; altro appartamento per intero nel saldo.
- «Ricorda»: la regola si salva e la successiva uguale si classifica da sola; senza controparte la scelta non c'è.
- Annullo della conferma: riga e regola come prima. Annullo di una automatica: la riga torna come `undone`; con un dato che dipende dal movimento l'annullo si rifiuta.
- Il pannello: senza tipo non conferma; F24 blocca il tipo; manda tipo, appartamento, ricorda, F24.

## Fatto quando

- `?prova#/movimenti` mostra l'uscita; classificata per Vicolo del Pozzo 7, «Saldo tra conti» apre la coppia con € 120,00; Notifiche la annulla.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; confronto a 1440 e a 1024, nei due temi.
