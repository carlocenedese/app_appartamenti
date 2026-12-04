# Piano 63: togliere quello che è stato scritto per errore

Chiesto da user1 il 4 dicembre 2026 (R453, risposta 4): prima parte delle correzioni del core che bloccano.

## Che cosa si aggiunge

Core, `removals.ts`: `removeRecord` per `payable`, `taxEstimate`, `imuYear`, `taxPayment`, `movementRule`, `imuRule`; una operazione (`*.remove`, `*-remove`) che segna `deleted`; `removalUndoBlockers` in `undoBlockedBy`.

App: «Togli la voce» e «Togli l'IMU dell'anno» in «Scadenze e pagamenti»; stima svuotata e «Togli l'assegnazione» in «Tasse e stime»; «Regole ricordate» con «Togli» in «Impostazioni»; «Annulla» in Notifiche.

## Che cosa resta fuori

Togliere una scadenza pagata; annullare una classificazione dopo aver tolto la sua regola senza prima rimettere la regola; la condizione sulla `rev` letta; i comandi da riga di comando.

## File e test

`removals.test.ts` nel core; `removals-data.ts`, `payables.ts`, `taxes.ts`, `taxes-data.ts`, `settings.ts`, `settings-data.ts`, `notifications.ts` e i loro test.
