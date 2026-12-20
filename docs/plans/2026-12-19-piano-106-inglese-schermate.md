# Piano 106: Robin in inglese (schermate e Guida)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Questo piano è una proposta: nessuna fase parte prima delle risposte di user1 alle «Domande aperte». Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** in Impostazioni · «Aspetto», sotto «Tema», una scelta «Lingua» (Italiano, English) che vale per questo computer e mette in inglese le schermate di Robin e la Guida dentro l'app (richiesta di user1, 19 dicembre 2026: «la possibilità di switchare in inglese»; ambito deciso lo stesso giorno: prima «solo le schermate», poi «inglese anche in guida»).

**Che cosa resta in italiano (ambito di user1):**

- i file Excel (`excel.ts`, `excel-owners.ts` del core) e i documenti per gli inquilini (moduli Word, `modules.ts` del core); la «Lingua dei moduli» dell'inquilino (`language` di `tenant`) è un'altra cosa e non cambia;
- tutto ciò che è scritto nella cartella condivisa: riepiloghi del giornale, nomi delle cartelle e dei file generati, note e nomi scritti dalle persone (vedi «Testo già scritto sul disco»);
- i messaggi della riga di comando (`COMMAND_MESSAGES`, `scripts/estratti.mjs`) e i messaggi del lettore Python;
- nomi nel codice e commenti: restano in inglese, come oggi.

**Spec:** non c'è un disegno separato; questo piano fa da proposta. Le scelte segnate «(proposta)» diventano decisioni solo con le risposte di user1, da scrivere in R576.

**Architecture (proposta, approccio A):** un catalogo di testi per modulo, con chiavi e tipi, senza dipendenze nuove. Ogni vista `x.ts` prende i suoi testi da un file accanto `x.text.ts` con due tabelle, `it` e `en`; la tabella inglese ha per tipo la forma di quella italiana, quindi una chiave mancante è un errore di `tsc`. Le frasi con numeri, nomi o plurali sono funzioni (una per lingua), non stringhe con segnaposto. Un modulo nuovo `apps/desktop/src/i18n.ts` tiene la lingua in vigore e la funzione che sceglie la tabella. La lingua sta in `machine-settings.json` (campo `language`, che lo schema ha già), come il tema; si legge **prima** di caricare le viste e il cambio salva e ricarica la finestra (come il cambio di gruppo del piano 104). Il core non riceve nessuna lingua: dà codici e valori, le schermate li trasformano in testo.

**Tech Stack:** TypeScript strict, zod, vitest con happy-dom. Nessuna dipendenza nuova, nessun Rust, `DATA_FORMAT` invariato.

## Che cosa c'è oggi (lettura del codice, 19 dicembre 2026)

I numeri vengono da un conteggio sull'albero sintattico di TypeScript (stringhe e modelli di stringa che sembrano testo per una persona); sono stime, buone a ±10%.

**Schermate (`apps/desktop/src`, 100 file `.ts`, 39.729 righe):**

- I testi italiani sono **scritti dentro i file delle viste**, non in tabelle: circa **3.100 stringhe in 83 file** (80 senza contare quelle solo in errori lanciati). Di queste, circa **510 sono frasi composte** con valori dentro (modelli di stringa), 39 sono unite con `+`, e circa **123 scelgono singolare o plurale** con `n === 1 ? … : …`.
- Circa **570 stringhe in 58 file sono in costanti di modulo** (tabelle come `CHOICES` di `theme.ts`, `MONTH_NAMES`, `ERRORS`): si calcolano quando il file viene caricato, quindi la lingua deve essere nota prima.
- Per area (stringhe): cornice, Impostazioni, primo avvio, cartella, Cerca, avatar e pezzi comuni circa 570 in 27 file; Home e Appartamenti (con «Nuovo appartamento») circa 500 in 9; inquilini, affitti, caparra, moduli, subentro circa 455 in 14; bollette e «Da rivedere» circa 320 in 13; banca (movimenti, estratti, scadenze) circa 460 in 6; condominio, tasse, conguaglio, pagina Excel circa 520 in 8; Cronologia e notifiche circa 240 in 2. `demo-data.ts` (47) sono dati inventati e restano come sono.
- I file più grossi: `movements.ts` 219, `apartment-new.ts` 210, `notifications.ts` 151, `payables.ts` 140, `taxes.ts` 138, `condo.ts` 110.
- `index.html` ha `<html lang="it">` e il titolo «Robin»; `tauri.conf.json` ha solo «Robin». Nessun menu nativo con testo.
- CSS: nessun testo in `content:`.

**Dal core (`packages/core/src`, 117 file):** il conteggio grezzo dà circa 1.000 stringhe, ma poche arrivano alle schermate:

| Canale                                                                           | Stringhe  | Arriva alle schermate?                                               | Ha un codice?                                         |
| -------------------------------------------------------------------------------- | --------- | -------------------------------------------------------------------- | ----------------------------------------------------- |
| `commands/messages.ts` (`COMMAND_MESSAGES`)                                      | 225       | No (R387), con un'eccezione: `registration-data.ts:159`              | Sì, è una tabella per codice                          |
| `model.ts`, `journal.ts` (descrizioni degli schemi, errori di validazione)       | circa 165 | No, sono già in inglese                                              | —                                                     |
| Errori lanciati (`throw`)                                                        | 128       | No, sono per chi programma                                           | —                                                     |
| Excel (`excel.ts`, `excel-owners.ts`, `xlsx-write.ts`) e moduli (`modules.ts`)   | circa 155 | Fuori ambito: restano italiani                                       | —                                                     |
| Riepiloghi del giornale (`summary:`)                                             | circa 100 | Sì, in «Cronologia» e nello stato della cartella; **scritti sul disco** | Solo il tipo dell'operazione (`kind`, circa 70 tipi)  |
| Motivi di «Da rivedere» (`confirmation.ts`, `bill-import.ts`, `proposal.ts`)     | circa 75  | Sì; calcolati a ogni lettura, non salvati                            | `confirmation` sì (`codes`); `proposal` in parte no   |
| Nomi dei campi (`FIELD_LABELS` di `proposal.ts`)                                 | circa 15  | Sì                                                                   | Sì (nome del campo)                                   |
| Sola lettura (`readOnlyMessage` di `assess.ts`)                                  | circa 23  | Sì                                                                   | Sì (`ReadOnlyCode`)                                   |
| Periodo chiuso, caparra, tasse e altri rifiuti (`closed-period-guard.ts`, …)     | circa 80  | Sì, alcuni                                                           | In parte                                              |

In tutto circa **190 stringhe del core arrivano alle schermate senza passare dal disco**, più i circa 100 riepiloghi che sono sul disco.

**Da Python (`python/bollette_pdf`):** 6 controlli in `checks.py`, ognuno con codice e due frasi (12 frasi). Arrivano a «Da rivedere» come `checks[].message`, con il loro `code`; non sono salvati nei dati. Il resto del testo Python è per la riga di comando.

**Logica che dipende da una frase italiana (da sistemare prima di tradurre quell'area):** `review-data.ts:161` (`startsWith('Una registrazione di questo file')`), `review-model.ts:129` (`startsWith('Lettura da confermare:')`), `review.ts:509` (`includes(c.message)`), `takeover-data.ts:140` (`startsWith('Recupero ')`), `taxes.ts:794` (`label === 'Differenza'`), `apartment-new.ts:937` (`title === 'Inquilini'`).

**Formati:**

- Importi: `formatEuro` del core, scritto a mano (`€ 1.234,56`, `- € 63,00`), usato in circa 170 punti; la lettura degli importi e delle percentuali scritti dalle persone (12 punti) segue lo stesso formato.
- Date: `day()` (`12/11/2026`), `monthName()` e `monthOnly()` di `view-util.ts` (115 usi), `MONTH_NAMES` del core; tre `Intl.DateTimeFormat('it-IT')` (`home.ts`, `folder-status.ts`, `notifications.ts`).
- Elenchi: `list()` («A, B e C»). Ordinamenti: `localeCompare(…, 'it')` in circa 25 punti.

**Test:**

- `apps/desktop/test`: 88 file, circa 1.450 casi. Circa **1.090 righe di controllo con testo italiano in 70 file**, e circa **430 righe che cercano un elemento dalla sua etichetta italiana** (`buttonNamed('Salva')`, `click(…)`).
- `packages/core/test`: circa 180 righe con testo italiano in 57 file, quasi tutte sui riepiloghi del giornale e sui rifiuti: restano come sono, perché quel testo non cambia.

**Impostazione per computer:** `machine-settings.ts`, file `machine-settings.json` nella cartella di configurazione dell'app, mai nella cartella condivisa. Il tema è `theme: z.enum(['light','dark','system']).optional().catch(undefined)`; mancante vuol dire chiaro. La scheda «Aspetto» è `renderAppearanceCard` di `theme.ts`: il cambio vale subito e poi si salva con `updateMachineSettings`. Lo schema ha **già** `language: z.string().min(1).optional()`, che nessuno legge né scrive.

**Guida (`docs/wiki`):**

- 16 pagine: `00-domande-frequenti.md` (33 domande in 7 gruppi) e `01`–`15`. In tutto **circa 28.600 parole**, 209 titoli, 9 segnaposto di immagini. Le etichette citate tra «» sono **1.412 (753 diverse)** e, per regola del `README.md`, devono esistere così nel codice.
- `guide-data.ts` le mette nell'app con `import.meta.glob('docs/wiki/[0-9][0-9]-*.md')` e le carica solo quando si apre la Guida. L'indirizzo di una pagina è il nome del file (`#/guida/05-bollette`); il titolo è il primo `# …`; l'argomento è la prima riga `<!-- ARGOMENTO: … -->`. I collegamenti tra pagine sono `[Bollette](05-bollette.md)`: solo a pagine intere, senza ancore dentro la pagina. «Cerca» non cerca nella Guida.
- `guide.test.ts` controlla: tutte le pagine ci sono, le domande per prime, i 7 nomi dei gruppi **in italiano**, 33 domande, solo la sintassi ammessa, ogni pagina con argomento e «Voci correlate», collegamenti solo a pagine che esistono.

## Approcci

| Approccio                                                                                                                  | Costo                                                                                                                                                                                                                         | Pro                                                                                                                    | Contro                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Catalogo con chiavi e tipi, per modulo** (`x.text.ts` con `it` e `en`, funzioni per le frasi composte)                | Tocca una volta tutte le circa 3.100 stringhe in 83 file; circa 80 file nuovi piccoli. Nessuna dipendenza.                                                                                                                    | `tsc` trova ogni testo mancante; plurali e ordine delle parole liberi in ogni lingua; i testi di una pagina stanno insieme | Il cambio più grande nei file delle viste                                                                                                                                               |
| **B. La frase italiana come chiave** (`t('Salva')` più un dizionario italiano → inglese)                                   | Stesse 3.100 stringhe, ma il cambio è avvolgere la stringa; un solo file di dizionario.                                                                                                                                       | Il cambio più piccolo; l'italiano resta leggibile nel codice                                                           | Nessun controllo di tipo: una frase senza traduzione resta italiana in silenzio; una parola con due sensi («Chiudi», «Periodo») ha una sola traduzione; le 510 frasi composte e i plurali vogliono comunque funzioni; cambiare una virgola in italiano perde la traduzione |
| **C. Una libreria** (per esempio i18next, `@formatjs/intl` o typesafe-i18n; licenza e data di pubblicazione da verificare con `pnpm licenses:check` e la regola delle due settimane, se mai scelta) | Lo stesso lavoro di estrazione di A, più la dipendenza, `pnpm licenses:check`, peso nell'app, un formato di messaggi da imparare.                                                                                             | Plurali ICU, strumenti di estrazione                                                                                   | Italiano e inglese hanno solo singolare e plurale: le regole ICU non servono; i tipi di A sono più stretti; una dipendenza per ciò che fanno poche righe                               |

**Consigliato: A.** Il lavoro vero è lo stesso in tutti e tre (passare 3.100 stringhe); A è l'unico in cui il compilatore dice quando manca un testo, e questo conta perché ogni PR futura che aggiunge un'etichetta deve aggiungerla in due lingue. Non serve una libreria: due lingue, due forme di plurale, formati scritti a mano che restano.

**Come cambia la lingua (proposta):** `main.ts` carica già le viste con `import()` dinamici (`first-run`, `shell-demo`), dopo `machine-settings`; oggi però il tema si mette più tardi (`first-run.ts:1213`, `shell-demo.ts:600`). `main.ts` aspetta quindi la lettura di `language` prima di quei due `import()`, la passa a `i18n.ts` e mette `lang` su `<html>`; se le impostazioni non si leggono vale l'italiano. Fuori dall'app (build di sviluppo nel browser, `?prova`) non c'è un file delle impostazioni: lì la lingua viene dall'indirizzo, `?lingua=en`, accanto a `?prova`. La scelta in «Aspetto» salva e ricarica la finestra. Le due frasi di `main.ts` stesso (la riga della versione e «Non è stato possibile aprire Robin») restano scritte lì in due lingue, perché servono prima di tutto il resto. Così le 570 stringhe in costanti di modulo non vanno riscritte come funzioni. Alternativa scartata: cambiare a finestra aperta, che vorrebbe ogni tabella calcolata al momento dell'uso e ogni vista ridisegnata.

## Testo già scritto sul disco

La lingua è di un computer, la cartella è di tutti: ciò che si scrive nella cartella non può dipendere dalla lingua di chi scrive, altrimenti «Cronologia» avrebbe righe in due lingue e i file due nomi.

**Regola (proposta):** i dati sul disco restano in italiano e non cambiano con la lingua. Vale per:

- i riepiloghi del giornale (`summary`, circa 100 frasi nel core e 8 nelle schermate), compresi «Annullata: …» e il motivo scritto dalla persona;
- i nomi delle cartelle e dei file generati (`Da_smistare`, `Riservato_proprietari`, i nomi degli Excel e delle ricevute): circa 105 punti nel codice, e i percorsi che la Guida cita;
- note, nomi di appartamenti, inquilini, fornitori e ogni testo scritto dalle persone.

**Che cosa mostra la schermata inglese:** il riepilogo com'è, in italiano, segnato `lang="it"` per i lettori di schermo; tutto il resto della riga (chi, quando, appartamento, «Undo», filtri, icona) in inglese. I nomi delle cartelle si mostrano come sono sul disco. L'alternativa (un titolo inglese per tipo di operazione, con il riepilogo italiano sotto) è la domanda 3.

## Formati in inglese

**Proposta:** in inglese cambiano solo le parole.

- Importi: restano `€ 1.234,56` e `- € 63,00`. È una regola di `CLAUDE.md`, gli Excel e i documenti restano così, e i campi dove si scrive un importo leggono lo stesso formato: due formati vorrebbero due letture, con il rischio di leggere `1,234` come 1 euro e 23.
- Date: restano `12/11/2026` (giorno/mese/anno, come nell'inglese britannico); mesi `YYYY-MM` nei dati come oggi.
- Nomi dei mesi e dei giorni in inglese («November 2026»); i tre `Intl.DateTimeFormat` passano a `en-GB`.
- Elenchi: «A, B and C». Ordinamenti: restano `'it'` (l'ordine dei nomi non deve cambiare con la lingua).

È la domanda 1 per user1.

## Global Constraints

Da `CLAUDE.md` (testo esatto):

- «Importi in centesimi interi (`Cents`, tipo con marchio), mai decimali; date `YYYY-MM-DD`, mesi `YYYY-MM`; calcoli sulle date solo con interi e UTC. Formato `€ 1.234,56`, negativi `- € 63,00`.»
- «`packages/core` è puro: niente rete, niente `node:*`, niente `Date.now()`, `new Date()` senza argomenti, `Math.random()`, `crypto.randomUUID()`; orologio e generatore di `id` sono argomenti.»
- «Nomi nel codice e commenti in inglese; interfaccia, messaggi, documenti ed Excel in italiano.» **Questa riga va cambiata nella Fase 0** (proposta: «…; interfaccia e Guida in italiano e in inglese; messaggi della riga di comando, dati sul disco, documenti ed Excel in italiano»), con l'accordo di user1.
- «Qualità: TypeScript strict, ESLint, Prettier, `tsc --noEmit`, copertura almeno 90% sulle righe di `packages/core/src`; i test passano anche con `TZ=Pacific/Auckland` e `TZ=America/Los_Angeles`.»
- «Mai dati reali nel repository, solo fixture anonimizzate (`pnpm data:check`); nessun dato personale nei log.»

Del piano:

- Il core non ha una lingua: nessuna variabile globale, nessun argomento «lingua». Dove oggi dà solo una frase, aggiunge un codice (e i valori che servono alla frase); la frase italiana resta per la riga di comando.
- Lingua mancante o sconosciuta in `machine-settings.json` vuol dire italiano; un valore che questa versione non conosce non fa dimenticare il resto (`.catch(undefined)`, come `theme`).
- Con la lingua italiana nessun testo cambia: ogni fase è un cambio senza effetti per chi non tocca «Lingua».
- Niente scritto nella cartella condivisa dipende dalla lingua.
- `pnpm test` da solo, mai insieme ad altri vitest.

## Review Focus

- **Una fase non cambia l'italiano:** i test esistenti passano senza modifiche; un test modificato in una fase di traduzione è un segnale da spiegare.
- **Niente inglese sul disco:** con la lingua inglese, ogni operazione scrive lo stesso giornale e gli stessi nomi di file di prima (un test per fase scrive un'operazione in inglese e confronta il riepilogo).
- **Frasi composte:** nessuna frase inglese fatta unendo pezzi tradotti a parte; una funzione per frase, con il plurale dentro.
- **Logica sulle frasi:** i sei punti elencati sopra passano ai codici prima che la loro area sia tradotta.
- **Guida:** una pagina inglese più vecchia di quella italiana non passa i test.

---

## Fasi

Ogni fase è una PR che può uscire da sola. Finché le fasi 1–7 non sono finite, la scelta «Lingua» si vede solo nelle build di sviluppo e in `?prova` (proposta, domanda 6), così l'app installata non mostra mai schermate metà e metà.

### Fase 0: le fondamenta

**Files:** crea `apps/desktop/src/i18n.ts` e il suo test; modifica `machine-settings.ts` (`language` diventa `z.enum(['it','en']).optional().catch(undefined)`), `main.ts` (lingua letta prima delle viste, `lang` su `<html>`), `theme.ts` e `theme.text.ts` (riga «Lingua» nella scheda «Aspetto», prima vista convertita), `view-util.ts` (mesi, `list()`, `day()` per lingua), `CLAUDE.md`, `docs/glossary.md`.

**Misura:** 6 file modificati, 3 nuovi, circa 30 stringhe.

- [x] Glossario: `docs/glossary.md` ha già circa 130 termini italiano → inglese, ma scelti per i nomi nel codice (`settlement`, `deposit`). user1 lo rilegge come testo per le schermate prima di tradurre e segna i termini che restano italiani (domande 4 e 5); la sua prima riga, che dice l'interfaccia solo in italiano, si aggiorna.
- [x] `i18n.ts`: lingua in vigore, scelta della tabella, tipo che obbliga `en` ad avere le chiavi di `it`.
- [x] `main.ts`: la lingua letta (impostazioni nell'app, `?lingua=en` nel browser di sviluppo) prima di caricare `first-run` e `shell-demo`; test che una vista caricata dopo ha le sue costanti di modulo in inglese.
- [x] Impostazione `language` e riga «Lingua» in «Aspetto»; il cambio salva e ricarica.
- [x] Mesi, giorni ed elenchi per lingua; importi e date secondo la risposta alla domanda 1.
- [x] **Test di guardia:** un test legge i file delle viste con l'analizzatore di TypeScript e fallisce se un file già convertito ha un testo per una persona fuori dal suo `.text.ts`. L'elenco dei file ancora da convertire è nel test e si accorcia a ogni fase; alla fine è vuoto.
- [x] **Secondo insieme di test:** un progetto vitest `en` con un file di preparazione che mette la lingua inglese prima che le viste siano caricate. Per ogni vista convertita, un file `test/en/<vista>.test.ts` la disegna con le fixture che ci sono già e controlla titolo, pulsanti principali e una frase composta con singolare e plurale.

### Fase 1: cornice e navigazione

**Files:** `shell.ts`, `shell-demo.ts`, `settings.ts`, `settings-data.ts`, `first-run.ts`, `welcome.ts`, `setup-steps.ts`, `group-folders.ts`, `folder-status.ts`, `folder-data.ts`, `updates.ts`, `trial-folder.ts`, `ready.ts`, `search.ts`, `search-data.ts`, `avatar.ts`, `avatar-data.ts`, `info-tip.ts`, `row-menu.ts`, `closed-note.ts`, `period-title.ts`, `toast.ts`, `signs.ts`, `guide.ts` (solo la cornice della Guida), `assess.ts` del core (i codici ci sono già: le frasi di sola lettura passano alle schermate).

**Misura:** circa 27 file, circa 570 stringhe (di cui 23 dal core). La più grossa per numero di file, la più semplice per frasi.

### Fase 2: Home e Appartamenti

**Files:** `home.ts`, `home-model.ts`, `apartments.ts`, `apartment-new.ts`, `apartment-new-data.ts`, `supplies-view.ts`, `supply-link-view.ts`, `period-change-box.ts`, `removals-data.ts`.

**Misura:** 9 file, circa 500 stringhe, molte frasi composte (`apartment-new-data.ts` ne ha 34, `home-model.ts` 20). Prima: `apartment-new.ts:937` non confronta più il titolo «Inquilini».

### Fase 3: inquilini, affitti, caparra, moduli

**Files:** `tenant.ts`, `tenant-data.ts`, `tenants.ts`, `tenants-data.ts`, `tenant-folder-data.ts`, `rent.ts`, `balances.ts`, `balances-data.ts`, `payment-panel.ts`, `payment-data.ts`, `modules.ts`, `modules-data.ts`, `takeover.ts`, `takeover-data.ts`.

**Misura:** 14 file, circa 455 stringhe. Prima: `takeover-data.ts:140` passa a un codice. Le schermate dei moduli sono in inglese; i moduli Word che producono restano nella lingua dell'inquilino.

### Fase 4: bollette e «Da rivedere»

**Files:** `bills.ts`, `bills-data.ts`, `bill-add.ts`, `bill-add-data.ts`, `review.ts`, `review-model.ts`, `review-data.ts`, `import-pdfs-data.ts`, `inbox.ts`, `past-import.ts`, `past-import-data.ts`, `folder-files-data.ts`, `pdf-view.ts`; nel core `proposal.ts`, `confirmation.ts`, `bill-import.ts` (un codice per ogni motivo che oggi è solo una frase).

**Misura:** 13 file più 3 del core, circa 320 stringhe delle schermate, circa 90 del core e 12 frasi dei controlli Python (tradotte dal loro `code`, senza toccare Python). Prima: i tre punti di `review*.ts` che confrontano frasi passano ai codici. È la fase con più lavoro nel core.

### Fase 5: banca

**Files:** `movements.ts`, `movements-data.ts`, `statement-import.ts`, `statement-import-data.ts`, `payables.ts`, `payables-data.ts`.

**Misura:** 6 file, circa 460 stringhe; `movements.ts` da solo ne ha 219 con 41 frasi composte.

### Fase 6: condominio, tasse, conguaglio

**Files:** `condo.ts`, `condo-data.ts`, `taxes.ts`, `taxes-data.ts`, `settlement.ts`, `settlement-data.ts`, `excel.ts` (la pagina, non i file), `registration-data.ts`; nel core i rifiuti di periodo chiuso, caparra e tasse che arrivano alle schermate.

**Misura:** 8 file, circa 520 stringhe delle schermate e circa 80 del core. Prima: `taxes.ts:794` non confronta più «Differenza»; `registration-data.ts:159` non mostra più una frase di `COMMAND_MESSAGES`. Nessuna regola di calcolo cambia.

### Fase 7: Cronologia e notifiche

**Files:** `history.ts`, `notifications.ts`.

**Misura:** 2 file, circa 240 stringhe, più i titoli per tipo di operazione (circa 70) se user1 sceglie la risposta B alla domanda 3. Alla fine di questa fase l'elenco del test di guardia è vuoto e la scelta «Lingua» si vede anche nell'app installata.

### Fase 8: la Guida in inglese

Dopo le schermate, così ogni etichetta citata nella Guida inglese è quella che la schermata mostra davvero.

**Dove stanno le pagine (proposta):** `docs/wiki/en/<stesso nome del file>.md`. Stesso nome vuol dire stesso indirizzo (`#/guida/05-bollette`) nelle due lingue e collegamenti tra pagine che non cambiano. La prima riga resta `<!-- ARGOMENTO: … -->` con il nome dell'argomento in inglese; la seconda è `<!-- FONTE: <impronta> -->`, l'impronta della pagina italiana da cui è stata tradotta.

**Come sceglie la lingua:** `guide-data.ts` carica anche `docs/wiki/en/*.md` e dà le pagine della lingua in vigore. **Pagina inglese mancante:** si mostra quella italiana, segnata `lang="it"`, con una riga in cima «This page is not in English yet». **Pagina inglese più vecchia:** non può arrivare in una versione, perché il test la ferma (sotto); a finestra aperta non serve nessun avviso.

**Il controllo (test `guide.test.ts`):**

- le due lingue hanno le stesse pagine (finita la fase; prima, ogni pagina inglese deve avere la sua italiana);
- stessa sequenza di livelli dei titoli (`#`, `##`, `###`), quindi stesso numero di gruppi e di domande (33) nelle domande frequenti; stessi collegamenti, nello stesso ordine; stessa divisione delle pagine per argomento;
- stessa sintassi ammessa; «Voci correlate» diventa «Related pages» alla fine di ogni pagina;
- l'impronta in `FONTE` è quella della pagina italiana di adesso: chi cambia una pagina italiana e non quella inglese vede il test fallire;
- (consigliato) ogni etichetta citata tra virgolette nelle pagine inglesi esiste nei cataloghi inglesi.

**Mantenimento:** ogni PR che cambia una schermata aggiorna già la Guida italiana; da questa fase aggiorna anche la pagina inglese e la sua impronta, nella stessa PR. Traduce l'agente che fa la PR, con il glossario della Fase 0. Chi rilegge l'inglese è la domanda 7. Costo stimato: circa il doppio del tempo di Guida per ogni PR di schermate; `docs/wiki/README.md` prende la regola.

**Misura:** 16 pagine, circa 28.600 parole, 1.412 etichette citate da far combaciare con i cataloghi. Tre PR: (a) meccanismo, controllo, domande frequenti e pagine 01–03 (circa 6.000 parole); (b) pagine 04–09; (c) pagine 10–15. Tra una e l'altra vale la regola della pagina mancante. **Files:** `guide-data.ts`, `guide.ts`, `guide.text.ts`, `guide.test.ts`, `docs/wiki/en/*.md`, `docs/wiki/README.md`.

### Per ogni fase

- [ ] Test `test/en/…` che falliscono, poi cataloghi e viste; l'elenco del test di guardia si accorcia.
- [ ] Nei cataloghi le frasi sono proprietà (`count: (n: number) => …`), mai metodi abbreviati (`count(n) { … }`): con un metodo abbreviato `tsc` non controlla che `en` abbia gli stessi argomenti di `it`.
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` da solo e dalla radice (`pnpm --filter desktop test` salta `test/en`); i file di test toccati anche con `TZ=America/Los_Angeles` e `TZ=Pacific/Auckland`.
- [ ] Guida italiana: una riga su «Lingua» nella pagina delle Impostazioni (Fase 0); nelle altre fasi la Guida italiana non cambia.
- [ ] Revisore distinto, fino a 5 giri; voce in `docs/progress.md`.

**Come restano verdi i test italiani:** la lingua predefinita è l'italiano e i test esistenti non la toccano, quindi le circa 1.090 righe di controllo e le 430 ricerche per etichetta non cambiano. L'inglese ha tre reti: il tipo (ogni chiave in due lingue), il test di guardia (nessun testo fuori dai cataloghi) e i test `en` (una vista per file, pochi controlli mirati: circa 80 file piccoli alla fine, non una copia dei 1.450 casi).

**Misura totale:** circa 3.100 stringhe delle schermate, circa 190 del core, 28.600 parole di Guida; 9 fasi, circa 11 PR.

## Domande aperte per user1

1. **Importi e date in inglese.** A: come in italiano, `€ 1.234,56` e `12/11/2026`, solo i nomi dei mesi in inglese (consigliato: una sola lettura degli importi, uguale a Excel e documenti). B: importi all'inglese `€1,234.56` (vuole una seconda lettura dei campi e cambia la regola di `CLAUDE.md`). C: come A ma date scritte `12 Nov 2026`.
2. **Rifiuti e motivi del core.** A: tradotti nelle schermate dal loro codice; il core aggiunge i codici che mancano e tiene le frasi italiane per la riga di comando (consigliato). B: restano in italiano anche nella schermata inglese (meno lavoro nelle fasi 4 e 6, ma schermate miste proprio nei messaggi d'errore).
3. **Riepiloghi in «Cronologia».** A: restano in italiano come sono sul disco, il resto della riga in inglese (consigliato: nessun dato cambia, niente da mantenere). B: in più un titolo inglese per tipo di operazione (circa 70 titoli), con il riepilogo italiano sotto. C: riepiloghi riscritti in inglese dai dati dell'operazione (vorrebbe cambiare il formato del giornale: sconsigliato).
4. **Chi controlla l'inglese delle schermate.** A: l'agente traduce, user1 approva prima il glossario e poi guarda ogni fase nell'app (consigliato). B: come A, più una rilettura di user2 o di un madrelingua alla fine. C: nessun controllo oltre ai test.
5. **Termini che restano italiani.** A: IMU, TARI, F24, cedolare secca e i nomi delle cartelle restano italiani; conguaglio, caparra, giroconto e simili si traducono secondo il glossario (consigliato). B: anche conguaglio e caparra restano italiani. C: tutto tradotto, con il termine italiano tra parentesi la prima volta.
6. **Quando si vede la scelta «Lingua».** A: nell'app installata solo quando tutte le schermate sono tradotte, prima solo in sviluppo e `?prova` (consigliato). B: subito, con le pagine non ancora tradotte in italiano.
7. **Guida inglese.** (a) Chi rilegge: A user1 a campione per pagina (consigliato), B user2 o un madrelingua, C nessuno. (b) Pagina inglese mancante: A quella italiana con un avviso (consigliato), B la pagina non compare. (c) Va bene che una PR non passi i test se cambia la Guida italiana senza quella inglese? A sì (consigliato), B solo un avviso.
8. **Lingua al primo avvio.** A: sempre italiano finché non si cambia in «Aspetto» (consigliato: è ciò che è stato chiesto). B: segue la lingua del computer.

## Risposte di user1 (20 dicembre 2026)

user1 ha preso tutte le scelte consigliate («Sì, tutte consigliate»):

1. Importi e date restano `€ 1.234,56` e `12/11/2026`; i nomi dei mesi in inglese.
2. Rifiuti e motivi del core tradotti a schermo per codice; il core resta in italiano per la riga di comando.
3. Le righe di «Cronologia» restano in italiano, come sono salvate.
4. Traduce l'agente; user1 approva prima il glossario e guarda ogni fase.
5. IMU, TARI, F24, cedolare secca e i nomi delle cartelle restano in italiano; conguaglio, caparra e giroconto si traducono.
6. «Lingua» compare nell'app installata solo quando tutte le schermate sono pronte; prima solo in sviluppo e con `?prova`.
7. Guida in inglese: user1 la rilegge a campione; se una pagina inglese manca si vede quella italiana con un avviso; un test blocca la PR che cambia la pagina italiana senza quella inglese.
8. Al primo avvio la lingua è l'italiano, finché non si cambia in «Aspetto».

user1 ha poi approvato anche la modifica della riga di `CLAUDE.md` sull'interfaccia e il glossario delle schermate (`docs/glossary-schermate.md`): la Fase 0 è in R578.

## Che cosa non comprende

- Excel, documenti per gli inquilini e moduli Word in inglese; nessun cambio a `python/`.
- Messaggi della riga di comando (`pnpm estratti`) in inglese.
- Tradurre o riscrivere ciò che è già sul disco: riepiloghi del giornale, nomi di cartelle e file, note.
- Una terza lingua, una lingua per persona o per gruppo (la scelta è del computer), il cambio a finestra aperta senza ricaricare.
- Le immagini della Guida (non ci sono ancora), le note di versione e i testi dell'installatore.
- Qualsiasi regola di calcolo e qualsiasi cambio di `DATA_FORMAT`.
