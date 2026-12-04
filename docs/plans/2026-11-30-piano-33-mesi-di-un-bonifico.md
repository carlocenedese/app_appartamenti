# Piano 33: i mesi di un bonifico (core)

Richiesto da «Scegli i mesi» della schermata 04 «Da rivedere · Movimenti». Scelta di user1 del 30
novembre 2026: seguire R4 così com'è scritta (spec §42). Ramo `feat/core-mesi-bonifico`, da `main`.

## Che cosa entra

`packages/core/src/income-months.ts`, puro:

1. `rentMonths`: i mesi delle presenze dell'inquilino nell'appartamento, dal primo fino a 12 mesi
   dopo il bonifico (un anticipo, come B5), ciascuno con il dovuto (affitto più forfait della
   presenza di quel mese) e il pagato (pagamenti `canone` confermati, per `forMonth`).
2. `proposedRentMonths`: i mesi con qualcosa da pagare, dal più vecchio, finché l'importo basta.
3. `rentParts`: per i mesi scelti, le parti `canone` della conferma (`confirmIncome`): dal mese
   più vecchio, ognuno fino a quanto gli manca, l'ultimo anche in parte; quello che avanza lo
   dice (`leftover`), non lo sposta. I mesi già pagati o senza presenza non prendono niente.

## Decisioni

R421 in `docs/progress.md`.
