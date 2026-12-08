# Piano 81: letture del core per banca e movimenti

**Goal:** programma dei lavori dell'8 dicembre 2026, Fase 3 (#36, #37, #38, #40, #42, #45, #48, #50). Richieste di partenza: R-G9, R-G17, R-G18, R-G19, R-G28 in `docs/design/RICHIESTE-AL-BACKEND.md`; regole R438, R440, R441, R447, R457, R491 in `docs/progress.md`.

**Architecture:**
- Core, letture: `OutgoingProposal` porta `canRemember` e `toTenant` (#40), calcolati dove `reconcileOutgoing` ha già la chiave della controparte; il desktop non li ricalcola più. `payableTransactions` dà i movimenti che `setPayablePaid` accetta (una sola condizione, usata dal comando e dalla lettura); `waitingItems` mette in un elenco solo `toSplit`, `unverified` e `mixedF24` di `loadAccountBalances` (#36). `listMovements` legge i movimenti senza la prova di riconciliazione (#50, R-G28).
- Core, scritture: `undoByHand` annulla un'operazione fatta a mano e dice perché rifiuta con un motivo tipato; `undoRefusal` dà lo stesso motivo senza scrivere (#37). `undoOperation` lancia `UndoRefusedError` (stessi messaggi di oggi, così la riga di comando non cambia). `setTransferPurpose` cambia lo scopo di un giroconto confermato in un'operazione `transfer.purpose`, annullabile (#45); togliere la gamba collegata c'è già (`cancelAutomaticTransfer`, piano 64). I testi del registro di `transfer.manual` e `outgoing.confirm` dicono importo, data e appartamenti (#38): mai descrizione della banca, controparte o IBAN.
- Desktop: Notifiche usa `undoRefusal` e `undoByHand`, con frasi proprie per «già annullato» e «cartella da controllare» sulle scadenze e sui giroconti confermati, e «Cambia lo scopo» sulla riga di un giroconto confermato. «Saldo tra conti» conta le voci da chiarire con `waitingItems`. In «Da rivedere · Movimenti» un accredito di un fornitore (`p-chi-` `new-payer` con IBAN, R-G19) ha anche «Classifica» (#42), con le frasi del pannello girate per un'entrata.
- #48 non si fa: ognuna delle tre parti chiede una decisione di user1 (vedi in fondo).

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom). Nessun Rust, nessun Python, nessuna dipendenza nuova, nessun cambio degli schemi (`DATA_FORMAT` resta 12).

## Global Constraints

- Nessuna regola di calcolo: nessun importo cambia. Cambiare lo scopo di un giroconto vale quanto annullarlo e confermarlo di nuovo con l'altro scopo; i giroconti automatici già scritti con lo scopo di prima restano come sono (domanda per user1).
- Nessuno schema cambia: un campo nuovo di un profilo della banca, di un movimento o di un giroconto alzerebbe `DATA_FORMAT`, che chiede l'approvazione di user1 (R505).
- Mai IBAN, descrizione della banca o nomi delle controparti nel registro; mai IBAN sullo schermo.
- Metodo del progetto: test che falliscono, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task. Nessun subagente e nessun revisore distinto in questa esecuzione: lo dice il resoconto.

---

### Task 1: la proposta di uscita dice «si può ricordare» e «verso un inquilino» (#40)

**Files:** `packages/core/src/outgoing.ts`; `apps/desktop/src/movements-data.ts`; test `outgoing.test.ts`, `outgoing-store.test.ts`, `reconcile.test.ts`, `movements-data.test.ts`.

**Interfaces:** `OutgoingProposal.canRemember?: true` (una chiave e non l'IBAN di un pagante, anche su `p-f24-`: il pannello può spegnere «È un F24»); `OutgoingProposal.toTenant?: true` (la chiave è l'IBAN di un pagante valido alla data).

- [ ] Test: una controparte nuova `canRemember`; senza controparte nessuno dei due; l'IBAN di un pagante `toTenant` e non `canRemember`.
- [ ] Codice; il desktop legge i due campi e toglie `outgoingCandidate`, `isPayerIban` e le letture che servivano solo a loro.

### Task 2: movimenti per «pagata con un movimento» e ciò che aspetta una persona (#36)

**Files:** `packages/core/src/payable-store.ts`, `balances.ts`, `index.ts`; `apps/desktop/src/balances-data.ts`; test `payable-store.test.ts`, `balances.test.ts`, `balances-data.test.ts`.

**Interfaces:**
- `payableTransactions(store): Promise<{ transactionId; date; amount; description }[]>`: addebito, classe viva data a mano che non è `escluso`, senza IMU, non già di una voce; dal più recente. La stessa condizione (`payableTransactionRefusal`) fa i rifiuti di `setPayablePaid`.
- `waitingItems(balances): WaitingItem[]`, `WaitingItem = { kind: 'to-split' | 'unverified' | 'mixed-f24'; ref; apartmentId; date?; amount? }`, nell'ordine di `toSplit`, `unverified`, `mixedF24`.

- [ ] Test: ogni movimento elencato è accettato da `setPayablePaid`; mancano quelli rifiutati per ciascuna guardia; `waitingItems` conta come la somma di oggi.
- [ ] Codice; `pending` di «Saldo tra conti» da `waitingItems`.

### Task 3: i movimenti senza la prova di riconciliazione (#50)

**Files:** `packages/core/src/movements.ts`, `index.ts`; test `movements.test.ts` (core).

**Interfaces:** `listMovements(store): Promise<MovementListItem[]>`, `MovementListItem = { transactionId; apartmentId; date; amount; description; counterpartyName?; booked }`: i movimenti vivi, l'appartamento del conto (altrimenti quello del movimento), dal più recente. Non scrive e non chiama la riconciliazione. Niente gruppo «Movimenti» in Cerca: l'indirizzo di un movimento è un'altra voce aperta di R-G28.

- [ ] Test: ordine, appartamento del conto, movimento cancellato escluso, nessuna operazione scritta.
- [ ] Codice.

### Task 4: il testo della restituzione e della classificazione (#38)

**Files:** `packages/core/src/transfer-store.ts`, `outgoing-store.ts`; test `transfer-store.test.ts`, `outgoing-store.test.ts`, `balances-data.test.ts`, `movements-data.test.ts`.

- [ ] Test: «Registrata una restituzione a mano di € 120,00 il 2026-12-03 da A a B.»; «Classificata un'uscita di € 120,00 del 2026-12-03 come Utenze per A.» (Notifiche gira la data in `gg/mm/aaaa`). Un'entrata: «Classificata un'entrata …».
- [ ] Codice.

### Task 5: un annullo solo per le operazioni fatte a mano (#37)

**Files:** `packages/core/src/journal.ts` (`UndoRefusedError`), `movements.ts` (`undoRefusal`, `undoByHand`), `index.ts`; `apps/desktop/src/notifications.ts`; test `journal.test.ts` o `movements.test.ts`, `notifications.test.ts`.

**Interfaces:**
- `UndoRefusedError extends Error { reason: 'already-undone' | 'has-dependents' | 'not-aligned' }`, con i messaggi di oggi.
- `undoRefusal(store, operationId): Promise<UndoRefusal | undefined>`; `undoByHand(store, operationId, profileId, clock, newId): Promise<{ status: 'undone'; operationId } | ({ status: 'refused' } & UndoRefusal)>`; `UndoRefusal = { reason: 'unknown-operation' | 'already-undone' | 'blocked' | 'changed-since' | 'folder-to-check' | 'closed-period'; blockers?: string[] }`.

- [ ] Test del core: ogni motivo; niente scritto quando rifiuta. Test di Notifiche: quelli di oggi passano; scadenze e giroconto confermato già annullati, o con la cartella da controllare, hanno la loro frase.
- [ ] Codice.

### Task 6: cambiare lo scopo di un giroconto confermato (#45)

**Files:** `packages/core/src/transfer-store.ts`, `index.ts`; `apps/desktop/src/notifications.ts`, `shell-demo.ts`; test `transfer-store.test.ts`, `notifications.test.ts`.

**Interfaces:** `setTransferPurpose(store, { transferId; purpose }, profileId, clock, newId): Promise<{ status: 'changed'; operationId } | { status: 'unchanged' } | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-transfer' | 'not-confirmed' }>`; operazione `transfer.purpose` in `BY_HAND`.

- [ ] Test: cambia anche dopo che Robin ha collegato l'altra gamba; rifiuta un giroconto automatico o a mano; l'annullo lo rimette com'era; dopo il cambio lo scollegamento della gamba è rifiutato (`not-automatic`), come per ogni cambio fatto dopo.
- [ ] Codice; in Notifiche «Cambia lo scopo» sulla riga di un `transfer.confirm` in vigore il cui giroconto è ancora confermato.

### Task 7: il rimborso in entrata di un fornitore (#42)

**Files:** `apps/desktop/src/movements-data.ts`, `movements.ts`; test `movements-data.test.ts`, `movements.test.ts`.

- [ ] Test: un accredito da un IBAN nuovo ha la proposta di incasso e anche `refund`; «Classifica» apre il pannello senza «È un F24» e con il verso del saldo girato; la conferma scrive la classe (`confirmOutgoing` con il `p-chi-`).
- [ ] Codice.

### Task 8: R506

- [ ] `docs/progress.md` R506; R-G chiuse segnate; `git add`, `pnpm data:check`.

---

## Fuori, domande per user1

- #48, nomi con « - »: serve un campo del profilo della banca (la colonna da cui leggere il nome), quindi `DATA_FORMAT`. Oggi la descrizione unisce le colonne con « - » e la controparte dei movimenti già importati si legge da lì (R492).
- #48, commissioni: con la controparte, la regola ricordata per l'addebito classificherebbe da sola anche la commissione (`validRules` non guarda l'importo): è il contrario di R491.
- #48, IBAN dei giroconti: l'estratto di questa banca non ha l'IBAN della controparte (R491); senza una riga vera non si scrive un modello. Vicino a #44.
- #45: i giroconti automatici già scritti con lo scopo di prima restano così; vanno cambiati anche loro?
- #42: con l'estratto di questa banca (senza IBAN) un accredito di un fornitore non è mai una proposta di uscita, quindi «Classifica» non compare sui dati veri; allargarlo a una controparte con il solo nome è una regola.
