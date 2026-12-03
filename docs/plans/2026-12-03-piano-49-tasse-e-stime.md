# Piano 49: Tasse e stime, la tabella (Figma 17)

Primo giro della schermata «17 · Tasse e stime» (specifica §34). Chiesto da user1 il 3 dicembre 2026 («Sì, la 17»). **Solo lettura**, come il piano 43 per le Scadenze: le scritture vengono con il piano dopo. In particolare restano fuori, pur annunciati insieme alla schermata: l'inserimento delle stime, e l'**F24 assegnato a una rata dell'IMU** (`assignImuF24`), che Figma 17 non disegna e che va deciso dove mettere.

## Che cosa dà il core

- `loadTaxTable(anno, oggi)`: una tabella per contribuente (il `locatore` degli appartamenti), con cinque voci fisse: cedolare, IMU, registro, TARI, condominio. Per ogni voce: stima, pagato, ancora previsto, differenza, stato (`in-linea`, `discrepanza`, `confermata`, `da-verificare`) e i motivi di un «da verificare».
- La stima c'è solo se ogni appartamento del contribuente ne ha una per quella voce e quell'anno. La differenza c'è solo senza motivi. Lo stato è del core: la soglia non si ricalcola qui.
- Gli avvisi di inizio anno (`warnings`): i contribuenti senza nessuna stima nell'anno di oggi.
- Le stime della cedolare proposte dai contratti (R182), da confermare: mai nelle altre colonne.
- La tabella non ha un totale.

## Che cosa si mostra

- Titolo; frase: stima di inizio anno contro pagato e ancora previsto, per contribuente; Robin non compila nulla e non calcola nessuna tassa.
- **Anno**: una scelta nella testata. Gli anni offerti: quello di oggi e ogni anno che ha una stima o un anno IMU, dal più recente. Si apre sull'anno di oggi; la scelta resta finché Robin è aperto.
- **Contribuente**: una scelta a segmenti se sono più d'uno, con accanto i nomi dei suoi appartamenti. Si apre sul primo.
- **Tabella**: Voce, Stima di inizio anno, Pagato finora, Ancora previsto, Differenza, Stato (con la legenda).
  - Stima mancante: «da inserire». Un importo che il core non dà: «—».
  - Differenza: «€ 0,00», «+ € 67,00», «- € 63,00» (negativa in rosso, come ovunque).
  - Sotto il nome della voce, i motivi di un «da verificare» a parole (uno per ognuno dei tredici del core), la differenza sull'anno dell'IMU quando il core la dà, e le stime della cedolare proposte dai contratti, appartamento per appartamento.
- **Stati e segni** (REGOLE «Stati», non i tre segni di Figma): «In linea» spunta; «Discrepanza» mezzo tondo (diverso dall'atteso); «Differenza confermata» spunta tenue; «Da verificare» triangolo.
- **Avvisi sopra la tabella**:
  - per ogni voce in «Discrepanza» del contribuente scelto: «Voce: € 67,00 più (o meno) della stima, tra pagato e ancora previsto. È solo un avviso: non blocca nulla.»; per l'IMU, quando il core dà la differenza sull'anno, anche «gli F24 dell'anno sono € 3,00 meno del totale annuo atteso»; si dicono solo i valori diversi da zero;
  - se l'anno scelto è quello di oggi e il contribuente non ha nessuna stima: lo dice, con i nomi degli appartamenti.
- **Nota in fondo**: «Differenza = pagato + ancora previsto − stima. Il pagato viene dall'estratto conto e da quello che hai segnato come pagato a mano, l'ancora previsto da Scadenze e pagamenti.»

## Diverso da Figma, e perché

- **Niente riga «Totale»**: il core non la dà, e sommare qui sarebbe calcolare (R-G20).
- **Niente «stima tua», «stimata dal 2025…», «due registrazioni…»**: la riga del core non porta la fonte della stima né la causa di una differenza.
- **«pagati € 67,00 più della stima»** diventa «€ 67,00 più della stima, tra pagato e ancora previsto»: la differenza del core comprende il previsto.
- **Niente «Esporta per il commercialista», «Apri la voce», «li inserisci tu»**: nominano azioni che questo giro non offre.
- **L'anno** sta nella testata della pagina: la barra in alto dell'app non ha il selettore dell'annualità.

## Dati inventati

- Le stime di inizio anno 2026 per i tre appartamenti, scelte perché si vedano i quattro stati dove il core lo permette.
- Gli stessi record nei dati fissi e nella cartella di prova; i dati fissi passano dal calcolo del core (`taxTable`).
- In una cartella vera senza stime ogni voce è «da verificare» («manca la stima di inizio anno»): la schermata confronta davvero solo quando si potranno inserire (piano dopo).

## Che cosa resta fuori (piano dopo)

- Inserire una stima (`setTaxEstimate`, per appartamento; zero è una stima valida), copiare l'anno prima (`copyPreviousTaxYear`).
- Confermare una discrepanza con una nota (`confirmTaxDiscrepancy`).
- Assegnare un pagamento a una voce (`assignTaxPayment`), l'IMU attesa (`setImuYear`), l'F24 sulla rata (`assignImuF24`).
- «Esporta per il commercialista» (`buildTaxWorkbook`).
- Il totale e le fonti delle stime (R-G20).

## File

- `apps/desktop/src/taxes-data.ts`: la vista delle tabelle del core, gli anni, la lettura.
- `apps/desktop/src/taxes.ts`, `taxes.css`: la pagina.
- `apps/desktop/src/demo-data.ts`: le stime inventate (la cartella di prova le prende da lì).
- `apps/desktop/src/shell-demo.ts`: la pagina nella cornice.
- Test: `taxes-data.test.ts`, `taxes.test.ts`, `trial-folder.test.ts`.

## Test

- La vista tiene voci, stati e importi del core; nomi degli appartamenti; proposte della cedolare con i nomi.
- Gli anni offerti; l'avviso di inizio anno solo per l'anno di oggi.
- Cartella assente, illeggibile, da controllare.
- La pagina: ogni stato ha il suo segno; ogni motivo la sua frase; «da inserire» e «—»; segno della differenza; avviso di discrepanza con «più» e «meno»; cambio di contribuente e di anno.
- Cartella di prova uguale ai dati fissi.

## Fatto quando

- `?prova#/tasse` mostra le due tabelle (Elena, Paolo) con le stime inventate.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; confronto a 1440 e a 1024, nei due temi.
