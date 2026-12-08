# Piano 87: bollette, scelte di user1 dell'8 dicembre

**Goal:** programma dei lavori dell'8 dicembre 2026, Fase 2b (#1, #11 in parte, #10). Scelte di user1 dell'8 dicembre, testuali: (1) «Voglio la possibilità sia di aggiungere una bolletta senza pdf che di linkare un pdf»; (2) «Si warning se stesso periodo e stesso tipo di bolletta (a meno che non sia un conguaglio di un periodo più lungo)»; (3) «La preview è utile per compilare i dati quando sono in modalità da rivedere per altro quello del sistema va bene».

**Architecture:**
- Core: `fileHash` e `filePath` di una bolletta diventano facoltativi, insieme (o entrambi o nessuno). `DATA_FORMAT` 12, impronta nuova in `data-format.test.ts`, schemi JSON esportati. La scelta 1 di user1 è l'approvazione del cambio di formato.
- Core: `registerBill` accetta una bolletta senza byte (nessuna impronta: il doppione guarda solo fornitore, numero, periodo e importo). `linkBillFile` collega più tardi un PDF a una bolletta che non ne ha (nuova revisione; rifiuta una bolletta che ha già un file e un PDF già di un'altra bolletta o rata). `samePeriodBills`, funzione pura: le bollette vive dello stesso appartamento, con lo stesso tipo e gli stessi mesi di inizio e fine, tranne quando una delle due copre un periodo strettamente più lungo che contiene l'altro (bolletta di conguaglio). `freeFilePath` esportata.
- Desktop: «Aggiungi bolletta» nella scheda Bollette apre un pannello (tipo, fornitore, numero, emissione, scadenza, periodo, importo, PDF facoltativo). Il PDF si sceglie con il plugin del dialogo (solo dentro l'app); Robin ne scrive una copia (`writeNewFile`, mai sopra un altro file) nella cartella delle bollette (anno e tipo come il piano 78) o, senza, in `<Appartamento>/Bollette/<Tipo>/<anno>`, con il primo nome libero. Una bolletta senza PDF ha «Collega il PDF» nella sua riga.
- Desktop: l'avviso dello stesso periodo dopo il salvataggio a mano, dopo «Conferma la bolletta» in «Da rivedere» e nel messaggio dell'apertura per le bollette archiviate da sole. Un avviso, mai un blocco.
- #10: l'anteprima in «Da rivedere · Documenti» c'è già (pdf.js, `pdf-view.ts`, dal piano 32): nessun codice nuovo, nessun cambio della CSP. Altrove resta `open_path`. Nel browser nessun PDF di prova nel repository: resta la frase «L'anteprima si vede nell'app.».

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom). Nessun Rust, nessuna dipendenza nuova.

## Global Constraints

- Nessuna regola di calcolo: una bolletta senza PDF conta nel conguaglio come una con il PDF.
- Ogni lettore di `fileHash` e `filePath` regge una bolletta senza PDF: doppione per impronta, archiviazione, `move_pdf`, «Documento», Excel, annullo, Cerca.
- Nomi dei file NFC, senza caratteri vietati da Windows; mai sopra un altro file.
- Dati fissi: niente «Aggiungi bolletta». Cartella di prova: si aggiunge senza PDF (il dialogo c'è solo nell'app).
- Metodo del progetto: test che falliscono, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task. Nessun subagente e nessun revisore distinto in questa esecuzione: lo dice il resoconto.

---

### Task 1: bolletta senza PDF nel core, formato 12

**Files:** `packages/core/src/model.ts`, `version.ts`, `dedupe.ts`, `bill-import.ts`, `excel.ts`, `index.ts`; `docs/schemas/bill.json`; test `data-format.test.ts`, `dedupe.test.ts`, `model` dove serve.

**Interfaces:**
- `BillSchema`: `fileHash?`, `filePath?`, entrambi o nessuno.
- `registerBill(store, bill, bytes: Uint8Array | undefined, …)`.
- `linkBillFile(store, billId, file: { bytes; filePath; folder? }, profileId, clock, newId): Promise<{ status: 'linked'; bill; operationId } | { status: 'unknown' | 'has-file' | 'duplicate' }>`; operazione `bill.link-file`.
- `samePeriodBills(bills, bill): Bill[]`.

- [ ] Test: due bollette senza PDF non sono doppioni l'una dell'altra; con gli stessi dati sì (`possible-duplicate`); `fileHash` senza `filePath` è rifiutato; `linkBillFile` (collega, rifiuta con file, rifiuta un PDF già usato); `samePeriodBills` (stesso tipo e mesi; tipo diverso; mesi diversi; conguaglio più lungo che contiene l'altra; sé stessa; cancellate; altro appartamento); Excel senza nome del file.
- [ ] Codice; `pnpm schemas:export`; impronta 12.

### Task 2: lettori del desktop

**Files:** `apps/desktop/src/bills-data.ts`, `balances-data.ts`, `inbox.ts`, `review-data.ts`, `notifications.ts`; test dove serve.

- [ ] Test: una bolletta senza PDF in Bollette non ha «Documento» ed è `linkable`; Saldo tra conti senza «Documento»; Notifiche non sposta niente.
- [ ] Codice.

### Task 3: «Aggiungi bolletta» e «Collega il PDF»

**Files:** `apps/desktop/src/bill-add-data.ts` (nuovo), `bills.ts`, `bills-folder-data.ts`, `payables.ts` (`dueField` esportato), `shell-demo.ts`, `notifications.ts` (`bill.manual`, `bill.link-file` in `BY_HAND`); test `bill-add-data.test.ts`, `bills.test.ts`.

**Interfaces:**
- `addBill(io, input: { apartmentId; fields: ManualBill; pdf?: { bytes } }): Promise<ActionOutcome>`; operazione `bill.manual`.
- `linkPdf(io, billId, pdf: { bytes }): Promise<ActionOutcome>`.
- `renderBills(…, add?: BillAddActions)`.

- [ ] Test: salva senza PDF (record senza file, avviso dello stesso periodo nel messaggio); con PDF (copia nella cartella delle bollette, nome libero se occupato, nessuna scrittura per un doppione); collega un PDF dopo; il pannello legge i campi e li rifiuta vuoti; «Collega il PDF» solo per una bolletta senza PDF.
- [ ] Codice.

### Task 4: avviso dello stesso periodo in «Da rivedere» e all'apertura

**Files:** `apps/desktop/src/review-data.ts`, `review.ts`, `inbox.ts`; test `inbox.test.ts`, `review.test.ts`.

- [ ] Test: «Conferma la bolletta» con una bolletta dello stesso tipo e periodo dice l'avviso; la lettura all'apertura lo dice nel messaggio.
- [ ] Codice.

### Task 5: R505

- [ ] `docs/progress.md` R505; `git add`, `pnpm data:check`.

---

## Aggiunta: risposte di user1 dell'8 dicembre (sera)

Parole di user1: (1) «Se c'è un periodo non relativo all'annualita corrente si dovrebbe riaprire l'annualita passata associata. Se nemmeno questa è presente si mette nello storico e si aggiunge un warning»; (2) «si aggiungi queste opzioni»: «Fuori conguaglio», «Non condivisa con gli inquilini», nota di credito.

Verifiche prima del codice: il core accetta già una bolletta negativa (nota di credito: abbinata a un accredito, `match.ts`; abbassa il dovuto, `conguaglio.test.ts`); un record nuovo in un periodo chiuso passa e va nel conguaglio supplementare (R344): nessuna riapertura serve per aggiungere una bolletta, e `reopenPeriod` non si usa. Il periodo di una bolletta è quello che i suoi mesi toccano (`billsList`, guardia dei periodi chiusi).

### Task 6: il periodo della bolletta in Bollette, e lo Storico

**Files:** `apps/desktop/src/bills-data.ts`, `bills.ts`, `bill-add-data.ts`, `history.ts`, `shell-demo.ts`; test `bill-period.test.ts` (nuovo), `bills.test.ts`, `history.test.ts`.

- [ ] Test: dopo «Aggiungi bolletta» di un'annualità passata il risultato porta quel periodo, e Bollette lo mostra con la riga; periodo chiuso: si salva, l'avviso dice il conguaglio supplementare; nessun periodo: avviso e la bolletta nello Storico; selettore del periodo in Bollette.
- [ ] Codice.

### Task 7: opzioni del pannello

**Files:** `apps/desktop/src/bill-add.ts`; test `bill-add.test.ts`, `bills-data.test.ts`.

- [ ] Test: «Fuori conguaglio» e «Non condivisa con gli inquilini» scrivono `includedInConguaglio: false` e `sharedWithTenants: false`; «Nota di credito» scrive l'importo negativo.
- [ ] Codice.
