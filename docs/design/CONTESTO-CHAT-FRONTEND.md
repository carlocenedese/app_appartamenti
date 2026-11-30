# Contesto per la chat che costruisce il front end di Robin

Incolla come primo messaggio: «Leggi docs/design/CONTESTO-CHAT-FRONTEND.md e lavora come descritto.»

Scritto il 30 novembre 2026 dalla chat grafica, dopo l'unione della PR #7 (schermate e regole del front end in `main`).

## Che cosa fai

Costruisci l'interfaccia vera di Robin in `apps/desktop` e la colleghi al back-end che esiste già in `packages/core` e nei comandi Tauri. Oggi l'app installata mostra solo il primo avvio, la versione e gli aggiornamenti: le schermate disegnate non sono ancora codice.

Lavora in un worktree nuovo creato da `main` e su un ramo per ogni esecuzione, mai su `main`. Prima di tutto leggi `CLAUDE.md`: le sue regole valgono anche qui (importi in centesimi, core puro, licenze, nessun dato reale, test con `TZ=Pacific/Auckland` e `TZ=America/Los_Angeles`, testi in italiano e nomi nel codice in inglese).

## Le fonti, in ordine di peso

1. **Figma «Robin · stile master»**: https://www.figma.com/design/opA0ze2GoaeMdNWvWKNuvI
   - «Schermate · Banca Indaco chiaro»: 52 schermate, con il prototipo cliccabile (sei flussi).
   - «Schermate · Banca Indaco scuro»: le stesse 52 schermate in tema scuro.
   - «Componenti»: i pezzi riusati.
   - «Banca moderna · Indaco»: la guida di stile.

   Se una schermata e un documento non coincidono, vale la schermata. Le note di user1 sono annotazioni Figma (`node.annotations`), non commenti. In Figma il carattere è Inter solo come segnaposto (vedi sotto).

2. **`docs/design/REGOLE-FRONTEND.md`**: token di colore chiaro e scuro, misure, caratteri, struttura della finestra, componenti, formati, accessibilità, comportamenti confermati, punti da decidere, cose non disegnate.
3. **`docs/design/schermate/README.md`**: che cosa mostra ogni schermata e a quale sezione della specifica risponde.
   - Immagini a 1024 px in `schermate/larghezza-1024/`.
   - Script dei collegamenti del prototipo: `schermate/prototipo-collegamenti.js`.
   - Revisione dei flussi: `schermate/revisione-flussi.md`.
4. **`docs/design/STATO-BACKEND.md`**: che cosa il core sa già fare e quali stati e codici del cruscotto esistono. È fermo al 20 novembre, quindi controlla le novità in `docs/progress.md` (le decisioni arrivano fino a R409) e in `docs/spec.md` §42.
5. **`docs/design/RICHIESTE-AL-BACKEND.md`**: R-G1…R-G8, dati che le schermate mostrano ma che il core non dà ancora. Nessuna ha ancora una risposta.

## Collegamenti che esistono già

- Comandi puri nel core, in `packages/core/src/commands/` (bollette, riconciliazione, estratti, contratti, condominio, tasse, periodi, documenti). Ricevono uno `Store`, l'orologio e il generatore di `id`.
- Archivio su disco: `FsStore` (`packages/store-fs`); nell'app passa da `apps/desktop/src/tauri-store.ts`.
- Lettura di un PDF: `readBillPdf` in `apps/desktop/src/pdf-reader-tauri.ts`. I rifiuti hanno un codice: `python-missing`, `timeout`, `invalid-json`, …
- Excel e moduli: `writeConguaglioExcel`, `writeTaxExcel` e `writeModulo` in `apps/desktop/src/documents.ts`. Ricevono `today` dal chiamante e non sovrascrivono mai un file.
- Primo avvio, utenze e collegamento delle utenze: `first-run.ts`, `supplies-view.ts`, `supply-link-view.ts`. Sono il modello da seguire per una vista con test (happy-dom).
- **R386 e R387**: le schermate non mostrano mai il campo `message` dei risultati, che è il testo della riga di comando. Costruiscono il loro testo italiano dal codice del rifiuto e dagli importi. Passano al core valori già tipizzati (centesimi, mesi `YYYY-MM`), mai testo da interpretare.

## Decisioni di user1 da rispettare

- **Nome e finestra**
  - Il nome mostrato è **Robin** (R-G1); oggi la finestra si chiama ancora «App Bollette».
  - Larghezza minima della finestra 1024 px, con `minWidth` e apertura a 1280 (R-G8, deciso il 26 novembre). Nessuna barra laterale a sole icone.
- **Veste e caratteri**
  - La veste è **Banca moderna · Indaco**, con tema chiaro e scuro.
  - Il carattere è quello del sistema: `system-ui, -apple-system, "Segoe UI", sans-serif` con `font-variant-numeric: tabular-nums`. Nessun font nel pacchetto e niente CDN.
- **Tema**
  - Le opzioni sono **Chiaro | Scuro | Come il computer**.
  - Al primo avvio il tema è Chiaro.
  - La scelta si salva sul computer, non nella cartella condivisa.
- **Tabelle e campi**
  - Gli stati sono solo icone. L'intestazione della colonna ha una «i» che mostra la legenda al passaggio del mouse.
  - I campi obbligatori hanno «_», più la nota «_ Campo obbligatorio» in fondo al blocco.
  - Ogni riga ha una sola azione.
- **Card e importi**
  - Le card si cliccano tutte intere, senza un link «Apri».
  - Gli importi negativi sono sempre rossi.
  - Le frazioni hanno sempre la barra: «4/4», «3/5 da saldare».
  - Un totale a cui manca un importo ancora da inserire mostra «—».
- **Conguaglio**
  - Ha due riquadri, «Da ricevere» e «Da restituire», senza un netto.
  - Quello che si deve restituire a chi esce torna con la caparra, una volta sola.
- **Impaginazione**
  - Scorrere in verticale va bene: niente colonne laterali messe solo per evitare lo scorrimento, niente cifre ripetute.
  - Le Impostazioni si aprono dalla riga dell'account in fondo alla barra laterale.
- **Comportamenti** (REGOLE-FRONTEND §7)
  - Il messaggio a comparsa sparisce da solo dopo 5 secondi.
  - La verifica di un campo parte quando si esce dal campo.
  - Animazioni da 150 a 300 ms, spente con «riduci movimento».
  - Bersagli di almeno 32 px nelle righe e 44 px per le azioni principali.
- **Mascotte**: il pettirosso compare solo negli avvisi e nelle illustrazioni del benvenuto; resta passivo e discreto.

## Che cosa non decidi da solo

- Regole di calcolo e di fiducia: si ferma e si chiede a user1. Sono ancora aperte:
  - il conguaglio provvisorio di chi esce nei mesi senza bolletta (stima o lascia fuori, REGOLE §8);
  - la cedolare attribuita all'appartamento (R-G7);
  - i livelli del cruscotto (R-G3);
  - i colori del cruscotto e dell'Excel.
- Se un dato disegnato non c'è nel core (R-G2…R-G7), non va inventato. La schermata lo nasconde o mostra lo stato vuoto, e si apre la richiesta al core, con il piano e la revisione come prevede `CLAUDE.md`.
- I testi dei suggerimenti sui passi 1–3 del subentro sono provvisori.
- Il framework dell'interfaccia: oggi l'app è TypeScript senza framework, con Vite e Tauri 2. Per aggiungerne uno serve l'assenso di user1, con licenza ammessa e versione esatta.
- Le PR che toccano `.github/workflows` o i file di rilascio le approva user1.

## Da disegnare insieme quando servono

- Caricamento ed errore di ogni schermata: si segue il modello di 02c e 02d e gli stati della 21.
- I passi 2–5 di «Inizia da zero».
- Il prototipo esiste solo per le schermate chiare.

## Ordine di lavoro proposto

Ogni pezzo segue il metodo di `CLAUDE.md`: piano in `docs/plans/`, test che falliscono, codice, `pnpm lint`, `pnpm typecheck`, `pnpm test`, revisore distinto, PR. Le PR si uniscono quando la CI è verde, a mano, perché nel repository l'unione automatica è spenta.

1. **Ossatura**: token CSS chiaro e scuro presi da REGOLE §1, scelta del tema, finestra (R-G1, R-G8), barra laterale, barra in alto, briciole e schede dell'appartamento.2. **Home (02)** con caricamento (02c) ed errore (02d); stati comuni (21): sola lettura, cartella da riparare, versione da tenere.
2. **Da rivedere · Documenti (03)** con `readBillPdf`, poi **Movimenti (04)** con la riconciliazione.
3. **Appartamenti (05)** e le schede: **Bollette (07)**, **Conguaglio (08)** con Excel, **Inquilini (09)**, **Scheda inquilino (10)**.
4. **Scadenze (15)**, **Saldo tra conti (16)**, **Tasse (17)**, **Impostazioni (18)**.
5. **Subentro (14.x)** e **Aggiungi appartamento (20.x)**.
6. Ultimi: **Storico (12)**, **Ricerca (19)** e **operazioni recenti** (R-G4, R-G5, R-G7), quando il core ha i dati.

Per ogni schermata finita: confronto a 1440 e a 1024 con la schermata Figma, nei due temi.
