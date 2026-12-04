# Piano 37 · Appartamento, Bollette (Figma 07 e 07b)

La scheda Bollette di un appartamento: le bollette e le rate del periodo di conguaglio in corso, con lo stato che dà il core, il riquadro con tre importi e i filtri «Tipologia» e «Stato». Scelte di user1 del 1° dicembre 2026 (R426).

## Che cosa entra

- `apps/desktop/src/bills-data.ts`
  - `billsList(input, result)`, pura, sopra `loadExcelInput` e `calcConguaglio`:
    - una riga per bolletta e rata dell'appartamento contata (`excelItems`), in attesa (`pending`) o fuori dal conguaglio ma con mesi nel periodo;
    - stato: pagata; importo diverso (bolletta contata con addebito diverso dal documento, o rata in attesa per «importo diverso»); in attesa (senza addebito); da verificare (`UNVERIFIED`, B1); da controllare (gli altri motivi del core, mai mostrati); fuori conguaglio.
  - Riquadro con gli importi dei documenti (`expectedDebit`): totale = contano + in attesa; le voci fuori conguaglio non entrano.
  - Ordine: scadenza, altrimenti ultimo addebito, altrimenti fine del periodo, dalla più recente; poi per `id`.
  - `loadBillsData(store, { apartmentId, periodLabel })`: rifiuti del core come stati italiani (`inconsistent`, `missing`, `no-period`, `not-computable` per `SettlementInputError`), mai il testo del core.
- `apps/desktop/src/bills.ts` e `bills.css`: chip «Annualità 2026-27» o «Contratto 2024-29», riquadro, filtri come `select` nella pillola della barra in alto, tabella con icona della tipologia, legenda della colonna Stato con la «i» (`legendHeader`, ora condivisa con la 05), nota in fondo.
- Il periodo è il primo in corso del cruscotto (R316), come nella 05.
- Icone delle tipologie e segno «presto» presi da Figma.

## Che cosa resta fuori

- «Aggiungi bolletta» e «Apri la cartella Da_smistare»: manca la procedura e l'app non apre cartelle (R-G11).
- Il menu dei tre puntini di ogni riga: non è disegnato che cosa contiene.
- Selettore del periodo: si vede solo quello in corso.

## Prove

Test di `loadBillsData` sui file (bolletta pagata, con importo diverso, in attesa, da verificare, fuori conguaglio, di un altro periodo, rata TARI; rifiuti), della vista (parole delle righe, riquadro, filtri, stati senza elenco) e anche con `TZ=Pacific/Auckland` e `TZ=America/Los_Angeles`.
