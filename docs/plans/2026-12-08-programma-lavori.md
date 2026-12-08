# Programma dei lavori aperti (8 dicembre 2026)

Base: `main` a f132379. Censimento di 81 voci aperte, prese da `docs/design/RICHIESTE-AL-BACKEND.md` (R-G) e dai rimandi in `docs/progress.md` (R). Nella sezione 42 della specifica non ci sono punti aperti.

- 39 voci si possono fare subito (classe b). Sono raccolte in otto fasi, una per piano, cioè un ramo e una PR ciascuna.
- 42 voci aspettano una decisione di user1 (classe a). Sono raccolte in fondo, come domande raggruppate per area. Restano ferme finché user1 non risponde. Nessuna regola di calcolo si decide da soli.

## Come si esegue ogni fase

1. Piano `docs/plans/<data>-piano-<n>-<nome>.md` con task, test e interfacce, dove serve dopo una lettura del codice.
2. Ramo `feat/<nome>`.
3. Ogni task si sviluppa con un subagente: prima i test che falliscono, poi il codice, `pnpm lint`, `pnpm typecheck`, `pnpm test` (da solo, con `PYTHON` del virtualenv), commit.
4. Revisione del task da un revisore distinto, con correzioni fino a 5 giri.
5. Revisione finale del ramo, una regola «Ruling» in `docs/progress.md`, `git add` e `pnpm data:check`.
6. PR, poi unione con i controlli macOS e Windows verdi.
7. Prova sulla copia `robin-prova` quando la fase cambia qualcosa che si vede. Mai sulle cartelle Dropbox.
8. Aggiornamento della pagina di avanzamento a ogni passo.

## Fasi (classe b, in quest'ordine)

### Fase 1, piano 79: aprire file e cartelle (S/M)
- #34: permesso Tauri per «Apri» e «Apri la cartella», con un plugin con licenza ammessa, controllato con `pnpm licenses:check`, e capability limitata alla cartella scelta.
- #2: pulsante «Apri la cartella Da_smistare».
- #13: aprire il PDF di una voce nel Saldo tra conti.
- Fatto quando: si aprono l'Excel, la cartella bollette e il PDF di una voce; nessun accesso fuori dalla cartella scelta.

### Fase 2, piano 80: bollette (M)
- #1: «Aggiungi bolletta» a mano dalla scheda Bollette.
- #5: dopo un annullo, la bolletta indica il percorso giusto, e lettura e spostamento avvengono in un passo.
- #12: avviso «documento mancante» (`missingDocument`) mostrato.
- #10: anteprima del PDF e lettore Python in Bollette.

### Fase 2b, piano 87: bollette, scelte di user1 dell'8 dicembre (M/L)
- #1: «Aggiungi bolletta» a mano, sia senza PDF sia collegando un PDF scelto. Un PDF si può collegare anche dopo, a una bolletta che non ne ha. I campi del file diventano facoltativi, con un nuovo numero di formato dei dati.
- #11, in parte: avviso quando c'è già una bolletta con lo stesso tipo e lo stesso periodo. Non avvisa per una bolletta di conguaglio che copre un periodo più lungo.
- #10: anteprima del PDF dentro Robin, in «Da rivedere», mentre si compilano i dati. Altrove resta l'apertura con l'app di sistema.

### Fase 3, piano 81: letture del core per banca e movimenti (M)
- #36: movimenti adatti a «pagata con un movimento» e lettura unica di ciò che aspetta una persona.
- #37: annullo unico di un'operazione fatta a mano, con il motivo del rifiuto.
- #38: testo di Notifiche per la restituzione.
- #40: proposta di uscita «si può ricordare» e «verso un inquilino».
- #42: rimborso in entrata di un fornitore.
- #45: cambiare lo scopo di un giroconto confermato.
- #48: nomi con « - », commissioni, IBAN della controparte.
- #50: `loadMovements` senza la prova di riconciliazione.

### Fase 4, piano 82: inquilini (M/L)
- #18: subentro in un'operazione sola.
- #22: testo del sollecito.
- #23: proposte di Da rivedere legate all'inquilino.
- #27: svuotare l'indirizzo o l'esercizio del condominio.
- #19: schede Documenti, Note e Dati; note fissate.
- #15: colonna Documenti, senza duplicare R494-R500.

### Fase 5, piano 83: conguaglio (M)
- #30: rifiuti di `closePeriod` con i dati per spiegarli, mese per mese.

### Fase 6, piano 84: tasse e IMU, parte fattibile (M)
- #53: causa di una discrepanza, avviso di inizio anno, anni con dati.
- #54: più stime insieme e copia dall'anno precedente.
- #55: nota di una conferma.
- #57: lettura core degli F24 e delle uscite Tasse da assegnare.
- #59: rata già pagata senza F24.
- #60: tipo accanto all'id in `undoBlockedBy`.
- #61: `rule-undecided` del condominio allineato a «sempre da verificare».

### Fase 7, piano 85: interfaccia (M)
- #64: Ricerca con i gruppi File e Movimenti.
- #80: elenco dei file per appartamento.
- #65: blocco «operazioni recenti» in Home.
- #66: «Ultimo aggiornamento riuscito» e «Scegli un'altra cartella»; il saldo di cassa resta fuori finché #35 è aperta.
- #71: togliere le soglie, il tasso legale e il periodo o l'esercizio.
- #74: scorciatoia della barra laterale e riduzione a 1024.

### Fase 8, piano 86: infrastruttura (S/M)
- #79: scritture a più record in un'operazione sola, se non già coperte dalle fasi 4 e 6.
- #77: controllo di `glib` e `ws` (si aggiorna solo se Tauri è uscito).
- #75: nome «Robin» nelle intestazioni di PDF ed Excel, da verificare. Il `productName` del pacchetto aspetta la decisione sul rilascio.

## Domande per user1 (classe a, ferme)

Ogni gruppo diventa una sessione di domande. Le risposte aprono nuove fasi.

- **Calcolo del conguaglio:** #28 supplementare con l'eccedenza spostata, #29 saldo parziale, #31 la restituzione che segna il saldo, #32 saldato senza pagamento, #33 «Importo diverso».
- **Affitti:** #24 affitto che cambia da un certo mese, #25 annualità che non comincia il giorno 1, #21 giorno di scadenza.
- **Bollette:** #3 e #4 bollette attese e fornitori doppi, #6 e #7 TARI, #8 «Mostra agli inquilini», #9 bollette dei periodi passati, #11 doppioni e avvisi, #14 ricevuta di una scadenza.
- **Subentro:** #16 passi, #17 dati senza posto, #20 trattenute.
- **Banca:** #35 saldo di cassa, #39 «Non è questa bolletta», #41 classi automatiche, #43 restituzione doppia, #44 gambe senza IBAN, #46 F24 in `toSplit`, #47 Saldo tra conti.
- **Tasse:** #51 riga Totale, #52 fonte della stima, #56 IMU, #58 «Ricorda» rata, #62 rate e voci previste, #63 F24 del proprio appartamento.
- **Interfaccia e grafica:** #67 selettori, #68 legende, #69 Storico Incassato, #70 cartelle e backup, #72 versioni dell'Excel, #73 modelli Word.
- **Altro:** #26 appartamento in un'operazione sola e dati catastali, #76 OCR su Windows, #78 vite 8, #81 numeri di formato.

L'elenco completo con le fonti è nel censimento del 8 dicembre 2026, riportato nella pagina di avanzamento.
