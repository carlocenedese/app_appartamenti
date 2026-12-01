# Piano 35: Appartamenti

Schermate 05 (card) e 05b (tabella). Chiesta da user1 il 1° dicembre 2026, dopo la PR #105. Ramo
`feat/frontend-appartamenti-05`.

## Che cosa entra

1. `home-data.ts`: oltre ai nomi, per ogni appartamento i fatti della card: locatore, posti del
   mese (`bedsAt`), inquilini presenti nel mese, contratti in corso (tipo) e periodi di conguaglio
   in corso. Quali periodi sono in corso lo dice solo il cruscotto (`dashboard.settlements`, R316);
   `settlementPeriods` serve solo per sapere inizio, fine e tipo di ciascuno. Il mese viene dal
   `today` del chiamante, mai da un `Date`.
2. `apartments.ts`: la pagina `#/appartamenti`, con titolo e sottotitolo, la scelta «Card |
   Tabella», le card (tutta la card è il collegamento) e la tabella (Appartamento, Periodo in
   corso, Inquilini, Locatore, Stato con la legenda della «i»; un solo collegamento per riga). Lo
   stato è quello della card della Home (R415). Caricamento ed errore come la Home (02c, 02d), con
   gli stessi pezzi di `home.ts`. Senza appartamenti, uno stato vuoto.
3. Ossatura: la scelta «Card | Tabella» resta finché Robin è aperto, anche quando i dati si
   rileggono; cambiare vista ridisegna solo l'elenco, così il fuoco resta sulla scelta.

## Che cosa resta fuori

- Il saldo di cassa: il core non lo calcola (spec §10 lo definisce, R-G2 lo chiede). Né la riga
  della card né la colonna della tabella, finché il core non lo dà.
- «Aggiungi appartamento»: porta alla procedura 20.x, non ancora fatta.
- Il selettore «In corso» della barra in alto e la ricerca.

## Decisioni

R424 in `docs/progress.md`.
