# Stato del back-end per la chat grafica (aggiornato dal coordinatore)

Aggiornato il 18 novembre 2026, dopo la revisione generale.

## In main

Piani 3c (uscite, giroconti, saldo tra conti), 3d (IMU), 5 e 5b (Excel inquilini e proprietari), 7 (contratti e storico canone), 8 (condominio e recuperi), 9 (scadenze e pagamenti), 10 e 13 (tasse e stime), 11 (subentro e uscita di un inquilino, controllo caparra), 12 (moduli Word dai modelli di user1), 14 (stima condominio e rubrica), 15 (importazione bolletta, cruscotto di sola lettura, confronto consumi), 16 e 16b (installer con Python incluso, aggiornamenti firmati, pannello «Aggiornamenti»), 17 (risposte di user1 del 17 novembre: soglie dei consumi, codici dell'appartamento, scheda riservata dell'inquilino), 18 (scambio di posto tra inquilini presenti), 19 (allarme consumi nell'importazione e nel cruscotto).

Revisione del 18 novembre (PR #62, #69, #70, #71, #72): sicurezza del rilascio, annullo, regole sui soldi, integrità dei dati, e le funzioni mancanti: rate del condominio, utenze, chiusura del periodo, conguaglio supplementare, impostazioni, controllo dei riferimenti, aiuto dei comandi.

## Importante per le schermate

- **L'app installata oggi mostra solo versione e aggiornamenti.** Tutto il resto funziona solo da riga di comando. Portare le funzioni dietro le schermate è un lavoro del back-end ancora da decidere con user1: le schermate si possono disegnare, ma non collegare.
- **Stati nuovi che una schermata deve saper mostrare:**
  - cartella in sola lettura perché scritta da una versione più nuova («aggiornare l'app»);
  - record modificato in due posti: serve una schermata «scegli la versione da tenere» (oggi esiste solo il comando);
  - cartella «da riparare» e file che non si leggono (copie di conflitto di Dropbox o iCloud);
  - periodo chiuso; «dati cambiati dopo la chiusura»; «serve un conguaglio supplementare»;
  - bolletta «presunta pagata» contro bolletta abbinata a un addebito proposto;
  - livelli giallo e rosso dell'allarme consumi, e «soglie non impostate».

## Che cosa l'interfaccia può mostrare (dati già esistenti)

- Appartamenti, posti letto, presenze, contratti e canoni, subentri, scambi di posto.
- Movimenti con stato di riconciliazione, documenti «da rivedere», bollette importate.
- Scadenzario con stati e controlli; tabella tasse per contribuente (in linea / discrepanza / da verificare, con il motivo).
- Caparra: non impostata / mancante / diversa / versata.
- Stima condominio con la fonte; rate del condominio per esercizio; rubrica contatti.
- Utenze dell'avviso TARI comune con i pesi per appartamento.
- Chiusura del periodo con la fotografia dei costi; conguaglio supplementare.
- Cruscotto della Home: conteggi per appartamento e per codice (documenti da rivedere, movimenti senza uso, scadenze, controlli dei contratti, caparre, condominio, tasse, conguaglio provvisorio o chiuso, consumi giallo/rosso, posti vuoti). I colori del cruscotto non sono decisi.
- Impostazioni: tolleranza IMU, soglie dei consumi, interruttore degli aggiornamenti.

## Regole ancora senza risposta di user1 (non disegnare come definitive)

Repository pubblico o privato e protezioni del rilascio; valori delle soglie dei consumi e come si segna «va bene così»; bolletta su mesi parziali; canone versato in più; conguagli vecchi e caparra; riapertura di un periodo chiuso e modifiche dentro un periodo chiuso; che cosa mostra l'Excel dopo la chiusura; scambio di posto a metà mese e canone che segue il posto o l'inquilino; colori del cruscotto; PDF dei moduli. Elenco completo: `git show main:docs/progress.md` e i documenti `docs/revisione-2026-11-18-*.md` su `main`.
