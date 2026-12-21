<!-- ARGOMENTO: Proprietà e tasse -->

# Scadenze e tasse

Due pagine della barra laterale, nel gruppo «Banca e fisco»: «Scadenze e pagamenti» elenca le scadenze dei proprietari per tutti gli appartamenti, «Tasse e stime» confronta quello che pensavi di pagare con quello che hai pagato. Robin non contiene aliquote o tassi e non compila l'F24: tiene traccia delle scadenze e cerca il pagamento negli estratti conto.

## Scadenze e pagamenti

La pagina elenca imposte, rate e altre voci dei proprietari. Una voce risulta pagata quando il suo addebito è abbinato nell'estratto conto, o quando la segni pagata a mano.

In alto scegli cosa vedere: «Da fare», «Pagate» o «Tutte», e il «Tipo» (per esempio «IMU», «Condominio», «TARI», «Imposta di registro», «Imposta di bollo», «Cedolare secca», «F24», «Altra voce»). Le colonne sono «Voce», «Scadenza», «Importo», «Stato», «Pagamento».

Gli stati sono: «Pagata», «In ritardo», «Importo diverso», «Da riconciliare», «In scadenza», «Importo da inserire» e «Programmata». Un «—» al posto dell'importo significa che l'importo non c'è ancora. Una voce in ritardo compare anche nella Home.

Le rate del condominio e gli avvisi della TARI arrivano dai loro documenti: non si scrivono qui. Tutto il resto si scrive a mano con «Aggiungi voce»: anche l'IMU, scegliendo il «Tipo» «IMU».

### Aggiungere una voce a mano

Quando serve: una scadenza che Robin non conosce, come il saldo della cedolare o l'imposta di registro.

1. Apri «Scadenze e pagamenti» e premi «Aggiungi voce».
2. Scegli il «Tipo»: registro, bollo, cedolare, F24 o altro (con «IMU» i campi cambiano: vedi «IMU dell’anno» più sotto). Poi scegli l'«Appartamento».
3. Scrivi la «Scadenza» (gg/mm/aaaa).
4. Scrivi l'«Importo», se lo sai: è facoltativo e lo puoi inserire dopo.
5. Se vuoi, scrivi l'«Anno di riferimento».
6. Per cedolare e registro puoi scegliere la «Voce nella tabella delle tasse»: dove contare la voce in «Tasse e stime».
7. Se la voce torna ogni anno, spunta «Si ripete ogni anno». Robin non crea da solo la voce dell'anno dopo: la aggiungi tu con «Ripeti».
8. Premi «Aggiungi voce».

Esempio: il saldo della cedolare di Appartamento A, 300,00 € entro il 30/06/2026, anno di riferimento 2026.

Cosa succede dopo: la voce compare in «Da fare». La modifica va nel registro delle modifiche e si annulla da «Cronologia» (vedi [Annullare e riparare](13-annullare-e-riparare.md)).

### Cosa fare su una riga

Su una riga trovi il pulsante che serve in quel momento, e il menu «⋯» (nome «Azioni») con gli altri:

- «Inserisci importo»: quando la voce non ha l'importo. Premi «Salva importo».
- «Segna pagata»: su una voce «In scadenza» o «In ritardo» è la «€» nella riga, come in «Bollette» (al passaggio del mouse dice «Segna pagata»); sulle altre è nel «⋯». Il pannello si apre sotto la riga e propone come «Data del pagamento» la scadenza, oppure oggi se la scadenza deve ancora venire (la data non può essere dopo oggi). Se vuoi scrivi una «Nota», per esempio come hai pagato: resta sotto il nome della voce e in Cronologia. Premi «Segna pagata».
- «Modifica»: cambia i campi della voce; «Togli la voce» la toglie, se non è già pagata.
- «Ripeti»: crea la voce dell'anno dopo. Scrivi tu «Scadenza», importo e anno: Robin non li calcola.

Le rate del condominio e gli avvisi della TARI non hanno «Modifica»: arrivano dai loro documenti. L'IMU ha «Modifica l’IMU».

### IMU dell’anno

Quando serve: hai le rate dell'IMU di un appartamento per un anno, come le leggi sull'F24 o dal commercialista. Robin non le calcola.

1. Premi «Aggiungi voce» e scegli il «Tipo» «IMU»: compaiono i campi dell'IMU.
2. Scegli l'«Appartamento» e scrivi l'«Anno».
3. Se un F24 paga l'IMU di più appartamenti, scegli «Pagato con» lo stesso F24 dell'altro appartamento: avranno le stesse rate.
4. Per ogni rata scrivi «importo atteso» e «scadenza». Con «Aggiungi una rata» e «Togli l’ultima rata» cambi il numero di rate.
5. Se conosci solo il totale, scrivi il «Totale dell’anno»: Robin non lo divide tra le rate (la «i» accanto al campo dice quando lo confronta con gli F24).
6. Premi «Salva». Se un appartamento entra in un F24 la cui rata è già pagata, Robin lo dice prima, riga per riga: l'importo atteso passa da un valore a un altro, la rata può tornare «da riconciliare» e il saldo tra conti cambia. Per scrivere premi «Salva lo stesso»; se cambi un campo, Robin avvisa di nuovo.

Cosa succede dopo: le rate compaiono tra le scadenze come «IMU · rata 1/2 2026». «Togli l’IMU dell’anno» la toglie. Si annulla da «Cronologia»; anche l'ingresso in un F24 con la rata già pagata, se l'F24 era sulla rata prima.

### Assegnare l'F24 pagato a una rata

Quando serve: hai pagato l'F24 e il suo addebito è nell'estratto conto.

1. Nella riga della rata IMU apri il menu «⋯» e scegli «Assegna F24».
2. Scegli l'F24 (giorno, importo e conto da cui è stato addebitato). Se ce n'è più d'uno, Robin non ne sceglie uno per te.
3. Premi «Assegna».

4. La casella «Ricorda il gruppo» è già spuntata: i prossimi F24 di quel conto con la stessa controparte saranno proposti per questa rata, sempre da confermare. Toglila se vale solo questa volta. La regola si toglie da «Impostazioni».

Quando Robin riconosce un F24 grazie a una regola ricordata, nella lista lo scrive: «… · riconosciuto da Robin». Se ce n'è uno solo per quella rata, è già scelto per te; se ce n'è più d'uno scegli tu.

Cosa succede dopo: se l'importo corrisponde all'atteso, la rata risulta pagata; altrimenti resta da pagare e la riga dice perché («addebito di importo diverso», «F24 diverso dall'atteso», «F24 trovato, manca l'importo atteso»). Una piccola differenza è tollerata: la tolleranza si cambia in [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md). Dal menu «⋯» puoi anche scegliere «Modifica l’IMU».

<!-- IMMAGINE: 09-tasse/02-scadenze.png | L'elenco delle scadenze con quelle in ritardo in evidenza -->

## Tasse e stime

La pagina confronta, per ogni contribuente e per un anno, la stima di inizio anno con quello che hai pagato e con quello che è ancora previsto. Non compila nulla e non calcola nessuna tassa.

In alto scegli l'«Anno». Se i contribuenti sono più d'uno, scegli il «Contribuente»: sotto compaiono i suoi appartamenti. Il pulsante principale è «Esporta per il commercialista».

La tabella ha una riga per voce: «Cedolare secca», «IMU», «Imposta di registro e proroghe», «TARI», «Condominio, quota proprietario». Le colonne sono «Voce», «Stima di inizio anno», «Pagato finora», «Ancora previsto», «Differenza» e «Stato». La differenza si legge così: pagato più ancora previsto, meno la stima. Sotto le righe c'è la riga **Totale**: somma, colonna per colonna, le voci che hanno un importo. Se per qualche voce un importo manca, sotto la cifra Robin scrive «manca 1 importo» oppure «mancano 3 importi»; se non ce n'è nessuno, la cella ha «—». La «Differenza» del Totale è la somma delle differenze delle righe che ce l'hanno. Il pagato viene dall'estratto conto e da quello che hai segnato pagato a mano; l'ancora previsto da «Scadenze e pagamenti». Sotto la stima di ogni riga Robin dice da dove viene: «stima tua», «copiata dal 2025» (presa con «Copia») oppure «in parte copiata dal 2025» se solo alcuni appartamenti vengono dall'anno prima. Un limite: se scrivi a mano una stima uguale a quella dell'anno prima, resta «stima tua» anche dopo «Copia», perché Robin non riscrive una cifra che non cambia.

Gli stati sono «In linea», «Discrepanza», «Differenza confermata» e «Da verificare». Per sapere perché Robin non può confrontare una voce «Da verificare», passa il mouse sul suo segno nella colonna «Stato», o arrivaci con Tab: compare un motivo per riga (per esempio «manca la stima di inizio anno di almeno un appartamento»). Sotto il nome della voce restano le righe con un importo e, per una «Differenza confermata», la tua nota («Nota: …»); «Cambia la nota» è nel «⋯» della riga.

### Scrivere la stima di inizio anno

Quando serve: a inizio anno, per ogni voce.

1. Apri «Tasse e stime» e scegli l'«Anno» e il «Contribuente».
2. Nella riga della voce premi «⋯» e scegli «Stima».
3. Per ogni appartamento scrivi quanto pensi di pagare nell'anno (anche 0,00: zero è una stima). Vuoto vuol dire nessuna stima. A volte i contratti propongono una cifra: la scrivi tu, se ti torna.
4. Premi «Salva».

Cosa succede dopo: la riga si ricalcola. Per confrontare una voce serve la stima di ogni appartamento. Si annulla da «Cronologia».

### Copiare le stime dell'anno prima

Quando serve: le stime sono simili a quelle dell'anno scorso.

1. Sopra la tabella trovi il pulsante «Copia le stime del 2025» (l'anno prima di quello scelto). Compare solo se l'anno prima ha delle stime per gli appartamenti del contribuente. Se per l'anno in corso non c'è nessuna stima, il pulsante sta dentro un avviso che lo dice.
2. Premilo. Se per qualche appartamento ci sono già delle stime, Robin lo dice e chiede conferma con «Copia e sostituisci».

Cosa succede dopo: le stime dell'anno prima prendono il posto di quelle dell'anno. Una voce senza stima nell'anno prima resta com'è. Si annulla da «Cronologia».

### Una discrepanza

Quando una voce è in «Discrepanza», sopra la tabella compare un riquadro che mette in fila stima, pagato e ancora previsto, e chiede: «Va bene così, o c’è da cambiare qualcosa?» Hai tre strade:

- «Va bene così»: scrivi una nota che spiega perché la differenza ti torna e premi «Conferma la differenza». La riga diventa «Differenza confermata» e l'avviso sparisce. Se la differenza cambia, Robin avvisa di nuovo. Con «Cambia la nota», nel «⋯» della riga, correggi la nota.
- «Cambia la stima»: apre lo stesso pannello di «Stima».
- «Cambia l’IMU dell’anno»: porta a «Scadenze e pagamenti», dove si scrivono le rate dell'IMU.

### Assegnare le uscite «Tasse»

Quando serve: un addebito è stato riconosciuto come tassa, ma Robin non sa a quale voce va.

1. Sotto la tabella trovi l'elenco `Uscite «Tasse» del 2026`, con giorno, movimento, importo e «Assegnata a». Finché una uscita è «da assegnare», Robin non sa a quale voce va: cedolare secca, IMU e imposta di registro restano «Da verificare».
2. Premi «Assegna» (o «Dividi» per un F24 che paga anche una rata IMU, «Cambia» per una scelta già fatta).
3. Scegli «Che cosa paga»: «Cedolare secca o imposta di registro» oppure «Altro» (in questo caso scrivi in breve che cos'è, per esempio «bollo»).
4. Per ogni parte scegli la voce, l'anno della tassa e l'importo. Con «Aggiungi una parte» e «Togli l’ultima parte» cambi il numero delle parti: insieme devono fare l'importo dell'uscita.
5. Premi «Salva».

Cosa succede dopo: Robin conta ogni parte nel «Pagato finora» della sua voce e del suo anno. «Togli l’assegnazione» la toglie. Si annulla da «Cronologia».

### Un F24 confermato per l'appartamento sbagliato

Quando serve: hai confermato un F24 per Appartamento A, ma lo aveva pagato per Appartamento B.

1. In «Tasse e stime», nell'elenco `Uscite «Tasse»`, trova la riga dell'F24, apri «⋯» e scegli «Cambia appartamento». La scelta c'è sugli F24 che non sono ancora su una rata IMU e non hanno parti; accanto c'è «Assegna».
2. Scegli l'«Appartamento».
3. Leggi «Che cosa cambia»: Robin dice, prima di scrivere, come cambia il saldo tra conti tra i due appartamenti.
4. Premi «Cambia».

Cosa succede dopo: il messaggio è «F24 passato ad Appartamento B. Si annulla da Cronologia.» Se l'F24 è già su una rata IMU, è assegnato come tassa o paga una voce di «Scadenze e pagamenti», Robin non lo cambia e dice perché: prima togli quel collegamento.

### Un F24 pagato per sé

Un F24 che un appartamento paga per sé, dal proprio conto, non conta tra le voci «da chiarire» del «Saldo tra conti» e non sposta soldi tra gli appartamenti. C'è un'eccezione: se quell'appartamento ha l'IMU di quell'anno nello stesso gruppo F24 di altri appartamenti, quell'F24 potrebbe pagare anche la loro parte. Finché non lo assegni a una rata in «Scadenze e pagamenti», resta tra le voci da chiarire e il saldo dice «il saldo può cambiare». Esce subito anche un F24 che hai già detto che cosa paga (assegnato in «Tasse», o usato per pagare una voce di «Scadenze e pagamenti»).

**Esempio.** L'F24 di 800,00 € del conto di Appartamento A paga l'IMU di Appartamento A (500,00 €) e di Appartamento B (300,00 €). Finché non è sulla rata, il saldo A–B non è chiuso. Quando lo assegni, Appartamento B deve 300,00 € ad Appartamento A.

### Il file per il commercialista

Premi «Esporta per il commercialista». Robin salva il file delle tasse dell'anno e un messaggio dice dove: «File per il commercialista salvato in …». Il file non sostituisce mai uno già esistente.

<!-- IMMAGINE: 09-tasse/01-imu.png | La tabella di Tasse e stime con una discrepanza -->

## Tasso legale e tolleranza dell'F24

Il tasso legale serve agli interessi della caparra; la tolleranza dell'F24 dell'IMU dice quanto un F24 può scostarsi dalla rata attesa e valere lo stesso. Entrambi si scrivono in «Impostazioni»: vedi [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md). Robin non cerca il tasso da solo: lo scrivi tu, un anno per volta.

## Voci correlate

- [Condominio](08-condominio.md)
- [Conguaglio ed Excel](10-conguaglio-ed-excel.md)
- [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md)
