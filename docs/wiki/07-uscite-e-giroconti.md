<!-- ARGOMENTO: Bollette e banca -->

# Uscite e giroconti

Dopo la riconciliazione restano le uscite che Robin non sa classificare e i movimenti tra i conti degli appartamenti. Li trovi in «Da rivedere · Movimenti» (vedi [Riconciliazione](06-riconciliazione.md)). Il «Saldo tra conti» dice poi quanto un appartamento deve a un altro.

## Classificare un'uscita

Quando serve: una riga ha lo stato «Da classificare» e il collegamento «Classifica». Per esempio una spesa in ferramenta di 40,00 € sul conto di Appartamento A.

1. Premi «Classifica» nella riga. Sotto la riga si apre il pannello «Classifica il movimento», con data, importo e conto del movimento. La «i» accanto al titolo dice che cosa fa la classificazione.
2. Scegli il «Tipo»: «Utenze», «Tasse», «Condominio», «Mutuo» o «Altro». Robin mette in cima quello che propone. «Mutuo» è la rata del mutuo: una spesa del proprietario, che conta come «Altro» e non aspetta nessuna bolletta.
3. Scegli l'«Appartamento» di cui è la spesa. Se è l'appartamento del conto il saldo tra conti non cambia e sotto il campo non compare niente (con «È un F24» spuntato Robin dice invece dove resta l'F24); se è un altro, Robin avvisa: «Entra in «Saldo tra conti»: Appartamento A deve questo importo a Appartamento B.»
4. Se è il pagamento di un F24 spunta «È un F24» (la sua «i» ripete quanto segue). Un F24 è sempre «Tasse» e si conferma ogni volta: non si ricorda. Se paga l'IMU, confermalo per l'appartamento del conto; poi, se l'IMU dell'anno è inserita, lo assegni alla sua rata in «Scadenze e pagamenti» (vedi [Scadenze e tasse](09-tasse-e-scadenze.md)).
5. La casella «Ricorda questa controparte» è spuntata; la sua «i» lo spiega. Vuol dire che le altre uscite uguali sullo stesso conto si classificano da sole così (quelle già in elenco alla prossima apertura di Robin, e le prossime). Toglila se vale solo questa volta.
6. Premi «Classifica il movimento». Se manca una scelta, Robin non scrive niente e lo dice sotto il campo: «Scegli una voce dell’elenco.» (vale per tutti i pannelli di questa pagina). «Annulla» chiude il pannello senza scrivere.

Cosa succede dopo: il messaggio è «Movimento classificato. Si annulla da Cronologia.» (o «Movimento classificato e controparte ricordata. Si annulla da Cronologia.»). La classificazione dice solo che cos'è la spesa: non crea un costo nel conguaglio e non registra un pagamento. Se è l'addebito di una bolletta o di una rata («Utenze» o «Condominio») che Robin non ha ancora, puoi aspettare il documento: quando arriva, Robin propone di abbinarlo al posto della classificazione. Nel frattempo la riga compare in «Documento mancante».

Un'entrata di un nuovo pagante può essere un fornitore che restituisce dei soldi: la sua riga ha «Scegli i mesi» e, nel menu «⋯», «Classifica». Con «Classifica» il verso del saldo è girato («Appartamento A deve questo importo a Appartamento B» dove A è l'appartamento del conto).

Per togliere la classificazione: «Annulla» nel messaggio, oppure da Cronologia, con «⋯» e «Annulla» sulla riga «Classificate le uscite…» o su quella del movimento. L'annullo torna al movimento in «Da rivedere» e rimette com'erano le regole ricordate; se la classificazione aveva «Ricorda», con lo stesso «Annulla» tornano da classificare anche le uscite che Robin aveva classificato da solo con quella regola. Robin rifiuta se l'uscita paga una voce di «Scadenze e pagamenti», è la spesa di un recupero, o è assegnata a una tassa: prima va tolto quel collegamento. Se una di quelle uscite l'hai cambiata dopo (per esempio con «Cambia appartamento»), Robin rifiuta e lo dice: annulla prima quella modifica da Cronologia, poi riprova. Se la spesa va ripagata dagli inquilini, vedi [Condominio](08-condominio.md).

## Un'uscita verso un inquilino

Quando serve: hai restituito soldi a un inquilino (una caparra, un conguaglio, un affitto pagato in più).

1. Nella riga dell'uscita premi «Classifica» e poi, nella scelta in cima al pannello «Spesa · Pagamento a inquilino», scegli «Pagamento a inquilino». La scelta c'è solo se l'appartamento del conto ha inquilini. Si apre il pannello «Pagamento a un inquilino», con data, importo e conto del movimento; la «i» accanto al titolo dice che cosa registra.
2. Scegli l'«Inquilino».
3. Scegli «Che cosa»: «Caparra restituita», «Conguaglio restituito», «Caparra e conguaglio insieme», «Rimborso di affitto pagato in più» oppure «Altro».
4. Che effetto ha ogni scelta lo dice la «i» accanto a «Che cosa». Per un conguaglio, un rimborso o «insieme» scegli anche il «Mese». Per «insieme» scrivi «Caparra restituita» e «Conguaglio restituito»: devono fare insieme l'importo del movimento.
5. Se il rimborso supera il credito di quel mese, Robin avvisa («Attenzione: il movimento supera il credito di …») e chiede una «Nota» con il motivo.
6. Premi «Registra il pagamento». «Spesa», nella stessa scelta, torna al pannello «Classifica il movimento».

Cosa succede dopo: il messaggio è «Pagamento all’inquilino registrato. Si annulla da Cronologia.» Questo pagamento non si ricorda: lo confermi ogni volta. Se il conguaglio restituito cade in un periodo chiuso, il saldo va segnato anche in «Conguaglio» (vedi [Conguaglio ed Excel](10-conguaglio-ed-excel.md)).

Con «Caparra restituita» e con «Caparra e conguaglio insieme», se il conguaglio del periodo di uscita è chiuso, Robin segna da solo la parte di conguaglio che la caparra copre, nella stessa operazione: il messaggio dice quanto resta da segnare, e un solo «Annulla» toglie il pagamento e il saldo, finché sul conguaglio chiuso non fai altro. Se dopo hai riaperto il periodo, l'hai richiuso o hai segnato «inviato», prima annulli in Cronologia quelle operazioni, dalla più recente, e poi la restituzione. Se dopo la chiusura sono cambiati i dati del periodo (una bolletta tardiva, per esempio), l'annullo della chiusura è rifiutato finché non annulli prima quelle modifiche. Se il periodo non è ancora chiuso, il saldo si segna alla chiusura (vedi [Caparra e moduli Word](11-caparra-e-moduli.md)). Se non c'è nessun bonifico perché tieni la caparra, usa «Caparra trattenuta» nel prospetto.

Se la controparte è un conto da cui paga un inquilino, la riga dice «Attenzione: la controparte è un conto da cui paga un inquilino.» Se è una restituzione di caparra o di conguaglio, non classificarla come spesa.

## Giroconto tra due conti

Quando serve: un conto manda soldi a un altro conto del gruppo. Robin vede un movimento in uscita sull'uno e uno in entrata sull'altro, e li unisce in un giroconto, cioè un solo passaggio di denaro.

Come lo riconosce: se l'estratto riporta l'IBAN di un altro conto del gruppo, oppure se sull'altro conto c'è un movimento di importo opposto a pochi giorni di distanza e i nomi sono dei proprietari. Per questo conviene importare gli estratti di tutti i conti prima di classificare le uscite verso un proprietario.

Una riga con il testo «Giroconto da Appartamento A a Appartamento B» ha lo stato «Da confermare» e il collegamento «Conferma».

1. Premi «Conferma». Si apre il pannello «Conferma il giroconto», con data, importo e i due conti. Se Robin non ha ancora l'altro movimento lo dice («Robin non trova l’altro movimento negli estratti.»); la «i» accanto spiega quando si collega da solo.
2. Scegli lo «Scopo»: «Restituzione tra conti» (conta in «Saldo tra conti» come restituzione dal primo conto al secondo: Robin lo scrive sotto il campo), «Mutuo» o «Altro» (non toccano il saldo). La «i» accanto a «Scopo» lo ripete. Lo scopo lo dici tu: Robin non lo inventa. Se i due conti sono dello stesso appartamento, nessuno scopo tocca il saldo.
3. Se più movimenti sull'altro conto possono essere l'altra parte, scegli il «Movimento sull’altro conto». La sua «i» dice cosa fare se nessuno è quello giusto.
4. Se la riga è l'altra parte arrivata tardi di un giroconto già registrato, scegli in «Questo movimento»: «È l’altro movimento del giroconto del …» oppure «È un altro giroconto». La sua «i» spiega la differenza.
5. Per i giroconti futuri tra gli stessi due conti c'è la casella «Ricorda questi due conti», spiegata dalla sua «i»: gli altri giroconti tra loro, finché hanno un solo scopo, si registrano da soli con quello scopo.
6. Premi «Conferma il giroconto».

Cosa succede dopo: il messaggio è «Giroconto confermato. Si annulla da Cronologia.» Se tra gli stessi due conti c'è già una restituzione registrata a mano dello stesso importo, e la sua data non è a più di 5 giorni da questa, il pannello avvisa: se è lo stesso passaggio, annullala da Cronologia prima di confermare, oppure confermalo come «Altro» senza «Ricorda questi due conti», altrimenti conterebbe due volte.

Se il movimento è una falsa proposta (non è un giroconto), toglila con «Escludi con motivo», di solito «Privato».

### Cambiare lo scopo di un giroconto

Quando serve: hai confermato uno scopo sbagliato.

1. Apri «Cronologia».
2. Sulla riga più recente del giroconto confermato premi «⋯» e scegli «Cambia lo scopo…»: sotto la riga compare il menu dello scopo. Scegli lo scopo e premi «Cambia lo scopo» (Esc lo nasconde).

Cosa succede dopo: «Scopo cambiato.» e «Si annulla da qui.» Cambia solo quel giroconto. Se avevi ricordato i due conti, anche i prossimi giroconti prendono lo scopo nuovo; quelli già registrati da Robin restano con lo scopo di prima. Se il giroconto ha già l'altra parte collegata, «Annulla» è rifiutato: usa «Cambia lo scopo».

## Una restituzione che non passa da un estratto

Quando serve: un passaggio senza movimento in banca, per esempio in contanti.

1. Nel menu a sinistra apri «Saldo tra conti».
2. Premi «Registra restituzione». Il pulsante c'è solo se i conti sono di almeno due appartamenti.
3. Scegli il conto «Dal conto» (di chi restituisce) e «Al conto» (quello che aveva pagato). Se scegli due conti dello stesso appartamento Robin dice «I due conti sono dello stesso appartamento: nessun saldo cambierebbe.»
4. Scrivi l'«Importo» e la «Data».
5. Premi «Registra restituzione».

Cosa succede dopo: il messaggio è «Restituzione registrata. Si annulla da Cronologia.» e il saldo si riduce subito. Un giroconto letto da un estratto si conferma in «Da rivedere»: registrato anche qui conterebbe due volte.

**Esempio.** `user1` dà 50,00 € in contanti: «Dal conto» di Appartamento A, «Al conto» di Appartamento B, «Importo» 50,00, «Data» 01/08/2026.

### Se la restituzione l'avevi scritta a mano e poi arriva l'estratto

Quando serve: hai registrato a mano una restituzione di 300,00 € da Appartamento B ad Appartamento A (per esempio il 3 marzo) e poi l'estratto porta il bonifico vero.

Non devi fare niente. Alla prossima apertura Robin collega da solo il bonifico alla tua restituzione, se è tra gli stessi conti, nello stesso verso, dello stesso importo e a non più di 5 giorni dalla data che hai scritto (un bonifico del 5 marzo si collega, uno del 20 marzo no). Il denaro conta una volta sola. La restituzione tiene la sua data e il suo scopo: se avevi scelto «Restituzione tra conti» e per quella coppia era ricordato «Mutuo», vale quello che hai scritto tu. Se l'estratto ha più bonifici possibili, Robin non sceglie: resta la proposta di giroconto, con l'avviso.

Se prima del collegamento c'erano già una tua restituzione e un giroconto che Robin aveva registrato da solo per lo stesso bonifico (il saldo contava 600,00 € invece di 300,00 €), alla prossima apertura Robin li unisce: il giroconto doppio sparisce e il saldo torna a 300,00 €. Un giroconto che hai confermato tu non si tocca.

Per scollegare: in «Cronologia» premi «⋯» sulla riga «Riconciliati i giroconti…» e scegli «Annulla». La restituzione torna a mano, senza i movimenti, e quelli tornano in «Da rivedere». Per togliere del tutto la restituzione, annulla allo stesso modo la sua riga.

## Saldo tra conti

Quando serve: vuoi sapere quanto un appartamento deve a un altro, dopo le spese comuni e i giroconti.

1. Nel menu a sinistra apri «Saldo tra conti».
2. Ogni scheda è una coppia di appartamenti. Il titolo dice chi deve a chi, per esempio «Appartamento B deve a Appartamento A», con l'importo. Sotto, le voci che lo compongono: ogni riga ha la data, che cos'è e l'importo. Sulle bollette c'è il pulsante «Documento».
3. L'elenco parte dall'ultimo **pareggio**, cioè l'ultimo giorno in cui il saldo è tornato esattamente a 0,00 (letto a fine giornata). Sopra le voci la scheda scrive «Voci dal pareggio del …»: le voci più vecchie non sono più elencate, ma il saldo le conta già. Se il saldo non è mai tornato a zero, le voci sono tutte.
4. A saldo zero la scheda dice l'ultimo giroconto o l'ultima restituzione, e non elenca le voci.

Se qualcosa non è ancora chiaro, in alto c'è la frase «N voci ancora da chiarire: il saldo può cambiare.» Vuol dire per esempio un F24 non ancora diviso tra gli appartamenti, oppure un F24 che un appartamento ha pagato per sé ma che potrebbe pagare anche l'IMU di un altro (vedi [Scadenze e tasse](09-tasse-e-scadenze.md)). Con un solo appartamento la pagina dice «Servono almeno due appartamenti per avere un saldo tra conti.»

Il saldo conta le spese abbinate o riconosciute negli estratti, i giroconti registrati come restituzione e le restituzioni registrate a mano.

## Voci correlate

- [Riconciliazione](06-riconciliazione.md)
- [Conguaglio ed Excel](10-conguaglio-ed-excel.md)
- [Annullare e riparare](13-annullare-e-riparare.md)
