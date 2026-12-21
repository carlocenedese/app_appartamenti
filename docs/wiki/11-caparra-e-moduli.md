<!-- ARGOMENTO: Conguaglio e documenti -->

# Caparra e moduli Word

Qui trovi il prospetto di restituzione della caparra quando un inquilino esce, e i moduli (promessa, subentro, disdetta, contratto…) che Robin prepara dai tuoi modelli Word.

## La caparra ricevuta

La caparra di un inquilino si registra in due modi: confermando il bonifico in «Da rivedere», oppure, se non passa dal conto, con «Registra un pagamento» e «Cosa: Caparra» (vedi [Riconciliazione](06-riconciliazione.md)). Una sola per inquilino. Nella colonna **Caparra** di «Affitti e pagamenti» e dell'elenco degli inquilini la caparra versata ha il segno verde vuoto (**Caparra versata**); diventa verde pieno (**Caparra versata, documenti a posto**) quando nella cartella dell'inquilino ci sono il modulo caparra e la sua copia firmata (o «Firmato ricevuto»). Se la cartella non c'è o non si legge, resta il segno vuoto.

## Il prospetto della caparra

Quando serve: un inquilino esce e vuoi sapere quanto restituirgli o quanto chiedergli.

1. Apri «Appartamenti», scegli l'appartamento, poi «Inquilini» e la pagina dell'inquilino che esce.
2. Se l'uscita è nota, in alto c'è il riquadro «All'uscita, il 30/09/2026», che dice se il saldo è da ricevere o da bonificare; la cifra è nel prospetto. Premi «Vedi il prospetto».
3. Nella scheda «Pagamenti» leggi «Prospetto della caparra», riga per riga, con il «Saldo, da bonificare» o «Saldo, da ricevere» in fondo.
4. Per togliere dalla somma una spesa che non è nei dati (per esempio una pulizia finale) premi «Aggiungi una trattenuta». Scrivi la «Voce» e l'«Importo» e premi «Aggiungi».
5. Con il cestino «Togli le trattenute aggiunte» (al passaggio del mouse dice «Togli») torni al calcolo di partenza.

Esempio: caparra versata 300,00 €, «Pulizia finale» 60,00 €: il prospetto ricalcola il saldo. Una trattenuta aggiunta non viene salvata: serve solo a questo prospetto.

Cosa succede dopo: il prospetto non scrive niente nei dati. Il messaggio dice «Prospetto aggiornato.». Gli interessi contano solo i mesi con un contratto in corso e l'affitto pagato: un mese che gli estratti conto mostrano non pagato resta fuori, i mesi senza estratti contano. Gli interessi usano il tasso legale dell'anno: se manca, il prospetto lo dice e il collegamento «Scrivilo in Impostazioni» ti porta a scriverlo (vedi [Home, Cerca, Storico e Impostazioni](15-home-ricerca-storico.md)).

La restituzione vera, il bonifico, si registra come uscita verso l'inquilino (vedi [Uscite e giroconti](07-uscite-e-giroconti.md)).

## La restituzione segna il conguaglio

Quando serve: hai registrato la restituzione della caparra e il conguaglio di chi esce è già chiuso.

Robin segna da solo il conguaglio per la parte che la caparra copre, nella stessa operazione della restituzione: un solo «Annulla» toglie tutte e due. La caparra e gli interessi legali pagano prima il conguaglio (e il suo supplementare), poi le trattenute. I soldi che hai già bonificato davvero si tolgono dalla caparra.

Esempio: caparra 500,00 €, interessi 2,00 €, conguaglio 550,00 €, una trattenuta di 30,00 €, nessun bonifico. Sono coperti 502,00 € del conguaglio; restano 48,00 € di conguaglio e 30,00 € di trattenute.

Cosa succede dopo: se la caparra copre tutto, il messaggio dice «Conguaglio 2025-26 segnato saldato con la caparra.». Se copre solo una parte, dice «Conguaglio 2025-26 segnato in parte con la caparra: restano € 48,00 da segnare in «Conguaglio».», e la differenza resta da versare. I pagamenti di conguaglio già arrivati continuano a contare.

Se chi esce ha un credito, Robin segna fino a quanto hai bonificato davvero. Quello che resta, per esempio una trattenuta che hai scritto solo nel prospetto, lo segni tu con «Segna un saldo»: dopo la restituzione l'inquilino torna nell'elenco con quello che resta.

Se il periodo di uscita non è ancora chiuso, il messaggio dice «Il saldo del conguaglio si segna da solo quando chiudi il periodo.»: il saldo si scrive alla chiusura, e il messaggio della chiusura aggiunge «Il saldo di … è segnato con la caparra.». Dopo una chiusura così, per annullare la restituzione si annullano prima, in Cronologia, la chiusura e quello che è venuto dopo, dalla più recente: la chiusura toglie anche il saldo segnato con la caparra. Se dopo la chiusura sono cambiati i dati del periodo, l'annullo della chiusura è rifiutato finché non annulli prima quelle modifiche (con la caparra «Riapri il conguaglio» non libera la restituzione). Finché non lo fai, Robin dice «La caparra ha già segnato il conguaglio alla chiusura: annulla prima in Cronologia la chiusura e quello che è venuto dopo, poi la restituzione.»

Un solo «Annulla» vale finché sul conguaglio chiuso non fai altro. Se dopo la restituzione hai premuto «Riapri il conguaglio», hai chiuso di nuovo, segnato «inviato» o controllato il forfait o l'affitto di quel periodo, la restituzione non si annulla subito da Cronologia (Robin dice che altri dati dipendono da quel pagamento): prima annulli, sempre in Cronologia, quelle operazioni, dalla più recente, e poi la restituzione.

Se il periodo di uscita è stato riaperto quando registri la restituzione, il messaggio non dice nulla del saldo: si scrive da solo alla chiusura successiva, come sopra.

## Caparra trattenuta

Quando serve: tieni tutta la caparra e non c'è nessun bonifico da fare.

1. Nel prospetto premi «Caparra trattenuta». Il pulsante c'è solo quando il saldo è zero o da ricevere (non quando devi restituire soldi all'inquilino).
2. Controlla la «Data» (oggi, non dopo oggi).
3. Premi «Registra».

Cosa succede dopo: il messaggio dice «Caparra registrata come restituita a € 0,00.», con il conguaglio segnato per la parte che la caparra copre, come sopra. Si annulla da «Cronologia», e un solo «Annulla» toglie la restituzione e il saldo segnato. Nella pagina degli Inquilini la caparra ha il segno «—» («Caparra trattenuta»).

Il prospetto non si può calcolare in alcuni casi, e Robin dice perché:

- nessuna caparra versata e confermata;
- l'uscita non è ancora nota: manca l'ultimo mese di presenza;
- manca il tasso legale di un anno della presenza;
- un periodo dell'inquilino è riaperto: il prospetto si calcola quando è di nuovo chiuso;
- la caparra è già stata restituita, o restituita in parte (in questo caso Robin non calcola quello che resta);
- ci sono più presenze separate nello stesso appartamento: Robin non sa di quale è la caparra.

Se il prospetto è calcolato ma ci sono mesi senza bolletta nel conto, dice «Conguaglio provvisorio»: la bolletta che arriva dopo si chiede a parte. Una spesa da recuperare non ancora pagata non è nel saldo, e le voci «Da verificare, non nel saldo» sono elencate a parte.

<!-- IMMAGINE: 11-caparra/01-prospetto.png | Il prospetto di restituzione della caparra -->

## I dati personali dell'inquilino

Codice fiscale, luogo e data di nascita, residenza e documento servono ai moduli. Si vedono nella scheda «Dati» della pagina dell'inquilino e si cambiano con «Modifica» (vedi [Inquilini e contratti](03-inquilini-e-contratti.md)). Restano nella parte riservata ai proprietari: non finiscono negli Excel né nei messaggi.

## Moduli da modello Word

Quando serve: devi preparare un documento per un inquilino partendo dal vostro file Word.

I moduli sono:

| Modulo                                     | Quando si usa                                                    |
| ------------------------------------------ | ---------------------------------------------------------------- |
| Cauzione e impegno (promessa di contratto) | Un nuovo inquilino ferma la camera, prima della firma            |
| Subentro e cauzione                        | Un nuovo inquilino prende il posto di chi esce                   |
| Cauzione o conferma                        | Un nuovo inquilino versa la caparra, o in un rinnovo la conferma |
| Impegno canone                             | Rinnovo: canone massimo della camera per l'anno dopo             |
| Comunicazione aumento prezzi               | Rinnovo con canoni nuovi                                         |
| Conferma disdetta                          | Un inquilino esce prima della scadenza                           |
| Restituzione cauzione e consegna chiavi    | Uscita di un inquilino                                           |
| Contratto di locazione per studenti        | Nuovo contratto o proroga                                        |

### Mettere i modelli nella cartella Modelli

Robin cerca i modelli solo nella cartella `Modelli` del gruppo. Ogni modello è un file Word (`.docx`) scritto da voi, con i campi tra doppie graffe, come `{{inquilino}}`: Robin li sostituisce con i dati. Il testo del modello non cambia.

1. Apri la scheda «Moduli» dell'appartamento.
2. In alto, accanto alla riga «I modelli Word si cercano solo nella cartella Modelli.», premi «Importa modelli» e scegli i file Word da copiare nella cartella `Modelli`.

Il pulsante «Importa modelli» c'è solo nell'app. Un modello vuoto di prova da cui partire oggi non ha una schermata: chiedi a chi gestisce Robin.

### Preparare un modulo

1. Apri «Appartamenti», scegli l'appartamento e premi «Moduli».
2. Nella riga del modulo premi «Prepara». Ogni riga dice anche l'«Ultimo» modulo fatto, con data e inquilino.
3. Scegli l'«Inquilino» (con il periodo di presenza) e il «Modello Word». Robin ricorda per questo appartamento l'ultimo modello usato.
4. Premi «Continua». Robin legge il modello e dice quanti dati mancano: «Modello letto: non manca niente.», «Modello letto: un dato da scrivere.» o «Modello letto: 3 dati da scrivere.»
5. Nel secondo passo l'elenco «Dalle schede» dice cosa Robin ha già. Scrivi i dati che mancano, come la decorrenza o la durata, per questo documento soltanto; scrivi «—» se un dato non c'è.
6. Se il modello stampa l'acconto spese del contratto, puoi scrivere un «Acconto spese diverso dal contratto» e una «Nota sull’acconto».
7. Premi «Crea il modulo».

Esempio: per una promessa servono tra l'altro la decorrenza (2025-10-01), la durata del contratto in mesi (12) e la data entro cui firmare.

Cosa succede dopo: il messaggio dice «Modulo salvato in …». Il file va nella cartella dell'inquilino, `Contratti/<annualità>/Inquilini/<nome>`; il contratto in `Contratti/<annualità>/Contratto`. Robin fa solo il file Word: il PDF lo fai da lì.

Se un modulo di oggi c'è già, Robin non lo sostituisce: spostalo o rinominalo per farne uno nuovo. Se il modello ha un segnaposto scritto male o non chiuso con `}}`, Robin lo dice e non crea il file.

Dalla pagina di un inquilino, nella scheda «Documenti», il pulsante «Prepara il modulo caparra» ti porta alla scheda «Moduli» con il modulo «Cauzione o conferma» (o «Subentro e cauzione», per chi subentra) già aperto per quell'inquilino.

<!-- IMMAGINE: 11-moduli/01-modello-word.png | Il modello Word con i segnaposto tra doppie graffe -->

## Voci correlate

- [Inquilini e contratti](03-inquilini-e-contratti.md)
- [Conguaglio ed Excel](10-conguaglio-ed-excel.md)
- [Uscite e giroconti](07-uscite-e-giroconti.md)
