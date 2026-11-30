# Revisione dei flussi del prototipo (26 novembre 2026)

Questa è una revisione da esperto del prototipo Figma («Robin · stile master», pagina Schermate · Banca Indaco chiaro), non un test con utenti veri. Ho percorso i quattro flussi del prototipo schermata per schermata e ho letto tutti i testi, pulsanti e stati delle 41 schermate. Per ogni passo mi sono chiesto tre cose:

- **Gerarchia:** dove va l'occhio per primo, ed è quello che serve in quel momento?
- **Comprensione:** il prossimo clic si capisce senza leggere la nota in fondo?
- **Coerenza:** parole e numeri tornano con la schermata di prima?

**Aggiornamento, stesso giorno:** le correzioni senza regole di calcolo sono applicate in Figma. L'elenco di cosa è cambiato e cosa resta è nel README delle schermate, sezione «Correzioni dopo la revisione dei flussi». Le cinque domande per user1 hanno avuto risposta lo stesso giorno e sono applicate (stessa sezione).

Gravità:

- **Alta:** può portare a un'azione sbagliata, come un sollecito a chi ha pagato o un rimborso doppio.
- **Media:** rallenta o fa dubitare.
- **Bassa:** rifinitura.

Ogni punto ha anche un'etichetta:

- **[Design]:** va cambiato nelle schermate.
- **[Prototipo]:** limite del prototipo, non dell'app.
- **[Dati di prova]:** errore nei dati inventati.
- **[Decide user1]:** tocca una regola di calcolo o di contenuto, quindi non la decido io.

## In breve

| Flusso                        | Si capisce da soli? | Problema principale                                                                       |
| ----------------------------- | ------------------- | ----------------------------------------------------------------------------------------- |
| 1 · Primo avvio               | Sì                  | Tre modi diversi di indicare i passi                                                      |
| 2 · Una mattina dalla Home    | In parte            | Robin spinge a sollecitare Giulia mentre un suo bonifico aspetta in Da rivedere           |
| 3 · Conguaglio                | In parte            | «Ancora da saldare» è un netto che nessuno paga; i € 54,60 di Anna compaiono in due posti |
| 4 · Girare in un appartamento | In parte            | Cambiando scheda cambia da solo il periodo nel titolo e nella barra in alto               |

Le schermate singole sono chiare: titoli parlanti, un solo pulsante primario, note «L'invio lo fai tu», Annulla dopo ogni conferma. I problemi stanno soprattutto **tra** le schermate:

- lo stesso fatto ha nomi e stati diversi;
- cifre ripetute;
- il pulsante primario a volte è l'azione rara invece di quella che lo stato richiede.

## Flusso 1 · Primo avvio

**Benvenuto 1–5.** Si capisce bene: un titolo, una frase, Avanti, Indietro e Salta, i puntini. La carta 5 spiega le due scelte con una riga sotto ciascun pulsante. Funziona.

**01a, 01b, 01c, 01d**

- **Media [Design]: i passi si indicano in tre modi diversi.**
  - Benvenuto: puntini.
  - 01a e 20: «Passo 1 di 5 · …» in alto.
  - 01b e 01c: «Passo 1 di 2».
  - 14: barra con numeri, più «Passo 3 di 6» in fondo.
  - Anche i titoli cambiano: 28 pt su 01a, 18 pt su 01b–01d.

  Proposta: un solo componente «passi» (numeri e nomi) per tutte le procedure a più passi, con titolo della stessa misura.

- **Media [Design]: 01b non dice se si può andare avanti.** Nella stessa schermata ci sono «Trovato il gruppo» (verde) e «Alcuni file sono solo online · Riprova» (avviso), e il pulsante Avanti sembra disattivato. Bisogna dire in chiaro se l'avviso blocca («Per continuare rendi i file disponibili») oppure no («Puoi continuare; i file mancanti arrivano dopo»), e mostrare Avanti di conseguenza.
- **Bassa [Prototipo]:** su 01d i link «Apri Da rivedere» e «Apri» non sono collegati; porta solo «Vai alla Home».

## Flusso 2 · Una mattina dalla Home

**Home (02)**

- **Alta [Design]: il sollecito a Giulia arriva prima del controllo.** La Home mostra «Affitto di novembre non ricevuto · Giulia R.» in rosso con «Prepara sollecito». Intanto in Da rivedere c'è un bonifico di € 960,00 del 05/11, cioè del giorno di scadenza, che Robin stesso propone come due mesi di Giulia. Il legame compare solo in due posti:
  - nel pannello del sollecito (P3a, «Prima controlla»);
  - in una nota grigia in fondo alla 06, sotto la piega a 900 px.

  Sulla 06 il pulsante primario è proprio «Prepara sollecito». Proposta:
  - finché c'è un movimento candidato, la riga dice «Forse pagato: bonifico da confermare», con azione «Controlla il bonifico» (porta alla 04);
  - «In ritardo» e «Prepara sollecito» compaiono solo quando non c'è nessun candidato;
  - sulla 06 lo stesso: l'avviso del bonifico va in cima, sopra la tabella.

- **Media [Design]: due contatori che non si incontrano.** In testa «Cinque cose da rivedere» e «Rivedi (5)»; sotto, «Cose da fare» ha 4 righe e solo una è una delle 5. Chi conta non trova le altre quattro. Proposta: in Cose da fare una riga sola «5 voci da rivedere: 3 bollette, 2 movimenti» con «Rivedi», e in testa una frase che conta le cose da fare, non le voci da rivedere.
- **Media [Design]: la cosa più grande della Home è il saldo, non il da fare.**
  - Il saldo è € 2.038,05 a 52 pt, con il grafico accanto.
  - «Cose da fare» parte a 650 px, sotto le tre card.
  - La domanda del mattino è «che cosa devo fare?».

  Proposta: saluto, Cose da fare, poi saldo e appartamenti, sempre in colonna come piace a te.

- **Media [Design]: cifre ripetute.** Il saldo di ogni appartamento compare due volte: nella riga sotto il totale e nella card, con l'etichetta «Saldo di cassa» quattro volte. Va contro la regola «niente cifre ripetute». Proposta: tenere i saldi solo nelle card, oppure solo nella riga e togliere il saldo dalle card.
- **Media [Design]:** la card di Vicolo del Pozzo 7 mostra un solo stato («Affitto in ritardo»), ma è in ritardo anche la registrazione. Proposta: «2 cose in ritardo», oppure gli stati in elenco.
- **Alta [Decide user1]: due conti diversi degli stessi saldi.** La Home dice «2 inquilini su 5 da saldare»; la 08 dice «Saldato: 2 su 5», con 3 righe ancora aperte. Uno dei due va corretto: io penso «3 su 5 da saldare».
- **Bassa [Design]:** azioni delle righe: Rivedi, Prepara sollecito, Apri, Apri. «Apri» non dice dove porta. Proposta: «Apri la scadenza», «Apri il conguaglio».

**Da rivedere · Documenti (03).** È la schermata più riuscita: il PDF a sinistra, «Da controllare» sopra «Letti con sicurezza», la frase «Dopo la conferma: rinominata, spostata…» accanto a Confermo.

- **Media [Design]: il numero di fattura sembra un errore che blocca.** È in rosso, con bordo rosso e «Mancante», ma il testo sotto dice che si può lasciare vuoto. Proposta: grigio con «facoltativo», oppure il giallo «Da controllare».
- **Media [Design]: non si capisce se Confermo accetta i dubbi aperti.** Resta attivo mentre la Scadenza è «Da controllare» (2O/12/2026) e c'è l'avviso «+38%». Accetta così com'è? Proposta: Confermo disattivato con il motivo («Correggi la scadenza»), oppure una riga che dice cosa succede ai campi gialli.
- **Bassa [Design]:** «Confermo» è l'unico pulsante in prima persona; altrove si scrive «Conferma la proposta», «Segna saldato», «Salva la correzione». Proposta: «Conferma la bolletta».

**Da rivedere · Movimenti (04).** È chiara: «Effetto della conferma» spiega cosa cambia prima di cliccare.

- **Bassa [Dati di prova]:** il bonifico dice «affitto camera 3», ma Giulia è in camera 1 (06, P3a). Se è voluto, cioè un pagante che sbaglia la camera, va bene; altrimenti va corretto.

**Dopo Confermo (P2) e sollecito (P3a, P3b).** L'avviso in basso con Annulla, il contatore che scende a 4 e «L'invio lo fai tu» funzionano. Il pannello sollecito ha «Chiudi», gli altri «Annulla»: va bene, perché non cambia dati.

- **[Prototipo]:** le altre schermate mostrano ancora 5 voci, e i pannelli non hanno lo sfondo scurito.

## Flusso 3 · Conguaglio: segnare un saldo

**Conguaglio (08)**

- **Alta [Decide user1]: «Ancora da saldare € 26,15» è un netto che nessuno paga.** Somma € 80,75 da ricevere (Marco, Sofia) e − € 54,60 da restituire (Anna). La riga sotto lo spiega, ma il numero grande inganna. Dopo il saldo di Marco (P4b) diventa − € 32,45. Proposta: due riquadri, «Da ricevere € 80,75 (2 inquilini)» e «Da restituire € 54,60 (Anna)».
- **Alta [Decide user1]: gli stessi € 54,60 di Anna compaiono in due posti.**
  - La 08 e il messaggio agli inquilini dicono «da restituire ad Anna: € 54,60».
  - Il subentro (14) e la scheda di Anna (10) mettono gli stessi € 54,60 «non ancora rimborsati» dentro i € 325,45 da bonificare con la caparra.
  - Nessuna delle due schermate cita l'altra, quindi c'è il rischio di pagare due volte.

  Proposta: sulla riga di Anna nella 08, «si restituisce con la caparra (subentro in corso)», e lo stesso nel messaggio.

- **Media [Design]: cifre e date ripetute.**
  - Le date due volte, nel sottotitolo («Chiusa il… inviata il…») e nella barra («Chiuso il… Inviato il…»), con genere diverso.
  - «Differenza € 133,00» uguale al Totale Dovuto.
  - «Ancora da saldare» uguale al Totale Residuo.

  Proposta: la barra a tre stati basta, si toglie il sottotitolo. Riquadri e totali non devono dire la stessa cosa.

- **Media [Design]: la colonna Stato è fatta solo di icone** (rombo rosso, mezzo cerchio, spunta, freccia), con il significato nascosto dietro ⓘ. Altrove gli stati hanno parola e icona (vedi la sezione Coerenza).

**Segna un saldo (P4a, P4b).** È chiaro: campo precompilato con il residuo, la riga «Se è meno del residuo…», Annulla nell'avviso.

- **Bassa [Dati di prova]:** la data del saldo è 25/11/2026, mentre l'«oggi» dell'app è martedì 24 novembre.

**Scheda di Anna (10) e correzione del mese (P5)**

- **Media [Design]: nella stessa casella possono esserci due date diverse.** Nei mesi pagati la data è quella del bonifico (05/10, 04/11); a dicembre la stessa casella mostra 05/12, che è la scadenza, con un cerchio vuoto. Proposta: per i mesi non ancora pagati «scade 05/12», oppure niente data.
- **Bassa [Design]:** «Clicca un mese per vedere il bonifico» è in fondo alla pagina, circa 400 px sotto i mesi. Le caselle sembrano già cliccabili; la frase va sotto la griglia o diventa un suggerimento al passaggio del mouse.
- **Bassa [Design]:** nelle schede i contatori sono scritti in due modi: «Documenti 4/5» e «Note 3».

## Flusso 4 · Girare in un appartamento

**Appartamenti (05, 05b)**

- **Media [Design]: la nota rimanda a «Regole», ma la scheda non esiste.** La nota in fondo dice «apri l'appartamento e poi «Regole»», ma le schede sono Affitti e pagamenti, Bollette, Conguaglio, Inquilini, Condominio, Moduli, Excel, Storico. Proposta: aggiungere «Regole», oppure dire dove sono.
- **Bassa [Design]: le card e la tabella non si allineano.**
  - Le card hanno righe in ordine diverso: Corte degli Olmi 2 è più bassa e «Apri» sta più in alto.
  - Il periodo si scrive in due modi: «2026-27 · ottobre – settembre» nelle card, «Annualità 2026-27 / 1 ottobre – 30 settembre» nella tabella.
  - Lo stato ha due grafie: chip con maiuscola nelle card, testo minuscolo nella tabella.

**Le schede dell'appartamento (06–13)**

- **Alta [Design]: cambiando scheda cambia da solo il periodo.**

  | Scheda                                   | Titolo              | Barra in alto     |
  | ---------------------------------------- | ------------------- | ----------------- |
  | Affitti e pagamenti, Bollette, Inquilini | «Annualità 2026-27» | 2026-27           |
  | Conguaglio, Excel                        | «Annualità 2025-26» | 2025-26           |
  | Condominio                               | «Esercizio 2026-27» | Esercizio 2026-27 |
  | Storico                                  | «Storico»           | Tutte             |

  Chi clicca una scheda vede cambiare un filtro che crede generale. Proposta: il titolo resta «Via dei Tigli 4»; il periodo diventa un piccolo selettore dentro la scheda, accanto al suo titolo; la barra in alto tiene solo appartamento e ricerca.

- **Media [Design]: il pulsante primario spesso non è l'azione che lo stato chiede.**

  | Schermata    | Primario oggi                                                         | Proposta                                                                                  |
  | ------------ | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
  | 07 Bollette  | «Aggiungi bolletta»                                                   | la promessa è che Robin legge i PDF da Da_smistare: primario «Apri Da_smistare» o nessuno |
  | 09 Inquilini | «Aggiungi inquilino», mentre un subentro è a metà                     | «Continua il subentro»                                                                    |
  | 12 Storico   | «Confronta due annualità», azione rara                                | nessun primario                                                                           |
  | 13 Excel     | «Genera di nuovo», mentre l'avviso dice di decidere prima sulla cella | primario disattivato con il motivo finché la cella non è decisa                           |

- **Media [Design]: sulla 09 il subentro compare due volte.** «Avvia subentro» è in testa anche se un subentro è già in corso, e «Continua il subentro» è nell'avviso. Inoltre:
  - la colonna Note mostra solo numeri (0, 1, 2, 3);
  - «Cessionario» è gergo;
  - «Normale» tre volte in verde è rumore;
  - la colonna Documenti contiene «Manca la restituzione», che riguarda la caparra.
- **Media [Design]: 11 Condominio.**
  - Due colonne si chiamano «Rata».
  - La quota proprietà è scritta in negativo (− € 93,33), ma non è tolta dall'«Addebito atteso» (€ 461,33 = € 413,33 + € 48,00).
  - La colonna Stato contiene date.

  Proposta: «Rata intera» e «Quota proprietà» senza segno meno, oppure «di cui proprietà».

- **Media [Decide user1]: «Costi» vuol dire due cose.** Nello Storico «Costi» del 2025-26 è € 6.924,00; nel Conguaglio dello stesso anno «Costi dell'annualità» è € 1.873,00. Per il 2026-27 invece lo Storico (€ 568,22) coincide con «Contano nel conguaglio» della 07. O è un errore nei dati di prova, o la colonna mescola due definizioni.
- **Media [Design]: Storico (12).**
  - Le voci di una barra si vedono solo passando con il mouse (12b): serve anche il clic e la tastiera.
  - Nel selettore «Per anno · Per bimestre · Nessuno», «Nessuno» non si capisce.
  - Nella colonna Conguaglio il segno non è spiegato: + € 133,00 contro − € 43,80.
  - Grafico e tabella ripetono le stesse cifre.
- **Bassa [Design]: 13 Excel.** Tra «Tieni la modifica» (bordo) e «Scarta» (pieno) non si capisce quale sia il consigliato.

**Subentro (14)**

- **Media [Design]: due uscite e una spiegazione ripetuta.**
  - «Chiudi» in alto e «Salva e riprendi dopo» in basso: Chiudi perde i dati?
  - La colonna «Dopo questo passo» ripete i passi 4–6 della barra.
  - Sopra il titolo «Via dei Tigli 4 · camera 4» è un'etichetta e non la briciola cliccabile delle altre schermate.

**Banca e fisco (15, 16, 17)**

- **Media [Design]: la registrazione ha due stati diversi.** La Home dice «In ritardo»; la 15 dice «non nell'estratto».
- **Media [Design]: troppi filtri sulla 15.** Otto bottoni che si sovrappongono (Da fare contiene In ritardo ed Entro 30 giorni), più «Tutti i tipi». Proposta: Da fare · Pagate · Tutte, con il motivo nella colonna Stato.
- **Media [Decide user1]: il totale «Differenza» della 17 non torna.** Il totale è + € 67,00 e ignora la TARI, che ha «da inserire». Con la formula scritta sotto la tabella verrebbe − € 167,00. Proposta: totale vuoto («—») finché manca un importo, oppure «Totale senza TARI».
- **Bassa [Design]:** sulla 16 € 472,96 compare due volte, nel riquadro e nella card.

**Ricerca (19) e Aggiungi appartamento (20).** Chiare: risultati raggruppati, tasti indicati, passi con nomi.

## Coerenza tra le schermate

1. **Periodo.** La barra in alto mostra a seconda della schermata:
   - «2026-27»;
   - «In corso (ciascuno)»;
   - «2025-26»;
   - «Esercizio 2026-27»;
   - «Tutte»;
   - «2026»;
   - niente (18).

   Inoltre «2026-27» sulla Home non vale per Corte degli Olmi 2, che ha il contratto 2024-29. Proposta: «In corso» ovunque nelle viste generali, il periodo preciso solo dentro le schede.

2. **Stati: quattro modi diversi.**
   - Chip con icona e parola: Home, 05, 09.
   - Icone con legenda visibile: 06.
   - Icone con legenda dietro ⓘ: 07, 08, 10, 12, 17.
   - Testo minuscolo: 15 («tra 22 giorni», «non nell'estratto»).

   Le parole cambiano: Tutto a posto, in regola, Normale, Completi, Sicuro, In pari, Saldato. Proposta: chip con icona e parola dappertutto (nelle tabelle anche piccola) e un elenco unico di stati, con un solo nome per ogni cosa.

3. **Pulsanti.**
   - Il pulsante secondario in testa è a bordo su 06, 07, 08, 09, 11 e 13, ma pieno chiaro sulla 10 («Prepara messaggio»).
   - «Apri» è un link testuale sulla 06 e un pulsante pieno sulla 13.
   - Sulla 13 «Scarta» è pieno e «Tieni» a bordo.

   Regola proposta:
   - in testa: primario, più al massimo un pulsante a bordo;
   - nelle righe: solo link testuali;
   - pieno chiaro solo per «Continua» negli avvisi.

4. **Verbi.** «Confermo» è l'unico in prima persona. «Apri» copre quattro destinazioni diverse. «Altro» è l'unica azione nelle righe della 07 e non dice cosa c'è dentro. Proposta: imperativo ovunque, con l'oggetto («Apri il conguaglio»).

5. **Parole dei soldi.**
   - incassato (06, 12);
   - versato (08, 10);
   - pagato (17, 15, P5);
   - ricevuto (P4a);
   - saldato (08);
   - in regola (Home, 06).

   Proposta per il glossario: per gli affitti «incassato», per i conguagli «versato», per scadenze e tasse «pagato»; «saldato» solo come stato finale di un conguaglio; «in regola» solo per gli affitti del mese.

   Anche il segno meno vuol dire cose diverse:
   - Robin deve restituire (Anna, − € 54,60);
   - saldo negativo (Vicolo, − € 63,00);
   - quota tolta ma non sottratta (11, − € 93,33);
   - uscita dal conto (04, − € 29,90).

   Proposta: il segno solo per i movimenti di conto; per «da restituire» la parola, senza segno.

6. **Cifre ripetute.** Le cifre ripetute sono vietate dalla regola del 24 novembre, ma compaiono qui:
   - Home: saldi per appartamento;
   - 06: Incassato € 3.180,00 nel riquadro e nel Totale, «4 su 4 versate» e la colonna Caparra;
   - 08: riquadri e Totale;
   - 12: grafico e tabella;
   - 16: € 472,96.

7. **Note in fondo che spiegano come usare la schermata.** Le note che spiegano una regola vanno bene, per esempio «Saldato lo segni tu» o «Robin non compila l'F24». Quelle che spiegano un gesto segnalano che il gesto non si vede: «Clicca un mese», «Passa sopra una barra», «apri… «Regole»». Vanno risolte nel disegno, non con il testo.

## Cosa tenere così com'è

- 03: «Da controllare» sopra «Letti con sicurezza», con il motivo accanto a ogni campo.
- 04: «Effetto della conferma» prima del clic.
- Annulla dopo ogni conferma (P2, P4b) e «va nel registro, si può annullare» nei pannelli.
- «L'invio lo fai tu: Robin prepara solo il testo».
- Barra laterale, briciole e ricerca con Ctrl K sempre nello stesso posto.
- 01d: il riassunto di cosa Robin ha trovato.

## Priorità proposte

1. Giulia: niente sollecito in primo piano finché c'è un bonifico candidato (Home, 06). **Alta**
2. Il periodo non cambia più da solo cambiando scheda; titolo dell'appartamento fisso. **Alta**
3. Conguaglio: «Da ricevere» e «Da restituire» separati; legame tra i € 54,60 di Anna e la caparra. **Alta, decide user1**
4. Un solo schema di stati, con chip a parola e icona, e un elenco unico di nomi. **Media**
5. Home: Cose da fare in alto, un solo contatore, niente saldi doppi. **Media**
6. Primario uguale all'azione che lo stato richiede (07, 09, 12, 13). **Media**
7. Glossario di verbi e parole dei soldi in `docs/glossary.md`. **Media**
8. Piccoli errori: «Regole» inesistente, «Rata» doppio sulla 11, totale della 17, Home «2 su 5», dati di prova (camera 3, 25/11). **Media/Bassa**

## Domande per user1

1. Conguaglio: due cifre separate al posto di «Ancora da saldare»?
2. I € 54,60 di Anna: si restituiscono con la caparra (14) o a parte (08)? Lo devono dire tutte e due le schermate.
3. Storico: «Costi» deve essere il totale delle spese (€ 6.924,00) o i costi del conguaglio (€ 1.873,00)?
4. Tasse e stime: il totale della Differenza con una voce ancora da inserire va lasciato vuoto?
5. Home e 08: «2 su 5 da saldare» o «3 su 5»?
