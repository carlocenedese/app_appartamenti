# Piano 42 · Scheda inquilino (Figma 10)

La pagina di un inquilino in un appartamento: chi è e com'è messo, i suoi mesi anno per anno, i suoi conguagli. Si apre dalla riga degli Inquilini (09). Spec §31, scelte di user1 nel README delle schermate («Scelta 10»), registro R434.

## Che cosa entra

- **Indirizzo** `#/appartamenti/<id>/inquilini/<inquilino>`: la cornice non disegna testata e schede dell'appartamento, la pagina ha le sue briciole (Appartamenti › appartamento › Inquilini › nome). La riga degli Inquilini (09) porta qui, tutta cliccabile, col nome come collegamento per la tastiera.
- `apps/desktop/src/tenant-data.ts`
  - `tenantPage(input)`, pura, dai record del core:
    - testata: nome, situazione e presenza come negli Inquilini (`tenantsView`: Normale, Cessionario, In uscita il …, Uscito il …), posto, appartamento, «da ottobre 2025», affitto e forfait;
    - **mesi**: una riga per annualità, da quella d'ingresso a quella di oggi (o dell'uscita, se è già passata); ogni mese con lo stato degli Affitti (`rentGrid`, a cui si passa l'annualità) e, se pagato, il giorno dell'ultimo canone confermato; dopo l'uscita «—» e, se c'è un subentro, il nome di chi entra; sotto l'annualità «€ 480,00 al mese»;
    - **conguagli**: una riga per periodo di conguaglio che tocca la presenza, con Dovuto, Versato, Residuo e Stato della riga dell'inquilino nel Conguaglio (`settlementView`); il periodo non chiuso è «provvisorio».
  - `loadTenantPage(store, { apartmentId, tenantId, today })`: legge i record una volta, il Conguaglio di ogni periodo (`loadSettlementData`) e, per chi esce, il prospetto della caparra (`loadDepositReturn`, senza altre trattenute).
- `apps/desktop/src/tenant.ts` e `tenant.css`: briciole, testata col bollino della situazione, riquadro «All'uscita» quando il core dà il prospetto, i mesi a riquadri, la tabella dei conguagli con la legenda di «Stato»; caricamento, errore con «Riprova», inquilino che non c'è.
- Dati inventati: la pagina passa da `tenantPage` con gli elenchi di `demo-data.ts`.

## Che cosa resta fuori

- **Correggere un mese (10b)** e il clic sul mese: il core non ha un comando che cambia mese o inquilino a un pagamento con un motivo (c'è solo l'annullo di un pagamento automatico). Richiesta R-G15; i mesi non sono cliccabili e la nota in fondo non c'è.
- **«Registra pagamento a mano»**: già chiesto (R-G10); pulsante nascosto.
- **Nota fissata**: il core non ha note fissate (R-G14); avviso nascosto.
- **Schede Documenti, Note, Dati**: Documenti aspetta R-G14; Note e Dati non hanno una schermata Figma. Si vede il solo contenuto di «Pagamenti», senza la riga delle schede.
- **«Prepara messaggio»** e **«Continua il subentro»**: le procedure non ci sono ancora (14); pulsanti nascosti.
- **«Vedi il prospetto»**: il prospetto della caparra non ha ancora la sua schermata; il riquadro «All'uscita» c'è, il collegamento no.
- **«scade 05/12»** sul mese in corso: il giorno di scadenza dell'affitto non è una regola scritta (R425: il rosso è solo l'arretrato del core). Il mese in corso non pagato ha «—» come negli Affitti, senza data. Domanda per user1.

## Prove

- `tenant-data.test.ts`: testata, anni e mesi (pagato con data, parziale, non incassato, non ancora dovuto, dopo l'uscita con chi subentra), conguagli chiusi e provvisori, chi non c'è, rifiuti del caricamento.
- `tenant.test.ts`: disegno, briciole, bollino, riquadro dell'uscita, legenda, stati di caricamento ed errore.
- `shell.test.ts`: l'indirizzo con l'inquilino; `tenants.test.ts`: la riga che porta alla scheda.
- A mano nel browser a 1440 e 1024, chiaro e scuro.
