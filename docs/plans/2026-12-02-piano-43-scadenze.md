# Piano 43: Scadenze e pagamenti (Figma 15)

Schermata «15 · Scadenze e pagamenti» del file «Robin · stile master». Pagina `#/scadenze` della barra laterale.

## Che cosa dà il core

- `loadScadenzario(store, { today })`: le voci (`PayableItem`) da tre fonti, con lo stato già deciso.
  - `imu`: una voce per gruppo di F24, anno e rata (`<gruppo>/<anno>/<rata>`), anche di più appartamenti.
  - `instalment`: le rate di condominio e gli avvisi TARI.
  - `payable`: le voci a mano (registro, bollo, cedolare, F24, altro).
- Stato: `da-pagare`, `in-scadenza` (finestra del core, 15 giorni se non impostata), `in-ritardo` (dal giorno dopo la scadenza), `pagata`.
- Controllo (`check`): `importo-diverso`, `da-riconciliare`, `importo-mancante`, `periodo-senza-estratto`.
- Scritture: `savePayable`, `setPayablePaid` (una data o un movimento), `repeatPayable`. Solo per le voci a mano.

## Due giri

1. **Lettura (questo piano):** elenco, filtri, legenda, stati di caricamento ed errore, dati di prova.
2. **Scritture (piano 44):** «Aggiungi voce», «Segna pagata», «Inserisci importo», «Modifica», «Ripeti». Fino ad allora i pulsanti non si mostrano.

## Che cosa si mostra

- Testata: titolo e una riga di spiegazione. Il selettore del tipo a destra.
- Filtro di stato a tre scelte: «Da fare» (predefinito: tutto ciò che non è pagato), «Pagate», «Tutte».
- Tabella: Voce, Scadenza, Importo, Stato (segno con legenda), Pagamento.
- Nota in fondo: Robin non compila l'F24.

### Voce

- Titolo, con la stessa forma delle Bollette (07):
  - `IMU · rata 2/2 2026`;
  - `Condominio · rata 2/3 2026-27`, `TARI · avviso 1/3 2026`;
  - voci a mano: «Imposta di registro», «Imposta di bollo», «Cedolare secca», «F24», «Altra voce», con l'anno di riferimento se c'è.
- Sotto: gli appartamenti e l'intestatario («a nome di …», senza genere). Un avviso di più appartamenti dice «avviso comune».
- Il tondo di categoria: imposte, condominio o TARI.

### Stato (R432: una forma, un significato)

| Caso, in quest'ordine | Segno | Parola |
| --- | --- | --- |
| pagata | spunta | Pagata |
| in ritardo | quadrato «!» | In ritardo |
| addebito di importo diverso (`importo-diverso`) | mezzo tondo | Importo diverso |
| F24 fuori tolleranza (`da-riconciliare`) | mezzo tondo | Da riconciliare |
| in scadenza | triangolo | In scadenza |
| manca l'importo (`importo-mancante`, o voce a mano senza importo) | triangolo | Importo da inserire |
| non ancora dovuta | tondo vuoto | Programmata |

Il ritardo vince su tutto, come nei livelli della Home; la differenza resta scritta nella colonna «Pagamento».

«Da pagare» resta la parola del Conguaglio, con il triangolo: qui una voce lontana non chiede niente, e si chiama «Programmata» (§30).

### Pagamento

- Pagata: «pagata il 16/06/2026».
- Con un controllo: una frase breve («addebito di importo diverso», «F24 diverso dall'atteso», «manca l'importo atteso»).
- `periodo-senza-estratto` si dice solo su una voce in ritardo («nessun estratto copre la scadenza»): per una data futura è sempre vero.
- Altrimenti «—».

## Che cosa non si mostra, e perché

- **Ricevuta** («Segna pagata con ricevuta»): il core segna pagata con una data o un movimento, senza allegato (R-G16).
- **Nome dell'amministratore** sotto la rata: non è nella voce.
- **TARI attesa senza data né importo** («gennaio 2027», «—»): una rata ha sempre data e importo.
- **«saldo» e «acconto»** dell'IMU: nomi fiscali; si scrive il numero della rata.
- **Selettore dell'anno** nella barra in alto: non c'è nella cornice.
- **Menu ⋯** e pulsanti di scrittura: piano 44.
- **Fine dei contratti** (`contractEnds`): sono già nella Home.

## File

- `apps/desktop/src/payables-data.ts`: righe dalla lista del core, con i nomi degli appartamenti e i dati delle rate; lettore dalla cartella.
- `apps/desktop/src/payables.ts`, `payables.css`: la vista.
- `apps/desktop/src/demo-data.ts`: `demoPayables`, costruito con `scadenzario` su dati inventati coerenti con Home e Bollette.
- `apps/desktop/src/shell-demo.ts`: la pagina `scadenze`.
- `apps/desktop/src/assets/bill-taxes.svg`: il segno della categoria imposte, da Figma.
- Test: `payables-data.test.ts`, `payables.test.ts`, `demo-data.test.ts`.

## Fatto quando

- La pagina mostra le voci della cartella con lo stato del core, e nel browser i dati di prova.
- Con i dati di prova c'è una sola voce in ritardo, di Vicolo del Pozzo 7, come dice la Home.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` verdi; confronto a 1440 e a 1024, nei due temi.
