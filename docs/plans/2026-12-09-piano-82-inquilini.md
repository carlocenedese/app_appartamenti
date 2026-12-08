# Piano 82: inquilini

**Goal:** programma dei lavori dell'8 dicembre 2026, Fase 4 (#18, #22, #23, #27, #19, #15). Richieste di partenza: R-G10, R-G14, R-G15, R-G26 in `docs/design/RICHIESTE-AL-BACKEND.md`; regole R425, R429, R434, R449, R479, R494–R500 in `docs/progress.md`.

**Architecture:**
- Core, scritture: `recordTakeover` accetta una persona nuova (`incoming.newTenant`, il nome) e scrive l'inquilino, le due presenze e il contratto in una sola operazione `tenancy.takeover`; l'annullo toglie anche la persona (#18). `saveApartment` accetta `null` per `address` e `condominioStart` e li toglie davvero (#27); togliere l'esercizio è rifiutato finché l'appartamento ha rate del condominio vive (`condo-start-in-use`).
- Core, letture: `tenantReminder(store, { apartmentId, tenantId })` (in `reconcile.ts`) dà i mesi non incassati (gli arretrati del core, `rentArrears`, R117) con il loro importo (affitto più forfait della presenza del mese, come «Atteso» di R425) e le proposte aperte di «Da rivedere · Movimenti» che nominano l'inquilino (`planIncome`, la stessa prova a secco). Nessuna scrittura (#22, #23).
- Desktop, scheda inquilino: l'avviso dei bonifici che potrebbero essere suoi (#23); «Prepara messaggio» apre il testo del sollecito con «Copia il testo» e «Chiudi»: niente si invia (#22); le schede Pagamenti, Documenti, Note e Dati (#19), con la scheda scelta che resta dopo un ricaricamento; «Vedi il prospetto» porta al prospetto della caparra.
- Desktop, Inquilini: la colonna Documenti per la presenza mostrata (#15), solo icona con la legenda, dai moduli della cartella (piano 76, `formLines`) e dalla registrazione salvata nel contratto (piano 77); «firma mancante» entra nella colonna.
- Desktop, «Modifica appartamento»: un indirizzo o un esercizio svuotati si tolgono (#27).

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom). Nessun Rust, nessun Python, nessuna dipendenza nuova, nessun cambio degli schemi (`DATA_FORMAT` resta 12).

## Global Constraints

- Nessuna regola di calcolo: nessun importo cambia. I mesi parziali non entrano nel sollecito (domanda per user1); nessuna data di scadenza nel testo (R425).
- Nessun campo nuovo: niente note fissate (`Note` non ha un campo per fissarle), niente telefono o email dell'inquilino, niente codice del cruscotto per i documenti.
- I dati del subentro di #17 e #20 sono fuori.
- Mai IBAN, descrizione della banca o nomi nel registro; mai IBAN sullo schermo.
- Metodo del progetto: test che falliscono, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task. Nessun subagente e nessun revisore distinto in questa esecuzione: lo dice il resoconto.

---

### Task 1: il subentro in un'operazione sola (#18)

**Files:** `packages/core/src/tenancy-store.ts`; `apps/desktop/src/takeover-data.ts`; test `tenancy-store.test.ts`, `takeover-data.test.ts`.

**Interfaces:** `TakeoverInput.incoming.newTenant?: { name: string }`: l'inquilino `incoming.tenantId` è creato nella stessa operazione; rifiutato con `tenant-exists` se l'id è di un inquilino vivo, con `name-taken` se un inquilino vivo ha lo stesso nome (senza maiuscole).

- [ ] Test: una sola operazione con inquilino, due presenze e contratto; l'annullo toglie anche l'inquilino; l'annullo è rifiutato quando la persona nuova ha un pagamento; un rifiuto non scrive niente; lo stesso subentro di nuovo è `unchanged`.
- [ ] Codice; `registerTakeover` passa il nome al core e non ritira più la persona.

### Task 2: mesi da sollecitare e bonifici da controllare (#22, #23)

**Files:** `packages/core/src/reconcile.ts`; test `tenant-reminder.test.ts`.

**Interfaces:** `tenantReminder(store, { apartmentId, tenantId }): Promise<{ months: { month; amount }[]; proposals: { transactionId; date; amount; month?: YearMonth }[] } | 'refused'>`.

- [ ] Test: un arretrato con affitto più forfait; un mese pagato non c'è; una proposta «cosa» dell'inquilino c'è, una di un altro no, una `noGuess` no; nulla scritto.
- [ ] Codice.

### Task 3: avviso e sollecito nella scheda (#22, #23)

**Files:** `apps/desktop/src/tenant-data.ts`, `tenant.ts`, `shell-demo.ts`; test `tenant-data.test.ts`, `tenant.test.ts`.

- [ ] Test: il testo del sollecito (mesi, importi, totale); «Copia il testo» chiama la copia; l'avviso con data e importo del bonifico e il collegamento a «Da rivedere · Movimenti».
- [ ] Codice.

### Task 4: svuotare indirizzo ed esercizio (#27)

**Files:** `packages/core/src/apartment-store.ts`; `apps/desktop/src/apartment-new-data.ts`, `apartment-new.ts`; test `apartment-store.test.ts`, `apartment-new-data.test.ts`.

- [ ] Test: `address: null` e `condominioStart: null` tolgono il campo; con rate del condominio vive l'esercizio non si toglie; dal modulo un campo svuotato si toglie.
- [ ] Codice; tolto il `shortcut:`.

### Task 5: le schede della scheda inquilino (#19)

**Files:** `apps/desktop/src/tenant-data.ts`, `tenant.ts`, `tenant.css`, `shell-demo.ts`; test `tenant.test.ts`, `tenant-data.test.ts`.

- [ ] Test: quattro schede, Pagamenti per prima; Note elenca le note delle presenze con chi e quando; Dati mostra nome e lingua; la scheda scelta resta dopo un ricaricamento; «Vedi il prospetto» apre Pagamenti e porta il fuoco sul prospetto.
- [ ] Codice.

### Task 6: la colonna Documenti (#15)

**Files:** `apps/desktop/src/tenant-folder-data.ts`, `tenants-data.ts`, `tenants.ts`; test `tenants-data.test.ts`, `tenants.test.ts`.

- [ ] Test: modulo caparra e firmato presenti, registrazione salvata: a posto; firmato mancante: da fare; cartella assente o non leggibile: nessun segno; la legenda dice anche cessionario e chi esce.
- [ ] Codice.

### Task 7: R507

- [ ] `docs/progress.md` R507; R-G chiuse segnate; `git add`, `pnpm data:check`.
