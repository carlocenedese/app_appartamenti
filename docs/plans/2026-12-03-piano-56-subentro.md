# Piano 56: Subentro (schermata 14)

Chiesto da user1 il 3 dicembre 2026 («Fai tutti quanti in sequenza»): terza delle sei parti.

## Che cosa dà il core

- `recordTakeover`: chiude la presenza di chi esce all'ultimo mese, apre quella di chi entra dal mese dopo (stessa camera, stessa fine), aggiorna il contratto. Un'operazione annullabile.
- `saveTenant`: una persona nuova, in un'operazione a parte.
- `loadDepositReturn`: il prospetto della caparra, con le trattenute scritte dalla persona. Non si salva.
- Non dà: i passi di un subentro in corso (R-G14), le trattenute salvate (R-G15), il conguaglio provvisorio di chi esce (regola aperta, decide user1).

## Che cosa si aggiunge, nella scheda dell'inquilino

- **Subentro**: «Registra un subentro» con ultimo mese, chi entra (persona nota o nuova), affitto, forfait, caparra attesa. Nessun valore proposto; accanto c'è quello di chi esce. Solo se la presenza è in un solo contratto, non è già stata sostituita e resta almeno un mese.
- **Prospetto della caparra**, per chi è in uscita o uscito: le righe del core, il saldo, quello che aspetta o è da verificare, «Aggiungi una trattenuta» (vale per il prospetto, non si salva), o il motivo per cui non si calcola.
- Se il subentro è rifiutato, la persona nuova appena scritta è tolta. Se la scrittura si interrompe a metà Robin non tocca altro e lo dice.
- Notifiche: «Annulla» per `tenancy.takeover`. La persona nuova resta tra le persone conosciute.

## Che cosa resta fuori

- Il percorso a sei passi con «Salva ed esci»: il core non registra i passi. Il conguaglio provvisorio: regola aperta. I moduli: i modelli Word stanno nella cartella, e la scelta del modello arriva con la scheda «Moduli». L'invio e il controllo del bonifico: il bonifico si riconosce in «Da rivedere» (piano 54). La consegna delle chiavi: il core non ha il campo.
- L'imposta di registro del subentro (specifica, trattenute di una cessione): si scrive come trattenuta, nessun importo nel codice.
- Un'uscita già scritta: il core dà a chi entra la fine di chi esce, quindi il subentro dall'ultimo mese già scritto non si può fare; il pannello dice fino a quando resta chi entra (domanda per user1).
- Con i dati fissi le due parti non ci sono: servono letture vere.

## File e test

`takeover-data.ts`, `takeover.ts`, `tenant.ts`, `tenant.css`, `shell-demo.ts`, `notifications.ts`; `takeover.test.ts` (sulla cartella di prova con il core vero: lettura, scrittura, annullo, rifiuti, prospetto; e la vista).
