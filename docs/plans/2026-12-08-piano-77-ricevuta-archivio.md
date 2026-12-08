# Piano 77: ricevuta di registrazione e finale `_archivio`

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Robin trova la ricevuta di registrazione dell'Agenzia delle Entrate nella cartella dell'anno del contratto, propone codice e data da salvare nel contratto con un clic, e non legge né segnala i file che finiscono con `_archivio`.

**Architecture:** il core (puro) riconosce la ricevuta dal testo e sceglie il contratto; il testo arriva dal sotto-comando `text` di `bollette_pdf` già usato dal piano 76 (stessa cache). L'app scorre la cartella dell'anno, mostra il riquadro «Registrazione del contratto» nella scheda Inquilini e salva con `saveContract` (operazione `contract.save`, annullabile).

**Tech Stack:** TypeScript strict (core, desktop, vitest, jsdom). Nessun cambio a Python o Rust.

**Spec:** `docs/superpowers/specs/2026-12-08-ricevuta-e-archivio-design.md` (approvato da user1, 8 dicembre 2026: tutta la cartella dell'anno). Ruling R500 in `docs/progress.md`.

## Global Constraints

- `packages/core` puro: niente `node:*`, niente orologio né `id` generati dentro; nessuna regola di calcolo nuova.
- Nessuna nuova dipendenza.
- Il codice di registrazione è un dato personale: mai in log, errori, messaggi a comparsa, `summary` del registro o output di comandi. A schermo sì, nel riquadro.
- Fixture solo inventate: codice `TXX24T123456000AA`, ufficio «CITTÀ», nessun codice fiscale, protocollo o importo reale.
- Testi dell'interfaccia in italiano, nomi nel codice in inglese; percorsi NFC.
- Metodo del progetto: test che falliscono, `npx eslint .`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), `git add` prima di `pnpm data:check`, commit per task.

## Review Focus

- Una ricevuta di proroga o subentro («ADEMPIMENTI SUCCESSIVI», nessuna «AVVENUTA REGISTRAZIONE») nella cartella dell'anno: nessuna proposta.
- Due contratti dello stesso appartamento con lo stesso mese di inizio e senza `signedOn`: nessuna proposta, nessuna scelta silenziosa.
- Una ricevuta letta con OCR (`source: 'ocr'`): nessuna proposta.
- `Nome__cauzione_conferma_firmato_archivio.pdf` nella cartella dell'inquilino: non conta come firmato, non è segnalato.
- La cartella dell'anno non esiste o non si legge: il riquadro dice «non ancora trovata», la scheda si apre lo stesso.

---

### Task 1: riconoscere la ricevuta e `_archivio` (core)

**Files:**
- Create: `packages/core/src/registration-receipt.ts` (esportato da `packages/core/src/index.ts`)
- Modify: `packages/core/src/modules.ts` (esporta `isArchived` accanto a `moduleFileOf`)
- Test: `packages/core/test/registration-receipt.test.ts`, `packages/core/test/modules.test.ts`

**Interfaces:**
- Produces:
  - `isArchived(name: string): boolean` — vero se il nome senza estensione finisce con `_archivio` (senza maiuscole), anche seguito da ` (n)`.
  - `interface RegistrationReceipt { code: string; date: ISODate; from: ISODate; signedOn: ISODate }`
  - `registrationReceipt(text: string): RegistrationReceipt | undefined`
  - `receiptContract(receipt: RegistrationReceipt, contracts: readonly Pick<Contract, 'id' | 'start' | 'signedOn' | 'deleted'>[]): string | undefined` — id del contratto.

- [ ] **Step 1: test che falliscono**

```ts
const RECEIPT = [
  'Registrazione dei contratti di locazione e di affitto',
  'RICEVUTA DI AVVENUTA REGISTRAZIONE CONTRATTI DI LOCAZIONE (mod.RLI12)',
  'Ufficio territoriale di CITTÀ',
  'Codice Identificativo del contratto TXX24T123456000AA',
  "Il contratto e' stato registrato il 29/10/2026 al n. 000001-serie 3T",
  'e codice identificativo TXX24T123456000AA.',
  'Durata dal 01/10/2026 al 30/09/2027  Data di stipula 30/09/2026',
].join('\n');
expect(registrationReceipt(RECEIPT)).toEqual({ code: 'TXX24T123456000AA', date: '2026-10-29', from: '2026-10-01', signedOn: '2026-09-30' });
expect(registrationReceipt(RECEIPT.replace('AVVENUTA REGISTRAZIONE', 'PRESENTAZIONE ADEMPIMENTI SUCCESSIVI'))).toBeUndefined();
expect(registrationReceipt(RECEIPT.replaceAll('TXX24T123456000AA', 'T0000T0001'))).toBeUndefined();
expect(registrationReceipt(RECEIPT.replace('29/10/2026', '31/02/2026'))).toBeUndefined();
expect(registrationReceipt(RECEIPT.replace(/\n/g, '\n\n').replace(/ /g, '  '))?.code).toBe('TXX24T123456000AA');
const c = (id: string, start: string, signedOn?: string) => ({ id, start, ...(signedOn ? { signedOn } : {}) });
const r = registrationReceipt(RECEIPT)!;
expect(receiptContract(r, [c('a', '2026-10'), c('b', '2025-10')])).toBe('a');
expect(receiptContract(r, [c('a', '2026-10'), c('b', '2026-10')])).toBeUndefined();
expect(receiptContract(r, [c('a', '2026-10', '2026-09-30'), c('b', '2026-10', '2026-09-01')])).toBe('a');
expect(receiptContract(r, [{ ...c('a', '2026-10'), deleted: true }])).toBeUndefined();
expect(isArchived('Ricevuta proroga_archivio.pdf')).toBe(true);
expect(isArchived('X_ARCHIVIO (2).pdf')).toBe(true);
expect(isArchived('archivio.pdf')).toBe(false);
expect(isArchived('X_archivio_firmato.pdf')).toBe(false);
expect(moduleFileOf('20260926_Persona uno__cauzione_conferma_firmato_archivio.pdf')).toBeUndefined();
```

- [ ] **Step 2: eseguirli e vederli fallire** — `pnpm vitest run packages/core/test/registration-receipt.test.ts packages/core/test/modules.test.ts`

- [ ] **Step 3: scrivere il codice.** Le espressioni, tollerando spazi e a capo multipli (`\s+`): marcatore `RICEVUTA\s+DI\s+AVVENUTA\s+REGISTRAZIONE`; data `registrato\s+il\s+(\d{2})\/(\d{2})\/(\d{4})`; codice `codice\s+identificativo(?:\s+del\s+contratto)?\s+([A-Z0-9]{17})\b` (senza maiuscole sulla frase, il codice letto com'è e poi messo in maiuscolo); inizio `Durata\s+dal\s+(\d{2})\/(\d{2})\/(\d{4})`; stipula `Data\s+di\s+stipula\s+(\d{2})\/(\d{2})\/(\d{4})`. Manca una delle cinque o una data non esiste: `undefined`. `receiptContract`: contratti non cancellati con `start` uguale al mese di `from`; uno solo → il suo id; più di uno → quelli con `signedOn === signedOn`, uno solo → il suo id; altrimenti `undefined`.

- [ ] **Step 4: eseguire i test, passano**

- [ ] **Step 5: commit** — `feat(core): recognise a registration receipt and _archivio names (plan 77)`

---

### Task 2: `_archivio` nelle cartelle che Robin guarda (desktop)

**Files:**
- Modify: `apps/desktop/src/folder-files-data.ts` (`legacySigned`, `formLines`, `unknownFiles`, `suggestionsFor`, `Suggestion`), `apps/desktop/src/tenant.ts` (`NAMING`, scelta della ricevuta), `apps/desktop/src/inbox.ts` (elenco dei PDF di `Da_smistare`), `apps/desktop/src/review-data.ts` (stesso elenco)
- Test: `apps/desktop/test/folder-files-data.test.ts`, `apps/desktop/test/inbox.test.ts`, `apps/desktop/test/tenant.test.ts`

**Interfaces:**
- Consumes: `isArchived`, `registrationReceipt` (Task 1).
- Produces: `Suggestion` diventa `{ label: string; name: string } | { label: string; dismiss: true }`; `RECEIPT_LABEL = 'È la ricevuta di registrazione'`.

- [ ] **Step 1: test che falliscono**

```ts
expect(unknownFiles(['Ricevuta proroga_archivio.pdf', 'scan.pdf'], record)).toEqual(['scan.pdf']);
// `…_firmato_archivio.pdf` is not the signed copy
expect(formLines(['20260926_Persona uno__cauzione_conferma.docx', '20260926_Persona uno__cauzione_conferma_firmato_archivio.pdf'], record)[0].signedFile).toBeUndefined();
expect(suggestionsFor({ name: 'r.pdf', text: { text: RECEIPT, source: 'text' } }, forms, texts)[0]).toEqual({ label: 'È la ricevuta di registrazione', dismiss: true });
// inbox: a `_archivio` PDF in Da_smistare is never read (readPdf not called for it)
```

`RECEIPT` è lo stesso testo inventato del Task 1. Nella scheda: scegliere «È la ricevuta di registrazione» e «Conferma» chiama `dismissFile` (come «Non è un modulo»). `NAMING` finisce con: ` Per conservare un file senza che Robin lo legga: _archivio alla fine del nome.`

- [ ] **Step 2: eseguirli e vederli fallire**
- [ ] **Step 3: scrivere il codice.** `legacySigned` e `formLines` ignorano i nomi `isArchived`; `unknownFiles` li toglie; `suggestionsFor` mette la scelta della ricevuta per prima quando `registrationReceipt(text)` non è `undefined` e `source === 'text'`, seguita dai suggerimenti di sempre. `inbox.ts` e `review-data.ts` filtrano `!isArchived(name)` accanto al filtro `.pdf`.
- [ ] **Step 4: test passano**
- [ ] **Step 5: commit** — `feat(desktop): _archivio files are never read or flagged (plan 77)`

---

### Task 3: trovare le ricevute e salvare la registrazione (desktop, dati)

**Files:**
- Create: `apps/desktop/src/registration-data.ts`
- Modify: `apps/desktop/src/folder-files-data.ts` (esporta la lettura con cache: `textOf` diventa `cachedText(io, backend, path)`)
- Test: `apps/desktop/test/registration-data.test.ts`

**Interfaces:**
- Consumes: `registrationReceipt`, `receiptContract`, `isArchived`, `leaseYearFolder`, `saveContract`, il record `moduleTemplate` (`rentFolder`).
- Produces:
  - `interface RegistrationLine { contractId: string; months: string /* «ott 2026 – set 2027» */; registered?: { code?: string; date?: ISODate }; found?: { file: string; code: string; date: ISODate }; noRentFolder?: true }`
  - `registrationLines(io: SettlementIo, backend: FileTextBackend, apartmentId: string, period: { from: YearMonth; to: YearMonth }): Promise<RegistrationLine[]>` — contratti vivi dell'appartamento che si sovrappongono al periodo, per `start`.
  - `saveRegistration(io: SettlementIo, contractId: string, registration: { code: string; date: ISODate }): Promise<ActionOutcome>` — testo di riuscita `Registrazione salvata.`

- [ ] **Step 1: test che falliscono** (cartella in memoria come nei test del piano 76, backend finto che restituisce `RECEIPT` per un percorso)

```ts
// a contract with a code is not looked at: backend.read never called
// the receipt three levels down (`2026-2027/02.Moduli e file/Registrato/r.pdf`) is found; four levels down is not
// `r_archivio.pdf` is not read
// source 'ocr' → no `found`
// two receipts for the same contract → the first by path order (sorted), the line shows one
// no rentFolder → `noRentFolder: true`, nothing read
// rent folder missing on disk → line without `found`, no throw
expect(await saveRegistration(io, 'c1', { code: 'TXX24T123456000AA', date: '2026-10-29' })).toEqual({ ok: true, text: 'Registrazione salvata.' });
// the stored contract keeps every other field (rent, takeovers, tenancyIds) and the journal summary holds no code
```

- [ ] **Step 2: eseguirli e vederli fallire**
- [ ] **Step 3: scrivere il codice.** La cartella è `<rentFolder>/<leaseYearFolder(apartment, contract.start)>`; si scende con `store.listFolders` fino a tre livelli sotto di lei, si leggono solo i `.pdf` non `isArchived`, in ordine di percorso, e ci si ferma alla prima ricevuta che `receiptContract` assegna a quel contratto. Un errore di lettura di una cartella la salta. `saveRegistration` legge il contratto, lo ripassa a `saveContract` senza `rent`, `takeovers`, `deleted`, `v`, `rev`, con `registration` nuova; un rifiuto dà `{ ok: false, text }` con il messaggio di `COMMAND_MESSAGES` del motivo.
- [ ] **Step 4: test passano**
- [ ] **Step 5: commit** — `feat(desktop): find registration receipts in the lease year folder (plan 77)`

---

### Task 4: riquadro «Registrazione del contratto» (desktop, interfaccia)

**Files:**
- Modify: `apps/desktop/src/tenants.ts` (riquadro sopra l'elenco), `apps/desktop/src/tenants-data.ts` (`TenantsState` pronto con `registration?: { lines: RegistrationLine[]; save: (id, reg) => Promise<ActionOutcome> }`), `apps/desktop/src/shell-demo.ts` (cablaggio e dati inventati nel browser), `apps/desktop/src/tenants.css` se serve, `docs/progress.md` (R500)
- Test: `apps/desktop/test/tenants.test.ts`

**Interfaces:**
- Consumes: `registrationLines`, `saveRegistration` (Task 3).

- [ ] **Step 1: test che falliscono**

```ts
// title «Registrazione del contratto», one row per line, with `months`
// registered: «Registrato il 29/10/2026 · codice TXX24T123456000AA»
// found: «Trovata la ricevuta r.pdf: codice TXX24T123456000AA, registrato il 29/10/2026.» + button «Salva nel contratto»
// clicking it disables the button, calls save, on ok → toast «Registrazione salvata.» and reload; on fail → toast text, button back
// neither: «Registrazione: non ancora trovata. Metti la ricevuta dell'Agenzia delle Entrate nella cartella dell'anno.»
// noRentFolder: «Scegli la cartella degli affitti per cercare la ricevuta.»
// no lines (no contract in the period) → no box
```

- [ ] **Step 2: eseguirli e vederli fallire**
- [ ] **Step 3: scrivere il codice.** La lettura delle ricevute non ritarda l'elenco: l'elenco si disegna subito e il riquadro arriva dopo (stessa sequenza `mine === tenantsTurn`). Nel browser (`io === undefined`) i dati inventati mostrano una riga «trovata» e una «registrata»; «Salva» dice il messaggio dei dati fissi. R500 in `docs/progress.md`: le scelte di user1, i Ruling del piano (riconoscimento nel core dal testo del comando `text` invece che in Python; niente OCR; la prima ricevuta per ordine di percorso), e il comportamento di `_archivio`.
- [ ] **Step 4: test passano; `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo**
- [ ] **Step 5: commit** — `feat(desktop): registration box on the tenants tab (plan 77)`
