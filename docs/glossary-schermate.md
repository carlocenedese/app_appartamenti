# Glossario delle schermate in inglese

Questo documento fissa le parole inglesi che una persona legge sulle schermate di Robin e nella
Guida (piano 106, `docs/plans/2026-12-19-piano-106-inglese-schermate.md`). user1 l'ha approvato il
20 dicembre 2026, con tutte le scelte A della sezione «Scelte da confermare» e le quattro proposte
di «Restano in italiano».

È diverso da `docs/glossary.md`. Quello fissa i nomi usati nel codice (`settlement`, `deposit`).
Questo sceglie le parole per le persone. Dove le due scelte sono diverse, la nota lo dice.

Regola generale: una parola italiana ha una sola parola inglese, usata in tutte le schermate e
nella Guida. Dove una parola italiana ha due sensi, ci sono due righe, e la nota dice dove vale
ciascuna.

Inglese britannico, semplice, adatto a chi non è madrelingua: «instalment», «cheque», «colour»;
frasi corte, niente modi di dire.

## Scelte da confermare

Solo i termini dove c'è una scelta vera. La tabella sotto usa già l'opzione consigliata (A).

| N.  | Italiano                      | A (consigliata)            | B                              | Perché A                                                                                                                                                |
| --- | ----------------------------- | -------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | conguaglio                    | Settlement                 | Year-end adjustment            | Una parola sola: sta sulla scheda e in «Reopen the settlement». Il periodo non finisce sempre a fine anno.                                              |
| 2   | caparra                       | Deposit                    | Security deposit               | Più corta; nell'app non c'è un altro «deposit». «Deposit returned», «Deposit withheld».                                                                 |
| 3   | giroconto                     | Internal transfer          | Transfer between own accounts  | Corta, va bene al plurale e in «Confirm the internal transfer». B si usa una volta nella Guida per spiegarla.                                           |
| 4   | condominio (importi e scheda) | Building fees              | Service charges                | Si capisce senza conoscere il termine britannico. Limite: la scheda ha anche fornitori e contatti («Building fees · Suppliers»); B ha lo stesso limite. |
| 5   | proprietario                  | Owner                      | Landlord                       | Robin è usato dai proprietari; «Landlord» resta per «locatore», chi firma il contratto.                                                                 |
| 6   | Da rivedere                   | To review                  | Review                         | Segue «To do», «To confirm», «To check». Nelle frasi si gira: «Send back for review», «Nothing to review».                                              |
| 7   | Cronologia / Storico          | History / Past periods     | Activity log / History         | «History» è la parola attesa per l'elenco delle operazioni; «Storico» mostra i periodi passati di un appartamento.                                      |
| 8   | utenza                        | Utility                    | Supply                         | «Utilities» e «utility bill» sono le parole più note; «supply» si confonde con «supplier».                                                              |
| 9   | annualità                     | Lease year                 | Rental year                    | Dice che l'anno è quello del contratto (da ottobre a settembre), non l'anno solare. Uguale a `docs/glossary.md`.                                        |
| 10  | quota                         | Share                      | Portion                        | Parola comune: «Tenants' share», «Owner's share», «IMU share».                                                                                          |
| 11  | registrare (un dato in Robin) | Record («Robin recorded…») | Register («Robin registered…») | «Registration» resta solo per il contratto all'Agenzia delle Entrate e la sua imposta: due parole, due cose.                                            |
| 12  | forfait                       | Flat-rate contribution     | Monthly expenses payment       | Dice che è una cifra fissa. Non «service charge», che in B della scelta 4 sarebbe il condominio.                                                        |
| 13  | Moduli                        | Forms                      | Letters                        | Sono documenti da compilare e firmare. Non «Modules» (nome del codice) e non «Documents» (sono i PDF di «Da rivedere»).                                 |
| 14  | Incassato / Da incassare      | Received / To receive      | Collected / To collect         | Più semplice per chi non è madrelingua. Resta distinto da «Paid» (pagata da noi) e «Paid in full» (saldato).                                            |
| 15  | movimento                     | Transaction                | Movement                       | È la parola delle banche in inglese. Uguale a `docs/glossary.md`.                                                                                       |

## Tono

- **Maiuscole:** solo la prima lettera di titoli, schede e pulsanti («Due dates and payments»,
  «Add bill»), più i nomi propri e le sigle (Robin, IMU, F24, Excel, PDF).
- **Pulsanti:** corti, all'imperativo, senza punto: «Confirm», «Add item», «Mark as paid».
  L'articolo si tiene dove l'italiano lo ha e la frase resta corta («Reopen the settlement»).
- **Tu:** la persona è «you» («Choose who you are.»). Mai «the user».
- **Robin:** parla di sé con il suo nome dove l'italiano lo fa: «Robin ha registrato…» →
  «Robin recorded…», «Robin non riesce a leggere questo file.» → «Robin cannot read this file.»
- **Niente punti esclamativi**, niente «please», niente «oops» o «sorry»: si dice che cosa è
  successo e che cosa fare.
- **Forme intere negli avvisi** («cannot», «do not»); le contrazioni vanno bene solo nella Guida.
- **Informazioni dietro la «i»:** come in italiano, la spiegazione sta nell'aiuto (`infoTip`); sulla
  schermata restano i dati e ciò che avvisa mentre si agisce.
- **Stati:** una o due parole, uguali nell'icona, nella legenda e nella Guida.
- **Frasi con numeri:** una frase intera per lingua, con il suo plurale («1 bill», «2 bills»); mai
  pezzi tradotti a parte e poi uniti.
- **Virgolette nella Guida:** «» anche in inglese, come nei cataloghi inglesi (fase 8, R597); un test
  confronta ogni etichetta tra «» delle pagine inglesi con i cataloghi inglesi.

## Restano in italiano

Decisione di user1 del 20 dicembre 2026 (risposta 5 del piano 106). La prima volta su una pagina
l'inglese può aggiungere la spiegazione tra parentesi; poi il termine sta da solo.

| Termine                 | Spiegazione da usare la prima volta        | Note                                                                |
| ----------------------- | ------------------------------------------ | ------------------------------------------------------------------- |
| IMU                     | IMU (property tax)                         |                                                                     |
| TARI                    | TARI (waste tax)                           |                                                                     |
| F24                     | F24 (tax payment form)                     |                                                                     |
| cedolare secca          | cedolare secca (flat-rate tax on rent)     | Minuscola e senza corsivo; a inizio riga «Cedolare secca».          |
| `Da_smistare`           | `Da_smistare` (files to sort)              | Nome di cartella: sempre com'è sul disco.                           |
| `Riservato_proprietari` | `Riservato_proprietari` (owners only)      | Con le sue sottocartelle `Estratti_conto`, `Excel`, `Tasse`.        |
| `_archivio`             | `_archivio` (archive, Robin does not read) | Anche `Vecchie_archivio`.                                           |
| `_app`                  | `_app` (Robin's own data)                  |                                                                     |
| Nomi dei file generati  | nessuna                                    | Excel, ricevute, moduli: come sono sul disco.                       |
| Righe di «Cronologia»   | nessuna                                    | Il riepilogo resta com'è salvato (risposta 3); il resto è inglese.  |
| Testi scritti da voi    | nessuna                                    | Nomi di appartamenti, inquilini, fornitori, note, motivi.           |
| Robin                   | nessuna                                    | Il nome dell'app non si traduce. L'uccello dell'immagine è «robin». |

Proposte in più, da confermare insieme al glossario (non erano nella risposta 5):

| Termine                        | Proposta                                               | Perché                                                    |
| ------------------------------ | ------------------------------------------------------ | --------------------------------------------------------- |
| Lista operazioni               | resta italiano: “Lista operazioni” (transaction list)  | È il nome del file sul sito della banca: va cercato così. |
| Foglio, Particella, Subalterno | restano italiani, sotto il titolo «Land registry data» | Sono le parole scritte sui documenti del catasto.         |
| Imposta di registro            | si traduce: «Registration tax»                         | Non è una sigla; in inglese si capisce.                   |
| bollo                          | si traduce: «Stamp duty»                               |                                                           |

Formati (risposta 1): importi `€ 1.234,56` e `- € 63,00`; date `12/11/2026`; nei campi il
suggerimento `gg/mm/aaaa` diventa `dd/mm/yyyy`; mesi in inglese («November 2026»); elenchi
«A, B and C».

## Cornice e navigazione

| Italiano               | English                  | Nota                                                                                                                                                                                           |
| ---------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home                   | Home                     |                                                                                                                                                                                                |
| Da rivedere            | To review                | Scelta 6. Titolo della pagina e voce della barra.                                                                                                                                              |
| Documenti              | Documents                | Scheda di «Da rivedere»: i PDF letti.                                                                                                                                                          |
| Movimenti              | Transactions             | Scheda di «Da rivedere». Scelta 15.                                                                                                                                                            |
| Appartamenti           | Apartments               | Non «flats»: «apartment» è più internazionale.                                                                                                                                                 |
| Appartamento           | Apartment                |                                                                                                                                                                                                |
| Banca e fisco          | Bank and taxes           | Titolo del gruppo nella barra.                                                                                                                                                                 |
| Scadenze e pagamenti   | Due dates and payments   |                                                                                                                                                                                                |
| Saldo tra conti        | Balance between accounts |                                                                                                                                                                                                |
| Tasse e stime          | Taxes and estimates      |                                                                                                                                                                                                |
| Cronologia             | History                  | Scelta 7. L'elenco delle operazioni fatte.                                                                                                                                                     |
| Guida                  | Guide                    |                                                                                                                                                                                                |
| Impostazioni           | Settings                 |                                                                                                                                                                                                |
| Affitti e pagamenti    | Rents and payments       | Scheda dell'appartamento.                                                                                                                                                                      |
| Bollette               | Bills                    | Scheda dell'appartamento.                                                                                                                                                                      |
| Conguaglio             | Settlement               | Scelta 1. Scheda dell'appartamento e parola nelle frasi. Nella Guida, la prima volta: «settlement of expenses».                                                                                |
| Inquilini              | Tenants                  |                                                                                                                                                                                                |
| Condominio             | Building fees            | Scelta 4. Scheda dell'appartamento e, nelle frasi, gli importi pagati all'amministratore. «Condominio · Fornitori» → «Building fees · Suppliers»; «Apri il condominio» → «Open building fees». |
| Moduli                 | Forms                    | Scelta 13.                                                                                                                                                                                     |
| Excel                  | Excel                    | Nome del programma: non si traduce.                                                                                                                                                            |
| Storico                | Past periods             | Scelta 7. Da non confondere con «History».                                                                                                                                                     |
| Tutti gli appartamenti | All apartments           | Scelta in alto.                                                                                                                                                                                |
| Cerca                  | Search                   |                                                                                                                                                                                                |
| Riduci a icone         | Collapse to icons        | La barra laterale.                                                                                                                                                                             |
| Vai al contenuto       | Skip to content          | Frase abituale per chi usa la tastiera.                                                                                                                                                        |
| Cose da fare           | To do                    | Titolo della Home.                                                                                                                                                                             |
| Tutto a posto          | All in order             |                                                                                                                                                                                                |
| Sola lettura           | Read-only                |                                                                                                                                                                                                |

## Parole e pulsanti comuni

| Italiano   | English    | Nota                                                                       |
| ---------- | ---------- | -------------------------------------------------------------------------- |
| Annulla    | Cancel     | Senso 1: il pulsante che chiude un riquadro senza salvare.                 |
| Annulla    | Undo       | Senso 2: disfa un'operazione già fatta (messaggio in basso, «Cronologia»). |
| Salva      | Save       |                                                                            |
| Conferma   | Confirm    |                                                                            |
| Modifica   | Edit       |                                                                            |
| Aggiungi   | Add        | «Add bill», «Add item», «Add tenant»: senza articolo.                      |
| Togli      | Remove     | Toglie da un elenco. Mai «Delete»: Robin non cancella dal disco.           |
| Rimuovi    | Remove     | Stessa parola di «Togli»: in inglese non serve distinguerle.               |
| Chiudi     | Close      | Vale per un riquadro e per «Close the settlement».                         |
| Apri       | Open       |                                                                            |
| Cambia     | Change     | «Change the note», «Change apartment».                                     |
| Scegli     | Choose     | Non «Select» e non «Pick».                                                 |
| Crea       | Create     |                                                                            |
| Importa    | Import     |                                                                            |
| Prepara    | Prepare    | Prepara un Excel, un messaggio, un modulo.                                 |
| Riprova    | Try again  |                                                                            |
| Registra   | Record     | Scelta 11. «Record a payment». Mai «Register».                             |
| Segna      | Mark as    | «Mark as paid», «Mark as sent». Per «Segna un saldo» vedi «Conguaglio».    |
| Ricorda    | Remember   | La casella che crea una regola.                                            |
| Filtra     | Filter     |                                                                            |
| Importo    | Amount     |                                                                            |
| Periodo    | Period     |                                                                            |
| Anno       | Year       | L'anno solare. Per l'anno del contratto vedi «annualità».                  |
| Tipo       | Type       |                                                                            |
| Stato      | Status     | Non «State».                                                               |
| Motivo     | Reason     |                                                                            |
| Voce       | Item       | Riga di un elenco (scadenze, tasse). «Aggiungi voce» → «Add item».         |
| Differenza | Difference |                                                                            |
| Riepilogo  | Summary    |                                                                            |
| Altro      | Other      |                                                                            |

## Stati

Ogni stato ha una parola sola. Le quattro parole vicine («rivedere», «confermare», «verificare»,
«controllare») hanno quattro verbi inglesi diversi.

| Italiano                       | English                  | Nota                                                                         |
| ------------------------------ | ------------------------ | ---------------------------------------------------------------------------- |
| Da confermare                  | To confirm               |                                                                              |
| Da verificare                  | To verify                | Un dato che Robin non può decidere da solo.                                  |
| Da controllare                 | To check                 |                                                                              |
| Ricontrolla                    | Check again              | Pulsante.                                                                    |
| Da classificare                | To classify              |                                                                              |
| da fare                        | to do                    |                                                                              |
| Pagata                         | Paid                     | Una bolletta, una rata o una scadenza pagata da voi.                         |
| Saldato                        | Paid in full             | Un conguaglio pagato del tutto. Non «Settled»: si confonde con «Settlement». |
| Incassato                      | Received                 | Scelta 14. Denaro arrivato da un inquilino.                                  |
| Da incassare                   | To receive               |                                                                              |
| Parziale                       | Partial                  |                                                                              |
| Da restituire                  | To refund                |                                                                              |
| Da pagare                      | To pay                   |                                                                              |
| Versato in più                 | Overpaid                 |                                                                              |
| In regola                      | Up to date               | Gli inquilini hanno pagato ciò che dovevano.                                 |
| In scadenza                    | Due soon                 |                                                                              |
| In ritardo                     | Late                     |                                                                              |
| In attesa di pagamento         | Awaiting payment         |                                                                              |
| Importo diverso                | Different amount         |                                                                              |
| Scaduta senza addebito         | Overdue, no debit found  |                                                                              |
| Addebitata due volte           | Charged twice            |                                                                              |
| Doppione                       | Duplicate                |                                                                              |
| Fuori conguaglio               | Outside the settlement   | Opzione e stato di una bolletta.                                             |
| In linea                       | On track                 | In «Tasse e stime».                                                          |
| Discrepanza                    | Discrepancy              | In «Tasse e stime».                                                          |
| Provvisorio                    | Provisional              |                                                                              |
| Periodo in corso               | Current period           |                                                                              |
| periodo chiuso                 | closed period            |                                                                              |
| Riaperto, da chiudere di nuovo | Reopened, to close again |                                                                              |
| Da inviare                     | To send                  |                                                                              |
| inviato                        | sent                     |                                                                              |
| fidato                         | trusted                  | Un fornitore le cui bollette si registrano da sole.                          |
| da confermare una volta        | to confirm once          | Un fornitore non ancora fidato.                                              |
| sempre da confermare           | always to confirm        | Gli F24 e ciò che Robin non registra mai da solo.                            |

## Home e appartamenti

| Italiano                       | English            | Nota                                                                     |
| ------------------------------ | ------------------ | ------------------------------------------------------------------------ |
| Aggiungi appartamento          | Add apartment      |                                                                          |
| proprietario                   | owner              | Scelta 5.                                                                |
| locatore                       | landlord           | Chi firma il contratto e paga le tasse sull'affitto. Diverso da «owner». |
| Indirizzo                      | Address            |                                                                          |
| dati catastali                 | land registry data | I tre campi restano in italiano (vedi «Restano in italiano»).            |
| camera                         | room               |                                                                          |
| Utenze                         | Utilities          | Scelta 8.                                                                |
| utenza                         | utility            | Una fornitura (luce, gas, acqua).                                        |
| Codici delle utenze            | Utility codes      | I codici che legano una bolletta all'appartamento.                       |
| Luce                           | Electricity        | Non «Light» e non «Power».                                               |
| Conto                          | Account            | Il conto in banca dell'appartamento.                                     |
| Saldo di cassa                 | Cash balance       | Entrate meno uscite confermate sul conto.                                |
| Le bollette dell’anno in corso | This year's bills  |                                                                          |
| Carica foto                    | Upload photo       | Immagine di una persona, di un appartamento o di un fornitore.           |
| Iniziale                       | Initial            | La prima lettera del nome come immagine.                                 |
| pettirosso                     | robin              | L'uccello dell'immagine, minuscolo. «Robin» maiuscolo è l'app.           |

## Inquilini, affitti e caparra

| Italiano                      | English                          | Nota                                                                                                                      |
| ----------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| inquilino                     | tenant                           |                                                                                                                           |
| Scheda inquilino              | Tenant details                   |                                                                                                                           |
| Contratto                     | Contract                         | Non «Lease» da solo: «lease year» è già l'annualità.                                                                      |
| Registrazione del contratto   | Contract registration            | «Registration» vale solo per il contratto all'Agenzia delle Entrate e per la sua imposta («Registration tax»). Scelta 11. |
| Affitto al mese               | Rent per month                   |                                                                                                                           |
| canone                        | rent                             | Stessa parola di «affitto».                                                                                               |
| Forfait spese al mese         | Flat-rate contribution per month | Scelta 12.                                                                                                                |
| forfait                       | flat-rate contribution           | Cifra fissa al mese per le spese, pagata con l'affitto.                                                                   |
| presenza                      | stay                             | I mesi in cui un inquilino abita nell'appartamento. Nel codice è `tenancy`.                                               |
| Subentro                      | Tenant change                    | Un inquilino ne sostituisce un altro. Nel codice è `takeover`, poco chiaro.                                               |
| Registra un subentro          | Record a tenant change           |                                                                                                                           |
| Registra un pagamento         | Record a payment                 |                                                                                                                           |
| incasso                       | money received                   | Scelta 14. Nelle frasi; negli stati si usa «Received».                                                                    |
| Gli inquilini sono in regola? | Are the tenants up to date?      |                                                                                                                           |
| Caparra                       | Deposit                          | Scelta 2.                                                                                                                 |
| Caparra attesa                | Expected deposit                 |                                                                                                                           |
| Caparra restituita            | Deposit returned                 | Per la caparra si dice «returned»; per il conguaglio «refunded».                                                          |
| Caparra trattenuta            | Deposit withheld                 |                                                                                                                           |
| trattenuta                    | deduction                        | «Aggiungi una trattenuta» → «Add a deduction».                                                                            |
| Prospetto della caparra       | Deposit statement                | Il conto della caparra da restituire. Diverso da «bank statement».                                                        |
| Tasso legale                  | Statutory interest rate          |                                                                                                                           |
| interessi legali              | statutory interest               |                                                                                                                           |

## Bollette e documenti da rivedere

| Italiano                        | English                     | Nota                                                                                        |
| ------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------- |
| bolletta                        | bill                        | Nella Guida, la prima volta, «utility bill».                                                |
| Aggiungi bolletta               | Add bill                    |                                                                                             |
| Data di emissione               | Issue date                  |                                                                                             |
| Scadenza                        | Due date                    | La data entro cui pagare.                                                                   |
| Numero fattura                  | Invoice number              |                                                                                             |
| Scegli i mesi                   | Choose the months           | I mesi a cui la bolletta appartiene.                                                        |
| Nota di credito                 | Credit note                 |                                                                                             |
| Non condivisa con gli inquilini | Not shared with tenants     |                                                                                             |
| Collega il PDF                  | Link the PDF                | Lega un PDF a una bolletta già scritta.                                                     |
| Documento                       | Document                    | Il pulsante che apre il PDF.                                                                |
| Conferma la proposta            | Confirm the proposal        |                                                                                             |
| proposta                        | proposal                    | Ciò che Robin ha letto e propone di registrare.                                             |
| Perché va confermata            | Why it needs confirming     |                                                                                             |
| Non è questa bolletta           | Not this bill               |                                                                                             |
| Scegli la versione              | Choose the version          | Due letture dello stesso file.                                                              |
| Registra da solo                | Record automatically        | L'interruttore di un fornitore fidato.                                                      |
| fornitori fidati                | trusted suppliers           |                                                                                             |
| Registra le N                   | Record all N                | Il pulsante che registra insieme le bollette dei fornitori fidati; con una sola è «Record». |
| Niente da rivedere              | Nothing to review           |                                                                                             |
| File da sistemare               | Files to fix                |                                                                                             |
| Apri la cartella Da_smistare    | Open the Da_smistare folder | Il nome della cartella resta com'è.                                                         |
| Contano nel conguaglio          | Count in the settlement     |                                                                                             |
| consumi                         | consumption                 | «Soglie dei consumi» → «Consumption thresholds».                                            |

## Banca: movimenti, estratti e giroconti

| Italiano               | English                    | Nota                                                                                                    |
| ---------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| movimento              | transaction                | Scelta 15. Una riga dell'estratto conto.                                                                |
| estratto conto         | bank statement             |                                                                                                         |
| addebito               | debit                      | Denaro uscito dal conto.                                                                                |
| accredito              | credit                     | Denaro entrato nel conto.                                                                               |
| bonifico               | bank transfer              | Verso un'altra persona. Diverso da «internal transfer».                                                 |
| uscita                 | outgoing                   | Un addebito senza bolletta né rata. Al plurale «outgoings».                                             |
| spesa                  | expense                    |                                                                                                         |
| commissione            | bank fee                   |                                                                                                         |
| controparte            | counterparty               | Chi ha pagato o ricevuto.                                                                               |
| Abbina                 | Match                      | Lega un movimento a una bolletta o a una rata.                                                          |
| riconciliazione        | reconciliation             | Nella Guida; sulla schermata si usa «Match».                                                            |
| Classifica             | Classify                   |                                                                                                         |
| Assegna                | Assign                     | A una tassa o a un inquilino.                                                                           |
| Escludi con motivo     | Exclude with reason        |                                                                                                         |
| Movimento escluso      | Excluded transaction       |                                                                                                         |
| Privato                | Private                    | Motivo di esclusione.                                                                                   |
| Riporta in Da rivedere | Send back for review       | Si gira la frase: non «Move back to To review».                                                         |
| Regole ricordate       | Remembered rules           |                                                                                                         |
| giroconto              | internal transfer          | Scelta 3. Denaro tra due conti vostri.                                                                  |
| Dal conto              | From account               |                                                                                                         |
| Al conto               | To account                 |                                                                                                         |
| Scopo                  | Purpose                    | Di un giroconto.                                                                                        |
| Restituzione tra conti | Repayment between accounts | Un conto rende denaro a un altro: conta in «Balance between accounts».                                  |
| Registra restituzione  | Record repayment           | In «Saldo tra conti». Stessa parola di «Repayment between accounts»; «refund» è solo per gli inquilini. |
| Mutuo                  | Mortgage                   | Scopo di un giroconto e, da R590, tipo di un'uscita: approvato da user1 il 20/12/2026 (R591).           |
| saldo                  | balance                    | Senso 1: quanto c'è o chi deve a chi. Per il senso 2 vedi «Conguaglio».                                 |

## Scadenze, tasse e stime

| Italiano                       | English                       | Nota                                            |
| ------------------------------ | ----------------------------- | ----------------------------------------------- |
| Aggiungi voce                  | Add item                      |                                                 |
| Segna pagata                   | Mark as paid                  |                                                 |
| rata                           | instalment                    | Con una «l»: inglese britannico.                |
| acconto                        | advance payment               | Il primo pagamento di una tassa o di una spesa. |
| Ripeti                         | Repeat                        | Ripete la voce ogni anno.                       |
| Tasse                          | Taxes                         |                                                 |
| Cedolare secca                 | Cedolare secca                | Resta in italiano.                              |
| Imposta di registro e proroghe | Registration tax and renewals | Proposta: vedi «Restano in italiano».           |
| Stima                          | Estimate                      |                                                 |
| Stima di inizio anno           | Start-of-year estimate        |                                                 |
| stima tua                      | your estimate                 |                                                 |
| Pagato finora                  | Paid so far                   |                                                 |
| Ancora previsto                | Still expected                |                                                 |
| Contribuente                   | Taxpayer                      |                                                 |
| Tolleranza dell’F24 dell’IMU   | Tolerance for the IMU F24     |                                                 |
| Esporta per il commercialista  | Export for the accountant     |                                                 |

## Condominio e fornitori

| Italiano                        | English                        | Nota                                                                             |
| ------------------------------- | ------------------------------ | -------------------------------------------------------------------------------- |
| Amministratore                  | Building manager               | Non «Administrator», che fa pensare a un computer.                               |
| Esercizio                       | Financial year                 | L'anno dei conti del condominio. Diverso da «Year» e da «Lease year».            |
| preventivo                      | budget                         |                                                                                  |
| Consuntivo                      | Final accounts                 | I conti veri a fine esercizio.                                                   |
| Totale dell’unità               | Total for the unit             | Il totale dell'appartamento nel documento.                                       |
| Quota conduttore                | Tenants' share                 | Scelta 10.                                                                       |
| Quota della proprietà nell’anno | Owner's share for the year     |                                                                                  |
| quota                           | share                          | Scelta 10.                                                                       |
| a carico di                     | charged to                     | «Differenza del condominio a carico di» → «Building fees difference charged to». |
| straordinaria                   | extraordinary                  | Una spesa fuori dal preventivo.                                                  |
| Fornitori                       | Suppliers                      |                                                                                  |
| Utenze (dalle bollette)         | Utilities (from the bills)     |                                                                                  |
| Manutenzione e altri contatti   | Maintenance and other contacts |                                                                                  |
| rubrica                         | contacts                       |                                                                                  |

## Conguaglio, Excel e Storico

| Italiano                        | English                         | Nota                                                                |
| ------------------------------- | ------------------------------- | ------------------------------------------------------------------- |
| periodo di conguaglio           | settlement period               |                                                                     |
| Chiudi il conguaglio            | Close the settlement            |                                                                     |
| Riapri il conguaglio            | Reopen the settlement           |                                                                     |
| Conguaglio restituito           | Settlement refunded             |                                                                     |
| Caparra e conguaglio insieme    | Deposit and settlement together |                                                                     |
| Segna un saldo                  | Record a balance payment        | «Saldo», senso 2: il pagamento che chiude un conto, dopo l'acconto. |
| Segna saldato                   | Mark as paid in full            |                                                                     |
| Residuo                         | Remaining                       | Quanto manca ancora.                                                |
| Forfait incassato               | Flat-rate contribution received |                                                                     |
| Bollette incluse, per tipologia | Bills included, by type         |                                                                     |
| annualità                       | lease year                      | Scelta 9.                                                           |
| Confronta due annualità         | Compare two lease years         |                                                                     |
| Importa annualità conclusa      | Import a finished lease year    |                                                                     |
| Excel per gli inquilini         | Excel for the tenants           |                                                                     |
| Messaggio agli inquilini        | Message to the tenants          | Il testo del messaggio resta in italiano: lo leggono gli inquilini. |
| Segna inviato                   | Mark as sent                    |                                                                     |

## Moduli

| Italiano   | English     | Nota                                                            |
| ---------- | ----------- | --------------------------------------------------------------- |
| modulo     | form        | Scelta 13. Il documento Word resta nella lingua dell'inquilino. |
| modello    | template    | Il file Word dei proprietari con i segnaposto.                  |
| segnaposto | placeholder |                                                                 |

## Impostazioni, cartella e aggiornamenti

| Italiano                       | English                 | Nota                                                                                            |
| ------------------------------ | ----------------------- | ----------------------------------------------------------------------------------------------- |
| Aspetto                        | Appearance              |                                                                                                 |
| Tema                           | Theme                   | Fase 0 (R578), approvata da user1 il 20 dicembre 2026. «Chiaro» Light, «Scuro» Dark.            |
| Come il computer               | Same as the computer    | Fase 0 (R578), approvata da user1 il 20 dicembre 2026.                                          |
| Dimensione del testo           | Text size               | Fase 0 (R578), approvata da user1 il 20 dicembre 2026. Small, Normal, Large, Very large.        |
| Lingua                         | Language                | Fase 0 (R578), approvata da user1 il 20 dicembre 2026. Le scelte: «Italiano», «English».        |
| Gruppo                         | Group                   | Le persone che condividono una cartella di Robin.                                               |
| Persone del gruppo             | People in the group     |                                                                                                 |
| Cartelle dei gruppi            | Group folders           |                                                                                                 |
| cartella del gruppo            | group folder            |                                                                                                 |
| cartella di prova              | trial folder            | Dati inventati per provare. Non «test folder», che fa pensare a un errore.                      |
| Apri una cartella di Robin     | Open a Robin folder     |                                                                                                 |
| Cerca la cartella spostata     | Find the moved folder   | Qui «Cerca» è «Find», non «Search»: si sceglie una cartella.                                    |
| Aggiorna i dati della cartella | Upgrade the folder data | Porta la cartella al formato nuovo; non si torna indietro. Scelta di user1 il 20 dicembre 2026. |
| Ripara                         | Repair                  |                                                                                                 |
| Cartella e moduli              | Folder and forms        |                                                                                                 |
| Regole e controlli             | Rules and checks        |                                                                                                 |
| Aggiornamenti                  | Updates                 |                                                                                                 |
| Aggiorna                       | Update                  | «Aggiorna», senso 2: installa una versione nuova.                                               |
| Controlla ora                  | Check now               |                                                                                                 |
| Installa e riavvia             | Install and restart     |                                                                                                 |
| Come si fa                     | How to                  | Nella Guida.                                                                                    |
| Voci correlate                 | Related pages           | Nella Guida.                                                                                    |

## Fase 1 (R579), approvate da user1 il 20 dicembre 2026

Parole della cornice, del primo avvio e delle Impostazioni che il glossario non aveva, scelte
secondo il «Tono».

| Italiano                            | English                                                            | Nota                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Informazioni su …                   | About …                                                            | Il nome della «i» (`infoTip`).                                                                         |
| Azioni                              | Actions                                                            | Il «⋯» di una riga: nome e suggerimento (R601).                                                        |
| Percorso                            | Breadcrumb                                                         | Solo per i lettori di schermo.                                                                         |
| Navigazione principale              | Main navigation                                                    | Solo per i lettori di schermo.                                                                         |
| Nascondi la barra / Mostra la barra | Hide the bar / Show the bar                                        | La barra laterale.                                                                                     |
| Nuovo contratto                     | New contract                                                       |                                                                                                        |
| Inizia da zero                      | Start from scratch                                                 | Primo avvio.                                                                                           |
| Salta, Avanti, Indietro             | Skip, Next, Back                                                   | Primo avvio e «Aggiungi appartamento» (R601).                                                          |
| Robin è pronto                      | Robin is ready                                                     |                                                                                                        |
| Primi passi                         | First steps                                                        | La striscia dei passi 2–5.                                                                             |
| Lo faccio dopo                      | I'll do it later                                                   |                                                                                                        |
| Vedi il riepilogo                   | See the summary                                                    |                                                                                                        |
| Chi sei?                            | Who are you?                                                       |                                                                                                        |
| Sono un'altra persona               | I am someone else                                                  |                                                                                                        |
| Sei tu                              | This is you                                                        | In «Persone del gruppo».                                                                               |
| Cambia posizione                    | Change location                                                    | Di una cartella del gruppo.                                                                            |
| Togli dall'elenco                   | Remove from the list                                               |                                                                                                        |
| Aggiungi cartella                   | Add folder                                                         |                                                                                                        |
| Cartella non raggiungibile          | Folder cannot be reached                                           |                                                                                                        |
| registro (delle modifiche)          | change log                                                         | Il registro delle operazioni; «History» resta la pagina.                                               |
| copie in conflitto                  | conflicted copies                                                  | Come le chiama Dropbox.                                                                                |
| Tieni questa                        | Keep this one                                                      | La scelta di una versione.                                                                             |
| Aggiorna i dati                     | Upgrade the data                                                   | Come «Upgrade the folder data».                                                                        |
| Controlla all'avvio                 | Check at start                                                     | Aggiornamenti.                                                                                         |
| Soglie proprie                      | Custom thresholds                                                  |                                                                                                        |
| Come tutti                          | Same as the others                                                 | Un appartamento con le soglie comuni.                                                                  |
| Tolleranza                          | Tolerance                                                          |                                                                                                        |
| In pari                             | Nothing owed                                                       | «Saldo tra conti» in «Cerca». Non «Settled» (riga «Saldato»); confermata da user1 il 20 dicembre 2026. |
| in attesa di contabilizzazione      | pending                                                            | Un movimento non ancora contabilizzato.                                                                |
| Togli la foto, Usa questa foto      | Remove the photo, Use this photo                                   |                                                                                                        |
| colori del pettirosso               | Indigo, Robin red, Sage, Sky, Plum, Mustard, Cherry, Slate, Lagoon | Indaco, Pettirosso, Salvia, Cielo, Prugna, Senape, Ciliegia, Ardesia, Laguna.                          |
| Leggi i nomi                        | Read the names                                                     | Movimenti importati senza controparte.                                                                 |
| cartella di prova, dati fissi       | trial folder, fixed data                                           | Solo nelle build di sviluppo.                                                                          |

## Fase 2 (R581), approvate da user1 il 20 dicembre 2026

Parole della Home, di «Appartamenti» e dei pannelli di un appartamento che il glossario non aveva,
scelte secondo il «Tono».

| Italiano                                                           | English                                                    | Nota                                                                                    |
| ------------------------------------------------------------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Buongiorno, Buon pomeriggio, Buonasera                             | Good morning, Good afternoon, Good evening                 | Il saluto della Home.                                                                   |
| cosa da fare, cose da fare                                         | thing to do, things to do                                  | «Five things to do. Two are late.»                                                      |
| Rivedi                                                             | Review                                                     | Il pulsante della Home verso «To review».                                               |
| voce da rivedere                                                   | item to review                                             | «3 items to review: 2 documents and 1 transaction».                                     |
| Caricamento dei dati…                                              | Loading the data…                                          | Solo per i lettori di schermo.                                                          |
| Ultimo aggiornamento riuscito                                      | Last successful update                                     |                                                                                         |
| La cartella va riparata                                            | The folder needs repairing                                 |                                                                                         |
| Entrate meno uscite riconciliate                                   | Income minus reconciled outgoings                          | L'aiuto di «Cash balance».                                                              |
| inquilino da saldare                                               | tenant not paid in full                                    | Come «Saldato» → «Paid in full»; mai «settle».                                          |
| canone non incassato                                               | rent not received                                          |                                                                                         |
| consumo sopra la media                                             | consumption figure above average                           | «well above average» per «molto sopra».                                                 |
| recupero (di spese)                                                | recovery                                                   | Una spesa recuperata da un inquilino in un periodo.                                     |
| chiusura (di un periodo)                                           | closing                                                    | «The closing of «2023-24» becomes …».                                                   |
| Resta in, Sposta in                                                | Stay in, Move to                                           | La scelta del periodo di un recupero.                                                   |
| posto letto, Posti letto                                           | bed, Beds                                                  |                                                                                         |
| Legenda degli stati                                                | Status legend                                              |                                                                                         |
| Card, Tabella                                                      | Cards, Table                                               | La scelta della vista di «Apartments».                                                  |
| Ogni anno, Ogni 6 mesi, Ogni 3 mesi, Tutto il contratto            | Every year, Every 6 months, Every 3 months, Whole contract | Il periodo di conguaglio.                                                               |
| L’annualità comincia a                                             | The lease year starts in                                   |                                                                                         |
| L’esercizio del condominio comincia a                              | The financial year of the building fees starts in          |                                                                                         |
| Nessun condominio, o non so                                        | No building fees, or I do not know                         |                                                                                         |
| Proprietà (a carico di)                                            | Owner                                                      | La differenza del condominio.                                                           |
| Banca del conto                                                    | Bank of the account                                        |                                                                                         |
| Tipo di contratto                                                  | Contract type                                              |                                                                                         |
| Pertinenze, Pertinenza                                             | Related units, Related unit                                | Mansarda, cantina, box: «Attic, cellar, garage».                                        |
| Codice fiscale                                                     | Tax code                                                   |                                                                                         |
| Dati personali                                                     | Personal data                                              |                                                                                         |
| Rilasciato da, Data di rilascio, Data di scadenza                  | Issued by, Issue date, Expiry date                         | Del documento d'identità.                                                               |
| Una persona nuova…                                                 | A new person…                                              |                                                                                         |
| Fatto                                                              | Done                                                       | Chiude la riga di una camera.                                                           |
| Regole, Camere, Cartelle                                           | Rules, Rooms, Folders                                      | Sezioni e riepilogo.                                                                    |
| Chi resta, esce                                                    | Who stays, leaves                                          | «Nuovo contratto»: «user2 · camera 1 · leaves 05/2027».                                 |
| Aggiungi nota, Salva nota                                          | Add note, Save note                                        | Scheda «Utenze».                                                                        |
| Collega e continua                                                 | Link and continue                                          |                                                                                         |
| da catasto, da indirizzo                                           | from land registry data, from the address                  | Da dove viene l'appartamento proposto per un'utenza.                                    |
| A chi appartiene l'utenza?                                         | Who does the utility belong to?                            |                                                                                         |
| Percentuale                                                        | Percentage                                                 |                                                                                         |
| Luogo di nascita, Data di nascita, Residenza, Numero del documento | Place of birth, Date of birth, Residence, Document number  |                                                                                         |
| Nessuno                                                            | Nobody                                                     | Nessun inquilino in una camera.                                                         |
| Vista                                                              | View                                                       | Solo per i lettori di schermo.                                                          |
| Altro (tipo di contratto)                                          | Other, other type                                          | «other type» nel riepilogo di «Add apartment»; «other» nel sottotitolo di «Apartments». |

## Fase 3 (R587), approvate da user1 il 20 dicembre 2026

Parole di «Inquilini», della pagina di un inquilino, di «Affitti e pagamenti», del subentro,
di «Saldo tra conti» e di «Moduli» che il glossario non aveva, scelte secondo il «Tono».

| Italiano                                           | English                                                                                                                                                                                                                                                                                                                        | Nota                                                                                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Normale, Cessionario, In arrivo, In uscita, Uscito | Normal, Successor, Arriving, Leaving, Left                                                                                                                                                                                                                                                                                     | La situazione di un inquilino in «Tenants».                                                                                           |
| Situazione                                         | Situation                                                                                                                                                                                                                                                                                                                      | La colonna di «Tenants».                                                                                                              |
| Non ancora dovuto                                  | Not due yet                                                                                                                                                                                                                                                                                                                    | Un mese della griglia di «Affitti e pagamenti».                                                                                       |
| Non incassato                                      | Not received                                                                                                                                                                                                                                                                                                                   | Uno stato di un mese; «Parziale» e «Da verificare» sono già approvate.                                                                |
| Caparra non impostata, versata, non versata        | Deposit not set, Deposit paid, Deposit not paid                                                                                                                                                                                                                                                                                |                                                                                                                                       |
| Caparra diversa da quella attesa                   | Deposit different from the expected one                                                                                                                                                                                                                                                                                        |                                                                                                                                       |
| Legenda dei mesi, Legenda della caparra            | Month legend, Deposit legend                                                                                                                                                                                                                                                                                                   |                                                                                                                                       |
| Mesi degli affitti                                 | Rent months                                                                                                                                                                                                                                                                                                                    |                                                                                                                                       |
| Documenti in ordine, Documenti incompleti          | Documents in order, Documents incomplete                                                                                                                                                                                                                                                                                       |                                                                                                                                       |
| Firma mancante                                     | Signature missing                                                                                                                                                                                                                                                                                                              |                                                                                                                                       |
| Pagina da completare                               | Page to complete                                                                                                                                                                                                                                                                                                               | Un inquilino senza dati.                                                                                                              |
| Inquilino senza scheda                             | Tenant without details                                                                                                                                                                                                                                                                                                         | Come in «Aggiungi appartamento» (Fase 2).                                                                                             |
| Schede dell’inquilino, Dati                        | Tenant tabs, Data                                                                                                                                                                                                                                                                                                              | Solo per i lettori di schermo; la scheda «Dati».                                                                                      |
| Lingua dei moduli                                  | Language of the forms                                                                                                                                                                                                                                                                                                          | I documenti Word restano nella lingua dell’inquilino.                                                                                 |
| All’uscita, Dopo l’uscita                          | At the exit, After the exit                                                                                                                                                                                                                                                                                                    |                                                                                                                                       |
| Bonifici da controllare                            | Bank transfers to check                                                                                                                                                                                                                                                                                                        |                                                                                                                                       |
| Non è un modulo                                    | Not a form                                                                                                                                                                                                                                                                                                                     | Un file della cartella dell’inquilino.                                                                                                |
| Sollecito, Prepara messaggio, Testo del sollecito  | Reminder, Prepare message, Text of the reminder                                                                                                                                                                                                                                                                                | Il testo del sollecito resta italiano (`lang="it"`): va all’inquilino.                                                                |
| Firmato ricevuto; modulo firmato ricevuto          | Signed form received                                                                                                                                                                                                                                                                                                           | La casella di un modulo e i due avvisi «Marked/Removed: signed form received.».                                                       |
| Chi entra, Chi esce                                | Who moves in, Who moves out                                                                                                                                                                                                                                                                                                    | Come la Fase 2 («Who moves in, into which room…»). Nelle frasi: «the tenant moving in/out». Mai «outgoing» (è «uscita», un addebito). |
| Prospetto aggiornato                               | Statement updated                                                                                                                                                                                                                                                                                                              |                                                                                                                                       |
| Saldo, da ricevere / da bonificare                 | Balance, to receive / to transfer                                                                                                                                                                                                                                                                                              | Il prospetto della caparra.                                                                                                           |
| Restituzione registrata a mano                     | Repayment recorded by hand                                                                                                                                                                                                                                                                                                     |                                                                                                                                       |
| Rimborso ricevuto sul conto                        | Refund received on the account                                                                                                                                                                                                                                                                                                 |                                                                                                                                       |
| Spesa pagata dal conto                             | Expense paid from the account                                                                                                                                                                                                                                                                                                  |                                                                                                                                       |
| TARI · avviso, Condominio · rata, IMU · rata       | TARI · notice, Building fees · instalment, IMU · instalment                                                                                                                                                                                                                                                                    |                                                                                                                                       |
| F24 · parte non IMU                                | F24 · non-IMU part                                                                                                                                                                                                                                                                                                             |                                                                                                                                       |
| quota di                                           | share of                                                                                                                                                                                                                                                                                                                       | «share of Flat Two».                                                                                                                  |
| Appartamento non più nel gruppo                    | Apartment no longer in the group                                                                                                                                                                                                                                                                                               |                                                                                                                                       |
| deve a                                             | owes                                                                                                                                                                                                                                                                                                                           | «Flat Two owes Flat One».                                                                                                             |
| le voci si compensano                              | the items cancel each other out                                                                                                                                                                                                                                                                                                |                                                                                                                                       |
| Voci dal pareggio del                              | Items since nothing was owed, on                                                                                                                                                                                                                                                                                               | Come «In pari → Nothing owed».                                                                                                        |
| Modello Word, Importa modelli                      | Word template, Import templates                                                                                                                                                                                                                                                                                                | La cartella «Modelli» resta col suo nome.                                                                                             |
| Modello letto                                      | Template read                                                                                                                                                                                                                                                                                                                  | «Template read: 2 values to write.»                                                                                                   |
| Crea il modulo                                     | Create the form                                                                                                                                                                                                                                                                                                                | «Prepara» è già approvata.                                                                                                            |
| Dalle schede                                       | From the records                                                                                                                                                                                                                                                                                                               | I dati che Robin prende dalle schede.                                                                                                 |
| titoli dei moduli                                  | Deposit and commitment (contract promise), Tenant change and deposit, Deposit or confirmation, Rent commitment, Notice of a price increase, Confirmation of notice to leave, Deposit return and key handover, Student lease contract                                                                                           | Gli otto moduli della sezione 26; i documenti restano italiani.                                                                       |
| nomi dei campi dei moduli                          | Date of the document, Landlord, Address, Beds, Tenant, Bed, Move-in, Expected move-out, Monthly rent, Monthly flat-rate contribution, Monthly rent of the room, Contract type, Start/End of the contract, Signed on, Registration code, Registered on, Tax regime, Amount of the deposit, Monthly advance payment for expenses | I segnaposto di un modello dei proprietari restano col loro nome.                                                                     |

## Fase 4 (R591), approvate da user1 il 20 dicembre 2026

Parole di «Bollette», «Aggiungi bolletta», «Segna pagata», «Da rivedere · Documenti», della
lettura di Da_smistare e delle importazioni che il glossario non aveva, scelte secondo il «Tono».

| Italiano                                       | English                                                 | Note                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Altre azioni                                   | More actions                                            | La barra di «Da rivedere».                                                             |
| Non è una bolletta                             | Not a bill                                              |                                                                                        |
| Controlla Da_smistare                          | Check Da_smistare                                       | La cartella resta col suo nome.                                                        |
| Letti con sicurezza                            | Read with certainty                                     | I campi che la lettura non mette in dubbio.                                            |
| Allarme consumi; giallo, rosso                 | Consumption alarm; yellow, red                          | «Consumption alarm: amount +38,00 % compared with the same period of the year before». |
| N. (numero della bolletta)                     | No.                                                     | «Power One · No. 2026/97120».                                                          |
| Scade il, Addebito il, Pagata a mano il        | Due on, Debited, Paid by hand on                        | Nella cella di una bolletta («Debited 12/11/2026»); la colonna resta «Debit».          |
| cartella Bollette                              | Bollette folder                                         | Nome di cartella, resta italiano: «the apartment’s Bollette folder».                   |
| Attenzione: (in un messaggio)                  | Note:                                                   | «Note: there is already a bill of the same type…».                                     |
| A cavallo con un altro periodo                 | Spans another period                                    | «Spans two periods: € 12,00 in this one».                                              |
| conguaglio supplementare                       | supplementary settlement                                |                                                                                        |
| Segna pagate le N                              | Mark all N as paid                                      | Come «Record all N».                                                                   |
| alla scadenza, oggi, altra data…               | on the due date, today, another date…                   | La data di «Segna pagate».                                                             |
| Importa da un’altra cartella                   | Import from another folder                              |                                                                                        |
| Annualità importata; Tieni                     | Lease year imported; Keep                               | «Importa annualità conclusa».                                                          |
| Forfait versato, Conguaglio versato, Emessa il | Flat-rate contribution paid, Settlement paid, Issued on | Le colonne di un’annualità importata.                                                  |
| È la ricevuta di registrazione; (da firmare)   | It is the registration receipt; (to sign)               | I nomi proposti per un file della cartella dell’inquilino.                             |
| Ordinate dalla più recente                     | Newest first                                            |                                                                                        |

## Fase 5 (R593), approvate da user1 il 20 dicembre 2026

Parole di «Scadenze e pagamenti», dei suoi pannelli, di «Importa estratto conto» e di «Da rivedere ·
Movimenti» che il glossario non aveva, scelte secondo il «Tono».

| Italiano                                                      | English                                                                                    | Note                                                       |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Programmata                                                   | Scheduled                                                                                  | Stato di una scadenza non ancora vicina.                   |
| Importo da inserire                                           | Amount to enter                                                                            | Stato; il pulsante è «Inserisci importo» → «Enter amount». |
| Da riconciliare                                               | To reconcile                                                                               | Stato di una scadenza pagata senza movimento.              |
| Imposta di bollo                                              | Stamp duty                                                                                 | Tipo di una voce.                                          |
| Altra voce                                                    | Other item                                                                                 | Tipo di una voce.                                          |
| Voce nella tabella delle tasse                                | Item in the tax table                                                                      |                                                            |
| Si ripete ogni anno                                           | Repeats every year                                                                         |                                                            |
| Totale dell’anno                                              | Total for the year                                                                         | IMU.                                                       |
| Senza scadenza, Senza importo, Nessun pagamento               | No due date, No amount, No payment                                                         |                                                            |
| * Campo obbligatorio                                          | * Required field                                                                           | In tutti i pannelli.                                       |
| Importa estratto conto                                        | Import bank statement                                                                      |                                                            |
| Proposta di Robin                                             | Robin’s proposal                                                                           | Colonna di «Movimenti».                                    |
| Documento mancante                                            | Missing document                                                                           |                                                            |
| Commissioni di periodi chiusi                                 | Bank fees of closed periods                                                                |                                                            |
| Da escludere                                                  | To exclude                                                                                 | Stato.                                                     |
| Non contabilizzato, Non reale                                 | Not booked, Not real                                                                       | Motivi di esclusione, con «Duplicate» e «Private».         |
| pagante                                                       | payer                                                                                      | Chi fa il bonifico per un inquilino.                       |
| Effetto della conferma                                        | What confirming does                                                                       |                                                            |
| Ricorda questa controparte                                    | Remember this counterparty                                                                 |                                                            |
| Ricorda questi due conti                                      | Remember these two accounts                                                                |                                                            |
| Ricorda questo pagante                                        | Remember this payer                                                                        |                                                            |
| Pagamento a un inquilino                                      | Payment to a tenant                                                                        |                                                            |
| Rimborso di affitto pagato in più                             | Refund of overpaid rent                                                                    |                                                            |
| È un F24                                                      | It is an F24                                                                               |                                                            |
| Conto «appartamento»                                          | «apartment» account                                                                        | «Flat One account»: il nome prima di «account».            |
| Inquilino da scegliere                                        | Tenant to choose                                                                           |                                                            |
| Che cosa                                                      | What                                                                                       | Campo di «Pagamento a un inquilino».                       |
| Registra il pagamento                                         | Record the payment                                                                         |                                                            |
| Spesa                                                         | Expense                                                                                    |                                                            |
| Pagamento a inquilino                                         | Payment to a tenant                                                                        |                                                            |
| Movimento sull’altro conto                                    | Transaction on the other account                                                           | Giroconto.                                                 |
| È l’altro movimento del giroconto del …; È un altro giroconto | It is the other transaction of the internal transfer of …; It is another internal transfer |                                                            |
| Classifica il movimento                                       | Classify the transaction                                                                   | Titolo e pulsante.                                         |
| Conferma il giroconto                                         | Confirm the internal transfer                                                              | Titolo e pulsante.                                         |
| Carico i mesi…                                                | Loading the months…                                                                        |                                                            |
| da solo (Robin ha abbinato… da solo)                          | by itself                                                                                  | Nelle frasi; l’interruttore resta «Record automatically».  |

## Fase 6 (R594), approvate da user1 il 20 dicembre 2026

Parole di «Condominio», «Fornitori», «Tasse e stime», «Conguaglio» ed «Excel» che il glossario
non aveva, scelte secondo il «Tono».

| Italiano                                        | English                                                   | Note                                                                                                        |
| ----------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| In programma                                    | Scheduled                                                 | Stato di una rata del condominio non ancora scaduta.                                                        |
| Addebito atteso                                 | Expected debit                                            | Colonna delle rate del condominio.                                                                          |
| di cui proprietà                                | of which owner                                            | Colonna delle rate del condominio.                                                                          |
| Genere: Ordinaria                               | Kind: Ordinary                                            | «Straordinaria» è già «extraordinary»: «Extraordinary, all paid by the owner».                              |
| 1ª rata, Quale rata, Rate nell’anno             | 1st instalment, Which instalment, Instalments in the year | Numeri ordinali inglesi: 1st, 2nd, 3rd, 4th.                                                                |
| Mestiere                                        | Trade                                                     | Di un fornitore.                                                                                            |
| Idraulico, Elettricista, Fabbro, Pulizie, Altro | Plumber, Electrician, Locksmith, Cleaning, Other          | Sullo schermo; il registro delle modifiche resta italiano.                                                  |
| Dettagli voce per voce                          | Item-by-item details                                      | Le righe del documento del condominio.                                                                      |
| Differenza confermata                           | Difference confirmed                                      | Stato in «Tasse e stime».                                                                                   |
| Va bene così                                    | Looks right                                               | Pulsante di una discrepanza.                                                                                |
| Assegnata a                                     | Assigned to                                               | Colonna delle uscite «Tasse».                                                                               |
| sono pari                                       | nothing owed between … and …                              | Come «In pari → Nothing owed»: «nothing owed between Anna and Bruno»; «deve a» resta «owes … to».           |
| Si restituisce con la caparra                   | To refund with the deposit                                | Stato di un inquilino nel conguaglio: i soldi non sono ancora restituiti, come «Da restituire → To refund». |
| Stato del conguaglio                            | Settlement status                                         | I tre passi: chiuso, inviato, saldato.                                                                      |
| Dividi (un F24)                                 | Split                                                     | «Split the F24»; «Assegna» e «Cambia» sono già nel glossario.                                               |
| Da ricevere                                     | To receive                                                | Cifra del riepilogo del conguaglio, come «Da incassare».                                                    |
| da inserire                                     | to enter                                                  | Una stima che manca.                                                                                        |
| Quota costi                                     | Share of costs                                            | Il dettaglio di un inquilino nel conguaglio.                                                                |
| Copia e sostituisci                             | Copy and replace                                          | Le stime dell’anno prima.                                                                                   |

## Fase 7 (R595), approvate da user1 il 20 dicembre 2026

Parole di «Cronologia», «Storico» e «Registra un pagamento» che il glossario non aveva, scelte
secondo il «Tono». Le righe di «Cronologia» restano come le scrive il giornale, compreso «Motivo:»
accanto al motivo scritto da una persona (risposta 3).

| Italiano                                                          | English                                                                    | Note                                                             |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Oggi, Ieri                                                        | Today, Yesterday                                                           | I titoli dei giorni di «Cronologia»; poi «Saturday 28 November». |
| Chi, Ordine, Tutti                                                | Who, Order, All                                                            | I filtri di «Cronologia».                                        |
| Più recenti prima, Più vecchie prima                              | Newest first, Oldest first                                                 |                                                                  |
| Senza appartamento, Un’altra persona                              | No apartment, Someone else                                                 |                                                                  |
| Seleziona, Fine, Aggiungi alla selezione, Scelta anche            | Select, Done, Add to the selection, Also chosen                            | La scelta di più righe da annullare insieme.                     |
| Annullato; Annullato in parte; Non si può annullare               | Undone; Undone in part; It cannot be undone                                | All’inizio dei messaggi di «Annulla».                            |
| la cartella va controllata                                        | the folder needs checking                                                  | Come nei messaggi delle fasi prima.                              |
| Cambia lo scopo                                                   | Change the purpose                                                         | Di un giroconto, dal «⋯» della riga.                             |
| Mostra altre                                                      | Show more                                                                  |                                                                  |
| Saldato da tutti; Saldato, resta un conguaglio supplementare      | Paid in full by everyone; Paid in full, a supplementary settlement is left | Stati di un periodo in «Storico».                                |
| Inviato, saldi da ricevere o da rendere; Chiuso, da inviare       | Sent, balances to receive or to refund; Closed, to send                    |                                                                  |
| Finito, da chiudere; In corso, calcolo provvisorio                | Finished, to close; In progress, provisional calculation                   |                                                                  |
| Non si può calcolare ora                                          | Cannot be calculated now                                                   |                                                                  |
| Cedolare ripartita                                                | Cedolare secca share                                                       | Colonna di «Storico».                                            |
| Da versare                                                        | To pay                                                                     | Colonna di un’annualità importata.                               |
| Per tipologia; Calcolati da Robin; Dal file importato             | By type; Calculated by Robin; From the imported file                       | I gruppi di «Confronta due annualità».                           |
| non nel file                                                      | not in the file                                                            | Un dato che il vecchio Excel non aveva.                          |
| Correggi un pagamento, Salva la correzione                        | Correct a payment, Save the correction                                     |                                                                  |
| Stacca dal movimento                                              | Detach from the transaction                                                | «movimento» → «transaction» (scelta 15).                         |
| Secondo mese, Importo del secondo mese                            | Second month, Amount of the second month                                   |                                                                  |
| Cosa: Affitto, Caparra                                            | What: Rent, Deposit                                                        | La scelta di «Registra un pagamento».                            |
| 2026-27, fino a marzo; da aprile; solo aprile; da aprile a giugno | 2026-27, until March; from April; April only; April to June                | Le parti di un periodo diviso da un cambio di inquilini (R550).  |

## Fase 8 (R597), approvate da user1 il 20 dicembre 2026

Parole della Guida in inglese che il glossario non aveva, scelte secondo il «Tono». Le etichette
citate sono quelle dei cataloghi inglesi; i riepiloghi di «Cronologia», le parole dell'Excel e i
nomi dei file restano italiani come sono salvati.

| Italiano                                             | English                                             | Note                                                                                           |
| ---------------------------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Domande frequenti                                    | Frequently asked questions                          | Titolo della pagina `00` e della sua sezione nella Guida.                                      |
| Voci correlate                                       | Related pages                                       | L'ultima sezione di ogni pagina.                                                               |
| Quando serve: / Cosa succede dopo:                   | When: / What happens next:                          | L'inizio fisso dei paragrafi delle pagine.                                                     |
| Primo avvio                                          | Getting started                                     | Titolo della pagina `01`.                                                                      |
| Proprietà e tasse; Conguaglio e documenti; Strumenti | Property and taxes; Settlement and documents; Tools | Argomenti di «How to»; «Primi passi» è già «First steps», «Bollette e banca» «Bills and bank». |
| Uscite e giroconti                                   | Outgoings and internal transfers                    | Titolo della pagina `07`.                                                                      |
| Annullare e riparare                                 | Undo and repair                                     | Titolo della pagina `13`.                                                                      |
| Aggiornamenti dell'app                               | App updates                                         | Titolo della pagina `14`.                                                                      |
| pareggio (del saldo tra conti)                       | the last time nothing was owed                      | Come «Items since nothing was owed, on …» di «Balance between accounts».                       |
| prenotata (riga dell'estratto)                       | pending (not yet booked)                            | Una riga che la banca non ha ancora contabilizzato.                                            |
| versione di prova nel browser                        | trial version in the browser                        |                                                                                                |
| chi gestisce Robin                                   | whoever looks after Robin                           | Per le operazioni senza schermata.                                                             |
| scheda (di Impostazioni e della Home)                | card                                                | Come nei cataloghi («Updates card»).                                                           |
| scheda (sezione dell'appartamento)                   | tab                                                 |                                                                                                |
| menu a tendina                                       | drop-down menu                                      | I filtri di «History».                                                                         |
| avviso (di versione nuova)                           | notice                                              | «Robin … is available».                                                                        |
| Pulizia finale                                       | Final cleaning                                      | Esempio di trattenuta nel prospetto della caparra.                                             |
| saldo (pagamento che chiude un conto)                | balance payment                                     | Il secondo senso di «saldo», come in «Record a balance payment».                               |

## Suggerimenti delle icone (R601)

Le parole che compaiono al passaggio del mouse sulle icone d'azione (`iconAction`). Le altre
(«Modifica», «Togli», «Annulla» nel senso 2, «Segna pagata», «Aggiungi», «Chiudi», «Azioni»)
sono già sopra.

| Italiano         | English         | Nota                                  |
| ---------------- | --------------- | ------------------------------------- |
| Apri il PDF      | Open the PDF    | L'icona del documento.                |
| Apri la cartella | Open the folder | L'icona della cartella.               |
| Esporta          | Export          | L'icona della freccia verso il basso. |

## Seconda tornata della revisione dell'interfaccia (R602–R604)

Le parole nuove delle tre aree. Quelle già sopra («Rivedi», «Periodo», «Importo», «Segna
saldato», «Indietro») non si ripetono.

| Italiano                                                                         | English                                                                              | Nota                                                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Altre N cose da fare; Un'altra cosa da fare                                      | N more things to do; One more thing to do                                            | Link della Home verso «Scadenze».                                                                  |
| N/M in regola                                                                    | N/M up to date                                                                       | Affitti.                                                                                           |
| In regola: ogni mese fino a oggi pagato per intero.                              | Up to date: every month up to today paid in full.                                    | Nella «i» dei mesi degli affitti.                                                                  |
| N/M incassati                                                                    | N/M received                                                                         | Affitti, cella del totale; detto a voce «N su M incassati» / «N of M received».                    |
| N/M camere                                                                       | N/M rooms                                                                            | Riepilogo di «Aggiungi appartamento».                                                              |
| Importa le bollette                                                              | Import the bills                                                                     | Striscia dei passi, passo 5, sulla Home.                                                           |
| Il saldo è nel prospetto della caparra.                                          | The balance is in the deposit statement.                                             | Riquadro dell'uscita di un inquilino.                                                              |
| Robin · N appartamenti                                                           | Robin · N apartments                                                                 | Nome del marchio in alto a sinistra, link agli appartamenti.                                       |
| Toglie tutti i pagamenti dello stesso bonifico, anche di altri mesi o inquilini. | Removes all the payments of the same bank transfer, also of other months or tenants. | Prima di «Stacca» nel pannello di un pagamento.                                                    |
| Escludi                                                                          | Exclude                                                                              | Azione di una riga dei movimenti.                                                                  |
| Escludi il movimento                                                             | Exclude the transaction                                                              | Titolo del pannello.                                                                               |
| Scegli una voce dell’elenco.                                                     | Choose one from the list.                                                            | Errore di un campo a scelta.                                                                       |
| Che cos’è                                                                        | What it is                                                                           | Campo di un'uscita nei movimenti.                                                                  |
| Date                                                                             | Dates                                                                                | Titolo di gruppo di una bolletta.                                                                  |
| Avvisi; Chiudi gli avvisi                                                        | Warnings; Close the warnings                                                         | Striscia degli avvisi di una lettura.                                                              |
| C’è 1 avviso in «Da rivedere».; Ci sono N avvisi in «Da rivedere».               | There is 1 warning in «To review».; There are N warnings in «To review».             | Messaggio dopo una lettura o un'importazione.                                                      |
| cartelle delle bollette                                                          | bill folders                                                                         | Nome del menu «⋯» di «Bollette».                                                                   |
| Tieni la riga N                                                                  | Keep row N                                                                           | «Importa annualità conclusa».                                                                      |
| Vai alla scheda Excel                                                            | Go to the Excel tab                                                                  | Barra del conguaglio.                                                                              |
| Segna saldato: nome                                                              | Mark as paid in full: name                                                           | Nome dell'icona € nei dettagli di una riga del conguaglio; al passaggio del mouse «Segna saldato». |
| Annullare N modifiche?; Annullare 1 modifica?                                    | Undo N changes?; Undo 1 change?                                                      | Cronologia.                                                                                        |
| No; Sì, annulla N                                                                | No; Yes, undo N                                                                      | Cronologia.                                                                                        |

## Righe messe da parte (controllo del 30 dicembre 2026, BANK-1)

«Tieni» ed «Escludi» sono le parole approvate da user1 il 30 dicembre 2026.

| Italiano                           | English                        | Nota                                                                                               |
| ---------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| Righe messe da parte               | Rows set aside                 | Elenco in «Da rivedere · Movimenti»: le righe di un estratto che l'importazione non ha registrato. |
| Tieni                              | Keep                           | Azione di una riga messa da parte: è un altro movimento, e Robin lo registra.                      |
| Riga ancora prenotata dalla banca. | Row still pending at the bank. | Una riga messa da parte perché non ancora contabilizzata. Vedi «prenotata».                        |
