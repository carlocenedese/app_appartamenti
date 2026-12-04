# Piano 44: Scadenze e pagamenti, le scritture (Figma 15)

Secondo giro della schermata «15 · Scadenze e pagamenti» (il primo è il piano 43). Chiesto da user1 il 2 dicembre 2026 («Piano 44»).

## Che cosa dà il core

- `savePayable`: crea o cambia una voce a mano. In un cambio i campi assenti si tolgono (`expected`, `repeatYearly`, `taxYear`, `taxVoice`); restano `paid` e `previousId`.
- `setPayablePaid`: segna pagata con una data, o con un movimento.
- `repeatPayable`: la voce dell'anno dopo di una voce che «si ripete»; data e importo li scrive la persona, niente è calcolato.
- Ogni scrittura è un'operazione del registro, che il core sa annullare (`undoOperation`).
- Solo le voci a mano (`source: 'payable'`: registro, bollo, cedolare, F24, altro). IMU, condominio e TARI nascono dai loro record.

## Che cosa si aggiunge

### Dove stanno le azioni

- **«Aggiungi voce»**: pulsante primario nella testata, accanto al tipo.
- **Azione di riga**, nella colonna «Pagamento», al posto di «—»: solo quando la voce chiede qualcosa.
  - senza importo: «Inserisci importo»;
  - con l'importo, in ritardo o in scadenza: «Segna pagata».
- **Menu «⋯»** in fondo alla riga, solo sulle voci a mano:
  - «Segna pagata» (se non è pagata e non è già l'azione della cella: nessuna azione due volte);
  - «Modifica»;
  - «Ripeti» (se la voce si ripete e l'anno dopo non c'è ancora; anche su una voce pagata).
- Le altre righe (IMU, condominio, TARI) non hanno azioni né menu.
- Una voce il cui appartamento non è più nel gruppo si può ancora segnare pagata e ripetere, non cambiare: il core salva una voce solo in un appartamento del gruppo.

### I pannelli

Un pannello alla volta, in linea sopra la tabella, come «Segna un saldo» del Conguaglio: titolo, «×», Esc chiude, il fuoco torna a chi l'ha aperto. I campi obbligatori hanno «\*»; quelli facoltativi lo dicono.

| Pannello | Campi |
| --- | --- |
| Aggiungi voce, Modifica | Appartamento \*, Tipo \*, Scadenza \*, Importo, Anno di riferimento, Voce nella tabella delle tasse (solo bollo, F24, altro), «Si ripete ogni anno» |
| Inserisci importo | Importo \* |
| Segna pagata | Data \* (oggi; non dopo oggi) |
| Ripeti | Scadenza \*, Importo, Anno di riferimento (vuoti: niente si copia dalla voce di prima) |

### Dopo una scrittura

- Un messaggio breve, senza importi né nomi; la pagina e la Home si rileggono.
- I filtri (stato e tipo) restano quelli scelti. Dopo «Aggiungi voce» e «Ripeti» l'elenco torna su «Da fare», tutti i tipi: la voce nuova non è pagata, e lì si vede.
- Il fuoco va al titolo della pagina.

### Annulla

- Il core non cancella una voce, e una voce pagata non si segna di nuovo senza annullare prima.
- Notifiche offriva «Annulla» solo per ciò che Robin fa da solo. Ora lo offre anche per le tre operazioni di questa schermata (voce salvata, ripetuta, segnata pagata), finché sono in vigore.
- Stesse guardie del comando del core (`undoBlockedBy`, poi `undoOperation`). Se la voce è cambiata dopo, il rifiuto si dice nella riga: prima si annulla la modifica più recente. Anche un record che non si legge è un rifiuto («…o la cartella va controllata»): riprovare non serve. Un errore di scrittura no: «Non è stato possibile annullare. Riprova tra poco.»
- Limite: Notifiche elenca le ultime trenta operazioni. Più indietro, dall'app non si annulla (R-G17).

### Frasi

- Aggiunta: «Voce aggiunta.»; la stessa voce due volte: «Questa voce c'è già.»
- Cambiata: «Voce salvata.»; importo inserito: «Importo salvato.»; niente di diverso: «Niente da salvare: la voce è già così.»
- Pagata: «Voce segnata pagata. Si annulla da Notifiche.»
- Ripetuta: «Voce ripetuta: la nuova è nell'elenco.»
- Annullata: «Annullato: la voce è tornata com'era prima.»; se l'operazione l'aveva creata: «Annullato: la voce non c'è più.»
- Rifiuti: mai il testo del core. Cartella da controllare, dati cambiati («riapri «Scadenze e pagamenti» e riprova»), importo o anno non validi.

## Dati che servono alla schermata

- Gli appartamenti del gruppo (id e nome), per il pannello.
- Per ogni voce a mano: appartamento, tipo, «si ripete», voce delle tasse, e se l'anno dopo c'è già.
- Un cambio che tocca un solo campo («Inserisci importo») rilegge il record e rimanda tutti i campi: altrimenti il core toglierebbe anno, voce e ripetizione.
- I dati fissi danno gli stessi fatti: i pannelli si aprono, il salvataggio risponde «Con i dati fissi non si salva…».

## Che cosa resta fuori

- **Ricevuta** allegata al pagamento: il core non la prende (R-G16).
- **Pagata con un movimento** dell'estratto: serve un elenco dei movimenti adatti; per ora solo la data.
- **Cancellare una voce**: il core non ha il comando. Una voce aggiunta per errore si annulla da Notifiche (vedi «Annulla»).
- **«Annulla» per le altre operazioni fatte a mano** (saldo segnato, mesi confermati…): resta com'è, lo chiederà la loro schermata.
- **Importo di una rata IMU** («Importo da inserire» su una riga IMU): si scrive nella schermata Tasse (17). Qui la riga non ha azioni.
- **Descrizione** di una voce «Altra voce» o «F24»: manca il campo (R-G16).

## File

- `apps/desktop/src/payables-data.ts`: i fatti in più delle righe; le cinque scritture, con le frasi.
- `apps/desktop/src/payables.ts`, `payables.css`: pulsante, azione di riga, menu, pannelli.
- `apps/desktop/src/demo-data.ts`: una voce che si ripete.
- `apps/desktop/src/shell-demo.ts`: azioni, filtri tenuti, fuoco.
- `apps/desktop/src/notifications.ts`: «Annulla» per le tre operazioni.
- Test: `payables-data.test.ts`, `payables.test.ts`, `trial-folder.test.ts`.

## Test

- «Inserisci importo» su una voce con anno, voce delle tasse e ripetizione li tiene tutti e tre.
- Un tipo cambiato in cedolare o registro toglie la voce delle tasse.
- Ogni rifiuto dei tre comandi ha la sua frase.
- «Ripeti» c'è solo con la ripetizione e senza l'anno dopo.
- I pannelli rifiutano date e importi non validi senza chiamare l'azione.
- Nella cartella di prova: segnare pagata la voce in ritardo la toglie dai ritardi della Home.
- Da Notifiche: prima si annulla «segnata pagata», poi l'aggiunta; un annullamento non si offre due volte.

## Fatto quando

- Nella cartella di prova (`?prova#/scadenze`) le cinque azioni salvano e l'elenco le mostra; Notifiche le annulla.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; confronto a 1440 e a 1024, nei due temi.
