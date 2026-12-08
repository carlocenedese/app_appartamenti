# Piano 79: aprire file e cartelle con l'app del sistema

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Robin apre con l'app del sistema (Finder o Esplora risorse, Excel, il lettore dei PDF) la cartella `Da_smistare` e la cartella delle bollette (scheda Bollette), l'Excel creato (scheda Excel) e il PDF di una bolletta nel «Saldo tra conti». Mai fuori dalla cartella scelta, mai un URL, mai un programma. Programma dei lavori dell'8 dicembre 2026, Fase 1 (#34, #2, #13); R-G11, R-G18 («Documento»), R-G29 («Apri»).

**Architecture:** un comando Rust proprio, `open_path`, come `read_file_text`: il percorso deve essere nell'ambito del plugin dei file (`FsExt::try_fs_scope()`, la cartella scelta che persisted-scope ricorda), si risolve con `python_reader::checked_path` (assoluto, esiste, link simbolici risolti), e solo un `.pdf`, un `.xlsx` o una cartella che non è un pacchetto di macOS (`Contents/Info.plist`) passano. Poi la funzione libera `tauri_plugin_opener::open_path` del plugin ufficiale, senza registrare il plugin: nessun comando `opener:*` raggiungibile dalla finestra, nessun permesso nuovo nella capability (cambia solo la descrizione). Sul desktop un modulo `open-file.ts` traduce un percorso del gruppo in assoluto (`TauriStore.absolutePath`) e chiama il comando; le schermate ricevono un'azione facoltativa e senza azione non mostrano il pulsante (dati fissi e cartella di prova).

**Tech Stack:** Rust (Tauri 2, `tauri-plugin-opener` `=2.7.3`, Apache-2.0 OR MIT, pubblicato il 10 novembre 2026), TypeScript strict (desktop, vitest, happy-dom). Il core non cambia.

## Global Constraints

- `packages/core` non cambia: nessun campo nuovo nei dati, nessuna regola di calcolo.
- Una dipendenza nuova, solo Rust: `tauri-plugin-opener = "=2.7.3"`. Il pacchetto npm `@tauri-apps/plugin-opener` non serve (nessun codice JavaScript lo chiamerebbe) e non si aggiunge.
- Il comando rifiuta: percorso relativo, che non esiste, fuori dall'ambito, file che non è `.pdf`/`.xlsx`, cartella pacchetto (`Contents/Info.plist`). Su macOS una cartella si apre con il Finder (`open -a Finder`), non con l'app predefinita del suo tipo.
- Errori solo con `{ code, message }`, mai un percorso; a schermo frasi fisse in italiano.
- Testi dell'interfaccia in italiano, nomi nel codice in inglese. Metodo del progetto: test che falliscono, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), `cargo test` se cambia Rust, commit per task.

## Review Focus

- Un percorso fuori dalla cartella scelta, un link simbolico (a un file o a una cartella) che porta fuori, un pacchetto, un `.sh` o un `.exe` dentro la cartella: rifiutati. Test nel Task 1.
- Il «Documento» di una bolletta il cui PDF non è stato spostato (R502: al suo nome c'era già un altro file): non si apre l'altro file. Test nel Task 5.
- Excel: il pulsante «Apri» in più non deve rompere `busy()`, che accendeva e spegneva i pulsanti per posizione. Test nel Task 4.

---

### Task 1: comando `open_path` (Rust)

**Files:**
- Create: `apps/desktop/src-tauri/src/open_file.rs`
- Modify: `apps/desktop/src-tauri/src/lib.rs`, `Cargo.toml`, `Cargo.lock`, `capabilities/default.json` (solo `description`), `docs/rules/disco-app.md`

**Interfaces:**
- `open_file::openable(raw: &str, allowed: &dyn Fn(&Path) -> bool) -> Result<(PathBuf, bool), ReadError>`: il percorso reale e se è una cartella; `PathForbidden` per tutti i rifiuti.
- `#[tauri::command] async fn open_path(app, path: String) -> Result<(), serde_json::Value>`: errore `{ code: "path-forbidden" | "open-failed" | "internal", message }`.

- [ ] Test (in `open_file.rs`): PDF e XLSX (anche `.PDF`) dentro passano; cartella `03.Bollette` passa come cartella; `a.sh`, `a.exe`, file senza estensione, `Azione.workflow/` con `Contents/Info.plist` rifiutati, `Cartella/Contents` senza passa; fuori dall'ambito rifiutato; percorso relativo e mancante rifiutati; link simbolico dentro, a un file o a una cartella, che porta fuori rifiutato (solo Unix); `\\?\UNC\server\share` diventa `\\server\share`.
- [ ] Codice, `cargo test`, `node scripts/rust-licenses.mjs` sui tre target di `deny.toml` (base efacd00), `pnpm licenses:check`.

### Task 2: `open-file.ts` (desktop)

**Files:** Create `apps/desktop/src/open-file.ts`, test `apps/desktop/test/open-file.test.ts`.

**Interfaces:**
- `createOpener(call: (command: 'open_path', args: { path: string }) => Promise<unknown>): Opener`
- `Opener.open(store: Pick<TauriStore, 'absolutePath'>, path: string): Promise<ActionOutcome>`: `{ ok: true }` aperto; un rifiuto dà la frase fissa «Robin non ha potuto aprirlo: forse è stato spostato o rinominato.»
- `tauriOpener`: su `invoke`.

- [ ] Test con un `call` finto: percorso assoluto passato; rifiuto con frase fissa, mai il percorso.

### Task 3: Bollette, «Apri la cartella Da_smistare» e «Apri» sulla cartella delle bollette

**Files:** `apps/desktop/src/bills.ts`, `rent-folder.ts`, `bills-folder-data.ts`, `shell-demo.ts`; test `bills.test.ts`, `bills-folder-data.test.ts`.

**Interfaces:**
- `renderBills(outlet, state, folder?, openInbox?: () => void)`: il pulsante «Apri la cartella Da_smistare» in cima, in ogni stato tranne caricamento ed errore.
- `RentFolderActions.open?: () => void`: «Apri» accanto a «Cambia» quando la cartella c'è.
- `inboxToOpen(store, apartment): Promise<string | undefined>`: la prima di `inboxFolders` che c'è sul disco; nessuna, nessun pulsante. Non crea niente.

- [ ] Test: pulsante presente con l'azione, assente senza; clic chiama l'azione; `inboxToOpen` sceglie quella della cartella delle bollette se c'è, altrimenti quella di Robin, altrimenti `undefined`.

### Task 4: Excel, «Apri»

**Files:** `apps/desktop/src/excel.ts`, `shell-demo.ts`; test `excel.test.ts`.

**Interfaces:** `ExcelActions.open?: (path: string) => void`; «Apri» solo su un file che c'è. `busy()` accende e spegne solo i «Crea».

- [ ] Test: «Apri» solo con il file creato e con l'azione; clic passa `file.path`; dopo un clic su «Crea» i «Crea» si spengono e «Apri» no.

### Task 5: Saldo tra conti, «Documento»

**Files:** `apps/desktop/src/balances-data.ts`, `balances.ts`, `shell-demo.ts`; test `balances-data.test.ts`, `balances.test.ts`, `open-file.test.ts`.

**Interfaces:**
- `BalanceLine.document?: { path: string; fileHash: string }`: solo per una bolletta (`billFileMove(...).filed`, anche con l'appartamento uscito dal gruppo). Rate (gli avvisi TARI restano in `Da_smistare`, R332), F24, uscite e giroconti non hanno un PDF archiviato: niente.
- `BalanceActions.open?: (document) => void`; nella riga un pulsante «Documento» (nome intero per i lettori di schermo: «Documento: <titolo>»).
- `Opener.openFiled(store, document)`: apre solo se `holdsFile(store, path, fileHash)`; altrimenti «Il PDF di questa bolletta non è dove Robin l'ha archiviato.»

- [ ] Test: percorso con `folder` (piano 78) e senza; nessun documento per una rata; `openFiled` non chiama il comando se il file non è quello.

### Task 6: R503 e richieste

- [ ] `docs/progress.md` R503 con le decisioni; R-G11, R-G18, R-G29 segnati «fatto, R503» per la parte fatta; `git add`, `pnpm data:check`.
