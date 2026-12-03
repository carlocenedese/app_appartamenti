# Piano 55: Impostazioni (schermata 18)

Chiesto da user1 il 3 dicembre 2026 («Fai tutti quanti in sequenza»): seconda delle sei parti.

## Che cosa dà il core

- `workspace.json` (nome del gruppo, formato dei dati), `assessWorkspace` (stato della cartella), utenti, registro (ultima modifica di ognuno).
- `loadSettings`/`saveSettings` (tolleranza IMU), `saveConsumptionSettings` (soglie dei consumi, comuni o di un appartamento), `saveLegalRate` (tasso legale di un anno). Un'operazione ciascuno.

## Che cosa si aggiunge

Una pagina sola, con l'elenco delle sezioni a sinistra: ogni voce porta alla sua card (nel disegno le card di più voci si vedono insieme).

- **Cartella del gruppo**: nome del gruppo, percorso su questo computer (solo con la cartella vera), stato e formato dei dati.
- **Persone del gruppo**: nome, «questo computer», ultima modifica dal registro, «Sei tu»; come si aggiunge una persona.
- **Regole e controlli** («Appartamenti e regole» nel disegno): tolleranza dell'F24 dell'IMU, con «Modifica».
- **Soglie dei consumi**: una riga per tutti gli appartamenti e una per ciascuno, con «Modifica».
- **Tasso legale** («Fornitori e interessi»): un tasso per anno, «Aggiungi un tasso» e «Modifica».
- **Aggiornamenti** (solo nell'app) e **Aspetto**: le card che c'erano.
- Notifiche: «Annulla» per le tre scritture.

Campi percentuali: vuoto = nessuna soglia (o valore di partenza per la tolleranza), mai zero; oltre il 100% si può, per le soglie.

## Che cosa resta fuori

- «Cambia cartella»: la cartella porta con sé «chi sono» e i controlli del primo avvio, che non è ancora collegato. Cartelle condivise, backup, «Sincronizzato»: il core non li ha (R-G25). Scelta della lingua: l'app è solo in italiano.
- Togliere le soglie proprie di un appartamento o un tasso: manca il comando (R-G25); si annulla da Notifiche.

## File e test

`settings-data.ts`, `settings.ts`, `settings.css`, `notifications.ts`, `payables.ts` (esporta i campi), `shell-demo.ts`, `demo-data.ts`. Test dei dati (lettura, ogni scrittura, ogni rifiuto, annullo), della vista, della cartella di prova.
