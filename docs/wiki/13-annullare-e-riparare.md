<!-- ARGOMENTO: Strumenti -->

# Annullare e riparare

Robin non cancella mai nulla dal disco: al massimo sposta nel Cestino del computer un PDF rimasto in `Da_smistare` che è già archiviato identico in `Bollette` (vedi [Bollette](05-bollette.md)). Ogni cosa che scrive resta nel registro delle modifiche e quasi tutto si può annullare. Anche l'annullo è una modifica. Se la cartella ha un problema, Robin lo dice in cima alla schermata e ti dà il pulsante per sistemarlo.

## Annullare subito, dal messaggio

Quando serve: hai appena fatto qualcosa e ti sei accorto di un errore.

Dopo la maggior parte delle azioni compare un messaggio in basso, con il pulsante «Annulla». Il messaggio resta pochi secondi; si ferma se ci passi sopra con il mouse o se ci sei con la tastiera. Se premi «Annulla» la cosa si toglie e un nuovo messaggio dice com'è andata. Se il messaggio dice «Si annulla da Cronologia» o «Si annulla anche da Cronologia», puoi annullare dopo, dalla pagina «Cronologia».

## Annullare dopo, da Cronologia

Quando serve: vuoi annullare qualcosa fatto prima, da te, da user2 o da Robin da solo.

1. Nel menu a sinistra apri «Cronologia». La «i» accanto al titolo dice «Quello che Robin ha fatto da solo e le ultime modifiche del gruppo, per giorno.»
2. Le operazioni sono divise per giorno, nell'ordine scelto in «Ordine» (all'inizio dalle più recenti). Ogni giorno ha il suo titolo: «Oggi», «Ieri», poi la data, per esempio «martedì 16 dicembre» (con l'anno se non è quello in corso, «martedì 16 dicembre 2025»). Ogni riga ha a sinistra un'icona del tipo di operazione (la bolletta con l'icona del suo tipo, i pagamenti, i movimenti e i giroconti, le tasse, gli appartamenti e gli inquilini, le impostazioni, i periodi di conguaglio; l'orologio per il resto). Poi dice che cos'è stato fatto (con le date come `gg/mm/aaaa`) e, sotto, da chi, con la sua piccola immagine («Robin», con il pettirosso indaco, per quello che ha fatto da solo, oppure il nome di chi l'ha fatto), a che ora e per quale appartamento, per esempio «Robin · 09:12 · Appartamento A». Lo storico è solo qui: la Home non lo mostra.
3. Per filtrare premi «Filtra», a destra del titolo: si apre un riquadro con «Appartamento» («Tutti», uno degli appartamenti, «Senza appartamento»), «Chi» («Tutti», «Robin» per quello che ha fatto da solo, o una persona del gruppo) e «Ordine», un pulsante che dice l'ordine di adesso: «Più recenti prima»; premilo per passare a «Più vecchie prima», e di nuovo per tornare. Con più di tre appartamenti il filtro «Appartamento» diventa un menu a tendina; «Chi» lo diventa con più di due persone. Ogni scelta vale subito; il riquadro si chiude con «Chiudi», con Esc o premendo fuori. I filtri attivi compaiono sotto il titolo, per esempio «Appartamento A ×» o «Robin ×»: la «×» toglie quel filtro. Il pulsante dice quanti sono, per esempio «Filtra (2)». I filtri valgono per tutto il registro, non solo per le righe già caricate, e restano finché l'app è aperta. In questa pagina in alto non c'è la scelta dell'appartamento.
4. Per annullare una sola riga premi «⋯» a destra della riga e scegli «Annulla».
5. Per annullarne più insieme premi «⋯» su una di loro e scegli «Seleziona»: quella riga è spuntata e sulle altre righe che si possono annullare compare una casella. Al posto di «Filtra» e dei filtri attivi compaiono il pulsante rosso «Annulla N» e una «×». Spunta le altre e premi «Annulla 2» (il numero è quello delle righe spuntate). Robin chiede «Annullare 2 modifiche?»: premi «Sì, annulla 2» per annullarle, o «No» per tornare alla scelta senza annullare niente. Robin le annulla dalla più recente, qualunque sia l'ordine scelto, e si ferma alla prima che non si può annullare. La «×» esce senza annullare. Se non vedi tutto, premi «Mostra altre».

Mentre spunti, Robin controlla subito se le modifiche scelte si possono annullare insieme. Se una si annulla solo insieme a un'altra fatta dopo, un avviso sotto il titolo dice quale («… si annulla solo insieme a …, fatta dopo.»), con il pulsante «Aggiungi alla selezione», che spunta anche quella. Se una non si può annullare ora, l'avviso lo dice («… non si può annullare ora.»). Finché c'è un avviso, «Annulla N» è spento. Una modifica aggiunta così ma non mostrata nella pagina (per un filtro, o più in basso) compare come «Scelta anche: …»; se togli la spunta alla riga che la chiedeva, esce anche lei dalla selezione. Il controllo vale per quello che hai scritto a mano; per il resto lo fa l'annullo stesso.

Cosa succede dopo: un messaggio dice che cosa è tornato com'era. Per esempio:

- una bolletta registrata da Robin: «Registrazione annullata: il PDF è tornato in Da_smistare.»;
- un incasso o un abbinamento: «Annullato: i movimenti tornano in Da rivedere.»;
- un documento messo da parte: «Annullato: il documento torna in Da rivedere.»;
- un'importazione: «Annullato: l’estratto e i suoi movimenti non ci sono più.»;
- un appartamento: «Annullato: l’appartamento non c’è più. Le sue cartelle restano, Robin non toglie mai niente: toglile tu se non servono.»

Un annullo non toglie mai i file. Dopo un annullo i file creati (copie di PDF, un estratto copiato in `Riservato_proprietari`, le cartelle di un appartamento) restano dove sono: toglili tu se non servono.

Un solo «Annulla» basta per una classificazione con «Ricorda»: toglie la classificazione e anche le uscite che Robin aveva classificato da solo con quella regola, che tornano da classificare (vedi [Uscite e giroconti](07-uscite-e-giroconti.md)). Se una di quelle uscite paga già una voce di «Scadenze e pagamenti», è la spesa di un recupero o è assegnata a una tassa, Robin rifiuta: togli prima quel collegamento. Se una di quelle uscite l'hai cambiata dopo (per esempio con «Cambia appartamento»), Robin rifiuta e lo dice: annulla prima quella modifica da Cronologia, poi riprova.

Se una riga non ha «⋯», quella cosa non si annulla da qui, oppure la tiene un periodo chiuso (la riga in alto dice quale): durante la selezione la sua casella c'è ma non si spunta. La chiusura, la riapertura, «Segna inviato» e i segni del periodo si annullano da Cronologia, dalla più recente. Se dopo è stata fatta un'altra operazione sul conguaglio, Robin dice di annullare prima quella; se sono cambiati i dati del periodo (per esempio è arrivata una bolletta), l'annullo della chiusura è rifiutato finché non annulli quelle modifiche. Il conguaglio si può anche riaprire con «Riapri il conguaglio»: la chiusura di prima resta nello storico (vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md)).

## Quando Robin rifiuta di annullare

Robin rifiuta con una frase che dice perché, sotto il titolo e senza cambiare niente; le righe restano spuntate, per riprovare. I motivi più comuni:

- «Non si può annullare: è già stato annullato.»
- Altri dati dipendono da quello che vuoi togliere (per esempio un pagamento collegato a una bolletta, o movimenti già confermati di un estratto). Annulla prima quelli, dal più recente: «prima vanno annullate le modifiche fatte dopo su questa voce».
- La cosa è cambiata dopo (qualcuno ha modificato lo stesso dato).
- Il periodo di conguaglio è chiuso: «Non si può annullare: cambierebbe un periodo di conguaglio chiuso. Prima va riaperto in «Conguaglio».» In cima all'elenco compare anche «Il conguaglio 2025-26 di Appartamento A è chiuso: per cambiare quello che contava riaprilo dal Conguaglio 2025-26.», con il collegamento alla scheda Conguaglio, dove c'è «Riapri il conguaglio». Quelle righe non hanno «⋯».
- La cartella ha un problema: «Non si può annullare: la cartella va controllata. Guarda lo stato della cartella, poi riprova.»

Se un'operazione ha toccato più cose, l'annullo può riuscire in parte: «Annullato in parte: quello che è cambiato dopo, da cui dipendono altri dati o che è in un periodo chiuso resta com’è.»

**Esempio.** Hai collegato `UTENZA-A` all'appartamento sbagliato. In «Cronologia» premi «⋯» sulla riga e scegli «Annulla»; poi la ricolleghi all'appartamento giusto (vedi [Appartamenti e utenze](02-appartamenti-e-utenze.md)).

## Dove si annulla ogni cosa

| Che cosa                                                                          | Dove                                                                                                        |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Un estratto conto importato                                                       | «Cronologia», riga «Importato un estratto conto…» (vedi [Conti ed estratti conto](04-conti-ed-estratti.md)) |
| Una bolletta registrata o aggiunta a mano, un PDF collegato                       | «Cronologia», o «Annulla» nel messaggio (vedi [Bollette](05-bollette.md))                                   |
| Un incasso, un abbinamento, un pagamento automatico                               | «Cronologia» (vedi [Riconciliazione](06-riconciliazione.md))                                                |
| La classificazione di un'uscita, un giroconto confermato, una restituzione a mano | «Cronologia» (vedi [Uscite e giroconti](07-uscite-e-giroconti.md))                                          |
| Lo scopo di un giroconto                                                          | «⋯», «Cambia lo scopo…» in «Cronologia»                                                                     |
| Una bolletta scartata con «Non è questa bolletta»                                 | «Cronologia»: la bolletta torna proposta per quel movimento                                                 |
| Un movimento escluso                                                              | «Cronologia», oppure «Riporta in Da rivedere» aprendolo da Cerca                                            |
| Un conguaglio chiuso                                                              | «Riapri il conguaglio» nella scheda Conguaglio (vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md))      |

## Un avviso in cima alla schermata

Quando la cartella ha un problema, Robin lo scrive in un riquadro sopra il contenuto di ogni schermata, con il pulsante per risolverlo. Finché c'è un problema la cartella può essere in sola lettura: puoi guardare ma non modificare. L'avviso «Sola lettura» e il pulsante «Aggiorna i dati» sono spiegati in [Primo avvio](01-primo-avvio.md).

### Operazione interrotta

Se il computer si spegne o Dropbox si ferma a metà di una modifica, il riquadro dice «Alcuni dati non sono ancora come dice il registro.» Di solito Dropbox sta ancora sincronizzando: aspetta qualche minuto. Se il riquadro resta, premi «Ripara».

Cosa succede dopo: «Cartella riparata.» Se alcuni dati non si possono riparare da soli, Robin lo dice («aspetta che Dropbox finisca e riprova; se resta, serve sistemarli a mano»). Se dice che non è riuscito a completare alcune riparazioni, controlla che Dropbox sia acceso e che ci sia spazio sul disco, poi riprova.

### Due versioni dello stesso dato

Se user1 e user2 cambiano lo stesso dato mentre Dropbox non sincronizza, ci sono due versioni. Il riquadro dice «Alcuni dati sono stati cambiati su due computer quasi insieme.» e finché non scegli la cartella è in sola lettura.

1. Premi «Scegli la versione». Si apre «Scegli la versione da tenere».
2. Per ogni versione vedi chi l'ha salvata, quando e che cosa ha scritto (una riga del registro).
3. Sulla versione giusta premi «Tieni questa».

Cosa succede dopo: «Versione tenuta.» Se ci sono più dati da scegliere, li scegli uno alla volta. Le altre versioni restano nel registro delle modifiche, non si perdono. Per scegliere Robin deve sapere chi sei: se non lo sa, dice «scegli il tuo nome al primo avvio». Se la scelta non riesce (forse è già stata fatta sull'altro computer), usa «Ricontrolla».

### File che non si possono usare

Altri riquadri dicono «Alcuni file della cartella non si possono usare.» o «Dropbox ha creato delle copie in conflitto.» Il pulsante è «Ricontrolla»; «Mostra i file» elenca quali sono.

- Chiudi i programmi che possono tenere aperti i file (Excel, l'antivirus), aspetta che Dropbox finisca e premi «Ricontrolla».
- Un file rovinato si ripristina dalla cronologia delle versioni di Dropbox, senza cancellarlo.
- Una copia in conflitto va confrontata con il file originale e, se non serve, spostata fuori dalla cartella `_app`. Robin non sceglie da solo.

### Un file del registro vuoto o rovinato

Può succedere se il computer si spegne mentre Robin salva, o se la sincronizzazione porta un file a metà. Il riquadro dice «Un file del registro delle modifiche è vuoto o rovinato.», con il nome del file, e la cartella è in sola lettura. All'avvio lo stesso riquadro è nella scheda «Sola lettura».

1. Aspetta che finisca la sincronizzazione e premi «Ricontrolla»: se il file stava ancora arrivando, il riquadro sparisce.
2. Se resta e sotto il nome del file c'è «Metti da parte», premilo. Robin lo propone solo quando vede che quel file non ha lasciato niente nei dati.
3. Se «Metti da parte» non c'è, ripristina il file, senza cancellarlo, da una versione precedente (per esempio dalla cronologia delle versioni di Dropbox) o da una copia di sicurezza, poi premi «Ricontrolla».

Cosa succede dopo: «File messo da parte.» Robin sposta il file nella cartella `_app/journal-danneggiati`, senza cancellarlo, e la cartella torna modificabile. La modifica che quel file registrava non è nei dati: controlla l'ultima modifica che avevi fatto e, se manca, rifalla. Se Robin dice «Non è stato possibile mettere da parte il file. Riprova tra poco.», il file è ancora al suo posto.

Per tornare indietro: se dopo compare «Alcuni dati non sono ancora come dice il registro.» e «Ripara» non funziona, il file messo da parte serviva: su un altro computer era intero. Rimettilo in `_app/journal` da `_app/journal-danneggiati` e premi «Ricontrolla»; se è ancora vuoto o rovinato, ripristinalo da una versione precedente (per esempio dalla cronologia delle versioni di Dropbox) o da una copia di sicurezza.

## Riferimenti mancanti

Robin sa elencare i dati che puntano a un dato mancante, ma questa operazione oggi non ha una schermata: chiedi a chi gestisce Robin.

## Voci correlate

- [Primo avvio](01-primo-avvio.md)
- [Riconciliazione](06-riconciliazione.md)
- [Conguaglio ed Excel](10-conguaglio-ed-excel.md)
