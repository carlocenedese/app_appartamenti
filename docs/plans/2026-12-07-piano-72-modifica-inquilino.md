# Piano 72: modificare un inquilino

**Obiettivo:** dalla scheda di un inquilino si correggono i suoi dati. Oggi la scheda si legge
soltanto: «Modifica» c'è solo per l'appartamento (piano 69). Il core ha già tutto: `saveTenant`,
`saveTenancy`, `saveTenantCard`.

**Richiesta di user1 (7 dicembre 2026):** «quando sono dentro alla pagina di un inquilino non posso
modificare i dati». Segno: lo stesso «Modifica» con la matita dell'appartamento (R479), nella testa
della scheda. Non disegnato in Figma: Ruling R493.

## Scelte

- **Che cosa si corregge:** nome; della presenza più recente dell'inquilino nell'appartamento (per
  primo mese) camera, primo e ultimo mese, affitto, forfait e caparra attesa; i dati personali che
  compilano i moduli (codice fiscale, luogo e data di nascita, residenza, documento con numero, ente,
  rilascio e scadenza; R311).
- **Dal record salvato:** `saveTenancy` e `saveTenant` sostituiscono tutto, quindi si parte da ciò
  che è scritto (la lingua dell'inquilino resta); il contratto che elenca la presenza non cambia.
- **Affitto e forfait** valgono per tutta la presenza, anche per i mesi passati (è una correzione,
  non un aumento da un mese): il modulo lo dice. Un cambio da un certo mese resta fuori.
- **Controlli:** un nome già di un'altra persona; primo mese fuori dal contratto della presenza;
  ultimo mese prima del primo o dopo la fine del contratto; una presenza in un subentro non cambia
  camera né mesi; i rifiuti del core (posti, recuperi) e un periodo di conguaglio chiuso hanno le
  loro parole. Ogni rifiuto annulla ciò che era già scritto.
- **Dati personali:** vuoti non si scrivono; una volta salvati non si tolgono tutti insieme
  (`shortcut` nel codice). Nessun valore nei messaggi.
- Tre operazioni al più (`tenant.save`, `tenancy.save`, `tenant.card`), tutte annullabili da
  Notifiche.
- **Il nome** si può cambiare: le cartelle già fatte con il vecchio nome restano come sono (Robin
  non rinomina cartelle). Le cartelle degli inquilini (`<annualità>/Inquilini/<Nome>`, scelta di
  user1 del 7 dicembre 2026) sono il piano successivo.
