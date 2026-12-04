# Piano 32: Da rivedere · Documenti

Seconda metà della schermata 03. Scelte di user1 del 30 novembre 2026: correzioni a mano (core del
piano 30, PR #100), anteprima con pdf.js. Ramo `feat/frontend-da-rivedere`, sopra il piano 31.

## Che cosa entra

1. `review-data.ts`: i documenti in attesa (`pendingDocuments`) con il loro PDF ritrovato per hash
   in Da_smistare e letto di nuovo; perché aspettano (`importBill` con `holdForReview`, che per un
   documento già in attesa non scrive niente); la conferma con le correzioni e lo spostamento del
   PDF; «Non è una bolletta».
2. `review-model.ts`, puro: i campi come li mostra la schermata (valore, sicurezza, dove) e le
   correzioni dai testi scritti (`€ 46,20`, `gg/mm/aaaa`), con gli errori campo per campo.
3. `review.ts`: un documento alla volta («Documento 1 di 3», Precedente, Successivo), prima i campi
   da controllare e poi quelli letti con sicurezza, il segno della sicurezza accanto a ogni campo,
   l'appartamento, «Non è una bolletta», «Salta per ora», «Conferma la bolletta».
4. `pdf-view.ts`: la pagina del campo in focus disegnata da pdf.js con il riquadro del campo.
   Dipendenza nuova `pdfjs-dist` 6.5.438 (Apache-2.0, pubblicata il 1° novembre 2026).

## Che cosa resta fuori

- «Va bene così» sull'allarme consumi (R332): l'allarme si legge nell'avviso, non si spegne.
- «Mostra questa bolletta agli inquilini»: il core non copia nelle cartelle condivise.
- La scheda «Movimenti» di Da rivedere (04): piano successivo.
- Correzioni degli avvisi TARI (R418).

## Decisioni

R420 in `docs/progress.md`.
