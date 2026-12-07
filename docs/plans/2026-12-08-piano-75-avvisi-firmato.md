# Piano 75: avvisi del modulo firmato mancante

Parte rimandata dal piano 73 (R494, R495). Ruling R497 in `docs/progress.md`.

## Obiettivo

Chi non ha ancora riportato il modulo della caparra firmato si vede nella Home e nell'elenco degli inquilini, senza aprire ogni scheda.

## Regola

Una presenza conta quando:

- è in corso nel mese di oggi;
- Robin ha una cartella ricordata per lei (`tenantFolder`);
- nessuno ha spuntato «Firmato ricevuto»;
- nella cartella non c'è un PDF firmato (regola dei nomi di R495).

## Task

1. `unsignedStays(store, month)` in `apps/desktop/src/tenant-folder-data.ts`, condiviso.
2. Home: `loadHomeData` aggiunge `modulo:firmato-mancante` ai conteggi dell'appartamento; `home-model.ts` lo dice a parole e lo mette nella famiglia degli inquilini.
3. Elenco degli inquilini: `TenantLine.unsigned`, impostato da `loadTenantsData`; `tenants.ts` mostra segno e parola accanto alla caparra.
4. Test: `home-data`, `tenants-data`, `tenants`.
