# File da sistemare nella cartella dell'inquilino (design)

Approvato da user1 l'8 dicembre 2026.

8 dicembre 2026. Richiesta di user1 durante la prova sulla copia (dopo il piano 75, R497 e R498).

## Intento

I proprietari mettono a mano nella cartella dell'inquilino i documenti che tornano firmati: a volte come PDF esportato, a volte come scansione dal telefono, con nomi non sempre coerenti (`scan0012.pdf`, un refuso come `_fimato`). Oggi Robin riconosce un firmato solo dal nome (`…firmat….pdf`, R495) e solo per il modulo della caparra. Un file con un nome sbagliato resta invisibile e l'avviso «modulo firmato mancante» non si spegne.

user1 vuole che Robin:

- segnali ogni file nuovo con un nome che non segue lo schema;
- proponga come rinominarlo, con suggerimenti quando capisce di quale documento è la copia, altrimenti con le istruzioni del nome giusto;
- valga per ogni documento che deve avere anche una versione firmata, non solo per la caparra.

## Obiettivi

- Nella scheda dell'inquilino, un riquadro «File da sistemare» con i file non riconosciuti e, per ciascuno, i nomi suggeriti e la scelta «Non è un modulo».
- Rinominare in un clic, nella stessa cartella, senza sovrascrivere, annullabile da Notifiche.
- Riconoscere di quale modulo è la copia dal testo del file: PDF con testo e scansioni (OCR).
- Uno stato «firmato» per ogni modulo che lo richiede, con il suo avviso.
- Nella Home, nella riga «Inquilini e contratti di …», il conteggio «N file da sistemare».

## Non obiettivi

- Le cartelle `Contratto` e `Moduli e file` dell'anno (dopo, se serve).
- Spostare file tra cartelle, cancellare file, toccare file non scelti dall'utente.
- Riconoscere il contenuto per scopi diversi dal nome (dati della persona, importi).
- OCR su Windows (rimandato per le licenze, `docs/rules/ocr-licenze.md`).

## Anti-obiettivi

- Avvisi su file che vanno bene così (ricevute di bonifico, foto dei documenti, screenshot): un riquadro sempre pieno diventa rumore e si ignora.
- Rinominare da solo, senza una scelta dell'utente.
- Scrivere nel repository, nei log o nei messaggi il testo letto dai file (dati personali).
- Rallentare la Home: la lettura del testo non parte all'apertura della Home.

## Vincoli

- Le cartelle sono nel Dropbox dei proprietari: Robin non cancella mai; rinominare è uno spostamento nella stessa cartella che fallisce se il nome esiste (`moveFileNoOverwrite` di `packages/store-fs`, o l'equivalente di `TauriStore`).
- `packages/core` resta puro: il confronto dei testi può stare nel core (funzione pura su stringhe), la lettura dei file no.
- Lettura dei PDF solo con il Python incluso (`bollette_pdf`, `pdfminer.six`, OCR su macOS); nessuna nuova dipendenza.
- Dati: un record per file deciso (vedi sotto), con `id`, `v`, `rev`; nessuna cancellazione dal disco.
- Testi dell'interfaccia in italiano; nomi nel codice in inglese.

## Lo schema del nome (già in vigore, R496)

`<AAAAMMGG>_<Nome>__<modulo>.docx|pdf`, con `<modulo>` tra `promessa`, `subentro`, `cauzione_conferma`, `impegno_canone`, `aumento_prezzi`, `conferma_disdetta`, `restituzione`, `contratto`. La versione firmata aggiunge `_firmato` prima di `.pdf`: `20260926_Persona uno__cauzione_conferma_firmato.pdf`. Un PDF con lo stesso nome del modulo senza `_firmato` è il modulo da far firmare (R498).

Riconosciuti senza domande: i file con questo schema, i firmati con `firmat` nel nome (R495, anche i vecchi `…_firmato.pdf` dei proprietari), e i file già decisi.

## Approcci considerati

1. **Solo dal nome:** suggerimenti da date e parole del nome e dai moduli presenti. Immediato, ma con `scan0012.pdf` non suggerisce nulla.
2. **Dal testo dei PDF con testo:** confronto con i moduli scritti da Robin. Buono per i PDF esportati; le scansioni ricadono sul nome.
3. **Come 2, più OCR per le scansioni:** riconosce anche le foto del modulo firmato; qualche secondo per scansione, solo su Mac.

**Scelto: 3** (user1, 8 dicembre: i firmati tornano sia come PDF esportati sia come scansioni). La lettura parte quando si apre la scheda dell'inquilino, in background, con il riquadro che mostra «Sto leggendo…» e poi i suggerimenti; il conteggio della Home usa solo i nomi.

## Come funziona

### Quali file

- In `Inquilini/<Nome>` della presenza (il `tenantFolder`), solo il primo livello.
- Solo PDF e Word (`.pdf`, `.docx`, `.doc`); immagini e altri file mai.
- Non segnalati: i file con lo schema, i firmati riconosciuti dal nome, i file già decisi (record), i file nascosti o temporanei (`.`, `~$`).

### Ricordare le decisioni

Un record per file deciso, legato alla presenza e al nome del file al momento della decisione: «non è un modulo» oppure «rinominato in …». Un file rinominato ha già il nome giusto e non torna; un file «non è un modulo» non torna finché ha lo stesso nome.

### Riconoscere la copia

- Testo del file: PDF con `pdfminer.six`; se una pagina non ha testo, OCR (macOS). Word: testo dal `.docx` (zip, `word/document.xml`).
- Testo dei candidati: i moduli `.docx` che Robin ha scritto nella cartella della presenza (stesso schema del nome).
- Somiglianza: parole in comune dopo la normalizzazione (minuscole, senza accenti e punteggiatura), pesata sulla lunghezza; soglia sotto la quale non si suggerisce nulla. Funzione pura nel core, con test.
- Firmato o no: un candidato riconosciuto dà due suggerimenti, «firmato» (`…_firmato.pdf`) e «da firmare» (stesso nome del modulo); il primo è in cima quando il file è una scansione o ha meno testo del modulo (firma a mano, timbri). L'utente sceglie sempre.

### Il riquadro nella scheda

```
File da sistemare
  scan0012.pdf
  ( ) È «Cauzione o conferma» firmato
      → 20260926_Persona uno__cauzione_conferma_firmato.pdf
  ( ) È «Cauzione o conferma» (da firmare)
      → 20260926_Persona uno__cauzione_conferma.pdf
  ( ) Non è un modulo
  [Rinomina]   Nome giusto: AAAAMMGG_Nome__modulo[_firmato].pdf
```

Senza un candidato riconosciuto: solo «Non è un modulo» e le istruzioni del nome giusto, con l'elenco dei moduli.

### Firmato per ogni modulo

Moduli che richiedono la firma (user1, 8 dicembre 2026): `promessa`, `subentro`, `cauzione_conferma`, `impegno_canone`, `conferma_disdetta`, `restituzione`. Non la richiede `aumento_prezzi` (comunicazione dei proprietari). `contratto`: fuori da questo lavoro (cartella `Contratto`).

Oggi la scheda ha «Modulo caparra» e «Modulo firmato» per la caparra (R495). Diventa una riga per ogni modulo presente nella cartella che richiede la firma: nome del modulo, data, «firmato: sì / manca», con la casella «Firmato ricevuto» per ciascuno. L'avviso della Home e dell'elenco (R497) conta i moduli senza firmato della presenza in corso.

### Home

Il codice `modulo:file-da-sistemare` si aggiunge ai conteggi come `modulo:firmato-mancante` (R497), nella stessa famiglia: «1 file da sistemare», livello «da fare».

## Scelte prese da Claude (da controllare)

- **File già presenti:** la prima volta che Robin guarda una cartella ricorda i file che ci sono e non li segnala; segnala solo quelli comparsi dopo. Così il riquadro non parte pieno di ricevute e foto vecchie.
- **Conteggio della Home:** solo dai nomi; un file nuovo senza schema conta finché non viene rinominato o segnato «Non è un modulo», anche se è una ricevuta.
- **Firmati di prima riconosciuti dal nome** (`…_firmato.pdf` senza schema): valgono per il modulo della caparra, come oggi (R495), e per nessun altro modulo. Nessuna presenza oggi in ordine torna in avviso.
- **Più moduli dello stesso tipo:** serve il firmato solo dell'ultimo di ogni tipo (per data nel nome).
- **Avviso:** conta le presenze, come R497 («modulo firmato mancante» se almeno un modulo della presenza non ha il firmato).
- **Spunte «Firmato ricevuto» di oggi:** diventano la spunta del modulo della caparra (`cauzione_conferma` o `subentro`); il record passa da una data per presenza a una data per modulo, con `DATA_FORMAT` che sale.
- **Contratto:** sta in `<anno>/Contratto`, fuori da questo lavoro: niente riga «firmato» per il contratto per ora.

## Lasciato a chi costruisce

- La soglia di somiglianza e il peso, tarati sui moduli di esempio (fixture anonimizzate) e su una scansione finta.
- Il comando Python per estrarre solo il testo (nuovo sotto-comando di `bollette_pdf` accanto a `extract` e `table`) e il comando Rust che lo chiama, con gli stessi controlli di percorso di `read_bill_pdf`.
- Dove salvare il testo letto per non rileggere lo stesso file (in memoria per la sessione è sufficiente).
- Il nome e lo schema del record delle decisioni; `DATA_FORMAT` sale.
