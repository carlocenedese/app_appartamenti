# Piano 99: conguaglio, saldi parziali (decisioni del 13 e 14 dicembre)

**Goal:** programma dei lavori del 13 dicembre 2026, Fase 2 (#29, #28, #31). Decisioni: R535 in `docs/progress.md` e le risposte di user1 del 14 dicembre E1–E8 (sotto). Richieste di partenza: R-G12 (saldo in parte, saldo di chi esce) e R-G13 (eccedenza nel supplementare) in `docs/design/RICHIESTE-AL-BACKEND.md`; regole R428, R430, R359 (quinto giro), B5.

**Risposte di user1 (14 dicembre 2026), regole di calcolo vincolanti:**
- **E1 (#28):** un conguaglio supplementare fatto solo di eccedenza d'affitto spostata nei mesi chiusi (un credito dell'inquilino, oggi rifiutato con `no-supplementary`) si segna come ogni altro supplementare.
- **E2 (#29):** un importo parziale sopra quello che resta è rifiutato («più di quanto resta (€ X)»); un pagamento in più si registra come pagamento, non come saldo.
- **E3 (#29):** i saldi parziali valgono ovunque: debiti e crediti dell'inquilino (user1 che rimborsa a rate), principale e supplementare; ogni segno si somma ai precedenti fino al totale; il periodo è «saldato» solo quando il totale è raggiunto.
- **E4:** la colonna «Residuo» del Conguaglio resta com'è (dovuto meno pagamenti di conguaglio, R428 (5)); i segni non la cambiano. Quello che resta da segnare si vede nel pannello «Segna un saldo» e nei passi («Saldato: n/m» conta solo chi è segnato del tutto). La domanda aperta #32 «saldato senza pagamento» resta aperta: non si tocca.
- **E5 (#31):** se la caparra non copre tutto, caparra e interessi legali pagano prima il conguaglio, poi le trattenute. Esempio: caparra 500, interessi 2, conguaglio 550, trattenute 30 → coperti 502 del conguaglio; restano 48 di conguaglio e 30 di trattenute.
- **E6 (#31):** caparra trattenuta tutta (nessun bonifico): un pulsante «Caparra trattenuta» nel prospetto registra la restituzione a € 0 e il saldo coperto, annullabile.
- **E7 (#31):** se il periodo di uscita non è chiuso quando la caparra è restituita, il saldo coperto si scrive da solo alla chiusura del periodo.
- **E8 (#31):** coperto = caparra + interessi − trattenute − soldi bonificati davvero (conta il bonifico, non il totale del prospetto); l'ordine è quello di E5.
- **R535 #31:** la restituzione segna il saldo del tutto solo se la caparra copre tutto; altrimenti la parte coperta è un saldo parziale e la differenza resta da versare (esempio di user1: deve 550, caparra 500, restano 50).

**Che cosa c'è oggi (lettura del codice):**
- **Segni.** `markTenantSettled` (`packages/core/src/period-close.ts`) scrive un solo elemento per inquilino in `settled` (principale: `amount` = `mainRemaining` del momento, `flatCollected`) o in `supplementarySettled` (`amount` = il *livello* del supplementare, sostituito a ogni nuovo segno). Rifiuti `no-supplementary`, `use-supplementary` (con `amount`). Passa da `changeClose`, che scrive una sua operazione. Nessun importo in ingresso.
- **Saldo dell'inquilino.** `tenantBalance` (`closing.ts`) legge i segni con `marksOf` (`.find`: uno per chiusura); un segno principale qualunque vuol dire «saldato» (`mainRemaining` 0). `prior` somma i segni delle chiusure di prima (periodo riaperto, G). Chiamato da `closingOf`, `markTenantSettled`, `markFlatChecked`, `closedPeriodLines` (`deposit.ts`).
- **#28.** Nel ramo del supplementare `markTenantSettled` costruisce `now` senza `excessMoved`; `closingOf` e `closedPeriodLines` lo passano da `input.excessMoved` (`loadExcelInput`, `excel-store.ts:96`), non da `rentCredits` (che è il «Canone versato in più», B5 c). Anche il `left` di `use-supplementary` viene dallo stesso `ledger` e si sposta. La scorciatoia della schermata è in `settlement-data.ts:186-188`.
- **Schermata.** `settlementView` (`settlement-data.ts`) dà `settle: { main, supplementary }`; `markSettled` fa due chiamate (principale, poi supplementare) senza restituire `undo`; il pannello (`settlePanel` in `settlement.ts`) ha inquilino e data, niente importo. Chi esce con un credito (`state === 'deposit'`) non è nel pannello (R428 (6)).
- **Caparra.** Non esiste un'operazione «restituzione»: il bonifico in uscita si conferma come pagamento `caparra` (o `split` caparra + conguaglio) con `confirmTenantOutgoing` (`outgoing-store.ts`, operazione `outgoing.tenant`); `recordManualPayment` scrive solo `canone`. `depositChecks.returned` è la somma dei `caparra` negativi; `loadDepositReturn` con `held <= 0` dà `already-returned`, con un ritorno già fatto `partial-return`. Le trattenute scritte nel prospetto non si salvano (`takeover.ts`, «Non viene salvata»; R535 #20 le lascia così). Il prospetto si vede nella scheda di chi esce (`depositCard` in `takeover.ts`, dati da `depositStatement` in `takeover-data.ts`); gli Inquilini leggono `returned` (`tenants-data.ts:210`).
- **Annullo.** `commitChange` accetta più `changes` in un'operazione (`split` lo fa già); `undoOperation` le riporta tutte. Un'operazione più recente sullo stesso file (`periodClose`) è un dipendente: senza `cascade` l'annullo è rifiutato `has-dependents`. `refuseClosingUndo` guarda ogni cambio di `periodClose`; con la chiusura già viva fa `continue`.
- **Formato.** `DATA_FORMAT` 14 (`version.ts`); l'impronta di `docs/schemas` è in `packages/core/test/data-format.test.ts`; gli schemi si rigenerano con `pnpm schemas:export` (come nel commit f6102b05 del piano 95).

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom), CLI `scripts/estratti.mjs`. Nessun Rust, Python o dipendenza nuova. **`DATA_FORMAT` sale da 14 a 15** (Task 1), una volta sola per tutta la fase (#81): `user1 approva prima dell'unione`; dopo, un'app di formato 14 apre la cartella in sola lettura, quindi i due computer si aggiornano insieme.

## Global Constraints

- Nessuna regola di calcolo oltre R535 ed E1–E8. I task segnati «Aspetta Dn» partono dopo la risposta di user1; le asserzioni con gli importi si scrivono dalla risposta (qui con l'opzione consigliata).
- Le parti segnate «(proposta)» sono scelte d'interfaccia: si scrivono nel Ruling R537.
- Metodo del progetto: test che falliscono con valori scritti a mano, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task; i file di test toccati anche con `TZ=America/Los_Angeles` e `TZ=Pacific/Auckland`. Revisore distinto per task, fino a 5 giri. Dati inventati soltanto (`user1`, «Appartamento A», «Inquilino Uno»).
- Importi nei test in centesimi: 55000 è € 550,00.
- Ogni scrittura ha il suo test d'annullo (`undoOperation`), e quelle automatiche di #31 stanno **nella stessa operazione** della restituzione (o della chiusura, E7): un solo «Annulla» toglie tutte e due.
- I campi nuovi delle viste sono facoltativi, così le viste scritte a mano nei test e in `demo-data.ts` non si rompono al `typecheck`.
- E4: `remaining` di `TenantRow` («Residuo»), `paid` e `settlementStatus` non cambiano in nessun task; #32 non si tocca.

## Lettura di E5 ed E8 (del coordinatore, da confermare con D1)

E8 preso alla lettera (trattenute prima) dà nell'esempio di E5 500 + 2 − 30 − 0 = 472, non 502: le due risposte insieme si leggono così. **Debito dell'inquilino:** quello che Robin tiene (caparra + interessi − bonificato) paga prima il conguaglio, poi le trattenute (E5); conta il bonifico vero (E8). Coperto = min(conguaglio, max(0, caparra + interessi − bonificato)). Le trattenute non servono: per questo non salvarle (R535 #20) non dà problemi. **Credito dell'inquilino:** E5 non dice niente; si applica E8: coperto = max(credito, min(0, caparra + interessi − trattenute − bonificato)). Qui le trattenute servono, e quelle scritte a mano non sono salvate: D2.

## Domande per user1 prima di partire

**Risposte di user1 del 14 dicembre 2026: tutte il consiglio di ogni domanda** (D1 A, D2 A, D3 B «uscita e poi il suo supplementare», D4 A, D5 A). I task che aspettavano partono con l'opzione A.

**D1 (#31) Debito dell'inquilino: E5 ed E8 insieme.** Tre casi, conguaglio € 550, interessi € 2, «Zanzariera» € 30.
1. Caparra € 500, nessun bonifico (il tuo esempio di E5).
2. Caparra € 500, deve € 550, niente interessi né trattenute, nessun bonifico (il tuo esempio di R535).
3. Caparra € 1.000; il prospetto dice «Saldo, da bonificare € 422», ma bonifichi € 500.
- A. Prima il conguaglio, sempre (E5): 1. coperti € 502, restano € 48 e la zanzariera; 2. coperti € 500, restano € 50; 3. coperti € 502, restano € 48 di conguaglio e la zanzariera.
- B. Prima le trattenute (E8 alla lettera): 1. coperti € 472, restano € 78; 2. come A; 3. coperti € 472, restano € 78.
- Consiglio: A (è il tuo esempio di E5; B lo contraddice nel caso 1).

**D2 (#31) Credito dell'inquilino che esce: le trattenute scritte a mano nel prospetto.** Esempio: caparra € 1.000, conguaglio a favore dell'inquilino € 200, «Zanzariera» € 30 scritta nel prospetto; il prospetto dice «Saldo, da bonificare € 1.170». Il bonifico arriva più tardi in Movimenti, e lì Robin non sa più della zanzariera (le trattenute non si salvano, R535 #20).
- A. Robin conta solo le voci che calcola lui (periodi chiusi prima, recuperi, canone versato in più). Con € 1.170 bonificati segna € 170 del credito; i € 30 restano «da restituire» e li segni tu con «Segna un saldo». Per questo chi esce con un credito, **dopo** la restituzione, torna nel pannello «Segna un saldo» con quello che resta: cambia la tua scelta R428 (6) («non compare») per il tempo dopo la restituzione. Non segna mai più di quanto hai bonificato; con € 1.000 bonificati (solo la caparra) non segna niente: restano € 200.
- B. Come A, ma confermando il bonifico in Movimenti Robin chiede «Trattenute scritte nel prospetto» (un importo, facoltativo): con € 30 segna tutti i € 200.
- C. Il bonifico paga prima il credito: con qualunque bonifico da € 200 in su il credito è segnato tutto. Le trattenute non servono, ma con € 1.000 bonificati (solo la caparra) il credito risulta pagato.
- Consiglio: A (nessun dato nuovo, nessun segno più alto del bonifico).

**D3 (#31) Quale conguaglio paga la caparra.** Il prospetto può avere più righe di conguaglio: il conguaglio del periodo di uscita, il suo supplementare (costi arrivati dopo la chiusura) e il conguaglio di un periodo chiuso prima e non ancora segnato saldato. Esempio: caparra € 500, «Conguaglio bollette» del periodo di uscita € 400, «Conguaglio supplementare 2025-26» € 50, «Conguaglio 2024-25 non saldato» € 100, nessun bonifico.
- A. Solo il conguaglio del periodo di uscita: € 400 segnati; supplementare e 2024-25 sono trattenute (€ 100 coperti, € 50 da chiedere; i segni li fai tu).
- B. Il conguaglio del periodo di uscita e poi il suo supplementare: € 400 + € 50 segnati; il 2024-25 è una trattenuta (€ 50 coperti, € 50 da chiedere; il segno lo fai tu).
- C. Tutte le righe di conguaglio, dalla più vecchia: 2024-25 € 100, poi uscita € 400; il supplementare resta (€ 50 da chiedere).
- Consiglio: B (una chiusura sola, quella del periodo di uscita: è «il saldo del conguaglio di chi esce» di R535).

**D4 (#29, #31) Pagamenti di conguaglio e segni parziali.** Oggi il prospetto toglie «Conguaglio già versato» finché il principale non è segnato; il segno completo vale come «pagato» e i pagamenti smettono di contare. Il segno invece non guarda i pagamenti (R430 (2), E4). Con i parziali ci sono due casi.
1. Conguaglio € 550; arriva un pagamento di conguaglio di € 300 e lo segni anche come saldo parziale di € 300. Il prospetto di oggi direbbe «Conguaglio bollette» € 250 e «già versato» − € 300: un credito di € 50 che non c'è.
2. Conguaglio € 550, già versati € 100 (nessun segno), caparra € 300, nessun bonifico: restano da versare € 150.
- A. Un segno, anche parziale, vale come «già versato»: da quando c'è, i pagamenti non si tolgono più (come il segno completo oggi). Caso 1: resta € 250. Caso 2: il segno della caparra conta caparra e pagamenti insieme, € 400 segnati, restano € 150 (quello che l'inquilino deve davvero); se la caparra copre i € 450 netti il segno è del tutto.
- B. I pagamenti si tolgono solo per quanto supera i segni. Caso 1: resta € 250. Caso 2: € 300 segnati, restano € 250 da segnare, di cui € 100 già arrivati (li segni tu, come oggi).
- Consiglio: A (la regola di oggi del segno completo, estesa ai parziali).

**D5 (#29) Il dovuto che scende dopo un saldo parziale.** Conguaglio € 550 con € 300 di forfait mancante alla chiusura (H); segni un parziale di € 300; poi l'inquilino paga il forfait mancante e il dovuto scende a € 250.
- A. Il principale resta aperto con € 50 «da restituire»: il periodo non è «saldato» finché non li segni (o non tornano con la caparra).
- B. Il principale conta come saldato; i € 50 diventano un credito nel supplementare.
- C. Il principale conta come saldato e i € 50 non si vedono.
- Consiglio: A (nessun importo nascosto; il conto resta quello di `remaining`).

**Task in attesa:** Task 4, 5, 6 e 7 aspettano D1–D4 (cambiano le asserzioni e `depositCovers`/`depositMarks`); in Task 1 solo il test di D5 e la riga «già versato» del prospetto (D4) aspettano, in Task 3 solo il test di R428 (6) (D2). Task 1 (il resto), 2 e 3 partono subito; Task 8 e 9 alla fine.

---

### Task 1: saldi parziali nel core, formato 15 (#29; E2, E3)

**Files:** `packages/core/src/model.ts`, `version.ts`, `closing.ts`, `period-close.ts`, `deposit.ts`, `commands/periods.ts`, `commands/messages.ts`; `docs/schemas/periodClose.json` (da `pnpm schemas:export`); `scripts/estratti.mjs`, `scripts/estratti-aiuto.mjs`; test `packages/core/test/period-close.test.ts`, `deposit-closed.test.ts`, `model.test.ts`, `data-format.test.ts`, `closing-model.property.test.ts`, `scripts/estratti-funzioni.test.mjs`.

**Interfaces:**
```ts
// model.ts, PeriodSettledSchema: several entries per tenant on one closing, oldest first.
partial: z.literal(true).optional(),   // #29 (E3): part of the main; the entry without it settles the main
deposit: z.literal(true).optional(),   // #31: written by the return of the deposit (Task 5–7)
// model.ts, SupplementarySettledSchema: several entries per tenant; each `amount` is what that
// mark settled (before: the level, replaced). One old entry reads the same (sum of one).
deposit: z.literal(true).optional(),
// version.ts
export const DATA_FORMAT = 15; // 15: plan 99 (R535 #29, #31): partial and deposit of a mark, several per tenant.

// closing.ts
export interface TenantLedger { /* … */
  /** #29: the partial main marks of this closing (signed); 0 once the main is settled. */
  mainMarked: Cents;
}
export interface ClosingRow { /* … */ mainMarked: Cents }

// period-close.ts
export function markTenantSettled(
  store: Store,
  input: Query & {
    tenantId: string; on: string; transactionId?: string; supplementary?: boolean;
    /** #29: what was received or given back, positive; absent: all that is left (as today). */
    amount?: Cents;
  },
  profileId: string, clock: () => string, newId: () => string,
): Promise<MarkCloseResult>;
// MarkCloseResult, new refusals:
| { status: 'refused'; reason: 'invalid-amount' }                // not a safe integer above 0
| { status: 'refused'; reason: 'over-remaining'; left: Cents }   // E2: more than what is left (signed)
```

**Regole (codice):**
- `marksOf`: per ogni chiusura `part` = somma dei principali `partial`, `main` = l'elemento senza `partial` (il suo `amount` è quello che dichiarava *quel* segno), `sup` = somma dei supplementari; `prior` somma `part + main.amount + sup`. In `tenantBalance`: `owed` toglie anche `part`; `mainRemaining` = `main` ? 0 : snapshot + extra − forfaitPaid − prior − part (nessun taglio sotto zero, D5 A: se il dovuto scende dopo un parziale, il resto diventa «da restituire»); `mainMarked` = `part` senza `main`, altrimenti 0. `status` invariato (un parziale lascia `da-saldare` o `differenza`).
- Un parziale non scrive `flatCollected`: il forfait «da verificare» resta legato al segno completo, come oggi (`lastFlat` legge solo `main.flat`).
- `markTenantSettled`, principale: `left` = `ledger.mainRemaining`. Senza `amount` (o con `|amount| = |left|`): segno completo `{ amount: left, flatCollected }` come oggi. Con `|amount| < |left|`: `{ amount: sign(left) · amount, partial: true }` aggiunto. Con `|amount| > |left|`, o `left` 0: `over-remaining`. Principale già completo: senza `amount` come oggi (data e movimento, oppure `use-supplementary`); con `amount`, `use-supplementary` se resta supplementare, altrimenti `over-remaining` con `left` 0.
- Supplementare: `left` = `supplementary − supplementarySettled`; 0 è `no-supplementary`; senza `amount` si aggiunge `{ amount: left }`; con `amount` come il principale (mai `partial`: il supplementare non decide lo stato).
- `closedPeriodLines` (`deposit.ts`): `marked` si somma su più elementi (nessun `.find`); `paid` («Conguaglio già versato») va a 0 anche con `mainMarked !== 0` (D4 A); `closeMarks` dà ogni inquilino una volta; CLI `conguaglio-supplementare`: `settled` = `!result.unsettled.includes(tenantId)` (non più «ha un elemento»); `conguaglio-saldato --importo 300,00` (`parseEuro`), aiuto aggiornato.
- Messaggi CLI: `'over-remaining'`: «Rifiutato: l'importo è più di quanto resta da segnare ({left}); un pagamento in più si registra come pagamento.»; `'invalid-amount'`: «Rifiutato: l'importo deve essere più di zero.»

- [ ] Test (`period-close.test.ts`, describe «#29 saldi parziali», chiusura con `t-a` che deve 55000, inviato):
  - `markTenantSettled({ …, amount: 30000 })` è `saved`; `loadPeriodClosing`: `t-a` ha `mainRemaining` 25000, `mainMarked` 30000, `remaining` 25000; `unsettled` è `['t-a']`, `state` `inviato`; il record ha `settled: [{ tenantId: 't-a', on, amount: 30000, partial: true }]`.
  - poi `amount: 25000`: `saved`, `mainRemaining` 0, `mainMarked` 0, `state` `saldato`; `settled` ha due elementi, il secondo `{ amount: 25000, flatCollected: … }` senza `partial`.
  - E2: dopo i 30000, `amount: 30000` è `{ status: 'refused', reason: 'over-remaining', left: 25000 }` e il record non cambia; `amount: 0` e `amount: 12.5` sono `invalid-amount`.
  - credito (E3, rimborso a rate): `t-b` con `mainRemaining` −20000; `amount: 5000` scrive `{ amount: -5000, partial: true }`, `mainRemaining` −15000; `amount: 15000` lo chiude; `amount: 16000` prima di chiudere è `over-remaining` con `left` −15000.
  - supplementare a rate: livello 5000 dopo una bolletta arrivata dopo la chiusura; `{ supplementary: true, amount: 2000 }` → `supplementarySettled` 2000, resta 3000; `{ supplementary: true }` aggiunge `{ amount: 3000 }`; un terzo è `no-supplementary`.
  - un record vecchio con un solo `supplementarySettled` `{ amount: 5000 }` (il livello) dà lo stesso `remaining` di prima.
  - riaperto: parziale 30000 sulla prima chiusura, `reopenPeriod`, `closePeriod` con gli stessi costi: `prior` conta i 30000, `mainRemaining` 25000, `status` `differenza`; con una bolletta in più di 1000: `mainRemaining` 26000.
  - (aspetta D5) parziale e poi il dovuto che scende (forfait mancante pagato dopo, H): 30000 segnati su 55000, poi `forfaitPaid` 30000: con A `mainRemaining` −5000 e `unsettled` lo contiene.
  - annullo: `undoOperation` del secondo segno riporta `mainRemaining` 25000 e `mainMarked` 30000; del primo, 55000.
- [ ] Test (`deposit-closed.test.ts`): parziale 30000 sul periodo di uscita chiuso: la riga «Conguaglio bollette» del prospetto è 25000; (aspetta D4) con un pagamento di conguaglio di 30000 e il parziale di 30000 non c'è la riga «Conguaglio già versato» e il saldo non ha un credito di 5000; un periodo vecchio con parziale 30000 su 55000 dà «Conguaglio 2024-25 non saldato» 25000.
- [ ] Test (`closing-model.property.test.ts`): la proprietà «remaining = due + toCheck − somma dei segni» vale anche con una sequenza a caso di parziali che arrivano al totale; con parziali che non ci arrivano `state` non è mai `saldato`.
- [ ] Test (`model.test.ts`): un `settled` con due elementi dello stesso inquilino, uno `partial: true`, passa; `partial: false` no. `data-format.test.ts`: impronta del formato 15 (le vecchie restano). `estratti-funzioni.test.mjs`: `conguaglio-saldato --importo 300,00` e poi `conguaglio-supplementare` dice `settled: false`.
- [ ] Codice come sopra; `pnpm schemas:export`; commento in `version.ts` come per 12 e 13: «15: plan 99 (R535 #29, #31, answers of user1 of 14 Dec 2026): partial and deposit of a settled mark, several marks per tenant. Not additive in meaning: an app of format 14 would read a partial mark as a full one; it reads the folder and goes read-only.»
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(core): partial settlement marks, data format 15 (#29)`.

### Task 2: l'eccedenza spostata nel segno del supplementare (#28; E1)

**Files:** `packages/core/src/period-close.ts`; `apps/desktop/src/settlement-data.ts`; test `packages/core/test/period-close.test.ts`, `apps/desktop/test/settlement-data.test.ts`.

**Interfaces:** nessuna nuova. In `markTenantSettled` `now` prende `excessMoved` come `closingOf` (`movedOf`: somma di `calc.input.excessMoved` dell'inquilino); in `settlementView` `supplementary = remaining − main` (tolta la scorciatoia e il suo commento).

- [ ] Test (core, chiusura con un'eccedenza d'affitto di 4000 spostata dopo nei mesi chiusi, B5 a, nessun'altra differenza): `{ supplementary: true }` era `no-supplementary`, ora è `saved` con `supplementarySettled: [{ amount: -4000 }]`; dopo, `loadPeriodClosing` ha `total` −4000 e `remaining` 0 per l'inquilino, `action` `nessuna`.
- [ ] Test: eccedenza 4000 e una bolletta dopo la chiusura di 1000: il livello è −3000; con il principale già segnato, il segno principale di nuovo è `use-supplementary` con `amount` −3000 (prima del task 1000: l'eccedenza era fuori, R-G13); `{ supplementary: true }` scrive −3000 e chiude.
- [ ] Test: un segno supplementare vecchio `{ amount: 1000 }` (la bolletta, scritto senza l'eccedenza) lascia ora `left` −4000; `{ supplementary: true }` aggiunge `{ amount: -4000 }` e `remaining` va a 0; l'annullo di quel segno riporta `left` −4000.
- [ ] Test (desktop): la riga con `excessMoved` 4000 e `remaining` −4000 offre `settle.supplementary` −4000 (prima 0, quindi niente da segnare); la riga senza eccedenza non cambia.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `fix(core): supplementary mark counts the rent excess moved (#28, R-G13)`.

### Task 3: «Segna un saldo» con l'importo (#29; E2, E3, E4)

**Files:** `apps/desktop/src/settlement-data.ts`, `settlement.ts`, `settlement.css`, `demo-data.ts`, `shell-demo.ts`; test `apps/desktop/test/settlement-data.test.ts`, `settlement.test.ts`, `demo-data.test.ts`.

**Interfaces:**
```ts
// settlement-data.ts
export interface TenantRow { /* … */
  settle?: { main: Cents; supplementary: Cents; /** #29: partial main marks already made. */ marked?: Cents };
}
/** #29: `amount` (positive) goes to the main first, then to the supplementary (proposta, as R428); absent: everything left. */
export async function markSettled(
  io: SettlementIo,
  input: { apartmentId: string; periodLabel: string; row: TenantRow; on: ISODate; amount?: Cents },
): Promise<ActionOutcome>; // `undo`: the operations written, oldest first (both when two)
```

- [ ] Test (`settlement-data.test.ts`): `markSettled` con `amount` 30000 su `settle { main: 55000, supplementary: 0 }` fa una sola chiamata principale con `amount: 30000`, `ok`, testo «Saldo parziale di Inquilino Uno segnato: restano € 250,00.», `undo` con l'operazione; con 55000 «Saldo di Inquilino Uno segnato.»; con `{ main: 50000, supplementary: 5000 }` e 52000: principale completo e supplementare `amount: 2000`, `undo` con due operazioni; con 56000 nessuna chiamata, `ok: false`, «L'importo è più di quanto resta (€ 550,00): un pagamento in più si registra come pagamento, non come saldo.» (E2); principale e supplementare di segno diverso (`{ main: 50000, supplementary: -2000 }`): 48000 li segna tutti e due, un importo più piccolo va solo al principale e sopra 50000 è rifiutato (proposta). La vista: dopo un parziale `settle.marked` è 30000 e `remaining` (Residuo, E4) resta `due − paid` com'era; i passi dicono `settled` 0 su 1 finché il principale non è chiuso.
- [ ] Test (`settlement.test.ts`): il pannello ha il campo «Importo» (obbligatorio *, già scritto con quello che resta, «€ 550,00»), sotto «Resta da segnare € 550,00» che segue l'inquilino scelto; l'opzione di chi ha un parziale dice «Inquilino Uno · da saldare € 250,00, segnati € 300,00»; un importo vuoto o zero: «Scrivi un importo più di zero.»; il messaggio dopo il segno ha «Annulla». Per un credito: «da restituire € 150,00, segnati € 50,00» e il pulsante resta «Segna saldato».
- [ ] Test (aspetta D2; R428 (6) dopo la restituzione, D2 A): chi esce con un credito e ha già la caparra restituita (un pagamento `caparra` ≤ 0 nell'input) compare nel pannello con quello che resta; prima della restituzione no (come oggi).
- [ ] Codice: `settlementView` mette `marked` da `ClosingRow.mainMarked`; `markSettled` divide l'importo e porta `undo` (oggi mancava); `demoSettlement` ha un inquilino con un parziale (`marked`) e `demo-data.test.ts` lo controlla; l'intestazione di `settlement-data.ts` non dice più «no partial amount».
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(desktop): «Segna un saldo» takes the amount received (#29)`.

### Task 4: quanto copre la caparra (#31; E5, E8)

**Files:** `packages/core/src/caparra.ts`, `deposit.ts`, `period-close.ts`; test `packages/core/test/caparra.test.ts`, `deposit.test.ts`, `deposit-closed.test.ts`.

**Interfaces:**
```ts
// caparra.ts (pure). `owed`: positive a debt of the tenant, negative a credit.
/**
 * #31 (E5, E8, reading above): the part of `owed` the return settles. A debt from what is kept,
 * first (E5, D1 A): min(owed, max(0, pool − transferred)). A credit (E8, D2 A): max(owed, min(0, pool −
 * others − transferred)), where `others` are the deductions Robin computes (typed ones are not stored).
 */
export function depositCovers(input: {
  pool: Cents; others: Cents; transferred: Cents; owed: Cents;
}): Cents;

// deposit.ts
export interface DepositCheck { /* … */ /** E6: a live confirmed `caparra` payment of € 0 (kept). */ kept: boolean }
/**
 * The statement as before any return (`paid`, not `held`): what the marks of #31 need. Undefined
 * when the statement is refused for another reason (no deposit, several stays, no exit, missing
 * rate, a reopened period, …): then nothing is marked automatically (proposta).
 */
export interface DepositParts {
  pool: Cents;           // caparra paid + legal interest (lines 1 and 2)
  others: Cents;         // every other line Robin computes, besides the conguaglio of D3 and «Conguaglio già versato» (in `paid`, D4)
  transferred: Cents;    // the negative `caparra` payments, as a positive sum
  kept: boolean;
  exit: { label: string; from: YearMonth; to: YearMonth };
}
export async function depositParts(
  store: Store, input: { apartmentId: string; tenantId: string; today: ISODate },
): Promise<DepositParts | undefined>;

// period-close.ts (pure)
/**
 * #31: the marks the return writes on the exit closing for `tenantId`, each `deposit: true`, main
 * first then the supplementary (D3 B); `owed` = what is left of them less the conguaglio payments
 * of the period (D4 A); full marks when the deposit covers `owed` (0 included), else a partial main
 * mark of what is covered plus those payments (D4 A). `undefined`: nothing left to mark, nothing
 * covered, or a `deposit` mark already on the period (history included).
 */
export function depositMarks(
  close: PeriodClose, tenantId: string,
  input: { ledger: TenantLedger; paid: Cents; parts: DepositParts; transferred: Cents; on: ISODate; flatCollected: Cents },
): { fields: Pick<PeriodClose, 'settled' | 'supplementarySettled'>; left: Cents } | undefined;
```

- [ ] Test (`caparra.test.ts`, gli esempi di user1): E5 `{ pool: 50200, others: 3000, transferred: 0, owed: 55000 }` → 50200; R535 `{ pool: 50000, others: 0, transferred: 0, owed: 55000 }` → 50000; tutto coperto `{ pool: 100200, others: 3000, transferred: 42200, owed: 55000 }` → 55000; bonifico sopra il prospetto `{ pool: 100200, others: 3000, transferred: 50000, owed: 55000 }` → 50200; credito (D2 A) `{ pool: 100000, others: 0, transferred: 117000, owed: -20000 }` → −17000, con `transferred` 120000 → −20000, con 100000 → 0; `owed` 0 → 0. Credito con un pagamento già fatto (D4 A): credito 20000, già restituiti 5000 con un pagamento di conguaglio, `owed` −15000, `transferred` 115000 → −15000.
- [ ] Test (`deposit.test.ts`): `depositParts` dà `pool` 50200 con caparra 50000 e interessi 200, `transferred` 0; dopo un `caparra` −42200 dà `transferred` 42200 e il `pool` di prima (non `held`); `kept` con un `caparra` di 0; `undefined` con due presenze separate e con un tasso mancante. `loadDepositReturn` con `kept`: `already-returned`; `depositChecks` con un `caparra` 0: `kept: true`, `returned` 0.
- [ ] Test (`deposit-closed.test.ts`, `depositMarks` su una chiusura vera): conguaglio 55000, `pool` 50200, niente bonifico → un elemento `{ amount: 50200, partial: true, deposit: true }`, `left` 4800; pool 100200 e bonifico 42200 → `{ amount: 55000, flatCollected, deposit: true }`, `left` 0; già versati 10000, pool 30000 → parziale 40000, `left` 15000 (D4 A); D3 B: principale 40000 e supplementare 5000, pool 50000 → principale completo 40000 e supplementare 5000 (`deposit: true`); un `deposit` già nello storico → `undefined`.
- [ ] Codice: `depositParts` esce da `loadDepositReturn` (le righe si calcolano una volta; l'uscita di `loadDepositReturn` non cambia, i suoi test restano verdi); `depositMarks` usa `markTenantSettled`'s regole del Task 1 (una funzione interna comune `markFields`, senza scrivere).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(core): what the deposit covers of the settlement (#31, E5, E8)`.

### Task 5: la restituzione dal bonifico segna il saldo (#31)

**Files:** `packages/core/src/outgoing-store.ts`; `apps/desktop/src/movements-data.ts`, `movements.ts`; test `packages/core/test/outgoing-store.test.ts`, `apps/desktop/test/movements-data.test.ts`, `movements.test.ts`.

**Interfaces:**
```ts
export type ConfirmTenantOutgoingResult =
  | { status: 'confirmed'; operationId: string; paymentId: string;
      /** #31: the settlement of the exit period: `left` 0 is settled; `atClosing` (E7) when it is not closed. */
      settlement?: { periodLabel: string; left: Cents } | { periodLabel: string; atClosing: true } }
  | /* … as today */;
```
- Da dove vengono i dati (per ogni via): `kind: 'caparra'` → `depositParts` letto **prima** di scrivere, `transferred` = −`tx.amount`, `on` = `tx.date`, `paid` dai pagamenti di conguaglio del periodo; `split` → come sopra, `transferred` = `split.caparra`, il pagamento di conguaglio `-2` entra in `paid` (D4). Solo alla prima restituzione (`transferred` e `kept` di prima a zero); un secondo bonifico non segna niente (proposta: la restituzione in due volte è ancora aperta, R302, `partial-return`).
- Il cambio della chiusura entra in `changes` della stessa `outgoing.tenant` (sommario invariato).

- [ ] Test (core): bonifico −42200 confermato `caparra` per chi esce con il periodo di uscita chiuso e conguaglio 55000, caparra 100000, interessi 200 → `settlement: { periodLabel: '2025-26', left: 0 }`, l'operazione ha due `changes` (pagamento e chiusura), la chiusura ha `settled` `{ amount: 55000, deposit: true, on: tx.date }`, `state` `saldato`; caparra 50000, interessi 200, bonifico −100 → parziale `{ amount: 50100, partial: true, deposit: true }` (D4 A senza pagamenti), `left` 4900, `state` resta `inviato`.
- [ ] Test: `split` caparra 100000 + conguaglio 20000 per un credito di 20000 → principale `{ amount: -20000, deposit: true }` completo (D4 A: −20000 − (−20000) = 0 netto); periodo di uscita non chiuso → `settlement.atClosing`, nessun cambio di `periodClose`; un secondo bonifico `caparra` → nessun `settlement`; `kind: 'conguaglio'` o `altro` → mai.
- [ ] Test d'annullo: `undoOperation` dell'`outgoing.tenant` toglie il pagamento e il segno (chiusura come prima, `state` `inviato`); dopo un `markTenantSettled` di un altro inquilino sulla stessa chiusura l'annullo è `UndoRefusedError` `has-dependents`, con `cascade` vanno tutti e due; `refuseClosingUndo` non lo rifiuta; l'annullo di un `split` (pagamento di conguaglio nuovo nel periodo chiuso più il segno) passa anche la guardia F5 (`refuseClosedPeriodUndo`: il pagamento non c'era alla chiusura) e riporta la chiusura com'era.
- [ ] Test (desktop): il messaggio dopo la conferma dice «Conguaglio 2025-26 segnato saldato con la caparra.», oppure «Conguaglio 2025-26 segnato in parte con la caparra: restano € 49,00 da segnare in «Conguaglio».», oppure «Il saldo del conguaglio si segna da solo quando chiudi il periodo.», sempre con «Annulla»; il testo di `TENANT_KINDS.caparra` e `insieme` in `movements.ts:140-150` dice che Robin segna da solo la parte coperta (niente più «il saldo va segnato anche in «Conguaglio»» per la caparra; resta per `conguaglio`).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(core): the deposit return marks the settlement it covers (#31)`.

### Task 6: «Caparra trattenuta» (#31; E6)

**Files:** `packages/core/src/deposit.ts`, `index.ts`, `commands/messages.ts`; `apps/desktop/src/takeover-data.ts`, `takeover.ts`, `tenants-data.ts`, `tenants.ts`, `rent-data.ts`, `tenant-data.ts`, `shell-demo.ts`, `notifications.ts`; `docs/design/REGOLE-FRONTEND.md` («Stati»: «Trattenuta»); test `packages/core/test/deposit.test.ts`, `apps/desktop/test/takeover-data.test.ts`, `takeover.test.ts`, `tenants-data.test.ts`, `rent-data.test.ts`, `tenant-data.test.ts`.

Lettori di `depositChecks` e `loadDepositReturn` da controllare col pagamento di € 0: `tenants-data.ts:171` (Inquilini), `rent-data.ts:124` (Affitti), `contract-store.ts:428`, `tenant-data.ts:372` (il totale di uscita sparisce, come dopo un bonifico), la lista dei pagamenti della scheda inquilino (la riga «Caparra trattenuta € 0,00» si vede, proposta).

**Interfaces:**
```ts
export type KeepDepositResult =
  | { status: 'kept'; operationId: string; paymentId: string;
      settlement?: { periodLabel: string; left: Cents } | { periodLabel: string; atClosing: true } }
  | { status: 'refused'; reason: 'inconsistent-store' | 'no-deposit' | 'already-returned' | 'future-date' };
/**
 * E6: the deposit of `tenantId` kept whole: a `caparra` payment of € 0 (`pay-trattenuta-<id>`,
 * `source: 'manual'`, note «Caparra trattenuta», on `on`) and the marks it covers (`transferred` 0),
 * in one `deposit.keep` operation.
 */
export async function keepDeposit(
  store: Store, input: { apartmentId: string; tenantId: string; on: ISODate; today: ISODate },
  profileId: string, clock: () => string, newId: () => string,
): Promise<KeepDepositResult>;
// takeover.ts
export interface TakeoverActions { /* … */ keepDeposit: (on: ISODate) => Promise<ActionOutcome> }
// tenants-data.ts
type DepositLine = /* … */ | { state: 'trattenuta' }; // «Trattenuta» (proposta)
```

- [ ] Test (core): caparra 50000, interessi 200, conguaglio 55000 del periodo di uscita chiuso → `kept`, pagamento 0, parziale 50200 `deposit: true`, `settlement.left` 4800; caparra 100000 → completo 55000, `left` 0; dopo, `loadDepositReturn` è `already-returned` e `depositChecks` ha `kept: true`; di nuovo `keepDeposit` → `already-returned`; dopo un bonifico `caparra` → `already-returned`; `on` dopo `today` → `future-date`; senza caparra → `no-deposit`. Annullo: pagamento e segno via insieme; il prospetto si calcola di nuovo.
- [ ] Test (desktop): nel prospetto calcolato c'è «Caparra trattenuta» (proposta: sempre, anche con «Saldo, da bonificare»); apre un pannello con «Data» (oggi) e il testo «Robin registra la caparra come restituita a € 0,00 e segna il conguaglio per la parte che copre. Si può annullare.»; il messaggio dice quanto è segnato come al Task 5, con «Annulla»; un rifiuto ha la sua frase (`already-returned` come oggi). Gli Inquilini mostrano «Trattenuta» col segno «—» al posto di «Da restituire» (proposta); negli Affitti la caparra di chi ha `kept` non è più «da restituire»; `notifications.ts` conta `deposit.keep` con le uscite verso inquilini; `messages.ts` elenca `deposit.keep`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(deposit): «Caparra trattenuta» records the return at € 0 (#31, E6)`.

### Task 7: il saldo coperto alla chiusura (#31; E7)

**Files:** `packages/core/src/period-close.ts`, `journal.ts`, `closed-period-guard.ts` (`ClosingUndoError` con il motivo `deposit-marked`), `commands/messages.ts`; `apps/desktop/src/settlement-data.ts`, `view-util.ts` (`closingUndoText`); test `packages/core/test/period-close.test.ts`, `deposit-closed.test.ts`, `apps/desktop/test/settlement-data.test.ts`.

**Interfaces:**
```ts
export type ClosePeriodResult =
  | { status: 'closed'; operationId: string; closeId: string; rentMissing?: RentMissing[]; rentExcesses?: string[];
      /** E7: tenants whose settlement the returned deposit marked in this closing. */
      depositSettled?: string[] }
  | /* … */;
// journal.ts → period-close.ts, called by `undoOperation` like `refuseClosingUndo`:
/** Refuses (ClosingUndoError 'deposit-marked') the undo of a deposit return whose cover a later closing marked (E7). */
export async function refuseDepositUndo(store: Store, toUndo: readonly Operation[]): Promise<void>;
```
- In `closePeriod`: per ogni inquilino dell'istantanea con `depositParts` il cui `exit` è in questo periodo, con `transferred > 0` o `kept`, e nessun segno `deposit` nel periodo (storia compresa): `depositMarks` sul record nuovo (il `ledger` della chiusura appena fatta), `on` = la data della restituzione (proposta), dentro l'`after` della stessa `period.close`.

- [ ] Test: restituzione con bonifico −100 su caparra 50000 e interessi 200 a periodo aperto (`atClosing`), poi `closePeriod` con conguaglio 55000 → `depositSettled: ['t-a']`, parziale 50100 `deposit: true` (o completo con caparra 100000 e bonifico 42200); con «Caparra trattenuta» a periodo aperto → parziale 50200; una seconda chiusura dopo una riapertura non scrive un altro segno (`prior` conta quello di prima, resta la differenza da segnare a mano: proposta).
- [ ] Test d'annullo: `undoOperation` della `period.close` toglie chiusura e segno insieme; richiudendo il segno torna. L'annullo della restituzione dopo questa chiusura è rifiutato `deposit-marked` («La caparra ha già segnato il conguaglio alla chiusura: annulla prima la chiusura o riapri il periodo.», proposta); senza la chiusura passa.
- [ ] Test (desktop): «Chiudi il conguaglio» dice «Periodo chiuso. Il saldo di Inquilino Uno è segnato con la caparra.» quando c'è `depositSettled`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(core): the returned deposit marks the settlement at the closing (#31, E7)`.

### Task 8: la Guida

**Files:** `docs/wiki/10-conguaglio-ed-excel.md`, `11-caparra-e-moduli.md`, `07-uscite-e-giroconti.md`, `03-inquilini-e-contratti.md`, `00-domande-frequenti.md`.

- [ ] 10: «Segnare un saldo» con l'importo, il saldo parziale («restano», «segnati»), il rifiuto sopra quello che resta (E2), «Saldato: n/m» conta solo chi è segnato del tutto, il Residuo non cambia (E4), l'eccedenza nel supplementare (#28). 11: la restituzione segna da sola il conguaglio coperto, l'ordine di E5 con l'esempio di user1, «Caparra trattenuta», il periodo non ancora chiuso (E7). 07: «Caparra restituita» e «Caparra e conguaglio insieme» con il saldo segnato da solo. 03: lo stato «Trattenuta» della caparra. 00: «Ho ricevuto solo una parte del conguaglio» e «Ho tenuto tutta la caparra». `pnpm lint`, `pnpm test` (`guide.test.ts`); commit `docs(wiki): guide for plan 99`.

### Task 9: registro

- [ ] R537 in `docs/progress.md`: E1–E8 e le risposte a D1–D5, la lettura di E5 ed E8, le scelte «(proposta)» di questo piano, i limiti (sotto), `DATA_FORMAT` 15 con l'approvazione di user1 prima dell'unione (#81); risposta del coordinatore in R-G12 (fatte le voci 1 e 3) e R-G13 (fatto); R428: nota che (2) «senza importo» e (6) dopo la restituzione sono superate da R537. `git add`, `pnpm data:check`; commit `docs: R537, plan 99`.

## Review Focus

- **Periodo riaperto con parziali:** `prior` somma parziali, completi e supplementari di ogni chiusura; una seconda chiusura non perde né raddoppia niente (test del Task 1 con e senza costi nuovi).
- **Segni che arrivano esatti al totale:** l'ultimo è completo (`flatCollected`, niente `partial`), lo stato diventa `saldato`; nessun resto di un centesimo (somme intere, nessuna divisione).
- **Il dovuto che scende dopo un parziale:** come dice D5 (A: `mainRemaining` negativo, «da restituire»), mai tagliato a zero di nascosto.
- **Credito:** segno del `amount` scritto = segno di quello che resta; `over-remaining` confronta i valori assoluti; la caparra di chi esce con un credito segue D2.
- **#28 e segni vecchi:** un supplementare segnato prima senza l'eccedenza lascia ora un credito da segnare; `use-supplementary` dice la cifra nuova.
- **Restituzione annullata:** un `outgoing.tenant` o `deposit.keep` annullato toglie anche il segno; con segni più recenti sulla stessa chiusura serve `cascade`; dopo una chiusura E7 è rifiutato finché la chiusura c'è.
- **Chiusura annullata dopo un segno E7:** il segno se ne va con la chiusura; richiudendo torna una volta sola.
- **Formato 15:** un'app di formato 14 legge in sola lettura; un record di formato 14 (un elemento per inquilino, livello del supplementare) dà le stesse cifre di prima.
- **E4:** «Residuo», `paid`, `settlementStatus` e l'Excel invariati in ogni task.
- **TZ:** le date dei segni sono `tx.date`, `on` scelto o la data della restituzione, mai l'orologio locale; test con `TZ=Pacific/Auckland` e `TZ=America/Los_Angeles`.

## Limiti (da scrivere in R537)

- Le trattenute scritte a mano non si salvano (R535 #20): per un credito la caparra le conta solo con D2 B.
- Un secondo bonifico di caparra (`partial-return`) non segna niente da solo.
- Se il prospetto non si calcola (più presenze, tasso mancante, un periodo riaperto) la restituzione si registra ma il saldo si segna a mano.
- Dopo una riapertura e una nuova chiusura il segno della caparra resta nella chiusura di prima; la differenza si segna a mano.
