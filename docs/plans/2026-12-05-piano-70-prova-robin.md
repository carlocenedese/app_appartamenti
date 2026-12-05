# Piano 70: correzioni dalla prova di Robin sulla copia (5 dicembre 2026)

**Origine:** prova di Robin (Tauri, debug) sulla copia della cartella di user1, con dati
inventati: «Aggiungi appartamento», «Modifica», «Aggiungi inquilino», «Registra un subentro».
Decisioni di user1 (5 dicembre 2026): correggere subito; annualità da gennaio con etichetta
«2026»; ultimo mese facoltativo per l'inquilino. Ruling R480.

## Compiti

1. **Etichetta dell'annualità da gennaio** (`apps/desktop/src/period-title.ts`): con inizio al 1°
   gennaio l'annualità è l'anno solare e a video si chiama «2026», non «2026-27». Nei file resta
   «2026-27» (chiusure ed estratti conto si trovano con quella). Le altre date d'inizio restano
   «2026-27».
2. **Ultimo mese facoltativo** dell'inquilino, in «Aggiungi appartamento» e «Aggiungi inquilino»:
   vuoto, resta fino alla fine del contratto; non prima del primo mese, non dopo la fine del
   contratto.
3. **Interfaccia:**
   - la nota di «Appartamenti» diceva che non si può modificare: ora rimanda a «Modifica»;
   - la conferma di posti letto e annualità si chiede accanto alla sua casella, prima di salvare;
   - una camera in sola lettura si vede diversa (bordo tratteggiato, testo secondario);
   - «Aggiungi inquilino» segna le camere che hanno già un inquilino;
   - nei mesi dopo l'uscita, il nome proprio di chi subentra (intero al passaggio del mouse).
4. **Dettaglio dell'inquilino lento:** la pagina leggeva 257 file e 111 cartelle, molti più volte,
   e in Robin ogni lettura è una chiamata a Tauri. `readOnce` (`read-cache.ts`) legge ogni file
   una volta per caricamento: 47 file e 23 cartelle.

## Fuori

- La maiuscola automatica di macOS nel campo Locatore («user1» diventato «User1»): è la
  correzione del sistema, i nomi veri la vogliono.
- Due «Aggiungi inquilino» visibili quando il modulo è aperto; l'avviso che resta cambiando
  scheda: minori.
