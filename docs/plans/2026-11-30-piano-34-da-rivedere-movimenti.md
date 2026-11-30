# Piano 34: Da rivedere · Movimenti

Schermata 04. Scelte di user1 del 30 novembre 2026: la 04 lavora sui movimenti già importati
(l'importazione degli estratti dall'app è un piano a parte, da finire su un computer con Rust); la
riconciliazione automatica gira all'apertura, come la lettura di Da_smistare; «Scegli i mesi»
segue R4 (piano 33, PR #103). Ramo `feat/frontend-movimenti-04`, sopra il piano 33.

## Che cosa entra

1. `movements-data.ts`: la riconciliazione automatica (`runReconciliation`); i movimenti da
   rivedere da una prova senza scrivere (proposte degli incassi, abbinamenti da confermare,
   esclusioni proposte); le conferme: bonifico diviso sui mesi (`rentParts`, `confirmIncome`),
   addebito abbinato (`confirmMatch`), esclusione con motivo (`excludeMovement`).
2. `movements.ts`: la tabella (data, movimento con il conto, importo, proposta di Robin, un'azione
   per riga), la selezione con «Escludi con motivo», l'effetto della conferma con i mesi da
   scegliere e il pagante da ricordare.
3. Ossatura: pagina `#/movimenti` con le schede «Documenti» e «Movimenti» di Da rivedere; la
   riconciliazione automatica dopo la lettura di Da_smistare, con un messaggio; in «Notifiche» le
   riconciliazioni automatiche; «Annulla» per incassi e uscite (cancellazione voce per voce, R121).

## Che cosa resta fuori

- L'importazione degli estratti conto dall'app.
- Giroconti e uscite da confermare (fasi `transfers` e `outgoing`): restano alla riga di comando
  finché non ci sono le schermate 15 e 16.
- I conteggi nelle schede.

## Decisioni

R422 in `docs/progress.md`.
