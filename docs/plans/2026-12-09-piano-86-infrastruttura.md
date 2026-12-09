# Piano 86: infrastruttura

**Goal:** programma dei lavori dell'8 dicembre 2026, Fase 8 (#79, #77, #75). Richieste di partenza: R-G1, R-G21, R-G26, R-G27 in `docs/design/RICHIESTE-AL-BACKEND.md`; regole R411, R477, R507, R509 in `docs/progress.md`.

**Architecture:** prima si guarda che cosa resta, poi si scrive solo quello che serve.
- #79, scritture a più record in un'operazione sola: R-G21 è fatta (R509: `setTaxEstimates`, `copyPreviousTaxYear` con `taxpayerOf`), R-G26 pure (R507: `recordTakeover` con `incoming.newTenant`). Di R-G27 resta solo la creazione dell'appartamento con conto, contratto, inquilini e presenze in un'operazione, che è #26 e aspetta user1: non si fa, il resoconto dice che cosa le servirebbe. Il core ha già un modo generico per più record in un'operazione (`commitChange` con più `changes`, con il controllo del `rev` di ognuno); i controlli però stanno nei singoli comandi, quindi non c'è un modo generico per unire due comandi. Le altre scritture del desktop in più operazioni (`undoable`) non sono chieste da queste richieste e cambierebbero che cosa toglie un «Annulla»: si elencano, non si toccano. Se non resta niente, nessun codice.
- #77, `glib` e `ws`: si controllano le versioni nuove di Tauri e vitest (e di `ws`). Si aggiorna solo con una versione che corregge, con una licenza ammessa e uscita da almeno due settimane; altrimenti R511 dice il giorno del controllo e le versioni. `pnpm licenses:check`.
- #75, nome «Robin» nelle intestazioni e nei metadati di PDF ed Excel: si cerca dove l'app scrive il suo nome nei file che genera. `productName`, identificativo del pacchetto e nome dell'app non si toccano (il rilascio aspetta user1, R411). Una modifica si prova con i file di riferimento.

**Tech Stack:** TypeScript strict. Nessuna dipendenza, schema o regola di calcolo nuova.

## Global Constraints

- Nessuna regola di calcolo. Mai cartelle Dropbox.
- Ogni scrittura nuova è una sola operazione del registro, con controllo del `rev`, annullabile da Notifiche.
- Metodo del progetto: test che falliscono con valori scritti a mano, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task; i file di test toccati anche con `TZ=America/Los_Angeles`. Nessun subagente e nessun revisore distinto in questa esecuzione.

---

### Task 1: scritture a più record (#79)

- [ ] Elenco di che cosa è coperto (R507, R509) e di che cosa resta.
- [ ] Se resta un caso senza decisioni, con un modo generico del core: test, codice, commit. Altrimenti nessun codice.
- [ ] Che cosa servirebbe a #26.

### Task 2: `glib` e `ws` (#77)

- [ ] Versioni di Tauri, vitest, happy-dom e `ws`, con le date e le licenze; `pnpm audit`.
- [ ] Aggiornamento solo alle condizioni dette sopra; `pnpm licenses:check`.

### Task 3: «Robin» in PDF ed Excel (#75)

- [ ] Dove l'app scrive il suo nome o metadati (autore, creatore, titolo) nei file Excel, Word e PDF che genera.
- [ ] Solo dove è «App Bollette» e la modifica è sicura: test con l'atteso scritto, codice, file di riferimento.

### Task 4: registro

- [ ] R511 in `docs/progress.md`; «Risposta del coordinatore» di R-G1 e R-G27; `git add` e `pnpm data:check`; commit.
