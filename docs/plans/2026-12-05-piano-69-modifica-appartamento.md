# Piano 69: modificare un appartamento e aggiungere inquilini

**Obiettivo:** dopo «Aggiungi appartamento» si possono correggere i dati scritti e mettere un
inquilino in una camera. Oggi l'interfaccia non lo permette (la pagina «Appartamenti» lo dice), il
core sì: `saveApartment`, `saveContract`, `saveTenant`, `saveTenancy`.

**Richiesta di user1 (5 dicembre 2026):** «correggere quello che ho creato e la possibilità di
aggiungere gli inquilini». Segno scelto: pulsante «Modifica» con la matita accanto al nome
dell'appartamento (proposta A, approvata). Non disegnato in Figma: Ruling R479.

## Scelte

- **«Modifica»** nella testa dell'appartamento (briciole, iniziale, nome), su ogni scheda. Apre in
  cima alla pagina lo stesso modulo di «Aggiungi appartamento», già compilato, con titolo
  «Modifica appartamento» e «Salva le modifiche».
  - Si correggono: indirizzo, locatore, posti letto e nomi delle camere, contratto (tipo, primo e
    ultimo mese, periodo di conguaglio), regole (annualità, esercizio del condominio, differenza).
  - **Il nome resta com'è** (scritto, non modificabile): dà il nome alla cartella, cambiarlo
    sposterebbe i file. Da fare a parte se serve.
  - **Conto e IBAN** fuori da questo piano: hanno già il loro record (`saveAccount`), da aggiungere
    dopo se servono.
  - **Contratto:** si modifica quello più recente (per primo mese). Gli altri campi del contratto
    (presenze collegate, caparre, regime, canoni, subentri) restano come sono: `saveContract`
    sostituisce tutto tranne canoni e subentri, quindi si parte dal record salvato.
  - Le camere: una camera con un inquilino non si toglie e non cambia nome (il core rifiuta con
    `rooms-in-use`; il messaggio lo dice). In modifica le camere non chiedono l'inquilino: si
    aggiunge da «Inquilini».
  - Ogni rifiuto del core ha le sue parole; ciò che è già stato scritto viene annullato, come in
    «Aggiungi appartamento». Si annulla da Notifiche.
- **«Aggiungi inquilino»** nella scheda «Inquilini», sopra l'elenco. Chiede: camera, persona (una
  già nota o una nuova), primo mese, affitto, forfait, caparra facoltativa. Il contratto è quello
  che contiene il primo mese; nessuno: «Il primo mese è fuori dai contratti dell'appartamento».
  Stesse parole e controlli della creazione (nome già usato, posti che non bastano).

## Compiti

1. `apartment-new-data.ts`: `editChoices` (appartamento, contratto più recente, camere occupate,
   persone) e `saveApartmentEdit`; `addTenant`. Test in `apartment-edit.test.ts` sulla
   cartella in memoria: salva, rifiuta, annulla ciò che ha scritto.
2. `apartment-new.ts`: campi con valore iniziale; `apartmentEditPanel` e `tenantAddPanel` riusano i
   campi. Test della vista.
3. `shell.ts`: pulsante «Modifica» nella testa (`onEdit`); `shell-demo.ts` apre il modulo e, in
   «Inquilini», «Aggiungi inquilino». Test.
4. Prova nel browser (cartella di prova) e in Robin sulla copia; Ruling R479 in `progress.md`.
