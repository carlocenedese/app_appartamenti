# Piano 76: file da sistemare e firmato per ogni modulo

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Robin segnala i PDF e Word nuovi con un nome fuori schema nella cartella dell'inquilino, propone come rinominarli riconoscendo di quale modulo sono copia (testo e OCR), e tiene un «firmato» per ogni modulo che lo richiede.

**Architecture:** il core (puro) sa leggere i nomi (`moduleFileOf` con `_firmato`), confrontare testi e proporre nomi; `bollette_pdf` ha un sotto-comando `text` (PDF con testo, OCR, DOCX) chiamato da un comando Rust; l'app legge la cartella, ricorda le decisioni nel record `tenantFolder` e mostra il riquadro nella scheda e il conteggio nella Home.

**Tech Stack:** TypeScript strict (core, desktop, vitest, jsdom), Python 3.13 (`pdfminer.six`, OCR esistente, `zipfile`), Rust (Tauri command).

**Spec:** `docs/superpowers/specs/2026-12-08-file-da-sistemare-design.md` (approvato da user1, 8 dicembre 2026). Ruling R499 in `docs/progress.md`.

## Global Constraints

- `packages/core` puro: niente `node:*`, niente orologio né `id` generati dentro; nessuna regola di calcolo nuova.
- Nessuna nuova dipendenza (TS, Python o Rust).
- Robin non cancella mai e non sovrascrive: rinominare fallisce se il nome esiste.
- Il testo letto dai file non va in log, errori, record, journal o test con dati reali (fixture inventate).
- Testi dell'interfaccia in italiano, nomi nel codice in inglese; percorsi NFC.
- Moduli che richiedono la firma: `promessa`, `subentro`, `conferma-cauzione`, `impegno-canone`, `conferma-disdetta`, `restituzione`. Non: `aumento-prezzi`, `contratto`.
- Solo la cartella `tenantFolder.path`, primo livello; solo `.pdf`, `.docx`, `.doc`; mai i nomi che iniziano con `.` o `~$`.
- Metodo del progetto: test che falliscono, `npx eslint .`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), `pnpm python:test`, `git add` prima di `pnpm data:check`, commit per task.

## Review Focus

- Un file rinominato da Dropbox mentre la scheda è aperta: rinominare risponde «Il file non c'è più» e il riquadro si ricarica, senza errori.
- Il nome suggerito esiste già (due scansioni dello stesso modulo): il secondo prende ` (2)` prima dell'estensione, mai sovrascrittura.
- Un PDF cifrato, rotto o di 40 pagine: la lettura fallisce o si ferma (limite pagine di `read_pdf`) e il file resta con le sole istruzioni, senza bloccare la scheda.
- Un nome con caratteri vietati da Windows nel nome dell'inquilino: il nome suggerito usa `personFolder` (già pulito).
- Annullare da Notifiche un cambio di nome quando il vecchio nome è stato ripreso da un altro file: l'annullo rifiuta con un messaggio, non sovrascrive.

---

### Task 1: nomi dei moduli firmati e suggerimenti (core)

**Files:**
- Modify: `packages/core/src/modules.ts` (vicino a `moduleFileOf`, riga ~392)
- Test: `packages/core/test/modules.test.ts`

**Interfaces:**
- Produces:
  - `SIGNED_KINDS: readonly ModuleKind[]` (i sei della firma).
  - `moduleFileOf(name)` → `{ on: ISODate; kind: ModuleKind; signed: boolean } | undefined`; `signed` vero per `…__<parola>_firmato.pdf` (solo `.pdf`).
  - `signedFileName(form: string): string` — da `20260926_Nome__cauzione_conferma.docx|pdf` a `20260926_Nome__cauzione_conferma_firmato.pdf`.
  - `freeName(name: string, taken: ReadonlySet<string>): string` — `name`, altrimenti `base (2).ext`, `(3)`, …
  - `textScore(file: string, form: string): number` in [0,1]: parole normalizzate (minuscole, NFD senza diacritici, solo lettere/cifre, lunghezza ≥ 3) del modulo presenti nel file, diviso le parole del modulo; 0 se il modulo ha meno di 20 parole.
  - `MATCH_THRESHOLD = 0.6`.

- [ ] **Step 1: test che falliscono**

```ts
expect(moduleFileOf('20260926_Persona uno__cauzione_conferma_firmato.pdf')).toEqual({ on: '2026-09-26', kind: 'conferma-cauzione', signed: true });
expect(moduleFileOf('20260926_Persona uno__cauzione_conferma.pdf')?.signed).toBe(false);
expect(moduleFileOf('20260926_Persona uno__cauzione_conferma_firmato.docx')).toBeUndefined();
expect(signedFileName('20260926_Persona uno__restituzione.docx')).toBe('20260926_Persona uno__restituzione_firmato.pdf');
expect(freeName('a.pdf', new Set(['a.pdf', 'a (2).pdf']))).toBe('a (3).pdf');
expect(textScore(FORM_TEXT, FORM_TEXT + ' firma Persona uno')).toBe(1);
expect(textScore(FORM_TEXT, 'Bonifico istantaneo 500,00')).toBeLessThan(MATCH_THRESHOLD);
expect(textScore('CAUZIONE città', 'cauzione citta')).toBe(0); // meno di 20 parole
```

`FORM_TEXT`: un paragrafo inventato di almeno 30 parole nel test.

- [ ] **Step 2:** `pnpm --filter @bollette/core exec vitest run test/modules.test.ts` — FAIL.
- [ ] **Step 3:** implementare; aggiornare i chiamanti di `moduleFileOf` che confrontano l'oggetto intero.
- [ ] **Step 4:** stesso comando — PASS; `pnpm typecheck`.
- [ ] **Step 5:** commit `feat(core): signed form names, free names and text score (plan 76)`.

### Task 2: record `tenantFolder` per modulo e decisioni (core)

**Files:**
- Modify: `packages/core/src/model.ts:478` (`TenantFolderSchema`), `packages/core/src/module-store.ts:98` (`saveTenantFolder`), `packages/core/src/version.ts` (`DATA_FORMAT` 10 e impronta), `packages/core/test/data-format.test.ts`
- Test: `packages/core/test/module-store.test.ts`

**Interfaces:**
- Produces: `TenantFolderSchema` con, in più, opzionali:
  - `signed: Partial<Record<ModuleKind, ISODate>>` — «Firmato ricevuto» per modulo; il vecchio `signedOn` resta e vale per `conferma-cauzione`/`subentro`.
  - `known: string[]` — nomi già presenti alla prima occhiata e quelli segnati «Non è un modulo».
  - `renamed: { from: string; to: string }[]` — ultimi cambi di nome (per l'annullo).
- `saveTenantFolder(store, input, …)` accetta anche `signed?: { kind: ModuleKind; on: ISODate | null }`, `known?: string[]` (sostituisce), `renamed?: { from: string; to: string }` (aggiunge); summary: «Firmato ricevuto.» / «Tolto «Firmato ricevuto».» / «File della cartella dell’inquilino.»; mai nomi di file nel summary.

- [ ] **Step 1:** test: spunta per `restituzione` salvata e tolta; `known` sostituito; `renamed` aggiunto; un record vecchio con solo `signedOn` si legge invariato; nessun nome di file nel `summary` del journal.
- [ ] **Step 2:** FAIL. **Step 3:** implementare, `DATA_FORMAT` 10 con commento «9→10: piano 76». **Step 4:** PASS (core e `data-format`). **Step 5:** commit.

### Task 3: sotto-comando `text` di `bollette_pdf`

**Files:**
- Create: `python/bollette_pdf/text.py`
- Modify: `python/bollette_pdf/__main__.py:94-115`
- Test: `python/tests/test_text.py`

**Interfaces:**
- Produces: `python -I -m bollette_pdf text --file <path> [--ocr-data <dir>]` → stdout JSON `{"text": str, "source": "pdf" | "ocr" | "docx"}`; errori con i codici e messaggi generici esistenti (mai testo del file). PDF via `read_pdf` (OCR solo con `--ocr-data`); `.docx` via `zipfile` + `xml.etree` su `word/document.xml` (paragrafi `w:p`, testo `w:t`); `.doc` → errore `unsupported`.

- [ ] **Step 1:** test con un PDF e un DOCX inventati creati nel test (riusare gli aiuti delle fixture di `python/tests`): testo atteso, `source`, file non supportato, file rotto senza testo nel messaggio.
- [ ] **Step 2:** `pnpm python:test` — FAIL. **Step 3:** implementare. **Step 4:** PASS e `pnpm python:licenses`. **Step 5:** commit.

### Task 4: comando Rust `read_file_text` e backend

**Files:**
- Modify: `apps/desktop/src-tauri/src/python_reader.rs` (aggiungere `text_args(file, ocr_data)` accanto a `table_args`), `apps/desktop/src-tauri/src/lib.rs` (comando registrato come `read_bill_pdf`)
- Create: `apps/desktop/src/file-text-tauri.ts`
- Test: test Rust in `python_reader.rs` per `text_args`; `apps/desktop/test/file-text.test.ts`

**Interfaces:**
- Produces: comando `read_file_text(file: String) -> Result<String, Value>`, stessi controlli di `checked_path` e `spawn_blocking`, `--ocr-data` da `python_reader::ocr_data` come `read_bill`; solo estensioni `.pdf`, `.docx`, `.doc`.
- `FileTextBackend { read(absolutePath: string): Promise<{ text: string; source: 'pdf' | 'ocr' | 'docx' }> }`, `tauriFileTextBackend`; risultato validato con Zod, errore → rifiuto `{ code }`.

- [ ] Steps: test (args Rust; backend finto che restituisce JSON valido/non valido) → FAIL → implementare → `cargo test` in `apps/desktop/src-tauri` e vitest PASS → commit.

### Task 5: i file della cartella e il firmato per modulo (app)

**Files:**
- Create: `apps/desktop/src/folder-files-data.ts`
- Modify: `apps/desktop/src/tenant-folder-data.ts` (`stayFolder`, `unsignedStays`, `markSigned`)
- Test: `apps/desktop/test/folder-files.test.ts`, `apps/desktop/test/tenant-folder.test.ts`, `apps/desktop/test/home-data.test.ts`

**Interfaces:**
- Consumes: Task 1 e 2.
- Produces:
  - `FormLine { kind: ModuleKind; file: string; on: ISODate; needsSignature: boolean; signedFile?: string; signedOn?: ISODate }` — l'ultimo modulo per tipo nella cartella.
  - `StayFolder.forms: FormLine[]` (sostituisce `formFile`/`signedFile`/`signedOn`).
  - `unknownFiles(names: string[], record: TenantFolder): string[]` — puro: PDF/Word fuori schema, non firmati dal nome (R495), non in `known`, non `.`/`~$`.
  - `lookAtFolder(io, tenancyId): Promise<string[]>` — alla prima occhiata (record senza `known`) salva `known` con tutti i nomi presenti e restituisce `[]`; poi `unknownFiles`.
  - `markSigned(io, tenancyId, kind: ModuleKind, on: ISODate | null)`.
  - `unsignedStays` conta una presenza se un `FormLine` con `needsSignature` non ha `signedFile` né `signedOn`. Un vecchio firmato dal nome senza schema o il vecchio `signedOn` valgono solo per `conferma-cauzione`/`subentro`.
  - In `home-data.ts`, codice `modulo:file-da-sistemare` con il numero di file per appartamento (solo nomi); in `home-model.ts` frase `count(n, 'file da sistemare', 'file da sistemare')`.

- [ ] **Step 1:** test: prima occhiata non segnala nulla e salva `known`; un `scan0012.pdf` aggiunto dopo è segnalato; `foto.jpg` no; `MOD restituzione_firmato.pdf` copre la caparra e non la restituzione; restituzione senza firmato → presenza in avviso; spunta per `restituzione` la toglie; Home mostra «1 file da sistemare».
- [ ] **Step 2:** FAIL. **Step 3:** implementare. **Step 4:** PASS. **Step 5:** commit.

### Task 6: suggerimenti, rinomina e annullo (app)

**Files:**
- Modify: `apps/desktop/src/folder-files-data.ts`, `apps/desktop/src/notifications.ts` (annullo, vicino a `undoAutomatic` riga ~350/401)
- Test: `apps/desktop/test/folder-files.test.ts`, `apps/desktop/test/notifications.test.ts`

**Interfaces:**
- Consumes: Task 1, 2, 4, 5.
- Produces:
  - `Suggestion { label: string; name: string }`; `suggestionsFor(file, forms, texts)` puro: per ogni modulo con `textScore ≥ MATCH_THRESHOLD`, in ordine di punteggio, «È «<MODULE_TITLES>» firmato» → `freeName(signedFileName(form))` e «È «…» (da firmare)» → stesso nome del modulo in `.pdf`; il firmato prima se `source === 'ocr'` o se il file ha meno parole del modulo. Senza testo: si prova il nome (data `AAAAMMGG` o `GG-MM-AAAA` uguale a un modulo).
  - `readSuggestions(io, backend, tenancyId, file)`: legge il file e i moduli `.docx` della cartella (cache in memoria per percorso e data di modifica).
  - `renameFile(io, tenancyId, from, to)` via `store.moveFile`, poi `saveTenantFolder({ renamed })`; esiti `'renamed' | 'missing' | 'taken'` con «Il file non c’è più.» / «C’è già un file con questo nome.».
  - `dismissFile(io, tenancyId, name)` → `known` + nome.
  - Annullo di un'operazione `tenant.file` con `renamed`: rinomina `to` → `from` con `moveFile`; se `from` è preso o `to` manca, rifiuta con un messaggio e non tocca il record.

- [ ] Steps: test (ordine dei suggerimenti con testi inventati; rinomina ok, mancante, nome preso; annullo ok e rifiutato) → FAIL → implementare → PASS → commit.

### Task 7: la scheda dell'inquilino

**Files:**
- Modify: `apps/desktop/src/tenant.ts:104-160` (`documentsList`), `apps/desktop/src/tenant.css`, `apps/desktop/src/shell-demo.ts` (azioni)
- Test: `apps/desktop/test/tenant.test.ts`

**Interfaces:**
- Consumes: Task 5 e 6.
- Produces nella scheda:
  - Una riga per ogni `FormLine`: «<MODULE_TITLES>: <file>», e per chi richiede firma «Firmato: sì (<file o data>)» / «Firmato: manca» con casella «Firmato ricevuto» per quel modulo.
  - Riquadro «File da sistemare» se ci sono file: per ciascuno il nome, «Sto leggendo il file…» finché arrivano i suggerimenti, poi le scelte radio (suggerimenti + «Non è un modulo»), il pulsante «Rinomina» (o «Conferma» per «Non è un modulo») e la riga «Nome giusto: AAAAMMGG_Nome__modulo.pdf, e _firmato alla fine per la copia firmata. Moduli: promessa, subentro, cauzione_conferma, impegno_canone, aumento_prezzi, conferma_disdetta, restituzione.».
  - Lettura fallita: «Robin non è riuscito a leggere il file.» e solo istruzioni e «Non è un modulo».

- [ ] Steps: test jsdom (righe per modulo, caselle, riquadro con suggerimenti finti, stato di lettura, errore, clic su Rinomina chiama l'azione) → FAIL → implementare → PASS → commit.

### Task 8: chiusura

- [ ] Ruling R499 in `docs/progress.md` (scelte del design, soglia 0,6, `DATA_FORMAT` 10).
- [ ] `npx eslint .`, `pnpm typecheck`, `pnpm test` (da solo, `PYTHON=…`), `pnpm python:test`, `git add -A`, `pnpm data:check`.
- [ ] Prova sulla copia `robin-prova` con l'app di sviluppo: un PDF esportato rinominato `scan0012.pdf`, una scansione inventata, una ricevuta; controllare suggerimenti, rinomina, annullo e Home.
- [ ] Revisore distinto, correzioni, PR, unione con `chain2.sh`.
