# Piano 71: importare un estratto conto da Robin (5 dicembre 2026)

**Obiettivo:** importare il file «Lista operazioni» della banca (XLSX) da Robin. Oggi si fa solo
con `pnpm estratti importa`. Trovato nella prova di Robin sulla copia (piano 70).

**Scelte di user1 (5 dicembre 2026):**
- Il pulsante «Importa estratto conto» sta in «Da rivedere · Movimenti». Dopo l'importazione i
  movimenti compaiono lì sotto, da confermare.
- Se l'appartamento non ha un conto, il pannello chiede l'IBAN e crea il conto. Dalle volte
  successive non lo chiede più.

Ruling R484.

## Scelte

- **Pannello** (come «Aggiungi inquilino»):
  - si sceglie l'appartamento, poi il file con la finestra di sistema (XLSX);
  - l'IBAN si chiede solo se l'appartamento non ha un conto vivo;
  - con più conti si sceglie il conto.
- **Profilo della banca:** uno solo, `fixtures/bank/profilo-banca-lista-operazioni.json`, incluso
  nell'app. Si salva nel gruppo se manca o se è diverso. Niente profili scritti a mano.
- **Lettura:** un secondo comando Rust, `read_statement_table`, che lancia
  `python -I -m bollette_pdf table <file>`.
  - Usa le stesse protezioni di `read_bill_pdf`: il percorso deve essere nell'ambito dei file,
    con un tempo massimo e un limite di uscita.
  - Il file scelto con la finestra di sistema entra nell'ambito dei file in automatico.
  - Il core convalida la tabella con `StatementTableSchema`.
- **Core:** `importStatement` come la riga di comando. Il periodo, il conto e il numero di righe
  si leggono dal file (R482). Senza periodo nel file si rifiuta («serve il periodo»): nessuna
  data a mano dal pannello.
- **File originale:** una copia va in `Riservato_proprietari` (`suggestedPath`), con
  `writeNewFile`, mai sopra un file che c'è già. Se la copia non riesce, i movimenti restano
  importati e il messaggio lo dice.
- **Messaggi:**
  - ogni motivo di `ImportResult` ha le sue parole in italiano;
  - le righe trattenute (doppioni, non contabilizzate) si contano;
  - mai nomi di file, causali o IBAN nei messaggi o nei log.
- **Annullare:** l'importazione si annulla da Notifiche, come le altre operazioni del core. Da
  controllare che `notifications.ts` la conosca.

## Compiti

1. `apps/desktop/src-tauri`: comando `read_statement_table`, registrato, con i test Rust; nota in
   `docs/rules/disco-app.md` se serve.
2. `apps/desktop/src/statement-reader-tauri.ts`: il ponte con il comando, sostituibile nei test.
3. `apps/desktop/src/statement-import-data.ts`:
   - `importChoices` (appartamenti con i loro conti);
   - `importStatementFile` (profilo, conto con IBAN se manca, lettura, importazione, copia del
     file);
   - test sulla cartella in memoria con righe inventate.
4. `apps/desktop/src/statement-import.ts`: il pannello, collegato in `movements.ts` e
   `shell-demo.ts`. Test della vista.
5. Revisione, PR, unione. Prova in Robin sulla copia: l'IBAN lo scrive user1.
