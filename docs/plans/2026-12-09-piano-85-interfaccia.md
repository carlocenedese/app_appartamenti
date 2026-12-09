# Piano 85: interfaccia

**Goal:** programma dei lavori dell'8 dicembre 2026, Fase 7 (#64, #80, #65, #66, #71, #74; chiude #50). Richieste di partenza: R-G4, R-G5, R-G25, R-G28 in `docs/design/RICHIESTE-AL-BACKEND.md`; regole R416, R448, R452, R473, R478, R506, R507 in `docs/progress.md`; note di Figma in `docs/design/schermate/README.md` (02, 02c, 02d, 18, 19).

**Architecture:**
- Desktop, barra laterale (#74): una scorciatoia fa quello che fa il pulsante visibile (piena, icone, nascosta, poi di nuovo piena): ⌃⌘S su Mac (la scorciatoia di sistema di «Mostra/Nascondi barra laterale»), Ctrl \ su Windows. Sotto i 1025 px di larghezza una barra piena si mostra a sole icone da sola, senza salvare la scelta: allargando la finestra torna piena. Ascoltatori registrati una volta in `shell-demo.ts`, come ⌘ K. Cambia R478.
- Desktop, Home (#65, #66): blocco «Operazioni recenti» con le ultime cinque operazioni del registro (`recentOperations`, chi, quando, la frase) e il collegamento a Notifiche, dove c'è «Annulla»; nell'errore «Ultimo aggiornamento riuscito» (l'ora dell'ultima lettura riuscita in questa apertura di Robin, non salvata) e, dentro l'app, «Scegli un'altra cartella», che apre il primo avvio; il primo avvio, finito, torna alla Home. Saldo di cassa fuori (#35); «Per me» e «n/m in regola» fuori: il core non li dà.
- Core, file (#80): `listApartmentFiles` legge, senza scrivere, i file della cartella di Robin di ogni appartamento e delle cartelle degli affitti e delle bollette scelte, con l'appartamento; senza `_archivio`, senza `_app`, con un limite di profondità e di numero. `FsStore` ha `listFolders` per i test su cartelle temporanee.
- Desktop, Cerca (#64, #50): gruppi «Movimenti» (da `listMovements`) e «File» (da `listApartmentFiles`), ognuno letto per conto suo (una parte che non si legge non ferma il resto). Ogni risultato ha un indirizzo: un file apre la scheda dell'appartamento dove sta (Bollette, Inquilini o Affitti); un movimento senza uso (`movementUses`, una lettura senza prova di riconciliazione) apre «Da rivedere · Movimenti», un incasso gli affitti dell'appartamento, un abbinamento le sue bollette, un giroconto «Saldo tra conti», il resto la pagina dell'appartamento (domanda per user1).
- Core e desktop, Impostazioni (#71): `removeRecord` toglie le soglie proprie di un appartamento (`consumptionSettings`, l'appartamento torna a quelle comuni: `consumptionThresholdsFor` lo fa già) e un tasso legale (`legalRate`); due operazioni nuove annullabili da Notifiche. `saveApartment` rifiuta anche il cambio (non solo la rimozione) dell'esercizio del condominio quando ci sono rate del condominio vive (`condo-start-in-use`). Il cambio dell'inizio dell'annualità resta com'è (conferma, e la guardia dei periodi chiusi già lo rifiuta su un periodo chiuso): le altre dipendenze sono da chiedere a user1.

**Tech Stack:** TypeScript strict (core, store-fs, desktop, vitest, happy-dom). Nessun Rust, Python, dipendenza o schema nuovo (`DATA_FORMAT` invariato).

## Global Constraints

- Nessuna regola di calcolo. Mai cartelle Dropbox: i test usano cartelle temporanee e la cartella in memoria.
- Ogni scrittura nuova è una sola operazione del registro, con controllo del `rev`, annullabile da Notifiche; dove l'app chiede già una conferma, la chiede.
- Metodo del progetto: test che falliscono con valori scritti a mano, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task; i file di test toccati anche con `TZ=America/Los_Angeles`. Nessun subagente e nessun revisore distinto in questa esecuzione: lo dice il resoconto.

---

### Task 1: la barra laterale (#74)

**Files:** `apps/desktop/src/shell.ts`, `shell-demo.ts`; test `apps/desktop/test/shell.test.ts`; `docs/design/REGOLE-FRONTEND.md`.

- [ ] Test: la scorciatoia passa da piena a icone, a nascosta, a piena e salva ogni scelta; con la finestra stretta la barra piena è a icone e `onSidebar` non è chiamato; i pulsanti hanno `aria-keyshortcuts`.
- [ ] Codice, commit.

### Task 2: la Home (#65, #66)

**Files:** `apps/desktop/src/home.ts`, `shell-demo.ts`, `main.ts`, `home.css`; test `apps/desktop/test/home.test.ts`.

- [ ] Test: «Operazioni recenti» con chi, giorno e ora e la frase, «Vedi tutte in Notifiche»; nessuna operazione: la frase vuota; l'errore con «Ultimo aggiornamento riuscito» e «Scegli un'altra cartella» solo quando sono dati.
- [ ] Codice, commit.

### Task 3: i file degli appartamenti (#80)

**Files:** `packages/core/src/apartment-files.ts`, `index.ts`; `packages/store-fs/src/fs-store.ts`; test `packages/core/test/apartment-files.test.ts`, `packages/store-fs/test/fs-store.test.ts`.

- [ ] Test (cartella temporanea): i file della cartella di Robin e di quella delle bollette, con l'appartamento; niente `_archivio`, niente `_app`, una cartella condivisa letta una volta, il limite.
- [ ] Codice, commit.

### Task 4: Cerca, File e Movimenti (#64, #50)

**Files:** `apps/desktop/src/search-data.ts`, `search.ts`, `shell-demo.ts`; test `apps/desktop/test/search.test.ts`.

- [ ] Test: i gruppi «Movimenti» e «File» con il loro testo e il loro indirizzo; una parte che non si legge rende la ricerca parziale; la frase «File e movimenti non sono ancora nella ricerca» non c'è più.
- [ ] Codice, commit.

### Task 5: togliere soglie e tasso, l'esercizio del condominio (#71)

**Files:** `packages/core/src/removals.ts`, `apartment-store.ts`; `apps/desktop/src/settings-data.ts`, `settings.ts`, `notifications.ts`, `apartment-new-data.ts`; test `packages/core/test/removals.test.ts`, `apartment-store.test.ts`, `apps/desktop/test/settings-data.test.ts`, `settings.test.ts`.

- [ ] Test: togliere le soglie di un appartamento lo riporta a quelle comuni, e si annulla; togliere un tasso; cambiare il mese dell'esercizio con rate del condominio è rifiutato senza scrivere.
- [ ] Codice, commit.

### Task 6: registro

- [ ] R510 in `docs/progress.md`; risposta del coordinatore in R-G4, R-G5, R-G25, R-G28; `git add`, `pnpm data:check`.
