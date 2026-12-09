# Piano 84: tasse e IMU, la parte fattibile

**Goal:** programma dei lavori dell'8 dicembre 2026, Fase 6 (#53, #54, #55, #57, #59, #60, #61). Richieste di partenza: R-G20, R-G21, R-G23, R-G24 in `docs/design/RICHIESTE-AL-BACKEND.md`; regole R442-R446, R457, R464 in `docs/progress.md`; specifica §42, decisioni del 4 dicembre 2026.

**Architecture:**
- Core, lettura delle tasse (`taxes.ts`, `tax-store.ts`): ogni riga in discrepanza dice quale confronto ha superato la soglia (`discrepancyCauses`: `estimate`, `annual-total`), una riga confermata porta la nota (`confirmationNote`). `loadTaxTable` dà per ogni contribuente l'avviso di inizio anno (`startOfYear`, sempre sull'anno di oggi, R308), le uscite «Tasse» da assegnare o assegnate (`debits`, la lettura che oggi fa il front end) e l'elenco degli anni con dati (`years`). Il motivo `rule-undecided` del condominio diventa `owner-share-to-check`: la riga resta «da verificare» senza differenza (§42, 4 dicembre: «l'importo resta sempre da verificare»).
- Core, scritture: `setTaxEstimates` scrive le stime di una voce e un anno per più appartamenti (anche togliendone) in una sola operazione `tax.estimate`; `copyPreviousTaxYear` copia gli appartamenti di un contribuente (`taxpayerOf`, un appartamento suo) in una sola operazione `tax.copy`. Una copia copia i valori, non ne calcola.
- Core, IMU: `assignImuF24` conta come «rata già pagata» solo una classe il cui movimento c'è ancora, come `imuRates`; `loadImuF24sToAssign` elenca i movimenti che `assignImuF24` accetta (la lettura che oggi fa il front end).
- Core, annullo: `undoRefusal` dice il tipo di ogni record che blocca (`blockers: { id, type? }[]`); `undoBlockedBy` resta com'è (ids).
- Desktop: «Tasse e stime» e «Scadenze e pagamenti» usano le letture del core; la nota di una riga confermata si vede e si cambia («Cambia la nota», la stessa conferma); Notifiche dice la frase giusta quando una classificazione è tenuta da una voce di «Scadenze e pagamenti» o da un recupero.

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom). Nessun Rust, Python, dipendenza o schema nuovo (`DATA_FORMAT` invariato).

## Global Constraints

- Nessuna regola di calcolo: importi, soglie e stati restano come sono. La «causa» di una discrepanza è solo quale dei due confronti già fatti supera la soglia; quella di Figma («due registrazioni, un rinnovo e una cessione») andrebbe dedotta: resta fuori, domanda per user1.
- Ogni scrittura nuova è una sola operazione del registro, annullabile da Notifiche con le parole che ci sono già (`tax.estimate`, `tax.copy`, `tax.confirm`).
- Metodo del progetto: test che falliscono con valori scritti a mano, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task; i file di test toccati anche con `TZ=America/Los_Angeles`. Nessun subagente e nessun revisore distinto in questa esecuzione: lo dice il resoconto.

---

### Task 1: la lettura delle tasse (#53, #55, #61)

**Files:** `packages/core/src/taxes.ts`, `tax-store.ts`; `apps/desktop/src/taxes-data.ts`, `taxes.ts`, `demo-data.ts`, `shell-demo.ts`; test `packages/core/test/taxes.test.ts`, `tax-store.test.ts`, `apps/desktop/test/taxes-data.test.ts`, `taxes.test.ts`.

- [ ] Test: una discrepanza solo sul totale annuo dell'IMU ha `discrepancyCauses: ['annual-total']`, una sulla stima `['estimate']`; una riga confermata ha la nota; la riga del condominio ha `owner-share-to-check`; `loadTaxTable` dà `years` e, per il contribuente senza stime nell'anno di oggi, `startOfYear`.
- [ ] Desktop: l'avviso di una discrepanza dice solo i confronti che superano la soglia; la nota di una riga confermata sotto la voce, con «Cambia la nota»; avviso e anni dal core.
- [ ] Codice, commit.

### Task 2: più stime insieme e la copia per contribuente (#54)

**Files:** `packages/core/src/tax-store.ts`, `index.ts`; `apps/desktop/src/taxes-data.ts`; test `tax-store.test.ts`, `taxes-data.test.ts`.

- [ ] Test: due stime e una tolta in una sola operazione `tax.estimate`, annullata in un colpo; un rifiuto non scrive nulla; la copia per contribuente scrive gli appartamenti del contribuente e non l'altro, in una sola `tax.copy`.
- [ ] Desktop: «Salva» e «Copia» una chiamata sola; le frasi «una per una» e «un appartamento alla volta» cambiano.
- [ ] Codice, commit.

### Task 3: le letture degli F24 e delle uscite «Tasse» e la rata «già pagata» (#57, #59)

**Files:** `packages/core/src/imu-store.ts`, `taxes.ts`, `tax-store.ts`; `apps/desktop/src/payables-data.ts`, `taxes-data.ts`, `demo-data.ts`; test `imu-store.test.ts`, `taxes.test.ts`, `payables-data.test.ts`, `taxes-data.test.ts`.

- [ ] Test: i casi di `taxDebits` del desktop portati nel core (con l'id dell'appartamento); gli F24 da assegnare letti dal core; una classe con la rata su un movimento cancellato non rende la rata «già pagata».
- [ ] Desktop: le due letture del front end tolte.
- [ ] Codice, commit.

### Task 4: il tipo dei record che bloccano un annullo (#60)

**Files:** `packages/core/src/movements.ts`; `apps/desktop/src/notifications.ts`; test `payable-store.test.ts`, `movements-data.test.ts`, `notifications.test.ts`.

- [ ] Test: `undoRefusal` dà `{ id, type }`; Notifiche dice la frase della voce pagata e del recupero.
- [ ] Codice, commit.

### Task 5: registro

- [ ] R509 in `docs/progress.md`; risposta del coordinatore in R-G20, R-G21, R-G23, R-G24; `git add`, `pnpm data:check`.
