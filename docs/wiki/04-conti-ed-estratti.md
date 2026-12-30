<!-- ARGOMENTO: Bollette e banca -->

# Conti ed estratti conto

Ogni appartamento ha il suo conto in banca. Robin legge l'estratto conto che scarichi dalla banca e ne ricava incassi e addebiti, che poi trovi in «Da rivedere · Movimenti».

## Importare un estratto conto

Quando serve: all'inizio e poi ogni volta che vuoi che Robin veda i movimenti nuovi di un conto.

1. Scarica dal sito della banca la «Lista operazioni» in formato XLSX. Robin non legge altri formati di file.
2. Nel menu a sinistra apri «Da rivedere» e poi la scheda «Movimenti».
3. Premi «Importa estratto conto». Si apre un pannello con lo stesso titolo.
4. Premi «Scegli il file…» e scegli il file XLSX. Sotto il pulsante compare il nome del file. Il periodo e il conto si leggono dal file: non li scrivi tu.
5. Premi «Importa».

Cosa succede dopo: un messaggio dice quanti movimenti sono nuovi, quanti c'erano già e quante righe sono state messe da parte, per esempio «Estratto importato: 12 movimenti nuovi, 3 già importati.» I movimenti nuovi compaiono nell'elenco di «Da rivedere · Movimenti». Robin ne abbina da solo una parte, e il resto lo confermi tu (vedi [Riconciliazione](06-riconciliazione.md)). Una copia del file va nella cartella `Riservato_proprietari`, in una sottocartella con il nome dell'appartamento (senza spazi, per esempio `Appartamento-A`) e poi una con l'annualità, così:

```text
Riservato_proprietari/
  Estratti_conto/
    Appartamento-A/
      2025-26/
        2026-09-30_Estratto_NomeBanca_2026-09.xlsx
```

Un movimento già importato da un estratto precedente non si registra due volte. Se importi due volte lo stesso file, Robin dice «Questo estratto era già stato importato.»

Il pulsante «Importa estratto conto» c'è solo nell'app, non nella versione di prova nel browser.

## Il conto nasce col primo estratto

Quando serve: la prima volta che importi l'estratto di un conto che Robin non conosce, anche in un gruppo che non ha ancora nessuna banca.

Robin riconosce il conto dal numero scritto nel file. Se non lo conosce, il pannello mostra due campi in più e il messaggio «Robin non conosce ancora il conto di questo estratto: scegli l’appartamento e scrivi il suo IBAN.»

1. Scegli l'«Appartamento» a cui appartiene il conto.
2. Scrivi l'«IBAN del conto». L'IBAN ha questa forma: `GB82 WEST 1234 5698 7654 32` (esempio).
3. Premi di nuovo «Importa».

Cosa succede dopo: Robin crea il conto, salva il formato della banca e importa l'estratto in una sola operazione. Lo IBAN lo chiede una volta sola: dalla prossima volta Robin riconosce il conto da solo. Se l'appartamento aveva già un conto senza IBAN, Robin gli aggiunge l'IBAN e non ne crea un secondo.

Se hai appena creato un appartamento, il suo conto si collega proprio qui, con il primo estratto: vedi [Appartamenti e utenze](02-appartamenti-e-utenze.md).

## Quando l'importazione si rifiuta

Robin non importa e lo dice in una frase. I casi più comuni:

- «Il file non è una «Lista operazioni» della banca che Robin sa leggere.» Hai scelto un altro tipo di file: scarica di nuovo la «Lista operazioni».
- «L’estratto non dice il suo conto: Robin non può importarlo.» e «Il numero di conto nell’estratto è nascosto: scarica di nuovo l’estratto con il conto in chiaro.»
- «L’IBAN non è quello del conto scritto nell’estratto: controllalo.»
- «L’estratto non dice il suo periodo: Robin non può importarlo.»
- «Una riga è fuori dal periodo scritto nell’estratto: il file sembra modificato.» Non modificare il file scaricato.
- «L’IBAN non è valido: controllalo.» e «Questo IBAN è già di un altro conto, e non è quello dell’estratto: controllalo.»
- «La cartella va controllata: per ora non si può scrivere.» Vedi [Annullare e riparare](13-annullare-e-riparare.md).

## Leggere i nomi dei movimenti già importati

Quando serve: hai importato estratti con una versione più vecchia di Robin e i movimenti non hanno il nome di chi ha pagato o ricevuto.

In cima a «Da rivedere · Movimenti» compare la frase «Un movimento importato prima non ha il nome di chi ha pagato o ricevuto: Robin può leggerlo dalla descrizione.» (con il numero, se sono più d'uno). Premi «Leggi i nomi».

Cosa succede dopo: Robin scrive il nome nei movimenti e lo dice con un messaggio con «Annulla». I movimenti che stanno in un periodo di conguaglio chiuso restano senza nome. Se non vedi la frase, non c'è niente da leggere.

## Righe messe da parte

Una riga che sembra un doppione di un movimento che Robin ha già (stesso conto, stesso giorno e stesso importo, scritta con altre parole), o che la banca segna ancora come prenotata (non contabilizzata), non viene registrata da sola. Il messaggio dell'importazione le conta come «righe messe da parte» e aggiunge «Le righe messe da parte sembrano doppioni o sono ancora prenotate: decidi in «Da rivedere · Movimenti» se tenerle o escluderle.»

Quando serve: hai importato due estratti che si sovrappongono e il messaggio conta delle righe messe da parte.

1. Apri «Da rivedere» e poi la scheda «Movimenti». In cima c'è l'elenco «Righe messe da parte»; il numero accanto alla parola «Movimenti» conta anche queste righe, come quelli di «Da rivedere» nella Home e nel menu a sinistra.
2. Ogni riga ha la data, le parole della banca, il conto e l'importo. Sotto, dopo «Già in Robin, stesso giorno e importo:», ci sono le parole del movimento che Robin ha già: confrontale. Se quel movimento è stato escluso, lo dice tra parentesi. Una riga ancora prenotata dice invece «Riga ancora prenotata dalla banca.»
3. Se è un altro movimento (per esempio due addebiti diversi dello stesso importo nello stesso giorno), premi «Tieni»: Robin lo registra. Se è lo stesso movimento, premi «Escludi»: la riga non viene registrata.

Cosa succede dopo: il messaggio dice «Riga tenuta: il movimento è stato registrato.» oppure «Riga esclusa.», e la riga lascia l'elenco. In «Cronologia» la scelta è la riga «Movimento dell’estratto tenuto» o «Movimento dell’estratto escluso», e non ha un suo «Annulla», come dice la riga sotto il titolo dell'elenco. Una riga ancora prenotata lascia l'elenco da sola quando un estratto successivo la riporta contabilizzata con le stesse parole.

Se hai sbagliato (lo dice anche la «i» accanto al titolo dell'elenco):

- hai premuto «Tieni», ma era lo stesso movimento: nell'elenco dei movimenti, più sotto, spunta il movimento che la riga ha scritto, scegli il «Motivo» «Doppione» e premi «Escludi con motivo» (vedi [Riconciliazione](06-riconciliazione.md)); se il movimento è già abbinato o classificato non è più in quell'elenco: prima annulla quella conferma da Cronologia;
- hai premuto «Escludi», ma era un altro movimento: annulla l'importazione dell'estratto da «Cronologia» (vedi sotto) e importalo di nuovo. Se dei suoi movimenti sono già confermati, prima vanno annullate quelle conferme. Anche un estratto successivo con la stessa riga la riporta nell'elenco.

**Esempio.** Il primo estratto ha un addebito di 50,00 € del 10 ottobre. Il secondo, che copre gli stessi giorni, lo riporta con altre parole e ha anche un altro addebito di 50,00 € dello stesso giorno, di un altro fornitore. Robin mette da parte tutte e due le righe. Sulla prima premi «Escludi», perché è lo stesso addebito; sulla seconda premi «Tieni», perché è un addebito vero.

## Annullare un'importazione

Quando serve: hai importato il file sbagliato.

1. Apri «Cronologia» nel menu a sinistra.
2. Trova la riga «Importato un estratto conto: …»: premi «⋯» a destra della riga e scegli «Annulla». Puoi premere «Annulla» anche nel messaggio che compare subito dopo l'importazione, entro pochi secondi.

Cosa succede dopo: i movimenti dell'estratto non ci sono più, e il messaggio dice «Annullato: l’estratto e i suoi movimenti non ci sono più.» La copia del file in `Riservato_proprietari` resta: toglila tu se non serve. Robin rifiuta se qualche movimento dell'estratto è già stato confermato (prima annulla quelle conferme, dalla più recente) o se un altro estratto ha gli stessi movimenti. Altri modi di annullare sono in [Annullare e riparare](13-annullare-e-riparare.md).

## Esempio

`user1` scarica la «Lista operazioni» di Appartamento A da ottobre 2025 a settembre 2026. In «Da rivedere · Movimenti» preme «Importa estratto conto», sceglie il file e preme «Importa». Robin non conosce il conto: `user1` sceglie «Appartamento A», scrive l'IBAN e preme di nuovo «Importa». Poi passa alla [riconciliazione](06-riconciliazione.md).

## Voci correlate

- [Bollette](05-bollette.md)
- [Riconciliazione](06-riconciliazione.md)
- [Annullare e riparare](13-annullare-e-riparare.md)
