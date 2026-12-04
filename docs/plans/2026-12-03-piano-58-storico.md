# Piano 58: Storico (schermata 12)

Chiesto da user1 il 3 dicembre 2026 («Fai tutti quanti in sequenza»): quinta delle sei parti.

## Che cosa dà il core

- I periodi di conguaglio dei contratti, il calcolo di ognuno (`calcConguaglio`) e la sua chiusura: gli stessi della scheda «Conguaglio».
- Non dà: gli incassi e le spese della proprietà per annualità (R-G7).

## Che cosa si aggiunge

Scheda «Storico» di un appartamento: una riga per ogni periodo cominciato, dal più recente, con stato, inquilini, costi, forfait e conguaglio. Tutta la riga apre quel periodo in «Conguaglio». Un periodo che non si può calcolare resta, con «—». Sola lettura.

## Che cosa resta fuori

Incassato, Spese proprietà, grafico e confronto tra annualità: il front end non somma (R-G7). La nota della pagina lo dice. Lo Storico legge i periodi uno alla volta con il caricamento di «Conguaglio».

## File e test

`history.ts`, `shell-demo.ts`, `apartments.css`; `history.test.ts`.
