# Piano 31: lettura di Da_smistare all'apertura e Notifiche

Prima metà della schermata 03 «Da rivedere · Documenti». Scelte di user1 del 30 novembre 2026:
all'apertura Robin legge i PDF nuovi e registra da solo quello che il core giudica sicuro, come la
riga di comando, e lo dice; serve un posto con lo storico degli ultimi movimenti e con gli
aggiornamenti («Notifiche»). Ramo `feat/frontend-da-smistare`, sopra il piano 30 (core).

## Che cosa entra

1. `inbox.ts`: per ogni appartamento vivo legge `<Appartamento>/Da_smistare/*.pdf`; per ogni file
   che il gruppo non conosce (`inboxIndex`: `new`, oppure `undone` con `holdForReview`) chiama il
   lettore PDF e `importBill` in modo `auto`. Una bolletta registrata da sola: il PDF va nella sua
   cartella (`billFileMove`, mai sopra un altro file). Il resto aspetta in «Da rivedere».
2. `TauriStore.moveFile` (mai sopra un file, mai da un file che non c'è) e `absolutePath` (il
   lettore accetta solo percorsi dentro la cartella).
3. `notifications.ts`: pagina «Notifiche» con il registro delle ultime 30 modifiche (chi, quando,
   la riga del registro con le date in `gg/mm/aaaa`), «Annulla» sulle bollette registrate da sole
   (il PDF torna in Da_smistare) e il pannello degli aggiornamenti.
4. Ossatura: «Notifiche» nella barra laterale; all'apertura un messaggio dice quante bollette Robin
   ha registrato da solo.

## Che cosa resta fuori

La schermata «Da rivedere · Documenti» con l'anteprima (pdf.js) e le correzioni: piano 32.

## Decisioni

R419 in `docs/progress.md`.
