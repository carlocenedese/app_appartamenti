# Domande frequenti

## Bollette

### Dove metto il PDF di una bolletta?

Mettilo nella cartella `Da_smistare` dell'appartamento, dentro la cartella del gruppo, e aspetta che Dropbox finisca di sincronizzare. Robin legge i PDF nuovi ogni volta che si apre; se è già aperto, premi «Controlla Da_smistare» accanto al titolo di «Da rivedere». Se non sei sicuro dei dati letti, la bolletta aspetta in «Da rivedere · Documenti». Vedi [Bollette](05-bollette.md).

### Non ho il PDF della bolletta: come la registro?

Nella scheda «Bollette» dell'appartamento premi «Aggiungi bolletta» e scrivi i dati a mano. Conta nel conguaglio come una letta da Robin. Quando hai il PDF, premi l'icona del file con il «+» («Collega il PDF») nella sua riga. Vedi [Bollette](05-bollette.md).

### Posso cambiare i codici delle utenze o la rubrica dall'app?

I fornitori di fiducia sì: nella scheda «Condominio», in «Fornitori», li aggiungi con «+ Aggiungi fornitore» e li cambi o togli con «⋯». Anche l'amministratore di condominio: nella stessa scheda, nel riquadro «Amministratore», lo aggiungi con «+ Aggiungi amministratore» e lo cambi o togli con «⋯». I codici delle utenze (POD e PDR) Robin li impara quando confermi una bolletta; li vedi e li togli in «Modifica» dell'appartamento, sotto «Codici delle utenze» (vedi [Appartamenti e utenze](02-appartamenti-e-utenze.md)). Vedi [Rubrica e allarme consumi](12-rubrica-e-consumi.md).

### Perché Robin mi chiede sempre di confermare le bollette?

Una bolletta si registra da sola solo se il suo fornitore è «fidato» e ha «Registra da solo» acceso. Il fornitore diventa fidato la prima volta che confermi una sua bolletta così come Robin l'ha letta, senza correggere nessun campo. Controlla nella scheda «Condominio», in «Fornitori · Utenze (dalle bollette)»: la riga del fornitore dice «fidato» o «da confermare una volta», e accanto c'è «Registra da solo». Vedi [Condominio](08-condominio.md) e [Bollette](05-bollette.md).

### Ho reso fidato un fornitore, ma le sue bollette restano in «Da rivedere»: perché?

Robin non registra da solo ciò che aspetta già in «Da rivedere». Se la lettura è pulita, in cima alla lista c'è una riga «N bollette sono di fornitori fidati e lette senza dubbi» con il pulsante «Registra le N», che le registra tutte insieme. Ognuna si annulla da Cronologia. Vedi [Bollette](05-bollette.md).

## Banca e movimenti

### Dove importo l'estratto conto della banca?

In «Da rivedere», scheda «Movimenti», premi «Importa estratto conto» e scegli la «Lista operazioni» in formato XLSX scaricata dalla banca. Robin non legge altri formati. Se non conosce il conto, ti chiede l'appartamento e l'IBAN, una volta sola. Vedi [Conti ed estratti conto](04-conti-ed-estratti.md).

### Posso aggiungere un appartamento senza avere ancora una banca?

Sì. Nel passo «Conto» puoi scegliere «Nessun conto per ora»; se Robin non conosce banche, il passo dice che il conto si collega dopo. Il conto nasce con il primo estratto importato. Vedi [Appartamenti e utenze](02-appartamenti-e-utenze.md).

### Perché un bonifico non si abbina da solo?

Robin abbina da solo solo ciò che è sicuro. Se per esempio il pagante non l'ha mai visto, il bonifico resta in «Da rivedere · Movimenti»: il motivo lo leggi passando il mouse sullo stato della riga. Premi «Scegli i mesi» e poi «Conferma la proposta». Vedi [Riconciliazione](06-riconciliazione.md).

### Come faccio a non vedere più un movimento che non conta?

Spunta la riga in «Da rivedere · Movimenti», scegli il «Motivo» (per esempio «Privato» o «Doppione») e premi «Escludi con motivo». Se ti sei sbagliato, premi «Annulla» nel messaggio oppure usa «Riporta in Da rivedere» aprendo il movimento da Cerca. Vedi [Riconciliazione](06-riconciliazione.md).

### Robin mi propone la bolletta sbagliata: cosa faccio?

Nella riga del movimento in «Da rivedere · Movimenti» apri «⋯» e scegli «Non è questa bolletta». Quella bolletta non sarà più proposta per quel movimento, che torna in «Da classificare». Se ti sei sbagliato, «Annulla» nel messaggio. Vedi [Riconciliazione](06-riconciliazione.md).

### Ho registrato a mano una restituzione e poi è arrivato l'estratto: conta due volte?

No. Se il bonifico è tra gli stessi conti, nello stesso verso, dello stesso importo e a non più di 5 giorni dalla data che hai scritto, Robin lo collega da solo alla tua restituzione e il denaro conta una volta. Vedi [Uscite e giroconti](07-uscite-e-giroconti.md).

## Annullare e correggere

### Come annullo qualcosa che ho fatto per errore?

Subito dopo l'azione premi «Annulla» nel messaggio in basso. Più tardi apri «Cronologia», premi «⋯» a destra della riga giusta e scegli «Annulla»: vale anche per ciò che Robin ha fatto da solo. Robin non cancella mai niente dal disco (un PDF già archiviato e lasciato in `Da_smistare` va nel Cestino, da dove si riprende). Vedi [Annullare e riparare](13-annullare-e-riparare.md).

### Perché Robin rifiuta di annullare?

Il motivo è scritto sotto il titolo «Cronologia». Di solito altri dati dipendono da quello che vuoi togliere (annulla prima quelli, dal più recente), oppure il periodo di conguaglio è chiuso e va prima riaperto. Vedi [Annullare e riparare](13-annullare-e-riparare.md).

### Robin dice «Sola lettura»: cosa devo fare?

Vuol dire che Robin può leggere la cartella ma non modificarla. Per ogni motivo l'avviso dice cosa fare, per esempio aggiornare l'app o i dati, o chiudere i programmi che tengono aperti dei file. Poi premi «Ricontrolla». Vedi [Primo avvio](01-primo-avvio.md).

### Il periodo è chiuso e devo cambiare un dato: come faccio?

Apri «Conguaglio», scegli il periodo e premi «Riapri il conguaglio». Scrivi il «Motivo», che resta nel registro delle modifiche. Poi i dati si possono cambiare di nuovo. Vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md).

## Cartelle e persone

### Come lavoro su due computer o con un'altra persona?

Condividi la cartella del gruppo, per esempio con Dropbox. Sull'altro computer aspetta che sia sincronizzata, apri Robin, scegli «Apri una cartella di Robin» e poi il tuo nome. Non servono password. Vedi [Primo avvio](01-primo-avvio.md).

### Cosa succede se due persone cambiano lo stesso dato?

Se Dropbox non ha sincronizzato, ci sono due versioni dello stesso dato. Robin lo dice in cima alla schermata e resta in sola lettura finché non premi «Scegli la versione» e «Tieni questa» sulla versione giusta. Le altre non si perdono. Vedi [Annullare e riparare](13-annullare-e-riparare.md).

### Robin dice «Non trovo la cartella di Robin»: cosa faccio?

La cartella non è raggiungibile: il disco è staccato, la cartella è stata spostata, oppure Dropbox è spento o non ha finito di sincronizzare. Controlla e premi «Riprova». Se la cartella è stata spostata, premi «Cerca la cartella spostata» e scegli il suo posto nuovo (vale solo la cartella dello stesso gruppo). Oppure «Scegli un'altra cartella». Vedi [Primo avvio](01-primo-avvio.md).

### Ho appartamenti in due cartelle condivise con persone diverse: come faccio?

Robin apre un gruppo alla volta, ma ne ricorda quanti vuoi. In Impostazioni, scheda «Cartelle dei gruppi», premi «Aggiungi cartella» e segui i passi di «Apri una cartella di Robin». Poi passi da un gruppo all'altro con il selettore «Gruppo» sotto il marchio nella barra laterale (c'è con due o più gruppi e non con la barra a icone), oppure con «Apri» in Impostazioni. Ogni gruppo ha i suoi dati: Home, Tasse e stime e Saldo tra conti non si sommano tra gruppi. Vedi [Primo avvio](01-primo-avvio.md) e [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md).

### Come cambio l'immagine di una persona, un appartamento o un fornitore?

Premi l'immagine: per una persona in Impostazioni, in «Persone del gruppo»; per un appartamento accanto al suo nome, in alto nella sua pagina; per un fornitore nella sua riga in «Condominio · Fornitori». Scegli il pettirosso in uno dei nove colori, «Iniziale» (solo per le persone) o «Carica foto». La scelta si salva subito e si annulla con «Annulla» nel messaggio. Con la cartella in sola lettura l'immagine non si cambia. Vedi [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md).

## Conguaglio e inquilini

### Come chiudo il conguaglio?

Quando il periodo è finito e sono arrivati tutti i pagamenti, apri «Conguaglio», scegli il «Periodo» e premi «Chiudi il conguaglio». Se manca qualcosa, Robin non chiude e ti dice cosa manca, con un collegamento per sistemarlo. Vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md).

### Come preparo l'Excel per gli inquilini?

Apri l'appartamento, premi «Excel», scegli il «Periodo» e premi «Crea» su «Excel per gli inquilini». Se lo rifai, il pulsante diventa «Crea di nuovo» e Robin tiene il file di prima. Quello che cambi a mano nell'Excel Robin non lo legge. Vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md).

### Robin manda lui i messaggi agli inquilini?

No. Robin prepara solo il testo, per esempio il sollecito o il messaggio del conguaglio, e l'invio lo fai tu. Premi «Copia il testo» e incollalo dove vuoi mandarlo. Vedi [Inquilini e contratti](03-inquilini-e-contratti.md).

### Come prepara Robin un modulo Word?

Metti i modelli Word nella cartella `Modelli` con «Importa modelli». Poi, nella scheda «Moduli» dell'appartamento, premi «Prepara» sul modulo che ti serve, scegli l'inquilino e il modello e premi «Crea il modulo». Vedi [Caparra e moduli Word](11-caparra-e-moduli.md).

### Posso registrare la caparra a mano?

Sì, se non passa dal conto: premi «Registra un pagamento», in «Cosa» scegli «Caparra», poi l'inquilino. Robin propone la data di oggi e la «Caparra attesa». Si registra una volta sola per inquilino e si annulla da Cronologia. Vedi [Riconciliazione](06-riconciliazione.md).

### Il contratto è scaduto: ne posso fare uno nuovo con un'altra durata?

Sì. Apri l'appartamento, vai in «Inquilini» e premi «Nuovo contratto», a destra di «Aggiungi inquilino». Scegli il tipo (anche diverso da quello di prima), controlla il primo mese, che Robin propone dopo la fine dell'ultimo contratto, e scrivi l'ultimo. In «Chi resta» gli inquilini del contratto di prima sono già spuntati: chi resta passa nel nuovo con lo stesso affitto. Il contratto di prima resta com'è. Se il nuovo comincia a metà annualità, quell'annualità ha un solo conguaglio, o due se gli inquilini cambiano al cambio di contratto. Vedi [Appartamenti e utenze](02-appartamenti-e-utenze.md) e [Conguaglio ed Excel](10-conguaglio-ed-excel.md).

### Come vedo quanto restituire della caparra a chi esce?

Apri la pagina dell'inquilino che esce e premi «Vedi il prospetto». Nella scheda «Pagamenti» leggi il «Prospetto della caparra» e puoi aggiungere una trattenuta, che serve solo a quel prospetto. Vedi [Caparra e moduli Word](11-caparra-e-moduli.md).

### Ho ricevuto solo una parte del conguaglio: come la segno?

Nel periodo chiuso premi «Segna un saldo» (o l'icona € nel dettaglio della riga dell'inquilino), scegli l'inquilino e scrivi in «Importo» quanto hai ricevuto. Robin dice quanto resta; il periodo è saldato solo quando arriva il totale. Più di quanto resta non si segna: va registrato come pagamento. Vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md).

### Ho tenuto tutta la caparra: cosa faccio?

Apri la pagina di chi esce, premi «Vedi il prospetto» e poi «Caparra trattenuta». Robin registra la restituzione a 0,00 € e segna il conguaglio per la parte che la caparra copre; un solo «Annulla» toglie tutto. Il pulsante c'è solo quando il saldo è zero o da ricevere. Vedi [Caparra e moduli Word](11-caparra-e-moduli.md).

## Ricerca e storico

### Come trovo una bolletta o un inquilino?

Premi ⌘ K su Mac, Ctrl K su Windows, e scrivi un nome, un fornitore, una data o un importo. I risultati sono in gruppi e si aprono con Invio. Vedi [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md).

### Dove vedo gli anni passati di un appartamento?

Apri l'appartamento e premi «Storico»: ha una riga per ogni periodo di conguaglio, con il suo stato. Con «Confronta due annualità» metti due anni uno accanto all'altro. Vedi [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md).

### Come so quando una scadenza o una tassa è in ritardo?

La Home elenca le «Cose da fare», prima quelle in ritardo. Le scadenze dei proprietari sono in «Scadenze e pagamenti», dove ogni voce ha il suo stato. Vedi [Scadenze e tasse](09-tasse-e-scadenze.md).

## Aggiornamenti

### Come aggiorno Robin?

Premi «Aggiorna» nell'avviso, oppure apri «Impostazioni» e scorri fino alla scheda «Aggiornamenti»; premi «Controlla ora» e, se c'è una versione nuova, «Installa e riavvia». I tuoi dati restano, perché sono nella cartella del gruppo. Vedi [Aggiornamenti dell'app](14-aggiornamenti.md).

## Voci correlate

- [Primo avvio](01-primo-avvio.md)
- [Bollette](05-bollette.md)
- [Annullare e riparare](13-annullare-e-riparare.md)
- [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md)
