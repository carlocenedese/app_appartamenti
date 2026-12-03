# Piano 46: Saldo tra conti (Figma 16)

Schermata «16 · Saldo tra conti» (specifica §24). Chiesto da user1 il 3 dicembre 2026 («Sì, la 16»).

## Che cosa dà il core

- `loadAccountBalances`: per ogni coppia di appartamenti con almeno una voce, chi deve a chi, quanto, e le voci (`BalanceItem`: data, tipo, chi ha pagato, per chi, importo, record). Il saldo è di sempre: non prende un anno.
- Tre elenchi a parte, fuori dal saldo: F24 da ripartire (`toSplit`), rate da verificare pagate da un altro appartamento (`unverified`), la parte non IMU di un F24 misto (`mixedF24`).
- `recordManualTransfer`: una restituzione a mano tra due conti, senza movimenti. È un'operazione del registro (`transfer.manual`), che il core sa annullare.
- Un giroconto letto da un estratto conta solo dopo che una persona lo ha confermato come «saldo» (poi la coppia di conti diventa automatica).

## Che cosa si mostra

- Titolo e frase di Figma; «Registra restituzione» primario nella testata.
- **Una card per coppia di appartamenti del gruppo**: quelle del core, più le coppie senza voci (il core non le elenca). Prima le coppie con un saldo, poi quelle a zero; dentro, per nome.
- **Coppia con un saldo**: «B deve a A», l'importo in `stato/da-fare/testo`, e sotto tutte le voci della coppia dalla più recente: data, titolo, importo.
  - Sotto il titolo: «2 voci pagate dal conto di A» se ogni voce va in quel verso; altrimenti «3 voci tra i due conti».
  - Una voce nell'altro verso (una restituzione, una spesa pagata dall'altro conto) ha il segno meno, in rosso come ogni negativo: così le righe sommano al saldo.
- **Coppia a zero**: «A · B», «€ 0,00» in `stato/in-regola/testo`, senza righe. Sotto: «ultimo giroconto € 120,00 il 30/09/2026» (o «ultima restituzione …» se a mano), «le voci si compensano», oppure «nessuna spesa in comune».
- **Titolo di una voce**, dal suo record, con le parole delle altre schermate:
  - rata: «Condominio · rata 1/3 2026-27», «TARI · avviso 3/3 2026»; con «quota di B» se l'avviso è comune;
  - bolletta: «Fornitore · N. 123»;
  - commissione: «Commissione bancaria»; uscita: «Spesa pagata dal conto», o «Rimborso ricevuto sul conto» se è sotto zero; F24: «F24»;
  - IMU: «IMU · rata 1/2 2026», con «quota di B»;
  - giroconto: «Giroconto», o «Restituzione registrata a mano».
- **Voci da chiarire**: se i tre elenchi a parte del core non sono vuoti, una riga lo dice con il numero: «2 voci ancora da chiarire: il saldo può cambiare.» Un «€ 0,00» verde con un F24 da ripartire dietro sarebbe letto male.
- **Nota in fondo**: non quella di Figma. Oggi nessuna schermata conferma un giroconto letto da un estratto né mostra i movimenti da chiarire del saldo, quindi «Robin lo abbina» e «sono in Da rivedere» non sarebbero vere. La nota dice che cosa conta nel saldo e che i giroconti degli estratti non ci entrano ancora.

## Registra restituzione

- Pannello di casa (come «Segna un saldo»): «Dal conto \*» (chi restituisce), «Al conto \*», «Importo \*», «Data \*» (oggi; non dopo oggi).
- I conti sono quelli vivi, scritti «Appartamento · nome del conto»; mai IBAN né intestatario.
- Si apre sulla prima coppia con un saldo e un conto da ogni parte: dal conto di chi deve al conto di chi aspetta. L'importo resta vuoto.
- Due conti uguali o dello stesso appartamento: detto sotto il campo, niente si salva (il core li registrerebbe senza toccare nessun saldo).
- Il pannello dice che cosa succede oggi: una restituzione dal conto di chi deve riduce subito il saldo, e i giroconti letti dagli estratti non entrano ancora nel saldo, quindi si registra qui, una volta sola. Quando ci sarà quella conferma dovrà riconoscere una restituzione già scritta a mano (R-G18).
- Senza conti di almeno due appartamenti il pulsante non c'è, e la nota in fondo non rimanda al pannello.
- Lo scopo è sempre «saldo»: gli altri scopi non toccano il saldo.

### Frasi

- Salvata: «Restituzione registrata. Si annulla da Notifiche.»; la stessa due volte: «Questa restituzione c'è già.»
- Rifiuti: cartella da controllare; conto non più nel gruppo («I conti sono cambiati: riapri «Saldo tra conti» e riprova.»); importo non valido.
- Annullata da Notifiche: «Annullato: la restituzione non c'è più.»

### Annulla

Notifiche offre «Annulla» anche per `transfer.manual`, con le stesse guardie delle voci delle scadenze (piano 44). È il solo modo di togliere una restituzione scritta per errore.

## Dati inventati

- Oggi ogni addebito inventato sta sul conto del suo appartamento: la schermata mostrerebbe solo zeri.
- Si spostano tre addebiti già abbinati sul conto di un altro appartamento (nessun movimento nuovo) e si aggiunge una restituzione a mano che ne chiude uno: una coppia con un saldo e due voci, una a zero con l'ultima restituzione, una senza spese in comune.
- Gli stessi record nei dati fissi e nella cartella di prova; i dati fissi passano dal calcolo del core (`accountBalances`), come le scadenze.

## Che cosa resta fuori

- **Il saldo per anno**: il core lo dà di sempre. Niente «nel 2026» nei testi; filtrare o sommare per anno qui sarebbe una regola di calcolo.
- **Solo le voci dall'ultimo pareggio**: lo decide il core (R-G18), non una somma fatta qui.
- **«Documento»** su ogni voce: nessuna schermata apre ancora un file (R-G18).
- **Come è nata una quota** («in proporzione ai totali per utenza»): il core non lo dice (R-G18).
- **Confermare un giroconto o un'uscita letti da un estratto** e vedere i movimenti da chiarire: non sono in Figma 16, vanno in Da rivedere (R422, punto 6). Piano a parte.
- **«Annulla» delle uscite riconosciute da sole** (R422): aspetta quella schermata.
- **Il saldo non azzerato sulla Home** (specifica §24): la Home non legge i saldi; da decidere con user1.
- **Il selettore dell'appartamento** in alto non filtra la pagina, come nelle Scadenze.

## File

- `apps/desktop/src/balances-data.ts`: le card dalle coppie del core, la lettura, la restituzione con le frasi.
- `apps/desktop/src/balances.ts`, `balances.css`: la pagina e il pannello.
- `apps/desktop/src/payables.ts`: i campi e il pannello diventano esportati.
- `apps/desktop/src/demo-data.ts`, `trial-folder.ts`: conti, addebiti spostati, restituzione.
- `apps/desktop/src/shell-demo.ts`: la pagina nella cornice.
- `apps/desktop/src/notifications.ts`: «Annulla» per la restituzione.
- Test: `balances-data.test.ts`, `balances.test.ts`, `trial-folder.test.ts`.

## Test

- Coppie: quelle del core più quelle senza voci; ordine; segno di ogni riga; le righe sommano al saldo.
- Ogni tipo di voce ha il suo titolo; un record che manca non ferma la pagina.
- Restituire l'importo dovuto, dal conto di chi deve, porta la coppia a zero (al contrario lo raddoppierebbe).
- Ogni rifiuto ha la sua frase; un record illeggibile è «unreadable».
- Il pannello rifiuta conti uguali, importo e data non validi senza chiamare l'azione.
- Cartella di prova uguale ai dati fissi; restituzione e annullo da Notifiche.

## Fatto quando

- `?prova#/saldo-tra-conti` mostra le tre coppie; una restituzione azzera la prima; Notifiche la annulla.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; confronto a 1440 e a 1024.
