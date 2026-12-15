# Richieste dalla chat grafica al back-end

Formato di ogni voce:

## R-G1 Titolo breve

- Vorrei: ...
- Perché: ...
- Priorità: alta/media/bassa
- Risposta del coordinatore: (Fattibile / Fattibile con modifiche / Non fattibile) + motivo

## R-G1 Il nome dell'app è Robin

- Vorrei: che il nome mostrato all'utente sia «Robin» al posto di «Bollette» (titolo della finestra, nome del pacchetto desktop, intestazioni di PDF ed Excel). I nomi interni nel codice possono restare come sono.
- Perché: decisione di user1 del 18 novembre 2026; il marchio è il pettirosso (robin). Le linee guida sono in `docs/design/branding/index.html`, tag `design-vesti-robin-v1`.
- Priorità: media
- Risposta del coordinatore: (fatto in parte, R411: titolo della finestra, `<title>`, riga della versione. R511: PDF ed Excel non dicono il nome dell'app, né nel testo né nei metadati, quindi niente da cambiare; nome del pacchetto desktop e rilascio aspettano user1.)

## R-G2 Entrate e uscite per mese, per appartamento

- Vorrei: per ogni appartamento, il totale delle entrate e delle uscite riconciliate di ciascuno degli ultimi sei mesi, più il saldo di cassa a fine mese.
- Perché: la veste «Banca moderna» mostra un grafico del flusso di cassa e una linea di andamento per appartamento. In `docs/design/vesti/` sono disegnati come esempio, non come dato.
- Anche la schermata 05 (Appartamenti, piano 35) mostra il saldo di cassa di oggi in ogni card e nella tabella: fatto con il piano 98 (R536, #35): il saldo di cassa di oggi è in card, tabella e Home.
- Priorità: bassa
- Risposta del coordinatore: (fatto in parte, R536, #35: il saldo di cassa di oggi, `cashBalances`, cioè la somma dei movimenti del conto dell'appartamento con un uso confermato, da sempre, in Home e in Appartamenti. Resta il flusso di cassa per mese degli ultimi sei mesi.)

## R-G3 Livelli del cruscotto

- Vorrei: sapere quando un appartamento è «a posto», «da fare» o «scaduto» (soglie e ordine dei codici del cruscotto).
- Perché: tutte le vesti mostrano tre livelli con forma e colore; `STATO-BACKEND.md` dice che non sono decisi. La variante «Sorbetto» di Bollino discreto funziona anche senza livelli.
- Priorità: media
- Risposta del coordinatore: decisa da user1 (R453 risposta 17, variante A il 4 dicembre 2026; R476): rosso solo per ciò che ha la data passata (`:in-ritardo`, `condominio:senza-addebito`, `conguaglio:canone-non-incassato`); `movimento-senza-uso` e `consumi:rosso` sono «da fare». Fatto in `home-model.ts`.

## R-G4 Ricerca globale (Ctrl K)

- Vorrei: una ricerca unica su appartamenti, inquilini, bollette, scadenze, movimenti, saldi tra conti e file, con risultati raggruppati per tipo e un testo breve per riga (importo, data, stato).
- Perché: la spec (sezione 29) la prevede in alto in ogni schermata; è disegnata in Figma, schermata 19 di «Schermate · Banca Indaco chiaro».
- Priorità: media
- Risposta del coordinatore: (fatto in parte, R510: Cerca ha anche i gruppi «Movimenti», da `listMovements`, e «File», da `listApartmentFiles`; ogni riga apre la pagina che la mostra. Restano l'apertura del file stesso dalla ricerca e un indirizzo per la singola scadenza.)

## R-G5 Operazioni recenti con autore e Annulla

- Vorrei: le ultime 3-5 operazioni del registro con chi l'ha fatta, quando, una frase leggibile e, se si può ancora, il comando Annulla.
- Perché: la Home le mostra (sezioni 4 e 29); disegnata nella schermata 02.
- Priorità: media
- Risposta del coordinatore: (fatto in parte, R510: la Home mostra le ultime cinque operazioni di `recentOperations` con chi, giorno e ora e il collegamento a Notifiche; «Annulla» resta in Notifiche.)

## R-G6 Bolletta attesa e non ancora arrivata

- Vorrei: per appartamento e fornitore, la bolletta che di solito arriva in quel periodo e non c'è ancora (per esempio «acqua di ottobre–dicembre, di solito a gennaio»).
- Perché: la spec (sezione 10) la elenca tra le segnalazioni; nella schermata 07 è una nota sotto le bollette. Se non c'è il dato, la nota sparisce.
- Priorità: bassa
- Risposta del coordinatore:

## R-G7 Incassi e costi per annualità, per appartamento

- Vorrei: per ogni appartamento e annualità due totali con le loro voci.
  - Incassato: affitti, più le bollette pagate dagli inquilini (forfait e conguagli versati).
  - Costi: bollette e utenze, condominio, imposte (IMU, registro, cedolare secca), spese straordinarie.
- Perché: lo Storico (schermate 12 e 12b) li mostra in barre divise per voce, con un menu che si apre al passaggio del mouse. user1 vuole la cedolare tra i costi (24 novembre 2026).
- Da decidere con user1: la cedolare si calcola per contribuente e per anno solare. Nel disegno è attribuita all'appartamento in proporzione ai canoni dell'annualità (aliquota dalla configurazione). Questa ipotesi va confermata: è una regola di calcolo. (Fatto per la cedolare, R471: colonna «Cedolare ripartita» nello Storico.)
- Priorità: bassa
- Risposta del coordinatore: (fatto in parte, R536, #69: «Incassato» per annualità nello Storico, solo canoni, senza forfait né caparra, nel mese a cui l'affitto si riferisce, come la base della cedolare (`rentsByYear`). Restano le bollette pagate dagli inquilini e i costi del proprietario per annualità.)

## R-G8 Larghezza minima della finestra

- Vorrei: una larghezza minima della finestra di Robin (`minWidth` in `apps/desktop/src-tauri/tauri.conf.json`), oggi assente; la finestra si apre a 800 × 600.
- Perché: le schermate sono flessibili da 1440 a 1024 px con la barra laterale intera (README delle schermate, «Finestra stretta»). Sotto 1024 lo spazio per il contenuto scende a meno di 500 px.
- Deciso da user1 (26 novembre 2026): larghezza minima 1024 px. Nessuna barra a sole icone. Proposta: `"minWidth": 1024` (e `"width": 1280` all'apertura, così la finestra parte già larga).
- Priorità: media
- Risposta del coordinatore:

## R-G9 Annullare un abbinamento o un giroconto automatico (fatto, R458)

- Vorrei: per gli abbinamenti (`match.reconcile`) e i giroconti (`transfer.reconcile`) scritti da soli, una cancellazione voce per voce come `cancelAutomaticPayment` (R121): il movimento torna da rivedere e non diventa più automatico.
- Perché: in «Notifiche» Robin offre «Annulla» sulle riconciliazioni automatiche dell'apertura (piano 34, R422). Annullare l'operazione intera non basta: all'apertura dopo si riscriverebbe uguale (R118). Oggi «Annulla» c'è solo per gli incassi; le uscite aspettano la schermata 16.
- (fatto, R506: «Cambia lo scopo» in Notifiche, `setTransferPurpose`; la gamba si scollega già dalla riga «Riconciliati i giroconti») Dal piano 47 (R440): un giroconto confermato a mano non si annulla più da Notifiche dopo che `transfer.reconcile` gli ha collegato l'altra gamba, quindi il suo scopo (e l'effetto sul saldo tra conti) non si cambia dall'app. Serve poter togliere la gamba collegata, o cambiare lo scopo con un comando.
- Priorità: media
- Risposta del coordinatore:

## R-G10 Affitti e pagamenti (06): pagamento a mano, sollecito, in regola

- Vorrei:
  - (fatto, R460) un comando che registra un `canone` a mano (inquilino, data, importo, mese, nota; annullabile), come descritto in spec §27;
  - (fatto, R507: `tenantReminder` e «Prepara messaggio» nella scheda inquilino; solo i mesi non incassati, non i parziali) il testo del sollecito per un inquilino e i mesi non incassati;
  - (fatto, R507: l'avviso nella scheda inquilino) per un inquilino, le proposte aperte di Da rivedere · Movimenti che potrebbero essere sue («Un bonifico di € 960,00 del 05/11 potrebbe essere di …»);
  - la regola di «in regola» per il conto «3/4 in regola» sopra la griglia: un mese parziale o da verificare conta?
- Perché: la schermata 06 (piano 36) li mostra; senza, i pulsanti, l'avviso e il conto non si vedono.
- Priorità: media
- Risposta del coordinatore:

## R-G11 Bollette (07): aggiungere una bolletta e aprire Da_smistare

- Vorrei:
  - (fatto, R505) la procedura per aggiungere una bolletta a mano dalla scheda: scelta di user1 dell'8 dicembre, sia senza PDF sia con un PDF scelto dal computer (Robin ne fa una copia dove archivia le bollette), e «Collega il PDF» dopo; formato dei dati 12;
  - (fatto, R503) un comando dell'app che apre la cartella Da_smistare dell'appartamento nel Finder o in Esplora risorse (serve un plugin Tauri con licenza ammessa).
- Perché: la schermata 07 (piano 37) ha i due pulsanti; senza, non si vedono.
- Priorità: bassa
- Risposta del coordinatore:

## R-G12 Conguaglio (08): saldi parziali, chiusura dalla scheda, saldo di chi esce

- Vorrei:
  - un saldo segnato in parte: «Segna un saldo» con l'importo ricevuto, che lascia da segnare la differenza (oggi `markTenantSettled` segna solo tutto quello che resta);
  - per la chiusura dalla scheda («Chiudi il conguaglio»), i rifiuti di `closePeriod` con i dati che servono a spiegarli: affitti non incassati e voci in attesa, mese per mese;
  - che la restituzione della caparra (prospetto e subentro) segni anche il saldo del conguaglio di chi esce e riceve soldi: dalla 08 non si segna (scelta di user1), e finché non è segnato il periodo non arriva a «saldato».
- Perché: la schermata 08 (piano 39) e le scelte di user1 del 1° dicembre 2026 (R428).
- Priorità: media
- Risposta del coordinatore: (fatto in parte, R508: la seconda voce, «Chiudi il conguaglio» con i rifiuti di `closePeriod` riga per riga e il motivo di ogni voce in attesa; fatte anche le altre due, R537: il saldo segnato in parte e il saldo di chi esce, con la restituzione della caparra.)

## R-G13 Conguaglio supplementare: l'eccedenza d'affitto spostata nel saldo

- Vorrei: che `markTenantSettled({ supplementary: true })` conti l'eccedenza d'affitto spostata nei mesi chiusi dopo la chiusura (`excessMoved`, B5 a), come fanno `closingOf` e `tenantBalance` quando la ricevono. Oggi il segno la lascia fuori: un credito che è solo eccedenza spostata viene rifiutato con `no-supplementary`, e uno insieme ad altro supplementare non si chiude mai.
- Perché: la schermata 08 (piano 39) offre in «Segna un saldo» quello che il segno scrive davvero, togliendo l'eccedenza a mano (scorciatoia segnata nel codice); va tolta quando il core è d'accordo con sé stesso.
- Priorità: media
- Risposta del coordinatore: (fatto, R537: il segno del supplementare conta l'eccedenza spostata, e un supplementare fatto solo di eccedenza si segna.)

## R-G14 Inquilini (09): documenti richiesti e passi del subentro

- Vorrei: (1) (fatto in parte, R507: colonna Documenti degli Inquilini dai moduli della cartella, dal contratto in `Contratto` e dalla registrazione salvata; senza codice del cruscotto) per ogni inquilino e annualità i documenti richiesti dalla sezione 31 (modulo caparra, modulo caparra firmato, contratto di pertinenza, registrazione all'Agenzia delle Entrate; per un cessionario la traccia dell'inquilino sostituito; per chi esce il modulo firmato di restituzione) con quali ci sono e quali mancano, e il codice del cruscotto quando ne manca uno; (2) lo stato di un subentro in corso (a che passo è, su quanti), per «Subentro al passo n di 6» e «Continua il subentro».
- Perché: la schermata 09 (piano 40) mostra la colonna Documenti con la sua legenda e l'avviso del subentro con il passo. Oggi il core non registra né i documenti per inquilino né i passi del subentro: la colonna è nascosta e l'avviso dice solo chi esce e chi entra.
- Priorità: media
- Risposta del coordinatore:

## R-G15 Scheda inquilino (10): correggere un pagamento, note fissate, prospetto dell'uscita

Chiesto il 2 dicembre 2026 (piano 42, R434).

- **Correggere un pagamento** (fatto, R460; schermata 10b): cambiare l'inquilino o il mese di un canone già registrato (anche due mesi, come in 42 R4), oppure sganciarlo dal bonifico, con un **motivo obbligatorio** che va nel registro e da cui la correzione si annulla. Oggi il core ha solo l'annullo di un pagamento automatico (`cancelAutomaticPayment`) e la conferma dei mesi di un movimento. Serve un comando solo, perché annullare e riconfermare sono due voci di registro senza motivo.
- **Il bonifico di un mese**: per il pannello serve leggere di un canone la data, l'importo, il pagante e se viene dall'estratto conto (oggi si ricava dai record `payment`; va detto se è la via giusta).
- **Note fissate** (non fatto, R507: la nota non ha un campo per fissarla; le note delle presenze si vedono nella scheda «Note») e note sull'inquilino (già in R-G14): la scheda mostra in alto la nota fissata con chi l'ha scritta e quando.
- **Prospetto dell'uscita**: `loadDepositReturn` vuole le altre trattenute (`extraCharges`) scritte da user1. La scheda oggi lo chiama senza trattenute e lo dice. Serve sapere dove si salvano le trattenute già scritte (imposta di subentro e simili), per mostrare la stessa cifra del prospetto.
- **Giorno di scadenza dell'affitto**: la schermata scrive «scade 05/12» sul mese in corso. Non è una regola scritta (R425): se user1 la vuole, serve un'impostazione dell'appartamento o del contratto.

## R-G16 Scadenze e pagamenti (15): ricevuta, descrizione, voci previste, estratto mancante

Chiesto il 2 dicembre 2026 (piano 43, R436).

- **Ricevuta**: la schermata scrive «Segna pagata con ricevuta» (specifica §23). `setPayablePaid` prende una data o un movimento, senza allegato. Serve dire dove va il file della ricevuta e come si collega alla voce.
- **Descrizione di una voce a mano**: una voce `altro` o `f24` non ha un testo, e la riga può dire solo «Altra voce» o «F24». Serve un campo di descrizione breve.
- **Rate senza addebito e senza estratto**: `periodo-senza-estratto` vale anche per una rata con la scadenza futura, e la Home la conta fra le voci «da controllare». La schermata lo dice solo quando la voce è in ritardo. Va deciso con user1 se il controllo deve valere solo dopo la scadenza.
- **Voci previste senza data né importo**: la schermata mostra «TARI · 1° avviso 2027, gennaio 2027, —». Una rata ha sempre data e importo: serve una voce «attesa» o si toglie dalla schermata.
- **Nome dell'amministratore** sotto la rata di condominio: non è nella voce (`PayableItem`).
- **Rate dell'IMU**: la voce non dice quante rate ha l'anno; la schermata le conta dall'elenco. I nomi «acconto» e «saldo» sono fiscali: se si vogliono, li dia il core o la configurazione.
- Priorità: media
- Risposta del coordinatore: (voci previste senza data né importo: non si fanno, R535 #62. L'app costruita non le mostra: nessuna voce «attesa» e nessuna riga come «TARI · 1° avviso 2027». Le righe vere senza importo, come «Importo da inserire», restano.)

## R-G17 Scadenze e pagamenti (15), scritture: cancellare, pagare con un movimento, annullare

Chiesto il 2 dicembre 2026 (piano 44, R438).

- **Cancellare una voce a mano** (fatto, R457): non c'è il comando. Oggi una voce sbagliata si toglie solo annullando da Notifiche l'operazione che l'ha creata, finché è fra le ultime trenta e niente la segue. Serve un `deletePayable` (record `deleted`, annullabile).
- **Pagata con un movimento** (lettura fatta, R506: `payableTransactions`; la scelta nel pannello «Segna pagata» non c'è ancora): `setPayablePaid` prende un `transactionId`, ma non c'è l'elenco dei movimenti adatti (addebito, classe confermata a mano, non usato). Serve una lettura che li dia, con data, importo e descrizione.
- **Annullare un'operazione fatta a mano** (fatto, R506: `undoByHand`, `undoRefusal`): Notifiche chiama `undoBlockedBy` e poi `undoOperation` per le tre operazioni delle scadenze, come fa `annulla-riconciliazione`. Serve una funzione sola del core, senza testo da riga di comando, che dica anche perché rifiuta (già annullata, voce cambiata dopo, cartella da controllare), per dare a ogni caso la sua frase.
- Priorità: media
- Risposta del coordinatore:

## R-G18 Saldo tra conti (16): voci, documento, giroconti da confermare

Chiesto il 3 dicembre 2026 (piano 46, R439).

- **Titolo e ragione di una voce**: `BalanceItem` dà solo tipo e record. La schermata ricava il titolo dal record e non sa dire come è nata una quota («in proporzione ai totali per utenza»). Serve che la voce porti una descrizione e la ragione della quota.
- **Documento di una voce** (fatto per le bollette, R503: le rate, gli F24 e le uscite non hanno un PDF archiviato): serve il percorso del PDF della bolletta, della rata o dell'F24, e un modo di aprirlo dall'app (oggi nessuna schermata apre un file).
- **Voci dall'ultimo pareggio**: il saldo è di sempre e la schermata elenca tutte le voci della coppia, restituzioni comprese. Se si vogliono solo quelle ancora aperte, lo decida il core.
- **Saldo per anno**: la barra di Figma ha l'annualità e i testi dicono «nel 2026». Va deciso con user1 se un saldo tra conti per anno ha senso; oggi non c'è.
- **Voci fuori dal saldo** (lettura fatta, R506: `waitingItems`; la schermata in Da rivedere non c'è ancora) (i giroconti si confermano dal piano 47, le uscite si classificano dal piano 48): gli F24 da ripartire (`toSplit`), le rate da verificare (`unverified`) e gli F24 misti (`mixedF24`) non hanno ancora una schermata. Serve una lettura unica di «che cosa aspetta una persona» per Da rivedere.
- **Restituzione a mano e giroconto dello stesso estratto**: registrati entrambi contano due volte. Dal piano 47 il pannello di conferma avvisa se c'è una restituzione a mano tra gli stessi conti, stesso verso e stesso importo; serve che lo dica il core, o che la restituzione a mano si colleghi al movimento quando arriva.
- **L'altra gamba che arriva tardi** (fatto, R466): un giroconto confermato con una gamba sola si completa solo se l'altra nomina questo conto con l'IBAN e ha una data entro `TRANSFER_LEG_DAYS` (senza IBAN non si collega mai). Oltre quei giorni, con la coppia ricordata, `reconcileTransfers` scrive un secondo giroconto automatico con lo stesso scopo: lo stesso denaro conta due volte nel saldo, senza «Annulla». Va deciso con user1 (una finestra più larga, o una proposta invece dell'automatico quando esiste un giroconto a una gamba dello stesso importo).
- **«Nessuna di queste gambe»**: confermare senza gamba con più candidate non tiene quando una candidata nomina questo conto con l'IBAN: all'apertura dopo completa il giroconto da sola. Le candidate sono scelte solo per conto, importo e data, quindi possono essere anche movimenti che non c'entrano (due affitti dello stesso importo). La schermata chiede sempre di sceglierne una e dice di sistemare prima gli altri movimenti. Se «nessuna» deve valere, serve che il core lo ricordi.
- **Scopo «mutuo»** di un giroconto: il modello ha solo la parola. Serve una frase che dica a che cosa serve, per la scelta nel pannello.
- **Coppie senza voci**: `pairs` non le elenca; la schermata le aggiunge dagli appartamenti del gruppo.
- **Testo dell'operazione** (fatto, R506): «Registrata una restituzione a mano.» non porta importo, data né appartamenti, e in Notifiche due restituzioni si distinguono solo dall'ora e dalla persona. Serve un testo con quei dati, scritto dal core.
- **F24 propri in `toSplit`**: ogni F24 che un appartamento paga per sé e che non è una rata IMU ripartita resta in `toSplit` per sempre, e la riga «voci ancora da chiarire» non se ne va. Serve dire quali aspettano davvero una persona.
- Priorità: media
- Risposta del coordinatore: (fatto in parte, R536, #47: **voci dall'ultimo pareggio**, cioè l'ultimo giorno in cui il saldo della coppia torna a € 0,00, letto a fine giornata (user1, D3 = A); l'elenco mostra solo le voci dopo quel giorno, con il titolo «Voci dal pareggio del …». Il resto resta com'era. R540, piano 100: **restituzione a mano e giroconto dello stesso estratto** fatto, cioè la restituzione si collega da sola al giroconto uguale entro 5 giorni (D1 A) e prende i movimenti, il doppio automatico si toglie (D2 B), vince lo scopo scritto a mano (D3 A), il denaro conta una volta (#43); **F24 propri in `toSplit`** fatto, cioè un F24 pagato da un appartamento per sé esce dalle voci da chiarire (#46, D4 B: resta da chiarire se è in un gruppo IMU condiviso senza rata, a meno che sia assegnato in Tasse o paghi una voce prevista).)

## R-G19 Uscite da confermare (Da rivedere · Movimenti)

Chiesto il 3 dicembre 2026 (piano 48, R441).

- **Una proposta che dica tutto** (fatto, R506): `OutgoingProposal` non porta la chiave della controparte né se è l'IBAN di un pagante. La schermata li ricalcola con `outgoingCandidate` e `isPayerIban` per sapere se «Ricorda» ha senso. Serve che la proposta dica «si può ricordare» e «verso un inquilino».
- **Addebito con una bolletta proposta**: è insieme una proposta di abbinamento e un'uscita da classificare. La schermata mostra solo «Abbina». Se la bolletta proposta è sbagliata, l'addebito non si può classificare finché la proposta resta. Serve un modo di dire «non è questa bolletta».
- **Pagamento a un inquilino** (`confirmTenantOutgoing`): nella schermata dal piano 54. Fatti: dividere un'uscita tra caparra e conguaglio (R467), l'avviso quando il rimborso di affitto supera il credito (R468). Restano: un avviso se la stessa restituzione è già registrata a mano; una lettura del core degli inquilini e dei mesi ammessi.
- **F24 e rata dell'IMU** (`assignImuF24`): un F24 confermato per il proprio appartamento resta in `toSplit`: ne esce solo se è assegnato a una rata dell'IMU che lo conta ed è pagata; la schermata Tasse non c'è ancora. Confermato per un altro appartamento non è più assegnabile: va detto se deve restare possibile.
- **Rimborso in entrata** (fatto, R506, solo con l'IBAN della controparte) di un fornitore (`p-chi-` `new-payer` classificato con `confirmOutgoing`): la riga oggi offre solo «Scegli i mesi».
- **Documento mancante** (fatto, R504): `missingDocument` (classi `utenze` e `condominio` senza abbinamento) è un avviso in cima a «Da rivedere · Movimenti», senza azioni.
- **Classificato a mano e poi la bolletta** (fatto, R459): `confirmMatch` rifiuta un movimento con una classe scritta a mano (`transaction-used`), mentre `planMatch` continua a proporlo. Se l'estratto arriva prima del PDF e la persona classifica l'addebito, la bolletta registrata dopo non si abbina finché la classificazione non è annullata. Serve che l'abbinamento vinca sulla classe (come per quelle automatiche, domanda 6 del piano 3c), o un comando che lo faccia.
- **Annullare le uscite di una sola regola**: per annullare una classificazione a mano con la sua regola vanno annullate prima le aperture in cui Robin l'ha usata, e «Annulla» su un'apertura toglie le classi di tutte le controparti, una riga di registro per ciascuna. Va deciso con user1: l'annullo della conferma toglie da solo le classi automatiche della sua regola, oppure le righe `outgoing.cancel-auto` non contano fra le ultime trenta.
- **Togliere una regola ricordata** (fatto, R457): l'annullo di `outgoing.confirm` è rifiutato finché restano classi automatiche di quella regola, e Notifiche elenca solo le ultime trenta operazioni. Oltre, una regola non si toglie né si cambia dall'app. Serve un elenco delle regole con «togli» (schermata Impostazioni).
- **Testo dell'operazione** (fatto, R506): «Classificato un movimento.» non dice quale, e in Notifiche due classificazioni si distinguono solo dall'ora.
- Priorità: media
- Risposta del coordinatore: (fatto in parte, R540, piano 100: **addebito con una bolletta proposta**, «Non è questa bolletta» (`rejectMatchProposal`, `match.reject`): l'addebito torna da classificare, la proposta non ricompare e l'annullo la ripropone (#39); **annullare le uscite di una sola regola**, l'annullo di una conferma con «Ricorda» toglie con un solo «Annulla» anche le classi automatiche della regola (#41); **F24 confermato per un altro appartamento**, si riassegna da «Tasse» con «Cambia appartamento», dopo aver detto che cosa cambia nel Saldo tra conti (#63, `f24.reassign`). Restano la lettura degli inquilini e dei mesi ammessi e una riga di comando per «Non è questa bolletta» e «Cambia appartamento». La restituzione già registrata a mano è ora un collegamento, vedi R-G18.)

## R-G20 Tasse e stime (17)

Chiesto il 3 dicembre 2026 (piano 49, R442).

- **Riga «Totale»**: la schermata la disegna (stima e pagato sommati, «—» dove manca un importo, «Manca la TARI»). `TaxpayerTable` ha solo le righe. Serve il totale dal core, con la regola per le voci senza importo.
- **Fonte della stima**: la schermata scrive «stima tua», «stimata dal 2025 finché non arriva il preventivo». La riga non dice da dove viene la stima; l'estrapolazione del condominio (specifica §34) non c'è.
- **Causa di una discrepanza**: «due registrazioni (un rinnovo e una cessione)». La riga dà solo la differenza.
- **Condominio, quota proprietario**: sempre `rule-undecided`, quindi sempre «da verificare». Va decisa la regola con user1.
- **Avviso di inizio anno**: `warnings` vale solo per l'anno di oggi e non dice per quale contribuente (dà gli appartamenti): la schermata li confronta con quelli della tabella.
- **Anni con dati**: la schermata li ricava dalle stime e dagli anni IMU. Servirebbe l'elenco dal core.
- **Dove assegnare un F24 a una rata dell'IMU** (`assignImuF24`): né la 17 né la 15 lo disegnano. Va deciso con user1 e con la grafica.
- Priorità: media
- Risposta del coordinatore: (fatto in parte, R509: la causa di una discrepanza come codice, `discrepancyCauses`, cioè quale confronto supera la soglia; l'avviso di inizio anno sulla tabella del contribuente, `startOfYear`; gli anni con dati, `years`; il condominio con `owner-share-to-check`, «sempre da verificare» della §42. R536: la riga «Totale» (#51, `taxTotals`; la «Differenza» del Totale somma le differenze delle righe, user1 D5 = A) e la fonte della stima (#52, letta dal registro: «stima tua», «copiata dal …», «in parte copiata dal …»; «stimata dal condominio» non c'è, l'estrapolazione del condominio non esiste). Restano la causa dedotta di Figma (domanda a user1) e dove assegnare un F24 alla rata.)

## R-G21 Tasse e stime, le scritture

Chiesto il 3 dicembre 2026 (piano 50, R443).

- **Più stime in un'operazione**: `setTaxEstimate` scrive una stima (appartamento, anno, voce). Il pannello di una voce ne scrive una per appartamento, quindi due operazioni e due «Annulla»; un rifiuto a metà lascia la prima scritta. Servirebbe un comando per le stime di una voce (o di un anno) di un contribuente in un'operazione sola.
- **Copia per contribuente**: `copyPreviousTaxYear` copia un appartamento o tutti. Per un contribuente con due appartamenti sono due chiamate e due operazioni.
- **Togliere una stima** (fatto, R457): non c'è. Una stima inserita per errore si può solo cambiare (o annullare da Notifiche finché è tra le ultime operazioni).
- **L'esportazione nel registro** (fatto, R473): la specifica §34 dice che il file per il commercialista «resta nel registro»; `taxExcelCommand` non scrive un'operazione.
- **La nota di una conferma**: `TaxRow` porta `confirmationId` ma non la nota; per mostrarla o cambiarla serve nella riga.
- Risposta del coordinatore: (fatto, R509: `setTaxEstimates` per più stime in un'operazione, `copyPreviousTaxYear` con `taxpayerOf`, la nota della conferma nella riga, `confirmationNote`, con «Cambia la nota».)

## R-G22 L'IMU dell'anno

Chiesto il 3 dicembre 2026 (piano 51, R444).

- **Togliere l'IMU di un anno** (fatto, R457): `setImuYear` scrive e cambia, non toglie. Un anno inserito per errore (o per l'appartamento sbagliato) resta, con le sue rate tra le scadenze, se non è più tra le operazioni che Notifiche annulla.
- **Che cosa è bloccato**: se una rata ha il suo F24, gruppo e numero di rate non si cambiano. Il pannello lo scopre dal rifiuto (`has-dependents`); per dirlo prima serve nella lettura (per esempio su `ImuRate`, o un fatto per anno).
- **Il gruppo dell'F24**: è un testo libero scelto da chi scrive. Il pannello usa l'`id` dell'appartamento per un F24 suo e il gruppo dell'altro appartamento per uno comune; non ha modo di separare, in un anno nuovo, un appartamento che l'anno prima era su un F24 comune (riparte da quel gruppo). Servirebbe un nome leggibile del gruppo, o una regola del core su come si chiama.
- **Scrittura su dati vecchi**: `setImuYear` sostituisce il record senza una condizione sulla `rev` letta. Due finestre che inseriscono la stessa coppia appartamento e anno: la seconda vince in silenzio. Servirebbe la `rev` attesa, come per le altre scritture.
- **Numero di rate di un gruppo**: con più appartamenti nello stesso gruppo il numero di rate non si può più cambiare (`rates-mismatch` per ognuno). Servirebbe un comando per il gruppo.
- **Entrare in un gruppo con una rata pagata**: `setImuYear` lascia entrare un appartamento nuovo in un gruppo una cui rata ha già il suo F24 (`imuDependents` non guarda il gruppo di arrivo). L'atteso di una rata pagata cambia, e l'annullo di quella scrittura è poi rifiutato. È una regola del core: da decidere lì.
- **Annullo e numero di rate del gruppo**: l'annullo di `imu.expected` controlla solo gli F24 assegnati, non `rates-mismatch`. Esempio: due appartamenti nello stesso gruppo con due rate; il primo esce e passa a una rata; il secondo, rimasto solo, passa a tre; l'annullo dell'uscita del primo lo riporta nel gruppo con due rate accanto a tre. Servirebbe lo stesso controllo di `setImuYear` nell'annullo.
- **Un F24 comune tra contribuenti diversi** (rifiutato, R463): `setImuYear` accetta nello stesso gruppo appartamenti di contribuenti diversi, e il pannello li offre tutti («Lo stesso F24 di …»). Un F24 è di un contribuente: da decidere nel core se rifiutarlo, o dare al pannello il contribuente per non offrirlo.
- Risposta del coordinatore: (fatto in parte, R540, piano 100, #56 e D5 A: **entrare in un gruppo con una rata pagata** è permesso e Robin dice prima che l'atteso della rata cambia (`imuYearEffects`: da quanto a quanto, lo stato della rata, il Saldo tra conti), con «Salva lo stesso»; l'annullo dell'ingresso è permesso, con l'avviso, solo se nessun F24 è stato messo sulle rate dopo l'ingresso, altrimenti resta rifiutato. Restano le altre voci di questa richiesta, tra cui l'annullo che non controlla `rates-mismatch`.)

## R-G23 L'F24 sulla rata dell'IMU

Chiesto il 3 dicembre 2026 (piano 52, R445).

- **Gli F24 da assegnare**: non c'è una lettura dei movimenti che `assignImuF24` accetta. Il front end la ricostruisce (F24 proposti da `planOutgoing`, più le classi `f24` senza `imu` né `ruleId` dell'appartamento del conto) e toglie anche i movimenti che pagano già una voce o una tassa, ripetendo i controlli del comando. Servirebbe una lettura del core, per rata o per gruppo.
- **«Ricorda»**: `rememberRule` e `imuSuggestion` non sono usati. Da decidere con user1 se e come proporli.
- **F24 confermato per un altro appartamento**: un F24 confermato per un appartamento diverso da quello del conto non è più assegnabile; va annullata la conferma. Il pannello di «Da rivedere» lo dice prima, ma non lo impedisce.
- **Rata «già pagata» senza F24 in riga**: `assignImuF24` conta una classe viva con quella rata anche se il suo movimento è cancellato; `imuRates` la salta. La riga resterebbe in attesa mentre il comando rifiuta `rate-already-paid`.
- Risposta del coordinatore: (fatto in parte, R509: la lettura `loadImuF24sToAssign` e la rata «già pagata» allineata a `imuRates`. Restavano «Ricorda» e l'F24 confermato per un altro appartamento. R540, piano 100: fatto **«Ricorda»** (#58): il pannello «Assegna F24» ha la spunta accesa, la regola `imur-<tx>` si scrive con l'assegnazione e l'F24 che la regola riconosce (`suggested`, `imuSuggestionOf`) è preselezionato e segnato «riconosciuto da Robin»; fatto **F24 confermato per un altro appartamento** (#63): non va più annullato e riconfermato, si riassegna da «Tasse».)

## R-G24 Le uscite «Tasse» assegnate a cedolare o registro

Chiesto il 3 dicembre 2026 (piano 53, R446).

- **Le uscite da assegnare**: non c'è una lettura delle uscite che `taxTable` segnala come `unassigned-tax-movement`, né di quelle con parti non più valide (`stale-assignment`); un'assegnazione il cui movimento è cancellato dà il motivo sulla voce ma il front end non ha una riga da mostrare. Il front end la ricostruisce in `taxDebits`, ripetendo le condizioni di `taxTable` (classe «Tasse» senza rata, appartamento del contribuente, addebito contabilizzato dell'anno, non pagato da una voce) e la regola della somma. Servirebbe una lettura del core, per contribuente e anno.
- **Togliere un'assegnazione** (fatto, R457): `assignTaxPayment` scrive e sostituisce, ma non c'è un comando che toglie le parti. Oggi si annulla da Notifiche, finché l'operazione è tra le ultime e nulla è stato scritto dopo.
- **Un'uscita «Tasse» che paga altro** (fatto, R464) (bollo, TARI, una voce di «Scadenze e pagamenti»): resta `unassigned-tax-movement` finché una voce non la porta come movimento del pagamento. Il front end segna pagato solo con una data (`setPayablePaid` senza `transactionId`): oggi è un vicolo cieco, e cedolare, IMU e registro dell'anno restano «da verificare». Da decidere con user1 se serve un modo per dire «non è cedolare né registro».
- **F24 intero su cedolare o registro**: con le parti scritte `assignImuF24` rifiuta (`tax-assigned`); per dividerlo con una rata IMU va prima annullata l'assegnazione. Il pannello lo dice prima.
- **Annulla della classificazione**: `undoBlockedBy` risponde con gli id dei record che la tengono, senza dire di che tipo sono. Il front end riconosce le parti di una tassa dal prefisso `taxp-`; per le voci di «Scadenze e pagamenti» e i recuperi dice ancora la frase della regola ricordata, che lì non è vera. Servirebbe il tipo accanto all'id.
- Risposta del coordinatore: (fatto in parte, R509: la lettura `taxDebits`, su ogni tabella di `loadTaxTable`; il tipo accanto all'id dei record che bloccano un annullo, in `undoRefusal`. Resta l'uscita con parti il cui movimento è cancellato.)

## R-G25 Impostazioni (18)

- Vorrei: (1) cambiare cartella dall'app installata, con i controlli del primo avvio; (2) cartelle condivise e link per appartamento; (3) lo stato del backup e della sincronizzazione; (4) togliere le soglie proprie di un appartamento (oggi un salvataggio vuoto vale «nessuna soglia», non «come gli altri»), un tasso legale e una regola ricordata, con un elenco delle regole; (5) le impostazioni dell'appartamento (periodo di conguaglio, esercizio condominiale) in modifica.
- Perché: la schermata 18 (piano 55) le disegna o le nomina. Oggi non ci sono: le voci sono nascoste.
- Priorità: media
- Risposta del coordinatore: (fatto in parte, R510: (4) «Togli le soglie proprie» di un appartamento, che torna a quelle comuni, e «Togli» di un tasso legale, con `removeRecord`, annullabili da Notifiche; (5) periodo ed esercizio si cambiano in «Modifica appartamento»: l'esercizio del condominio non si cambia più, oltre a non togliersi, finché ci sono rate del condominio vive. (3) lo stato del backup e della sincronizzazione non si fa, R535 #70: le Impostazioni non lo mostrano. Restano (1), (2) e il cambio dell'annualità quando ci sono dati che lo usano, domanda a user1.)

## R-G26 Subentro (14)

Chiesto il 3 dicembre 2026 (piano 56, R449).

- **Una operazione sola** (fatto, R507: `recordTakeover` con `incoming.newTenant`): scrivere insieme la persona nuova e il subentro (oggi `saveTenant` e poi `recordTakeover`, con il ritiro della prima se la seconda è rifiutata).
- **I dati della schermata**: consegna delle chiavi, stato dei locali, pagante abituale di chi entra, imposta di subentro, trattenute salvate e data di invio del prospetto non hanno un posto nei dati.
- **Conguaglio provvisorio di chi esce** (passo 2; fatto, R470): senza stime, con i mesi senza bolletta elencati nel prospetto.
- Priorità: media
- Risposta del coordinatore:

## R-G27 Aggiungi appartamento (20)

Chiesto il 3 dicembre 2026 (piano 57, R450).

- **Una operazione sola** per appartamento, conto, contratto, inquilini e presenze (oggi da cinque in su, con il ritiro in caso di rifiuto).
- **Dati senza un posto**: dati catastali, dati aggiuntivi dell'inquilino nel modulo, collegamento alla cartella condivisa; la creazione delle cartelle dell'appartamento.
- **Dopo la creazione**: cambiare posti, camere e regole con «valido dal», aggiungere un conto, un contratto o un inquilino.
- Priorità: media
- Risposta del coordinatore: (fatto, R520: `createApartment` scrive appartamento, conto, contratto, persone con la scheda riservata, presenze in una `apartment.create`, con un solo «Annulla»; il pannello è a passi; i dati catastali vanno in `cadastre`, nessuna cartella dei proprietari (user1, 10 dicembre 2026; l'importazione da altre cartelle è il piano 94), e Robin crea `Bollette`, `Contratti` e `Da_smistare` se mancano. Resta «Dopo la creazione», che sono i pannelli di modifica di sempre.)

## R-G28 Ricerca (19)

Chiesto il 3 dicembre 2026 (piano 59, R452).

- **File**: un elenco dei file della cartella con il loro appartamento (vedi R-G4).
- **Movimenti** (lettura pronta, R506: `listMovements`; Cerca non la usa ancora e `loadMovements` fa ancora la prova, che serve alle proposte): una lettura dei movimenti senza una prova di riconciliazione (oggi `loadMovements` ne fa una ogni volta).
- **La singola voce**: un indirizzo per una scadenza o per una bolletta, anche di un periodo finito.
- Priorità: bassa
- Risposta del coordinatore: (fatto in parte, R510: «File», con `listApartmentFiles`, e «Movimenti», con `listMovements`, senza le righe in sospeso superate; l'indirizzo di un movimento dipende dal suo uso. Restano l'indirizzo della singola scadenza o bolletta e se gli esclusi vanno in Cerca, domanda a user1.)

## R-G29 Excel (13)

Scheda fatta (piano 62). Disegnati e senza dati: quando e quale versione di un file è stata generata (oggi nessuna operazione nel registro), le celle cambiate a mano rispetto al calcolo, l'archivio delle versioni, i link alle cartelle condivise. «Apri» e «Apri la cartella» chiedono un permesso nuovo dell'app (fatto, R503: «Apri» su un Excel creato e su `Da_smistare` in Bollette; dal piano 94, R521, non c'è più la cartella delle bollette dei proprietari).
