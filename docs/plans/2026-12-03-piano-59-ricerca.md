# Piano 59: Ricerca (schermata 19)

Chiesto da user1 il 3 dicembre 2026 («Fai tutti quanti in sequenza»): ultima delle sei parti.

## Che cosa dà il core

I record che le schermate già leggono. Non dà un indice, né l'elenco dei file della cartella.

## Che cosa si aggiunge

- In alto, il campo «Cerca bollette, inquilini, importi» (Ctrl K, o ⌘ K): apre un riquadro sopra la pagina (`<dialog>`).
- Gruppi: Appartamenti, Inquilini, Bollette, Scadenze, Saldo tra conti. Sei righe per gruppo, le altre contate. Frecce, Invio, Esc, clic.
- L'indice si legge quando si apre, dai caricamenti che ci sono già; niente è scritto o conservato. Si cercano tutte le parole, senza accenti e maiuscole; un importo anche senza punti.
- «Bollette» mostra solo il periodo in corso: una bolletta di un periodo finito apre il suo conguaglio, e la riga lo dice.

## Che cosa resta fuori

- File (il core non ha un elenco) e movimenti: lo dice il testo quando non si trova niente (R-G28).
- La riga apre la schermata, non la singola voce.
- Con i dati fissi non ci sono inquilini e bollette.

## File e test

`search-data.ts`, `search.ts`, `search.css`, `shell.ts`, `shell-demo.ts`; `search.test.ts`.
