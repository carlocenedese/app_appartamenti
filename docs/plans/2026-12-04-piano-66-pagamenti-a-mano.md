# Piano 66: pagamenti a mano e correzioni

Chiesto da user1 il 4 dicembre 2026 (R453, risposta 4; R-G10, R-G15; specifica §27).

Core: `payment-store.ts` con `recordManualPayment` (`payment.manual`), `correctPayment` (`payment.correct`) e `detachPayment` (`payment.detach`); il motivo sta in `Operation.reason`. Annullo con le guardie di `undoBlockedBy`.

App: `payment-data.ts` e `payment-panel.ts`; «Registra un pagamento» in «Affitti e pagamenti» e nella scheda; i mesi della scheda con un pagamento aprono la correzione; `notifications.ts` (motivo e annullo).

Fuori: sollecito, proposte per inquilino, note fissate, comando da riga di comando, più di due mesi nel pannello.

File: quelli sopra, `rent.ts`, `tenant.ts`, `tenant.css`, `payables.ts`, `shell-demo.ts`, `movements.ts`, `commands/messages.ts`, con i loro test.
