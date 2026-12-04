# Piano 60: Condominio (schermata 11)

Chiesto da user1 il 4 dicembre 2026 (R453, risposta 2): prima delle tre schede mancanti.

## Che cosa dà il core

- `loadCondo`: rate con stato, differenze consuntivo − preventivo, recuperi. `ownerShareOf`: la quota della proprietà di una rata. `loadContacts`: l'amministratore.
- `saveCondoDocument`, `saveCondoInstalment`: un'operazione l'uno, annullabile.

## Che cosa si aggiunge

- Scheda «Condominio»: esercizio scelto, tre totali del documento (consuntivo, altrimenti preventivo), rate con stato, voci del documento, amministratore, consuntivo e differenza.
- «Aggiungi documento» e «Aggiungi rata» (non disegnata: senza, le rate si scrivono solo da riga di comando). Niente è proposto. Un documento o una rata che c'è già non si sovrascrive dal pannello.
- Notifiche: «Annulla» per `condo.document` e `condo.instalment`.

## Che cosa resta fuori

«Apri il preventivo (PDF)» (nessuna schermata apre un file), recuperi dagli inquilini in scrittura, correzione di un documento o di una rata (si annulla e si riscrive). La differenza non si sceglie qui: vale l'impostazione dell'appartamento.

## File e test

`condo-data.ts`, `condo.ts`, `notifications.ts`, `shell-demo.ts`, `trial-folder.ts`, `bills.css`; `condo.test.ts`.
