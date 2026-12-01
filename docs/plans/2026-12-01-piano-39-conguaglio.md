# Piano 39 · Appartamento, Conguaglio (Figma 08 e P4a)

La scheda Conguaglio di un appartamento: lo stato del periodo, i due riquadri «Da ricevere» e «Da restituire», una riga per inquilino, le bollette per tipologia, «Esporta Excel», «Segna un saldo» e il messaggio agli inquilini. Scelte di user1 del 1° dicembre 2026 (R428).

## Scelte di user1

Otto risposte in due giri, il 1° dicembre 2026; le risposte del secondo giro cambiano in parte la 2.

1. **Periodo:** selettore con tutti i periodi dell'appartamento. Si apre sull'ultimo periodo finito non ancora saldato, altrimenti su quello in corso.
2. **Saldi:** solo il saldo intero. «Segna saldato» chiude quello che resta dell'inquilino (`markTenantSettled`), senza importo. La richiesta dei saldi segnati in parte va al core (R-G12). Superato dalla 5: la colonna Versato e lo stato «Parziale» ci sono, perché vengono dai pagamenti come nell'Excel.
3. **Periodo non chiuso:** si vede il calcolo provvisorio con la sua nota; «Chiudi il conguaglio» e i suoi rifiuti vengono in un piano successivo.
4. **Messaggio agli inquilini:** un testo unico composto dall'app con gli importi del core, con «Copia il testo» e «Salva come .txt». Restano fuori il messaggio per ogni inquilino e l'IBAN.
5. **Versato, Residuo e Stato come nell'Excel** (R172, R177, R178): pagamenti di conguaglio registrati, dovuto meno versato, `settlementStatus`. «Saldato: n/m» nei passi resta dai saldi segnati. Confermato da user1: chi è segnato saldato senza un pagamento di conguaglio registrato resta «Da pagare» nella tabella.
6. **Chi esce e riceve soldi** («con la caparra») non compare in «Segna un saldo»: si chiude nel prospetto della caparra. «Esce» con la stessa regola del prospetto della caparra.
7. **Periodo riaperto:** nota «riaperto il …»; chi aveva già saldato non torna da saldare.
8. **Messaggio anche a periodo provvisorio**, e il testo lo dice.

## Che cosa entra

- `apps/desktop/src/settlement-data.ts`
  - `settlementView(input, result, closed?)`, pura:
    - una riga per inquilino con mesi di presenza, quota costi, forfait incassato, dovuto (`due`), versato e residuo come nell'Excel (pagamenti di conguaglio, R172) e stato (`settlementStatus`, R178);
    - «Si restituisce con la caparra» per chi lascia l'appartamento nel periodo (`continuousStays`); quello che resta da segnare viene dalla chiusura (`closingOf`), senza chi esce con la caparra;
    - riquadro: costi degli inquilini, forfait incassato, differenza (somma dei dovuti), voci trovate nell'estratto (`excelItems`), «Da ricevere» (somma dei residui positivi, con i nomi) e «Da restituire» (somma dei residui negativi, con i nomi);
    - bollette per tipologia: somma di `byCategory` degli inquilini e numero di voci di `excelItems`;
    - passi: provvisorio; oppure chiuso il, inviato il, saldati n/m (`closingOf`).
  - `tenantMessage(view, apartmentName)`, pura: il testo del messaggio.
  - `loadSettlementData(store, { apartmentId, periodLabel?, today })`: i periodi (`settlementPeriods` dei contratti), la scelta del periodo, `loadExcelInput`, `calcConguaglio`, `loadPeriodClosing`; rifiuti come stati italiani, mai il testo del core.
  - Azioni: `markSettled`, `markSent` (data di oggi), `exportExcel` (`writeConguaglioExcel`), `saveMessage` (accanto alla cartella dell'Excel, con la data nel nome: non sovrascrive mai).
- `apps/desktop/src/settlement.ts` e `settlement.css`: selettore del periodo, «Esporta Excel» e «Segna un saldo» sulla riga del periodo, passi, riquadro, tabella con la riga che si apre (mesi, quota costi, forfait, «Vedi le bollette»), tipologie, messaggio, pannello «Segna un saldo» (P4a: inquilino, data, «Annulla», «Segna saldato»).
- Il segno «rimborso» di Figma (cartellino), chiaro e scuro.

## Che cosa resta fuori

- «Chiudi il conguaglio», la riapertura, il conguaglio supplementare come voce a sé, il forfait da verificare e i canoni non incassati: in un piano successivo.
- I saldi parziali (R-G12), il messaggio per inquilino, l'IBAN.
- I pulsanti nella testata dell'appartamento: stanno sulla riga del periodo, perché la testata è della cornice.

## Prove

- `settlement-data.test.ts`: righe, stati, riquadro, tipologie, passi, messaggio, scelta del periodo, rifiuti.
- `settlement.test.ts`: disegno, riga che si apre, pannello, azioni, stati di caricamento ed errore.
- A mano nel browser a 1440 e 1024, chiaro e scuro.
