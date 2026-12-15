# Piano 104: cartelle dei gruppi (cambiare, aggiungere, passare da una all'altra)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (metodo già scelto, senza pause). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** questo computer ricorda più cartelle di gruppo e ne apre una alla volta (scelta A di user1, 15 dicembre 2026): passare da un gruppo all'altro, aggiungere una cartella, cambiare la posizione di una cartella spostata (solo lo stesso gruppo), togliere una cartella dall'elenco.

**Spec:** `docs/superpowers/specs/2026-12-15-cartelle-dei-gruppi-design.md` (con la sezione «Casi decisi dopo la lettura del costruttore», casi 1–6). Le scelte di questo piano non dette dal disegno sono segnate «(proposta)» e vanno in R541.

**Architecture:** l'elenco `groups` sta solo in `machine-settings.json`; `folder` e `userId` restano il gruppo aperto, così il resto dell'app e un Robin vecchio non cambiano. Un modulo nuovo `apps/desktop/src/group-folders.ts` tiene le regole dell'elenco (funzioni pure sulle impostazioni) e il controllo di una cartella scelta (lettura di `_app/workspace.json` con `findWorkspace` del core). L'elenco si aggiorna in un punto solo, il `ready` di `renderFirstRun`; cambiare gruppo salva le impostazioni e ricarica la finestra, che riparte dal primo avvio (`bootView` → `first-run`, che controlla la cartella salvata).

**Tech Stack:** TypeScript strict, zod, vitest con happy-dom. Nessun Rust, schema dei dati o dipendenza nuova.

**Che cosa c'è oggi (lettura del codice):**
- `machine-settings.ts`: `MachineSettingsSchema` è un `looseObject`; `loadMachineSettings` dà `{}` se **un** campo non va, quindi un `groups` scritto male farebbe dimenticare `folder` e `userId` (anti-obiettivo). `updateMachineSettings` non scrive sopra un file che c'è ma non si legge (lancia).
- `first-run.ts`: `moved()` toglie `setupStep` se il percorso cambia, con `===` (il dialogo di macOS può dare NFD). `ready = once(input.onReady)` è l'unico punto da cui partono il riquadro, 01d (`showReady`) e «Chi sei?» (`showWho` → `open` → `openFolder` → `ready`). `onReady` riceve solo `{ folder, userId, store }`; il nome e il `workspaceId` si leggono con `findWorkspace(store)`. `openFolder` cerca l'utente con `settings.userId` (quello del gruppo aperto prima). `notFound(folder, title, text)` è usato con tre titoli: «Non trovo la cartella di Robin» (predefinito), «Sola lettura» e «Cartella non raggiungibile». `recovery` è un `let` che riapre la cartella salvata. `shortPath` e `TOO_BROAD` sono locali.
- `main.ts`: `mountFrame` è `once` per pagina; `#primo-avvio-altra` apre `first-run-other` (piano 85) con «Crea il gruppo» e «Indietro» verso il gruppo di prima. `boot.ts`: in una build di sviluppo dentro Tauri un indirizzo `#/…` salta il primo avvio, quindi prima di ricaricare si toglie l'indirizzo.
- `settings.ts`: `folderCard` ha solo il nome, il percorso e la riga di stato; nessun pulsante. `remover` è dichiaratamente senza conferma; `opener` apre un pannello nella pagina (uno alla volta).
- `home.ts`: un secondo «Non trovo la cartella di Robin» (`ERRORS.unreachable`), con `onOtherFolder` collegato in `shell-demo.ts` (~2828) a `#primo-avvio-altra` + `location.reload()`.
- `shell.ts`: `sidebar(input)` disegna marchio, elenco, «Guida» e riga dell'utente; con la barra a icone `.brand-text` è nascosto dal CSS (`.shell[data-sidebar='icons']`). Il selettore in alto è un `<select>` dentro `.select-pill`.
- `shell-demo.test.ts` sostituisce `tauriSettingsBackend` e `tauriFsBackend` con oggetti in memoria (`hoisted`).
- `R541` non c'è ancora in `docs/progress.md`; R540 è l'ultima voce.

**Disegno e codice non d'accordo (scelte di questo piano):**
1. La scheda mostra «tu sei …» anche per i gruppi non aperti, ma la voce del disegno non ha il nome della persona: la voce tiene anche `userName` (facoltativo), letto all'apertura come `name`. Senza, la riga non dice «tu sei».
2. Due schermate «Non trovo la cartella di Robin»: quella del primo avvio (`notFound`) prende «Cerca la cartella spostata» (solo con il titolo predefinito) e «Apri «Nome»» (con tutti e tre i titoli); quella della Home (`home.ts`) prende solo «Cerca la cartella spostata», collegato allo stesso «Cambia posizione» del gruppo aperto.
3. Il percorso si confronta in NFC (e senza maiuscole per un percorso Windows) con una funzione sola, `sameFolder`, usata anche da `moved()`, che passa in `machine-settings.ts`.
4. «Apri» dalla barra laterale che non riesce: il perché va in un messaggio (toast) e il gruppo aperto non cambia (il disegno dice «in Impostazioni»; da lì vale lo stesso testo).

## Global Constraints

Da `CLAUDE.md` (testo esatto):
- «Percorsi in NFC; nei nomi dei file generati niente `:`, caratteri vietati da Windows o nomi riservati.»
- «Nomi nel codice e commenti in inglese; interfaccia, messaggi, documenti ed Excel in italiano.»
- «Qualità: TypeScript strict, ESLint, Prettier, `tsc --noEmit`, copertura almeno 90% sulle righe di `packages/core/src`; i test passano anche con `TZ=Pacific/Auckland` e `TZ=America/Los_Angeles`.»
- «Mai dati reali nel repository, solo fixture anonimizzate (`pnpm data:check`); nessun dato personale nei log.»
- «Nel repository e nei messaggi dei commit niente persone reali (usare `user1` e `user2`), né indirizzi con civico, dati catastali o altri dati che localizzino gli immobili; i nomi semplici degli appartamenti vanno bene (`pnpm data:check` lo controlla).»

Dal disegno (Vincoli, testo esatto):
- «Interfaccia in italiano, nomi dei gruppi e delle persone, mai id. Stati con icona e legenda (regole del 27 novembre).»
- «I dati del gruppo non cambiano: `DATA_FORMAT` resta 15. Cambia solo `machine-settings.json`»; `packages/core` non cambia, si usa solo per leggere (`findWorkspace`, `liveUsers`).

Del piano:
- Dati di prova soltanto: gruppi «Gruppo A» e «Gruppo B», persone `user1` e `user2`, cartelle `/Dropbox/Gruppo`, `/Dropbox/Gruppo B`, `/Dropbox/Copia`, `/Volumes/Disco/Gruppo`. Mai i nomi d'esempio del disegno.
- Metodo del progetto per ogni task: test che falliscono, codice, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo; i file di test toccati anche con `TZ=America/Los_Angeles` e `TZ=Pacific/Auckland`; commit; revisore distinto, fino a 5 giri.
- I campi nuovi di `Ready` (settings.ts), `SettingsActions`, `ShellInput`, `HomeState` e `FirstRunInput` sono facoltativi: `demo-data.ts`, `shell-demo.ts` senza cartella e le viste scritte a mano nei test non si rompono.
- Nessun percorso di cartella nei log né nella cartella condivisa.

## Review Focus

- **`groups` scritto male o da un Robin più nuovo** (un campo mancante, un tipo sbagliato): `folder`, `userId` e il resto restano; le voci buone restano, quella sbagliata si perde (test del Task 1).
- **Lo stesso percorso in NFD e in NFC** (il dialogo di macOS): una voce sola, mai due; «Cambia posizione» sulla stessa cartella in NFD è «la stessa» (test dei Task 1 e 2).
- **Due gruppi con lo stesso nome** (una copia di prova, stesso `workspaceId`): la scheda e il selettore li distinguono con il percorso breve, mai con l'id (test dei Task 3 e 5).
- **Un Robin vecchio sull'altro computer o su questo prima dell'aggiornamento:** riscrive il file e `groups` resta (`looseObject`); se apre un'altra cartella, alla prossima apertura il Robin nuovo aggiunge quella voce e tiene le altre (test del Task 1).
- **Il file delle impostazioni che non si legge al momento di aggiornare l'elenco:** il gruppo si apre lo stesso e il file non è sovrascritto (test del Task 1).

---

### Task 1: l'elenco dei gruppi su questo computer

**Files:** modifica `apps/desktop/src/machine-settings.ts`, `apps/desktop/src/first-run.ts`; crea `apps/desktop/src/group-folders.ts`; test `apps/desktop/test/machine-settings.test.ts`, crea `apps/desktop/test/group-folders.test.ts`, modifica `apps/desktop/test/first-run.test.ts`.

**Interfaces:**
```ts
// machine-settings.ts
export const KnownGroupSchema = z.looseObject({
  folder: z.string().min(1),
  workspaceId: z.string().min(1),
  name: z.string().min(1),
  userId: z.string().min(1),
  userName: z.string().min(1).optional(),
});
export type KnownGroup = z.infer<typeof KnownGroupSchema>;
// In MachineSettingsSchema: `groups` = array of entries; an entry that does not parse is dropped
// (z.array(z.unknown()) + transform keeping the entries KnownGroupSchema accepts), never the file.
/** Same folder: NFC on both; a Windows path (drive letter or `\\`) also without case. */
export function sameFolder(a: string, b: string): boolean;
/** Moved here from first-run.ts, comparing with `sameFolder`; same behaviour otherwise. */
export function moved(settings: MachineSettings, folder: string): MachineSettings;

// group-folders.ts
/** The entry of `group.folder` (by `sameFolder`) replaced, or `group` appended; folder saved in NFC. */
export function rememberGroup(settings: MachineSettings, group: KnownGroup): MachineSettings;
/** The entry of `folder`, if listed. */
export function groupAt(settings: MachineSettings, folder: string): KnownGroup | undefined;
/**
 * The group just opened into the list: `workspaceId` and `name` from `findWorkspace(store)`,
 * `userName` from `liveUsers(store)`. Writes with `updateMachineSettings` (patch `{ groups }`).
 * Never throws: a folder or a settings file that does not read leaves the file as it is.
 */
export async function recordOpenGroup(
  backend: SettingsBackend,
  ready: { folder: string; userId: string; store: Store },
): Promise<void>;
/** Moved from first-run.ts: the last two parts of a path, «Dropbox › Gruppo». */
export function shortPath(folder: string): string;
/** `name`, or «name (shortPath)» when another entry of `all` has the same name. */
export function groupLabel(group: Pick<KnownGroup, 'folder' | 'name'>, all: readonly Pick<KnownGroup, 'folder' | 'name'>[]): string;
```
- `first-run.ts`: `const ready = once((r) => { void recordOpenGroup(input.settings, r).then(() => input.onReady(r)); })`: l'elenco si scrive prima che il riquadro legga le impostazioni (`showShellDemo`). `openFolder` cerca l'utente con `groupAt(settings, folder)?.userId ?? settings.userId` (una cartella già nell'elenco riaperta con «Scegli un'altra cartella» non richiede «Chi sei?»). `moved` e `shortPath` si importano.

- [ ] **Test (machine-settings):** `groups` con due voci si rilegge uguale; un file di prima senza `groups` si legge come oggi; `groups` con una voce senza `workspaceId` e una buona → resta la buona, `folder` e `userId` restano; `groups: 7` → nessun `groups`, `folder` resta; un campo in più in una voce (`color`) è conservato. `sameFolder('/Dropbox/Città', '/Dropbox/Citta\u0300')` vero; `sameFolder('C:\\Dropbox\\Gruppo', 'c:\\dropbox\\gruppo')` vero; `sameFolder('/Dropbox/Gruppo', '/dropbox/gruppo')` falso.
- [ ] **Test (group-folders):** `rememberGroup` su elenco vuoto aggiunge; sulla stessa cartella in NFD sostituisce `name`, `userId`, `userName` e `workspaceId` (una voce sola, percorso in NFC); `/Dropbox/Copia` con lo stesso `workspaceId` di `/Dropbox/Gruppo` → due voci. `groupLabel` → «Gruppo A» se unico, «Gruppo A (Dropbox › Copia)» con un omonimo. `recordOpenGroup` su un `TauriStore` in memoria con `createWorkspace` («Gruppo A») e `createUser` (`user1`) scrive la voce con `userName: 'user1'`; con `readText` che lancia su un file che c'è, non scrive e non lancia.
- [ ] **Test (first-run):** creare «Gruppo A» in `/Dropbox/Gruppo` → dopo `onReady` le impostazioni hanno `groups: [{ folder: ROOT, workspaceId, name: 'Gruppo A', userId, userName }]` e `onReady` è chiamato una volta. Avvio con un file di prima (`folder`, `userId`, niente `groups`) → la voce si riempie da sola. «Chi sei?» su una cartella con `userId` non del gruppo e «Sono un'altra persona» → la voce di quella cartella ha il nuovo `userId`; la voce di un'altra cartella già nell'elenco non cambia. Una cartella dell'elenco scelta con «Scegli un'altra cartella» (`otherFolder`) con `settings.userId` di un altro gruppo → nessun «Chi sei?», si apre con l'utente della voce. Un Robin vecchio: impostazioni con `groups` di A e `folder` su B (B non nell'elenco) → all'apertura l'elenco ha A e B.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; i tre file di test con i due `TZ`.
- [ ] Commit `feat(settings): this computer remembers the group folders it opened`.

### Task 2: controllare una cartella scelta e cambiare l'elenco

**Files:** modifica `apps/desktop/src/group-folders.ts`, `apps/desktop/src/first-run.ts` (importa i testi spostati); test `apps/desktop/test/group-folders.test.ts`.

**Interfaces:**
```ts
// group-folders.ts
/** Moved from first-run.ts (same text). */
export const TOO_BROAD: string;
/** The text of «Non trovo la cartella di Robin» of today (first-run `notFound`), moved here. */
export const NOT_REACHED: string;
export type FolderCheck =
  | { kind: 'same' } // the expected group
  | { kind: 'found'; workspaceId: string; name: string } // a group, no expected id (case 1)
  | { kind: 'other-group'; name: string }
  | { kind: 'no-group' }
  | { kind: 'unreadable' } // findWorkspace threw (no access, not JSON, not a workspace)
  | { kind: 'too-broad' }
  | { kind: 'listed'; name: string }; // the path is another entry (case 2)
/**
 * What `folder` holds, in this order: too broad (`isTooBroadFolder`, nothing opened); one of
 * `others` (`sameFolder`, nothing read); then `findWorkspace(openStore(folder))`.
 * `expected.workspaceId` absent → `found` for any group. Never throws.
 */
export async function checkGroupFolder(
  openStore: (folder: string) => Store,
  folder: string,
  expected: { workspaceId?: string },
  others: readonly KnownGroup[],
): Promise<FolderCheck>;
/** Why `check` is refused, for the group named `name`; `open`: said by «Apri» (case 5). */
export function refusalText(
  check: Exclude<FolderCheck, { kind: 'same' | 'found' }>,
  name: string,
  mode: 'move' | 'open',
): string;
/** The entry of `from` moves to `to` (NFC); if `from` is the open folder, `folder` too. `setupStep` stays: same group. */
export function relocateGroup(settings: MachineSettings, from: string, to: string): MachineSettings;
/** The entry of `folder` becomes the open group (`folder`, `userId`), through `moved` (drops `setupStep`); `undefined` if not listed. */
export function switchGroup(settings: MachineSettings, folder: string): MachineSettings | undefined;
/** The entry of `folder` out of the list; `undefined` for the open group or a folder not listed. */
export function forgetGroup(settings: MachineSettings, folder: string): MachineSettings | undefined;
/** The address cleared (a `#/…` would skip the first start in a development build), then a reload. */
export function reloadWindow(): void;
```
- Testi di `refusalText` (dal disegno, `move`): `other-group` «Questa cartella contiene un altro gruppo («B»). Scegli la cartella di «A».»; `no-group` «Questa cartella non contiene un gruppo di Robin. Scegli la cartella spostata di «A».»; `unreadable` `NOT_REACHED`; `too-broad` `TOO_BROAD`; `listed` «Questa cartella è già nell'elenco come «B»: aprila da lì.». Con `open` (proposta): `unreadable` e `no-group` «Robin non raggiunge la cartella di «A». Controlla che il disco sia collegato e che Dropbox sia acceso, oppure usa «Cambia posizione».»; `other-group` «Nella cartella di «A» adesso c'è un altro gruppo («B»): usa «Cambia posizione».».

- [ ] **Test:** su un `MemoryFs` con «Gruppo A» in `/Dropbox/Gruppo` e «Gruppo B» in `/Dropbox/Gruppo B`: atteso A su `/Dropbox/Gruppo` → `same` (anche in NFD per una cartella con «à»); atteso A su B → `other-group` «Gruppo B»; cartella vuota → `no-group`; `workspace.json` non JSON → `unreadable`; `/Users/user1` → `too-broad` e `openStore` non chiamato; `/Dropbox/Copia` presente in `others` → `listed` senza lettura; senza `workspaceId` atteso su B → `found` con nome e id di B, su vuota → `no-group`.
- [ ] **Test:** ogni testo di `refusalText` uguale a quelli sopra. `relocateGroup` della voce aperta: `folder` e voce cambiano, `setupStep: 3` resta, l'altra voce no; di una voce non aperta: `folder` resta. `switchGroup` → `folder` e `userId` della voce, `setupStep` tolto; cartella non nell'elenco → `undefined`. `forgetGroup` del gruppo aperto → `undefined`; di un altro → elenco senza quella voce, il resto uguale.
- [ ] **Test:** `reloadWindow` con `location.hash = '#/appartamento/app-a'` → hash vuoto e `location.reload` chiamato una volta (`vi.spyOn(location, 'reload')`).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; test con i due `TZ`.
- [ ] Commit `feat(settings): check a chosen folder against its group; switch, move, forget`.

### Task 3: Impostazioni «Cartelle dei gruppi»

**Files:** modifica `apps/desktop/src/settings.ts`, `apps/desktop/src/shell-demo.ts`, eventuale CSS in `apps/desktop/src/settings.css` (o il file dove stanno le schede); test `apps/desktop/test/settings.test.ts`, `apps/desktop/test/shell-demo.test.ts`.

**Interfaces:**
```ts
// settings.ts
export interface GroupRow {
  folder: string;
  /** `groupLabel` of the entry; for the open group the name read now (`view.groupName`). */
  label: string;
  userName?: string;
  current: boolean;
}
export interface GroupActions {
  /** Checks, saves and reloads (`switchGroup` + `reloadWindow`); a refusal comes back as its text. */
  open: (folder: string) => Promise<ActionOutcome>;
  /** The dialog, `checkGroupFolder`, `relocateGroup`; `undefined` when the dialog is cancelled. */
  relocate: (folder: string) => Promise<ActionOutcome | undefined>;
  forget: (folder: string) => Promise<ActionOutcome>;
  /** «Aggiungi cartella»: `#primo-avvio-altra` and a reload, as `onOtherFolder` of the Home. */
  add: () => void;
}
// Ready: `groups?: readonly GroupRow[]`; SettingsActions: `groups?: GroupActions`.
```
- `folderCard` diventa «Cartelle dei gruppi»: una riga per voce (`settingRow(label, "<percorso> · tu sei <userName>")`, senza «tu sei» se manca il nome); il gruppo aperto per primo, con `signOf(['ok', 'In uso'])` e il testo «In uso» come «Sei tu» di `peopleCard`; «Cambia posizione» su ogni riga; «Apri» e «Togli dall'elenco» sulle righe non aperte, solo con più di una voce; «Aggiungi cartella» sempre (con `groups` presente); sotto, la riga di stato di oggi. Senza `groups` (dati inventati) la scheda è quella di oggi con il titolo nuovo.
- «Togli dall'elenco» apre con `opener` un pannello di conferma (proposta): titolo «Togli «A» dall'elenco», testo «Robin dimentica questa cartella su questo computer. I file restano dove sono.», pulsanti «Togli dall'elenco» (`btn-danger`) e «Annulla». Gli esiti dicono il testo in un toast; un esito buono di `relocate` o `forget` ridisegna la sezione `cartella` (`actions.reload('cartella')`).
- `shell-demo.ts`: in `showSettings`, con `onDisk`, `groups` da `loadMachineSettings` letto a ogni disegno (vuoto → la sola riga del gruppo aperto); `relocate` usa `pickFolder` (`tauri-store.ts`) e `new TauriStore(f, tauriFsBackend)`; per il gruppo aperto ricarica con `reloadWindow`, per gli altri dice «Nuova posizione salvata per «A».» (proposta). Le scritture con `updateMachineSettings` in coda a `machineSaved`. Testi d'esito (proposta): «Cartella tolta dall'elenco: i file restano dove sono.»; un `forgetGroup` che dà `undefined` → «Il gruppo aperto non si toglie: apri prima un altro gruppo.».

- [ ] **Test (settings):** con due righe (`/Dropbox/Gruppo` aperta, `/Dropbox/Gruppo B`): titolo «Cartelle dei gruppi»; la prima ha «In uso» e solo «Cambia posizione»; la seconda «Apri», «Cambia posizione», «Togli dall'elenco»; «Aggiungi cartella» c'è; con una riga sola niente «Apri» né «Togli»; «tu sei user1» nel testo; nessun `workspaceId` né `userId` nel testo della scheda. «Togli dall'elenco» chiede conferma e chiama `forget` solo dopo il secondo pulsante; «Annulla» non la chiama. Un esito `{ ok: false, text }` di `open` finisce nel toast e non ridisegna. Due righe con lo stesso nome: le etichette date da `groupLabel` sono diverse.
- [ ] **Test (shell-demo, dentro Tauri con `hoisted.tauri = true` e due gruppi in `hoisted.fs`):** «Apri» del Gruppo B → impostazioni con `folder` e `userId` di B, `reloadWindow` chiamato (mock parziale di `../src/group-folders`); «Apri» di una voce la cui cartella non c'è → toast con il testo `open` di `unreachable`, `folder` invariato, nessun ricaricamento. «Cambia posizione» della voce aperta verso `/Volumes/Disco/Gruppo` con lo stesso `workspaceId` → `folder` e voce aggiornati, ricaricamento; verso B → toast «Questa cartella contiene un altro gruppo («Gruppo B»). Scegli la cartella di «Gruppo A».», nulla salvato; dialogo annullato → nulla. «Togli dall'elenco» di B → voce tolta, `folder` invariato, nessun file della cartella di B toccato. «Aggiungi cartella» → `location.hash` `#primo-avvio-altra` e ricaricamento.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; test con i due `TZ`.
- [ ] Commit `feat(settings): «Cartelle dei gruppi»: open, add, move, forget`.

### Task 4: «Non trovo la cartella di Robin»

**Files:** modifica `apps/desktop/src/first-run.ts`, `apps/desktop/src/home.ts`, `apps/desktop/src/shell-demo.ts`; test `apps/desktop/test/first-run.test.ts`, `apps/desktop/test/home.test.ts`, `apps/desktop/test/shell-demo.test.ts`.

**Interfaces:**
- Consuma dal Task 2: `checkGroupFolder`, `refusalText`, `relocateGroup`, `switchGroup`, `groupAt`, `groupLabel`.
- `home.ts`: `HomeState` errore con `onMovedFolder?: () => void`, mostrato solo per `reason: 'unreachable'`, pulsante «Cerca la cartella spostata» prima di «Scegli un'altra cartella».
- `shell-demo.ts`: `onMovedFolder` con `onDisk` chiama lo stesso `relocate(folder)` del Task 3 per il gruppo aperto (l'esito rifiutato va nel toast).
- `first-run.ts`, `notFound`: con il titolo predefinito, «Cerca la cartella spostata»; con ogni titolo, per ogni altra voce dell'elenco un pulsante «Apri «<groupLabel>»». Dopo un'azione riuscita: impostazioni salvate, poi `recovery = () => open(nuova, '', true); recovery();` (riapertura sul posto, nessun ricaricamento). Un rifiuto resta sotto i pulsanti in una riga `errorLine`.
- «Cerca la cartella spostata» con una voce per la cartella salvata: `checkGroupFolder(openStore, scelta, { workspaceId }, altre voci)`; `same` → `relocateGroup`. Senza voce (caso 1): `found` porta a una schermata «È la cartella spostata?» con il testo «Ho trovato il gruppo «B». È la cartella spostata?», «Sì, aprila» (proposta) che salva `folder` (la voce nasce all'apertura) e «Indietro» che torna a `notFound`; `no-group` rifiutato.
- «Apri «B»» controlla prima (`checkGroupFolder` con il `workspaceId` della voce, `refusalText(..., 'open')`), poi `switchGroup`.

- [ ] **Test (first-run):** cartella salvata sparita, voce con `workspaceId` di A: «Cerca la cartella spostata» su `/Volumes/Disco/Gruppo` con A → il riquadro si apre su quella cartella (`onReady` con quel `folder`), impostazioni e voce con il percorso nuovo, `setupStep` resta; su B → la riga «Questa cartella contiene un altro gruppo («Gruppo B»). Scegli la cartella di «Gruppo A».», nulla salvato, resta «Non trovo»; su una vuota → il testo `no-group`; su `/Dropbox/Copia`, già voce → il testo `listed`. Senza `groups` (file di prima): su B → «Ho trovato il gruppo «Gruppo B». È la cartella spostata?»; «Sì, aprila» apre B e la voce nasce; «Indietro» torna a «Non trovo» senza salvare; su una vuota → rifiutata.
- [ ] **Test (first-run):** con due voci, «Apri «Gruppo B»» apre B con l'utente della voce, senza «Chi sei?»; con la cartella di B sparita → riga con il testo `open`, gruppo salvato invariato. «Sola lettura» all'avvio (errore `FileAccessError`): c'è «Apri «Gruppo B»» e non «Cerca la cartella spostata». Nessuna strada da «Non trovo» arriva a «Crea il gruppo» (test esistente, esteso ai pulsanti nuovi).
- [ ] **Test (home):** errore `unreachable` con `onMovedFolder` → il pulsante c'è e lo chiama; errore `unreadable` con `onMovedFolder` → nessun pulsante. **(shell-demo):** Home in errore dentro Tauri → «Cerca la cartella spostata» apre il dialogo (`pickFolder` del mock).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; test con i due `TZ`.
- [ ] Commit `feat(first-run): find a moved group folder, open another known group`.

### Task 5: il selettore del gruppo nella barra laterale

**Files:** modifica `apps/desktop/src/shell.ts`, `apps/desktop/src/shell.css`, `apps/desktop/src/shell-demo.ts`; test `apps/desktop/test/shell.test.ts`, `apps/desktop/test/shell-demo.test.ts`.

**Interfaces:**
```ts
// shell.ts, ShellInput
/** The known groups (R541): with two or more, a selector under the brand. */
groups?: readonly { folder: string; label: string; current: boolean }[];
/** Another group chosen in the selector. */
onGroup?: (folder: string) => void;
```
- Sotto il marchio, dentro `.brand` dopo `.brand-text` o subito dopo `.brand` (a scelta del costruttore), uno `<span class="select-pill group-pill">` con `<select aria-label="Gruppo">`: un'opzione per gruppo con `label` (mai l'id), valore il percorso, scelta quella `current`; `change` → `onGroup(select.value)`. Con meno di due gruppi niente. CSS: `.shell[data-sidebar='icons'] .group-pill { display: none; }` (con la barra nascosta non si vede comunque).
- `shell-demo.ts`: `let groups` dalle impostazioni lette all'inizio (`settings.groups`), con `groupLabel`; aggiornato dalle azioni del Task 3 («Togli», «Cambia posizione» di un'altra voce) prima del ridisegno. `onGroup` usa la stessa `open` del Task 3: riuscita → ricarica; rifiutata → toast con il testo e ridisegno (il selettore torna sul gruppo aperto).

- [ ] **Test (shell):** con due gruppi il selettore c'è, ha due opzioni con le etichette date, il valore è quello `current`; scegliere l'altro chiama `onGroup` con il suo percorso; con un gruppo o senza `groups` niente selettore; due gruppi con lo stesso nome arrivano già distinti (le etichette sono quelle date); nessun testo del selettore uguale a un id.
- [ ] **Test (shell-demo):** dentro Tauri con due voci, scegliere «Gruppo B» nel selettore → impostazioni su B e `reloadWindow`; con la cartella di B sparita → toast del rifiuto e selettore su «Gruppo A». Dopo «Togli dall'elenco» di B il selettore non c'è più.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; test con i due `TZ`.
- [ ] Commit `feat(shell): group selector in the side bar`.

### Task 6: la Guida e R541

**Files:** `docs/wiki/01-primo-avvio.md`, `docs/wiki/15-home-ricerca-storico.md`, `docs/wiki/00-domande-frequenti.md`, `docs/progress.md`.

- [ ] **01-primo-avvio:** nella tabella «Se Robin non apre la cartella», «Non trovo la cartella di Robin» dice anche «Cerca la cartella spostata» (accetta solo la cartella dello stesso gruppo) e «Apri «nome»» per gli altri gruppi; una sezione «Aggiungere un'altra cartella di gruppo» (da Impostazioni, «Aggiungi cartella», gli stessi passi di «Apri una cartella di Robin» o «Crea il gruppo»); «Ho scelto la cartella sbagliata all'inizio»: «Aggiungi cartella» per la giusta, poi «Togli dall'elenco» per la sbagliata; Robin non cancella la sottocartella `_app` che aveva creato: se quella cartella non doveva diventare un gruppo, chiudi Robin e cancella `_app` a mano dal Finder o da Esplora file.
- [ ] **15-home-ricerca-storico:** la riga «Cartella e utenti» della tabella dice «Cartelle dei gruppi»; una sottosezione «Cartelle dei gruppi» con «In uso», «Apri», «Cambia posizione», «Togli dall'elenco», «Aggiungi cartella» e i messaggi di rifiuto; nella parte sulla barra laterale, il selettore del gruppo (solo con due o più gruppi, non con la barra a icone); la frase su «Non trovo la cartella di Robin» della Home con «Cerca la cartella spostata».
- [ ] **00-domande-frequenti:** la risposta «Robin dice «Non trovo la cartella di Robin»» con «Cerca la cartella spostata»; una domanda nuova «Ho appartamenti in due cartelle condivise con persone diverse: come faccio?» (un gruppo aperto alla volta, il selettore, Impostazioni). Etichette tra «» cercate nel sorgente (`rg` sui testi dei Task 3–5), come chiede R528.
- [ ] `pnpm lint`, `pnpm test` (`guide.test.ts`, `guide-markdown.test.ts`: sottoinsieme di Markdown e collegamenti).
- [ ] **R541** in `docs/progress.md`, subito dopo R540, nello stile delle voci vicine: «**R541** (15 dicembre 2026, piano 104) **Cartelle dei gruppi.** **Richiesta di user1 (15 dicembre 2026, dopo la prova di v0.1.0):** «è importante dare la possibilità di aggiungere una seconda cartella nel caso in cui una persona abbia appartamenti condivisi in diverse cartelle e anche la possibilità di cambiarla … se è sbagliata oppure la cartella ha cambiato posizione». **Scelta di user1: A**, una cartella alla volta (B, tutti i gruppi insieme, scartata). **Ruling (nessuna regola di calcolo):** (1) l'elenco `groups` sta solo in `machine-settings.json` di questo computer; `folder` e `userId` restano il gruppo aperto; la voce si aggiorna a ogni apertura. (2) Le voci sono distinte dal percorso, non dal `workspaceId`: una copia della cartella con lo stesso gruppo (come una cartella di prova) resta una voce a parte e non sostituisce quella vera. (3) Il selettore del gruppo sta nella barra laterale, sotto il marchio, con due o più gruppi; non con la barra a icone o nascosta; veste da rivedere in Figma se user1 vuole. (4) I sei casi decisi dopo la lettura del costruttore: «Cerca la cartella spostata» senza voce chiede conferma con il nome trovato; un percorso già nell'elenco è rifiutato; il `userId` scelto in «Chi sei?» va solo nella voce di quella cartella; il nome del gruppo si legge da `_app/workspace.json` a ogni apertura; «Apri» controlla la cartella prima di cambiare gruppo; il selettore è in questo lavoro.» Poi le scelte «(proposta)» di questo piano (voce con `userName`; dove compaiono i pulsanti nuovi delle due schermate «Non trovo»; i testi di `refusalText` con `open`, di «È la cartella spostata?», dei toast; la conferma di «Togli»; il rifiuto dalla barra laterale in un toast), i limiti emersi nelle revisioni, e: `DATA_FORMAT` resta 15, nessun file della cartella condivisa cambia; il permesso del sistema su una cartella tolta resta (`docs/rules/disco-app.md`).
- [ ] `git add` dei file, `pnpm data:check`; commit `docs: guide and R541 for plan 104, group folders`.
