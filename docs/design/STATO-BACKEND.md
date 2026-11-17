# Stato del back-end per la chat grafica (aggiornato dal coordinatore)

Aggiornato il 17 novembre 2026.

## In main
Piani 3c (uscite, giroconti, saldo tra conti), 3d (IMU), 5 e 5b (Excel inquilini e proprietari), 7 (contratti e storico canone), 8 (condominio e recuperi), 9 (scadenze e pagamenti), 10 e 13 (tasse e stime), 11 (subentro e uscita di un inquilino, controllo caparra), 12 (moduli Word dai modelli di user1), 14 (stima condominio e rubrica amministratore/fornitori), 15 (importazione bolletta, cruscotto di sola lettura, confronto consumi).

## In lavorazione
Piano 16: distribuzione. Installer scaricabile con Python incluso, pubblicato come release, aggiornamenti automatici. Nessuna schermata.

## Che cosa l'interfaccia può mostrare (dati già esistenti)
- Appartamenti, posti letto, presenze, contratti e canoni, subentri.
- Movimenti con stato di riconciliazione, documenti «da rivedere», bollette importate.
- Scadenzario con stati e controlli; tabella tasse per contribuente (in linea / discrepanza / da verificare, con il motivo).
- Caparra: non impostata / mancante / diversa / versata.
- Stima condominio con la fonte («copiata dall'esercizio X»); rubrica contatti.
- Cruscotto della Home: conteggi per appartamento e per codice (documenti da rivedere, movimenti senza uso, scadenze, controlli dei contratti, caparre, condominio, tasse, conguaglio provvisorio, posti vuoti). Niente semaforo: colori e livelli giallo/rosso non sono decisi.
- Avvisi: conguaglio provvisorio, posti vuoti, contratti sovrapposti, gennaio senza stime, scadenze pagate fuori dalle tasse.

## Regole ancora senza risposta di user1 (non disegnare come definitive)
Soglie e livelli dell'allarme consumi, finestra «in scadenza» e colori del cruscotto, quando un recupero dagli inquilini è «recuperato», interessi, ricorrenze delle scadenze, voce di bollo/F24, rimborsi, caparra con più versamenti, cessione e caparra, posto del subentrante, PDF dei moduli, preventivo contro consuntivo nella stima del condominio, un solo amministratore per appartamento. Elenco completo: `git show main:docs/progress.md`.
