# Robin nel browser: progetto

Data: 16 dicembre 2026. Piano previsto: 105 (101–103 sono riservati).

## Perché

Il computer di user2 è dell'organizzazione per cui lavora e non lascia installare programmi, nemmeno senza installatore (user1, 16 dic 2026). La cartella Dropbox del gruppo su quel computer c'è, sul disco, e user2 può scriverci. user1 chiede «una versione online che non richiede installazione che però può leggere una cartella a cui gli si dà accesso».

## Obiettivi

- Aprire Robin da un indirizzo, con Chrome o Edge, senza installare nulla.
- Lavorare sulla stessa cartella del gruppo e sullo stesso formato dei dati del programma installato: chi usa il programma e chi usa la pagina vedono gli stessi dati.
- Nessun server e nessun dato che esce dal computer: la pagina legge e scrive solo nella cartella scelta.
- Una sola base di codice: la pagina è lo stesso `apps/desktop` costruito senza Tauri.

## Fuori dal progetto

- Lettura di file con il lettore Python (vedi «Cosa funziona»): nella prima versione non c'è.
- Firefox e Safari: non hanno la scelta di una cartella dal browser.
- Collegamento diretto a Dropbox con il suo account (la strada di riserva, se il passo 0 fallisce): sarebbe un altro progetto.
- Uso senza rete dopo la prima apertura (service worker).

## Cosa renderebbe il progetto un fallimento

- Un dato scritto dalla pagina che il programma installato non legge, o il contrario.
- Una scrittura a metà nella cartella condivisa che Dropbox propaga agli altri.
- Una richiesta di rete della pagina con dentro dati della cartella.

## Passo 0: prova sul computer di user2 (prima di tutto il resto)

Chi blocca le installazioni può bloccare anche l'accesso ai file dal browser (Edge e Chrome hanno criteri aziendali per questo: `DefaultFileSystemWriteGuardSetting` e simili) o l'indirizzo `github.io`. Prima di scrivere il piano serve una pagina di prova, una sola, da buttare:

1. sceglie una sottocartella di prova dentro Dropbox;
2. scrive un file, lo rilegge, lo sostituisce, ne crea uno accanto, lo cancella;
3. dopo aver chiuso e riaperto il browser, ritrova la cartella e chiede di nuovo il permesso;
4. mostra a schermo, riga per riga, cosa è riuscito, e se Dropbox ha visto file temporanei.

La pagina sta allo stesso indirizzo che avrà Robin (GitHub Pages del repository), così la prova copre anche l'indirizzo. Per pubblicarla basta un ramo `gh-pages` con un file e l'impostazione «Pages da ramo» del repository: nessun workflow. L'impostazione la attiva user1, o io con il suo sì.

Se un punto fallisce il progetto si ferma e si torna da user1 con la strada di riserva.

## Strade considerate

1. **Pagina statica sulla cartella del disco (scelta).** Il browser dà alla pagina una cartella (File System Access, Chrome ed Edge dalla 86). Nessun server, i dati restano dove sono. Limiti: solo Chrome ed Edge; garanzie sui file più deboli di quelle del programma (sotto).
2. **Pagina collegata a Dropbox con l'account.** Funziona senza cartella sul disco e su ogni browser. Costa un'app registrata presso Dropbox, un accesso da gestire, ogni lettura e scrittura in rete, e i dati passano dalla pagina a un servizio. Non serve: la cartella sul disco c'è.
3. **Programma portatile.** Esclusa da user1: il blocco vale per ogni programma.

## Come è fatta

### Costruzione e indirizzo

- Una seconda costruzione di `apps/desktop` (`vite build --mode web`, `base` uguale al nome del repository) senza nulla di `@tauri-apps`. Oggi lo importano, oltre ai moduli `*-tauri.ts`: `main.ts` e `shell-demo.ts` (`isTauri`), `machine-settings.ts` (cartella di configurazione e file), `tauri-store.ts` (`pickFolder`, usato da `first-run.ts`, `group-folders.ts`, `shell-demo.ts`), `open-file.ts` (`open_path`). Ognuno riceve la sua controparte per il browser dietro la stessa interfaccia.
- `bootView` oggi dà la sola riga della versione a una costruzione non di sviluppo fuori da Tauri: per la costruzione web porta al primo avvio, come nel programma.
- Pubblicazione: solo da un tag `v*`, nello stesso workflow di rilascio e nello stesso ambiente `release` con l'approvazione di user1. La pagina ha sempre la versione dell'ultimo programma pubblicato, quindi lo stesso formato dei dati. **È una modifica a `.github/workflows`: serve il sì esplicito di user1.**
- Aggiornamenti: non c'è nulla da installare; la pagina nuova arriva alla riapertura. La voce «Aggiornamenti» delle Impostazioni non compare.

### La cartella

`TauriStore` parla già con il disco attraverso l'interfaccia `FsBackend` (percorsi assoluti come testo). Si aggiunge un secondo `FsBackend` sopra la cartella data dal browser, con una radice finta `/` e `/` come separatore, così `TauriStore` continua a comporre percorsi come oggi. Due punti di `TauriStore` vanno adattati: il riconoscimento degli errori, che oggi legge i numeri d'errore del sistema nei messaggi del plugin (nel browser sono nomi come `NotAllowedError`, `NotFoundError`), e `absolutePath`, che nel browser non ha senso: i suoi otto usi sono tutti letture con Python (`inbox.ts`, `review-data.ts`, `folder-files-data.ts`, `registration-data.ts`, `read-cache.ts`), cioè le funzioni spente più sotto.

| `FsBackend`                                                                 | Nel browser                                                                                                                                                                                                  | Differenza                                                                                                                                               |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `readText`, `readBytes`, `readDir`, `exists`, `mkdir`                       | lettura della cartella, `getDirectoryHandle({create})`                                                                                                                                                       | nessuna                                                                                                                                                  |
| `size`                                                                      | `getFile().size`                                                                                                                                                                                             | da verificare al passo 0 che non scarichi un file solo online                                                                                            |
| `writeText`                                                                 | `createWritable()` e `close()`                                                                                                                                                                               | il browser scrive in un file temporaneo e sostituisce alla chiusura; nome e posto del temporaneo non documentati: si guarda al passo 0 cosa vede Dropbox |
| `rename` in `writeJsonAtomic` e `replaceFile` (temporaneo poi sostituzione) | lo spostamento di file fuori dall'area privata del browser è ancora dietro un'opzione di Chrome: non si può usare. Si scrive direttamente il file finale con `createWritable`, che sostituisce alla chiusura | l'atomicità è quella del browser, non la nostra; nessun file `.tmp-` nostro                                                                              |
| `rename` in `moveFile` e `moveFiled` (spostare un file)                     | copia, rilettura della copia, poi rimozione dell'originale                                                                                                                                                   | serve un'operazione nuova, «rimuovi», che oggi `FsBackend` non ha: vedi decisione 5                                                                      |
| `writeNew` (crea solo se non esiste, R403)                                  | non esiste una creazione esclusiva: «c'è già?» e poi scrittura                                                                                                                                               | resta una finestra tra controllo e scrittura; i file del registro hanno un `id` nuovo nel nome, quindi due scritture diverse non hanno lo stesso nome    |
| `moveIfHash` (piano 80)                                                     | leggere, controllare l'impronta, scrivere la copia, rileggerla, togliere l'originale                                                                                                                         | non è un passo solo: se la pagina si chiude a metà restano due copie (mai zero); stessa operazione «rimuovi»                                             |

Il piano deve provare ogni riga con un `FsBackend` finto del browser e, a mano, sulla cartella di prova in Dropbox.

### Percorsi che nel browser non esistono

- **Cartella del gruppo.** Il browser non dà il percorso, solo un oggetto «cartella» e il suo nome. L'oggetto si conserva in IndexedDB; in `groups` (piano 104) il campo `folder` diventa un identificativo interno più il nome della cartella, e a schermo si mostra solo il nome.
- **Impostazioni di questo computer.** Oggi in un file della cartella di configurazione; nel browser in `localStorage`, stesso schema. Valgono per quel browser e quel profilo: cancellare i dati di navigazione le azzera (la cartella va scelta di nuovo; i dati del gruppo non si toccano).
- **Cartella troppo larga** (`isTooBroadFolder`). Il browser rifiuta da sé le cartelle di sistema; per le altre vale il controllo che c'è già sul contenuto («non è una cartella di Robin»).
- **Permesso.** A ogni apertura la pagina chiede di confermare l'accesso con un clic («Riapri la cartella …»); Chrome dalla 122 offre «Consenti a ogni visita». Senza permesso si vede solo quella schermata.
- **File generati.** Excel e moduli Word si scrivono nella cartella come oggi (`writeNewFile`): nessuna finestra «Salva».
- **«Apri il file».** Oggi lo apre il sistema (`open_path`). Nel browser il PDF si apre in una scheda; per Excel e Word la pagina dice dove sta il file nella cartella e offre «Scarica una copia». «Apri la cartella» non c'è.

### Rete

La pagina ha una regola di sicurezza scritta dentro (`meta` CSP, perché Pages non lascia impostare intestazioni): `default-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'`, più stili e immagini come nel programma, `worker-src 'self'` per pdf.js e `blob:` dove serve ad aprire un file in una scheda. Quella del programma oggi ha `connect-src` per il solo canale interno di Tauri, che qui non c'è. Nessuna richiesta parte verso altri indirizzi. Un test del piano controlla che la regola sia nel file pubblicato.

## Cosa funziona nella prima versione

| Funzione                                                                                             | Oggi passa da                  | Nel browser                         |
| ---------------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------- |
| Tutte le schermate, i calcoli, il conguaglio, gli Excel generati, i moduli, le Notifiche e l'annullo | motore in TypeScript           | sì                                  |
| Confermare bollette e movimenti già letti da un altro (Da rivedere)                                  | dati della cartella            | sì                                  |
| Archiviare il PDF alla conferma                                                                      | `move_pdf`                     | sì, con la differenza scritta sopra |
| «Aggiungi bolletta» a mano con il suo PDF, «Collega il PDF»                                          | `pick_pdfs`                    | sì, con la scelta file del browser  |
| «Importa modelli» (file Word)                                                                        | `pick_pdfs` con `word`         | sì, con la scelta file del browser  |
| Excel e moduli generati                                                                              | `writeNewFile` nella cartella  | sì                                  |
| Vedere un PDF nell'app                                                                               | pdf.js                         | sì                                  |
| **Leggere una bolletta nuova**                                                                       | `read_bill_pdf` (Python)       | **no**                              |
| **«Importa estratto conto»**                                                                         | `pick_statement` (Python)      | **no**                              |
| **«Importa annualità conclusa»**                                                                     | `pick_statement` (Python)      | **no**                              |
| **Testo dei file da sistemare, ricevute lette dal testo**                                            | `read_file_text` (Python, OCR) | **no**                              |
| Aggiornamenti                                                                                        | plugin di Tauri                | non servono                         |

Le voci «no» restano visibili ma spente, con una riga: «Dal browser non si può: si fa dal programma installato.» In pratica user2 controlla, conferma, corregge e chiude; le letture di bollette ed estratti le fa chi ha il programma (oggi user1).

Portare il lettore nel browser è un progetto successivo: Pyodide ha una licenza da verificare (forse MPL, oggi vietata), l'alternativa è riscrivere le letture in TypeScript.

## Rischi

- **Chi pubblica la pagina può leggere la cartella di chi la apre.** Il programma installato verifica la firma di ogni aggiornamento; una pagina no. La protezione è solo l'account GitHub di user1 e l'approvazione nell'ambiente `release`. È più debole di oggi e va accettata sapendolo.
- **Computer dell'organizzazione.** I dati stanno già lì con Dropbox; la pagina non aggiunge copie, ma la cronologia e la memoria del browser sono dell'organizzazione.
- **Due programmi sulla stessa cartella.** Già previsto (revisioni dei record, copie in conflitto di Dropbox). La pagina è più lenta a scrivere: la finestra di conflitto è più larga.
- **Garanzie sui file più deboli** (tabella sopra). Nessuna porta a perdere un dato; la peggiore lascia un PDF doppio.

## Decisioni di user1

1. Attivare Pages sul repository per il passo 0 (impostazione del repository).
2. Modifica al workflow di rilascio per pubblicare la pagina a ogni versione.
3. Accettare che nella prima versione le letture (bollette, estratti conto, annualità, file da sistemare) restino del programma installato.
4. Accettare il rischio della pagina non firmata.
5. Permettere alla pagina di rimuovere un file dopo averlo copiato e riletto, cioè di fare uno spostamento in due tempi. Il programma oggi non cancella mai nulla: sposta con un'operazione sola del sistema. Senza questo permesso, nel browser «archivia il PDF» lascerebbe sempre l'originale accanto alla copia.

## Lasciato a chi costruisce

Nomi dei moduli, come escludere i `*-tauri.ts` dalla costruzione web, forma dell'identificativo della cartella, testi delle schermate nuove (da far vedere a user1 prima), aggiornamento della Guida.
