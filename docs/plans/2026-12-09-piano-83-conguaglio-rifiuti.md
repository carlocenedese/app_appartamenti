# Piano 83: conguaglio, i rifiuti della chiusura spiegati

**Goal:** programma dei lavori dell'8 dicembre 2026, Fase 5 (#30). Richiesta di partenza: R-G12 (seconda voce) in `docs/design/RICHIESTE-AL-BACKEND.md`; regole R428, R431 (9), R344, R359 in `docs/progress.md`.

**Architecture:**
- Core: `closePeriod` rifiuta come oggi, con gli stessi motivi nello stesso ordine. Il rifiuto `cannot-close` ha già, per affitti e forfait, inquilino, mese e importo. Le voci in attesa (`kind: 'item'`) hanno in più il motivo come codice (`reason`): `debit` (in attesa dell'addebito), `unverified` («da verificare», B1), `amount-differs` («importo diverso»), `owner-share` («parte della proprietà maggiore della rata»), `recovery` (recupero in attesa del pagamento, R197). I motivi di `PendingItem` diventano un tipo chiuso con i quattro testi di oggi, che restano com'erano per l'Excel.
- Desktop, Conguaglio: un periodo provvisorio già finito ha «Chiudi il conguaglio» accanto alla nota (la chiusura dalla scheda di R-G12, rimandata dal piano 39). Il rifiuto si mostra sotto, come elenco in italiano, una riga per affitto o forfait mancante (inquilino, mese, importo) e per voce in attesa (bolletta con tipologia e periodo, rata con tipo e scadenza, e il motivo). Ogni riga porta dove si sistema, se la pagina c'è: affitti e forfait alla scheda dell'inquilino, le bollette alle Bollette solo quando mostrano quel periodo (R431, 9), le rate del condominio al Condominio, le rate e il dicembre della TARI a «Scadenze e pagamenti». Prima della chiusura una conferma dice che cosa fa e che da Robin non si annulla (revisione distinta, C1). Gli altri rifiuti hanno una frase ciascuno.

**Tech Stack:** TypeScript strict (core, desktop, vitest, happy-dom). Nessun Rust, Python, dipendenza o schema nuovo (`DATA_FORMAT` invariato).

## Global Constraints

- Nessuna regola di calcolo: quali condizioni bloccano e gli importi restano come sono. Quello che i motivi di oggi non spiegano si riporta, non si inventa.
- Il rifiuto della TARI di dicembre (`tari-december-missing`) arriva solo dopo che affitti e voci sono a posto, e nomina un dicembre solo: resta così.
- Metodo del progetto: test che falliscono con valori scritti a mano, `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo (con `PYTHON=…`), commit per task; i file di test toccati anche con `TZ=America/Los_Angeles`. Nessun subagente e nessun revisore distinto in questa esecuzione: lo dice il resoconto.

---

### Task 1: il motivo delle voci in attesa (core)

**Files:** `packages/core/src/conguaglio.ts`, `period-close.ts`; test `conguaglio.test.ts`, `period-close.test.ts`.

**Interfaces:** `PendingReason` (i quattro testi), `CloseWaiting = 'debit' | 'unverified' | 'amount-differs' | 'owner-share' | 'recovery'`; `CloseMissing` voce `{ kind: 'item'; itemType; itemId; reason: CloseWaiting }`; `canClosePeriod` riceve il `reason` delle voci.

- [ ] Test: `canClosePeriod` con una voce senza motivo dà `debit`, con «importo diverso» `amount-differs`; `closePeriod` di un periodo con una bolletta non addebitata rifiuta con la voce e `reason: 'debit'`.
- [ ] Codice.

### Task 2: «Chiudi il conguaglio» e l'elenco dei rifiuti (desktop)

**Files:** `apps/desktop/src/settlement-data.ts`, `settlement.ts`, `settlement.css`, `shell-demo.ts`; test `settlement-data.test.ts`, `settlement.test.ts`.

**Interfaces:** `closeLines(refusal, input): CloseLine[]` puro, `CloseLine = { text: string; target?: { tab: 'bollette' | 'condominio' } | { tenantId: string } }`; `closeSettlement(io, { apartmentId, periodLabel })`: `ActionOutcome` con `lines` quando il rifiuto si spiega riga per riga; `SettlementActions.close`.

- [ ] Test: le righe in italiano di un affitto, un forfait, una bolletta e una rata con il motivo; i collegamenti (scheda inquilino, Bollette solo sul periodo che mostrano, Condominio, nessuno per la TARI); il pulsante solo su un periodo provvisorio finito; il rifiuto disegnato come elenco; una chiusura riuscita ricarica.
- [ ] Codice.

### Task 3: registro

- [ ] R508 in `docs/progress.md`; risposta del coordinatore in R-G12; `git add`, `pnpm data:check`.
