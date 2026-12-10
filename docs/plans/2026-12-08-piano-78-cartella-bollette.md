# Piano 78: bollette, Excel e `Da_smistare` nella cartella bollette dei proprietari

> **Superato dal piano 94 (R521, risposta B di user1 del 10 dicembre 2026):** Robin non legge e non scrive più nelle cartelle dei proprietari; i campi `billsFolder` e `rentFolder` restano nei dati vecchi ma non si usano. Le bollette si importano da un'altra cartella scelta ogni volta («Importa da un'altra cartella»), con una copia in `Da_smistare`.


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** con una «Cartella delle bollette» scelta una volta per appartamento (scheda Bollette), Robin archivia i PDF delle bollette nella cartella dell'annualità dei proprietari (e in quella del tipo, se c'è già), legge `Da_smistare` dentro quella cartella oltre alla vecchia, e scrive l'Excel del conguaglio nella cartella dell'annualità.

**Architecture:** il core resta puro: due funzioni di scelta (`yearFolderFor`, `typeFolderFor`) sui nomi delle sottocartelle, una che dà data e tipo di archiviazione di una lettura (`billFilingDate`), e `importBill` che riceve dal desktop la cartella base, la cartella relativa e la `Da_smistare` di provenienza (`filing`) e le scrive nella bolletta (`Bill.folder`, `Bill.inbox`; gli avvisi TARI restano come oggi, R332). Il desktop elenca le cartelle, chiama le funzioni pure, crea `Da_smistare`, sposta i PDF (`moveFile` crea già le cartelle che mancano). Senza cartella delle bollette tutto resta come oggi; `pnpm excel` e la riga di comando non cambiano.

**Tech Stack:** TypeScript strict (core, desktop, vitest, jsdom). Nessun cambio a Python o Rust.

**Spec:** `docs/superpowers/specs/2026-12-08-cartella-bollette-design.md` (approvato da user1, 8 dicembre 2026, con la sezione «Dettagli decisi»). Ruling R501 in `docs/progress.md`.

## Global Constraints

- `packages/core` puro: niente `node:*`, niente disco, niente orologio né `id` generati dentro; nessuna regola di calcolo nuova (solo percorsi).
- Nessuna nuova dipendenza.
- `DATA_FORMAT` da 10 a 11 (campi nuovi `Bill.folder`, `Bill.inbox`, `ModuleTemplate.billsFolder`), solo aggiunte, nessuna migrazione.
- Robin non crea mai cartelle del tipo; crea solo la cartella dell'anno (nome `AAAA-AAAA`) e `Da_smistare`. Non cancella mai nulla (una cartella vuota resta, come R494). Mai un PDF sopra un file che c'è.
- Le bollette già registrate restano dove sono; senza `folder`/`inbox` valgono i percorsi di oggi.
- Percorsi relativi alla cartella del gruppo, NFC; mai un percorso nel riassunto del registro, nei log o nei messaggi d'errore (a schermo nei messaggi di riuscita sì, come oggi).
- Esempi e fixture solo inventati: `Esempio/03.Bollette`, `01.2026-2027`, `02.Elettricità`, `99.Old`; nessuna via, nessun nome reale.
- Testi dell'interfaccia in italiano, nomi nel codice in inglese.
- Metodo del progetto: test che falliscono, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), `git add` prima di `pnpm data:check`, commit per task.

## Review Focus

- La cartella delle bollette scelta non c'è più sul disco (rinominata o tolta): Robin non ricrea il percorso (niente `makeFolder` sotto una cartella che manca), archivia come oggi e la scheda Bollette chiede di sceglierne un'altra. Test nel Task 4 e nel Task 5.
- Due cartelle candidate, una delle quali si chiama esattamente `AAAA-AAAA`: il PDF va in quella (è il nome che Robin creerebbe), mai nell'altra. Test nel Task 1.
- Un prefisso `NN.` che sembra un anno (`25.Bollette 25-26`) o una data nel nome (`Foto 2025-11-03`): il primo è candidato per 2025-2026, il secondo mai. Test nel Task 1.
- Lo stesso PDF in tutte e due le `Da_smistare`: una sola bolletta, l'altra copia resta dov'è. Test nel Task 5.
- Un file con lo stesso nome già nella cartella dell'anno: la bolletta è registrata, il PDF resta in `Da_smistare` («not-moved»), niente sovrascritto. Test nel Task 5.

---

### Task 1: scelta delle cartelle, funzioni pure (core)

**Files:**
- Create: `packages/core/src/bills-folder.ts` (esportato da `packages/core/src/index.ts`)
- Test: `packages/core/test/bills-folder.test.ts`

**Interfaces:**
- Produces:
  - `annualitaFolder(date: ISODate, start: AnnualitaStart): string` — `AAAA-AAAA` dell'annualità della data, da `annualitaOf` (non da `leaseYearFolder`, che usa il giorno 1 del mese).
  - `yearFolderFor(names: readonly string[], annualita: string): string` — `annualita` è `AAAA-AAAA`; restituisce il nome della sola candidata, altrimenti `annualita` (la cartella da creare).
  - `typeFolderFor(names: readonly string[], category: string): string | undefined` — la sola sottocartella del tipo, altrimenti `undefined`.
  - `billFilingDate(result: ExtractionResult, corrections?: BillCorrections): { date: ISODate; category: string } | undefined` — la data che oggi apre il nome del file: bolletta `issueDate ?? periodEnd`; un avviso TARI (`kind: 'tari'`) dà `undefined` (il suo PDF resta in `Da_smistare`, R332); con `corrections` si legge `correctedReading(result, corrections)`; `undefined` se la data o il tipo mancano.

- [ ] **Step 1: test che falliscono**

```ts
const Y = '2025-2026';
expect(yearFolderFor(['01.2025-2026', '99.Old'], Y)).toBe('01.2025-2026');
expect(yearFolderFor(['2025 - 2026'], Y)).toBe('2025 - 2026');
expect(yearFolderFor(['03.Bollette 25-26', 'Bollette vecchie'], Y)).toBe('03.Bollette 25-26');
expect(yearFolderFor(['04_2025_2026'], Y)).toBe('04_2025_2026');
expect(yearFolderFor(['2024 - 2027'], Y)).toBe('2024 - 2027'); // a range that covers it
expect(yearFolderFor(['24-27'], Y)).toBe('24-27');
expect(yearFolderFor(['02.2025-26'], Y)).toBe('02.2025-26');
expect(yearFolderFor(['25.Bollette 25-26'], Y)).toBe('25.Bollette 25-26');
expect(yearFolderFor(['2025', '01.2025', '99.Old', 'Bollette vecchie'], Y)).toBe(Y);
expect(yearFolderFor(['Foto 2025-11-03'], Y)).toBe(Y); // a date is not a range
expect(yearFolderFor(['01.2024-2025', '02.2026-2027'], Y)).toBe(Y);
expect(yearFolderFor(['01.2025-2026', '2024 - 2027'], Y)).toBe(Y); // two: create
expect(yearFolderFor(['2025-2026', '03.Bollette 25-26'], Y)).toBe('2025-2026'); // two, one is Y
expect(yearFolderFor(['04_2025_2026', '05_2026_2027'], Y)).toBe('04_2025_2026'); // `05_2026` is no range
expect(yearFolderFor([], Y)).toBe(Y);

expect(typeFolderFor(['01.Elettricità', '02.Gas', '99.Old'], 'elettricita')).toBe('01.Elettricità');
expect(typeFolderFor(['01.ELETTRICITA'], 'elettricita')).toBe('01.ELETTRICITA');
expect(typeFolderFor(['03. Luce'], 'elettricita')).toBe('03. Luce');
expect(typeFolderFor(['02. Gas', '03. Enel'], 'elettricita')).toBeUndefined(); // a supplier
expect(typeFolderFor(['02. Gas'], 'gas')).toBe('02. Gas');
expect(typeFolderFor(['06.Fibra'], 'internet')).toBe('06.Fibra');
expect(typeFolderFor(['05.Servizio idrico'], 'acqua')).toBe('05.Servizio idrico');
expect(typeFolderFor(['04.Tari'], 'tari')).toBe('04.Tari');
expect(typeFolderFor(['Rifiuti'], 'tari')).toBe('Rifiuti');
expect(typeFolderFor(['Riservato_proprietari'], 'tari')).toBeUndefined(); // «tari» inside a word
expect(typeFolderFor(['Luce', 'Energia'], 'elettricita')).toBeUndefined(); // two
expect(typeFolderFor(['Altro'], 'altro')).toBeUndefined();
expect(typeFolderFor(['02.Gas'], 'condominio')).toBeUndefined();

expect(annualitaFolder('2026-09-30', { month: 10, day: 1 })).toBe('2025-2026');
expect(annualitaFolder('2026-10-01', { month: 10, day: 1 })).toBe('2026-2027');
expect(annualitaFolder('2026-10-10', { month: 10, day: 15 })).toBe('2025-2026');

// billFilingDate, on readings built as in proposal.test.ts
// bill with issueDate 2026-11-05 → { date: '2026-11-05', category: 'elettricita' }
// bill without issueDate, periodEnd 2026-10-31 → { date: '2026-10-31', … }
// a TARI notice → undefined
// corrections { issueDate: '2026-09-20' } → date '2026-09-20'
// bill without category, or without periodEnd and issueDate → undefined
```

- [ ] **Step 2: eseguirli e vederli fallire** — `pnpm vitest run packages/core/test/bills-folder.test.ts`

- [ ] **Step 3: scrivere il codice.** Anni: le coppie si cercano in ogni posizione (anche sovrapposte, per `04_2025_2026`): `AAAA-AAAA`, `AAAA-AA` o `AA-AA`, mai due cifre seguite da quattro (`05_2026` non è un intervallo); un numero di due cifre vale `2000 + n`; una coppia è candidata se `a < b`, `a <= Y1` e `b >= Y2`:

```ts
const PAIR = /(?<!\d)(?=(\d{4})\s*[-_]\s*(\d{4}|\d{2})(?!\d)|(\d{2})\s*[-_]\s*(\d{2})(?!\d))/g;
```

Se più di una cartella è candidata, il risultato è `annualita` (che coincide con una cartella esistente quando una si chiama così). Tipo: nome piegato (NFD, senza segni diacritici, minuscolo); una parola conta solo all'inizio di una parola (`(?<!\p{L})parola`, flag `u`). Parole: `elettricita` → `elettric`, `luce`, `energia`; `gas` → `gas`; `internet` → `internet`, `fibra`; `acqua` → `acqua`, `idric`; `tari` → `rifiuti`, `tari`; altre categorie nessuna.

- [ ] **Step 4: eseguire i test, passano**

- [ ] **Step 5: commit** — `feat(core): pick the owners' year and type folders by name (plan 78)`

---

### Task 2: dati nuovi e scelta della cartella (core)

**Files:**
- Modify: `packages/core/src/model.ts` (`BillSchema`, `ModuleTemplateSchema`), `packages/core/src/version.ts` (`DATA_FORMAT = 11` e riga di commento), `packages/core/src/module-store.ts` (`saveBillsFolder`; `saveRentFolder` e `saveModuleTemplate` tengono gli altri campi), `docs/schemas/*` (con `pnpm schemas:export`)
- Test: `packages/core/test/module-store.test.ts`, `packages/core/test/data-format.test.ts` (impronta 11, presa dall'esecuzione che fallisce; le vecchie restano)

**Interfaces:**
- Produces:
  - `Bill.folder?: string`, `Bill.inbox?: string` (`NonEmptyString.optional()`): `folder` è la cartella base dalla cartella del gruppo, `filePath` è relativo a lei; `inbox` è la cartella `Da_smistare` di provenienza.
  - `ModuleTemplate.billsFolder?: string` (`NonEmptyString.optional()`, descrizione del record aggiornata).
  - `saveBillsFolder(store: Store, input: { apartmentId: string; path: string }, profileId: string, clock: () => string, newId: () => string): Promise<FolderWriteResult>` — operazione `module.template`, riassunto `Cartella delle bollette scelta.`, stesse regole di `saveRentFolder` (percorso sicuro, non `_…` né `.…`, appartamento vivo).

- [ ] **Step 1: test che falliscono**

```ts
expect(await saveBillsFolder(store, { apartmentId: 'apt-1', path: 'Esempio/03.Bollette' }, ...who)).toMatchObject({ status: 'saved' });
expect(await saveBillsFolder(store, { apartmentId: 'apt-1', path: 'Esempio/03.Bollette' }, ...who)).toEqual({ status: 'unchanged' });
for (const path of ['_app/x', '.nascosta', '../fuori']) {
  expect(await saveBillsFolder(store, { apartmentId: 'apt-1', path }, ...who)).toEqual({ status: 'refused', reason: 'bad-path' });
}
// rent folder and a template saved after it: billsFolder still there, and the other way round
await saveRentFolder(store, { apartmentId: 'apt-1', path: 'Esempio/04.Affitti' }, ...who);
await saveModuleTemplate(store, { apartmentId: 'apt-1', kind: 'subentro', path: 'Modelli/b.docx' }, ...who);
expect(record).toMatchObject({ billsFolder: 'Esempio/03.Bollette', rentFolder: 'Esempio/04.Affitti', templates: { subentro: 'Modelli/b.docx' } });
// the journal summary is «Cartella delle bollette scelta.» and holds no path
expect(BillSchema.safeParse({ ...bill, folder: 'Esempio/03.Bollette', inbox: 'Esempio/03.Bollette/Da_smistare' }).success).toBe(true);
expect(BillSchema.safeParse({ ...bill, folder: '' }).success).toBe(false);
```

- [ ] **Step 2: eseguirli e vederli fallire** — `pnpm vitest run packages/core/test/module-store.test.ts packages/core/test/data-format.test.ts`

- [ ] **Step 3: scrivere il codice.** `saveRentFolder` e `saveBillsFolder` chiamano una funzione privata comune con il nome del campo (`'rentFolder' | 'billsFolder'`) e il riassunto; il record nuovo è il record vivo con il solo campo cambiato. `saveModuleTemplate` copia `rentFolder` **e** `billsFolder` del record vivo. `DATA_FORMAT = 11`, commento `// 11: plan 78 (choices of user1, 8 Dec 2026): folder and inbox of a bill, billsFolder of a moduleTemplate.`; `pnpm schemas:export`; nuova impronta 11 in `FINGERPRINTS` con lo stesso commento.

- [ ] **Step 4: test passano; `pnpm typecheck`**

- [ ] **Step 5: commit** — `feat(core): bills folder of an apartment, folder and inbox of a bill, data format 11 (plan 78)`

---

### Task 3: archiviare e riportare indietro con `folder` e `inbox` (core)

**Files:**
- Modify: `packages/core/src/bill-import.ts` (`billFileMove`, `ImportBillInput.filing`, `importBill`), `packages/core/src/commands/bills.ts` (`undoBillCommand` passa i campi a `billFileMove`), `packages/core/src/excel.ts` (`excelFileName`)
- Test: `packages/core/test/bill-import.test.ts`, `packages/core/test/commands.test.ts`, `packages/core/test/excel.test.ts`

**Interfaces:**
- Consumes: i campi del Task 2.
- Produces:
  - `interface BillFiling { folder: string; dir: string; inbox: string }` (esportato) — `dir` relativo a `folder` (`01.2026-2027/02.Elettricità`).
  - `ImportBillInput.filing?: BillFiling` — con `filing`, la bolletta ha `folder`, `inbox` e `filePath = \`${dir}/${nome di oggi}\``. Con un avviso TARI `filing` è un errore del chiamante (`RangeError`): le rate restano come oggi. Senza `filing` nulla cambia. Un `filing` con un percorso non sicuro (`assertSafeRelPath` su `${folder}/${dir}` e su `inbox`) è un errore del chiamante: `RangeError`.
  - `billFileMove(apartment: Pick<Apartment, 'name'>, filePath: string, originalName?: string, place?: { folder?: string; inbox?: string }): { filed: string; inbox: string }` — `filed = \`${place.folder ?? <Appartamento>}/${filePath}\``, `inbox = \`${place.inbox ?? \`${<Appartamento>}/Da_smistare\`}/${nome}\``. Quarto argomento facoltativo: `scripts/estratti.mjs` e `scripts/ciclo-completo.test.mjs` non cambiano.
  - `excelFileName(apartment: Pick<Apartment, 'name'>, period: { label: string }): string` — `Conguaglio_<Appartamento>_<periodo>.xlsx`; `excelFilePath` lo usa e non cambia risultato.

- [ ] **Step 1: test che falliscono**

```ts
expect(billFileMove({ name: 'Casa Nord' }, '01.2026-2027/2026-11-05_Gas_X.pdf', 'scan.pdf', { folder: 'Esempio/03.Bollette', inbox: 'Esempio/03.Bollette/Da_smistare' }))
  .toEqual({ filed: 'Esempio/03.Bollette/01.2026-2027/2026-11-05_Gas_X.pdf', inbox: 'Esempio/03.Bollette/Da_smistare/scan.pdf' });
expect(billFileMove({ name: 'Casa Nord' }, 'x/2026-11-05_Gas_X.pdf', undefined, { folder: 'Esempio/03.Bollette' }).inbox)
  .toBe(`${apartmentFolder('Casa Nord')}/Da_smistare/2026-11-05_Gas_X.pdf`); // read from Robin's old inbox
// importBill with filing { folder: 'Esempio/03.Bollette', dir: '01.2026-2027/02.Elettricità', inbox: 'Casa_Nord/Da_smistare' }
//   → bill.filePath '01.2026-2027/02.Elettricità/2026-11-05_Elettricita_Elettra-Energia_20261001-20261031.pdf', folder and inbox stored
// importBill without filing → bill without folder and inbox, filePath 'Bollette/Elettricita/2026/…' as before
// a TARI notice with filing → RangeError, nothing written
// filing with dir '../x' → RangeError, nothing written
// undoBillCommand on a bill with folder and inbox → move { from: '<folder>/<filePath>', to: '<inbox>/<originalName>' }
expect(excelFileName({ name: 'Nord' }, { label: '2025-26' })).toBe('Conguaglio_Nord_2025-26.xlsx');
```

- [ ] **Step 2: eseguirli e vederli fallire** — `pnpm vitest run packages/core/test/bill-import.test.ts packages/core/test/commands.test.ts packages/core/test/excel.test.ts`

- [ ] **Step 3: scrivere il codice.** In `importBill` il nome resta quello di `suggestedFilePath` (l'ultima parte del percorso); con `filing` si sostituisce solo la cartella. Il controllo di `filing` avviene prima di ogni scrittura. `undoBillCommand` chiama `billFileMove(apartment, filed.filePath, filed.originalName, filed)`; `importBillCommand` resta com'è (la riga di comando non passa `filing`).

- [ ] **Step 4: test passano; `pnpm test` da solo** (anche `scripts/ciclo-completo.test.mjs`)

- [ ] **Step 5: commit** — `feat(core): a bill remembers its folder and the Da_smistare it came from (plan 78)`

---

### Task 4: «Cartella delle bollette» nella scheda Bollette (desktop)

**Files:**
- Create: `apps/desktop/src/bills-folder-data.ts`
- Modify: `apps/desktop/src/tenant-folder-data.ts` (`folderChoices`, scelta comune usata da `chooseRentFolder`), `apps/desktop/src/rent-folder.ts` (`folderField` con i testi, `billsFolderField`), `apps/desktop/src/bills.ts` (`renderBills` con il riquadro), `apps/desktop/src/shell-demo.ts` (`rentActions` diventa `folderActions(kind, …)`; `showBills` legge la cartella)
- Test: `apps/desktop/test/bills-folder-data.test.ts`, `apps/desktop/test/bills.test.ts`; `apps/desktop/test/tenant-folder.test.ts` e `folder-files.test.ts` passano senza cambiare

**Interfaces:**
- Consumes: `saveBillsFolder`, `ModuleTemplate.billsFolder` (Task 2).
- Produces:
  - `folderChoices(store: SettlementIo['store'], test: RegExp): Promise<string[]>` — l'attuale corpo di `rentFolderChoices` (cima e un livello sotto, niente `_…` e `.…`); `rentFolderChoices(store)` la chiama con `/affitt|contratt/i`.
  - `billsFolderChoices(store): Promise<string[]>` — con `/bollett/i`.
  - `chooseBillsFolder(io: SettlementIo, apartmentId: string, path: string): Promise<ActionOutcome>` — riuscita `Cartella delle bollette: ${path}.`; stessi testi di rifiuto di `chooseRentFolder` (cartella che non c'è, percorso non usabile, scrittura bloccata).
  - `type FolderStore = Store & Pick<TauriStore, 'listFolders'>` (in `bills-folder-data.ts`: lo soddisfano sia `SettlementIo['store']` sia `InboxStore`; tutte le funzioni di questo file lo prendono, più `makeFolder`/`newFileProblem` dove servono).
  - `billsFolderOf(store: FolderStore, apartmentId: string): Promise<{ path: string; there: boolean } | undefined>` — `there` falso se la cartella non è più sul disco (lettura del genitore con `listFolders`; un errore di lettura vale `false`).
  - `RentFolderActions` riceve `missing?: true`; `folderField(actions: RentFolderActions, texts: FolderTexts): HTMLElement` con `interface FolderTexts { label: string; help: string; none: string }`; `rentFolderField(a) = folderField(a, RENT_TEXTS)` (testi di oggi), `billsFolderField(a) = folderField(a, BILLS_TEXTS)`.
  - `renderBills(outlet: HTMLElement, state: BillsState, folder?: RentFolderActions): void` — il riquadro è il primo figlio in ogni stato tranne `loading`.

`BILLS_TEXTS`: label `Cartella delle bollette`; help `Robin mette lì le bollette nella cartella dell’annualità (e in quella del tipo, se c’è già), l’Excel del conguaglio e la cartella Da_smistare. Le cartelle che hai già si usano così come sono.`; none `Nessuna cartella con «Bollette» nel nome`. Con `missing`: si vede la scelta, preceduta da `La cartella scelta, <code>…</code>, non c’è più: scegline un’altra.`

- [ ] **Step 1: test che falliscono**

```ts
// folders: 'Esempio/03.Bollette', '03.Bollette', '_app', '.x', 'Esempio/a/Bollette 2020' (third level)
expect(await billsFolderChoices(store)).toEqual(['03.Bollette', 'Esempio/03.Bollette']);
expect(await chooseBillsFolder(io, 'apt-1', 'Esempio/03.Bollette')).toEqual({ ok: true, text: 'Cartella delle bollette: Esempio/03.Bollette.' });
expect(await chooseBillsFolder(io, 'apt-1', 'Esempio/Manca')).toEqual({ ok: false, text: 'Questa cartella non c’è: scegline una che esiste nel gruppo.' });
expect(await billsFolderOf(store, 'apt-1')).toEqual({ path: 'Esempio/03.Bollette', there: true });
// folder removed from the memory fs → { path, there: false }; none chosen → undefined
// renderBills(outlet, { kind: 'no-period' }, actions): label «Cartella delle bollette», then the no-period note
// renderBills(outlet, ready, { ...actions, current: 'Esempio/03.Bollette' }): «Cartella delle bollette: Esempio/03.Bollette. Cambia»
// renderBills(outlet, ready, { ...actions, current: 'X', missing: true }): the chooser and «non c’è più»
// renderBills(outlet, ready) without folder: no field, as today
```

- [ ] **Step 2: eseguirli e vederli fallire**
- [ ] **Step 3: scrivere il codice.** La scelta comune (`chooseFolder(io, path, save, savedText)`) tiene il controllo d'esistenza e i testi di `chooseRentFolder`. In `shell-demo.ts`, `showBills` legge `billsFolderOf` insieme a `bills(...)` e passa `folderActions('bills', apartmentId, found?.path, …)` con `missing` quando `there` è falso; ricarica con `showBills(outlet, apartmentId)`. Nel browser senza cartella di prova (`settlementIo` assente) nessun riquadro, come per gli affitti.
- [ ] **Step 4: test passano**
- [ ] **Step 5: commit** — `feat(desktop): choose the bills folder on the Bollette tab (plan 78)`

---

### Task 5: lettura di `Da_smistare`, conferma e annullamento con la cartella delle bollette (desktop)

**Files:**
- Modify: `apps/desktop/src/bills-folder-data.ts` (`inboxFolders`, `billFiling`), `apps/desktop/src/inbox.ts`, `apps/desktop/src/review-data.ts`, `apps/desktop/src/notifications.ts`
- Test: `apps/desktop/test/inbox.test.ts`, `apps/desktop/test/bills-folder-data.test.ts`

**Interfaces:**
- Consumes: `yearFolderFor`, `typeFolderFor`, `annualitaFolder`, `billFilingDate` (Task 1); `BillFiling`, `ImportBillInput.filing`, `billFileMove` con `place` (Task 3); `billsFolderOf` (Task 4).
- Produces:
  - `inboxFolders(store: InboxStore, apartment: Pick<Apartment, 'id' | 'name'>): Promise<string[]>` — `[\`${billsFolder}/Da_smistare\`]` se la cartella delle bollette c'è sul disco, poi sempre `\`${apartmentFolder(name)}/Da_smistare\``. Non scrive.
  - `billFiling(store: InboxStore, apartment: Pick<Apartment, 'id' | 'annualitaStart'>, inbox: string, reading: ExtractionResult, corrections?: BillCorrections): Promise<BillFiling | undefined>` — `undefined` senza cartella delle bollette sul disco o senza `billFilingDate`; altrimenti `year = yearFolderFor(listFolders(billsFolder), annualitaFolder(date, start))`, `type = typeFolderFor(listFolders(\`${billsFolder}/${year}\`), category)`, `dir = type === undefined ? year : \`${year}/${type}\``.
  - `InboxStore` aggiunge `'listFolders' | 'makeFolder'`.

- [ ] **Step 1: test che falliscono** (appartamento con `annualitaStart: { month: 10, day: 1 }`, cartella delle bollette `Esempio/03.Bollette` scelta, bolletta luce emessa il 2026-11-05)

```ts
// 03.Bollette/01.2026-2027/02.Elettricità exists → PDF at Esempio/03.Bollette/01.2026-2027/02.Elettricità/2026-11-05_Elettricita_….pdf;
//   bill { folder: 'Esempio/03.Bollette', filePath: '01.2026-2027/02.Elettricità/2026-11-05_…pdf', inbox: `${FOLDER}/Da_smistare` }
// no year folder → PDF at Esempio/03.Bollette/2026-2027/<name> (folder made by the move), no type folder made
// the reading makes Esempio/03.Bollette/Da_smistare; a PDF put there is read too, its bill has inbox 'Esempio/03.Bollette/Da_smistare'
// `x_archivio.pdf` in the new Da_smistare is not read
// the same PDF in both Da_smistare → one bill registered; the other copy stays where it is
// a file with the same name already in the year folder → bill registered, PDF stays, skipped 'not-moved'
// bills folder removed from the disk → nothing made under it, bill filed at `${FOLDER}/Bollette/Elettricita/2026/…` as today
// no bills folder → every existing test passes unchanged
// undoAutomatic on a bill read from the new Da_smistare → PDF back to Esempio/03.Bollette/Da_smistare/<originalName>
// loadReviewDocs finds a waiting PDF in the new Da_smistare; confirmDoc with corrections { issueDate: '2026-09-20' }
//   → PDF at Esempio/03.Bollette/2025-2026/…, bill.inbox the folder the PDF was in
expect(await inboxFolders(store, apartment)).toEqual(['Esempio/03.Bollette/Da_smistare', `${FOLDER}/Da_smistare`]);
```

- [ ] **Step 2: eseguirli e vederli fallire** — `pnpm vitest run apps/desktop/test/inbox.test.ts apps/desktop/test/bills-folder-data.test.ts`
- [ ] **Step 3: scrivere il codice.** `readAll`: per ogni appartamento, se la cartella delle bollette c'è, `store.makeFolder(\`${billsFolder}/Da_smistare\`)` (con `bad-default-folder` quella `Da_smistare` si salta); poi per ogni cartella di `inboxFolders` il ciclo di oggi, con `filing: await billFiling(store, apartment, inbox, result)` passato a `importBill` e lo spostamento con `billFileMove(apartment, bill.filePath, bill.originalName, bill)`. Gli errori di lettura delle cartelle salgono come oggi (`isFileAccessError` → `refused`). `loadReviewDocs` scorre `inboxFolders` di ogni appartamento; `confirmDoc` calcola `billFiling` per `input.apartmentId`, con la cartella di `doc.path` come `inbox` e le correzioni quando non è un avviso TARI. `undoAutomatic` passa `bill` come quarto argomento. Un avviso TARI non riceve `filing` (`billFilingDate` dà `undefined`) e resta in `Da_smistare` come oggi (R332); se arriva dalla `Da_smistare` nuova, resta lì.
- [ ] **Step 4: test passano**
- [ ] **Step 5: commit** — `feat(desktop): file bills in the owners' bills folder and read its Da_smistare (plan 78)`

---

### Task 6: l'Excel del conguaglio nella cartella dell'anno (desktop)

**Files:**
- Modify: `apps/desktop/src/bills-folder-data.ts` (`excelPlace`), `apps/desktop/src/excel-data.ts`, `apps/desktop/src/documents.ts` (`writeConguaglioExcel` accetta `path`), `apps/desktop/src/settlement-data.ts` (`saveMessage`), `apps/desktop/src/shell-demo.ts` (argomenti di `writeExcel` e `saveMessage`)
- Test: `apps/desktop/test/excel.test.ts`, `apps/desktop/test/settlement-data.test.ts`, `apps/desktop/test/bills-folder-data.test.ts`

**Interfaces:**
- Consumes: `excelFileName` (Task 3), `yearFolderFor`, `annualitaFolder` (Task 1), `billsFolderOf` (Task 4).
- Produces:
  - `excelPlace(store, apartment: Pick<Apartment, 'id' | 'name' | 'annualitaStart'>, period: { label: string; from: YearMonth }): Promise<{ path: string; exists: boolean; target: string }>` — senza cartella delle bollette sul disco: `path = target = excelFilePath(...)` come oggi. Con la cartella: `target = \`${billsFolder}/${yearFolderFor(listFolders(billsFolder), annualitaFolder(\`${from}-01\`, start))}/${excelFileName(...)}\``; `path` è `target` se lì c'è, altrimenti il vecchio percorso se lì c'è, altrimenti `target`. Non crea nulla.
  - `ExcelFile.target?: string` (solo per l'Excel degli inquilini); `writeExcel(io, input & { path?: string })`; `writeConguaglioExcel(store, args & { path?: string })` scrive in `args.path` invece di `prepared.path` quando `owners !== true`.
  - `saveMessage(io, input: { apartmentId: string; period: { label: string; from: YearMonth }; today: ISODate; text: string })` — il messaggio va nella cartella di `excelPlace(...).path`, tolto un `/Excel` finale (il posto vecchio: la cartella del periodo, come oggi): `<cartella>/Messaggio_conguaglio_<Appartamento>_<periodo>_<oggi>.txt`. Il controllo è sul solo nome del file: `/^Conguaglio_(.+)\.xlsx$/`.

- [ ] **Step 1: test che falliscono**

```ts
// bills folder with 01.2025-2026: loadExcelPage → tenants file { path: 'Esempio/03.Bollette/01.2025-2026/Conguaglio_X_2025-26.xlsx', exists: false, target: same }
// an Excel already at the old `X/2025-26/Excel/Conguaglio_X_2025-26.xlsx` only → { path: old, exists: true, target: new }
// owners' file unchanged: 'Riservato_proprietari/Excel/X/2025-26/Proprietari_X_2025-26.xlsx'
// writeExcel with path target → file written there, year folder `2025-2026` made when none existed
// no bills folder → paths as today (existing tests pass)
// saveMessage → 'Esempio/03.Bollette/01.2025-2026/Messaggio_conguaglio_X_2025-26_2026-12-08.txt'; without bills folder, or with it but the Excel only at the old place → 'X/2025-26/Messaggio_conguaglio_X_2025-26_2026-12-08.txt' as today
```

- [ ] **Step 2: eseguirli e vederli fallire**
- [ ] **Step 3: scrivere il codice.** `loadExcelPage` prende `from` da `data.periods.find((p) => p.label === label)`; un periodo che non c'è tiene il percorso di oggi. In `shell-demo.ts` «Scrivi» passa `files.find((f) => !f.owners)?.target` solo per l'Excel degli inquilini; `saveMessage` riceve `apartmentId` e `{ label: view.label, from: view.from }`. `pnpm excel` (`scripts/excel.mjs`) non cambia.
- [ ] **Step 4: test passano**
- [ ] **Step 5: commit** — `feat(desktop): the settlement Excel goes into the owners' year folder (plan 78)`

---

### Task 7: cartella di prova, R501 e prova completa

**Files:**
- Modify: `apps/desktop/src/trial-folder.ts`, `docs/progress.md` (R501)
- Test: `apps/desktop/test/trial-folder.test.ts`

**Interfaces:**
- Consumes: tutto quanto sopra.

- [ ] **Step 1: test che fallisce** — nella cartella di prova l'appartamento con i PDF di `Da_smistare` ha `billsFolder: 'Esempio [user1]/03.Bollette'`; ci sono `Esempio [user1]/03.Bollette/01.2026-2027/02.Elettricità` e `Esempio [user1]/03.Bollette/99.Old`; dopo `readInbox` la bolletta luce inventata (2026-11-05) è in `Esempio [user1]/03.Bollette/01.2026-2027/02.Elettricità/` e `Esempio [user1]/03.Bollette/Da_smistare` esiste.
- [ ] **Step 2: eseguirlo e vederlo fallire**
- [ ] **Step 3: scrivere il codice.** `trial-folder.ts` crea le due cartelle con `store.makeFolder` e il record `moduleTemplate` con `put` (accanto alla cartella degli affitti, `templates: {}`); i PDF restano nella vecchia `Da_smistare` (così la prova mostra la lettura delle due). R501 in `docs/progress.md`, dopo R500: le scelte di user1 dell'8 dicembre (le quattro del disegno), le regole di anno e tipo con le parole, e i Ruling del piano: la data è quella che oggi apre il nome del file (emissione, altrimenti fine del periodo); un intervallo di due cifre (`24-27`) vale come uno di quattro; la parola del tipo conta solo all'inizio di una parola (`Riservato_proprietari` non è TARI); con più candidate, se una si chiama `AAAA-AAAA` il PDF va lì; una cartella delle bollette che non c'è più vale come non scelta (niente ricreato) e la scheda chiede di sceglierne un'altra; gli avvisi TARI restano fuori (il loro PDF non si sposta, R332: il disegno diceva «lo stesso per gli avvisi TARI», ma senza spostamento `folder` e `inbox` non servirebbero; costo se sbagliato: aggiungerli quando i PDF TARI si sposteranno); il messaggio del conguaglio va accanto all'Excel trovato; la riga di comando (`bolletta`, `annulla-bolletta`, `pnpm excel`) archivia come prima ma riporta indietro anche le bollette archiviate dall'app.
- [ ] **Step 4: `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`, `REQUIRE_PYTHON=1`), `git add` e `pnpm data:check`; prova a mano con `?prova`: scheda Bollette (cambia la cartella, «Annulla»), Notifiche (annulla la bolletta luce: torna nella vecchia `Da_smistare`), Da rivedere (conferma la bolletta gas: va in `01.2026-2027/`, nessuna cartella `Gas` creata)**
- [ ] **Step 5: commit** — `feat(desktop): bills folder in the trial folder, R501 (plan 78)`
