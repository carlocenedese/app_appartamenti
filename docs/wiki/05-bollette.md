<!-- ARGOMENTO: Bollette e banca -->

# Bollette

Robin legge i PDF delle bollette (luce, gas, acqua, internet, TARI), ne ricava fornitore, periodo, scadenza e importo, li archivia nella cartella giusta e li mette nel conguaglio. Se una bolletta non ha il PDF, la scrivi a mano.

## Dove trovi le bollette

Quando serve: per vedere tutte le bollette di un appartamento.

1. Nel menu a sinistra apri «Appartamenti» e scegli l'appartamento.
2. Apri la scheda «Bollette».

La scheda mostra tre riquadri («Bollette dell'annualità», oppure «Bollette del periodo» se il conguaglio non è annuale; «Contano nel conguaglio»; «In attesa di pagamento») e l'elenco, dalla più recente. Ogni riga ha il fornitore con l'icona del suo PDF, i mesi coperti, l'importo, lo stato e l'addebito. Sotto «In attesa di pagamento» c'è quante voci aspettano; che cosa contano i riquadri è nella «i» accanto a «Bollette». Un periodo senza bollette mostra Robin che dorme. Lo stato è una «€» colorata: verde «Pagata»; gialla «In attesa di pagamento», «Da verificare» o «Da controllare»; arancione «Importo diverso»; grigia «Fuori conguaglio» o «Nota di credito». Passa il mouse sulla «€» per leggere lo stato, o sulla «i» della colonna «Stato» per la legenda. Con i filtri «Tipologia» e «Stato» restringi l'elenco. Se l'appartamento ha più periodi, il selettore «Periodo» sceglie quello da guardare: le annualità passate le trovi anche in [Storico](15-home-ricerca-storico.md). Con un conguaglio ogni 3 o ogni 6 mesi il selettore offre anche l'annualità intera («Annualità 2024-25», prima dei suoi trimestri o semestri): l'elenco mette insieme le bollette dei suoi periodi, una volta sola anche quelle a cavallo, e i riquadri le sommano una volta sola, sotto il nome «Bollette dell'annualità».

Un importo negativo, in rosso, è una nota di credito.

## Far leggere una bolletta a Robin

Quando serve: hai il PDF della bolletta e vuoi che Robin legga i dati.

1. Metti il PDF nella cartella `Da_smistare` dell'appartamento, dentro la cartella del gruppo. La cartella dell'appartamento ha il suo nome senza spazi, per esempio `Appartamento-A`:

```text
Appartamento-A/
  Da_smistare/
    gas-a.pdf
```

2. Aspetta che Dropbox finisca di sincronizzare.
3. Apri Robin. Robin legge i PDF nuovi di ogni `Da_smistare` ogni volta che si apre; se in alto c'è l'avviso che la cartella è in sola lettura, li legge dopo che l'avviso è risolto. Se Robin è già aperto, vai in «Da rivedere» e premi il tondo con il vassoio e la freccia accanto al titolo (vedi «Controllare Da_smistare» sotto).

Per aprire la cartella, nella scheda «Bollette» di un appartamento premi «⋯» accanto ad «Aggiungi bolletta» e scegli «Apri la cartella Da_smistare». La voce c'è solo nell'app, e solo se la cartella esiste già.

Cosa succede dopo, due casi:

- La lettura passa tutti i controlli e i codici dell'appartamento tornano: Robin registra la bolletta da solo e sposta il PDF nella cartella `Bollette` dell'appartamento, in una sottocartella per tipo e anno di emissione, per esempio `Bollette/Gas/2026/`. Un messaggio dice «Robin ha registrato da solo una bolletta e spostato il PDF: le trovi in Cronologia.» Da lì si annulla (vedi sotto).
- Qualcosa non torna: la bolletta aspetta in «Da rivedere · Documenti» (vedi sotto). Aspetta sempre, anche da un fornitore fidato, una bolletta con importo zero o negativo (per esempio una nota di credito) e una con la fine del periodo o la data di emissione oltre 12 mesi nel futuro: il motivo dice che cosa controllare sul PDF; se è giusta, confermala.

Lo stesso PDF messo due volte è riconosciuto e non si registra di nuovo. Un file il cui nome finisce con `_archivio` Robin non lo legge mai e non lo sposta. I codici dell'appartamento Robin li impara da solo: quando confermi una bolletta in «Da rivedere», il suo POD o il suo PDR diventano codici dell'appartamento (vedi sotto e [Appartamenti e utenze](02-appartamenti-e-utenze.md)).

## Cosa resta in Da_smistare

Quando Robin legge `Da_smistare` e trova un PDF di una bolletta già registrata:

- se in `Bollette` c'è la stessa copia, identica, sposta quello di `Da_smistare` nel Cestino del computer (su Windows il Cestino di Windows), ma non subito: la prima volta lo segnala soltanto («1 PDF già registrato: Robin lo sposta nel Cestino alla prossima lettura, dopo 10 minuti.»), e lo sposta a una lettura fatta almeno 10 minuti dopo, quando riapri Robin o premi «Controlla Da_smistare». Così, se lavorate in due, Dropbox ha il tempo di sincronizzare. Il messaggio dice allora, per esempio, «28 PDF già registrati, spostati nel Cestino.» Robin non cancella mai il file: dal Cestino lo puoi rimettere a posto;
- se la copia in `Bollette` manca, lo sposta lì: «1 PDF già registrato, spostato da Da_smistare in Bollette.»;
- se non riesce (il Cestino non c'è, come su certi dischi di rete, il posto in `Bollette` è occupato da un altro file, la cartella è in sola lettura), il PDF resta dov'è e Robin te lo dice. Su Windows un PDF aperto in un altro programma non si sposta: Robin dice che «è aperto in un altro programma»; chiudilo e premi «Controlla Da_smistare».

Quello che resta e che Robin non legge o non riesce ad archiviare è nella striscia gialla in cima a «Da rivedere», una riga per motivo: un PDF registrato che non si è potuto spostare, un PDF che forse è di una bolletta già registrata ma con un file diverso, un PDF che non si legge, un file che non finisce con `.pdf`, una cartella. Un file con un nome che Robin non può leggere (per esempio con `:`, che il Mac mette al posto di una `/` scritta nel Finder) non si legge: rinominalo come dice la striscia. Se Robin non riesce ad avviare il lettore dei PDF lo dice una volta sola, e le bollette restano in `Da_smistare`. Il messaggio in basso ti rimanda alla striscia solo quando c'è qualcosa di nuovo rispetto all'ultima lettura. Un file Excel in `Da_smistare` non si legge: un estratto conto si importa in «Movimenti» (vedi [Conti ed estratti conto](04-conti-ed-estratti.md)). Con più di tre file, «Mostra i file» apre i nomi. I file nascosti e quelli che finiscono con `_archivio` non sono nell'elenco. Un documento che aspetta in «Da rivedere», o che hai messo da parte con «Non è una bolletta», resta in `Da_smistare`: Robin non lo mette mai nel Cestino. Lo stesso vale per un PDF con più documenti, registrato in parti; questi file non sono nell'elenco.

## Controllare Da_smistare senza riaprire Robin

Quando serve: hai messo un PDF in `Da_smistare` mentre Robin era aperto.

1. Nel menu a sinistra apri «Da rivedere».
2. Accanto al titolo premi il pulsante tondo con il vassoio e la freccia («Controlla Da_smistare» passandoci sopra con il mouse o arrivandoci con il tasto Tab).

Cosa succede dopo: Robin legge di nuovo le `Da_smistare` di tutti gli appartamenti, come quando si apre; mentre legge la freccia scende nel vassoio senza fermarsi e il pulsante non si può premere di nuovo. Alla fine un messaggio dice «Nessun documento nuovo.», oppure «1 documento nuovo.» o «3 documenti nuovi.», e la lista si aggiorna. Le bollette che Robin registra da solo sono dette nello stesso messaggio, come all'apertura. Gli avvisi della lettura (un file vuoto da togliere a mano, una bolletta dello stesso tipo e periodo di un'altra, una lettura che si è fermata) non sono nel messaggio: restano in una striscia gialla in cima a «Da rivedere», in tutte e due le schede, finché non la chiudi con «×». Una lettura o un'importazione dopo aggiunge i suoi avvisi alla striscia; l'elenco di quello che resta in `Da_smistare` è sempre quello dell'ultima lettura. Ogni volta che arrivano avvisi, il messaggio in basso dice quanti sono e che sono in «Da rivedere», così lo sai anche da un'altra pagina. Quando chiudi Robin la striscia non c'è più. Quando in nessuna `Da_smistare` c'è un file da leggere o da segnalare il pulsante è spento e dice «Da_smistare è vuota»: si riaccende da solo quando arriva un file e torni su Robin. Il pulsante è occupato, con la freccia che scende, anche mentre Robin legge all'apertura o dopo «Importa da un'altra cartella». Con la cartella in sola lettura il pulsante è spento e dice «Sola lettura».

## Rivedere un documento

Quando serve: Robin non è sicuro di quello che ha letto, e la voce aspetta la tua conferma. Finché non la confermi, non entra nei dati.

1. Nel menu a sinistra apri «Da rivedere». La scheda «Documenti» è la prima. Accanto alla parola «Documenti» un numero dice quante voci aspettano (se aspettano anche dei movimenti, «Movimenti» ha il suo): passandoci sopra con il mouse leggi la frase, per esempio «Una voce aspetta la tua conferma: finché non la confermi, non entra nei dati.»
2. A sinistra vedi il PDF. Sopra c'è «1/3», tra le frecce tonde ‹ (precedente) e › (successivo), e accanto il tipo di documento e l'appartamento. Con i pulsanti «Pagina precedente», «Pagina successiva», «Riduci» e «Ingrandisci» guardi tutta la bolletta; quando scegli un campo, il PDF evidenzia dove Robin l'ha letto. Se hai cambiato pagina o zoom con questi pulsanti, mentre compili i campi il PDF resta dove l'hai lasciato (il punto letto si evidenzia solo se è sulla pagina che stai guardando); riparte dall'inizio quando passi a un altro documento. Il riquadro del PDF è alto quanto la finestra: anche ingrandito, i pulsanti restano in alto e scorre solo la pagina. Nell'app, il nome del file sopra il PDF è un link: lo apre con il lettore PDF del computer.
3. A destra, in cima al riquadro, una riga gialla dice perché il documento aspetta; i campi non letti sono in una riga sola («2 campi non letti: numero e scadenza»). Se i motivi sono più di tre ne vedi uno: «Perché va confermata» apre gli altri. La riga dell'allarme consumi finisce con «Soglie dei consumi», che porta a «Impostazioni». Poi i campi: prima quelli sotto «Da controllare», poi quelli sotto «Letti con sicurezza». I campi, in quest'ordine, sono «Tipo» (non c'è per un avviso TARI), «Fornitore», «Numero fattura», «Data di emissione», «Inizio del periodo», «Fine del periodo», «Importo», «Scadenza». Sono a due a due: «Numero fattura» con «Data di emissione», «Inizio del periodo» con «Fine del periodo», «Importo» con «Scadenza»; «Tipo» e «Fornitore», e un campo che resta da solo nel suo gruppo, prendono tutta la riga. Le date si scrivono `gg/mm/aaaa`, gli importi come `€ 46,20`.
4. Correggi quello che non va. Scegli l'«Appartamento» (di solito è quello della cartella `Da_smistare` in cui era il PDF).
5. Premi «Conferma», in basso nel riquadro.

Altre scelte:

- La freccia «›» in alto passa al documento dopo, senza decidere; dall'ultimo torna al primo. Quello che hai scritto resta lì.
- «⋯» (Altre azioni), in fondo a sinistra, ha, in quest'ordine, «Non è una bolletta», che mette da parte il documento («Documento messo da parte: non è una bolletta.»), e «Apri il PDF» (solo nell'app, per un documento che Robin non ha potuto leggere: negli altri lo apre il nome del file), che lo apre con l'app del computer. Se ti sei sbagliato, lo riporti in «Da rivedere» con «Annulla» nel messaggio o da Cronologia.
- Per un avviso TARI i dati non si cambiano: scegli l'appartamento e, se l'avviso è condiviso, di chi è ogni utenza, poi premi «Conferma».

Cosa succede dopo: un messaggio dice «Bolletta salvata in Appartamento A.» con «Annulla». Il PDF va nella cartella dell'archivio; se non si è potuto spostare, il messaggio dice «il PDF è rimasto in Da_smistare». Quando non resta niente, la pagina dice «Niente da rivedere», con Robin che dorme. Se il PDF non c'è più, Robin dice «Non trovo più il PDF di questo documento in Da_smistare: forse è stato tolto o sostituito. Se la bolletta è arrivata di nuovo, è un altro documento da rivedere: questo toglilo con «Non è una bolletta».»

Se hai confermato la bolletta senza cambiare nessun campo, da quel momento Robin si fida del suo fornitore: la prossima bolletta dello stesso fornitore, se la lettura è pulita, la registra da solo. Fanno eccezione le bollette che aspettano sempre, come una nota di credito (vedi «Far leggere una bolletta a Robin» sopra). Una conferma in cui hai corretto un campo non rende il fornitore fidato: finché non lo è, Robin chiede ancora. La fiducia vale per il fornitore, quindi per tutti gli appartamenti che ricevono le sue bollette. Per farti chiedere sempre conferma, togli la spunta «Registra da solo» sulla sua riga, nella scheda «Condominio», in «Fornitori» (vedi [Condominio](08-condominio.md)).

In ogni bolletta Robin cerca il POD (la forma `IT001E…`) e il PDR (14 cifre, solo se accanto c'è scritto «PDR» o «Punto di riconsegna»), qualunque sia il fornitore. Con ogni bolletta che confermi, anche se hai corretto un campo, Robin impara i codici della sua utenza: il POD della luce, il PDR del gas (il codice cliente solo se la bolletta non ha né POD né PDR, e solo se il profilo del fornitore lo sa leggere: oggi nessuno lo fa, quindi le bollette dell'acqua e le altre senza POD né PDR non insegnano niente e vanno sempre confermate). Li aggiunge all'appartamento che hai scelto, così dalla bolletta dopo li riconosce. Un codice che un altro appartamento ha già non lo aggiunge: la bolletta si salva lo stesso. Li trovi, e li togli, in «Modifica» dell'appartamento, sotto «Codici delle utenze» (vedi [Appartamenti e utenze](02-appartamenti-e-utenze.md)). «Annulla» della conferma, dal messaggio o da Cronologia, toglie anche i codici che quella conferma aveva aggiunto; quelli che l'appartamento aveva già restano.

Le bollette arrivate prima che il fornitore diventasse fidato restano in «Da rivedere»: Robin non le registra da solo. Se alcune hanno una lettura pulita, in cima alla lista compare una riga con il Robin verde: «3 bollette sono di fornitori fidati e lette senza dubbi» e il pulsante «Registra le 3» (con una sola, «Registra»). Premilo: Robin le registra tutte insieme e sposta i loro PDF, come se le avesse lette adesso. Il messaggio dice «Registrate 3 bollette.» con «Annulla», che le riporta tutte indietro (i PDF tornano in `Da_smistare` e ricompaiono in «Da rivedere» alla prossima apertura di Robin); ognuna si annulla anche da Cronologia. Le altre restano in «Da rivedere» con il loro motivo. Una bolletta di cui hai già annullato la registrazione non conta: decidi tu, una per una. Se la cartella è in sola lettura, il pulsante è spento.

Se la bolletta c'è già, Robin lo dice sotto i pulsanti: «Questa bolletta è già registrata.» oppure «Forse questa bolletta è già registrata: controlla le bollette di questo appartamento.»

## Aggiungere una bolletta a mano, con o senza PDF

Quando serve: la bolletta non ha un PDF, o Robin non riesce a leggerla. Conta nel conguaglio come una bolletta letta da Robin.

1. Nella scheda «Bollette» dell'appartamento premi «Aggiungi bolletta». Sopra l'elenco si apre il pannello «Aggiungi bolletta»: in cima tipo, fornitore e numero, poi i gruppi «Periodo», «Importo», «Date» e «Opzioni».
2. Scegli il «Tipo» (Luce, Gas, Acqua, Internet, Altro) e scrivi il «Fornitore».
3. Scrivi «Inizio del periodo», «Fine del periodo» e «Importo». Se il periodo finisce prima di cominciare, Robin dice «Il periodo finisce prima di cominciare.»
4. Se vuoi, scrivi «Numero», «Data di emissione» e «Scadenza».
5. Sotto «Opzioni» spunta quello che serve: «Fuori conguaglio», «Non condivisa con gli inquilini», «Nota di credito». Una nota di credito si scrive con l'importo positivo: Robin lo conta in meno.
6. Se hai il PDF, premi «Scegli il PDF…» e scegli il file. Robin ne mette una copia nella cartella `Bollette` dell'appartamento, in una sottocartella per tipo e anno (per esempio `Bollette/Gas/2026/`); il file scelto resta dov'è. Senza PDF, lascia stare.
7. Premi «Aggiungi bolletta».

Cosa succede dopo: il messaggio è «Bolletta aggiunta.» o «Bolletta aggiunta con il suo PDF.», con «Annulla». Se la bolletta cade fuori da ogni annualità, Robin lo dice («la trovi nello Storico»).

Se c'è già una bolletta con lo stesso fornitore, numero, periodo e importo, Robin non aggiunge e dice «Se è la stessa bolletta senza PDF, usa «Collega il PDF» nella sua riga.» Se il PDF è già di un'altra bolletta: «Questo PDF è già di un’altra bolletta.»

## Collegare il PDF a una bolletta senza PDF

Quando serve: hai scritto una bolletta a mano e ora hai il PDF.

1. Nella scheda «Bollette» trova la riga della bolletta e premi l'icona del file con il «+» accanto al nome («Collega il PDF»).
2. Scegli il file PDF.

Cosa succede dopo: il messaggio è «PDF collegato alla bolletta.» con «Annulla», e accanto al nome c'è l'icona del file «PDF». Una bolletta che ha già il PDF non si può ricollegare.

## Segnare una bolletta pagata a mano

Quando serve: hai pagato una bolletta ma l'addebito non è nell'estratto conto (per esempio l'hai pagata in posta). Segnata pagata, conta nel conguaglio per il suo importo finché non trovi l'addebito: da allora conta l'addebito.

1. Nella scheda «Bollette» trova la riga della bolletta e premi la «€» gialla nella colonna «Stato» (al passaggio del mouse dice lo stato e «Segna pagata»). Il pannello si apre subito sotto la riga.
2. Controlla la «Data del pagamento»: Robin propone la scadenza, o oggi se scade più avanti. Non può essere dopo oggi.
3. Se vuoi, scrivi una «Nota».
4. Premi «Segna pagata».

Cosa succede dopo: il messaggio è «Bolletta segnata pagata a mano. Si annulla da Cronologia.»; la riga è «Pagata», nella colonna dell'addebito c'è «Pagata a mano il» e la data, e la nota è sotto il nome. Una bolletta contata da un periodo chiuso non si segna: la sua «€» ha il lucchetto e, al passaggio del mouse o con Tab, dice perché.

### Più bollette insieme

1. Nella scheda «Bollette» spunta la casella delle bollette pagate: c'è solo sulle righe con la «€» gialla che si può premere. La barra sopra l'elenco dice quante ne hai scelte.
2. Scegli la data nel menu: «alla scadenza» (ogni bolletta la sua scadenza, o oggi se scade più avanti), «oggi», oppure «altra data…» e scrivi un giorno uguale per tutte, non dopo oggi.
3. Premi «Segna pagate le 2» (il numero è quello delle bollette scelte).

Cosa succede dopo: un solo messaggio, per esempio «2 bollette segnate pagate a mano. Si annulla da Cronologia.», con «Annulla» per tutte; in [Cronologia](13-annullare-e-riparare.md) c'è una riga per ogni bolletta. Se una non si è potuta segnare, il messaggio dice quale e perché; se non se ne segna nessuna, l'errore resta nella barra e la scelta pure. Cambiare un filtro toglie la scelta, così non si segnano bollette che non vedi. La nota si scrive solo premendo la «€» della singola bolletta.

## Aprire il PDF di una bolletta

Nella riga di una bolletta che ha il PDF, accanto al nome, c'è l'icona del file «PDF» («Apri il PDF»): apre il file con il programma del computer. Se il file è stato spostato o rinominato, Robin non lo trova.

## Importare le bollette da un'altra cartella

Quando serve: le bollette dell'anno in corso sono già in un'altra cartella del tuo computer, per esempio quella dei proprietari. Robin non legge né scrive mai nelle cartelle dei proprietari: i file li scegli tu, ogni volta.

1. Nella scheda «Bollette» dell'appartamento premi «⋯» accanto ad «Aggiungi bolletta» e scegli «Importa da un’altra cartella». Lo stesso comando è nella Home, nel riquadro «Le bollette dell’anno in corso», finché un appartamento non ha ancora nessuna bolletta (con più appartamenti c'è un pulsante per ciascuno, «Importa per Appartamento A»).
2. Scegli uno o più PDF.

Cosa succede dopo: Robin copia i PDF nella `Da_smistare` dell'appartamento e li legge come all'apertura. I file scelti restano dove sono e Robin non ricorda la cartella. Il messaggio dice solo quanti: «Robin ha copiato 3 PDF in Da_smistare.» Dice anche quanti c'erano già («Un PDF c’era già o Robin lo conosce già: non è stato copiato.»), quanti finiscono con `_archivio` e quanti non si sono potuti copiare (non sono PDF, non si leggono o sono troppo grandi). Il pulsante c'è solo nell'app, e non quando la cartella è in sola lettura.

## Bollette a cavallo di due periodi

Quando serve: una bolletta copre mesi di due periodi di conguaglio.

La bolletta compare in ogni periodo che tocca. La riga dice «A cavallo: € 31,00 in questo periodo», cioè la parte di quel periodo, oppure «A cavallo con un altro periodo» se non è ancora contata. Il PDF è uno solo, nella cartella `Bollette` dell'appartamento (per esempio `Bollette/Gas/2026/`): non ce n'è una copia per periodo.

Se la bolletta tocca un periodo già chiuso, la bolletta si salva lo stesso e conta nel conguaglio supplementare. Sotto il periodo compare «Il conguaglio 2025-26 è chiuso: la bolletta aggiunta conta nel suo conguaglio supplementare. Per riaprirlo: Conguaglio 2025-26.» Il collegamento porta al Conguaglio, dove c'è «Riapri il conguaglio» (vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md)). In un periodo chiuso «Collega il PDF» è spento sulle bollette che la chiusura ha già contato, e in cima c'è «Periodo chiuso: per cambiarlo riaprilo dal Conguaglio.»

## Avviso di doppione

Quando una bolletta ha lo stesso tipo e gli stessi mesi di inizio e fine di un'altra, Robin lo dice, ma salva lo stesso. Il messaggio è «Attenzione: c’è già una bolletta dello stesso tipo e dello stesso periodo: …». Compare nel messaggio dopo «Aggiungi bolletta»; dopo «Conferma» o «Registra le N» in «Da rivedere» e alla lettura di `Da_smistare` sta nella striscia gialla in cima a «Da rivedere» («controlla in Bollette»). Una bolletta di conguaglio su un periodo più lungo non dà l'avviso. Se è davvero un doppione, annullala (vedi sotto).

## Avviso TARI condiviso

Un avviso TARI per due appartamenti si mette nella `Da_smistare` di uno dei due. La prima volta, in «Da rivedere», sotto «Di chi è ogni utenza», scegli l'appartamento di ogni utenza: Robin lo ricorda per i prossimi avvisi. Se un'utenza è di un appartamento che non hai in Robin, scegli «Non è in Robin»: Robin registra solo la quota dei tuoi appartamenti, abbina lo stesso l'addebito dell'avviso intero, e la quota dell'altra utenza non va a nessun inquilino (la leggi in «Come è calcolata la quota» come «Non in Robin»). Se poi aggiungi quell'appartamento, sceglilo sull'avviso successivo. Quando c'è un'utenza da scegliere, quelle che Robin conosce già stanno lì sopra, su una riga con importo e appartamento. Robin crea una rata per ogni appartamento, con la sua parte (più rate se l'avviso è diviso in tratti di mesi). In «Appartamento» scegli quello che paga l'avviso, uno dei due, poi premi «Conferma». Il PDF va, come le altre bollette, in `Bollette/Rifiuti/` dell'appartamento in cui l'hai messo (o che hai scelto in «Da rivedere»), nella cartella dell'anno: è un file solo, nell'altro appartamento non c'è una copia. Gli avvisi registrati quando il PDF restava in `Da_smistare` sono archiviati alla prima lettura.

**Esempio.** Avviso di gennaio–aprile 2026 da 165,00 €, con `UTENZA-A` a 90,03 € e `UTENZA-B` a 74,97 €. Dà una rata per Appartamento A e una per Appartamento B.

### Come è calcolata la quota

Quando l'addebito di un avviso TARI è nell'estratto conto, in «Bollette» accanto al nome dell'avviso c'è una «i». Premila per aprire «Come è calcolata la quota» sotto la riga; premila di nuovo, o premi Esc, per chiuderla (dalla «i» il primo Esc chiude solo il suggerimento). Mostra:

- **Avviso**: il numero e la data di emissione, se Robin li ha letti;
- **Mesi assegnati**: i mesi che l'avviso copre nel conguaglio;
- **Addebito**: l'importo intero, la data e il conto che ha pagato.

Se l'avviso è di più appartamenti c'è anche una tabella, con la parte di ognuno nell'avviso e la sua quota dell'addebito.

Se ha pagato il conto di un altro appartamento, c'è una riga per ogni appartamento che deve, con quanto deve e a chi. La cifra è quella che «Saldo tra conti» conta per quell'avviso: se la banca ha preso una commissione, la riga dice quanta ne comprende.

La «i» non c'è se manca un dato: l'addebito non è ancora nell'estratto conto, l'abbinamento con l'addebito è solo proposto e non ancora confermato, di un avviso condiviso manca la parte di un altro appartamento o non è abbinata, l'avviso è confermato a mano per un anno passato, è pagato con più addebiti, oppure l'addebito paga anche altre voci.

Per gli avvisi registrati prima che Robin conservasse il numero, il numero non compare: lo trovi sul PDF. Il conto intero di ogni avviso è anche nel foglio «TARI» del file riservato ai proprietari (vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md)).

## Annullare una bolletta

Quando serve: Robin ha registrato una bolletta sbagliata, o hai aggiunto per errore una bolletta a mano.

1. Apri «Cronologia» nel menu a sinistra.
2. Trova la riga della bolletta: premi «⋯» a destra della riga e scegli «Annulla». Subito dopo la registrazione puoi premere «Annulla» anche nel messaggio.

Cosa succede dopo: per una bolletta letta da Robin il PDF torna in `Da_smistare` («Registrazione annullata: il PDF è tornato in Da_smistare.»): Robin lo rilegge appena apri «Da rivedere», dove la bolletta aspetta la tua conferma. Se non torna da solo, il messaggio dice «spostalo tu». Per una bolletta scritta a mano le copie del PDF fatte da Robin restano nella cartella Bollette dell'appartamento: toglile tu se non servono. Se un pagamento è già collegato alla bolletta, Robin rifiuta. Se la bolletta conta in un periodo chiuso, prima riapri il periodo. Altri annulli sono in [Annullare e riparare](13-annullare-e-riparare.md).

## Voci correlate

- [Conti ed estratti conto](04-conti-ed-estratti.md)
- [Riconciliazione](06-riconciliazione.md)
- [Conguaglio ed Excel](10-conguaglio-ed-excel.md)
