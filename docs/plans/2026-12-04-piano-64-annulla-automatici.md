# Piano 64: annullare un abbinamento o un giroconto automatico

Chiesto da user1 il 4 dicembre 2026 (R453, risposta 4; R-G9).

## Che cosa si aggiunge

Core: `cancelAutomaticMatch` (`match.cancel-auto`) e `cancelAutomaticTransfer` (`transfer.cancel-auto`), come `cancelAutomaticPayment` (R121). `pathsInForce` nel registro, usato anche dalle uscite. Motivo `undone` nelle proposte; `completes` in quella di un giroconto a cui è stata tolta una gamba. Blocchi all'annullo dell'annullo in `undoBlockedBy`.

App: «Annulla» in Notifiche anche per le righe «Abbinate le voci» e «Riconciliati i giroconti»; un record di un periodo chiuso resta com'è e gli altri si annullano.

## Che cosa resta fuori

I comandi da riga di comando per annullare una sola voce; annullare un solo abbinamento della riga (si annulla la riga intera, voce per voce, come per gli incassi); «non è questa bolletta» su una proposta (R-G19).

## File e test

`match.ts`, `match-store.ts`, `transfers.ts`, `transfer-store.ts`, `movements.ts`, `outgoing.ts`, `journal.ts`, `notifications.ts`, `movements.ts` e `movements-data.ts` della app, con i loro test.
