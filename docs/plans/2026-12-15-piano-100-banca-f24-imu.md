# Piano 100: banca, F24 e IMU (decisioni del 13 dicembre)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (metodo già scelto, senza pause). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** programma dei lavori del 13 dicembre 2026, Fase 3 (#39, #41, #43, #46, #63, #56, #58). Decisioni: R535 in `docs/progress.md`. Richieste di partenza in `docs/design/RICHIESTE-AL-BACKEND.md`: R-G18 («Restituzione a mano e giroconto dello stesso estratto», «F24 propri in `toSplit`»), R-G19 («Addebito con una bolletta proposta», «Annullare le uscite di una sola regola», «F24 e rata dell'IMU»), R-G22 («Entrare in un gruppo con una rata pagata»), R-G23 («Ricorda», «F24 confermato per un altro appartamento»). Regole già in vigore: R131 (saldo tra conti), R135, R164 (IMU), R457, R466, R517, plan 64 (`takenBack`).

**R535, le sette risposte di user1 (vincolanti):**
- **#39:** «Non è questa bolletta» su un addebito con una bolletta proposta: l'addebito torna da classificare e quella proposta non ricompare.
- **#41:** annullare una conferma con «Ricorda» toglie con un solo «Annulla» anche le classificazioni automatiche della regola.
- **#43:** una restituzione scritta a mano e il giroconto uguale arrivato con l'estratto si collegano da soli: il denaro conta una volta.
- **#46:** un F24 pagato da un appartamento per sé esce dalle voci da chiarire alla conferma per il proprio appartamento.
- **#63:** un F24 confermato si può riassegnare; Robin dice prima che cosa cambia.
- **#56:** un appartamento entra in un gruppo F24 con una rata già pagata; Robin avvisa che l'importo atteso cambia.
- **#58:** per l'F24 dell'IMU Robin propone «Ricorda» con la spunta accesa, come per le entrate.

**Che cosa c'è oggi (lettura del codice):**
- **#39.** Le proposte di abbinamento non si salvano: `planMatch` (`match-store.ts`) le ricalcola a ogni giro (`p-abb-<itemId>`, motivi `no-supplier`, `amount-differs`, `classified`, `has-dependents`, `undone`). Una coppia non torna più se il suo `matchId(item, 'amount', tx)` è in `takenBack(...).matchIds` (`taken-back.ts`, plan 64): `isCancelled` in `matchToTransactions` la salta in ogni passo. Oggi ci arrivano solo `match.cancel-auto`, `transfer.cancel-auto` e `payment.detach`, dal `before` dei loro cambi. L'uscita dello stesso addebito esiste già (`planOutgoing` la propone, `p-uscita-`): la schermata la nasconde perché la riga ha già la proposta della bolletta (`movements-data.ts`, «An outgoing with a bill proposed keeps that row»). Nessun comando per scartare una proposta.
- **#41.** `confirmOutgoing` scrive `mc-<tx>` e, con «Ricorda», `rule-<tx>` (operazione `outgoing.confirm`). Le classi automatiche della regola le scrive `runOutgoing` (`outgoing.reconcile`) in operazioni miste con altre regole. L'annullo della conferma è rifiutato da `undoBlockedBy` (`movements.ts`): `createdDependents` trova le classi con `ruleId` della regola creata. In Notifiche è `refused-class` («Vanno annullate prima le righe «Classificate le uscite»…»). `undoOperation` (`journal.ts`) scrive un'operazione `undo` con i soli cambi inversi del bersaglio (`undoOne`); `commitChange` passa ogni cambio dalla guardia F5. L'«Annulla» dei toast e quello di Notifiche passano da `undoAutomatic` → `undoByHand`; la riga di comando da `undoOperationCommand` (`commands/reconcile.ts`), che usa `undoBlockedBy` e `undoDependents`.
- **#43.** `recordManualTransfer` (`transfer-store.ts`) scrive `source: 'manual'`, senza movimenti; lo schema vuole `manual` se e solo se non ci sono movimenti. `reconcileTransfers` (`transfers.ts`) completa solo le «metà» non manuali (`halves`, R466, entro `TRANSFER_LEG_DAYS` = 5 giorni); il giroconto uguale dall'estratto diventa un secondo trasferimento (automatico per una coppia ricordata, altrimenti una proposta). Il pannello di conferma elenca le restituzioni a mano uguali (`manual` in `movements-data.ts`, solo stesso verso, conti e importo, a qualunque data). `cancelAutomaticTransfer` cancella un trasferimento `auto`; uno `confirmed` riprende le gambe del `before`. Nel saldo (`balances.ts`) contano solo gli scopi `saldo`.
- **#46.** In `accountBalances` una classe `f24` dell'appartamento che paga va sempre in `toSplit`, salvo quando la sua rata IMU `pagata` la divide (`imu`). `waitingItems` la conta; la schermata dice «N voci ancora da chiarire: il saldo può cambiare» (`balances.ts` del desktop, `pending`). Il test `balances.test.ts:272` lo fissa per un F24 proprio senza rata.
- **#63.** Nessun comando cambia l'appartamento di una classe confermata: si annulla e si riconferma. `assignImuF24` accetta solo l'F24 dell'appartamento del conto (`confirmedF24`). Il pannello «Tasse» (`taxes.ts`) elenca gli F24 per contribuente (`taxDebits`, per `apartmentId` della classe) con «Assegna», «Dividi» o «Cambia» (parti).
- **#56.** `setImuYear` accetta già l'ingresso in un gruppo con una rata pagata (`imuDependents` guarda solo il gruppo di partenza): l'atteso della rata cambia in silenzio (`imuRates`: stato `pagata` entro l'1%, altrimenti `da-riconciliare`; `imuShares` ripartisce di nuovo). L'annullo di quell'ingresso è rifiutato: `undoBlockedBy` di `imu.expected` legge `imuDependents(after → before)`. Per questo `saveImuYear` (`payables-data.ts`) non dice «si annulla».
- **#58.** Il core c'è: `assignImuF24` accetta `rememberRule` (scrive `imur-<tx>`), `imuSuggestionOf` (`outgoing.ts`) dà il gruppo e la rata aperta di un F24 di una regola. Il pannello «Assegna F24» (`f24Panel` in `payables.ts`) non manda `rememberRule` e nessuno mostra il suggerimento. Le regole IMU si tolgono già da Impostazioni (`settings-data.ts`, `removals.ts`).
- **Formato.** `DATA_FORMAT` 15 (`version.ts`). Il `kind` di un'operazione è un testo libero (`OperationSchema`): un tipo nuovo non tocca `docs/schemas`.

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom). Nessun Rust, Python, schema o dipendenza nuova. **`DATA_FORMAT` resta 15:** #39 scrive un `match` già previsto dallo schema (cancellato, non confermato), #43 passa una restituzione a mano a `source: 'auto'` quando prende i movimenti (lo schema lo permette), #41 mette cambi in più dentro l'`undo`, gli altri sono letture e un tipo d'operazione nuovo. L'impronta di `data-format.test.ts` non cambia. Effetto sull'altro computer finché non è aggiornato: ripropone una bolletta scartata (#39) e non collega le restituzioni (#43). Nessun dato si rompe.

## Global Constraints

- Nessuna regola di calcolo oltre R535. I task o i passi segnati «Aspetta Dn» partono dopo la risposta di user1; le asserzioni sono scritte qui con l'opzione consigliata.
- Le parti segnate «(proposta)» sono scelte d'interfaccia o di comportamento non dette da user1: vanno nel Ruling R540.
- Metodo del progetto: test che falliscono con valori scritti a mano, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task; i file di test toccati anche con `TZ=America/Los_Angeles` e `TZ=Pacific/Auckland`. Revisore distinto per task, fino a 5 giri.
- Dati inventati soltanto: `user1`, `user2`, «Appartamento A/B/C» (`app-a`, `app-b`, `app-c`), conti `acc-app-a`, `acc-app-b`. Nessun IBAN nuovo nei test: si usano le fixture dei file di test, e dove serve un IBAN scritto a mano solo GB82 WEST 1234 5698 7654 32.
- Importi nei test in centesimi: 30000 è € 300,00.
- Ogni scrittura ha il suo test d'annullo (`undoOperation` o `undoByHand`). Ciò che Robin scrive da solo per un'azione della persona sta nella stessa operazione di quell'azione (#41: le classi della regola nell'`undo`; #43: il collegamento nella `transfer.reconcile`).
- Ogni tipo d'operazione nuovo (`match.reject`, `f24.reassign`) entra in `RECONCILE_KINDS` (`commands/messages.ts`), nelle tabelle di `notifications.ts` (testi e annullo) e, se serve, in `undoBlockedBy`.
- I campi nuovi delle viste e dei risultati sono facoltativi: `demo-data.ts`, `shell-demo.ts` e le viste scritte a mano nei test non si rompono.
- Nessun comando nuovo nella riga di comando (proposta): `annulla-riconciliazione` copre i tipi nuovi tramite `RECONCILE_KINDS`.

## Domande per user1 prima di partire

**Risposte di user1 del 15 dicembre 2026: D1 A, D2 B, D3 A, D4 B, D5 A (tutte le opzioni consigliate).** Nessun task aspetta più.

**D1 (#43) Quanti giorni di distanza valgono ancora «uguale».** Restituzione a mano di € 300,00 da Appartamento B ad Appartamento A, scritta con la data 3 marzo. Nell'estratto arriva un bonifico di € 300,00 tra gli stessi conti, nello stesso verso.
- A. Entro 5 giorni dalla data scritta a mano, prima o dopo, come le due gambe di un giroconto: un bonifico del 5 marzo si collega da solo; uno del 20 marzo no (resta come oggi: giroconto nuovo, con l'avviso nel pannello).
- B. Fino a 31 giorni dopo la data scritta a mano: si collegano sia il 5 sia il 20 marzo; uno del 28 febbraio no.
- C. A qualunque data: il più vicino, anche il 20 febbraio.
- Consiglio: A (la data scritta a mano è quella del bonifico; la stessa finestra delle gambe).

**D2 (#43) I doppi già registrati.** Oggi nella cartella ci possono essere una restituzione a mano di € 300,00 del 3 marzo e un giroconto automatico di € 300,00 del 4 marzo (coppia ricordata), entrambi contati: il Saldo tra conti dice € 600,00.
- A. Solo da ora: quelli già registrati restano; si sistemano a mano (Notifiche, annulla la restituzione a mano). Il saldo resta € 600,00 finché non lo fai.
- B. Anche quelli di prima, solo se il giroconto l'ha scritto Robin (automatico): alla prossima apertura la restituzione a mano prende i movimenti di quel giroconto e il giroconto doppio è tolto, nella stessa operazione, annullabile. Il saldo torna € 300,00. Un giroconto confermato da te nonostante l'avviso resta com'è.
- Consiglio: B (il denaro conta una volta anche nei dati di prima; tocca solo ciò che Robin ha scritto da solo).

**D3 (#43) Scopi diversi.** Restituzione a mano di € 300,00 con scopo «saldo» (conta nel Saldo tra conti); tra quei due conti la coppia è ricordata come «mutuo» (non conta).
- A. Si collegano, e vale lo scopo scritto a mano («saldo»): il saldo conta € 300,00 una volta.
- B. Si collegano solo con lo stesso scopo (o una coppia senza scopo ricordato); qui no: restano la restituzione «saldo» e un giroconto «mutuo» automatico; il saldo conta € 300,00, ma lo stesso bonifico compare due volte negli elenchi.
- C. Si collegano, e vale lo scopo della coppia («mutuo»): il saldo conta € 0,00.
- Consiglio: A (lo scopo scritto a mano è una tua parola sul singolo bonifico).

**D4 (#46) F24 «proprio» di un appartamento che è in un gruppo IMU con altri.** F24 di € 800,00 dal conto di Appartamento A il 16 giugno 2026; A e B pagano l'IMU 2026 con lo stesso F24 (rata 1: A € 500,00, B € 300,00). In «Da rivedere» lo confermi «Tasse · F24 per Appartamento A» e non l'hai ancora assegnato alla rata.
- A. Esce dalle voci da chiarire appena confermato: il Saldo tra conti A–B dice € 0,00 senza avviso finché non lo assegni alla rata in «Scadenze e pagamenti» (allora B deve € 300,00 ad A).
- B. Resta tra le voci da chiarire finché non è su una rata, ma solo se A, nell'anno dell'F24, ha l'IMU in un gruppo con altri appartamenti; un F24 di un appartamento solo nel suo gruppo, o senza IMU di quell'anno, esce subito. Esce subito anche un F24 che hai già detto che cosa paga: assegnato in «Tasse» (per esempio la cedolare di € 450,00 di A, che su una rata IMU non andrebbe mai) o usato per pagare una voce di «Scadenze e pagamenti».
- Consiglio: B (un F24 che può pagare l'IMU di B non è ancora «per sé»; il saldo non sembra chiuso quando non lo è).

**D5 (#56) Annullare l'ingresso in un gruppo con una rata pagata.** A e B, IMU 2026, rata 1: A € 500,00 + B € 300,00 = € 800,00; l'F24 di € 800,00 è sulla rata, che è pagata, e B deve € 300,00 ad A. Aggiungi C allo stesso gruppo con la rata 1 di € 200,00: l'atteso diventa € 1.000,00, la rata è «da riconciliare» e i € 300,00 di B escono dal saldo (Robin te lo dice prima). Poi premi «Annulla».
- A. L'annullo è accettato, con lo stesso avviso: si torna a € 800,00, rata pagata, B deve € 300,00. Vale solo per un F24 messo sulla rata prima dell'ingresso di C: se l'F24 è stato assegnato dopo (quando C era già nel gruppo), l'annullo resta rifiutato come oggi. Togliere C cambiando l'IMU dell'anno (non con l'annullo) resta rifiutato come oggi (tua risposta del 16 novembre).
- B. L'annullo è rifiutato come oggi: prima si toglie l'F24 dalla rata (Notifiche), poi si annulla l'ingresso di C, poi si assegna di nuovo l'F24.
- Consiglio: A (l'annullo rimette esattamente lo stato di prima, che era giusto).

**Task in attesa:** Task 3 aspetta D1 e D3, il suo passo «doppi già registrati» aspetta D2; in Task 4 solo il caso del gruppo (D4); in Task 6 solo l'annullo (D5). Task 1, 2, 5 e 7 partono subito; Task 8 e 9 alla fine.

---

### Task 1: «Non è questa bolletta» (#39)

**Files:** `packages/core/src/match-store.ts`, `taken-back.ts`, `commands/messages.ts`; `apps/desktop/src/movements-data.ts`, `movements.ts`, `notifications.ts`, `shell-demo.ts`; test `packages/core/test/match-store.test.ts`, `apps/desktop/test/movements-data.test.ts`, `movements.test.ts`, `notifications.test.ts`.

**Interfaces:**
```ts
// match-store.ts
export type RejectMatchResult =
  | { status: 'rejected'; operationId: string }
  | { status: 'refused'; reason: 'inconsistent-store' | 'unknown-proposal' };
/**
 * #39 (R535): the proposal of `itemType/itemId` on `transactionId`, recomputed by `planMatch`
 * (gone: `unknown-proposal`), is set aside in one `match.reject` operation: the pair
 * `matchId(item, 'amount', transactionId)` written as a deleted, unconfirmed `by: 'manual'` match
 * (`before`: the stored one, if any). `takenBack` reads it: the pair is never proposed or matched
 * again. The movement is free: its outgoing proposal shows, a rule may classify it.
 */
export async function rejectMatchProposal(
  store: Store, input: { itemType: MatchItemType; itemId: string; transactionId: string },
  profileId: string, clock: () => string, newId: () => string,
): Promise<RejectMatchResult>;
// taken-back.ts: `match.reject` in KINDS; its `after` adds to `matchIds` only, never to `movements`.

// movements-data.ts
export async function rejectBill(io: MovementsIo, row: MovementRow):
  Promise<{ ok: boolean; text: string; undo?: readonly string[] }>;
```
- Record scritto: `{ id, v: 1, rev, itemType, itemId, transactionId, transactionDate: tx.date, amount: -tx.amount, part: 'amount', confirmed: false, by: 'manual', deleted: true }`; sommario «Tolta la proposta di una bolletta su un'uscita di € X del <data>.» (nessun nome di fornitore).
- Schermata (proposta): accanto ad «Abbina» un pulsante «Non è questa bolletta» (aria-label «Non è questa bolletta: <what>») su ogni riga `kind: 'match'`, anche `classified` e `has-dependents`. Toast: «<what> non sarà più proposta per questo movimento: ora si classifica come un'uscita.» con «Annulla». Notifiche: annullo con `undoByHand`, testo `undone-reject` «Annullato: la bolletta torna proposta per questo movimento.».

- [ ] Test (core, `describe('#39 non è questa bolletta')`): bolletta di 4500 senza il fornitore nella causale e addebito −4500 (`no-supplier`): `rejectMatchProposal` → `rejected`; `planMatch` non ha più la proposta né un abbinamento per quell'addebito, la bolletta è in `pending`; `planOutgoing` ha `p-uscita-<tx>` con motivo `new-counterparty` (non `undone`); il giornale ha un `match.reject` con un cambio `after.deleted === true`, `confirmed: false`. Lo stesso per `amount-differs` (addebito −4700).
- [ ] Test: dopo lo scarto `runMatch` non scrive niente per quella coppia; una seconda bolletta di 4500 con il fornitore nella causale si abbina da sola allo stesso addebito (solo la coppia è scartata); con una regola ricordata per la controparte, `runOutgoing` scrive la classe automatica.
- [ ] Test: avviso condiviso (due rate, un addebito): scartare la proposta di una rata toglie la coppia per tutte e due sull'addebito.
- [ ] Test: proposta che non c'è più (abbinamento già confermato, bolletta cancellata) → `unknown-proposal`, niente scritto; `writesBlocked` → `inconsistent-store`.
- [ ] Test d'annullo: `undoOperation` del `match.reject` → `planMatch` ripropone la coppia con lo stesso `id` e motivo; `undoBlockedBy` è `[]`.
- [ ] Test (desktop): `rejectBill` chiama il core con la riga e dà il testo e `undo`; dopo, `loadMovementsPage` dà per quell'addebito una riga `kind: 'outgoing'`; il pulsante c'è su una riga `match` e non sulle altre; Notifiche annulla `match.reject` con il testo `undone-reject`. `shell-demo.ts`: il pulsante funziona sulla riga d'esempio.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(match): «Non è questa bolletta» sets a proposed bill aside (#39)`.

### Task 2: un solo «Annulla» per la conferma e le classi della sua regola (#41)

**Files:** `packages/core/src/outgoing-store.ts`, `journal.ts`, `movements.ts`, `index.ts`; `apps/desktop/src/notifications.ts`, `movements.ts`; test `packages/core/test/outgoing-store.test.ts`, `undo-references.test.ts`, `apps/desktop/test/notifications.test.ts`, `movements.test.ts`.

**Interfaces:**
```ts
// outgoing-store.ts
/**
 * #41 (R535): the live classes written by itself (latest change on their path an
 * `outgoing.reconcile`) with the `ruleId` of a rule the `outgoing.confirm` `operationId` created
 * (`after` live, `before` absent or deleted); sorted by id. [] for any other operation.
 */
export async function ruleClassesOf(store: Store, operationId: string): Promise<MovementClass[]>;
```
- `journal.ts`, `undoOperation`: per un bersaglio `outgoing.confirm`, `undoOne` riceve anche `ruleClassesOf` (import dinamico, come `period-close`) e scrive nella stessa operazione `undo` un cambio per ciascuna (`before`: il record su disco, `after`: `undefined`, cioè cancellato). Sommario: «Annullata: <sommario> Tornano da classificare N uscite della sua regola.» con N > 0. Solo per il bersaglio, non per i dipendenti di una cascata. Il ripristino (annullo dell'annullo) le rimette tutte: è un annullo generico.
- `movements.ts`: `createdDependents` lascia fuori `ruleClassesOf` (così `undoBlockedBy`, `undoDependents` e la riga di comando non le contano); `undoBlockedBy` aggiunge i loro movimenti a `classed`: una voce pagata, una tassa assegnata o un recupero su una di loro blocca tutto (proposta), con gli id come oggi.
- Desktop (proposta): `undone-class` dice in più «Tornano da classificare anche le N uscite che Robin aveva classificato con questa regola.» (N da `ruleClassesOf`, letto prima dell'annullo); il testo di «Ricorda» in `movements.ts:727` non dice più «Si annullano da Notifiche, tutte quelle di un'apertura insieme…» ma «Annullando da Notifiche questa classificazione, tornano da classificare anche quelle.».

- [ ] Test (core): conferma con «Ricorda» su `t1` (controparte K), poi `runOutgoing` scrive `mc-t2` e `mc-t3` con `ruleId: 'rule-t1'` e `mc-t9` di un'altra regola nella stessa `outgoing.reconcile`. `ruleClassesOf(conferma)` → `[mc-t2, mc-t3]`; `undoBlockedBy` e `undoDependents` → `[]` (prima `['mc-t2', 'mc-t3']`). `undoByHand` → `undone`: un'operazione `undo` con i cambi di `mc-t1`, `rule-t1`, `mc-t2`, `mc-t3`; `mc-t9` resta; `planOutgoing` propone `t1`, `t2`, `t3` con motivo `new-counterparty` (non `undone`), e una nuova `runOutgoing` non li riclassifica.
- [ ] Test: una regola chiusa dalla conferma (validTo) torna com'era nello stesso annullo, come oggi.
- [ ] Test: `mc-t2` paga una voce di «Scadenze e pagamenti» → `undoBlockedBy` = `[<id della voce>]`, niente scritto; con una `taxPayment` su `t3`, il suo id.
- [ ] Test: `mc-t2` già tolta con `cancelAutomaticClass` → non è tra quelle dell'annullo e resta cancellata.
- [ ] Test d'annullo: `undoOperation` dell'`undo` rimette `mc-t1`, `rule-t1`, `mc-t2`, `mc-t3`; dopo il primo annullo, l'annullo della `outgoing.reconcile` è `has-dependents` (stessi percorsi), con `cascade` passa.
- [ ] Test: conferma senza «Ricorda» → `ruleClassesOf` `[]` e annullo come oggi; il bersaglio di un altro tipo non cambia niente.
- [ ] Test (desktop): Notifiche annulla la conferma con le classi della regola in un clic, il testo dice «le 2 uscite»; il testo di «Ricorda» nuovo.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(journal): undoing a remembered classification takes back its rule's classes (#41)`.

### Task 3: la restituzione a mano prende il giroconto dell'estratto (#43; aspetta D1, D3; un passo aspetta D2)

**Files:** `packages/core/src/transfers.ts`, `transfer-store.ts`; `apps/desktop/src/notifications.ts`; test `packages/core/test/transfers.test.ts`, `transfer-store.test.ts`, `balances.test.ts`, `apps/desktop/test/notifications.test.ts`.

**Interfaces:**
```ts
// transfers.ts, reconcileTransfers: one input and one output more
input.byHand?: ReadonlySet<string>; // ids of the transfers a `transfer.manual` created (the journal)
{ transfers: TransferDraft[]; completed: Transfer[]; proposals: TransferProposal[];
  /** D2 B: automatic transfers whose money a manual repayment now holds: written deleted. */
  dropped: Transfer[] }
// transfer-store.ts
/** The transfers whose path a `transfer.manual` in force created: «scritte a mano», linked or not. */
function byHandIds(operations: readonly Operation[]): Set<string>;
```
Un record collegato ha `source: 'auto'` come uno di Robin: «scritto a mano» si legge sempre dal giornale (`byHandIds`), mai da `source`.
**Regole (codice):**
- Dopo il controllo delle metà (`half === undefined`) e se il movimento non è in `undone`: `manual` = le restituzioni vive `source: 'manual'` con gli stessi conti e verso (`fromAccountId`, `toAccountId` come per il giroconto), `amount === |tx.amount|`, `|daysBetween(t.date, tx.date)| ≤ TRANSFER_LEG_DAYS` (D1 A), non ancora prese in questo giro; la più vicina per data, poi per `id` (proposta).
- Le gambe: il movimento e, se `legIds` (calcolate come per un giroconto nuovo) ne ha esattamente una, anche quella. Con più gambe nessun collegamento: la riga resta la proposta `several-legs` di oggi, con l'avviso `manual` nel pannello (proposta).
- Il record scritto è la restituzione stessa: `{ ...manual, [side]: tx.id, (gamba), source: 'auto' }`, in `completed`. Data e scopo restano quelli scritti a mano (D3 A; data: proposta). `source: 'auto'` (non `confirmed`): la coppia non diventa ricordata.
- Una restituzione collegata con una gamba sola è una metà come le altre: l'altra gamba la completa al giro dopo (R466).
- (aspetta D2) Un trasferimento vivo `source: 'auto'` che non è in `byHand`, con le stesse condizioni (conti, verso, importo, entro 5 giorni dalla restituzione) e una restituzione a mano non collegata: la restituzione prende le sue gambe come sopra, quel trasferimento va in `dropped`. `runTransfers` scrive tutti e due nella stessa `transfer.reconcile`.
- `cancelAutomaticTransfer`: un trasferimento in `byHandIds` torna `{ ...t senza outTransactionId e inTransactionId, source: 'manual' }` (data e scopo restano), qualunque sia il `before` dell'ultima `transfer.reconcile` (anche dopo la seconda gamba arrivata in un giro successivo): mai cancellato. Sommario «Scollegata una restituzione a mano dai movimenti dell'estratto.».
- Notifiche: «Annulla» su un giro dei giroconti scollega una restituzione collegata (non la toglie) e salta un giroconto tolto da D2 (`unknown-transfer`, come oggi).

- [ ] Test (`transfers.test.ts`): restituzione a mano 30000 da `acc-app-b` ad `acc-app-a` il 2026-03-03; uscita −30000 su `acc-app-b` il 2026-03-05 ed entrata +30000 su `acc-app-a` il 2026-03-05, coppia ricordata `saldo` → `completed` = `[{ ...manual, outTransactionId, inTransactionId, source: 'auto', date: '2026-03-03' }]`, `transfers` e `proposals` vuoti. Coppia mai vista → lo stesso, nessuna proposta.
- [ ] Test: uscita il 2026-03-20 → nessun collegamento (D1 A): come oggi; due restituzioni a mano di 30000 il 03-03 e il 03-04 e un'uscita il 03-05 → prende quella del 03-04; movimento in `undone` → nessun collegamento; due gambe possibili → proposta `several-legs`, nessun collegamento.
- [ ] Test: solo l'estratto di `acc-app-a` (entrata) → collegata con `inTransactionId`; al giro dopo l'uscita la completa come metà; nessun trasferimento nuovo.
- [ ] Test (D3 A): restituzione a mano `saldo`, coppia ricordata `mutuo` → collegata, `purpose: 'saldo'`.
- [ ] Test (senza IBAN, R517, il caso della banca di user1): uscita ed entrata senza IBAN, con il nome di user1 (proprietario del gruppo) nelle due controparti, entro `NAME_LEG_DAYS` → collegate tutte e due alla restituzione; con un solo estratto nessuna candidata e nessun collegamento (limite).
- [ ] Test (aspetta D2): trasferimento automatico `tr-x` del 2026-03-04 con le due gambe e la restituzione del 03-03 → la restituzione prende le gambe, `dropped` = `[tr-x]`; un trasferimento `confirmed` uguale non è toccato; una restituzione già collegata (in `byHand`, `source: 'auto'`) e una seconda restituzione a mano uguale del 03-04 → `dropped` vuoto, niente cambia.
- [ ] Test (`transfer-store.test.ts`): `runTransfers` scrive il collegamento in una `transfer.reconcile`; `loadAccountBalances` ha un solo `giroconto` di 30000 tra B e A (prima 60000 con il giroconto in più); `undoOperation` della `transfer.reconcile` rimette la restituzione `manual` senza movimenti (e `tr-x` vivo, D2); `cancelAutomaticTransfer(<id della restituzione>)` la rimette `manual` (non cancellata) e il movimento torna una proposta `undone`; l'annullo della `transfer.cancel-auto` la ricollega. Entrata collegata in un giro, uscita che la completa nel giro dopo, poi `cancelAutomaticTransfer` → di nuovo `manual` senza movimenti, non cancellata.
- [ ] Test (desktop): «Annulla» in Notifiche su un giro con una restituzione collegata la lascia nel Saldo tra conti come «Restituzione registrata a mano».
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(transfers): a repayment recorded by hand takes its statement transfer (#43)`.

### Task 4: l'F24 proprio esce dalle voci da chiarire (#46; il caso del gruppo aspetta D4)

**Files:** `packages/core/src/balances.ts`; `scripts/estratti.test.mjs` (conteggi `toSplit` se cambiano); test `packages/core/test/balances.test.ts`, `apps/desktop/test/balances-data.test.ts`.

**Interfaces:** nessuna nuova. In `accountBalances`, ramo `c.apartmentId === payer` e `c.f24 === true` con `c.imu === undefined`: niente `toSplit`, salvo (D4 B) quando `input.imuYears` ha un anno vivo dell'appartamento che paga per l'anno di `tx.date` il cui `f24Group` ha anche un altro appartamento vivo, e l'F24 non ha una `taxPayment` viva né paga una voce (`input.payables`, nuovo campo facoltativo di `BalanceInput`: `Pick<Payable, 'paid' | 'deleted'>[]`, letto da `loadAccountBalances`). Con `imu` tutto come oggi (motivo della rata). Intestazione di `balances.ts` aggiornata («an F24 of X itself is listed in `toSplit`…»).

- [ ] Test: il caso di `balances.test.ts:272` (F24 proprio `t-f24-b` senza rata, nessuna IMU) → `toSplit` `[]`; le coppie invariate.
- [ ] Test (aspetta D4): A e B nello stesso gruppo IMU 2026, F24 proprio di A del 2026-06-16 senza rata → resta in `toSplit` (senza `imu`); lo stesso con una `taxPayment` (cedolare 45000) o una voce pagata con quel movimento → esce; A solo nel suo gruppo 2026 → esce; un F24 del 2025 con il gruppo solo nel 2026 → esce.
- [ ] Test: con `imu` e rata non pagata il motivo resta (`imu-da-riconciliare`, `imu-importo-mancante`); `waitingItems` conta uno di meno; desktop `balancesView(...).pending` scende da 1 a 0 per l'F24 proprio.
- [ ] Test d'annullo (la scrittura è la conferma): `undoOperation` della `outgoing.confirm` con `f24` → nessuna classe, l'F24 è di nuovo una proposta `p-f24-`, `toSplit` `[]`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(balances): an F24 confirmed for its own apartment is no item to clear (#46)`.

### Task 5: riassegnare un F24 confermato, dicendo prima che cosa cambia (#63)

**Files:** `packages/core/src/balances.ts`, `outgoing-store.ts`, `index.ts`, `commands/messages.ts`; `apps/desktop/src/taxes-data.ts`, `taxes.ts`, `notifications.ts`; test `packages/core/test/balances.test.ts`, `outgoing-store.test.ts`, `apps/desktop/test/taxes-data.test.ts`, `taxes.test.ts`, `notifications.test.ts`.

**Interfaces:**
```ts
// balances.ts (pure)
/** What `second` owes `first` (ids by compareText); negative when `first` owes. */
export interface PairChange { first: string; second: string; before: Cents; after: Cents }
/** The pairs whose signed amount differs between two balances (absent: 0), sorted. */
export function balanceChanges(before: AccountBalances, after: AccountBalances): PairChange[];

// outgoing-store.ts
export interface F24Reassign {
  from: string; to: string;          // apartments of the class, before and after
  balance: PairChange[];             // accountBalances with the class changed in memory
  /** It is then the payer's own: `assignImuF24` takes it. */
  imuAssignable: boolean;
}
type F24Refusal = 'inconsistent-store' | 'unknown-f24' | 'unknown-apartment'
  | 'imu-assigned' | 'tax-assigned' | 'payable-linked' | 'recovery-linked';
export async function previewF24Reassign(
  store: Store, input: { transactionId: string; apartmentId: string },
): Promise<{ status: 'preview'; changes: F24Reassign } | { status: 'unchanged' } | { status: 'refused'; reason: F24Refusal }>;
/** #63: `mc-<transactionId>` (a live class `f24`) with `apartmentId`, in one `f24.reassign` operation. */
export async function reassignF24(
  store: Store, input: { transactionId: string; apartmentId: string },
  profileId: string, clock: () => string, newId: () => string,
): Promise<{ status: 'reassigned'; operationId: string; changes: F24Reassign } | { status: 'unchanged' } | { status: 'refused'; reason: F24Refusal }>;
```
- Rifiuti (proposta, tutti senza scrivere): `unknown-f24` (nessuna classe viva `f24` sul movimento), `unknown-apartment`, `imu-assigned` (la classe ha `imu`: si toglie prima dalla rata), `tax-assigned`, `payable-linked`, `recovery-linked` (`taxPaymentsUsing`, `payablesUsing`, `recoveriesUsing`). Stesso appartamento: `unchanged`. Sommario «Riassegnato un F24 di € X del <data> da <A> a <B>.».
- Schermata (proposta): in «Tasse», sulle righe F24 senza rata né parti (`debit.f24 && parts.length === 0 && other === undefined`) un secondo pulsante «Cambia appartamento». Il pannello ha «Appartamento *» e sotto «Che cosa cambia», riletto a ogni scelta da `previewF24Reassign`: una riga per coppia («Saldo tra conti: Appartamento B deve € 600,00 ad Appartamento A (prima € 0,00).»), «L'F24 passa nelle tasse di Appartamento B.», e se `imuAssignable` «Potrà essere assegnato a una rata dell'IMU in «Scadenze e pagamenti».». Pulsante «Cambia»; toast con «Annulla»; Notifiche annulla `f24.reassign` (`undone-change`). Un rifiuto ha la sua frase (`imu-assigned`: «Questo F24 è su una rata dell'IMU: toglilo prima dalla rata (Notifiche).»).

- [ ] Test (`balances.test.ts`): `balanceChanges` di due saldi con una coppia nuova, una sparita, una invariata e una che cambia verso → solo le tre che cambiano, con il segno giusto.
- [ ] Test (core): F24 −60000 dal conto di A, confermato per A → `previewF24Reassign` verso B: `{ from: 'app-a', to: 'app-b', balance: [{ first: 'app-a', second: 'app-b', before: 0, after: 60000 }], imuAssignable: false }`, niente scritto; `reassignF24` → classe con `apartmentId: 'app-b'`, `kind`/`f24` invariati, `loadAccountBalances` dice che B deve 60000 ad A, `changes` uguale all'anteprima.
- [ ] Test: confermato per B → verso A: `before: 60000, after: 0`, `imuAssignable: true`; dopo, `assignImuF24` lo accetta (prima `not-imu-candidate`).
- [ ] Test: rifiuti `imu-assigned`, `tax-assigned`, `payable-linked`, `unknown-f24` (movimento senza classe, o classe non `f24`), `unknown-apartment`; stesso appartamento `unchanged`; niente scritto in ogni caso.
- [ ] Test d'annullo: `undoOperation` del `f24.reassign` rimette l'appartamento di prima; dopo un `assignImuF24` sulla classe riassegnata l'annullo è `has-dependents`.
- [ ] Test (desktop): il pulsante c'è solo sulle righe F24 senza rata né parti; il testo «Che cosa cambia» segue la scelta; il toast ha «Annulla»; Notifiche lo annulla.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(taxes): a confirmed F24 can change apartment, saying first what changes (#63)`.

### Task 6: entrare in un gruppo F24 con una rata pagata (#56; l'annullo aspetta D5)

**Files:** `packages/core/src/imu.ts`, `imu-store.ts`, `movements.ts`, `index.ts`; `apps/desktop/src/payables-data.ts`, `payables.ts`, `notifications.ts`; test `packages/core/test/imu-store.test.ts`, `apps/desktop/test/payables-data.test.ts`, `payables.test.ts`.

**Interfaces:** usa `PairChange` e `balanceChanges` del Task 5.
```ts
// imu.ts
export interface ImuRateChange {
  f24Group: string; year: string; rateIndex: number;
  paid: Cents;                                            // the F24 on the rate
  before: { status: ImuRateStatus; expected?: Cents };
  after: { status: ImuRateStatus; expected?: Cents };
}
// imu-store.ts
/**
 * #56: what `setImuYear(input)` would change in the rates that have their F24 (expected or
 * status) and in Saldo tra conti (`balanceChanges`), computed with the year replaced in memory.
 * Writes nothing; both empty when nothing changes.
 */
export async function imuYearEffects(
  store: Store, input: SetImuYearInput,
): Promise<{ rates: ImuRateChange[]; balance: PairChange[] }>;
// SetImuYearResult 'saved': `changed?: { rates: ImuRateChange[]; balance: PairChange[] }` (only when not empty)
```
- `setImuYear` non cambia regole: accetta come oggi e riporta `changed`. Vale per l'ingresso in un gruppo e anche per un importo cambiato su una rata che ha il suo F24 (proposta: stessa lettura).
- (aspetta D5) `undoBlockedBy` di `imu.expected`: quando `before` era nello stesso gruppo e anno di `after` (cambio del numero di rate) `imuDependents` come oggi; quando l'operazione aveva fatto entrare l'appartamento nel gruppo, bloccano solo le classi del gruppo d'arrivo la cui ultima scrittura (`latestOperationByPath`) viene dopo l'operazione da annullare nel giornale, cioè un F24 messo sulla rata dopo l'ingresso. `saveImuYear` dà allora `undo` e dice «Si annulla da Notifiche.».
- Schermata (proposta): «Salva» di «IMU dell'anno» chiama prima `imuYearEffects`; se non è vuoto il pannello mostra l'avviso e il pulsante diventa «Salva lo stesso». Avviso: «La rata 1 del 2026 ha già il suo F24 (€ 800,00): l'atteso passa da € 800,00 a € 1.000,00 e la rata diventa «da riconciliare» (prima «pagata»).» più una riga per coppia del saldo, come al Task 5. Parole degli stati: «pagata», «da riconciliare», «senza importo atteso» (`importo-mancante`).

- [ ] Test (core): A (rata 1: 50000) e B (30000) nel gruppo `app-a-app-b` 2026, F24 −80000 di A sulla rata 1 → `pagata`. `imuYearEffects` per C (rata 1: 20000, stesso gruppo) → `rates: [{ rateIndex: 1, paid: 80000, before: { status: 'pagata', expected: 80000 }, after: { status: 'da-riconciliare', expected: 100000 } }]`, `balance: [{ first: 'app-a', second: 'app-b', before: 30000, after: 0 }]`; `setImuYear` → `saved` con lo stesso `changed`.
- [ ] Test: F24 −100000 (pagava anche C) → prima `da-riconciliare` con atteso 80000, dopo `pagata` con 100000; `balance` = `[{ first: 'app-a', second: 'app-b', before: 0, after: 30000 }, { first: 'app-a', second: 'app-c', before: 0, after: 20000 }]`.
- [ ] Test (limite dell'1%, R135): F24 −80800 con atteso 80000 resta `pagata` (incluso); con −80801 `da-riconciliare`.
- [ ] Test: ingresso in un gruppo senza F24 → `changed` assente; importo di A da 50000 a 60000 con l'F24 sulla rata → `changed.rates` con `expected` 80000 → 90000.
- [ ] Test d'annullo (aspetta D5): l'annullo dell'ingresso di C → `undoBlockedBy` `[]`, `undoOperation` riporta la rata `pagata` a 80000; l'annullo di un cambio del numero di rate in un gruppo con F24 resta rifiutato come oggi; C entra, poi l'F24 è assegnato alla rata, poi l'annullo dell'ingresso → rifiutato con l'id della classe.
- [ ] Test (desktop): il primo «Salva» con effetti non scrive e mostra l'avviso; «Salva lo stesso» scrive; senza effetti si salva al primo clic; il toast ha «Annulla» (D5 A).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(imu): warn when an apartment joins a group whose rate is paid (#56)`.

### Task 7: «Ricorda» per l'F24 dell'IMU (#58)

**Files:** `packages/core/src/imu-store.ts`; `apps/desktop/src/payables-data.ts`, `payables.ts`, `demo-data.ts`; test `packages/core/test/imu-store.test.ts`, `apps/desktop/test/payables-data.test.ts`, `payables.test.ts`.

**Interfaces:**
```ts
// imu-store.ts
export interface ImuF24ToAssign { /* … */
  /** #58: the group (and open rate) a learnt IMU rule suggests (`imuSuggestionOf`). */
  suggested?: { f24Group: string; year?: string; rateIndex?: number };
}
// payables-data.ts
export async function assignF24(
  io: PayablesIo,
  input: { transactionId: string; group: string; year: string; index: number; remember: boolean },
): Promise<ActionOutcome>;
```
- `loadImuF24sToAssign` calcola `suggested` con `imuSuggestionOf(tx, payerKeyOf(tx.counterparty), { imuRules, imuYears, classes, transactions })` per ogni F24 elencato.
- Schermata (proposta): nel pannello «Assegna F24» una casella «Ricorda» accesa: «Ricorda il gruppo: i prossimi F24 di questo conto con la stessa controparte saranno proposti per questa rata, sempre da confermare. Si toglie da Impostazioni.»; spenta, `rememberRule: false`. Un F24 della lista con `suggested.f24Group` uguale al gruppo della rata (e `rateIndex` uguale, se c'è) è scelto già, con «· riconosciuto da Robin» nell'opzione; con più F24 suggeriti nessuno è scelto. `rule-conflict-dates`: «Per questo conto è già ricordato un altro gruppo da una data uguale o successiva: togli la spunta «Ricorda» e assegna solo questo F24.».

- [ ] Test (core): dopo `assignImuF24` con `rememberRule: true` su un F24 del 2026-06-16, un secondo F24 della stessa controparte e conto del 2026-12-16 è in `loadImuF24sToAssign` con `suggested: { f24Group: 'app-a-app-b', year: '2026', rateIndex: 2 }`; senza regola, `suggested` assente.
- [ ] Test d'annullo: `undoOperation` dell'`imu.assign` con la regola → classe senza `imu` (o cancellata se era una proposta) e `imur-<tx>` cancellata; il secondo F24 non ha più `suggested`.
- [ ] Test (desktop): `assignF24` manda `rememberRule: true` con la casella accesa (predefinita) e `false` spenta; il pannello sceglie l'F24 suggerito tra due; il rifiuto `rule-conflict-dates` ha la sua frase. `demo-data.ts`: un F24 suggerito nell'esempio.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(payables): «Ricorda» on the F24 of an IMU rate, ticked (#58)`.

### Task 8: la Guida

**Files:** `docs/wiki/06-riconciliazione.md`, `07-uscite-e-giroconti.md`, `09-tasse-e-scadenze.md`, `13-annullare-e-riparare.md`, `00-domande-frequenti.md`.

- [ ] 06: «Non è questa bolletta». 07: annullare una classificazione con «Ricorda» toglie anche le uscite della regola (#41); la restituzione a mano che prende il giroconto dell'estratto (#43, D1–D3). 09: l'F24 proprio e le voci da chiarire (#46, D4); «Cambia appartamento» di un F24 (#63); l'avviso dell'IMU con una rata pagata (#56); «Ricorda» e l'F24 riconosciuto (#58). 13: un solo «Annulla» per conferma e regola. 00: «Robin mi propone la bolletta sbagliata» e «Ho registrato a mano una restituzione e poi è arrivato l'estratto». `pnpm lint`, `pnpm test` (`guide.test.ts`); commit `docs(wiki): guide for plan 100`.

### Task 9: registro e prova

- [ ] R540 in `docs/progress.md`: le sette risposte di R535, le risposte a D1–D5, le scelte «(proposta)» di questo piano, i limiti (sotto), `DATA_FORMAT` invariato (15) con il perché. Risposte del coordinatore in `RICHIESTE-AL-BACKEND.md`: R-G18 (restituzione a mano, F24 propri), R-G19 («Non è questa bolletta», le uscite di una sola regola, F24 confermato per un altro appartamento), R-G22 (entrare in un gruppo con una rata pagata), R-G23 («Ricorda»). `git add`, `pnpm data:check`; commit `docs: R540, plan 100`.
- [ ] Prova sulla copia `robin-prova` con un estratto di prova: una bolletta scartata, una conferma con «Ricorda» annullata, una restituzione a mano collegata, un F24 riassegnato, l'avviso IMU, un F24 riconosciuto; esito nella pagina di avanzamento.

## Review Focus

- **Restituzione collegata e poi scollegata (#43):** `transfer.cancel-auto` e l'annullo della `transfer.reconcile` rimettono la restituzione a mano, mai la cancellano (test del Task 3); i dati scritti a mano non si perdono.
- **Le due gambe in un giro solo, o una alla volta (#43):** un solo trasferimento con l'importo una volta, mai un giroconto nuovo accanto alla restituzione (test del Task 3).
- **Annullo e ripristino della conferma con regola (#41):** il ripristino rimette tutte le classi; una classe con una voce pagata o una tassa blocca tutto, prima di scrivere; l'annullo successivo della `outgoing.reconcile` chiede la cascata (test del Task 2).
- **Proposta scartata e altri dati sullo stesso addebito (#39):** un'altra bolletta resta abbinabile, un avviso condiviso sparisce intero, l'annullo ripropone la stessa coppia (test del Task 1).
- **Saldo tra conti dopo una riassegnazione o un ingresso IMU (#63, #56):** l'anteprima e il risultato scritto dicono le stesse cifre (`changes` uguale all'anteprima, test dei Task 5 e 6); il limite dell'1% sui due lati (F24 −80800 con atteso 80000 resta `pagata`).
- **TZ:** le date dei test sono quelle dei movimenti e dei record, mai l'orologio locale; `TRANSFER_LEG_DAYS` con `daysBetween` intero.

## Limiti (da scrivere in R540)

- Un'app senza il piano 100 sull'altro computer ripropone le bollette scartate e non collega le restituzioni, finché non si aggiorna (nessun dato rotto).
- Con più gambe possibili la restituzione a mano non si collega da sola: il pannello del giroconto avvisa come oggi.
- Senza IBAN nei giroconti (la banca di user1, R517) un movimento è un giroconto solo con l'altra gamba: con un solo estratto importato la restituzione non si collega, finché non arriva l'altro.
- Dopo l'annullo di una conferma con «Ricorda» (#41), l'annullo dell'intera apertura che aveva classificato quelle uscite chiede la cascata (`has-dependents` anche dalla riga di comando).
- Una restituzione collegata ha `source: 'auto'`: ripetere la stessa restituzione a mano dalla riga di comando ne scrive una nuova (il controllo «già registrata» guarda solo quelle `manual`).
- «Non è questa bolletta» e «Cambia appartamento» non hanno un comando nella riga di comando.
- Un F24 su una rata dell'IMU, o con parti di tasse, non si riassegna: si toglie prima.
