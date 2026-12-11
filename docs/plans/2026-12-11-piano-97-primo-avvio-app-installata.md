# Piano 97: primo avvio e Home nell'app installata

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Obiettivo:** l'app installata (build di rilascio) apre il primo avvio con la veste Banca Indaco e poi la Home sulla cartella vera; oggi mostra solo «Robin, motore …» e gli aggiornamenti (R410).

**Architettura:** un modulo `boot.ts` decide all'avvio cosa mostrare, con `dev` e `isTauri` come argomenti (testabile in Node). Il primo avvio (`first-run.ts`) passa ai token e allo stile di `shell.css`/`tokens.css`, con il benvenuto in cinque pagine, i passi 01a/01b/01c e «Robin è pronto» (01d). I passi 2–5 di «Inizia da zero» riusano le schermate che esistono già nell'ossatura, guidati da una striscia «Primi passi».

**Tecnologie:** TypeScript strict, DOM puro, Vite, Tauri 2, vitest con happy-dom.

**Fonti:** `docs/spec.md` §2 («procedura guidata al primo avvio») e §36 («Primo avvio»); `docs/design/schermate/README.md` (01-1…01-5, 01a–01d); Figma «Robin · stile master», pagina «Schermate · Banca Indaco chiaro», nodi 62:3502, 62:3547, 62:3612, 62:3656, 62:3708 (benvenuto), 59:3435 (01a), 60:3451 (01b), 60:3503 (01c), 60:3550 (01d). Immagini di riferimento in scratchpad `figma-97/*.png` (passate nei brief).

## Vincoli globali

- `CLAUDE.md` del repository vale tutto: niente `node:*`/rete nel core, italiano a schermo, nomi in inglese nel codice, nessun dato reale, niente nomi di persone reali (user1, user2; negli esempi a schermo nomi inventati come Elena e Paolo, già usati).
- R-G7: nessuna somma nel front end; conteggi e righe «da fare» vengono dal core (`loadDashboard` e funzioni già esistenti).
- `DATA_FORMAT` resta 14: nessun nuovo campo nei record. Le impostazioni di questo computer (`machine-settings`) possono avere campi nuovi facoltativi.
- Le demo restano solo nelle build di sviluppo: `#utenze-demo`, `?prova`, `?stati`, i dati fissi nel browser. Nella build di rilascio non deve mai comparire un dato inventato.
- Regole interfaccia (memoria 27 nov): `*` sui campi obbligatori, finestra minima 1024, card cliccabili, negativi rossi, stati con icona e legenda. Tema chiaro di base, scuro dalle impostazioni; le illustrazioni del benvenuto hanno colori fissi (anche nel tema scuro restano su fondo chiaro dentro la card).
- Carattere di sistema, mai Inter.
- Illustrazioni: `apps/desktop/src/assets/benvenuto/benvenuto-1.svg` … `-5.svg`, già nel ramo (esportate da Figma, senza fondo). Si usano come `<img>` con `alt=""` (decorative: il titolo dice la funzione).

## Testi esatti (da Figma)

Benvenuto, card centrata, illustrazione, titolo, testo, pallini (5), «Salta» a sinistra (va alla 5), «Indietro» dalla 2 in poi, «Avanti» primario:
1. «Legge le bollette» — «Metti i PDF nella cartella Da_smistare. Robin trova fornitore, periodo e importo, e ti chiede di confermare solo quando qualcosa non torna.»
2. «Ti dice chi ha pagato» — «Carichi l'estratto conto e Robin abbina affitti e bollette ai movimenti. Mese per mese vedi chi è in regola.»
3. «Prepara il conguaglio» — «A fine annualità calcola quanto deve o riceve ogni inquilino, crea l'Excel e scrive il messaggio da mandare.»
4. «Ricorda le scadenze» — «IMU, registro e rate del condominio: Robin te le ricorda e cerca il pagamento nell'estratto conto.»
5. «Lavorate insieme, sulla stessa cartella» — «Robin salva tutto in una cartella condivisa. Niente account e niente servizi esterni; ogni modifica ha autore e motivo, e si può annullare.» Due pulsanti: «Inizia da zero» (primario, sotto «Crei il gruppo e il primo appartamento.») e «Apri una cartella di Robin» (secondario, sotto «Ritrovi appartamenti, inquilini, bollette e storico.»); «Indietro»; niente «Avanti».

01a: intestazione con il simbolo, «Crea il gruppo», sottotitolo «Prima volta con Robin»; barra dei passi «PASSO 1 DI 5 · GRUPPO E CARTELLA»; testo «Il gruppo è la cartella dove Robin salva tutto. Chi la condivide con te ne fa parte e vede gli stessi dati.»; campi «Nome del gruppo *», «Il tuo nome *» (aiuto «Lo vedono gli altri nel registro delle modifiche.»), «Cartella del gruppo *» con riga cartella e «Scegli» (aiuto «Scegli una cartella vuota dentro la cartella condivisa. Robin ci crea solo la sottocartella _app.»); «Avanti»; sotto «Hai già una cartella di Robin? Aprila».

01b: «Apri una cartella di Robin», sottotitolo «Ritrovi appartamenti, inquilini, bollette e storico»; «PASSO 1 DI 2 · CARTELLA»; «Indica la cartella di Robin, anche se è condivisa su Dropbox. Robin la riconosce da sola.»; «Cartella» con riga e «Cambia»; avviso verde «Trovato il gruppo «<nome>»» con riga «n appartamenti · n inquilini · aggiornato da <nome> <quando>»; gli avvisi della sola lettura esistenti con il tono di R417; «Indietro», «Avanti».

01c: «Chi sei?», sottotitolo «Gruppo «<nome>»»; «PASSO 2 DI 2 · CHI SEI»; «Serve per firmare le modifiche nel registro. Non è un account e non c'è password.»; righe persona (iniziale, nome, «ultima modifica …»), una selezionata con la spunta; «+ Sono un'altra persona» (apre il campo «Il tuo nome *»); «Indietro», «Apri Robin».

01d: «Robin è pronto», sottotitolo «Ecco cosa ha trovato nella cartella»; elenco: riga di riepilogo con segno verde («n appartamenti, n inquilini, storico dal AAAA-AA»; senza storico la parte finale manca), poi al massimo tre righe «da fare» della Home con il segno del livello e «Apri …»; sotto «Le stesse cose le ritrovi sulla Home. Le impostazioni della cartella sono in Impostazioni.»; «Vai alla Home».

## Review Focus

1. Build di rilascio senza cartella salvata, o con la cartella salvata che non si raggiunge (disco staccato, Dropbox non avviato): deve aprire il primo avvio o il messaggio «Non trovo la cartella di Robin» con «Scegli un'altra cartella», mai dati inventati né una pagina vuota.
2. Primo avvio interrotto a metà (app chiusa dopo «Avanti» del passo 1, prima che il gruppo sia scritto): al riavvio `pendingWorkspace` riprende con gli stessi id (comportamento esistente da non rompere).
3. Doppio clic su «Avanti»/«Apri Robin»: un solo gruppo, un solo utente (test esistente `a double click on «Continua» creates one user only` da adattare, non togliere).
4. «Salta» e «Lo faccio dopo» su ogni passo: si arriva sempre a «Robin è pronto» e alla Home, e al riavvio i passi saltati non ripartono da soli.
5. Tastiera: tutto il benvenuto e i passi si usano con Tab/Invio; il fuoco va al titolo a ogni cambio di pagina; i pallini non sono l'unico modo di sapere dove si è («1 di 5» per gli screen reader).

---

### Task 1: l'app installata apre il primo avvio o la Home

**File:** crea `apps/desktop/src/boot.ts`, `apps/desktop/test/boot.test.ts`; modifica `apps/desktop/src/main.ts`, `apps/desktop/src/shell-demo.ts` (solo l'ingresso e «Scegli un'altra cartella»).

**Interfacce:**
- Produce `type BootView = 'shell' | 'first-run' | 'first-run-other' | 'utenze-demo' | 'version'` e `function bootView(input: { dev: boolean; tauri: boolean; hash: string; folder: string | undefined }): BootView`.
- Regole: `#utenze-demo` solo se `dev`; `#primo-avvio-altra` → `first-run-other` (anche in rilascio, è «Scegli un'altra cartella»); `#primo-avvio` → `first-run` solo se `dev`; con `tauri` e hash `#/…` (ritorno dall'avvio, `onReady`) → `shell`; con `tauri` e nessun hash dell'ossatura → `first-run` **anche con la cartella salvata**: è il primo avvio che controlla la cartella salvata (troppo ampia, sola lettura, riparazioni, utente di questo computer presente nella cartella). Se la cartella salvata è scrivibile e l'utente c'è, il primo avvio chiama `onReady` da solo, senza mostrare «Gruppo pronto» né il benvenuto; altrimenti mostra i suoi messaggi come oggi. Senza `tauri`: in `dev` con hash `#/…` → `shell` (dati fissi o `?prova`), altrimenti `version`.
- La presenza («chi altro sta usando Robin», `writePresence` ogni minuto) oggi si ferma quando si passa all'ossatura (ricarica della pagina): l'ossatura con la cartella vera la scrive ogni minuto e la ferma all'uscita, come il primo avvio. Riusa la logica di `first-run.ts`, non duplicarla (estrai una funzione).
- `?stati` e `?prova` sono in `location.search`, non nell'hash: si legano a `dev` dentro `showShellDemo` (che riceve `dev` come argomento), e lì si testano.
- `main.ts` chiama `bootView` con `import.meta.env.DEV`, `isTauri()`, `location.hash` e la cartella delle impostazioni, e monta la vista. Il pannello aggiornamenti globale di `main.ts` resta solo per `version`: nell'ossatura gli aggiornamenti sono già in Impostazioni con il controllo all'avvio (verificare che il controllo all'avvio avvenga una volta sola anche nel primo avvio).
- `onReady` del primo avvio porta all'ossatura (`#/home`) e, per «Inizia da zero», avvia i primi passi (Task 4).

- [ ] Test che falliscono per ogni regola sopra, più: in rilascio `#/home` senza Tauri → `version`; `showShellDemo` con `dev: false` ignora `?stati` e `?prova` (nessun avviso o dato inventato); primo avvio con cartella salvata valida e utente presente → `onReady` senza alcuna schermata; con utente assente → «Chi sei?»; l'ossatura su disco scrive la presenza e la ferma.
- [ ] Codice, poi `pnpm --filter desktop build` (la build di Vite, non Tauri) con `--outDir` nello scratchpad: il bundle contiene «Crea il gruppo» e «Cose da fare» e non contiene «Torna ai dati fissi» fuori dai rami di sviluppo (se il tree-shaking non lo toglie, basta che non sia raggiungibile: dirlo nel rapporto).
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test`, commit.

### Task 2: primo avvio con la veste Banca Indaco (01a, 01b, 01c)

**File:** modifica `apps/desktop/src/first-run.ts`, `apps/desktop/test/first-run.test.ts`; crea `apps/desktop/src/first-run.css` (importa i token come `shell-demo.ts`); togli le regole `.first-run` da `style.css`.

**Interfacce:** `renderFirstRun(root, input)` resta con la stessa firma; `FirstRunInput` riceve in più `mode?: 'new' | 'join'` (dal benvenuto). Il tema si applica con `watchTheme` e il valore `theme` delle impostazioni (chiaro, scuro, «Come il computer»), come fa l'ossatura. Persone e «ultima modifica»: riusa ciò che usa `settings.ts:235` (`lastAt`); conteggi di 01b (appartamenti, inquilini) dal core, nessuna somma nel front end.

- [ ] Test: testi esatti di 01a/01b/01c; nel passo 1 di 01a la cartella si sceglie con «Scegli» prima di «Avanti» (prima il pulsante «Crea gruppo» apriva la scelta); «Avanti» senza cartella dice «Scegli la cartella del gruppo.»; campi vuoti danno l'errore sotto il campo; «Aprila» porta a 01b; «Cambia» riapre la scelta; avviso verde di 01b con i conteggi; tutti i test esistenti restano verdi con i testi nuovi (adattati, nessuno tolto).
- [ ] L'avviso giallo «Alcuni file sono solo online» si mostra solo se la lettura della cartella dà l'errore che già oggi lo indica (`FileAccessError` con quel motivo); se il core non lo distingue, **Ruling** nel rapporto e nessun avviso inventato.
- [ ] Stile: card centrata larga 440 px su fondo `neutri/fondo`, simbolo 40 px (`--simbolo-immagine`), barra dei passi a segmenti, pulsanti e campi con i token esistenti (`shell.css`), tema chiaro e scuro.
- [ ] lint, typecheck, test, commit.

### Task 3: benvenuto in cinque pagine e «Robin è pronto» (01-1…01-5, 01d)

**File:** crea `apps/desktop/src/welcome.ts`, `apps/desktop/test/welcome.test.ts`, `apps/desktop/src/ready.ts`, `apps/desktop/test/ready.test.ts`; modifica `first-run.ts` (entrata dal benvenuto, uscita su 01d).

**Interfacce:**
- `renderWelcome(root: HTMLElement, on: { start: () => void; open: () => void }): void` — cinque pagine, testi esatti sopra.
- `renderReady(root: HTMLElement, input: { summary: ReadySummary; todo: HomeTodoRow[]; onHome: () => void; onOpen: (hash: string) => void }): void` con `ReadySummary = { apartments: number; tenants: number; historyFrom?: string }`; righe «da fare» dalle stesse funzioni della Home (`home.ts`/`loadDashboard`), al massimo tre.
- Il benvenuto si mostra solo al primo avvio senza cartella salvata; non per `#primo-avvio-altra`.

- [ ] Test: pallini e «n di 5» per screen reader; «Salta» va alla 5; «Indietro» assente nella 1; «Avanti» assente nella 5; i due pulsanti della 5 chiamano `start`/`open`; il fuoco va al titolo; 01d con 0 appartamenti dice «0 appartamenti, 0 inquilini» senza storico; al massimo tre righe; «Vai alla Home» chiama `onHome`.
- [ ] lint, typecheck, test, commit.

### Task 4: «Inizia da zero», passi 2–5 con «Lo faccio dopo»

**File:** crea `apps/desktop/src/setup-steps.ts`, `apps/desktop/test/setup-steps.test.ts`; modifica `shell-demo.ts` (monta la striscia), `machine-settings.ts` (campo facoltativo `setupStep?: 2 | 3 | 4 | 5 | 'done'`).

**Scelta, in attesa della risposta di user1 (domanda dell'11 dicembre); raccomandazione:** in Figma è disegnato solo il passo 1. I passi 2–5 non hanno schermate proprie: dopo il passo 1 si entra nell'ossatura e una striscia in cima, nello stile della barra dei passi, guida le schermate che esistono già: 2 «Appartamento» → nuovo appartamento a passi (PR 205); 3 «Inquilini» → aggiungi inquilino dell'appartamento appena creato; 4 «Estratto conto» → importa estratto conto; 5 «Bollette» → blocco «prime bollette» della Home (piano 94) / «Apri la cartella Da_smistare». Ogni passo ha «Lo faccio dopo»; il passo si chiude da solo quando la cosa esiste (un appartamento, un inquilino, un movimento, una bolletta). Dopo il 5 (o l'ultimo «Lo faccio dopo») si mostra 01d. Costo se sbagliata: una striscia da togliere e quattro schermate da disegnare.

**Interfacce:** `setupStepView(step, facts: { apartments: number; tenants: number; movements: number; bills: number }): { title: string; action: { label: string; hash: string } } | 'next'`; i conteggi vengono dal core.

- [ ] Test: titoli «PASSO 2 DI 5 · APPARTAMENTO», «PASSO 3 DI 5 · INQUILINI», «PASSO 4 DI 5 · ESTRATTO CONTO», «PASSO 5 DI 5 · BOLLETTE»; «Lo faccio dopo» avanza e salva; un passo già fatto si salta; dopo il 5 → 01d e `setupStep: 'done'`; chi si unisce a un gruppo (01b/01c) non vede la striscia.
- [ ] lint, typecheck, test, commit.

### Task 5: chiusura

- [ ] **R524** in `docs/progress.md`: avvio dell'app installata (sostituisce la parte di R410 «L'app installata continua a mostrare versione e aggiornamenti»), primo avvio con la veste, benvenuto, passi 2–5 come striscia, avviso «solo online».
- [ ] `docs/design/schermate/README.md`: nota che 01a passi 2–5 sono la striscia e non hanno schermate in Figma.
- [ ] Prova nel browser (`#primo-avvio`, `?prova`) a 1024 e 1440, chiaro e scuro.
- [ ] Prova della build di rilascio (`tauri build --debug` no: serve la modalità rilascio, `tauri build` senza firma degli aggiornamenti o `vite build` + `cargo run --release`), con user1 al Mac: prima leggere `folder` nelle impostazioni di questo computer; se non è una cartella nello scratchpad, salvarne il valore e metterne una di prova, perché dopo il Task 1 l'app la apre senza chiedere. Due giri: senza cartella (benvenuto, crea gruppo in una cartella vuota nello scratchpad, Home) e con la cartella salvata (Home diretta). Poi ripristinare il valore salvato.
- [ ] `git add`, `pnpm data:check`, PR, unione con macOS e Windows verdi, pagina di avanzamento.
