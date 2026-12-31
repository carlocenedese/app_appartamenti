import type { TransferPurpose } from '@bollette/core';
import { texts } from './i18n';
import type { UndoAutomaticResult } from './notifications';

type Said = Exclude<UndoAutomaticResult, `undone-class-rule-${number}`>;

/**
 * Italian whatever the language: part of the summary of the row, as the journal keeps it (answer 3
 * of user1): «Motivo» stays beside the reason a person wrote.
 */
export const JOURNAL = {
  withReason: (summary: string, reason: string): string => `${summary} Motivo: ${reason}`,
};

/** The texts of notifications.ts, «Cronologia» (History). */
export const TEXT = texts<{
  undo: Record<Said, string>;
  /** After `undo['undone-class']`: the outgoings its rule had classified, back to classify. */
  classRule: (n: number) => string;
  /** Undone in part: `rest` says why the others were not. */
  partly: (rest: string) => string;
  failed: string;
  /** The name of the page, as the messages of the other pages say it. */
  history: string;
  /** A message that does not say yet that it can be undone from History. */
  alsoUndo: (text: string) => string;
  undoLabel: string;
  undoJust: string;
  purposes: Record<TransferPurpose, string>;
  purposeStale: string;
  /** `follows`: the two accounts are remembered for the next transfers too. */
  purposeChanged: (follows: boolean) => string;
  purposeSame: string;
  purposeFolder: string;
  purposeGone: string;
  /** A summary of the journal named in a sentence. */
  quote: (summary: string) => string;
  someoneElse: string;
  robin: string;
  apartment: string;
  who: string;
  all: string;
  noApartment: string;
  anApartment: string;
  newestFirst: string;
  oldestFirst: string;
  order: string;
  /** «Filtra», with the number of filters in force. */
  filter: (active: number) => string;
  filters: string;
  close: string;
  removeFilter: (name: string) => string;
  today: string;
  yesterday: string;
  title: string;
  info: string;
  /** `n` chosen, 0 before any. */
  undoChosen: (n: number) => string;
  undoChosenName: (n: number) => string;
  /** Choice 32: the line that asks before «Annulla N» (R604). */
  confirmUndo: (n: number) => string;
  no: string;
  yesUndo: (n: number) => string;
  done: string;
  /** `name` and `needs` already quoted, `needs` joined; `many`: more than one. */
  refusedNow: (name: string) => string;
  onlyWith: (name: string, needs: string, many: boolean) => string;
  addToSelection: string;
  alsoChosen: (name: string) => string;
  undoneChanges: (n: number) => string;
  noChanges: string;
  noFiltered: string;
  choose: (name: string) => string;
  select: string;
  purposeOf: (name: string) => string;
  changePurpose: string;
  changePurposeOf: (name: string) => string;
  changePurposeMenu: string;
  purposeFailed: string;
  more: string;
}>({
  it: {
    undo: {
      undone: 'Registrazione annullata: il PDF è tornato in Da_smistare.',
      'undone-owners':
        'Registrazione annullata. Il PDF resta nella tua cartella delle bollette, dove era archiviato: Robin non la usa più.',
      'undone-not-moved':
        'Registrazione annullata. Il PDF non è tornato in Da_smistare da solo: spostalo tu.',
      'undone-run': 'Annullato: i movimenti tornano in Da rivedere.',
      'partial-run':
        'Annullato in parte: quello che è cambiato dopo, da cui dipendono altri dati o che è in un periodo chiuso resta com’è.',
      'refused-run':
        'Non si può annullare: è cambiato dopo, altri dati dipendono da questi movimenti, il periodo è chiuso, o la cartella va controllata.',
      'undone-change': 'Annullato: la voce è tornata com’era prima.',
      'undone-new': 'Annullato: la voce non c’è più.',
      'undone-dismiss': 'Annullato: il documento torna in Da rivedere.',
      'undone-bill':
        'Annullato. Le copie del PDF fatte da Robin, se c’erano, restano nella cartella Bollette dell’appartamento: toglile tu se non servono.',
      'undone-transfer': 'Annullato: la restituzione non c’è più.',
      'undone-giro': 'Annullato: il giroconto torna in Da rivedere.',
      'undone-purpose': 'Annullato: il giroconto ha di nuovo lo scopo di prima.',
      'undone-class':
        'Annullato: il movimento torna in Da rivedere, e le regole ricordate tornano com’erano prima.',
      'undone-exclusion': 'Annullato: il movimento non è più escluso e torna in Da rivedere.',
      'refused-class':
        'Non si può annullare: un’uscita che Robin aveva classificato con la regola ricordata qui è stata cambiata dopo (per esempio con «Cambia appartamento»). Annulla prima quella modifica da Cronologia, poi riprova.',
      'refused-class-change':
        'Non si può annullare: è già stato annullato, o l’uscita o la regola ricordata qui sono cambiate dopo. Una regola tolta va prima rimessa da qui.',
      'refused-class-payable':
        'Non si può annullare: questa uscita paga una voce di «Scadenze e pagamenti». Prima va annullato il pagamento di quella voce.',
      'refused-class-recovery':
        'Non si può annullare: questa uscita è la spesa di un recupero dagli inquilini. Prima va annullato quel recupero.',
      'refused-class-tax':
        'Non si può annullare: questa uscita è assegnata a una tassa in «Tasse e stime». Prima va tolta lì l’assegnazione («Cambia», poi «Togli l’assegnazione»).',
      'undone-settings': 'Annullato: le impostazioni sono come prima.',
      'refused-settings':
        'Non si può annullare: è già stato annullato, questa impostazione è cambiata dopo, o la cartella va controllata.',
      'undone-removal': 'Annullato: quello che era stato tolto c’è di nuovo.',
      'refused-removal':
        'Non si può annullare: è già stato annullato, al suo posto è stato scritto altro o manca quello a cui si riferiva, o la cartella va controllata.',
      'undone-file': 'Annullato: il file ha di nuovo il suo nome.',
      'refused-file':
        'Non si può annullare: c’è già un file con il nome di prima, o il file non c’è più.',
      'refused-file-owners':
        'Non si può annullare: il file è nella tua cartella di prima, che Robin non usa più. Rinominalo tu, se serve.',
      'refused-file-empty':
        'Non si può annullare: il file non è stato rinominato (forse è aperto in un altro programma). È rimasto un file vuoto con il nome di prima: toglilo tu e riprova.',
      'refused-file-stuck':
        'Non si può annullare: il file ha di nuovo il nome di prima, ma Robin ricorda quello nuovo. Rinominalo tu con il nome nuovo, o riprova più tardi.',
      'undone-record': 'Annullato: i dati sono tornati com’erano prima, o non ci sono più.',
      'undone-apartment':
        'Annullato: l’appartamento non c’è più. Le sue cartelle restano, Robin non toglie mai niente: toglile tu se non servono.',
      'undone-statement':
        'Annullato: l’estratto e i suoi movimenti non ci sono più. La copia del file in Riservato_proprietari resta: toglila tu se non serve.',
      'refused-statement':
        'Non si può annullare: è già stato annullato, dei suoi movimenti sono già confermati (prima vanno annullate quelle conferme), un altro estratto ha gli stessi movimenti, o la cartella va controllata.',
      // A person written with the takeover goes with it (plan 82); one chosen from the list stays.
      'undone-takeover': 'Annullato: chi esce è di nuovo presente come prima.',
      'refused-takeover':
        'Non si può annullare: è già stato annullato, chi entra ha già pagamenti o dati suoi, il contratto è cambiato dopo, un periodo è chiuso, o la cartella va controllata.',
      'refused-record':
        'Non si può annullare: è già stato annullato, altri dati dipendono da questo (prima vanno annullati quelli, dal più recente), è cambiato dopo, un periodo è chiuso, o la cartella va controllata.',
      'undone-tenant-payment': 'Annullato: il pagamento all’inquilino non c’è più.',
      'undone-keep': 'Annullato: la caparra non risulta più trattenuta.',
      'undone-keep-mark':
        'Annullato: la caparra non risulta più trattenuta, e il saldo segnato con lei è tolto.',
      'refused-tenant-payment':
        'Non si può annullare: è già stato annullato, altri dati dipendono da questo pagamento, è in un periodo chiuso (prima va riaperto), o la cartella va controllata.',
      'refused-deposit-marked':
        'La caparra ha già segnato il conguaglio alla chiusura: annulla prima in Cronologia la chiusura e quello che è venuto dopo, poi la restituzione.',
      'undone-period-close': 'Annullato: il conguaglio è di nuovo provvisorio.',
      'undone-period-close-mark':
        'Annullato: il conguaglio è di nuovo provvisorio; il saldo segnato con la caparra è tolto.',
      'undone-period-reopen': 'Annullato: il periodo è di nuovo chiuso.',
      'undone-period-send': 'Annullato: il conguaglio risulta di nuovo da inviare.',
      'undone-period-flat-check': 'Annullato: il forfait da verificare è di nuovo da verificare.',
      'undone-period-rent-mark': 'Annullato: il canone non incassato non è più segnato.',
      'refused-period-later':
        'Non si può annullare: dopo è stata fatta un’altra operazione su questo conguaglio. Annulla prima quella, dalla più recente.',
      'refused-closing-changed':
        'Non si può annullare: i dati del periodo sono cambiati dopo la chiusura. Annulla prima in Cronologia le modifiche fatte dopo, dalla più recente, oppure riapri il conguaglio con «Riapri il conguaglio».',
      'refused-closing-changed-deposit':
        'Non si può annullare: i dati del periodo sono cambiati dopo la chiusura. Annulla prima in Cronologia le modifiche fatte dopo, dalla più recente.',
      'refused-reopen-changed':
        'Non si può annullare: i dati del periodo sono cambiati dopo la riapertura, e per questo non si richiude da qui. Annulla prima le modifiche fatte dopo, oppure chiudi di nuovo il conguaglio con «Chiudi il conguaglio».',
      'refused-closing-unknown':
        'Non si può annullare: il conguaglio ora non si calcola. Controlla i dati del periodo, poi riprova.',
      'undone-tax-payment': 'Annullato: l’uscita è assegnata come prima.',
      'undone-tax-payment-new': 'Annullato: l’uscita è senza assegnazione.',
      'refused-tax-payment':
        'Non si può annullare: è già stato annullato, l’assegnazione è stata cambiata dopo, o la cartella va controllata.',
      'undone-match':
        'Annullato: il movimento torna in Da rivedere, o con la classificazione che aveva.',
      'undone-reject': 'Annullato: la bolletta torna proposta per questo movimento.',
      'refused-match':
        'Non si può annullare: è già stato annullato, il movimento o la sua commissione sono stati usati dopo (annulla prima quelle righe: annullare «Abbinate le voci» toglie tutti gli abbinamenti di quell’apertura), il periodo è chiuso, o la cartella va controllata.',
      'undone-payment': 'Annullato: i pagamenti sono tornati com’erano prima.',
      'undone-income':
        'Annullato: i pagamenti di questo incasso non ci sono più e il movimento torna in «Da rivedere · Movimenti». Il pagante ricordato con questa conferma è tolto, o torna com’era prima.',
      'refused-income':
        'Non si può annullare: è già stato annullato, Robin ha già registrato altri incassi con il pagante ricordato qui (annulla prima quelle righe), i pagamenti sono cambiati dopo, il periodo è chiuso, o la cartella va controllata.',
      'refused-payment':
        'Non si può annullare: è già stato annullato, i pagamenti o il loro movimento sono stati cambiati o rimborsati dopo (annulla prima quelle righe), l’inquilino non ha più una presenza, il periodo è chiuso, o la cartella va controllata.',
      'refused-giro':
        'Non si può annullare: Robin gli ha collegato poi l’altro movimento, o è cambiato dopo. Lo scopo si cambia qui con «Cambia lo scopo…» nel «⋯» della riga; se non hai cambiato lo scopo, l’altro movimento si scollega dalla riga «Riconciliati i giroconti».',
      'refused-already': 'Non si può annullare: è già stato annullato.',
      'refused-closed':
        'Non si può annullare: cambierebbe un periodo di conguaglio chiuso. Prima va riaperto in «Conguaglio».',
      'refused-folder':
        'Non si può annullare: la cartella va controllata. Guarda lo stato della cartella, poi riprova.',
      'refused-change':
        'Non si può annullare: prima vanno annullate le modifiche fatte dopo su questa voce, o la cartella va controllata.',
      'undone-estimate': 'Annullato: le stime sono tornate com’erano prima.',
      'undone-confirmation':
        'Annullato: la differenza è di nuovo da confermare, o vale la conferma di prima.',
      'undone-imu': 'Annullato: l’IMU di quell’anno è tornata com’era prima.',
      'undone-imu-new': 'Annullato: l’IMU di quell’anno non c’è più.',
      'undone-imu-f24': 'Annullato: l’F24 non è più assegnato alla rata.',
      'refused-imu-f24':
        'Non si può annullare: è già stato annullato, il movimento o la regola ricordata sono cambiati dopo (una regola tolta va prima rimessa da qui), paga ora anche un’altra voce, o la cartella va controllata.',
      'refused-imu':
        'Non si può annullare: è già stato annullato, l’IMU di quell’anno è stata cambiata dopo, un F24 è stato messo sulle sue rate dopo, o la cartella va controllata.',
      'refused-tax':
        'Non si può annullare: è già stato annullato, prima va annullato quello che è stato scritto dopo sulle stesse stime o sulla stessa conferma, o la cartella va controllata.',
      'undone-empty-left':
        'Registrazione annullata. Il PDF è rimasto nella cartella della bolletta e in Da_smistare ' +
        "c'è un file vuoto con il suo nome: togli il file vuoto e sposta il PDF in Da_smistare.",
      'undone-busy':
        'Registrazione annullata. Il PDF è aperto in un altro programma ed è rimasto nella cartella della bolletta: chiudilo e spostalo tu in Da_smistare.',
      refused:
        'Non si può annullare: forse un pagamento è già collegato a questa bolletta, o la cartella va riparata.',
    },
    classRule: (n) =>
      n === 1
        ? 'Torna da classificare anche l’uscita che Robin aveva classificato con questa regola.'
        : `Tornano da classificare anche le ${String(n)} uscite che Robin aveva classificato con questa regola.`,
    partly: (rest) => `Annullato in parte. ${rest}`,
    failed: 'Non è stato possibile annullare. Riprova tra poco.',
    history: 'Cronologia',
    alsoUndo: (text) => `${text} Si annulla anche da Cronologia.`,
    undoLabel: 'Annulla',
    undoJust: 'Annulla l’operazione appena fatta',
    purposes: { saldo: 'Restituzione tra conti', mutuo: 'Mutuo', altro: 'Altro' },
    purposeStale: 'Non si può cambiare: il giroconto è cambiato. Ricarica la pagina.',
    purposeChanged: (follows) =>
      `Scopo cambiato. ${follows ? 'Questi due conti sono ricordati: anche i prossimi giroconti tra loro, in questo verso, si registreranno da soli con questo scopo. Quelli che Robin ha già registrato da solo restano con lo scopo di prima. ' : ''}Si annulla da qui.`,
    purposeSame: 'Il giroconto ha già questo scopo.',
    purposeFolder: 'Non si può cambiare: la cartella va controllata.',
    purposeGone:
      'Non si può cambiare: il giroconto non c’è più o non è più confermato a mano. Ricarica la pagina.',
    quote: (summary) => `«${summary}»`,
    someoneElse: "Un'altra persona",
    robin: 'Robin',
    apartment: 'Appartamento',
    who: 'Chi',
    all: 'Tutti',
    noApartment: 'Senza appartamento',
    anApartment: 'Un appartamento',
    newestFirst: 'Più recenti prima',
    oldestFirst: 'Più vecchie prima',
    order: 'Ordine',
    filter: (active) => (active === 0 ? 'Filtra' : `Filtra (${String(active)})`),
    filters: 'Filtri',
    close: 'Chiudi',
    removeFilter: (name) => `Togli il filtro: ${name}`,
    today: 'Oggi',
    yesterday: 'Ieri',
    title: 'Cronologia',
    info: 'Quello che Robin ha fatto da solo e le ultime modifiche del gruppo, per giorno.',
    undoChosen: (n) => (n === 0 ? 'Annulla' : `Annulla ${String(n)}`),
    undoChosenName: (n) =>
      n === 0
        ? 'Annulla le modifiche'
        : n === 1
          ? 'Annulla 1 modifica'
          : `Annulla ${String(n)} modifiche`,
    confirmUndo: (n) => (n === 1 ? 'Annullare 1 modifica?' : `Annullare ${String(n)} modifiche?`),
    no: 'No',
    yesUndo: (n) => `Sì, annulla ${String(n)}`,
    done: 'Fine',
    refusedNow: (name) => `${name} non si può annullare ora.`,
    onlyWith: (name, needs, many) =>
      `${name} si annulla solo insieme a ${needs}, ${many ? 'fatte' : 'fatta'} dopo.`,
    addToSelection: 'Aggiungi alla selezione',
    alsoChosen: (name) => `Scelta anche: ${name}.`,
    undoneChanges: (n) => `Annullate ${String(n)} modifiche.`,
    noChanges: 'Ancora nessuna modifica.',
    noFiltered: 'Nessuna modifica con questi filtri.',
    choose: (name) => `Scegli: ${name}`,
    select: 'Seleziona',
    purposeOf: (name) => `Scopo: ${name}`,
    changePurpose: 'Cambia lo scopo',
    changePurposeOf: (name) => `Cambia lo scopo: ${name}`,
    changePurposeMenu: 'Cambia lo scopo…',
    purposeFailed: 'Non è stato possibile cambiare lo scopo. Riprova tra poco.',
    more: 'Mostra altre',
  },
  en: {
    undo: {
      undone: 'Undone: the bill is no longer recorded and its PDF is back in Da_smistare.',
      'undone-owners':
        'Undone: the bill is no longer recorded. The PDF stays in your bills folder, where it was filed: Robin no longer uses that folder.',
      'undone-not-moved':
        'Undone: the bill is no longer recorded. The PDF did not go back to Da_smistare by itself: move it yourself.',
      'undone-run': 'Undone: the transactions go back to To review.',
      'partial-run':
        'Undone in part: what changed afterwards, what other data depend on or what is in a closed period stays as it is.',
      'refused-run':
        'It cannot be undone: it changed afterwards, other data depend on these transactions, the period is closed, or the folder needs checking.',
      'undone-change': 'Undone: the item is back as it was before.',
      'undone-new': 'Undone: the item is no longer there.',
      'undone-dismiss': 'Undone: the document goes back to To review.',
      'undone-bill':
        'Undone. The copies of the PDF that Robin made, if any, stay in the apartment’s Bollette folder: remove them yourself if they are not needed.',
      'undone-transfer': 'Undone: the repayment is no longer there.',
      'undone-giro': 'Undone: the internal transfer goes back to To review.',
      'undone-purpose': 'Undone: the internal transfer has its previous purpose again.',
      'undone-class':
        'Undone: the transaction goes back to To review, and the remembered rules are back as they were before.',
      'undone-exclusion':
        'Undone: the transaction is no longer excluded and goes back to To review.',
      'refused-class':
        'It cannot be undone: an outgoing that Robin had classified with the rule remembered here was changed afterwards (for example with «Change apartment»). First undo that change from History, then try again.',
      'refused-class-change':
        'It cannot be undone: it was undone already, or the outgoing or the rule remembered here changed afterwards. A rule that was removed must first be put back from here.',
      'refused-class-payable':
        'It cannot be undone: this outgoing pays an item of «Due dates and payments». First the payment of that item must be undone.',
      'refused-class-recovery':
        'It cannot be undone: this outgoing is the expense of a recovery from the tenants. First that recovery must be undone.',
      'refused-class-tax':
        'It cannot be undone: this outgoing is assigned to a tax in «Taxes and estimates». First remove the assignment there («Change», then «Remove the assignment»).',
      'undone-settings': 'Undone: the settings are as before.',
      'refused-settings':
        'It cannot be undone: it was undone already, this setting changed afterwards, or the folder needs checking.',
      'undone-removal': 'Undone: what had been removed is there again.',
      'refused-removal':
        'It cannot be undone: it was undone already, something else was written in its place or what it referred to is missing, or the folder needs checking.',
      'undone-file': 'Undone: the file has its own name again.',
      'refused-file':
        'It cannot be undone: there is already a file with the previous name, or the file is no longer there.',
      'refused-file-owners':
        'It cannot be undone: the file is in your previous folder, which Robin no longer uses. Rename it yourself, if needed.',
      'refused-file-empty':
        'It cannot be undone: the file was not renamed (perhaps it is open in another program). An empty file with the previous name was left: remove it yourself and try again.',
      'refused-file-stuck':
        'It cannot be undone: the file has its previous name again, but Robin remembers the new one. Rename it yourself with the new name, or try again later.',
      'undone-record': 'Undone: the data are back as they were before, or are no longer there.',
      'undone-apartment':
        'Undone: the apartment is no longer there. Its folders stay, as Robin never removes anything: remove them yourself if they are not needed.',
      'undone-statement':
        'Undone: the bank statement and its transactions are no longer there. The copy of the file in Riservato_proprietari stays: remove it yourself if it is not needed.',
      'refused-statement':
        'It cannot be undone: it was undone already, some of its transactions are confirmed already (first those confirmations must be undone), another bank statement has the same transactions, or the folder needs checking.',
      'undone-takeover': 'Undone: the tenant who leaves is there again as before.',
      'refused-takeover':
        'It cannot be undone: it was undone already, the tenant who comes in already has payments or data of their own, the contract changed afterwards, a period is closed, or the folder needs checking.',
      'refused-record':
        'It cannot be undone: it was undone already, other data depend on it (first those must be undone, newest first), it changed afterwards, a period is closed, or the folder needs checking.',
      'undone-tenant-payment': 'Undone: the payment to the tenant is no longer there.',
      'undone-keep': 'Undone: the deposit is no longer withheld.',
      'undone-keep-mark':
        'Undone: the deposit is no longer withheld, and the balance payment recorded with it is removed.',
      'refused-tenant-payment':
        'It cannot be undone: it was undone already, other data depend on this payment, it is in a closed period (first reopen it), or the folder needs checking.',
      'refused-deposit-marked':
        'The deposit already marked the settlement at the closing: in History, first undo the closing and what came after it, then the return.',
      'undone-period-close': 'Undone: the settlement is provisional again.',
      'undone-period-close-mark':
        'Undone: the settlement is provisional again; the balance payment recorded with the deposit is removed.',
      'undone-period-reopen': 'Undone: the period is closed again.',
      'undone-period-send': 'Undone: the settlement must be sent again.',
      'undone-period-flat-check': 'Undone: the flat-rate contribution is to verify again.',
      'undone-period-rent-mark': 'Undone: the rent is no longer marked as not received.',
      'refused-period-later':
        'It cannot be undone: another operation was made on this settlement afterwards. First undo that one, newest first.',
      'refused-closing-changed':
        'It cannot be undone: the data of the period changed after the closing. First undo in History the changes made afterwards, newest first, or reopen the settlement with «Reopen the settlement».',
      'refused-closing-changed-deposit':
        'It cannot be undone: the data of the period changed after the closing. First undo in History the changes made afterwards, newest first.',
      'refused-reopen-changed':
        'It cannot be undone: the data of the period changed after the reopening, so it is not closed again from here. First undo the changes made afterwards, or close the settlement again with «Close the settlement».',
      'refused-closing-unknown':
        'It cannot be undone: the settlement cannot be calculated now. Check the data of the period, then try again.',
      'undone-tax-payment': 'Undone: the outgoing is assigned as before.',
      'undone-tax-payment-new': 'Undone: the outgoing has no assignment.',
      'refused-tax-payment':
        'It cannot be undone: it was undone already, the assignment was changed afterwards, or the folder needs checking.',
      'undone-match':
        'Undone: the transaction goes back to To review, or to the classification it had.',
      'undone-reject': 'Undone: the bill is proposed again for this transaction.',
      'refused-match':
        'It cannot be undone: it was undone already, the transaction or its bank fee was used afterwards (first undo those rows: undoing «Abbinate le voci» removes all the matches of that opening), the period is closed, or the folder needs checking.',
      'undone-payment': 'Undone: the payments are back as they were before.',
      'undone-income':
        'Undone: the payments from this money received are no longer there and the transaction goes back to «To review · Transactions». The payer remembered with this confirmation is removed, or is back as it was before.',
      'refused-income':
        'It cannot be undone: it was undone already, Robin has already recorded other money received with the payer remembered here (first undo those rows), the payments changed afterwards, the period is closed, or the folder needs checking.',
      'refused-payment':
        'It cannot be undone: it was undone already, the payments or their transaction were changed or refunded afterwards (first undo those rows), the tenant no longer has a stay, the period is closed, or the folder needs checking.',
      'refused-giro':
        'It cannot be undone: Robin then linked the other transaction to it, or it changed afterwards. The purpose is changed here with «Change the purpose…» in the «⋯» of the row; if you have not changed the purpose, the other transaction is unlinked from the row «Riconciliati i giroconti».',
      'refused-already': 'It cannot be undone: it was undone already.',
      'refused-closed':
        'It cannot be undone: it would change a closed settlement period. First reopen it in «Settlement».',
      'refused-folder':
        'It cannot be undone: the folder needs checking. Look at the status of the folder, then try again.',
      'refused-change':
        'It cannot be undone: first the changes made afterwards on this item must be undone, or the folder needs checking.',
      'undone-estimate': 'Undone: the estimates are back as they were before.',
      'undone-confirmation':
        'Undone: the difference must be confirmed again, or the previous confirmation holds.',
      'undone-imu': 'Undone: the IMU of that year is back as it was before.',
      'undone-imu-new': 'Undone: the IMU of that year is no longer there.',
      'undone-imu-f24': 'Undone: the F24 is no longer assigned to the instalment.',
      'refused-imu-f24':
        'It cannot be undone: it was undone already, the transaction or the remembered rule changed afterwards (a rule that was removed must first be put back from here), it now pays another item too, or the folder needs checking.',
      'refused-imu':
        'It cannot be undone: it was undone already, the IMU of that year was changed afterwards, an F24 was put on its instalments afterwards, or the folder needs checking.',
      'refused-tax':
        'It cannot be undone: it was undone already, first what was written afterwards on the same estimates or the same confirmation must be undone, or the folder needs checking.',
      'undone-empty-left':
        'Undone: the bill is no longer recorded. The PDF stayed in the folder of the bill and in Da_smistare there is an empty file with its name: remove the empty file and move the PDF to Da_smistare.',
      'undone-busy':
        'Undone: the bill is no longer recorded. The PDF is open in another program and stayed in the folder of the bill: close it and move it to Da_smistare yourself.',
      refused:
        'It cannot be undone: perhaps a payment is already linked to this bill, or the folder needs repairing.',
    },
    classRule: (n) =>
      n === 1
        ? 'The outgoing that Robin had classified with this rule must be classified again too.'
        : `The ${String(n)} outgoings that Robin had classified with this rule must be classified again too.`,
    partly: (rest) => `Undone in part. ${rest}`,
    failed: 'It could not be undone. Try again in a moment.',
    history: 'History',
    alsoUndo: (text) => `${text} It can also be undone from History.`,
    undoLabel: 'Undo',
    undoJust: 'Undo the operation just made',
    purposes: { saldo: 'Repayment between accounts', mutuo: 'Mortgage', altro: 'Other' },
    purposeStale: 'It cannot be changed: the internal transfer has changed. Reload the page.',
    purposeChanged: (follows) =>
      `Purpose changed. ${follows ? 'These two accounts are remembered: the next internal transfers between them, in this direction, will also be recorded automatically with this purpose. Those Robin has already recorded automatically keep the previous purpose. ' : ''}It can be undone from here.`,
    purposeSame: 'The internal transfer already has this purpose.',
    purposeFolder: 'It cannot be changed: the folder needs checking.',
    purposeGone:
      'It cannot be changed: the internal transfer is no longer there or is no longer confirmed by hand. Reload the page.',
    quote: (summary) => `«${summary}»`,
    someoneElse: 'Someone else',
    robin: 'Robin',
    apartment: 'Apartment',
    who: 'Who',
    all: 'All',
    noApartment: 'No apartment',
    anApartment: 'An apartment',
    newestFirst: 'Newest first',
    oldestFirst: 'Oldest first',
    order: 'Order',
    filter: (active) => (active === 0 ? 'Filter' : `Filter (${String(active)})`),
    filters: 'Filters',
    close: 'Close',
    removeFilter: (name) => `Remove the filter: ${name}`,
    today: 'Today',
    yesterday: 'Yesterday',
    title: 'History',
    info: 'What Robin did by itself and the latest changes of the group, by day.',
    undoChosen: (n) => (n === 0 ? 'Undo' : `Undo ${String(n)}`),
    undoChosenName: (n) =>
      n === 0 ? 'Undo the changes' : n === 1 ? 'Undo 1 change' : `Undo ${String(n)} changes`,
    confirmUndo: (n) => (n === 1 ? 'Undo 1 change?' : `Undo ${String(n)} changes?`),
    no: 'No',
    yesUndo: (n) => `Yes, undo ${String(n)}`,
    done: 'Done',
    refusedNow: (name) => `${name} cannot be undone now.`,
    onlyWith: (name, needs) => `${name} can only be undone together with ${needs}, made after it.`,
    addToSelection: 'Add to the selection',
    alsoChosen: (name) => `Also chosen: ${name}.`,
    undoneChanges: (n) => `${String(n)} changes undone.`,
    noChanges: 'No changes yet.',
    noFiltered: 'No changes with these filters.',
    choose: (name) => `Choose: ${name}`,
    select: 'Select',
    purposeOf: (name) => `Purpose: ${name}`,
    changePurpose: 'Change the purpose',
    changePurposeOf: (name) => `Change the purpose: ${name}`,
    changePurposeMenu: 'Change the purpose…',
    purposeFailed: 'The purpose could not be changed. Try again in a moment.',
    more: 'Show more',
  },
});
