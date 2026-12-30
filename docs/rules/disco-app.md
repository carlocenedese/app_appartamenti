# Accesso al disco dall'app desktop (esito della prova, piano 6, task 1)

Data: 13 novembre 2026. Scopo: l'app deve leggere e scrivere solo la cartella di lavoro che
l'utente sceglie nel dialogo, con i permessi minimi, anche dopo un riavvio.

## Scelta

Tre plugin ufficiali di Tauri 2, licenza `Apache-2.0 OR MIT` (ammessa):

| Plugin                         | Cargo (`Cargo.toml`) | npm (`apps/desktop/package.json`)   | Pubblicato         |
| ------------------------------ | -------------------- | ----------------------------------- | ------------------ |
| `tauri-plugin-fs`              | `=2.7.1`             | `@tauri-apps/plugin-fs` `2.7.1`     | 14 ottobre 2026    |
| `tauri-plugin-dialog`          | `=2.8.4`             | `@tauri-apps/plugin-dialog` `2.8.4` | 27-28 ottobre 2026 |
| `tauri-plugin-persisted-scope` | `=2.4.2`             | (nessun pacchetto npm: solo Rust)   | 14 ottobre 2026    |

`persisted-scope` 2.4.3 (10 novembre 2026) non ha ancora due settimane: si usa 2.4.2.

In `src/lib.rs` i plugin sono solo registrati, nell'ordine fs, dialog, persisted-scope
(persisted-scope legge l'ambito del plugin fs all'avvio). Comando Rust proprio `read_bill_pdf`
(piano 23), che avvia il lettore Python incluso solo su un PDF e una cartella dei profili consentiti
dall'ambito del plugin fs (`FsExt::try_fs_scope()` e `is_allowed`), cioè dentro la cartella scelta.
Senza `AppManifest` in `build.rs` i comandi propri non hanno voci nei permessi.

File scelti fuori dalla cartella del gruppo (piano 94, R521): i comandi propri `pick_pdfs` e
`pick_statement` aprono da Rust la finestra del sistema, sopra la finestra dell'app (`set_parent`).
`pick_pdfs` serve a «Importa da un'altra cartella» (più PDF) e a «Aggiungi bolletta» e «Collega il
PDF» (uno): legge ogni file scelto (al massimo 30 MB, 200 MB in tutto, solo se comincia con
`%PDF-`) e dà alla finestra solo nome e byte, in un corpo binario (`tauri::ipc::Response`).
`pick_statement` serve a «Importa estratto conto» (piano 71): accetta solo un `.xlsx`, ne legge i
byte, fa leggere le righe al lettore Python incluso e rilegge i byte (un file cambiato nel frattempo
è rifiutato); dà alla finestra nome, tabella e byte. Con `excel: true` serve anche a «Importa
annualità conclusa» (piano 95, R522): stesso controllo, il dialogo dice «Excel» e la finestra riceve
solo nome e tabella, senza i byte, che Robin non tiene. Il dialogo aperto da Rust non aggiunge niente
all'ambito del plugin fs (in `tauri-plugin-dialog` 2.8.4 `allow_file` e `allow_directory` sono
chiamati solo dal comando `open` di `src/commands.rs`, non da `DialogExt`), quindi persisted-scope
non salva nessun percorso: Robin non salva la cartella scelta da nessuna parte (dati, impostazioni,
registro, log). Non scrivono, non spostano e non cancellano; la copia in `Da_smistare` la fa la
finestra con `writeNewFile`, mai sopra un altro file. Nessun permesso nuovo; il comando
`read_statement_table`, che leggeva l'estratto dentro l'ambito, non c'è più, e la finestra `open`
del plugin serve solo a scegliere la cartella del gruppo. I file scelti prima del piano 94 con
quella finestra (PDF di «Aggiungi bolletta», XLSX dell'estratto) restano nell'ambito salvato da
persisted-scope, che non ha una revoca; Robin non li usa più.

Dentro la cartella del gruppo Robin legge e scrive solo la sua struttura, mai le cartelle dei
proprietari (`billsFolder`, `rentFolder`), nemmeno per i modelli Word: questi si cercano solo in
`Modelli` (R521, risposta (b)); `apps/desktop/test/owners-folders.test.ts` lo controlla. «Importa
modelli» usa `pick_pdfs` con `word: true`: filtro `.docx`, solo file che cominciano con
`PK\x03\x04`, stessi limiti; la copia in `Modelli` la fa la finestra con `writeNewFile`.

Aprire con l'app del sistema (piano 79, R503): il comando proprio `open_path` controlla il percorso
come `read_bill_pdf` (assoluto, esiste, link risolti, dentro l'ambito del plugin fs) e accetta solo
un `.pdf`, un `.xlsx` o una cartella che non è un pacchetto di macOS (ha `Contents/Info.plist`,
qualunque sia l'estensione); poi chiama la funzione
`tauri_plugin_opener::open_path` del plugin ufficiale `tauri-plugin-opener` `=2.7.3`
(Apache-2.0 OR MIT, 10 novembre 2026). Su macOS una cartella si apre con il Finder (`open -a
Finder`) e non con l'app predefinita del suo tipo. Un percorso di rete di Windows
(`\\?\UNC\server\share\…` da `canonicalize`) passa come `\\server\share\…`. Il plugin non è registrato in `lib.rs`: i suoi comandi
(`open_url`, `open_path`, `reveal_item_in_dir`) non sono raggiungibili dalla finestra, nessun
permesso `opener:*` e nessun pacchetto npm.

Spostare il PDF di una bolletta (piano 80, R504): il comando proprio `move_pdf` controlla l'origine
(un `.pdf` che c'è, dentro l'ambito dopo aver risolto i link, sul percorso reale non accorciato,
la forma che l'ambito tiene anche per un disco mappato o di rete) e l'arrivo (un nome semplice
`.pdf` che anche Windows accetta, senza `:`, in una cartella che c'è, dentro l'ambito; le cartelle
le crea prima il plugin fs),
legge il file e ne confronta lo SHA-256 (`sha2` `=0.10.9`, già nel `Cargo.lock`) con l'impronta
della bolletta, prenota il nome con `create_new` e rinomina: mai sopra un altro file, niente
cancellato (un rinomina fallito lascia il file vuoto, come `moveFile`). Lettura e spostamento
avvengono in un comando solo; resta la finestra di pochi microsecondi tra la lettura e il rinomina
(un file scambiato all'origine si sposterebbe, qualcosa scritto nel file vuoto prenotato verrebbe
sostituito).

Mettere nel Cestino un PDF rimasto in `Da_smistare` (R610): il comando proprio `trash_pdf`
(`trash_pdf.rs`) riceve il PDF, la copia archiviata e l'impronta, e nello stesso comando, subito
prima, controlla: nessuno dei due è un link; tutti e due sono `.pdf` che ci sono, dentro l'ambito
dopo aver risolto i link; il primo è in `<gruppo>/<appartamento>/Da_smistare/`, la copia in
`<gruppo>/<appartamento>/Bollette/…` dello stesso gruppo, mai in `_app` o `Riservato_proprietari`;
non sono lo stesso file (nemmeno un hard link, `same-file`); la copia non è vuota e ha
quell'impronta; il PDF ha quell'impronta. A ogni dubbio o errore il file resta. Il Cestino: su macOS
`NSFileManager trashItemAtURL` (niente Finder, quindi nessun permesso da chiedere; senza Cestino sul
disco dà errore), su Windows `IFileOperation`, fermato in `PreDeleteItem` quando Windows non
metterebbe il file nel Cestino (per esempio un disco di rete). L'app non chiede mai una cancellazione definitiva.
Nessun pacchetto nuovo: `same-file` `=1.0.6`, `objc2-foundation` `=0.3.2`, `windows` e
`windows-core` `=0.62.2` erano già nel `Cargo.lock`. Nessun permesso nuovo. Resta la finestra di
pochi microsecondi tra la lettura e il Cestino, da cui il file si riprende.
Mai alla prima lettura: l'app chiama il comando solo 10 minuti o più dopo che questo computer ha
visto quel file in quel posto (`leftovers` in `machine-settings.json`: impronte, mai nomi; se manca
o non si legge, il file conta come mai visto), e mai durante un annullo. I 10 minuti lasciano
arrivare tutto l'annullo fatto su un altro computer. Resta un caso: un computer rimasto più a lungo
senza sincronizzare può mettere nel Cestino la copia di `Da_smistare` mentre l'altro ha tolto quella
di `Bollette`. Un altro, ancora più raro: l'attesa vale per il posto e il contenuto, non per quel
file. Se il computer B ha visto il PDF rimasto, A lo mette nel Cestino e poi annulla la bolletta, e B
non ha fatto letture in mezzo, il PDF tornato con lo stesso nome può andare subito nel Cestino su B.
In tutti e due i casi il file è nel Cestino di quel computer, da dove si riprende.
Su Windows Microsoft documenta che un errore di `PreDeleteItem` annulla la cancellazione
(`IFileOperationProgressSink::PreDeleteItem`) e che il segno 0x80 vuol dire «Recycle on file delete,
if possible» (`TRANSFER_SOURCE_FLAGS`); non dice se Windows lo toglie per un file troppo grande, un
disco senza Cestino o un Cestino spento. Da provare lì prima di una versione.

## Permessi

`apps/desktop/src-tauri/capabilities/default.json`:

```json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "dialog:allow-open",
    "fs:allow-exists",
    "fs:allow-read-dir",
    "fs:allow-read-file",
    "fs:allow-rename",
    { "identifier": "fs:allow-mkdir", "allow": [{ "path": "$APPCONFIG" }] },
    {
      "identifier": "fs:allow-read-text-file",
      "allow": [{ "path": "$APPCONFIG/machine-settings.json" }]
    },
    {
      "identifier": "fs:allow-write-text-file",
      "allow": [{ "path": "$APPCONFIG/machine-settings.json" }]
    },
    "fs:allow-write-file"
  ]
}
```

- Nessun ambito statico (`scope`) e nessun `fs:default`: senza una cartella scelta il plugin dei
  file rifiuta ogni percorso. Nessun permesso di cancellare (`fs:allow-remove`): l'app non cancella
  mai (i record hanno `deleted`).
- `fs:allow-write-file` (piano 26, R403, approvato da user1 il 19 novembre 2026): abilita anche i
  comandi `open` e `write` del plugin (`write_file.toml`) e raggiunge la stessa cartella scelta di
  `write-text-file`, senza portata nuova. `TauriStore` lo usa solo con `createNew` (apertura
  `create_new`) per creare un Excel o un modulo, mai sopra un file che c'è già; il permesso in sé
  non impone `createNew`. Unica sostituzione (piano 90, R516): l'Excel di un conguaglio (inquilini
  o proprietari) rifatto da Robin; i byte del vecchio vanno prima in
  `_app/excel_versioni/<appartamento>/<periodo>/`, poi il nuovo si scrive in un file `.tmp-*`
  nuovo (`createNew`) nella stessa cartella delle versioni, che `rename` mette al suo posto (anche
  la versione passa da un file `.tmp-*`). Un `.tmp-*` lasciato da un errore resta solo in `_app`.
  Con lo stesso `rename`, `moveFile` (nome prenotato con `createNew`, mai sopra un file) sposta un
  file del registro vuoto o rovinato da `_app/journal` a `_app/journal-danneggiati`, solo quando la
  persona preme «Metti da parte» e il core lo giudica sicuro (STORE-4); se il nome è preso usa il
  successivo libero (`<nome>.2.json` … `.9.json`). Niente viene cancellato.
  Nessun permesso nuovo. Nell'elenco sopra restano omessi i permessi dell'aggiornamento
  (`updater:*`, `process:allow-restart`).
- Impostazioni della macchina (piano 6, task 6): `mkdir`, lettura e scrittura di testo hanno in più un
  ambito proprio, solo `$APPCONFIG` (mkdir) e `$APPCONFIG/machine-settings.json`; si somma a quello
  della cartella scelta a runtime. Non provato nell'app vera (vedi R84).
- `tauri.conf.json`, `plugins.fs`:
  - `requireLiteralLeadingDot: false`: altrimenti su macOS il modello `cartella/**` non comprende i
    nomi che iniziano con un punto, cioè i file temporanei `.tmp-*` della scrittura atomica.
    Effetto collaterale: dentro la cartella scelta sono raggiungibili anche gli altri file nascosti.
  - `scopeDroppedPaths: false`: un file o una cartella trascinati sulla finestra non entrano nei
    permessi (il valore predefinito è `true`, e persisted-scope li ricorderebbe per sempre).

## Come la cartella scelta entra nei permessi

1. `pickFolder()` (`apps/desktop/src/tauri-store.ts`) chiama
   `open({ directory: true, recursive: true, multiple: false })`.
2. Il comando `open` del plugin dialog, scelta la cartella, chiama
   `fs_scope.allow_directory(cartella, recursive)` sull'ambito del plugin fs
   (`plugins/dialog/src/commands.rs`, tag `dialog-v2.8.4`). Con `recursive: true` il modello è
   `cartella/**`, quindi anche le sottocartelle.
3. Ogni comando del plugin fs passa da `resolve_path` (`plugins/fs/src/commands.rs`, tag
   `fs-v2.7.1`), che accetta il percorso se lo consente l'ambito del comando **oppure** l'ambito di
   runtime (`fs_scope.scope.is_allowed`), dopo aver risolto i collegamenti simbolici. Quindi basta il
   permesso `fs:allow-<comando>` senza ambito statico.
4. persisted-scope ascolta le modifiche dell'ambito e le salva in `.persisted-scope` nella cartella
   dati dell'app (`app_data_dir`); all'avvio le rimette (`plugins/persisted-scope/src/lib.rs`, tag
   `persisted-scope-v2.4.2`). Così la cartella resta autorizzata dopo il riavvio.

## Che cosa è verificato

- Lettura del codice sorgente dei plugin ai tag indicati (via GitHub, `tauri-apps/plugins-workspace`)
  e del modulo `scope/fs.rs` di `tauri` 2.12.5: i passi 2, 3 e 4 qui sopra, i valori predefiniti di
  `requireLiteralLeadingDot` (`true` su Unix) e `scopeDroppedPaths` (`true`), i nomi dei permessi
  (`permissions/autogenerated/reference.md`).
- `rename` del plugin usa `std::fs::rename`, che sostituisce il file di destinazione anche su
  Windows: la scrittura atomica (file `.tmp-*` e rinomina) funziona come in `FsStore`.
- Licenze: `Apache-2.0 OR MIT` per i tre crate (Cargo.toml del workspace dei plugin) e per i due
  pacchetti npm (`npm view`). Le dipendenze Rust nuove dirette sono `rfd` 0.17 (MIT), `bincode` 1
  (MIT), `aho-corasick` 1 (Unlicense OR MIT), oltre a crate già presenti nell'albero di Tauri.
- `TauriStore` con un file system finto in memoria: gli stessi casi dei test di `FsStore`
  (`apps/desktop/test/tauri-store.test.ts`).

## Che cosa NON è verificato

- **Nessuna prova vera dell'app.** Rust non c'è in locale (`cargo: command not found`, decisione
  R9): non sono state provate né la scelta della cartella, né la scrittura, né il riavvio. Va
  provato a mano su una build di CI (Windows e macOS): scegliere una cartella, creare un file,
  chiudere e riaprire l'app, rileggere il file senza riscegliere la cartella.
- **`Cargo.lock` aggiornato il 13 novembre 2026** da una build di `build.yml` senza `--locked` (artifact `cargo-lock`, 418 pacchetti, con i tre plugin). La prima build ha mostrato un errore che in locale non si vedeva: `tauri::generate_context!` legge la sezione `plugins` di `tauri.conf.json` con `serde_json`, ora tra le dipendenze (`=1.0.140`).
- **Licenze dell'albero Rust completo**: le controlla `cargo deny` solo in CI (dopo il punto sopra).
- persisted-scope salva i modelli già «escapati» e li rimette con `allow_directory`, che li escapa di
  nuovo; il plugin corregge i casi noti (`fix_pattern`), ma una cartella con `[`, `]`, `*` o `?` nel
  nome potrebbe non essere ritrovata dopo il riavvio. Non provato.
- macOS sandbox e «security-scoped bookmarks»: l'app non è in sandbox (non passa dall'App Store),
  quindi non servono; se un giorno lo fosse, persisted-scope non basta.

## Limiti accettati

- Il plugin fs non chiama `fsync`: dopo un'interruzione di corrente subito dopo la rinomina, su
  alcuni file system il file potrebbe restare vuoto o vecchio. `FsStore` invece sincronizza.
- Una rinomina fallita lascia il file `.tmp-*` (l'app non ha il permesso di cancellare); `list` lo
  nasconde, come per un processo interrotto.
- Ogni cartella scelta resta autorizzata per sempre (persisted-scope non ha una revoca); nessuna
  cartella fuori da quelle scelte è raggiungibile.

## Ripiego concordato (se la prova su CI non regge)

Se la cartella scelta non risulta scrivibile o non resta autorizzata dopo il riavvio: un piccolo
insieme di comandi Rust propri (leggere, scrivere in modo atomico con `sync_all`, elencare,
leggere byte), limitati alla cartella salvata nelle impostazioni della macchina, al posto del
plugin fs. `TauriStore` cambia solo il `FsBackend`; si prova solo in CI.
