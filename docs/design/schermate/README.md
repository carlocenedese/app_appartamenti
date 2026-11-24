# Robin · schermate in Banca moderna Indaco, tema chiaro (24 novembre 2026)

Figma: file «Robin · stile master», pagina **«Schermate · Banca Indaco chiaro»** (https://www.figma.com/design/opA0ze2GoaeMdNWvWKNuvI).
Ogni schermata è una cornice di 1440 px di larghezza, alta quanto serve, con i modi «Banca · Indaco» e «Chiaro» impostati sulla cornice. Colori, misure e caratteri vengono dalle variabili dello stile master; i pezzi ripetuti sono componenti della pagina «Componenti».

Dati inventati: tre appartamenti (Via dei Tigli 4, Corte degli Olmi 2, Vicolo del Pozzo 7), due persone del gruppo (Elena, Paolo), inquilini con iniziale del cognome. Le somme tornano da una schermata all'altra (saldo di cassa, conguaglio, scadenze).

## Schermate

| N. | Schermata | Cosa mostra | Spec |
|---|---|---|---|
| 01 | Primo avvio · Crea gruppo | nome del gruppo, il tuo nome, cartella condivisa; «Unisciti a un gruppo» | 36, codice `first-run.ts` |
| 02 | Home | saldo di cassa dei tre conti, flusso di cassa, card degli appartamenti, al massimo quattro cose da fare, operazioni recenti | 4, 10, 29 |
| 03 | Da rivedere · Documenti | «Documento 1 di 3», PDF a sinistra con il campo evidenziato, campi da controllare in cima, allarme consumi, barra «Confermo» | 22, 30 |
| 04 | Da rivedere · Movimenti | movimenti non riconosciuti, proposta di Robin, scelta dei mesi per un bonifico di due mesi, azioni su più righe | 30, 42 R4 |
| 05 | Appartamenti | elenco con periodo in corso, locatore, saldo e stato; «Aggiungi appartamento» | 27, 29 |
| 06 | Appartamento · Affitti e pagamenti | «Gli inquilini sono in regola?»: matrice inquilino × mese, caparre | 27 |
| 07 | Appartamento · Bollette | bollette dell'annualità per tipologia, quota di una bolletta a cavallo, voci in attesa di pagamento | 29, 42 R1-R2 |
| 08 | Appartamento · Conguaglio | chiuso → inviato → saldato per inquilino, dovuto, versato, residuo, messaggio al gruppo | 27, 42 R5 |
| 09 | Appartamento · Inquilini | situazione (normale, cessionario, in uscita), presenza, documenti mancanti, note | 31 |
| 10 | Scheda inquilino | documenti richiesti, pagamenti, pagante abituale, note fissate | 31 |
| 11 | Appartamento · Condominio | tre totali, rate con quota della proprietà e conguaglio dell'anno prima, dettagli voce per voce | 32, 42 R3 |
| 12 | Appartamento · Storico | grafico per anno o bimestre, annualità con stato di chiusura | 25 |
| 13 | Appartamento · Excel | i due file, cella modificata a mano da tenere o scartare, versioni | 29 |
| 14 | Subentro · passo 3 | passi della procedura, prospetto della caparra da restituire | 17, 26 |
| 15 | Scadenze e pagamenti | filtri di stato, voci con intestatario, pagamento cercato nell'estratto | 23, 30 |
| 16 | Saldo tra conti | quanto un conto deve all'altro, voce per voce | 24 |
| 17 | Tasse e stime | stima, pagato, ancora previsto, differenza per contribuente | 34 |
| 18 | Impostazioni | cartella del gruppo, persone, aggiornamenti | 36, 37 |
| 19 | Ricerca globale (Ctrl K) | risultati raggruppati per tipo | 29 |
| 20 | Aggiungi appartamento | finestra a passi, passo 1 | 27 |
| 21 | Stati e avvisi | sola lettura, cartella da riparare, versione da tenere, riapertura con motivo, stato vuoto, documento illeggibile, allarme consumi, conferma con Annulla | STATO-BACKEND |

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

## Non disegnato

Schede Moduli dell'appartamento, registro delle modifiche, «Unisciti a un gruppo», utenze e collegamento di un'utenza (già presenti nell'app come schermate provvisorie), gli altri passi del subentro e del nuovo appartamento, layout stretto, telefono, tema scuro.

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

| N. | Scelta | Deciso |
|---|---|---|
| 1 | Home | A, saldo in testa |
| 2 | Appartamenti | B, card; in alto si passa alla vista a tabella (schermate 05 e 05b) |
| 3 | Affitti | A, 12 mesi |
| 4 | Stati nelle tabelle | A, segno e parola; riaperta come scelta 6 |
| 5 | Categorie di spesa | A, un colore per categoria |

Nuove scelte aperte (A = com'è ora):

| N. | Scelta | A | B | Proposta |
|---|---|---|---|---|
| 6 | Stato nelle tabelle | segno e parola | solo segno, legenda sopra e «i» su «Stato» | A, B solo nella matrice degli affitti |
| 7 | Bollette | blocchi per tipologia | elenco unico con filtri | B |
| 8 | Scheda inquilino | pagina intera | pannello laterale | B |
| 9 | Conguaglio | tutte le colonne | righe apribili | A |
