# Piano 45: cartella di prova nel browser

Chiesto da user1 il 2 dicembre 2026 («Prima l'app vera», scelta «Nel browser, core vero»). Su questo computer non c'è Rust, quindi l'app Tauri di sviluppo non si può avviare. Il piano 44 resta quello delle scritture della schermata 15.

## Che cosa si vuole

Provare i salvataggi veri senza installare niente: lo stesso codice che l'app usa con una cartella (lettura, scritture, registro, «Annulla»), su una cartella tenuta in memoria e riempita con dati inventati.

## Come

- La cornice ha già un solo punto in cui passa dai dati inventati alla cartella: il blocco di `shell-demo.ts` che costruisce lo `store`. La cartella di prova è una seconda sorgente per quel blocco, non un altro insieme di viste inventate.
- `TauriStore` lavora su un `FsBackend`. I test usano `MemoryFs`: passa da `test/helpers` a `src` (i test lo importano da lì).
- `trial-folder.ts` (caricato solo nella versione di sviluppo, solo con `?prova` nell'indirizzo):
  - crea il gruppo con `createWorkspace`;
  - scrive i record inventati, ognuno controllato con lo schema del core (`recordSchemas`): gli stessi appartamenti e inquilini dei dati fissi (`demo-data.ts`);
  - mette due PDF finti in una `Da_smistare`, con la lettura che il lettore Python darebbe: uno si registra da solo, l'altro aspetta in «Da rivedere» senza scadenza;
  - mette un conto con un estratto e tre movimenti: un addebito che si abbina da solo a una bolletta, un bonifico di un inquilino da confermare, una spesa da escludere.
- Tre stati della cornice, un solo interruttore:
  - **cartella** (dentro l'app, con una cartella scelta);
  - **prova** (browser con `?prova`): cartella in memoria, avviso «quello che salvi resta finché non ricarichi la pagina», collegamento ai dati fissi;
  - **dati fissi** (browser senza `?prova`, come oggi): avviso con il collegamento alla cartella di prova.
- Un solo orologio: il giorno dei dati inventati (`DEMO_TODAY`) vale per «oggi» e per le scritture.

## Che cosa resta fuori

- L'anteprima del PDF e la lettura vera con Python: nel browser non ci sono.
- I file consegnati alla persona (Excel, messaggio salvato): finirebbero in memoria, dove nessuno li apre. Le due azioni lo dicono.
- Il conguaglio chiuso: si prova quando il core lo chiude da una schermata.
- Niente sul disco: ricaricare la pagina riporta la cartella all'inizio.

## Test

- Tutti i record seminati passano lo schema; `assessFolder` non trova niente.
- Ogni lettore (`Home`, affitti, bollette, conguaglio, inquilini, scadenze) dà `loaded` per ogni appartamento.
- Il caso segnalato da user1: il documento in attesa, senza scadenza, si conferma e compare nelle Bollette.
- All'apertura: una bolletta registrata da sola, un addebito abbinato da solo; restano un documento e due movimenti.
- Un bonifico confermato su un mese fa risultare quel mese incassato negli Affitti.

## Fatto quando

- `http://localhost:1420/?prova#/home` mostra la cartella di prova e i salvataggi si vedono nelle altre schede.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; la versione di produzione non contiene la cartella di prova.
