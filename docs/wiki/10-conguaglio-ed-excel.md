<!-- ARGOMENTO: Conguaglio e documenti -->

# Conguaglio ed Excel

Il conguaglio confronta, per ogni inquilino, le spese del periodo con quello che ha versato. Qui vedi il calcolo, lo chiudi, segni l'invio e i saldi, e prepari i file Excel.

Il conguaglio si trova nella sezione «Conguaglio» di ogni appartamento, i file Excel nella sezione «Excel». Il periodo (per esempio «Annualità 2025-26») comincia nel mese scritto nei dati dell'appartamento; lo scegli dal selettore «Periodo».

## Guardare il conguaglio

Quando serve: vuoi sapere quanto deve ogni inquilino.

1. Apri «Appartamenti», scegli l'appartamento e premi «Conguaglio».
2. Scegli il «Periodo».
3. Leggi i riquadri in alto: «Costi del periodo» (o «Costi dell'annualità»), «Forfait incassato», «Differenza» (costi meno forfait incassato), «Da ricevere» e «Da restituire».
4. Sotto, la tabella «Inquilini» ha una riga per ognuno: «Dovuto», «Versato», «Residuo» e «Stato». Premi su una riga per aprire il dettaglio: mesi di presenza, «Quota costi», «Forfait incassato», il collegamento «Vedi le bollette» e, se all'inquilino resta qualcosa da segnare, l'icona € («Segna saldato»), che apre «Segna un saldo» già su di lui.

Gli stati sono «Saldato», «Parziale», «Da incassare» (l'inquilino deve ancora versare), «Versato in più», «Da restituire» e «Si restituisce con la caparra». Il «—» nel totale dei residui è voluto: i residui non si sommano. Anche il totale di «Dovuto» è «—»: la stessa cifra è già nel riquadro «Differenza».

Più in basso trovi «Bollette incluse, per tipologia» e il «Messaggio agli inquilini», pronto da mandare: «Copia il testo» lo copia, «Salva come .txt» lo salva. L'invio lo fai tu.

Nel conguaglio entrano solo le voci trovate nell'estratto conto. «Saldato» lo segni tu.

Finché ci sono voci in attesa (per esempio una bolletta non ancora addebitata) il calcolo è provvisorio: una nota in alto dice «Conguaglio provvisorio: il periodo non è ancora chiuso.» con il numero di voci in attesa.

La Home ti segnala quando c'è qualcosa da fare sul conguaglio (vedi [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md)).

<!-- IMMAGINE: 10-conguaglio/01-cruscotto.png | La scheda Conguaglio con i riquadri e la tabella degli inquilini -->

## Un'annualità a cavallo di due contratti

Quando un contratto finisce a metà annualità e il nuovo comincia subito dopo (o qualche mese dopo), l'annualità ha un solo conguaglio, con i mesi di tutti e due i contratti, purché gli inquilini restino gli stessi. Se al cambio di contratto gli inquilini cambiano (qualcuno esce o entra proprio in quel mese), l'annualità si divide in due periodi, uno per parte, e nel selettore «Periodo» trovi tutti e due. Vale lo stesso per un trimestre o un semestre.

Esempio: «Appartamento A», annualità da ottobre, un 3+2 fino a `03/2027` e un 4+4 da `04/2027`.

- Inquilino Uno e Inquilino Due abitano lì a marzo e ad aprile: c'è un solo periodo, «Annualità 2026-27», da ottobre a settembre.
- Inquilino Due esce a marzo: ci sono «Annualità 2026-27, fino a marzo» (da ottobre a marzo) e «Annualità 2026-27, da aprile» (da aprile a settembre). Ognuno si chiude per conto suo e ha il suo Excel; chiudere il primo non chiude il secondo.

Robin guarda chi c'è nell'ultimo mese del vecchio contratto e nel primo del nuovo. Una presenza senza **Ultimo mese** finisce con il suo contratto: chi resta lo spunti in **Chi resta** quando premi **Nuovo contratto** (sono già tutti spuntati), e Robin lo porta nel contratto nuovo da `04/2027`; chi non è spuntato Robin lo conta come uscito e divide l'annualità. In «Bollette» le due parti stanno anche insieme, sotto «Annualità 2026-27».

Se tra i due contratti restano mesi senza contratto, stanno nel periodo unico; se l'annualità si divide, stanno nella parte prima (per esempio «fino a maggio» se il nuovo contratto comincia a giugno). Una parte di un solo mese si chiama, per esempio, «solo aprile».

Una presenza, un contratto o un annullamento da Cronologia che cambierebbe i mesi di un periodo già chiuso, o con un recupero di spese, non si salva («Con questi mesi cambierebbe un periodo chiuso o con un recupero»). Da **Modifica** dell'appartamento, **Aggiungi inquilino**, **Modifica** di un inquilino, **Registra un subentro** e **Nuovo contratto**, però, il pannello ti fa scegliere il periodo nuovo del recupero, che si salva insieme alla modifica (vedi [Inquilini e contratti](03-inquilini-e-contratti.md)). Un periodo chiuso che si allunga si può cambiare dopo averlo riaperto. Se il periodo chiuso, anche riaperto, si divide e una delle parti ha proprio i suoi mesi (per esempio l'annualità chiusa da ottobre a marzo che diventa «2026-27, fino a marzo»), la chiusura passa alla parte nella stessa modifica: stessi mesi, stessi importi, cambia solo il nome; i recuperi del periodo la seguono, e «Annulla» rimette tutto com'era. Il file Excel già fatto tiene il nome di prima. Una divisione che taglia i mesi chiusi, o una parte chiusa che si unirebbe all'altra, non si salva, nemmeno riaperto.

## Chiudere il conguaglio

Quando serve: il periodo è finito (l'ultimo mese è passato) e sono arrivati tutti i pagamenti. Su un periodo ancora in corso il pulsante non c'è.

1. Apri «Conguaglio» e scegli il «Periodo».
2. Premi «Chiudi il conguaglio».
3. Leggi la conferma «Chiudere il conguaglio · Annualità 2025-26?». Dice che gli importi non cambieranno più, che presenze, contratti, bollette, rate e pagamenti del periodo non si potranno più modificare (la caparra sì), che quello che arriva dopo va nel conguaglio supplementare e che si annulla con «Riapri il conguaglio».
4. Premi «Chiudi il conguaglio», oppure «Annulla».

Cosa succede dopo: il messaggio dice «Conguaglio chiuso.». Se c'è un canone non incassato, resta nel conguaglio come «Canone non incassato»; se ci sono affitti pagati in più, il messaggio dice che vanno decisi in «Da rivedere».

Se manca qualcosa, Robin non chiude e scrive «Il conguaglio non si può ancora chiudere:» con una riga per ogni cosa che manca. Per esempio: un affitto o un forfait di un mese di un inquilino con la cifra che manca; una bolletta con fornitore, importo e date, «in attesa di pagamento», «da verificare» o «importo diverso»; una rata del condominio o della TARI. Quasi ogni riga è un collegamento: ti porta dove si sistema (la scheda dell'inquilino, «Bollette», «Condominio» o «Scadenze e pagamenti»). Se l'appartamento ha una TARI condivisa, serve anche l'addebito dell'avviso di dicembre: «Avviso TARI di dicembre: in attesa di pagamento.»

## Periodo chiuso: sola lettura

Quando un periodo è chiuso, quello che il conguaglio contava non si cambia. Le schede dell'appartamento mostrano una nota, per esempio «Il conguaglio 2025-26 è chiuso: per cambiare quello che contava riaprilo dal Conguaglio 2025-26.» (in «Bollette» dice «Periodo chiuso: per cambiarlo riaprilo dal Conguaglio.»), con un collegamento alla scheda, e i pulsanti che cambierebbero quei dati sono spenti. Una bolletta o un pagamento arrivati dopo la chiusura restano invece liberi, e vanno nel conguaglio supplementare.

In «Conguaglio» un periodo chiuso mostra tre passi: «Chiuso il 05/12/2026», «Da inviare» (poi «Inviato il …») e «Saldato: 0/2». Sotto i passi la nota dice «Periodo chiuso: per cambiarlo riaprilo con «Riapri il conguaglio».», e sotto c'è il pulsante.

## Segnare l'invio

Quando serve: hai mandato il conguaglio agli inquilini.

1. Nel periodo chiuso, accanto a «Da inviare» premi «Segna inviato».

Cosa succede dopo: il passo diventa «Inviato il …» e il messaggio dice «Conguaglio segnato come inviato.».

## Segnare un saldo

Quando serve: un inquilino ha pagato quello che doveva (tutto o una parte), o hai restituito quello che gli spettava (tutto o a rate).

1. Nel periodo chiuso premi «Segna un saldo». Oppure apri la riga dell'inquilino nella tabella e premi l'icona €: il pannello si apre sotto la riga, già su di lui.
2. Scegli l'«Inquilino». L'elenco dice quanto resta da saldare o da restituire e, se c'è già un saldo in parte, anche quanto è «segnati».
3. In «Importo» Robin scrive tutto quello che resta, e sotto dice «Resta da segnare € 550,00». Per un saldo in parte scrivi l'importo ricevuto o restituito.
4. Scrivi la «Data» (gg/mm/aaaa, non dopo oggi).
5. Premi «Segna saldato».

Esempio: Inquilino Uno deve 550,00 € e ne ha dati 300,00. Scrivi 300,00 in «Importo».

Cosa succede dopo: con l'importo intero il messaggio dice «Saldo di … segnato.», lo stato dell'inquilino diventa «Saldato» e il passo «Saldato» conta uno in più. Con una parte il messaggio dice «Saldo parziale di … segnato: restano € 250,00.» e l'inquilino resta nell'elenco con quello che resta. Puoi segnare altri saldi, uno dopo l'altro: si sommano fino al totale, e il periodo è saldato solo quando il totale è raggiunto. Se, dopo la chiusura, è arrivato un conguaglio supplementare, l'importo paga prima il conguaglio e poi il supplementare. Si annulla da «Cronologia» o con «Annulla» nel messaggio (vedi [Annullare e riparare](13-annullare-e-riparare.md)).

Cose da sapere:

- Un importo più grande di quello che resta Robin lo rifiuta, sotto il campo: «Scrivi al massimo € 250,00: il di più registralo come pagamento, non come saldo.» Se il campo è vuoto o a zero dice «Scrivi un importo maggiore di zero, come 67,00.».
- Vale anche per i crediti dell'inquilino: se glieli restituisci a rate, segni ogni rata.
- Se un inquilino ha una parte da pagare e una da ricevere (conguaglio e supplementare di segno opposto), Robin le compensa e nel pannello mostra la differenza. Un importo più piccolo della differenza la riduce: la parte più piccola si segna tutta, quella più grande per l'importo più la parte piccola, e il messaggio dice quanto resta. Esempio: conguaglio di € 20,00 a tuo favore e supplementare di € 500,00 da restituire; se restituisci € 10,00, restano € 470,00 da restituire. Un importo uguale alla differenza le segna tutte e due; più della differenza è rifiutato. Se il debito e il credito si annullano, «Segna saldato» li segna senza importo.
- «Saldato: n/m» nei passi conta solo chi è segnato del tutto.
- Il «Residuo» della tabella non cambia con i saldi segnati: è sempre il dovuto meno i pagamenti di conguaglio. Quello che resta da segnare lo vedi nel pannello.
- Chi esce con un credito non compare nel pannello finché la caparra non è restituita. Dopo la restituzione compare, con quello che resta da segnare.

## Riaprire un periodo chiuso

Quando serve: un dato è sbagliato, o una bolletta è cambiata, e il periodo è già chiuso.

1. Apri «Conguaglio», scegli il periodo e premi «Riapri il conguaglio».
2. Scrivi il «Motivo»: è obbligatorio e va nel registro delle modifiche con la data di oggi.
3. Premi «Riapri il conguaglio».

Cosa succede dopo: il messaggio dice «Conguaglio riaperto: il calcolo è di nuovo provvisorio.». I dati si possono cambiare di nuovo. La chiusura di prima resta nello storico, con i segni di invio e di saldo. Quando chiudi di nuovo, Robin fissa un calcolo nuovo. Un periodo riaperto compare nello Storico come «Riaperto, da chiudere di nuovo».

Una chiusura si toglie anche con «Annulla» in Cronologia, se dopo non è cambiato niente: il conguaglio torna provvisorio. Prima si annullano le operazioni venute dopo (per esempio «Segna inviato»), dalla più recente.

## Il conguaglio supplementare

Quando serve: dopo la chiusura arriva una bolletta tardiva o cambia un costo.

La nota «dopo la chiusura c'è un conguaglio supplementare» compare nella riga in alto dell'Excel, e la Home segnala i conguagli supplementari da fare. Per segnare il saldo si usa lo stesso «Segna un saldo» di sopra, anche in parte. Nell'elenco del pannello vedi, per ogni inquilino, quanto resta da saldare o da restituire.

Se nessun inquilino ha un importo, la differenza riguarda solo i proprietari (per esempio un costo arrivato dopo, su mesi senza inquilini): non c'è niente da segnare. La segnalazione in Home va via con «Riapri il conguaglio» e una nuova chiusura; dopo serve di nuovo «Segna inviato».

Se il supplementare è fatto solo di affitto pagato in più e spostato nei mesi chiusi (un credito dell'inquilino), si segna come ogni altro supplementare: prima Robin lo rifiutava.

## Forfait da verificare e canone non incassato

La Home conta i «forfait da verificare» e i «canoni non incassati». Segnare l'esito di un forfait da verificare oggi non ha una schermata: chiedi a chi gestisce Robin.

## I file Excel

Quando serve: vuoi il file da mandare agli inquilini o quello riservato ai proprietari.

1. Apri «Appartamenti», scegli l'appartamento e premi «Excel».
2. Scegli il «Periodo».
3. Premi «Crea» sulla scheda «Excel per gli inquilini» o su «File riservato ai proprietari». I fogli dell'Excel per gli inquilini sono «Bollette», «Conguagli», «Affitti versati» e «Versamenti conguaglio».
4. Il messaggio dice «Excel salvato in …». Con «Apri» apri il file nel programma del computer.

Ogni scheda mostra il nome del file; la cartella in cui si trova è nella «i» accanto al nome.

Dalla scheda «Conguaglio» il collegamento «Vai alla scheda Excel» porta qui, sullo stesso periodo. Il file riservato ai proprietari sta in `Riservato_proprietari` e non va mai agli inquilini.

Nel foglio «Bollette» la colonna «Nota» della riga TARI dice il numero e la data dell'avviso, se Robin li ha letti, i mesi assegnati, l'addebito e la quota di questo appartamento. Non nomina gli altri appartamenti né i debiti tra conti.

Il file riservato ai proprietari ha due fogli: «Condominio», con le rate, e «TARI». «TARI» ha una riga per ogni avviso di questo appartamento con mesi nel periodo e l'addebito già abbinato: numero, date, mesi assegnati, addebito, commissione, conto che ha pagato e, per ogni appartamento dell'avviso, la parte nell'avviso e la quota dell'addebito. Se un avviso ha un'utenza che non è in Robin, la sua parte e la sua quota sono nelle due colonne «Non in Robin». La «Nota» spiega tutto in una frase, anche chi deve quanto a chi. Se per un avviso manca un dato necessario (gli stessi casi in cui in «Bollette» non c'è la «i»), la riga non c'è. Numero, data e periodo dell'avviso restano vuoti se Robin non li ha. Un avviso con mesi in due periodi compare per intero nel file di tutti e due: se sommi i due file, contalo una volta sola.

Finché ci sono voci in attesa, la prima riga di ogni foglio dice «Conguaglio provvisorio: voci in attesa 2». A periodo chiuso dice «Conguaglio chiuso il 05/12/2026», seguito da invio e saldi. In fondo a ogni foglio c'è «Generato il» con la data di oggi.

Il file per il commercialista, con le tasse dell'anno, è un'altra cosa: si crea dalla pagina «Tasse e stime» (vedi [Scadenze e tasse](09-tasse-e-scadenze.md)).

<!-- IMMAGINE: 10-conguaglio/02-excel-inquilini.png | La scheda Excel con le due schede dei file -->

## Rifare un Excel: le versioni

Se rifai un Excel che esiste già, il pulsante diventa «Crea di nuovo», più discreto, dopo «Apri». Robin tiene il file di prima in `_app/excel_versioni` e scrive quello nuovo al suo posto. Il messaggio dice «Excel salvato in …. La versione di prima è in _app/excel_versioni. Se l'Excel era aperto, chiudilo senza salvare e riaprilo.» Le versioni non si cancellano mai.

Se non c'è niente di nuovo, il messaggio dice «L'Excel in … è già aggiornato: non c'era niente di nuovo da salvare.» e non cambia nulla.

Se Robin non riesce a sostituire il file, di solito perché è aperto in un altro programma, lo dice: chiudilo e riprova. La versione di prima è già al sicuro.

Le correzioni si fanno in Robin: quello che cambi a mano nell'Excel Robin non lo legge.

## Voci correlate

- [Bollette](05-bollette.md)
- [Scadenze e tasse](09-tasse-e-scadenze.md)
- [Caparra e moduli Word](11-caparra-e-moduli.md)
- [Annullare e riparare](13-annullare-e-riparare.md)
