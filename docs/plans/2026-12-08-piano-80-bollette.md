# Piano 80: bollette, percorso giusto, documento mancante, PDF in Bollette

**Goal:** programma dei lavori dell'8 dicembre 2026, Fase 2 (#1, #5, #12, #10). Una bolletta registrata non indica mai il percorso di un altro file, e il PDF si sposta (archiviazione e annullo) solo se è il suo, con lettura e spostamento in un comando solo (R502). «Da rivedere · Movimenti» mostra le uscite «Utenze» o «Condominio» senza documento (`missingDocument`, R-G19). In «Bollette» ogni bolletta ha «Documento», che apre il suo PDF (R503 «Fuori»). «Aggiungi bolletta» (#1) resta fuori: vedi sotto.

**Architecture:**
- Core: `importBill` sceglie per una bolletta intera il primo nome libero (`… (2).pdf`, `… (3).pdf`) quando al nome proposto c'è già un altro file (impronta diversa). Vale per l'app e per la riga di comando, con e senza la cartella delle bollette (piano 78).
- Rust: un comando proprio, `move_pdf`, come `open_path`: origine e cartella di arrivo nell'ambito del plugin dei file (`checked_path`), solo `.pdf`; legge il file, confronta lo SHA-256 con `fileHash`, prenota il nome di arrivo con `create_new` e rinomina. Mai sopra un altro file, niente cancellato. `sha2` `=0.10.9`, già nel `Cargo.lock` (nessun crate nuovo).
- Desktop: `FsBackend.moveIfHash` (Tauri: il comando; `MemoryFs`: lo stesso in memoria), `TauriStore.moveFiled(from, to, fileHash)`. Lo usano l'archiviazione all'apertura (`inbox.ts`), la conferma in «Da rivedere» (`review-data.ts`) e «Annulla» in Notifiche.
- `loadMovementsPage` dà le righe e le uscite senza documento dalla stessa prova senza scrivere; `loadMovements` resta com'è.
- `BillRow.document` come `BalanceLine.document` (piano 79); «Documento» apre con `openFiled` (controllo dell'impronta).

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom), Rust (Tauri 2, `sha2` `=0.10.9`).

## Global Constraints

- Nessuna regola di calcolo; nessun campo nuovo nei dati.
- Nomi dei file NFC, senza caratteri vietati da Windows: il suffisso è ` (n)` prima di `.pdf`.
- Il comando Rust rifiuta: percorso relativo, fuori dall'ambito, origine che non è un `.pdf`, arrivo che non è un `.pdf` o il cui nome non è un nome semplice, cartella di arrivo che non c'è. Errori solo `{ code, message }`, mai un percorso.
- Dati fissi e cartella di prova: «Documento» non c'è (come R503 punto 6).
- Metodo del progetto: test che falliscono, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), `cargo test` se cambia Rust, commit per task. Nessun subagente e nessun revisore distinto in questa esecuzione: lo dice il resoconto.

## Fuori, con la domanda per user1

- **#1 «Aggiungi bolletta» a mano.** Ogni scrittura di una bolletta nel core (`registerBill`, `registerProposal`, `importBill`) vuole i byte del PDF: `fileHash` e `filePath` sono obbligatori nello schema, e il doppione e l'annullo si basano sull'impronta. Una bolletta senza PDF chiede un cambio del modello dei dati, che il brief esclude. Domanda: (A) bolletta senza PDF (campi facoltativi, doppione solo su fornitore, numero, periodo e importo, annullo dal registro); (B) «Aggiungi bolletta» sceglie un PDF dal computer, Robin lo copia nella `Da_smistare` dell'appartamento e lo legge come all'apertura (registrata da sola o in «Da rivedere», dove i campi si scrivono a mano); (C) solo «Apri la cartella Da_smistare», come propone `revisione-flussi.md`.
- **#10 «lettore Python in Bollette».** R437 punto 4 riguarda la cartella di prova nel browser, dove il lettore non può girare. Nella scheda Bollette il lettore servirebbe solo con la scelta B di sopra.

---

### Task 1: nome libero all'archiviazione (core)

**Files:** `packages/core/src/bill-import.ts`; test `packages/core/test/bill-import.test.ts`.

- [ ] Test: un altro file al nome proposto → `filePath` `… (2).pdf` (con e senza `filing`); anche `(2)` preso → `(3)`; al nome c'è lo stesso PDF → nome proposto; nome libero → nome proposto; un documento di un file con più documenti (`pageRange`) → nome proposto.
- [ ] Codice.

### Task 2: `move_pdf` e `moveFiled`

**Files:** `apps/desktop/src-tauri/src/move_pdf.rs`, `lib.rs`, `Cargo.toml`, `Cargo.lock`, `capabilities/default.json` (solo `description`), `docs/rules/disco-app.md`; `apps/desktop/src/tauri-store.ts`, `memory-fs.ts`, `inbox.ts`, `review-data.ts`, `notifications.ts`; test `tauri-store.test.ts`, `inbox.test.ts`, `notifications` dove serve.

**Interfaces:**
- `move_pdf::move_checked(from, to, file_hash, allowed) -> Result<Moved, ReadError>`; `Moved` = `moved` | `not-the-file` | `file-exists` | `reserved-left`.
- `FsBackend.moveIfHash(from, to, fileHash): Promise<'moved' | 'not-the-file' | 'file-exists' | 'reserved-left'>`.
- `TauriStore.moveFiled(from, to, fileHash)`: come `moveFile` più `not-the-file`.

- [ ] Test Rust: sposta il PDF giusto; impronta diversa → nulla si muove; arrivo occupato → nulla si muove; fuori dall'ambito, relativo, non PDF, nome con `..` → rifiutati.
- [ ] Test TS: `moveFiled` su `MemoryFs` (giusto, sbagliato, occupato, mancante); Notifiche: un file diverso al posto del PDF non si sposta.

### Task 3: «Documento» in Bollette

**Files:** `apps/desktop/src/bills-data.ts`, `bills.ts`, `shell-demo.ts`; test `bills-data.test.ts`, `bills.test.ts`.

- [ ] Test: `document` per una bolletta (con `folder` e senza), niente per una rata; pulsante «Documento» (letto «Documento: <titolo>») solo con l'azione; il clic passa il documento.

### Task 4: documento mancante in «Da rivedere · Movimenti»

**Files:** `apps/desktop/src/movements-data.ts`, `movements.ts`, `shell-demo.ts`; test `movements-data.test.ts`, `movements.test.ts`.

**Interfaces:** `loadMovementsPage(io): Promise<{ rows; missing: MissingDocument[] } | 'refused'>`; `MissingDocument = { transactionId, apartmentName, date, amount, description }`; `MovementsInput.missing?`.

- [ ] Test: un'uscita classificata «Utenze» senza bolletta è in `missing` e non tra le righe; un avviso senza azioni, anche quando non ci sono righe.

### Task 5: R504 e richieste

- [ ] `docs/progress.md` R504; R-G11 e R-G19 aggiornate; `git add`, `pnpm data:check`.
