# Piano 38 · Correzioni dal collaudo con agenti (1° dicembre 2026)

Quattro agenti hanno provato nel browser, con i dati inventati, tutte le schermate costruite fino alla 07 (a 1440 e 1024 px, tema chiaro e scuro). user1 ha chiesto di correggere prima della 08 il difetto grave e quelli medi (R427).

## Che cosa entra

1. Cornice: `body:has(.shell)` annulla `place-items` (`shell.css`). In Chromium la cornice si stringeva al contenuto e si centrava, con una larghezza diversa per ogni pagina.
2. Cambio di pagina: il fuoco va su `main` senza scorrere (`preventScroll`, `shell-demo.ts`). Prima la pagina si apriva già scorsa e la barra in alto copriva l'inizio, avvisi compresi.
3. Da rivedere: un importo oltre gli interi esatti di JavaScript non è un importo (`parseAmount`), e quello che lo schema del core rifiuta va sotto il suo campo, mai come eccezione (`correctionsFrom`).
4. Legenda della «i» (`legendHeader`): `position: fixed` e messa accanto alla «i» quando si apre, così il riquadro che scorre di una tabella corta non la taglia.
5. Tabella degli appartamenti: icone e segni lasciano passare il clic alla riga (la freccia › non apriva l'appartamento).
6. Da rivedere: il campo «Appartamento *» torna alto 44 px.
7. Da rivedere, avviso TARI: dice «Avviso TARI», spiega che si conferma come è stato letto, campi spenti con un aspetto diverso, pulsante «Conferma l'avviso», messaggio «Avviso TARI salvato in …».
8. Utenze: una nota vuota non si salva e il cursore va nel campo; «Rimuovi» chiede conferma («Sì, rimuovi», «Annulla»).
9. Affitti a 1024 px: il riquadro della griglia si raggiunge col Tab (`tabindex`, `role=region`, nome «Mesi degli affitti») e la colonna degli inquilini resta ferma quando i mesi scorrono.

## Che cosa resta fuori

- I difetti lievi trovati (una ventina) e le incoerenze dei dati inventati di `shell-demo.ts`: da fare dopo, se user1 vuole.
- Le domande per user1: il selettore in alto che riporta ad Affitti, il rosso di «Da ricevere» per un mese non ancora dovuto, il contatore dei movimenti diverso dalla lista.

## Prove

- `review-model.test.ts`: importo enorme, rifiuto dello schema sotto il campo.
- `review.test.ts`: avviso TARI con nome, spiegazione, pulsante e messaggio.
- `supplies-view.test.ts`: conferma di «Rimuovi», nota vuota rifiutata, fuoco nel campo.
- `apartments.test.ts`: legenda messa accanto alla «i».
- `rent.test.ts`: riquadro della griglia raggiungibile e con nome.
- A mano nel browser: larghezza della cornice, pagina non scorsa, legenda intera, freccia, altezza del campo, colonna ferma (anche in scuro).
