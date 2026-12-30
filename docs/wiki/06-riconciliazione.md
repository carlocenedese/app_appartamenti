<!-- ARGOMENTO: Bollette e banca -->

# Riconciliazione

La riconciliazione mette insieme i movimenti dei conti con ciò che Robin sa: affitti e caparre attesi, bollette, rate, uscite e giroconti. Abbina da sola ciò che è sicuro e ti propone il resto in «Da rivedere · Movimenti».

## Che cosa fa Robin da solo

Ogni volta che si apre, Robin abbina da solo gli addebiti delle bollette e delle rate, registra gli affitti che riconosce, classifica le uscite di cui ricorda la regola e riconosce i giroconti già confermati altre volte. Poi lo dice con un messaggio, per esempio «Robin ha abbinato un addebito e registrato un affitto da solo: li trovi in Cronologia.»

Se non ci riesce, il messaggio è «Robin non ha potuto riconciliare i movimenti: guarda lo stato della cartella.» Vedi [Annullare e riparare](13-annullare-e-riparare.md).

Quello che Robin fa da solo si annulla (vedi sotto). Quello che non è sicuro aspetta la tua conferma, e non entra nei dati finché non la dai.

## Guardare i movimenti da rivedere

Quando serve: hai importato un estratto (vedi [Conti ed estratti conto](04-conti-ed-estratti.md)) e vuoi sapere che cosa aspetta.

1. Nel menu a sinistra apri «Da rivedere» e poi la scheda «Movimenti». Accanto alla parola «Movimenti» un numero dice quanti movimenti aspettano la tua conferma, comprese le righe messe da parte da un'importazione: finché non li confermi, non entrano nei dati.
2. Leggi l'elenco. Le colonne sono «Data», «Movimento», «Importo» e «Proposta di Robin». Sotto il nome c'è il conto («Conto Appartamento A»).

Ogni riga ha un segno di stato nella colonna «Proposta di Robin» (le parole dei segni sono nella legenda, la «i» del titolo della colonna), e di solito un'azione scritta come un collegamento; se ce n'è una seconda, è nel menu «⋯» della riga:

| Stato             | Che cosa vuol dire                                                                           | Azione                                |
| ----------------- | -------------------------------------------------------------------------------------------- | ------------------------------------- |
| «Da confermare»   | Un incasso, un abbinamento a una bolletta o a una rata, o un giroconto che aspetta il tuo sì | «Scegli i mesi», «Abbina», «Conferma» |
| «Importo diverso» | L'addebito non è quello atteso della bolletta                                                | «Abbina»                              |
| «Da classificare» | Un'uscita o un'entrata di cui Robin non sa che cos'è                                         | «Classifica»                          |
| «Da escludere»    | Un estratto più recente non riporta il movimento                                             | «Escludi»                             |

Accanto al segno Robin scrive la proposta, per esempio l'inquilino, «Uscita» o «Giroconto da … a …»; con più di due inquilini possibili scrive «Inquilino da scegliere». Perché la riga aspetta lo leggi passando il mouse sul segno, o arrivandoci con Tab: per esempio «pagante mai visto», «il mese è già pagato» oppure «il fornitore non è nella causale», e i nomi degli inquilini possibili. Se non ci sono movimenti, la pagina dice «Nessun movimento da rivedere qui.» Robin non guarda le categorie della banca («Affitti incassati», «Bonifici ricevuti»): conta solo quello che confermi tu (lo ricorda la «i» accanto al titolo).

In cima possono comparire due avvisi senza pulsanti; che cosa vogliono dire lo dice la «i» accanto al loro titolo. «Documento mancante» elenca le uscite classificate «Utenze» o «Condominio» che non hanno ancora la loro bolletta o rata: non contano nel conguaglio finché il documento non arriva ed è abbinato. «Commissioni di periodi chiusi» elenca le commissioni di bollette di un periodo chiuso, che non sono contate.

Sempre in cima, l'elenco «Righe messe da parte» ha le righe di un estratto che sembrano doppioni o sono ancora prenotate, ciascuna con «Tieni» ed «Escludi»: vedi [Conti ed estratti conto](04-conti-ed-estratti.md).

## Confermare un incasso

Quando serve: arriva un bonifico di un inquilino e Robin non è sicuro di quali mesi paga.

1. Nella riga del bonifico premi «Scegli i mesi». Sotto la riga si apre il pannello «Effetto della conferma». La «i» accanto al titolo dice come Robin propone i mesi.
2. Se Robin non sa chi ha pagato, il pannello dice «Robin non sa chi ha pagato.»; la sua «i» spiega che né il nome né l’importo portano a un inquilino. Scegli l'inquilino dalla lista. Se non c'è, aggiungilo prima nell'appartamento (vedi [Inquilini e contratti](03-inquilini-e-contratti.md)).
3. Robin propone i mesi scoperti, dal più vecchio, come pulsanti con il nome del mese (per esempio «aprile 2026»). Un mese già pagato è spento («· già pagato»). Premi un mese per toglierlo o aggiungerlo.
4. Leggi la riga che riassume, per esempio «€ 410,00 = 1 mese di affitto e forfait di Inquilino Uno». Se restano degli euro, dice «restano € 50,00: scegli un altro mese.» Un bonifico che paga due mesi si divide scegliendo due mesi.
5. Se il pagante è nuovo, c'è la casella «Ricorda questo pagante per Inquilino Uno». La sua «i» dice che cosa fa: i prossimi bonifici uguali si registrano da soli, con Annulla. È già spuntata se Robin aveva indovinato l'inquilino (toglila se non vuoi che Robin ricordi chi paga); se l'inquilino l'hai scelto tu, non è spuntata: spuntala se vuoi che Robin ricordi chi paga.
6. Premi «Conferma la proposta». «Annulla» chiude il pannello senza scrivere.

Cosa succede dopo: il messaggio dice «Bonifico registrato per Inquilino Uno.» con «Annulla». Se un mese risulta già pagato o l'inquilino non era presente, il messaggio aggiunge «Controlla aprile 2026: risulta già pagato.» Il bonifico sparisce dall'elenco. Una conferma può cambiare le altre proposte: l'elenco si rilegge da solo.

**Esempio.** Un bonifico di 410,00 € di Inquilino Due. Robin propone aprile 2026. Premi «Scegli i mesi», controlli che «aprile 2026» sia scelto e premi «Conferma la proposta». La volta dopo, lo stesso pagante si abbina da solo.

Un incasso che non è un affitto (per esempio un fornitore che ti restituisce dei soldi) ha anche «Classifica», nel menu «⋯» della riga: vedi [Uscite e giroconti](07-uscite-e-giroconti.md).

## Abbinare un addebito a una bolletta o a una rata

Quando serve: Robin ha trovato nell'estratto l'addebito di una bolletta, ma non è sicuro.

1. Nella riga leggi la proposta: il nome della bolletta o della rata, l'importo atteso e la differenza, se c'è (per esempio «(+ € 0,80)»), e il motivo.
2. Se è giusta, premi «Abbina».

Se la bolletta proposta non è quella giusta, scegli «Non è questa bolletta» nel menu «⋯» della riga (c'è su ogni riga con una proposta; quando «Abbina» non c'è, è direttamente nella riga). Il messaggio dice che quella bolletta non sarà più proposta per questo movimento; se il movimento non era ancora classificato, la riga torna in «Da classificare» come un'uscita. «Annulla» nel messaggio, o in Cronologia, la rimette come proposta.

Cosa succede dopo: il messaggio è «Abbinato a» seguito dal nome della bolletta e da «Si annulla da Cronologia.» e l'addebito si vede nella scheda «Bollette» dell'appartamento. Se Robin dice «abbinando, la classificazione data a mano viene tolta», l'uscita era già stata classificata e ora diventa un abbinamento. Una rata di importo diverso non si abbina: la riga non ha il collegamento «Abbina».

Se Robin non propone un abbinamento, oggi non puoi scegliere tu a mano un movimento per una bolletta da questa schermata. Questa operazione non ha una schermata: chiedi a chi gestisce Robin.

## Escludere un movimento

Quando serve: un movimento non va contato, per esempio un prelievo privato o un doppione.

Su una riga «Da escludere» premi «Escludi»: sotto la riga si apre il pannello con il «Motivo» proposto già scelto; premi «Escludi il movimento». Per gli altri movimenti, o per più righe insieme:

1. Spunta la casella all'inizio della riga (anche più righe).
2. Sotto l'elenco compare la barra: il testo dice quanti movimenti hai scelto. Se l'elenco è più lungo della finestra la barra resta in basso, sopra le righe; se copre la riga appena spuntata, l'elenco scorre quel poco che serve a mostrarla. Senza spunte la barra non c'è. Scegli il «Motivo»: «Doppione», «Non contabilizzato», «Non reale» o «Privato». Se la riga ha lo stato «Da escludere», il motivo proposto è già scelto.
3. Premi «Escludi con motivo».

Cosa succede dopo: il messaggio è «Movimento escluso.» (o «3 movimenti esclusi.») con «Annulla». Se qualche movimento non si può escludere (forse è già usato altrove), resta nell'elenco e il messaggio lo dice. Un movimento escluso non conta nei dati. Per riportarlo indietro: «Annulla» nel messaggio, oppure da Cronologia, oppure apri il movimento con Cerca (⌘K su Mac, Ctrl K su Windows), dove c'è il pulsante «Riporta in Da rivedere».

## Annullare un incasso o un abbinamento

Quando serve: Robin ha abbinato da solo un pagamento sbagliato, o hai confermato un incasso per errore.

1. Apri «Cronologia» nel menu a sinistra.
2. Trova la riga («Riconciliati gli incassi…», «Abbinate le voci…», «Classificate le uscite…», «Riconciliati i giroconti…», oppure quella che hai scritto tu): premi «⋯» a destra della riga e scegli «Annulla».

Cosa succede dopo: i movimenti tornano in «Da rivedere · Movimenti». Per i pagamenti l'annullo dice «Annullato: i movimenti tornano in Da rivedere.» Se alcune cose sono cambiate dopo, dice «Annullato in parte» e quelle restano come sono. Robin può rifiutare: per esempio altri dati dipendono dal movimento (annulla prima quelle righe), il periodo è chiuso (riaprilo prima) o la cartella va controllata. Il pagante che avevi fatto ricordare con la conferma è tolto.

## Registrare un pagamento che l'estratto non mostra

Quando serve: un affitto o una caparra che non passano dal conto (per esempio contanti). Se il bonifico arriva con un estratto, confermalo in «Da rivedere»: registrarlo anche qui lo conterebbe due volte (lo ricorda la «i» accanto al titolo del pannello).

1. Nella scheda «Affitti e pagamenti» dell'appartamento, o nella pagina dell'inquilino, premi «Registra un pagamento».
2. In «Cosa» lascia «Affitto», oppure scegli «Caparra».
3. Per un affitto scegli l'«Inquilino» e il «Mese» (nella pagina dell'inquilino l'inquilino è già quello e non si sceglie): Robin propone come data il 5 del mese (oggi, se il 5 non è ancora arrivato) e come importo l'affitto più il forfait di quel mese. Per una caparra il mese non c'è: scegli l'«Inquilino» e Robin propone la data di oggi e la «Caparra attesa» dell'inquilino. Cambiali se il pagamento è diverso. La «Nota» è facoltativa.
4. Premi «Registra il pagamento».

Cosa succede dopo: il messaggio è «Pagamento registrato. Si annulla da Cronologia.» oppure «Caparra registrata. Si annulla da Cronologia.». La caparra conta come quella arrivata con un bonifico: nella tabella degli affitti, nell'elenco degli inquilini e nel prospetto. Una seconda caparra per lo stesso inquilino non si registra: Robin dice «La caparra di … è già registrata.»

**Più affitti insieme.** Nello stesso pannello premi «+ Aggiungi un pagamento»: si aggiunge una riga con lo stesso inquilino della riga sopra e il mese dopo, con data e importo proposti come sopra. Cambia quello che serve; «×» toglie una riga. Con più righe «Cosa» e «Nota» spariscono: la caparra e la nota si registrano da sole, con una riga. Nella pagina di un inquilino le righe sono tutte di quell'inquilino. Accanto al pulsante Robin mostra il totale delle righe, per esempio «€ 1.500,00 in tutto» (non c'è finché un importo non è scritto bene). Premi «Registra i N pagamenti»: Robin li registra uno dopo l'altro, come se li registrassi uno alla volta, e dice per esempio «3 pagamenti registrati. Si annulla da Cronologia.». «Annulla» nel messaggio li toglie tutti; in Cronologia c'è una riga per pagamento. Se Robin ne rifiuta uno (per esempio è già registrato, uguale in tutto), registra gli altri e il messaggio dice quale e perché, come «Anna V., novembre 2026: Questo pagamento è già registrato, uguale in tutto.»; se li rifiuta tutti il pannello resta aperto.

Più in fretta, per un affitto (lo ricorda anche la «i» accanto a «Mesi di …»): nella pagina dell'inquilino clicca un mese **Non incassato** o **Da verificare**. Sotto la casella del mese si apre «Pagamento di» con il mese, già compilato con la data del 5 e l'affitto più il forfait di quel mese; cambiali se serve e premi «Conferma il pagamento». È la stessa registrazione, con lo stesso messaggio, e si annulla da Cronologia. I mesi con «—», e quelli di cui Robin non conosce l'affitto, non si aprono; in un mese di un conguaglio chiuso il pagamento conta nel supplementare.

Per cambiare mese o togliere un pagamento, nella pagina dell'inquilino apri il mese del pagamento: si apre «Correggi un pagamento». Scrivi il «Motivo» (resta nel registro), cambia il mese ed eventualmente un «Secondo mese», e premi «Salva la correzione». Per un pagamento nato da un bonifico il pulsante è «Stacca dal movimento»: toglie tutti i pagamenti dello stesso bonifico e il bonifico torna in «Da rivedere». Più dettagli in [Inquilini e contratti](03-inquilini-e-contratti.md).

## Esempio di un giro completo

1. Importi l'estratto di Appartamento A e quello di Appartamento B (vedi [Conti ed estratti conto](04-conti-ed-estratti.md)).
2. Apri «Da rivedere · Movimenti». Robin ha già abbinato alcune bollette da solo.
3. Per ogni caparra e per il primo affitto di ogni inquilino premi «Scegli i mesi» e «Conferma la proposta».
4. Alla prossima apertura di Robin i pagamenti degli stessi inquilini si abbinano da soli.
5. Classifichi le uscite rimaste e confermi i giroconti (vedi [Uscite e giroconti](07-uscite-e-giroconti.md)).
6. Spunti il prelievo privato e premi «Escludi con motivo» con il motivo «Privato».
7. L'elenco dice «Nessun movimento da rivedere qui.»

## Voci correlate

- [Conti ed estratti conto](04-conti-ed-estratti.md)
- [Uscite e giroconti](07-uscite-e-giroconti.md)
- [Annullare e riparare](13-annullare-e-riparare.md)
