# Piano 54: pagamento a un inquilino (Da rivedere · Movimenti)

Chiesto da user1 il 3 dicembre 2026 («Fai tutti quanti in sequenza»): prima delle sei parti rimaste. Entra `confirmTenantOutgoing` (R130).

## Che cosa dà il core

- Registra un'uscita del conto (proposta `p-uscita-`, mai un F24) come pagamento a un inquilino che ha una presenza nell'appartamento del conto: caparra, conguaglio, altro, oppure rimborso di affitto pagato in più (`rentRefund`, solo per un mese con un credito aperto).
- Sempre a mano, nessuna regola. Un'operazione `outgoing.tenant`.

## Che cosa si aggiunge

- Nel pannello «Classifica il movimento», se l'appartamento del conto ha inquilini e la proposta non è un F24: «È un pagamento a un inquilino». Porta al pannello «Pagamento a un inquilino» dello stesso movimento; «È una spesa» torna indietro.
- Pannello: **Inquilino \*** (nessuno scelto, anche se è uno solo), **Che cosa \*** (Caparra restituita, Conguaglio restituito, Rimborso di affitto pagato in più, Altro), **Mese \*** solo dove conta:
  - conguaglio: dice a quale periodo va; dai mesi di presenza fino a quello del movimento, nessuno scelto; senza mesi di presenza la scelta non c'è;
  - rimborso di affitto: solo i mesi con un credito aperto dell'inquilino, con il suo importo. Senza crediti la scelta non c'è.
  - caparra e altro: il mese non entra in nessun conto del core; si manda quello del movimento, senza chiederlo.
- Una frase per scelta dice che effetto ha.
- L'avviso «la controparte è un conto da cui paga un inquilino» ora indica il pulsante.
- Notifiche: «Annulla» per `outgoing.tenant`, con parole sue, anche per un periodo chiuso.

## Che cosa resta fuori

- Dividere un'uscita tra più inquilini o più voci (il core scrive un solo pagamento).
- Avvisare se la stessa restituzione è già segnata a mano.

## File e test

- `movements-data.ts` (inquilini della proposta, `confirmTenantPayment`), `movements.ts`, `notifications.ts`, `shell-demo.ts`; test degli stessi file e cartella di prova.
- Dati: inquilini solo dell'appartamento del conto; mesi; crediti; ogni rifiuto; scrittura e annullo. Pannello: campi obbligatori, mese che compare e sparisce, che cosa manda, ritorno.
