# Robin · schermate in Banca moderna Indaco, tema chiaro (24 novembre 2026)

Figma: file «Robin · stile master», pagina **«Schermate · Banca Indaco chiaro»** (https://www.figma.com/design/opA0ze2GoaeMdNWvWKNuvI).
Ogni schermata è una cornice di 1440 px di larghezza, alta quanto serve, con i modi «Banca · Indaco» e «Chiaro» impostati sulla cornice. Colori, misure e caratteri vengono dalle variabili dello stile master; i pezzi ripetuti sono componenti della pagina «Componenti».

Dati inventati: tre appartamenti (Via dei Tigli 4, Corte degli Olmi 2, Vicolo del Pozzo 7), due persone del gruppo (Elena, Paolo), inquilini con iniziale del cognome. Le somme tornano da una schermata all'altra (saldo di cassa, conguaglio, scadenze).

## Schermate

| N.        | Schermata                                      | Cosa mostra                                                                                                                                                                                                                                                                     | Spec                         |
| --------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| 01-1…01-5 | Benvenuto, cinque schermate da scorrere        | una funzione per schermata con un'illustrazione: legge le bollette, dice chi ha pagato, prepara il conguaglio, ricorda le scadenze, lavorate insieme sulla stessa cartella. L'ultima ha «Inizia da zero» e «Apri una cartella di Robin». Pallini, «Salta», «Indietro», «Avanti» | 2, 36, codice `first-run.ts` |
| 01a       | Da zero · passo 1 di 5                         | gruppo e cartella; poi appartamento, inquilini, estratto conto, bollette (ogni passo tranne il primo si salta con «Lo faccio dopo»)                                                                                                                                             | 36                           |
| 01b       | Apri una cartella · passo 1 di 2               | la cartella viene riconosciuta da `_app/workspace.json`; controlli: file solo online, versione più nuova (sola lettura), versione più vecchia (copia di sicurezza e aggiornamento)                                                                                              | 36                           |
| 01c       | Apri una cartella · passo 2 di 2               | chi sei, tra le persone del gruppo, o «Sono un'altra persona»                                                                                                                                                                                                                   | 36                           |
| 01d       | Robin è pronto                                 | riepilogo di quello che c'è nella cartella e di cosa fare, con i collegamenti                                                                                                                                                                                                   | 36                           |
| 02        | Home                                           | saldo di cassa dei tre conti, flusso di cassa, card degli appartamenti, al massimo quattro cose da fare, operazioni recenti                                                                                                                                                     | 4, 10, 29                    |
| 03        | Da rivedere · Documenti                        | «Documento 1 di 3», PDF a sinistra con il campo evidenziato, campi da controllare in cima, allarme consumi, barra «Confermo»                                                                                                                                                    | 22, 30                       |
| 04        | Da rivedere · Movimenti                        | movimenti non riconosciuti, proposta di Robin, scelta dei mesi per un bonifico di due mesi, azioni su più righe                                                                                                                                                                 | 30, 42 R4                    |
| 05        | Appartamenti                                   | elenco con periodo in corso, locatore, saldo e stato; «Aggiungi appartamento»                                                                                                                                                                                                   | 27, 29                       |
| 06        | Appartamento · Affitti e pagamenti             | «Gli inquilini sono in regola?»: matrice inquilino × mese, caparre                                                                                                                                                                                                              | 27                           |
| 07        | Appartamento · Bollette                        | elenco unico dalla più recente, menu «Tipologia» e «Stato», voci in attesa di pagamento; 07b con il menu Tipologia aperto                                                                                                                                                       | 29, 42 R1-R2                 |
| 08        | Appartamento · Conguaglio                      | chiuso → inviato → saldato; una riga per inquilino (dovuto, versato, residuo, stato) che si apre su mesi, quota costi e forfait; messaggio agli inquilini                                                                                                                       | 27, 42 R5                    |
| 09        | Appartamento · Inquilini                       | situazione (normale, cessionario, in uscita), presenza, documenti mancanti, note                                                                                                                                                                                                | 31                           |
| 10        | Scheda inquilino                               | saldo di uscita con «Vedi il prospetto», nota fissata; schede Pagamenti, Documenti, Note, Dati; in Pagamenti i mesi delle due annualità e i conguagli; 10b: un mese aperto per correggere il bonifico                                                                           | 31                           |
| 11        | Appartamento · Condominio                      | tre totali, rate con quota della proprietà e conguaglio dell'anno prima, dettagli voce per voce                                                                                                                                                                                 | 32, 42 R3                    |
| 12        | Appartamento · Storico                         | barre Incassato (affitto; bollette = forfait più conguagli versati) e Costi (bollette e utenze, condominio, imposte, straordinarie) per annualità; tabella con incassato, costi, conguaglio e stato; 12b: voci di una barra al passaggio del mouse; 12c: legenda degli stati    | 25                           |
| 13        | Appartamento · Excel                           | i due file, cella modificata a mano da tenere o scartare, versioni                                                                                                                                                                                                              | 29                           |
| 14        | Subentro · passo 3                             | passi della procedura, prospetto della caparra da restituire                                                                                                                                                                                                                    | 17, 26                       |
| 14.1–14.6 | Subentro · passi 1, 2, 4, 5, 6                 | date (mesi interi, camera, consegna chiavi), bollette di chi esce per tipologia (€ 168,40), modulo di restituzione, invio e bonifico da fare, nuova inquilina                                                                                                                   | 17, 26, 42                   |
| 15        | Scadenze e pagamenti                           | filtri di stato, voci con intestatario, pagamento cercato nell'estratto                                                                                                                                                                                                         | 23, 30                       |
| 16        | Saldo tra conti                                | quanto un conto deve all'altro, voce per voce                                                                                                                                                                                                                                   | 24                           |
| 17        | Tasse e stime                                  | stima, pagato, ancora previsto, differenza per contribuente                                                                                                                                                                                                                     | 34                           |
| 18        | Impostazioni                                   | cartella del gruppo, persone, aggiornamenti                                                                                                                                                                                                                                     | 36, 37                       |
| 19        | Ricerca globale (Ctrl K)                       | risultati raggruppati per tipo                                                                                                                                                                                                                                                  | 29                           |
| 20        | Aggiungi appartamento                          | finestra a passi, passo 1                                                                                                                                                                                                                                                       | 27                           |
| 20.2–20.5 | Aggiungi appartamento · passi 2–5              | locatore, IBAN finto e dati catastali; periodo di conguaglio ed esercizio condominiale; canone per camera; cartelle e link condivisi                                                                                                                                            | 27, 42                       |
| 02c, 02d  | Home · caricamento, cartella non raggiungibile | blocchi grigi al posto dei dati; errore con «Riprova» e «Scegli un'altra cartella»                                                                                                                                                                                              | STATO-BACKEND                |
| 21        | Stati e avvisi                                 | sola lettura, cartella da riparare, versione da tenere, riapertura con motivo, stato vuoto, documento illeggibile, allarme consumi, conferma con Annulla                                                                                                                        | STATO-BACKEND                |

## Illustrazioni del benvenuto

- Stile Geometria italiana: cerchi, mezzi cerchi, rettangoli arrotondati e triangoli, senza contorni. Sotto ogni scena un cerchio indaco chiaro e una linea di appoggio.
- Il pettirosso è un'istanza del componente «Mascotte» (pagina Componenti), posato sopra l'oggetto della scena. Prende i colori dalle variabili del simbolo.
- «Mascotte» ha sette pose, senza la barra di appoggio: In piedi, Becca (legge, controlla), Guarda in su (aspetta), Accovacciato (dentro o sopra un oggetto), In volo (arriva), Ala alzata (indica), Di fronte (due occhi, in equilibrio). La tavola «00 · Mascotte» le mostra tutte.
- Dalla posa Sguardo indietro del simbolo vengono altre quattro pose: Indietro, Indietro accovacciato, Indietro guarda su, Indietro guarda giù (cambia solo l'inclinazione della testa). Usate nelle scene 2 (sulla pila di monete, voltato verso la griglia) e 5 (a terra, guarda la cartella).
- Espressioni (25 novembre 2026): occhio più grande con riflesso, becco che si apre, piccola piuma curva sulla testa. Sei musi nel componente «Mascotte · muso»: Curioso (di base), Contento, Sorpreso, Assonnato, Concentrato, Preoccupato. Nelle pose Tondo tagliato si scelgono con la proprietà «Espressione». Le pose Indietro e Di fronte hanno occhio e piuma nuovi ma muso fisso.
- Nelle scene: protagonisti Contento (2, 4, 5) e Concentrato (1); comparse Curioso, Assonnato, Sorpreso, Concentrato.
- Il marchio resta il componente Simbolo, con la barra. Le pose servono solo per illustrazioni e stati vuoti.
- Accessori, solo dove dicono cosa sta facendo: occhiali mentre legge la bolletta (1), una moneta nel becco (2), un foglio nel becco (5). Sono parte dell'illustrazione, non del componente. Bilancia e calendario restano senza.
- Più pettirossi per scena (idea presa dai video di Kurzgesagt, non i loro personaggi): un protagonista grande e una o due comparse piccole, ognuna con una sua azione. Le comparse possono essere specchiate. «In volo» ha una sola ala a quarto di cerchio.
- Pose usate: 1 Becca sulla bolletta, 2 In volo verso le monete, 3 Di fronte sulla bilancia, 4 Ala alzata sul calendario, 5 In volo e Accovacciato sulla cartella.
- Colori della scena: indaco `#3730A3` e `#4F46E5`, indaco chiaro `#C7CAF0` e `#D9DBF3`, accento `#E05A38` e `#F2A48C`, verde dello stato «in regola», bianco. Sono colori fissi, come un'immagine: per il tema scuro servirà una seconda versione.
- Le scene sono: fogli di bolletta con la spunta, una griglia di mesi pagati con le monete, una bilancia, un calendario con l'orologio, una cartella con due pettirossi.
- Il pettirosso sta fermo, come user1 vuole la mascotte (discreta). Un'animazione leggera, per esempio la testa che si gira come negli «Intermezzi» del file del simbolo, è possibile ma non è disegnata.

## Prototipo (25 novembre 2026)

Le schermate di questa pagina sono collegate tra loro: in Figma, «Presenta» (o il link del prototipo) e si clicca come nell'app. I collegamenti li rimette lo script `prototipo-collegamenti.js` (si può rilanciare dopo aver cambiato una schermata: cerca i pulsanti per testo, non per posizione).

Quattro punti di partenza, nel menu dei flussi:

| Flusso                           | Parte da | Cosa cliccare                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 · Primo avvio                  | 01-1     | Avanti fino alla 5, poi «Apri una cartella di Robin», Avanti, «Apri Robin», «Vai alla Home». «Salta» va all'ultima carta.                                                                                                                                                                                                                                                                                                                        |
| 2 · Una mattina dalla Home       | 02       | Prima riga «5 voci da rivedere»: «Rivedi», poi «Conferma la bolletta» e la Home torna con 4 voci e l'avviso con Annulla (P2). Affitto di Giulia: «Controlla il bonifico» porta al bonifico in Da rivedere · Movimenti. Registrazione: «Apri la scadenza» (15). Conguaglio: «Apri il conguaglio» (08). Il sollecito si prepara dalla 06: «Prepara sollecito» apre il pannello, «Copia il testo» lo cambia in «Testo copiato», «Chiudi» lo toglie. |
| 3 · Conguaglio: segnare un saldo | 08       | «Segna un saldo» apre il pannello con Marco T.; «Segna saldato» porta al conguaglio aggiornato (P4b). «Anna V.» apre la sua scheda; nella scheda, il mese «nov» 2026-27 apre il pannello di correzione (P5). «Continua il subentro» (09 e 10) apre il passo 3 del subentro (14); «Salva ed esci» torna agli inquilini.                                                                                                                           |
| 4 · Girare in un appartamento    | 05       | «Apri» di Via dei Tigli 4 va a Bollette, quello di Vicolo del Pozzo 7 ad Affitti; «Tabella» e «Card» cambiano vista. In Bollette «Tipologia: tutte» apre il menu (07b). In Storico, passando sopra la barra Costi 2025-26 o cliccandola si apre il menu delle voci (12b), l'«i» di Stato apre la legenda (12c); un clic qualsiasi chiude.                                                                                                        |

In tutte le schermate dell'app funzionano barra laterale, ricerca (va alla 19), briciola «Appartamenti» e schede dell'appartamento.

Schermate nuove, solo per il prototipo (riga sotto la 01d, nome che inizia con «P»):

| Nome     | Cos'è                                                                                                                                                                                                     |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P2       | Home dopo la conferma: badge, «Rivedi» e prima riga a 4 voci, «Elena ha confermato…» in Operazioni recenti, avviso con Annulla                                                                            |
| P3a, P3b | Pannello «Sollecito · affitto di novembre» per Giulia R., prima e dopo «Copia il testo». Robin prepara solo il testo, come per il conguaglio                                                              |
| P4a      | Pannello «Segna un saldo» con importo, data e Annulla                                                                                                                                                     |
| P4b      | Conguaglio dopo il saldo di Marco: versato € 58,60, residuo € 0,00, saldato 3/5, totali e messaggio ricalcolati per sottrazione (ancora da saldare - € 32,45: € 22,15 da ricevere, € 54,60 da rimborsare) |
| P5       | Il pannello di correzione del mese, preso dalla 10b, da solo                                                                                                                                              |

Limiti: lo stato non si porta dietro da un flusso all'altro (dopo P2 le altre schermate mostrano ancora 5 da rivedere); le schede dell'appartamento mescolano Via dei Tigli 4 e Vicolo del Pozzo 7 come le schermate; i pannelli si aprono al centro senza sfondo scurito (il plugin non può impostarlo: in Figma, Prototipo › impostazioni overlay di P3a, P3b, P4a, P5); restano senza collegamento Moduli, Esporta Excel, «Conferma la proposta» in Da rivedere · Movimenti, i passi dopo il primo di «Inizia da zero» (un clic su 01a o sulla 19 torna indietro), Ctrl K. Lo script si rilancia così com'è: 347 elementi cliccabili.

## Correzioni dopo la revisione dei flussi (26 novembre 2026)

Applicate le correzioni di [revisione-flussi.md](revisione-flussi.md) che non toccano regole di calcolo:

- Home e P2: «Cose da fare» subito sotto il saluto; prima riga «5 voci da rivedere» (così il numero torna con «Rivedi (5)»); frase in testa «Quattro cose da fare…»; tolta la riga dei saldi sotto il totale (restano nelle card); azioni con l'oggetto («Apri la scadenza», «Apri il conguaglio»).
- Giulia: sulla Home «forse è arrivato · Da verificare · Controlla il bonifico»; sulla 06 l'avviso del bonifico sta in cima e «Prepara sollecito» non è più il pulsante principale. Card di Vicolo del Pozzo 7 (Home, 05, 05b): «Registrazione in ritardo». 01d e 19 allineate.
- Periodo: tolto dai titoli e dalla barra in alto nelle schede dell'appartamento, nella 10 e nella 14; ora è un selettore sotto le schede («Annualità 2026-27», «Annualità 2025-26», «Esercizio 2026-27»; lo Storico non ne ha). Nelle viste generali la barra dice «In corso».
- Stati: nelle tabelle di 07, 07b, 08, P4b, 10, 11, 12, 12b, 12c, 15, 17 le icone sole sono diventate etichette con parola (Pagata, Da pagare, Saldato, Parziale, Da restituire, Chiusa, In corso, In ritardo, Tra 22 giorni, In linea, Sopra la stima, Da inserire, Addebitata…). La griglia dei mesi della 06 tiene le icone con la legenda visibile.
- Pulsante principale: 07 «Apri la cartella Da_smistare»; 09 «Continua il subentro» (tolti «Avvia subentro» e il doppione nell'avviso); 12 nessuno; 13 «Genera di nuovo» disattivato finché non decidi la cella, «Tieni» e «Scarta» uguali; 10 «Prepara messaggio» a bordo come gli altri secondari.
- Parole: «Conferma la bolletta» al posto di «Confermo»; numero fattura «Facoltativo» invece dell'errore rosso; 11 colonne «Importo rata» e «di cui proprietà» senza segno meno; 09 note «1 nota», «2 note»; 10 dicembre «scade 05/12»; 05 e 05b la nota rimanda a Impostazioni › Appartamenti e regole; 01b dice che si può continuare con i file solo online; 14 «Salva ed esci» al posto di Chiudi e «Salva e riprendi dopo»; 15 filtri ridotti a Da fare, Pagate di recente, Tutte; 16 tolto il riquadro che ripeteva € 472,96.
- Dati di prova: 04 «camera 1»; P4a data 24/11/2026.

Risposte di user1 (26 novembre 2026), applicate:

- 08 e P4b: al posto di «Ancora da saldare» due riquadri, «Da ricevere» (€ 80,75 da Marco e Sofia; € 22,15 da Sofia dopo il saldo di Marco) e «Da restituire» (€ 54,60 ad Anna, con la caparra). Nella riga Totale della tabella il residuo netto è «—».
- I € 54,60 di Anna si restituiscono con la caparra nel subentro: lo dicono la riga di Anna nella 08 e P4b («Si restituisce con la caparra · subentro in corso») e il messaggio agli inquilini; 14 e 10 lo dicevano già.
- Storico (12, 12b, 12c): «Costi» diventa due colonne, «Spese proprietà» e «Nel conguaglio», la cui somma fa tutte le spese; la colonna Conguaglio si chiama «Differenza», come nella 08. Grafico e legenda dicono «Spese»; nel riquadro delle voci «Bollette e utenze · nel conguaglio». Dati di prova: 2025-26 € 5.051,00 + € 1.873,00; 2024-25 € 4.741,00 + € 1.696,20; 2023-24 € 5.251,00 + € 1.630,50 (stesso forfait di € 1.740,00, così la Differenza torna); 2026-27 finora € 295,00 + € 568,22, barra a € 863,22.
- 17: con la TARI «da inserire» i totali «Ancora previsto» e «Differenza» sono «—», con «Manca la TARI».
- Home e P2: «3 inquilini su 5 da saldare» (contano anche quelli a cui si restituisce).

Non fatti: un componente unico per i passi (benvenuto, 01a, 01b, 14, 20); le cifre ripetute tra grafico e tabella nello Storico e tra riquadro e tabella nella 06; «Nessuno» nel selettore dello Storico (non so cosa debba voler dire); il glossario in `docs/glossary.md`, che sta fuori da `docs/design`.

## Robin negli avvisi (29 novembre 2026)

Due versioni a un colore del pettirosso da mettere al posto dell'icona negli avvisi (componente «Robin · avviso», pagina Componenti; anteprima `robin-avvisi.png`).

- **Attenzione**, giallo (`stato/da-fare/pieno`): all'erta, con cresta alzata, occhio spalancato e becco aperto (dal muso «Sorpreso»).
- **Problema**, rosso (`stato/in-ritardo/pieno`): preoccupato, con palpebra calata verso la nuca, sguardo in basso e goccia sopra la testa (dal muso «Preoccupato», palpebra girata: com'era sembrava arrabbiato).
- Rispetto alla mascotte la coda è più corta e le zampe più spesse, così il pettirosso sta in un quadrato e si legge a 20–24 px. A 16 px non si legge: sotto i 20 px resta il Segno di stato.
- Bianco solo per occhio e pancia, come nel simbolo «Un colore».
- **Tutto bene**, verde (`stato/in-regola/pieno`), aggiunto il 29 novembre 2026 su richiesta di user1: contento, con l'occhio chiuso a mezzaluna bianca e il becco chiuso (dal muso «Contento»). Usato nell'avviso verde della 01b («Trovato il gruppo…»); lì il testo sotto è diventato «aggiornato da Paolo 2 giorni fa» per restare su una riga.
- **Pulsanti degli avvisi a fascia tono su tono** (richiesta di user1, 29 novembre 2026): testo in `stato/da-fare/testo` o `stato/in-ritardo/testo`; i pulsanti secondari hanno fondo `stato/…/pieno` al 16%, quelli a solo testo niente fondo. Nel componente «Pulsante» c'è la proprietà **Tono** (Neutro, Attenzione, Problema, Tutto bene): per Secondario e Testo in taglia Piccola, in tutti e cinque gli stati. Fondo dei secondari al 16% (Sopra 26%, Premuto 32%); i Testo hanno fondo solo in Sopra (14%) e Premuto (20%). Tutti i pulsanti esistenti sono Tono=Neutro; quelli degli avvisi usano il tono dell'avviso, senza sostituzioni di colore.
- **Dove (scelta di user1, 29 novembre 2026): solo negli avvisi a fascia**, quelli con il fondo colorato, al posto del Segno di stato. Misura 40 px, alto quanto titolo e prima riga di testo (ingrandito da 24 px su richiesta di user1). Giallo in 01b (file solo online), 03 (importo più alto), 09 (subentro), 13 (Excel modificato a mano), 17 (imposta di registro) e 21 (TARI arrivata dopo la chiusura); rosso in 21 (file che non si leggono, consumo d'acqua tre volte la media). Restano col Segno di stato le righe della 01d, la riga di stato della 18, l'avviso senza fondo della 21 e le tabelle.

## Commenti di user1 in Figma (29 novembre 2026), applicati

Ventotto commenti sulle schermate in tre giri, applicati e allargati alle schermate simili. Tutti segnati come risolti in Figma.

- **Icone di stato centrate nella colonna:** in tutte le colonne di stato a sola icona l'icona e il titolo con la «i» sono centrati. Vale per 05b, 07, 07b, 08, P4b, 09 (Situazione e Documenti), 11, 12, 12b, 12c, 15 e 17. Nello Storico (12, 12b, 12c) è centrata anche la colonna Inquilini. Nella 13 le colonne degli importi erano state centrate, poi sono tornate a destra con l'armonizzazione (vedi sotto).
- **«finora» tolto dalla tabella dello Storico** (12, 12b, 12c). Resta sotto «2026-27» nel grafico.
- **Tre puntini al posto di «Altro»** nelle righe della 07 e della 07b: ora con il componente «Pulsante icona» Semplice piccolo (32 px), colore `testo/secondario`.
- **«Passo 3 di 6» tolto nella 14**, perché c'è già la barra dei passi. Per lo stesso motivo nella 20 il sottotitolo è ora «Puoi cambiare tutto anche dopo.». Nelle 01a, 01b e 01c il «Passo x di y» resta: lì non ci sono barre dei passi.
- **Saldo tra conti (16) senza stato:** niente etichetta né icona. L'importo è verde (`stato/in-regola/testo`) se è € 0,00, giallo (`stato/da-fare/testo`) se è maggiore di zero. Gli importi delle singole voci restano neri.
- **Affitti e pagamenti (06):** le caparre nel riquadro in alto si leggono «4/4», senza sottotitolo. Tolto anche «affitto e forfait, trovati negli estratti conto» sotto l'incassato. Gli importi restano con i centesimi (vedi sotto).
- **Importi sempre con i centesimi** (scelta di user1, 29 novembre 2026, dopo una prova senza «,00» nei riquadri): anche gli importi tondi si scrivono € 1.240,00, in riquadri, card e tabelle, come la regola `€ 1.234,56`. Nella 06 i centesimi sono tornati anche dove i commenti «togli decimali» li avevano tolti.
- **Pettirosso contento nel messaggio a comparsa:** nel componente «Avviso» (il messaggio scuro in basso, per esempio «Bolletta salvata in Via dei Tigli 4.») il Simbolo è sostituito da «Robin · avviso» Tono=Tutto bene, 28 px. Vale per 21, P2 e P4b.
- **Guida Banca moderna · Indaco (chiaro e scuro):** tolto il segno «Da pagare», che nessuna schermata e nessun componente usa. Aggiornate due regole superate: nelle tabelle lo stato è solo l'icona con la legenda sulla «i»; negli avvisi c'è «Robin · avviso» invece del Simbolo. Restano gli stati dei pulsanti, il tipo Pericolo e i campi in errore e disabilitati, anche se le schermate non li mostrano: sono parte delle regole.
- **Tre puntini più spessi:** nel componente Icona «altro» il tratto passa da 1,5 a 2,5. Vale ovunque (15, 07, 07b…).
- **Excel (13):** «Mostra nella cartella» è ora un'icona cartella (componente «Pulsante icona») in alto a destra di ogni card, in linea con il titolo. Le versioni vecchie stanno in «Archivio · 2 versioni precedenti», chiuso; la tabella delle versioni compare solo aprendo l'archivio (in Figma è il livello nascosto sotto la riga). La versione corrente resta scritta nella card.
- **Subentro (14):** tolto il pannello «Dopo questo passo». Cosa succede in ogni passo si legge passando il mouse sul passo; nella schermata è disegnato il suggerimento aperto sul passo 4 «Prospetto». In fondo restano solo due frecce rotonde, senza la barra bianca dietro: ‹ (indietro, contorno) a sinistra e › (avanti, primario) a destra, allineate ai bordi del contenuto. «Salva ed esci» resta in alto. La 20 tiene «Annulla» e «Avanti» a testo: lì il primo passo non ha un indietro.
- **Pulsante secondario tono su tono:** nel componente, Secondario con Tono=Neutro ha il testo in `testo/collegamento` (indaco) sul fondo `secondario/tenue`, in tutti gli stati tranne Disabilitato. Vale per tutti i secondari del file, per esempio «Apri» nella 13.

## Armonizzazione, tema scuro e regole del front end (29 novembre 2026)

Scelte di user1 dopo l'analisi delle schermate (la prima opzione di ogni punto).

- **Pulsante icona** (componente nuovo, pagina Componenti): Semplice, Contorno e Primario, taglia Piccolo (32 px) e Grande (44 px). Sostituisce i 23 pulsanti a sola icona disegnati a mano (tre puntini di 07, 07b e 15, cartella della 13, chiudi della 20) e le frecce della 14.
- **Frazioni con la barra, ovunque (30 novembre 2026):** user1 ha scelto «4/4» invece di «4 su 4» in tutte le schermate, chiare e scure, e nei componenti: «2/5 saldati», «Saldato: 3/5», «Affitti: 4/4 in regola», «3/5 inquilini da saldare», «Link alle cartelle condivise: 6/6». Resta «2O/12/2026» nella 03, che è l'esempio voluto di lettura sbagliata.
- **Carattere di sistema (30 novembre 2026):** user1 ha scelto il carattere di sistema al posto di Inter, che ha licenza OFL, non ammessa. In Figma resta Inter come segnaposto (vedi la sezione del 30 novembre più sotto). Legati alle variabili anche i 17 testi dei componenti e i 2 testi per pagina che avevano il carattere scritto a mano.
- **Frecce nei percorsi con la barra dei passi:** anche nella 20 «Avanti» è la freccia primaria; «Annulla» resta a parole. Il benvenuto resta con i pulsanti scritti.
- **Importi a destra anche nella 13.**
- **Importo colorato solo nelle card riassuntive** (16); nelle tabelle resta l'icona. Nessuna modifica: era già così.
- **06 senza sottotitoli nei riquadri.**
- **Un solo Primario nella 20:** nella finestra c'è solo la freccia; l'altro Primario che si vede è quello della pagina Appartamenti sotto il velo, e resta.
- **Riquadro saldo:** il componente è stato rifatto uguale al riquadro della Home (saldo, data, flusso di cassa) e ora Home e P2 lo usano. Nella guida è in una riga tutta sua.
- **Suggerimento passo · subentro** (componente nuovo): un testo per ognuno dei sei passi. I testi dei passi 4, 5 e 6 vengono dal vecchio pannello «Dopo questo passo»; quelli dei passi 1, 2 e 3 sono una proposta da confermare.
- **Tema scuro:** pagina nuova **«Schermate · Banca Indaco scuro»** con le stesse 41 schermate, modo «Scuro» sulle cornici. Nessun colore cambiato a mano. Le illustrazioni del benvenuto hanno colori fissi e restano uguali. Il prototipo cliccabile c'è solo sulle schermate chiare. La pagina scura è una copia: dopo ogni giro di modifiche alle schermate chiare va rigenerata.
- **Scelta del tema (18):** card «Aspetto» con il controllo «Chiaro | Scuro | Come il computer» (terza voce aggiunta il 30 novembre 2026); la voce del menu è «Lingua e aspetto». Vale per il computer, non per il gruppo.
- **Prototipo:** i collegamenti esistenti sono rimasti (366 nodi cliccabili sulla pagina chiara); i pezzi sostituiti oggi non ne avevano. In `prototipo-collegamenti.js` le righe delle card della Home e della P2 non hanno più `n: 1`, perché nel Riquadro saldo i nomi nascosti non si contano più. Lo script non è stato rilanciato per intero.
- **Immagini:** rifatte il 30 novembre 2026 (vedi sotto).
- **Regole per il front end:** `docs/design/REGOLE-FRONTEND.md` (token chiari e scuri, struttura, componenti, importi, tastiera).

## Note di user1 in Figma (27 novembre 2026), applicate

Nove note lasciate come annotazioni sulle schermate. Tutte applicate; le annotazioni sono state tolte.

- **Impostazioni nella riga dell'account (02, tutte le schermate):** la voce «Impostazioni» non c'è più nella barra laterale. La riga in fondo con Elena e «Sincronizzato» ha l'icona delle regolazioni a destra e porta alle Impostazioni (18), come in Claude. Nella 18 la riga è evidenziata come voce attiva.
- **Una sola azione per riga (02, P2):** nelle «Cose da fare» il bollino di stato è tolto, resta solo l'azione («Rivedi», «Controlla il bonifico»…). Il cambio è nel componente «Riga elenco».
- **Campi della 03:** accanto ai campi resta solo l'icona (spunta verde, triangolo), senza testo. «Facoltativo» è tolto: i campi obbligatori hanno un «_» dopo il nome e in fondo al blocco c'è «_ Campo obbligatorio». Le icone sono centrate sulla casella.
- **Stati a sola icona con legenda al passaggio del mouse (08, 09 e tutte le tabelle con la «i»):** nelle colonne di stato resta solo l'icona. La «i» accanto al titolo della colonna apre la legenda quando ci passi sopra (componente «Info legenda», con le varianti Chiusa e Aperta e il verso destra o sinistra, e «Suggerimento legenda» con titolo e fino a 4 voci). Vale per 05b, 07, 07b, 08, P4b, 09 (Situazione e Documenti, «i» nuove), 11, 12, 12b, 12c, 15 e 17. Nella 08 «Parziale» ha ora la sua icona (mezzo cerchio), prima era uguale a «Da saldare». Il clic sulla «i» dello Storico che portava alla 12c è tolto: la 12c resta come immagine della legenda aperta.
- **Card della 05:** il link «Apri» è tolto, tutta la card si clicca. Al passaggio del mouse il bordo diventa indaco e compare l'ombra (componente «Card appartamento cliccabile», varianti Normale e Sopra). Le tre card hanno la stessa altezza, anche a 1024 px. Lo stesso passaggio del mouse vale per le card della Home (componente «Card appartamento», ora con le stesse due varianti).
- **Importi negativi in rosso:** tutti gli importi che iniziano con «- €» sono rossi, in tutte le schermate (08, P4b, 10, 12, 12b, 12c, 14, 04 e Home; 05 e 05b lo erano già).

Prototipo ricollegato (`prototipo-collegamenti.js`): 349 collegamenti, nessuno mancante. Le Impostazioni si aprono dalla riga dell'account, le card della 05 dal clic su tutta la card.

## Finestra stretta (26 novembre 2026)

Tutte le schermate si adattano quando la cornice si stringe da 1440 a 1024 px (barra laterale intera). Provato su copie temporanee a 1280 e 1024, poi cancellate: fuori dalle tabelle che scorrono nessun elemento esce dal suo contenitore e nessun importo va a capo. A 1440 le schermate restano com'erano (stesse altezze); l'unico cambio visibile è nello Storico, dove le cifre delle barre stanno in una colonna a destra.

- **Barra in alto:** la ricerca si restringe da 420 a 280 px; il testo segnaposto si taglia con «…».
- **Blocchi affiancati:** vanno uno sotto l'altro quando non c'è spazio (regola del 24 novembre). Home: Cose da fare e Operazioni recenti; 08 e P4b: Bollette incluse e Messaggio, i cinque riquadri (3 + 2); 03: PDF e campi; 11, 13, 14, 16, 18 e i riquadri di 06, 07, 07b. Le card degli appartamenti restano tre fino a 220 px ciascuna.
- **Tabelle:** la prima colonna (o la più larga) si stringe fino a 140 px e va a capo, anche con l'icona accanto; le colonne con importi e stati si stringono fino al loro contenuto, mai di più. Le intestazioni vanno a capo solo tra parole. Sotto la somma delle colonne la tabella scorre in orizzontale dentro il suo riquadro (nel prototipo si trascina).
  - A 1280 px scorre solo l'anteprima dell'Excel nella 13.
  - A 1024 px scorrere è la regola per le tabelle larghe: 04, 05b, 06, 09, 11, 12, 12b, 12c, 13 e 15. Nello Storico, per esempio, la colonna «Differenza» resta fuori finché non si scorre. Ci stanno intere 07, 07b, 08, P4b, 10 e 17 (nella 07 la colonna Addebito va a capo).
- **Storico (12, 12b, 12c):** le barre sono in scala sulla larghezza disponibile; le cifre in una colonna fissa a destra.
- **Testi lunghi:** sottotitoli e note vanno a capo invece di uscire; i sottotitoli tengono la larghezza massima di prima.
- **10:** i dodici mesi sono due semestri (ott–mar, apr–set) che vanno uno sotto l'altro quando non stanno in una riga.
- **Altezze:** ogni schermata ha come altezza minima quella di prima e cresce se il contenuto va a capo. Gli avvisi in basso (P2, P4b) restano in fondo; il velo di 19 e 20 copre tutta la schermata e la finestra resta al centro (visti a 1024).
- **Limiti:** il menu aperto della 07b e il riquadro delle voci della 12b sono fermi dove stavano a 1440: a 1024 il menu copre il selettore «Tipologia», che è sceso di qualche riga. Nelle barre in alto con due selettori la ricerca è larga 415 px invece di 420 anche a 1440. Le schermate 01 (benvenuto e primo avvio), 10b e i pannelli P3–P5 non sono stati provati stretti: hanno larghezza propria e contenuto al centro.
- **Esempi a 1024 px:** cartella `larghezza-1024/` (Home, 03, 05, 07, 08, 10, 12, 14).
- **Sotto 1024 px** la finestra non scende: user1 ha deciso il 26 novembre 2026 una larghezza minima di 1024 px (richiesta R-G8). Nessuna barra a sole icone.
- I collegamenti del prototipo sono stati rimessi: 347 elementi cliccabili, nessuno mancante.

## Cose nuove nello stile master

- Componenti: Icona (33 icone a tratto), Categoria (tondi di luce, gas, acqua, internet, TARI, condominio, affitto, banca, imposte; colori nella raccolta «Categorie»), Barra laterale (una variante per voce attiva), Barra in alto (selettori e ricerca), Scheda, Passo.
- Voce di navigazione e Riga elenco ora usano Icona e Categoria (si cambiano con lo scambio di istanza); Riga elenco ha i margini laterali.
- Banca · Indaco: barra laterale larga 240 px (prima 224) perché «Scadenze e pagamenti» non ci stava.

## Scelte mie, da confermare

- La Home tiene le card degli appartamenti (sezioni 10 e 27) e le cose da fare (sezione 29), senza «Aggiungi appartamento».
- Colori del cruscotto: uso i tre stati già definiti (in regola, da fare, in ritardo) più «presto» per le scadenze; STATO-BACKEND dice che non sono decisi.
- I colori di categoria vengono dalla proposta 15 e non sono mai riempimento di pulsanti né stati.

- Il grafico «Flusso di cassa» della Home dipende dalla richiesta R-G2 (entrate e uscite per mese), ancora senza risposta: i valori sono un esempio.
- Raccolta «Categorie»: modo Chiaro e modo Scuro; il modo Scuro è impostato sulle due tavole scure dello stile master.
- Prototipo, P4b: dopo il saldo di Marco «Ancora da saldare» diventa - € 32,45 (€ 22,15 da ricevere meno € 54,60 da rimborsare). È solo una sottrazione dei numeri della tabella, ma un totale negativo lì non era mai stato disegnato: forse è meglio mostrare le due cifre separate.
- Prototipo, pannelli nuovi P3a (sollecito) e P4a (segna un saldo): testi e comportamento sono miei, compresa la riga «Se è meno del residuo, la differenza resta da saldare».
- Da controllare: la Home dice «2 inquilini su 5 da saldare» per il conguaglio di Via dei Tigli 4, la 08 dice «Saldato: 2 su 5» con tre righe ancora aperte.

## Non disegnato

Schede Moduli dell'appartamento, registro delle modifiche, i passi 2-5 di «Inizia da zero», la fine del percorso da zero, utenze e collegamento di un'utenza (già presenti nell'app come schermate provvisorie), telefono. (Disegnati il 30 novembre 2026: gli altri passi del subentro e del nuovo appartamento, il tema scuro.)

## Audit e scelte A/B (24 novembre 2026)

Audit con la lista di controllo di ui-ux-pro-max sulle 21 schermate.

Esito dei controlli automatici:

- Contrasto dei testi: nessuna coppia sotto 4,5:1 (3:1 per i testi grandi).
- Un solo pulsante Primario per schermata (due nella 20, dove uno è sotto il velo della finestra).
- Nessun testo fuori dalla sua cornice.

Corretto dopo l'audit:

- Grafici: la seconda serie (uscite, forfait) era sotto 3:1 sul bianco; ora ha il contorno indaco, quindi le due serie si distinguono anche senza colore. Nello Storico ogni barra ha il suo importo.
- Righe dei sottotitoli: da 104 a circa 85 caratteri (larghezza 640 px).
- Sovratitolo di Banca · Indaco: da 11,5 a 12 px (`tipo/sovratitolo`).
- Velo dietro le finestre: dal 32% al 45%.
- Icone senza testo («Altro», «Chiudi»): area di 36 px.
- Scadenze e pagamenti: il selettore del tipo sta nell'intestazione, i filtri di stato su una riga.
- Componenti nuovi: Casella, Interruttore, Filtro (prima erano disegnati a mano nelle schermate).

Non risolto:

- Pulsanti piccoli alti 36 px e schede alte 42 px: sotto i 44 px, da allargare in codice con l'area cliccabile.
- Cifre tabellari: restano una nota per il codice, in Figma non sono in variabili.
- Stati di caricamento e schermate a meno di 900 px: non disegnati.

Scelte di user1 (24 novembre 2026), pagina Figma «Scelte A-B»:

| N.  | Scelta              | Deciso                                                                                |
| --- | ------------------- | ------------------------------------------------------------------------------------- |
| 1   | Home                | A, saldo in testa                                                                     |
| 2   | Appartamenti        | B, card; in alto si passa alla vista a tabella (schermate 05 e 05b)                   |
| 3   | Affitti             | A, 12 mesi                                                                            |
| 4   | Stati nelle tabelle | A, segno e parola; riaperta come scelta 6                                             |
| 5   | Categorie di spesa  | A, un colore per categoria                                                            |
| 6   | Stato nelle tabelle | B, solo il segno con una «i» accanto a «Stato», senza legenda sopra                   |
| 7   | Bollette            | elenco unico; tipologia e stato si filtrano con due menu, non con i bottoni a pillola |
| 8   | Scheda inquilino    | A, pagina intera, con una gerarchia nuova e un modo per correggere le voci            |
| 10  | Scheda inquilino    | B, a schede, senza tabella Versamenti (schermate 10 e 10b)                            |
| 9   | Conguaglio          | B, righe apribili (schermata 08)                                                      |

Come è applicata la scelta 6:

- Nelle tabelle con una colonna Stato (05b, 07, 08, 11, 12, 15, 17) la parola di stato è sparita e resta il segno.
- Accanto al segno restano i fatti che la legenda non può dire: date (11: «10/07»), conteggi (12: «2 su 5 saldati»), giorni (15: «tra 22 giorni»), il motivo (05b: «conguaglio da saldare», «affitto in ritardo»; 15: «non nell'estratto», «manca l'importo», «programmata»).
- La «i» apre un suggerimento con la legenda di quella tabella. È disegnato aperto in una schermata a parte, la 12c, perché nella 12 copriva la tabella.
- Per il codice:
  - il suggerimento si apre col mouse, con Tab e col tocco, non solo al passaggio del mouse;
  - ogni segno ha un nome leggibile dallo screen reader (es. «Stato: pagata»).
- Legende delle altre tabelle:

| Schermata | Segni e significato                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------ |
| 05b       | in regola: tutto a posto · da fare: qualcosa da fare (motivo accanto) · in ritardo: affitto in ritardo |
| 07        | in regola: pagata · presto: in attesa di pagamento · da fare: importo diverso dalla stima              |
| 08        | da pagare · parziale · in regola: saldato · rimborso: da rimborsare                                    |
| 11        | in regola: pagata (data accanto) · presto: in programma                                                |
| 12, 12c   | presto: aperta · da fare: chiusa e inviata, non tutti hanno saldato · in regola: chiusa e saldata      |
| 15        | in ritardo · presto: in scadenza o programmata · da fare: manca qualcosa                               |
| 17        | in regola: in linea · da fare: discrepanza · presto: da verificare                                     |

Scelta 10 (scheda inquilino): B, a schede, con le correzioni di user1:

- niente tabella Versamenti: i bonifici sono già nei mesi di Anna; al suo posto i Conguagli;
- sotto ogni annualità l'importo mensile versato (€ 480,00 al mese), non il totale: i mesi pagati si contano dai riquadri;
- «Registra pagamento a mano» è un pulsante al posto della legenda;
- la scheda Conguagli non c'è più, perché i conguagli sono nei Pagamenti;
- in alto resta solo il saldo di uscita (€ 325,45): mesi pagati, conguaglio e documenti si leggono già sotto e nelle schede.

Regola di user1 (24 novembre 2026): scorrere in verticale va bene. Niente blocchi affiancati solo per risparmiare altezza, e niente cifre ripetute tra un riepilogo e il dettaglio. I blocchi affiancati che hanno spazio restano (08: bollette incluse e messaggio; 11: amministratore e consuntivo); quando la finestra è troppo stretta vanno uno sotto l'altro.

Correggere un pagamento (schermata 10b):

- Si clicca un mese e si apre un pannello. Data e importo vengono dall'estratto conto e non si cambiano.
- Si cambiano inquilino e mese (anche due mesi, come in 42 R4), oppure si sgancia il bonifico.
- Il motivo è obbligatorio, va nel registro e da lì la correzione si annulla (sezioni 27 e 35 della spec).

Storico (12), richiesta di user1 del 24 novembre 2026:

- Incassato = affitti più bollette pagate dagli inquilini (forfait e conguagli versati). Per un'annualità chiusa e saldata la parte bollette è uguale ai costi delle bollette.
- I costi sono divisi per voce. Al passaggio del mouse una barra mostra le sue voci, e cliccando una voce si apre il suo dettaglio. Al posto della legenda lunga ci sono due sole voci, Incassato e Costi.
- Colori nuovi nella raccolta «Categorie»: `grafico/incassi/*` sono indaco, `grafico/costi/*` sono grigio ardesia, separati da un filo bianco. Non usano i colori di stato.
- La cedolare secca entra nei costi (user1, 24 novembre 2026): nelle imposte ci sono IMU, registro e cedolare. Come dividerla tra gli appartamenti non è deciso. Nel disegno la quota è in proporzione ai canoni dell'annualità (€ 2.700,00 nel 2025-26 per Via dei Tigli 4). Richiesta R-G7.

Da decidere più avanti: anche Scadenze e pagamenti (15) ha i filtri di stato a pillola. Con la scelta 7 si possono portare a un menu come nelle Bollette.

## Passi mancanti, stati, prototipo e immagini (30 novembre 2026)

user1 ha confermato le mie proposte di comportamento (ora sezione 7 di `REGOLE-FRONTEND.md`) e tiene «per ora» i testi dei suggerimenti sui passi 1–3 del subentro.

- **Subentro, passi 1, 2, 4, 5, 6 (14.1–14.6):** stessa pagina della 14, stessa scheda con le righe. Le cifre sono quelle della 14: le bollette del passo 2 (€ 52,30 + € 61,80 + € 14,60 + € 27,90 + € 11,80) fanno € 168,40; il bonifico del passo 5 è € 325,45. Il passo 1 chiede mesi, non giorni (sezione 17: si registrano uscita ed entrata con il mese), più il giorno di consegna delle chiavi che serve al modulo. Il suggerimento del passo 2 ora dice «fino al mese di uscita compreso». Il passo 1 non ha la freccia indietro; il passo 6 chiude con «Concludi il subentro».
- **Aggiungi appartamento, passi 2–5 (20.2–20.5):** locatore, IBAN e dati catastali finti e ben riconoscibili (IT00 X000…, foglio 00); periodo di conguaglio ed esercizio condominiale come impostazioni dell'appartamento, nessun tasso o regola fiscale; un canone per camera, con il forfait dentro; la cartella dell'appartamento e il link condiviso, che si può incollare anche dopo. Dal passo 2 «Annulla» lascia il posto alla freccia indietro; la ✕ in alto chiude. L'ultimo passo chiude con «Crea appartamento».
- **Stati:** 02c Home in caricamento (blocchi grigi del colore `secondario/tenue`, la riga account dice «Lettura della cartella…») e 02d cartella non raggiungibile (Robin · avviso rosso, ultimo aggiornamento riuscito, «Scegli un'altra cartella» e «Riprova»). È il modello per tutte le schermate, non uno stato disegnato per ognuna.
- **Tema:** terza voce «Come il computer» nella 18.
- **Carattere in Figma:** il modo Banca · Indaco era passato a SF Pro, ma SF Pro è un carattere locale del Mac e gli strumenti che modificano il file non riescono a impaginarlo (i testi nuovi uscivano larghi zero). Il file è tornato a Inter come segnaposto; nell'app resta il carattere di sistema.
- **Prototipo:** `prototipo-collegamenti.js` ha i nuovi passi e due flussi in più («5 · Subentro, dal primo passo», «6 · Aggiungi appartamento»). Rilanciato per intero: 471 collegamenti, 506 nodi cliccabili (erano 366: in più le 11 schermate nuove con barra laterale, ricerca e briciole), nessun collegamento mancante.
- **Pagina scura:** rigenerata da zero, 52 schermate. Confronto nodo per nodo con le chiare (10.896 nodi): nessuna differenza di testo, visibilità o struttura; 4 pitture con l'opacità persa nella copia, rimesse a posto. «Scuro» selezionato nella 18, etichetta della 21 aggiornata.
- **Immagini a 1024 px:** rifatte le otto di `larghezza-1024/`. Controllo a 1024 sulle 11 schermate nuove: due testi uscivano dal campo («In ordine, nessun danno» nella 14.4, «Inizio dell'esercizio condominiale» nella 20.3), accorciati in «In ordine» ed «Esercizio da». Le altre schermate non sono state ricontrollate a 1024 questa volta: il carattere in Figma è sempre Inter, come quando sono state provate il 26 novembre. Nella 14 a 1024 i passi vanno su due righe e il suggerimento del passo 4 è stato spostato sotto il passo solo per l'immagine.
- **`robin-avvisi.png`:** riesportata dal riquadro «Robin · avviso · prova» della pagina Componenti, che non è cambiato: l'immagine è uguale a prima e non mostra la variante «Tutto bene» né la misura di 40 px usata negli avvisi.
