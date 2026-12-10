# Piano 74: la cartella degli affitti dei proprietari (R496)

> **Superato dal piano 94 (R521, risposta B di user1 del 10 dicembre 2026):** Robin non legge e non scrive più nelle cartelle dei proprietari; i campi `billsFolder` e `rentFolder` restano nei dati vecchi ma non si usano. Le bollette si importano da un'altra cartella scelta ogni volta («Importa da un'altra cartella»), con una copia in `Da_smistare`.


Richiesta di user1 del 7 dicembre 2026, dopo la prova sulla copia: Robin usa la struttura dei proprietari, non una cartella sua. Scelte di user1: la cartella degli affitti si chiede una volta per appartamento e si può cambiare; il contratto, comune a tutti gli inquilini, va per annualità in `<anno>/Contratto`; i moduli si chiamano come quelli dei proprietari.

## Cosa cambia

- **Cartella degli affitti** (`moduleTemplate.rentFolder`, id = appartamento, operazione `module.template`, annullabile): scelta nella scheda «Cartella e moduli» dell'inquilino o in «Moduli», da un elenco delle cartelle del gruppo con «affitt» o «contratt» nel nome (in alto o un livello sotto), oppure, nell'app, dal selettore di sistema dentro la cartella del gruppo. «Cambia» la sostituisce.
- **Cartella dell'inquilino**: `<cartella degli affitti>/<AAAA-AAAA>/Inquilini/<Nome>` dell'annualità del primo mese. Robin usa le cartelle che ci sono già: una sola `01.Inquilini` (o `Inquilini`) nell'anno, e una sola cartella che comincia con il nome dell'inquilino (`<Nome>_new`). Con due candidate non indovina: crea `<Nome>`.
- **Contratto**: `<cartella degli affitti>/<AAAA-AAAA>/Contratto`.
- **Nomi dei moduli**: `<AAAAMMGG>_<Nome>__<modulo>.docx`, con `cauzione_conferma` per «Cauzione o conferma» e il tipo con `_` per gli altri. Robin legge anche i nomi di prima (`<AAAA-MM-GG>_<modulo>.docx`) e i PDF con lo stesso schema.
- Senza cartella degli affitti l'app non crea cartelle né moduli: lo dice e offre la scelta. La riga di comando usa ancora la cartella di Robin dell'appartamento.
- I nomi delle persone nelle cartelle restano come scritti (spazi e accenti), senza i caratteri vietati da Windows.
- `DATA_FORMAT` 9.

Test: `packages/core/test/modules.test.ts`, `module-store.test.ts`, `documents-command.test.ts`; `apps/desktop/test/tenant-folder.test.ts`, `modules.test.ts`, `tenant.test.ts`, `documents.test.ts`.
