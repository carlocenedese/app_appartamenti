# Programma dei lavori: decisioni di user1 del 13 dicembre 2026

Base: `main` a 5be248de. Il 13 dicembre 2026 user1 ha risposto alle domande ferme del programma dell'8 dicembre (`2026-12-08-programma-lavori.md`, «Domande per user1»). Le risposte sono nella regola R535 di `docs/progress.md`; i numeri `#N` sono quelli di quel programma.

- 30 voci decise da user1 (29 risposte: #3 e #4 insieme). 25 diventano lavoro, in sei fasi, una per piano: un ramo e una PR ciascuna.
- 4 voci decise «come ora» o «no» (#20, #62, #70, #76): nessun codice; nelle fasi 1 e 6 si tolgono dalle schermate le parti disegnate che non verranno fatte. #81 è una regola di metodo (sotto).
- 9 voci erano già decise da regole precedenti (#6, #7, #8, #9, #11, #26, #44, #72, #73): nessun lavoro.
- Restano aperte: #32 «saldato senza pagamento», #33 «Importo diverso» (regole di calcolo, da chiedere) e #78 Vite 8 (consiglio: restare su Vite 7). Nessuna fase le tocca.

## Come si esegue ogni fase

Come nel programma dell'8 dicembre: piano `docs/plans/<data>-piano-<n>-<nome>.md` dopo una lettura del codice; ramo `feat/<nome>`; un subagente per task con prima i test che falliscono, poi il codice, `pnpm lint`, `pnpm typecheck`, `pnpm test` (da solo); revisore distinto per task, fino a 5 giri; revisione finale del ramo, «Ruling» in `docs/progress.md`, `git add` e `pnpm data:check`; PR e unione con macOS e Windows verdi; prova sulla copia `robin-prova` quando cambia qualcosa che si vede; pagina di avanzamento aggiornata; Guida (`docs/wiki`) aggiornata quando cambiano le schermate.

**Formato dei dati (#81).** Una fase che cambia il formato dei dati alza il numero una volta sola per tutta la fase e chiede a user1 l'approvazione prima dell'unione: dopo, un'app non aggiornata apre la cartella in sola lettura, quindi i due computer si aggiornano insieme. Lo cambiano di certo le fasi 4 (#24) e 6 (#16); per le fasi 2, 3 e 5 lo dice il piano dopo la lettura del codice.

**Proposte di chi scrive il programma.** Le righe segnate «(proposta)» sono scelte d'interfaccia o assunzioni non dette da user1: il piano le può cambiare, e se toccano un importo si chiedono.

**Regole di calcolo.** Le fasi 2, 3 e 4 applicano regole decise da user1 il 13 dicembre (R535). Un caso che quelle risposte non coprono non si decide nel piano: si ferma e si chiede a user1.

## Fasi (in quest'ordine)

### Fase 1, piano 98: interfaccia e letture (S/M, senza cambio di formato)
- #67: il selettore in alto (appartamento, annualità) cambia solo appartamento o annualità e resta nella pagina aperta.
- #68: «In uscita» e il nuovo «In arrivo» (chi entra con un subentro e non è ancora dentro) col tondo vuoto; nel Conguaglio «Da incassare» al posto di «Da pagare». Tabella dei segni (`signs.ts`, REGOLE-FRONTEND «Stati») e legende aggiornate.
- #69: nello Storico la colonna «Incassato» di un'annualità conta solo i canoni incassati, senza forfait.
- #35: saldo di cassa di un appartamento = entrate meno uscite riconciliate del suo conto, da sempre; mostrato in Home e Appartamenti dove oggi è nascosto.
- #47: Saldo tra conti: saldo di sempre, ma l'elenco mostra solo le voci dopo l'ultimo pareggio. Che cosa sia il «pareggio» non è scritto da nessuna parte (R-G18 lo lascia al core): il piano propone una definizione e la chiede a user1 prima di scriverla.
- #51: riga «Totale» nella tabella delle tasse: somma le voci con importo e dice quanti importi mancano.
- #52: accanto a ogni stima la fonte: «stima tua», «copiata dal <anno>», «stimata dal condominio» (la terza solo quando la stima dal condominio esiste). Se oggi la fonte non è salvata e salvarla cambia il formato dei dati, la voce si ferma e si chiede a user1 se farla qui con il cambio di formato o più avanti.
- #62 e #70: tolte dalle schermate le voci previste senza importo in Scadenze e la voce «Registro e backup» delle Impostazioni.
- Fatto quando: le schermate mostrano quanto sopra con i dati inventati del browser e sulla copia; nessun numero di formato cambiato.

### Fase 2, piano 99: conguaglio, saldi parziali (M/L)
- #29: «Segna un saldo» accetta l'importo ricevuto; la differenza resta da saldare e il periodo non è «saldato» finché non arriva.
- #28: il saldo segnato di un conguaglio supplementare conta anche l'eccedenza d'affitto spostata nei mesi chiusi, come già fanno il calcolo della chiusura e il saldo dell'inquilino. Si toglie la scorciatoia della schermata Conguaglio che oggi la sottrae a mano (`apps/desktop/src/settlement-data.ts`, R-G13). Il caso di un credito fatto solo di eccedenza (oggi rifiutato) non è nella risposta di user1: il piano lo chiede.
- #31: la restituzione della caparra di chi esce segna da sola il saldo del conguaglio **solo se la caparra lo copre tutto**; se non basta, la parte coperta conta come saldo parziale (#29) e resta da versare la differenza (esempio di user1: deve € 550, caparra € 500, restano € 50).
- Fatto quando: test del core per saldo parziale, eccedenza, caparra che copre tutto e caparra che non basta; la schermata Conguaglio mostra il residuo dopo un saldo parziale; annullo di ogni scrittura.

### Fase 3, piano 100: banca, F24 e IMU (M/L)
- #39: «Non è questa bolletta» su un addebito con una bolletta proposta: l'addebito torna da classificare e quella proposta non ricompare.
- #41: annullare una conferma fatta con «Ricorda» toglie con un solo «Annulla» anche le classificazioni automatiche create dalla sua regola.
- #43: una restituzione scritta a mano e il giroconto uguale arrivato dopo con l'estratto si collegano da soli: il denaro conta una volta nel Saldo tra conti.
- #46: un F24 pagato da un appartamento per sé esce dalle «voci da chiarire» quando è confermato per quell'appartamento.
- #63: un F24 confermato per un appartamento si può riassegnare; Robin dice prima che cosa cambia.
- #56: un appartamento può entrare in un gruppo F24 con una rata già pagata; Robin avvisa che l'importo atteso di quella rata cambia.
- #58: per l'F24 dell'IMU Robin propone «Ricorda» con la spunta accesa, come per le entrate.
- Fatto quando: ogni voce ha il suo test nel core e il suo annullo; provato sulla copia con un estratto di prova.

### Fase 4, piano 101: affitti (L)
- #24: l'affitto di una presenza ha uno storico: più importi, ognuno «valido dal» mese X; lo storico è la fonte dell'affitto della presenza. Dove si applica (griglia degli Affitti, arretrati, conguaglio, cedolare, storico del canone del contratto) lo elenca il piano dopo la lettura del codice e lo chiede a user1 dove un importo cambia. (proposta) Un'operazione «Cambia affitto dal mese…» nella scheda dell'inquilino, annullabile.
- #21: un giorno di scadenza dell'affitto per appartamento (impostazione dell'appartamento): sul mese in corso «scade 05/12», rosso dopo quel giorno. (proposta) Senza giorno impostato, tutto come oggi.
- #25: nei giorni prima dell'inizio di un'annualità che non comincia il giorno 1, Home, Appartamenti e Affitti mostrano già la nuova annualità, vuota, al posto dell'errore di oggi. Sta qui e non nella fase 1 perché tocca la griglia degli Affitti, come #24 e #21.
- Fatto quando: test del core per un cambio d'affitto a metà annualità (arretrati e conguaglio), scadenza prima e dopo il giorno, annualità che comincia il 15; i dati esistenti si leggono come un affitto con un solo importo.

### Fase 5, piano 102: bollette attese e ricevute (M)
- #3 e #4: Robin aspetta le bollette per fornitore, non per tipo; avvisa quando un fornitore non manda la bolletta attesa; un'utenza chiusa si segna «cessata» e da lì non si aspetta più.
- #14: «Segna pagata» su una scadenza accetta una ricevuta PDF facoltativa, salvata nella cartella dell'appartamento e collegata alla voce; si apre dalla voce.
- Fatto quando: due fornitori dello stesso tipo danno due attese distinte; un'utenza cessata non avvisa; una ricevuta si collega, si apre e si toglie con l'annullo.

### Fase 6, piano 103: subentro riprendibile (M/L)
- #16: il subentro si può interrompere: Robin salva i passi fatti e propone «Continua il subentro» ((proposta) dalla scheda dell'appartamento e da Home). Il subentro finito resta un'operazione annullabile.
- #17: una nota libera del subentro (chiavi, stato dei locali, pagante, invio del prospetto), senza regole; tolti dalla schermata i campi separati disegnati.
- #20: le trattenute restano scritte a mano nel prospetto (nessun cambio).
- Fatto quando: un subentro lasciato al passo 3 si riapre al passo 3 dopo un riavvio; «Annulla» su un subentro finito toglie tutto come oggi.

## Fuori programma

- Tauri 2.13 con il plugin dialog 2.9.0, dal 14 dicembre (già in programma, prima della fase 1).
- Prova su Windows dell'installer Robin, poi etichetta `v0.1.0` creata da user1 e «Approve».
- PR 179 e 180 (azioni dei workflow): aspettano user1.
