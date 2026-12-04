# Piano 36 · Appartamento, Affitti e pagamenti (Figma 06)

La prima scheda di un appartamento: «Gli inquilini sono in regola?», con la griglia inquilino × mese dell'annualità di oggi, le caparre e un riquadro con tre importi. Regole decise da user1 il 1° dicembre 2026 (R425).

## Che cosa entra

- `apps/desktop/src/rent-data.ts`
  - `rentGrid(input)`, pura: annualità di `today` (`annualitaOf`, `annualitaRange`, 12 mesi); una riga per inquilino con una presenza in un mese dell'annualità (due presenze, una riga).
  - Stato di ogni mese, in quest'ordine:
    1. nessuna presenza: vuoto;
    2. canoni confermati del mese (netti, mai sotto zero) ≥ affitto + forfait della presenza: incassato;
    3. qualcosa ma meno: parziale;
    4. mese dopo quello di oggi: «—» (non ancora dovuto);
    5. arretrato del core (`rentArrears`, R117: mese coperto per intero dagli estratti, nessun canone, anche non confermato): non incassato;
    6. mese prima di quello di oggi: da verificare (estratto mancante, o solo un canone non confermato);
    7. il mese di oggi: «—».
  - Riquadro e tabella dalla stessa funzione:
    - Atteso = affitto + forfait dei mesi con presenza fino al mese di oggi;
    - Incassato = canoni confermati di quei mesi;
    - Da ricevere = Atteso − Incassato, mai sotto zero (in totale: chi ha pagato di più copre chi deve).
  - Caparre: `depositChecks` delle sole righe mostrate; «n/m» = versate sulle righe.
  - `loadRentData(store, { apartmentId, today })`: legge i record, rifiuti come la Home (`unreachable`, `unreadable`) più `missing` per un appartamento che non c'è.
- `apps/desktop/src/rent.ts` e `rent.css`: riquadro, titolo, tabella in `.table-wrap` (a 1024 px scorre), riga Totale, legenda visibile sotto la griglia (README riga 91), ogni segno con `aria-label`.
- Segni nuovi: parziale e caparra versata (tenue), chiari e scuri, dalla 06 di Figma.
- `shell-demo.ts`: la scheda `affitti` disegna la 06, con dati inventati nel browser.

## Che cosa resta fuori (richieste al core)

- «Registra pagamento a mano»: nessun comando del core scrive un `canone` a mano.
- «Prepara sollecito»: nessun testo di sollecito nel core.
- L'avviso «Un bonifico … potrebbe essere di …»: va preso dalle proposte di Da rivedere · Movimenti, in un secondo passo.
- «3/4 in regola» sopra la tabella: non è deciso se un parziale o un «da verificare» sia in regola; nascosto finché user1 non lo dice.
- Selettore dell'annualità: si vede solo quella di oggi, come nella 05.

## Prove

Test di `rentGrid` (ogni stato, un mese coperto con solo un canone non confermato, anticipo, due presenze, caparre di ex inquilini fuori, totali uguali tra riquadro e Totale), di `loadRentData` sui file e della vista (stati, legenda, caricamento, errore). Anche con `TZ=Pacific/Auckland` e `TZ=America/Los_Angeles`.
