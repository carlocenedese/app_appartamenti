# Stato del back-end per la chat grafica (aggiornato dal coordinatore)

Aggiornato il 20 novembre 2026, dopo le PR #74–#87.

## In main

Tutto il back-end deciso da user1 fino al 19 novembre:

- piani 3–19 e revisione del 18 novembre (vedi la versione precedente di questo file nella cronologia);
- biforcazioni: un record modificato su due computer si segnala e si sceglie la versione da tenere (#74);
- regole di calcolo B1–B3 e F4 (#76): mai «presunta pagata», solo «da verificare»; bolletta divisa per giorni; TARI di dicembre dentro il periodo;
- chiusura del periodo e caparra (#77): stati chiuso / inviato / saldato per inquilino, riapertura con data e motivo, conguaglio supplementare, trattenute dalla caparra;
- posti vuoti divisi tra gli inquilini presenti (#78): un mese senza inquilini resta alla proprietà, riga «Mesi senza inquilini»; i periodi chiusi prima restano divisi per posti;
- canone non incassato, «valido dal» per posti letto e pesi TARI, forfait verificato (#81);
- regole B5, F7, F9, F12, H5 e conferma in blocco di un anno passato (#83);
- formato dei dati 6;
- aggiornamenti firmati con password e chiave pubblica nell'app (#85, #86);
- Excel leggibili (#87): larghezza delle colonne, intestazione e totali in grassetto, intestazione e colonne dei nomi bloccate, «Generato il gg/mm/aaaa» in fondo a ogni foglio. Nessun colore: lo stile dell'Excel segue la veste scelta.

## Le schermate ora si possono collegare

I tre lavori di back-end per le schermate (decisione C1 di user1) sono fatti:

1. **Leggere una bolletta PDF dall'app** (#80): `readBillPdf` in `apps/desktop/src/pdf-reader-tauri.ts`, comando Tauri `read_bill_pdf`. Errori con codice (`python-missing`, `timeout`, `exit-code`, `invalid-json`, `path-forbidden`, …) e messaggio italiano senza percorsi.
2. **Tutti i comandi della riga di comando dal core** (#82): funzioni pure in `packages/core/src/commands/` (bollette, riconciliazione, contratti, condominio, tasse, periodi, documenti) che ricevono uno `Store`, l'orologio e il generatore di id.
3. **Scrivere Excel e moduli dall'app** (#84): `writeConguaglioExcel`, `writeTaxExcel`, `writeModulo` in `apps/desktop/src/documents.ts`; dalla #87 tutte e tre ricevono `today` (la data di oggi) dal chiamante. Mai sovrascrivere; rifiuti con codice (`file-exists`, `write-interrupted` con il file da cancellare, `file-access`, `template-too-large`, …).

**Regola per i testi (R387):** il campo `message` dei risultati è il testo della riga di comando (cita opzioni come `--supplementare`). Le schermate **non lo mostrano**: costruiscono il loro testo dal codice del rifiuto e dagli importi. Gli importi arrivano in centesimi; le schermate passano valori già tipizzati (centesimi, mesi `YYYY-MM`), non testo da interpretare (R386).

L'app installata oggi mostra ancora solo versione e aggiornamenti: il collegamento delle schermate è il prossimo lavoro, quando i disegni sono pronti.

## Stati che una schermata deve saper mostrare

- Cartella in sola lettura (dati di un formato più nuovo, «aggiornare l'app»); cartella «da riparare»; file che non si leggono (copie di conflitto).
- Record modificato in due posti: «scegli la versione da tenere».
- Periodo: provvisorio / chiuso / inviato (con data) / saldato per inquilino / riaperto (data e motivo); «dati cambiati dopo la chiusura»; conguaglio supplementare (anche a credito dell'inquilino).
- Voci «da verificare» (mai «presunta pagata»); conferma a mano di una voce o di un anno intero (numero e somma attesa).
- Canone non incassato dopo una riapertura: riga per inquilino e mese, segno richiesto / saldato / non recuperabile.
- Canone versato in più: proposta dei mesi che coprirebbe (prima o dopo, anche più mesi), da confermare; credito «da rimborsare» se non copre nessun mese.
- Forfait «da verificare» e il suo esito: rimborso / credito / erano gli stessi soldi.
- «Mesi senza inquilini» (quota della proprietà); sulle chiusure vecchie la riga si chiama ancora «Posti vuoti (proprietà)».
- Presenza aperta oltre la fine dell'ultimo contratto, o senza contratto.
- Allarme consumi giallo e rosso, «soglie non impostate».

### Codici del cruscotto legati al conguaglio e alle presenze

`conguaglio:da-inviare`, `conguaglio:da-saldare`, `conguaglio:supplementare`, `conguaglio:differenza-da-saldare`, `conguaglio:dati-cambiati`, `conguaglio:non-calcolabile`, `conguaglio:voci-in-attesa`, `conguaglio:forfait-da-verificare`, `conguaglio:canone-non-incassato`, `conguaglio:mesi-senza-inquilini`, `presenza:oltre-il-contratto`, `condominio:recupero-oltre-spesa`, `tasse:stima-mancante` (più quelli già elencati prima: documenti da rivedere, movimenti senza uso, scadenze, contratti, caparre, consumi). I livelli del cruscotto sono decisi (R476, variante A): rosso solo per ciò che ha la data passata; sono in `apps/desktop/src/home-model.ts`.

## Che cosa l'interfaccia può mostrare (dati già esistenti)

- Appartamenti, posti letto e pesi TARI con «valido dal», presenze, contratti con storico del canone e note (anche quella dello scambio di posto), subentri.
- Utenze con i codici POD e PDR (anche sull'appartamento) e i pesi per appartamento.
- Movimenti con stato di riconciliazione; esclusione con motivo, anche «privato».
- Bollette e avvisi TARI importati, con il PDF archiviato.
- Scadenzario, tabella tasse per contribuente, caparra e prospetto di restituzione, stima e rate del condominio (esercizio «2026-27» o «2026»), rubrica.
- Impostazioni: tolleranza IMU, soglie dei consumi, aggiornamenti.

## Ancora aperto

Colori del cruscotto e dell'Excel (dopo la scelta della veste); PDF dei moduli; scrittura sicura con file temporaneo (oggi un'interruzione dà `write-interrupted`). Registro completo delle decisioni: `git show main:docs/progress.md` (fino a R408) e `docs/spec.md` §42.
