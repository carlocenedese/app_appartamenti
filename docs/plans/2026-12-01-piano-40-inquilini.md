# Piano 40 · Appartamento, Inquilini (Figma 09)

La scheda Inquilini di un appartamento: per il periodo scelto, una riga per inquilino con situazione, presenza, affitto e forfait, caparra e note; sopra, l'avviso di un subentro in arrivo. Spec §31, registro R429. Scelta di user1 del 1° dicembre 2026: chi è già uscito si mostra «Uscito», con il segno «—».

## Che cosa entra

- `apps/desktop/src/tenants-data.ts`
  - `tenantsView(input)`, pura, dai record del core (presenze, inquilini, contratti, pagamenti, note) e dal periodo:
    - una riga per inquilino con una presenza viva nell'appartamento che tocca il periodo, ordinate per posto e nome;
    - posto, affitto e forfait dell'ultima presenza che tocca il periodo;
    - presenza: l'ultimo soggiorno continuo (`continuousStays`) che tocca il periodo, chiuso dal contratto quando non ha fine (`withContractEnds`), «ott 2025 – set 2027» o «da ott 2025»;
    - situazione: «in uscita» se il soggiorno finisce dentro il periodo (fine letta come il prospetto della caparra, `depositTenancies`), «uscito» quando quel mese è passato (scelta di user1), «cessionario» se comincia con un subentro (`Contract.takeovers`, `inTenancyId`), altrimenti «normale»;
    - caparra (`depositChecks` e le date dei pagamenti `caparra`): versata con la data dell'ultimo versamento; versata in parte con l'importo atteso; «restituita» con quanto restituito; «da restituire» per chi esce; «attesa, non versata» se manca; «—» se non impostata;
    - note: quante note vive hanno per oggetto una presenza dell'inquilino in questo appartamento (`targetType: 'tenancy'`).
  - avviso dei subentri del periodo non ancora avvenuti (mese del subentro dopo il mese di oggi): «Anna V. esce il 31 dicembre: Chiara M. subentra dal 1° gennaio.»
  - `loadTenantsData(store, { apartmentId, periodLabel?, today })`: periodi come il Conguaglio (`periodsOf`, ora esportata); si apre sul periodo che contiene oggi, altrimenti sull'ultimo; stati `unreachable`, `unreadable`, `missing`, `no-period`.
- `apps/desktop/src/tenants.ts` e `tenants.css`: selettore del periodo, avviso con il pettirosso, tabella con le legende di Situazione, la nota sui dati personali in fondo; caricamento, errore con «Riprova», stati vuoti.
- `shell-demo.ts`: la scheda nel browser con i dati inventati della Figma, nell'app con la cartella.

## Che cosa resta fuori

- **Documenti** (modulo caparra, firmato, registrazione, restituzione): il core non li conosce. Colonna nascosta, richiesta R-G14.
- **«Subentro al passo n di 6»** e «Continua il subentro»: il core non ha i passi del subentro e la procedura (14) non c'è ancora. Richiesta R-G14; pulsante nascosto.
- **«Aggiungi inquilino»**: la procedura non c'è ancora (20.x); pulsante nascosto.
- **La riga che apre la Scheda inquilino**: viene con la 10 (piano successivo).

## Prove

- `tenants-data.test.ts`: righe, ordine, situazioni, presenza, caparra, note, avviso, scelta del periodo, rifiuti.
- `tenants.test.ts`: disegno, legenda, avviso, selettore, stati di caricamento ed errore.
- A mano nel browser a 1440 e 1024, chiaro e scuro.
