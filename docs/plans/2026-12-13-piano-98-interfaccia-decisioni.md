# Piano 98: interfaccia e letture (decisioni del 13 dicembre)

**Goal:** programma dei lavori del 13 dicembre 2026, Fase 1 (#67, #68, #69, #35, #47, #51, #52, #62, #70). Decisioni: R535 in `docs/progress.md`. Richieste di partenza: R-G2, R-G7, R-G16, R-G18, R-G20, R-G25 in `docs/design/RICHIESTE-AL-BACKEND.md`; regole R432, R436, R442, R451, R471, R509, R510.

**Che cosa c'è oggi (lettura del codice):**
- #67: il selettore in alto ha solo l'appartamento (`topbar` in `apps/desktop/src/shell.ts`); `onApartment` in `shell-demo.ts` porta sempre ad Affitti. L'annualità si sceglie nel selettore di ogni scheda (`onPeriod`), che resta già nella pagina: per l'annualità non c'è niente da fare.
- #68: `SITUATIONS` in `tenants.ts` («In uscita» `todo`, «Cessionario» `ok-soft`); la testata della scheda in `tenant.ts` (`chip('todo', 'In uscita il …')`); `STATES['da-pagare']` in `settlement.ts` («Da pagare», usato anche da `tenant.ts`). Chi entra con un subentro non ancora avvenuto è oggi «Cessionario»; `tenantsView` sa già quali subentri sono futuri (`handovers`: `t.month > input.month`). Il «Da pagare:» di `settlement-data.ts:296` è il messaggio agli inquilini (sono loro a pagare): resta.
- #69: lo Storico (`history.ts`) ha Inquilini, Costi, Forfait, Conguaglio, Cedolare ripartita; nessun «Incassato». La base della cedolare (`cedolareOnRents` in `packages/core/src/contract.ts`, R471) è già «canone incassato mese per mese fino al dovuto, senza forfait né eccedenze».
- #35: nessun saldo di cassa nel core; Home (`home.ts`) e Appartamenti (`apartments.ts`) lo nascondono. `movementUses` (`packages/core/src/movements.ts`) dà l'uso di ogni movimento.
- #47: `accountBalances` (`packages/core/src/balances.ts`) dà le voci di sempre di ogni coppia, dalla più vecchia (stesso giorno: per tipo); `balancesView` (`balances-data.ts`) le mostra tutte. Il «pareggio» non è definito da nessuna parte.
- #51: `TaxpayerTable` ha solo righe; nessun totale.
- #52: `TaxEstimateSchema` non ha la fonte. Il registro sì: una stima copiata è scritta da un'operazione `tax.copy`, una scritta a mano da `tax.estimate`. L'estrapolazione del condominio non esiste: «stimata dal condominio» non può comparire.
- #62 e #70: **non sono nell'app costruita.** Scadenze non mostra voci previste senza importo (R436 punto 6) e le Impostazioni non hanno lo stato del backup: le voci sono nominate solo in R-G16 («TARI · 1° avviso 2027, gennaio 2027, —» della schermata 15) e in R-G25 punto 3 (schermata 18; la Figma non è stata aperta per questo piano). Né il codice, né la Guida, né `docs/design/schermate/README.md` le hanno. Le righe vere senza importo («Importo da inserire», rata IMU nota solo per il totale) sono voci registrate e restano.

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom). Nessun Rust, Python, dipendenza o schema nuovo: `DATA_FORMAT` invariato.

## Global Constraints

- Nessuna regola di calcolo oltre R535. I task segnati «Aspetta Dn» partono solo dopo la risposta di user1 alla domanda n (sotto); le asserzioni con gli importi si scrivono dalla risposta.
- Le parti segnate «(proposta)» sono scelte d'interfaccia: si scrivono nel Ruling R536.
- Metodo del progetto: test che falliscono con valori scritti a mano, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task; i file di test toccati anche con `TZ=America/Los_Angeles`. Revisore distinto per task, fino a 5 giri. Dati inventati soltanto (`user1`, «Appartamento A», «Inquilino Uno»).
- Ogni task che cambia una schermata aggiorna i dati inventati del browser (`demo-data.ts`, `demo-data.test.ts`, la Home inventata `DEMO` in `shell-demo.ts`) quando la cifra non passa già dalle funzioni di lettura: `demoSettlement` scrive a mano le sue `SettlementView`, `demoTaxes` e `demoBalances` passano da `taxesView` e `balancesView`.
- I campi nuovi delle viste sono facoltativi (assenti: «—» o niente riga), così le viste scritte a mano nei test e nei dati inventati non si rompono al `typecheck`.

## Domande per user1 prima di partire

**D1 (#69) Che cosa conta «Incassato» nello Storico?** R535 dice «solo canoni, senza forfait»; restano l'affitto pagato in più e l'arretrato. Esempio: affitto € 500, forfait € 50; per marzo Inquilino Uno versa € 600; l'affitto di settembre (€ 500) arriva il 3 ottobre, nel periodo dopo.
- A. Come la cedolare ripartita: ogni mese del periodo conta l'affitto pagato fino a quello dovuto, l'arretrato nel mese a cui si riferisce. Marzo conta € 500; settembre conta nel suo periodo.
- B. Come A, più quello che l'inquilino ha versato oltre affitto e forfait. Marzo conta € 550.
- C. Per data di arrivo: conta l'affitto arrivato nei mesi del periodo. Settembre conta nel periodo dopo, il 3 ottobre.
- In nessuna delle tre conta la caparra (R535: solo canoni).
- Nota: nella pagina Affitti «Incassato» comprende già il forfait (marzo € 600). Con «Incassato» nello Storico la stessa parola darà due cifre: va bene, o la colonna dello Storico si chiama «Affitti incassati»?

**D2 (#35) Quali movimenti contano nel saldo di cassa?** Esempio, conto di Appartamento A: affitto + € 1.000, caparra + € 800, bolletta − € 120, giroconto verso Appartamento B − € 300, spesa esclusa come «privato» − € 50, affitto di € 200 segnato a mano in contanti (nessun movimento).
- A. Tutti i movimenti dell'estratto che hanno un uso confermato: affitti, caparre, conguagli, bollette, tasse, condominio e giroconti. Non contano gli esclusi (anche «privato») né i pagamenti segnati a mano senza movimento. Saldo: € 1.380.
- B. Come A, senza giroconti e senza caparre: dice quanto ha reso l'appartamento, non quanto c'è sul conto. Saldo: € 880.
- C. Come A, più le spese escluse come «privato» (soldi usciti davvero dal conto). Saldo: € 1.330.
- In nessuna delle tre conta l'affitto di € 200 segnato a mano: non è un movimento del conto (R535, «del suo conto»).
- In tutti e tre: non è il saldo della banca (manca quello che c'era prima del primo estratto) e un movimento ancora «in attesa» in banca non conta finché non è contabilizzato, per non contarlo due volte (proposta).

**D3 (#47) Che cos'è il «pareggio» tra due appartamenti?** Esempio tra Appartamento A e B: 1 marzo bolletta € 120 pagata da A per B; 10 marzo giroconto da B ad A € 120; 5 aprile rata € 200 pagata da A per B; 20 aprile giroconto da B ad A € 150; 2 maggio bolletta € 30 pagata da A per B. Saldo di sempre: B deve € 80.
- A. Il giorno in cui il saldo, sommando le voci dalla più vecchia, è tornato a € 0,00 esatti (contando a fine giornata). Elenco: rata € 200, giroconto € 150, bolletta € 30; le voci elencate fanno € 80.
- B. L'ultimo giroconto o restituzione tra i due, anche se non chiudeva tutto. Elenco: bolletta € 30, più una riga «riportato dal 20 aprile: € 50»; senza quella riga l'elenco non farebbe € 80.
- C. Come A, ma solo se a portarlo a zero è un giroconto o una restituzione, non due spese che si compensano per caso. Qui uguale ad A.

**D4 (#52) La fonte della stima: dove la prende Robin?** Oggi la stima non dice da dove viene, ma il registro delle modifiche sa se è stata copiata con «Copia» o scritta a mano.
- A. Qui, dal registro, senza cambiare il formato dei dati: «stima tua» o «copiata dal 2025». Limiti: una stima scritta a mano uguale a quella dell'anno prima resta «stima tua» anche dopo «Copia» (Robin non la riscrive); se il registro ha un file illeggibile, la riga non dice la fonte.
- B. Più avanti, salvata nella stima stessa, insieme alla fase 4 che cambia già il formato dei dati: niente limiti, ma le stime di prima restano senza fonte.
- C. Non farla.
- In tutti e tre «stimata dal condominio» non compare finché l'estrapolazione del condominio non esiste.

**D5 (#51) Nella riga «Totale», che cosa dice la cella «Differenza»?** R535 dice «somma le voci con importo»; sotto la tabella Robin scrive «Differenza = pagato + ancora previsto − stima». Esempio: IMU stima € 1.000, pagato € 500, previsto € 500, differenza € 0; TARI senza stima, pagato € 200; registro stima € 300, previsto € 100, differenza − € 200. Totali: stima € 1.300, pagato € 700, previsto € 600 (in ognuna manca un importo).
- A. La somma delle differenze delle righe che ce l'hanno: − € 200, «manca 1 importo».
- B. Calcolata dai tre totali, come la formula: € 700 + € 600 − € 1.300 = € 0, «mancano importi».
- C. Nessuna cifra: «—», con quanti importi mancano.

**Risposte di user1 (14 dicembre 2026):** D1 = A (mese dovuto, come la cedolare; caparra mai); D2 = A (tutti i movimenti confermati, giroconti e caparre compresi, esclusi fuori anche «privato»; pagamenti a mano senza movimento mai); D3 = A (ultimo giorno in cui il saldo torna esattamente a € 0,00, letto a fine giornata); D4 = A (fonte dal registro, nessun cambio di formato; Task 9 si fa); D5 = A (somma delle differenze delle righe che ce l'hanno, con quanti importi mancano). Nessun task è più in attesa.

**Task in attesa (prima delle risposte):** Task 5 aspetta D1; Task 6 e 7 aspettano D2; Task 8 aspetta D3; Task 9 aspetta D4 (con B o C si toglie dal piano); in Task 3 solo la cella «Differenza» del Totale aspetta D5. Task 1, 2, 3 (senza quella cella) e 4 partono subito; Task 10 e 11 alla fine.

---

### Task 1: il selettore in alto resta nella pagina (#67)

**Files:** `apps/desktop/src/shell.ts`, `shell-demo.ts`; test `apps/desktop/test/shell.test.ts`, `shell-demo.test.ts`.

**Interfaces:**
```ts
/** #67: where the top-bar selector leads. Inside an apartment, the same tab of the one chosen (no tenant, no period); elsewhere its «Affitti» (proposta); `null` the list. */
export function selectorTarget(route: Route, apartmentId: string | null): Route;
```

- [ ] Test (`shell.test.ts`): `selectorTarget({ page: 'appartamento', apartmentId: 'a1', tab: 'bollette' }, 'a2')` è `{ page: 'appartamento', apartmentId: 'a2', tab: 'bollette' }`; da `tab: 'conguaglio', period: '2025-26'` il risultato non ha `period`; da `tab: 'inquilini', tenant: 't1'` è `{ …, tab: 'inquilini' }` senza `tenant`; da `{ page: 'home' }` è `tab: 'affitti'`; con `null` è `{ page: 'appartamenti' }`. `shell-demo.test.ts`: su `#/appartamenti/demo-1/bollette` scegliere `demo-2` porta a `#/appartamenti/demo-2/bollette`.
- [ ] Codice: `onApartment` in `shell-demo.ts` usa `routeHash(selectorTarget(route, id))`; il periodo ricordato per appartamento (`settlementPeriod`, `billsPeriod`, `tenantsPeriod`) resta com'è.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(desktop): top selector keeps the open page (#67)`.

### Task 2: «In uscita», «In arrivo», «Da incassare» (#68)

**Files:** `apps/desktop/src/tenants-data.ts`, `tenants.ts`, `tenant.ts`, `settlement.ts`, `demo-data.ts`; `docs/design/REGOLE-FRONTEND.md` («Stati»); test `apps/desktop/test/tenants-data.test.ts`, `tenants.test.ts`, `tenant.test.ts`, `settlement.test.ts`, `demo-data.test.ts`.

**Interfaces:**
```ts
// tenants-data.ts. `arrivo`: the stay begins with a takeover of a month after today's (as `handovers`).
export type Situation = 'normale' | 'cessionario' | 'arrivo' | 'uscita' | 'uscito';
// tenants.ts
const SITUATIONS: Record<Situation, Signed> = {
  normale: ['ok', 'Normale'], cessionario: ['ok-soft', 'Cessionario'],
  arrivo: ['soon', 'In arrivo'], uscita: ['soon', 'In uscita'], uscito: ['dash', 'Uscito'],
};
// settlement.ts: the key stays.
'da-pagare': ['todo', 'Da incassare'],
```

- [ ] Test: in `tenantsView` una presenza che comincia con un subentro del mese dopo quello di oggi è `arrivo`, dello stesso mese `cessionario`, una senza subentro nel futuro `normale`; a chi è `arrivo` senza modulo manca «il modulo di subentro»; la legenda degli Inquilini ha «In arrivo · In uscita» su una voce col tondo vuoto; la testata della scheda dice «In uscita il 31/12/2026» col tondo vuoto e «In arrivo» col tondo vuoto; la legenda e la riga del Conguaglio dicono «Da incassare» (anche nella scheda inquilino); i test del messaggio «Da pagare: Marco …» (`settlement-data.test.ts`, `settlement.test.ts:191`) restano uguali.
- [ ] Codice: `tenantsView` segna `arrivo` con la stessa condizione di `handovers`; `tenant.ts` `chip('soon', …)` per `uscita` e `arrivo`; in `tenants.ts` il documento che manca a chi è `arrivo` è «il modulo di subentro», come per `cessionario` (oggi `line.situation === 'cessionario'`, riga 91); `uscita || uscito` in `tenant-data.ts` e `shell-demo.ts` restano; dati inventati con un subentro futuro se non c'è. REGOLE «Stati»: «In uscita» e «In arrivo» nel tondo vuoto, «Da incassare» al posto di «Da pagare» nel triangolo.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(desktop): arriving and leaving signs, «Da incassare» (#68)`.

### Task 3: la riga «Totale» delle tasse (#51)

**Files:** `packages/core/src/taxes.ts`; `apps/desktop/src/taxes-data.ts`, `taxes.ts`, `taxes.css`; test `packages/core/test/taxes.test.ts`, `apps/desktop/test/taxes-data.test.ts`, `taxes.test.ts`.

**Interfaces:**
```ts
export interface TaxColumnTotal { amount: Cents; missing: number }
export interface TaxTotals {
  estimate: TaxColumnTotal; paid: TaxColumnTotal; expected: TaxColumnTotal; difference: TaxColumnTotal;
}
/** #51 (R535): each column summed over the rows that have the amount, with how many have none. */
export function taxTotals(
  rows: readonly Pick<TaxRow, 'estimate' | 'paid' | 'expected' | 'difference'>[],
): TaxTotals;
// taxes-data.ts
export interface TaxpayerView { /* … */ totals?: TaxTotals }
```

- [ ] Test (core, l'esempio di D5): righe `{ estimate: 100000, paid: 50000, expected: 50000, difference: 0 }`, `{ paid: 20000 }`, `{ estimate: 30000, expected: 10000, difference: -20000 }` danno `estimate { amount: 130000, missing: 1 }`, `paid { 70000, 1 }`, `expected { 60000, 1 }`; nessuna riga: tutto `{ 0, 0 }`. `difference` si scrive dopo D5 (A: `{ -20000, 1 }`; B: `{ 0, 1 }`; C: il campo esce da `TaxTotals`). Desktop: la tabella ha un `tfoot` «Totale» con «€ 1.300,00» e sotto «manca 1 importo»; una colonna senza nessun importo mostra «—» e «mancano 5 importi»; senza `totals` nessun `tfoot`.
- [ ] Codice: `taxesView` mette `totals: taxTotals(table.rows)`; `tableOf` in `taxes.ts` aggiunge il `tfoot` (Stato e azione vuoti; la cella Differenza come dice D5, negativa in rosso con «- €»). `annualDifference` e le proposte di cedolare restano fuori, come nelle colonne.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(taxes): «Totale» row with the missing amounts (#51)`.

### Task 4: voci previste e backup fuori dalle schermate (#62, #70)

**Files:** `docs/design/RICHIESTE-AL-BACKEND.md`.

- [ ] Nessun codice e niente da togliere nel repository: l'app costruita, la Guida e le note delle schermate non le hanno. Risposta del coordinatore in R-G16 («Voci previste senza data né importo»: non si fanno, R535 #62) e in R-G25 punto 3 (lo stato del backup non si fa, R535 #70). In R536 una riga «Per la chat della grafica»: togliere dalla Figma la riga «TARI · 1° avviso 2027» della 15 e lo stato del backup della 18, come per R432.
- [ ] `pnpm lint`; commit `docs: no expected items nor backup on screen (#62, #70)`.

### Task 5: «Incassato» nello Storico (#69) — Aspetta D1

**Files:** `packages/core/src/contract.ts`; `apps/desktop/src/settlement-data.ts`, `history.ts`, `demo-data.ts`; test `packages/core/test/contract.test.ts`, `apps/desktop/test/settlement-data.test.ts`, `history.test.ts`, `demo-data.test.ts`.

**Interfaces:**
```ts
/** #69 (R535): the rent collected for `months` of `apartmentId`, as D1 says (A: the base of `cedolareOnRents`). */
export function rentsCollected(input: {
  apartmentId: string; tenancies: readonly Tenancy[]; payments: readonly Payment[]; months: YearMonth[];
}): Cents;
// settlement-data.ts
export interface SettlementView { /* … */ rentsCollected?: Cents }
```

- [ ] Test (core, con D1 = A): affitto 50000 e forfait 5000, versati 60000 per marzo: 50000; versati 30000: 30000; un `caparra`, un `canone` non confermato e uno di un altro appartamento non contano; `cedolareOnRents` dà gli stessi risultati di prima. Desktop: lo Storico ha la colonna «Incassato» dopo «Inquilini» con «€ 500,00»; un periodo che non si calcola, o senza il campo, ha «—»; nel confronto con le annualità importate il gruppo «Calcolati da Robin» ha la riga «Incassato» (proposta); la nota sotto la tabella non dice più «Affitti incassati … non ci sono ancora».
- [ ] Codice: la somma per anno di `cedolareOnRents` diventa una funzione interna usata da entrambe; `settlementView` mette `rentsCollected`; `demoSettlement` lo scrive nelle sue viste; in `history.ts` la colonna, il `colSpan` del pannello delle bollette (7 → 8) e la riga del gruppo «Calcolati da Robin» (~riga 650).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(history): «Incassato» column, rents only (#69)`.

### Task 6: il saldo di cassa nel core (#35) — Aspetta D2

**Files:** `packages/core/src/movements.ts`; test `packages/core/test/movements.test.ts`.

**Interfaces:**
```ts
/** #35 (R535): incomes less outgoings of the reconciled movements of each apartment's accounts (deleted ones too), all time; which ones count: D2. Apartments without one are absent. */
export function cashBalances(input: {
  accounts: readonly Account[]; transactions: readonly BankTransaction[]; classes: readonly MovementClass[];
  payments: readonly Payment[]; matches: readonly BillMatch[]; transfers: readonly Transfer[];
}): Map<string, Cents>;
export type LoadCashBalancesResult =
  | { status: 'computed'; balances: Map<string, Cents> }
  | { status: 'refused'; reason: 'inconsistent-store' };
export async function loadCashBalances(store: Store): Promise<LoadCashBalancesResult>;
```

- [ ] Test (con D2 = A, i dati dell'esempio): conto di `a1` con un affitto +100000 usato da un pagamento, una caparra +80000, una bolletta −12000 abbinata, un giroconto −30000, un'esclusione «privato» −5000, un movimento senza uso −7000, un movimento in attesa (`booked: false`) usato: `a1` vale 138000; un conto cancellato di `a1` conta; una classe con `apartmentId` di `a2` su un conto di `a1` conta per `a1`; `loadCashBalances` rifiuta con `writesBlocked`.
- [ ] Codice: una passata su `movementUses`, i movimenti dei conti (come `listMovements`); il caricamento come `loadAccountBalances`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(core): cash balance of an apartment (#35)`.

### Task 7: il saldo di cassa in Home e Appartamenti (#35) — Aspetta D2

**Files:** `apps/desktop/src/home-data.ts`, `home-model.ts`, `home.ts`, `apartments.ts`, `home.css`, `apartments.css`, `shell-demo.ts`; test `apps/desktop/test/home-data.test.ts`, `home-model.test.ts`, `home.test.ts`, `apartments.test.ts`, `shell-demo.test.ts`.

**Interfaces:**
```ts
// home-data.ts, HomeData `loaded`
cash?: Record<string, Cents>;
// home-model.ts
export function homeModel(input: { /* … */ cash?: Readonly<Record<string, Cents>> }): HomeModel;
export interface HomeCard { /* … */ cash?: Cents }
```

- [ ] Test: `loadHomeData` dà `cash` da `loadCashBalances` (un rifiuto è già `inconsistent` della Home); la card della Home e quella degli Appartamenti dicono «Saldo di cassa € 1.380,00», un negativo «- € 63,00» in rosso, un appartamento senza movimenti «—»; la tabella degli Appartamenti ha la colonna «Saldo di cassa» (num). Al passaggio del mouse: «Entrate meno uscite riconciliate del conto, da sempre» (proposta).
- [ ] Codice: `homeModel` copia `cash` nelle card; `apartments.ts` lo legge dalla card; la Home inventata `DEMO` (`shell-demo.ts`, riga 198) ha un `cash` per ogni appartamento; tolte le frasi «The cash balance is not drawn» in testa a `home.ts` e `apartments.ts`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(desktop): cash balance on Home and Appartamenti (#35)`.

### Task 8: Saldo tra conti dall'ultimo pareggio (#47) — Aspetta D3

**Files:** `packages/core/src/balances.ts`; `apps/desktop/src/balances-data.ts`, `balances.ts`; test `packages/core/test/balances.test.ts`, `apps/desktop/test/balances-data.test.ts`, `balances.test.ts`.

**Interfaces:**
```ts
/**
 * #47 (R535): the last «pareggio» of a pair (D3), read at the end of a day (items of the same day
 * are in no meaningful order); `carried` is what the items up to that day leave in the sign of
 * `pair.amount` (0 with A and C). `undefined`: none, every item is listed.
 */
export function lastEven(pair: BalancePair): { on: ISODate; carried: Cents } | undefined;
// balances-data.ts: `lines` stay every item (their sum is still `amount`).
export interface BalanceCard { /* … */ evenOn?: ISODate; carried?: Cents }
```

- [ ] Test (core, l'esempio di D3): con A `on` è il 2026-03-10 e `carried` 0; con B `on` è il 2026-04-20 e `carried` 5000; due voci dello stesso giorno che portano a zero solo insieme danno quel giorno; nessun pareggio: `undefined`. Desktop: la card mostra solo le righe con data dopo `evenOn`, con sopra «Voci dal pareggio del 10/03/2026» (proposta) e, con B, la riga «Riportato dal 20/04/2026: € 50,00»; una coppia appena portata a zero da un giroconto dice ancora «ultimo giroconto € 120,00 il 10/03/2026» (non «nessuna spesa in comune»); il numero di voci in `cardDetail` per un saldo aperto è quello delle righe mostrate.
- [ ] Codice: `balancesView` mette `evenOn` e `carried` da `lastEven`; `last`, `oneWay` e la differenza tra «nessuna spesa in comune» e «le voci si compensano» restano su tutte le voci; il filtro delle righe sta in `balances.ts` (`cardOf`, `cardDetail`), l'unico che legge `lines`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(balances): list since the last even balance (#47)`.

### Task 9: la fonte della stima (#52) — Aspetta D4 (solo con A)

**Files:** `packages/core/src/tax-store.ts`; `apps/desktop/src/taxes-data.ts`, `taxes.ts`, `demo-data.ts`; test `packages/core/test/tax-store.test.ts`, `apps/desktop/test/taxes-data.test.ts`, `taxes.test.ts`, `demo-data.test.ts`.

**Interfaces:**
```ts
export type EstimateSource = 'typed' | 'copied';
/** #52: per live estimate id, the kind of the last operation on its file by `rev` that is no undo and is not undone: `tax.copy` is `copied` (from the year before), any other `typed`; none found: absent. */
export function estimateSources(
  operations: readonly Operation[], estimates: readonly TaxEstimate[],
): Map<string, EstimateSource>;
// taxes-data.ts, TaxLine
source?: 'typed' | 'copied' | 'mixed';
```

- [ ] Test (core, cartella in memoria): una stima scritta è `typed`; copiata con `copyPreviousTaxYear` è `copied`; copiata e poi cambiata è `typed`; copiata, cambiata e la modifica annullata è `copied`; senza operazioni (registro illeggibile) manca. Desktop: sotto la stima «stima tua», «copiata dal 2025», con due appartamenti diversi «in parte copiata dal 2025» (proposta); nessuna etichetta senza stima.
- [ ] Codice: `loadTaxes` legge `readJournal` una volta e passa le fonti a `taxesView` (nuovo argomento facoltativo `sources?: ReadonlyMap<string, EstimateSource>`); `demoTaxes`, che non ha registro, passa a mano le fonti dei dati inventati (una voce copiata dal 2025, le altre tue) e `demo-data.test.ts` lo controlla.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`; commit `feat(taxes): source of each estimate (#52)`.

### Task 10: la Guida

**Files:** `docs/wiki/02-appartamenti-e-utenze.md`, `03-inquilini-e-contratti.md`, `07-uscite-e-giroconti.md`, `09-tasse-e-scadenze.md`, `10-conguaglio-ed-excel.md`, `15-home-ricerca-storico.md`.

- [ ] Per i task fatti: il selettore in alto (15); saldo di cassa (02, 15); «In arrivo», «In uscita» col tondo vuoto (03); «Da incassare» (10); Saldo tra conti dall'ultimo pareggio (07); «Totale» e fonte della stima (09); «Incassato» dello Storico (15). `pnpm lint`, `pnpm test` (`guide.test.ts`); commit `docs(wiki): guide for plan 98`.

### Task 11: registro

- [ ] R536 in `docs/progress.md`: le scelte «(proposta)» di questo piano, le risposte di user1 a D1–D4, i task fatti e quelli rimasti, `DATA_FORMAT` invariato; risposta del coordinatore in R-G2, R-G7, R-G18, R-G20; aggiornato R432 («Per user1» risolto). `git add`, `pnpm data:check`; commit `docs: R536, plan 98`.
