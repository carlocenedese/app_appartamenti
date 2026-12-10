# Piano 77: ricevuta di registrazione e finale `_archivio`

> **Piano 94 (R521):** la ricevuta si cerca nella cartella dell'anno in `<Appartamento>/Contratti/<AAAA-AAAA>`, non più nella cartella degli affitti dei proprietari.

Scelte di user1 dell'8 dicembre 2026. Dati di esempio inventati: nessun codice, protocollo, ufficio o nome reale.

## Perché

- La registrazione del contratto (codice e data) serve ai moduli (`codice_registrazione`) e al file per il commercialista, ma oggi nessuna schermata la mostra o la scrive: resta vuota.
- La ricevuta dell'Agenzia delle Entrate è già nelle cartelle dei proprietari. Robin può leggerla e proporre i dati.
- Alcuni documenti vanno solo conservati (ricevute di proroga, di subentro, altro): Robin non deve leggerli né segnalarli.

## Scelte di user1

1. La ricevuta si riconosce **dal testo del PDF**, qualunque nome abbia.
2. Trovata la ricevuta, Robin **propone codice e data**; user1 conferma con un clic.
3. Finale **`_archivio`** nel nome: Robin non legge né segnala il file, in tutte le cartelle che guarda.
4. Le proroghe non si leggono: si conservano con `_archivio`.

## Come si riconosce la ricevuta (provato su più di venti ricevute vere, di anni e appartamenti diversi)

Una ricevuta di registrazione ha sempre, nel testo:

- «RICEVUTA DI AVVENUTA REGISTRAZIONE»;
- «registrato il GG/MM/AAAA»: la data di registrazione;
- «codice identificativo» seguito da 17 lettere maiuscole e cifre: il codice;
- «Durata dal GG/MM/AAAA al GG/MM/AAAA» e «Data di stipula GG/MM/AAAA».

Le ricevute di proroga, subentro e cessione («ADEMPIMENTI SUCCESSIVI») non hanno «AVVENUTA REGISTRAZIONE» e non danno mai una proposta. Il riconoscimento sta nel pacchetto Python (`bollette_pdf`), solo testo, niente OCR: una ricevuta scansionata non dà proposte (decisione mia: le ricevute vere sono tutte PDF di testo).

## Dove guarda Robin

Per ogni contratto vivo **senza codice di registrazione**, i PDF della cartella dell'anno del contratto nella cartella degli affitti (`<cartella degli affitti>/<AAAA-AAAA dell'inizio>/`), con le sottocartelle fino a tre livelli. Le ricevute vere stanno in sottocartelle con nomi diversi (`Moduli e file`, `02.Moduli e file`, `Registrato`, …), quindi guardare solo `Contratto` e le cartelle degli inquilini non troverebbe quasi nulla. **Scelta di user1 (8 dicembre 2026): tutta la cartella dell'anno.**

Senza cartella degli affitti scelta Robin non guarda nulla e il riquadro lo dice. Un contratto con il codice già scritto non si guarda più. Si legge solo quando la pagina si apre; il testo resta in memoria finché Robin è aperto (come il piano 76).

## A quale contratto va

Il contratto dello stesso appartamento con `start` uguale al mese di «Durata dal». Se ce n'è più di uno, decide `signedOn` uguale a «Data di stipula». Se resta più di un contratto, o nessuno, la ricevuta non dà proposte (mai una scelta silenziosa). La fine non conta: `end` comprende le proroghe.

## Dove si vede e come si salva

Nella pagina dell'appartamento, scheda **Inquilini**, sopra l'elenco: un riquadro **«Registrazione del contratto»** per ogni contratto dell'annualità scelta.

- Registrazione scritta: «Registrato il 29/10/2026 · codice T…» (il codice si vede a schermo, è un dato dell'utente).
- Ricevuta trovata: «Trovata la ricevuta _nome del file_: codice T…, registrato il GG/MM/AAAA.» e il pulsante **«Salva nel contratto»**.
- Niente ricevuta: «Registrazione: non ancora trovata. Metti la ricevuta dell'Agenzia delle Entrate nella cartella dell'anno.»

«Salva nel contratto» scrive `registration { code, date }` con il comando che già salva il contratto, quindi si annulla da Notifiche. Il codice non va mai in un messaggio a comparsa, nell'etichetta del registro delle modifiche o in un log (`model.ts`): il messaggio è «Registrazione salvata.».

## Finale `_archivio`

Un file è «da archivio» quando il suo nome senza estensione finisce con `_archivio`, maiuscole o minuscole, anche seguito da ` (n)` (copia di Dropbox o del sistema): `Ricevuta proroga_archivio.pdf`, `X_ARCHIVIO (2).pdf`. Un file da archivio:

- non compare in «File da sistemare» e non conta in Home né nell'elenco Inquilini;
- non si legge per la ricevuta;
- non si legge nelle cartelle `Da_smistare` delle bollette;
- non conta come modulo né come firmato (`…_firmato_archivio.pdf` non è il firmato).

Il testo con le istruzioni sui nomi aggiunge: «Per conservare un file senza che Robin lo legga: _archivio alla fine del nome.»

## Ricevuta nella cartella di un inquilino

Una ricevuta messa nella cartella di un inquilino resta in «File da sistemare» (non segue lo schema dei moduli). Come prima scelta si propone **«È la ricevuta di registrazione»**, che la segna come vista (come «Non è un modulo»). La proposta dei dati compare nel riquadro del contratto, se la cartella dell'inquilino sta nella cartella dell'anno.

## Fuori

- Le proroghe e le date di fine del contratto.
- La scrittura a mano del codice (si può aggiungere dopo nello stesso riquadro).
- Le ricevute scansionate.
- Un avviso in Home per la registrazione mancante.

## Approvazione

Disegno approvato da user1 l'8 dicembre 2026, con la ricerca in tutta la cartella dell'anno. Approvato insieme il disegno del piano 78.

## Approcci considerati

- **Riconoscere dal nome del file:** scartato da user1.
- **Leggere tutta la cartella degli affitti a ogni apertura:** troppi PDF (centinaia). Si limita all'anno del contratto e ai contratti senza codice.
- **Salvare da solo senza conferma:** scartato da user1 (conferma con un clic).
