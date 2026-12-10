# Piano 78: bollette, Excel e Da_smistare nella cartella bollette dei proprietari

> **Superato dal piano 94 (R521, risposta B di user1 del 10 dicembre 2026):** Robin non legge e non scrive più nelle cartelle dei proprietari; i campi `billsFolder` e `rentFolder` restano nei dati vecchi ma non si usano. Le bollette si importano da un'altra cartella scelta ogni volta («Importa da un'altra cartella»), con una copia in `Da_smistare`.

Scelte di user1 dell'8 dicembre 2026. Nomi di cartelle solo come schemi: nessun indirizzo o nome reale.

## Perché

Oggi Robin tiene le sue cartelle (`<Appartamento>/Bollette/<Tipo>/<anno>`, `<Appartamento>/<periodo>/Excel`, `<Appartamento>/Da_smistare`) accanto a quelle dei proprietari, che hanno già una cartella delle bollette per appartamento, divisa per annualità, con le vecchie «Lista bollette e conguagli». User1 vuole un posto solo, il loro.

## Scelte di user1

1. **Cartella delle bollette** chiesta una volta per appartamento e modificabile, come la cartella degli affitti (R496).
2. Robin **adotta la cartella dell'anno** che c'è già, qualunque nome abbia; se non c'è la crea. Dentro usa la **cartella del tipo** se esiste già.
3. **Excel del conguaglio** nella cartella dell'anno, accanto alle vecchie liste.
4. **`Da_smistare`** dentro la cartella delle bollette; Robin la crea se manca.

## Cartelle dei proprietari (schemi visti sulle copie)

- `NN.Bollette <via>/NN.AAAA-AAAA/` con i PDF nella cartella dell'anno, più `99.Old`.
- `NN.Bollette <via>/NN.Bollette AA-AA/NN.Elettricità`, `NN.Gas`, `NN.Internet`, `NN.Tari`, `NN.Condominiali`, più una cartella `Bollette vecchie`.
- `NN.Bollette/AAAA - AAAA/` su più anni (contratto unico), con `NN. Gas`, `NN. Enel` (il nome del fornitore, non del tipo), `NN.Spese condominiali`.

## Regole (mie decisioni, da controllare)

### Scelta della cartella

Come R496: elenco delle cartelle del gruppo con «bollett» nel nome fino al secondo livello, oppure il selettore di sistema dentro il gruppo; la cartella deve esistere, non può stare in `_app` o in una cartella nascosta. Si salva accanto alla cartella degli affitti, nel record dell'appartamento per i modelli (`moduleTemplate`, campo nuovo `billsFolder`). Si sceglie nella scheda **Bollette** dell'appartamento. Senza cartella scelta tutto resta come oggi.

### Annualità di una bolletta

L'annualità (dell'appartamento, `annualitaStart`) della data di emissione, altrimenti della scadenza: la stessa data che oggi dà l'anno del percorso. Per un appartamento con conguaglio sull'intero contratto vale lo stesso: si cerca la cartella che copre quell'anno.

### Cartella dell'anno

Tra le sottocartelle dirette della cartella delle bollette, è candidata quella il cui nome contiene l'annualità come `AAAA-AAAA`, `AAAA - AAAA`, `AA-AA` o `AAAA_AAAA`, oppure un intervallo di anni che la comprende (`2024 - 2027` copre 2025-2026). Con **una sola** candidata Robin la adotta. Con nessuna crea `AAAA-AAAA`. Con più di una crea `AAAA-AAAA` anche lui, per non mettere bollette nella cartella sbagliata (come R496). Le cartelle senza anni (`99.Old`, `Bollette vecchie`) non sono mai candidate.

### Cartella del tipo

Nella cartella dell'anno, la sottocartella diretta il cui nome contiene la parola del tipo, senza maiuscole e senza accenti:

| Tipo        | Parole                  |
| ----------- | ----------------------- |
| Elettricità | elettric, luce, energia |
| Gas         | gas                     |
| Internet    | internet, fibra         |
| Acqua       | acqua, idric            |
| Rifiuti     | rifiuti, tari           |

Con **una sola** corrispondente il PDF va lì; altrimenti (nessuna o più di una, o `NN. Enel` che è un fornitore) va nella cartella dell'anno. Robin **non crea mai** cartelle del tipo.

### Nome del file

Lo stesso di oggi (`AAAA-MM-GG_Tipo_Fornitore_AAAAMMGG-AAAAMMGG.pdf`), mai sopra un file che c'è.

### Bollette già registrate

Restano dove sono. Una bolletta nuova ricorda la sua cartella base (campo nuovo `Bill.folder`, percorso dalla cartella del gruppo); senza `folder` vale la cartella di Robin come oggi. Così l'annullamento rimette il PDF nella `Da_smistare` giusta, vecchia o nuova. Lo stesso per gli avvisi TARI (`filePath`).

### Da_smistare

Con la cartella delle bollette scelta, Robin legge `<cartella delle bollette>/Da_smistare` (la crea se manca) **e** quella vecchia `<Appartamento>/Da_smistare`, finché esiste, per non perdere PDF già lasciati lì. Una bolletta annullata torna nella `Da_smistare` da cui era venuta. I file `_archivio` (piano 77) non si leggono.

### Excel

L'Excel degli inquilini va in `<cartella dell'anno del primo mese del periodo>/Conguaglio_<Appartamento>_<periodo>.xlsx`, con le stesse regole per la cartella dell'anno. L'Excel dei proprietari resta in `Riservato_proprietari` (contiene dati che gli inquilini non vedono). `pnpm excel` dalla riga di comando resta com'è (cartella di Robin).

### Il core

Il core non legge il disco: riceve la cartella delle bollette e i nomi delle sottocartelle, e restituisce il percorso. Le funzioni di scelta (anno, tipo) sono pure e provate con i casi qui sopra.

### Formato dei dati

`DATA_FORMAT` passa a 11: una copia vecchia di Robin non conosce `Bill.folder` e metterebbe i PDF nel posto sbagliato.

## Fuori

- Spostare le bollette già registrate nelle cartelle dei proprietari.
- Documenti del condominio (hanno le loro cartelle; restano come oggi).
- Cambiare le cartelle dei proprietari o creare cartelle del tipo.

## Approcci considerati

- **Robin decide tutti i nomi** (`AAAA-AAAA/Tipo`): scartato da user1, perché le cartelle esistenti hanno nomi diversi.
- **Solo l'Excel nelle cartelle dei proprietari:** scartato da user1.
- **Spostare anche le vecchie bollette:** fuori, rischia di rompere i percorsi già registrati.

## Dettagli decisi dopo il controllo del disegno (mie decisioni)

1. **Percorsi di una bolletta nuova.** `Bill.folder` è la cartella base, dalla cartella del gruppo (può stare fuori da `<Appartamento>/`); `filePath` è relativo a lei (`<cartella dell'anno>/[<cartella del tipo>/]<nome>.pdf`). Il PDF è in `folder + '/' + filePath`. Senza `folder` vale come oggi: `<Appartamento>/` + `Bollette/…`.
2. **Ritorno con l'annullamento.** Campo nuovo `Bill.inbox`: la cartella `Da_smistare` da cui il PDF è venuto (vecchia o nuova), dalla cartella del gruppo. Senza `inbox` vale `<Appartamento>/Da_smistare` come oggi. `billFileMove` legge i due campi, e i suoi cinque usi non cambiano altro. Lo stesso per gli avvisi TARI.
3. **Chi calcola il percorso.** Il desktop elenca le sottocartelle (cartella delle bollette e cartella dell'anno) e chiama due funzioni pure del core, `yearFolderFor(nomi, annualità)` e `typeFolderFor(nomi, tipo)`. Poi passa `folder` e la cartella relativa a `importBill` e ai comandi TARI (argomento nuovo, facoltativo). La cartella dell'anno e `Da_smistare` si creano prima dello spostamento. Se lo spostamento fallisce resta una cartella vuota (Robin non cancella), come R494.
4. **Excel.** La pagina cerca l'Excel con le stesse regole, senza creare nulla: prima nel posto nuovo, poi, se lì non c'è, nel vecchio `<periodo>/Excel` (i file già scritti restano visibili). Un Excel nuovo va sempre nel posto nuovo. Il controllo del nome nella pagina (`/Excel/Conguaglio_`) diventa un controllo sul solo nome del file.
5. **Cambiare la cartella delle bollette.** Le bollette già registrate restano dove sono e tornano nella loro `inbox`. Robin legge solo la `Da_smistare` della cartella scelta ora e la vecchia di Robin, non quelle di cartelle scelte prima.
6. **Anni.** L'annualità è sempre `AAAA-AAAA` (`leaseYearFolder`). Un nome con un anno solo (`2025`, `NN.2025`) non è candidato.

## Approvazione

Disegno approvato da user1 l'8 dicembre 2026, con i dettagli qui sopra.
