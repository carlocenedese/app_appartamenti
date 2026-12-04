# Piano 57: Aggiungi appartamento (schermata 20)

Chiesto da user1 il 3 dicembre 2026 («Fai tutti quanti in sequenza»): quarta delle sei parti.

## Che cosa dà il core

- `saveApartment`, `saveAccount`, `saveContract`, `saveTenant`, `saveTenancy`: un'operazione annullabile ciascuno.
- Non dà: un comando solo per tutto, i dati catastali, i dati aggiuntivi dell'inquilino, la creazione delle cartelle e del collegamento condiviso.

## Che cosa si aggiunge

- In «Appartamenti», il bottone **Aggiungi appartamento** e un pannello con le parti del disegno: appartamento, locatore e conto, contratto, regole, camere (una per posto letto, con chi c'è).
- Nessuna regola e nessun importo proposto. La banca si sceglie tra quelle che Robin conosce; un IBAN senza banca è rifiutato.
- Prima di scrivere si controllano: cartella leggibile, nome (o cartella) già usato, mesi del contratto, ingressi fuori dal contratto, la stessa persona due volte, un nome già conosciuto.
- Se una scrittura è rifiutata, quelle prima sono ritirate, dalla più recente. Se si interrompe a metà Robin non tocca altro e lo dice.
- Notifiche: «Annulla» per appartamento, conto, contratto, inquilino e presenza; una cosa da cui un'altra dipende non si annulla prima di quella (regola del core).

## Che cosa resta fuori

- I cinque passi con «Salva ed esci»: il core non tiene una bozza. Un pannello solo.
- Dati catastali, dati aggiuntivi dell'inquilino, cartelle: R-G27.
- Cambiare un appartamento, aggiungere dopo un conto, un contratto o un inquilino: la nota della pagina lo dice (R-G27).
- Con i dati fissi il bottone non c'è: serve una cartella vera.

## File e test

`apartment-new-data.ts`, `apartment-new.ts`, `apartments.ts`, `apartments.css`, `shell-demo.ts`, `notifications.ts`; `apartment-new.test.ts` (cartella di prova con il core vero: scrittura, annullo, rifiuti, interruzione; e la vista).
