import { texts } from './i18n';

/** What «Registra le N» did (R568). */
export interface TrustedCount {
  registered: number;
  stayed: number;
  notMoved: number;
  samePeriod: number;
}

/** From two items on (one has its own sentence). */
const COUNT = [
  'Due voci aspettano',
  'Tre voci aspettano',
  'Quattro voci aspettano',
  'Cinque voci aspettano',
];

/** The texts of review.ts, «Da rivedere · Documenti» and the head of «Movimenti». */
export const TEXT = texts<{
  rescan: string;
  rescanEmpty: string;
  title: string;
  /** The sentence of the chip of what waits (R573). */
  waiting: (count: number) => string;
  movementsInfo: string;
  movementsWaiting: (count: number) => string;
  /** The name of a tab with something waiting (R606 F): its word and how many. */
  tabWaiting: (word: string, count: number) => string;
  nothing: string;
  nothingHelp: string;
  sure: string;
  toCheck: string;
  trusted: (r: TrustedCount) => string;
  /** Choice 3 (R603): the same-period warning of «Registra le N», for the strip. */
  trustedSame: (n: number) => string;
  /** Choice 3 (R603): the strip of the warnings of a reading or an import. */
  warnings: string;
  /** R610: opens the names of the files of a warning. */
  showFiles: string;
  closeWarnings: string;
  warningsPointer: (n: number) => string;
  trustedLine: (n: number) => string;
  register: (n: number) => string;
  registerFailed: string;
  trustedInfo: string;
  trustedAbout: readonly [string, string];
  moreActions: string;
  notABill: string;
  openPdf: string;
  dismissCheck: string;
  dismissed: string;
  dismissFailed: string;
  tari: string;
  document: string;
  /** `category`: the name of the kind of bill, as `CATEGORY_LABELS` gives it. */
  billOf: (category: string) => string;
  position: (index: number, count: number) => string;
  previous: string;
  next: string;
  theDocument: string;
  notFound: string;
  unreadable: string;
  pages: (n: number) => string;
  openWith: string;
  loading: string;
  pagesAndZoom: string;
  previousPage: string;
  nextPage: string;
  zoomOut: string;
  zoomIn: string;
  page: (page: number, pages: number) => string;
  noPreview: string;
  beforeConfirming: string;
  why: string;
  tariFixed: string;
  checkFirst: string;
  readSure: string;
  apartment: string;
  apartmentHelp: string;
  /** R611: the utilities of a shared TARI notice with no apartment yet. */
  utilities: string;
  utilitiesHelp: string;
  utility: (label: string, amount: string) => string;
  choose: string;
  chooseApartment: string;
  notInRobin: string;
  oneInRobin: string;
  apartmentTaken: string;
  linksChanged: string;
  required: string;
  confirm: string;
  confirmTari: string;
  confirmBill: string;
  saved: (tari: boolean, apartment: string, moved: boolean) => string;
  already: (tari: boolean) => string;
  maybeAlready: string;
  saveCheck: string;
  saveFailed: string;
}>({
  it: {
    rescan: 'Controlla Da_smistare',
    rescanEmpty: 'Da_smistare è vuota',
    title: 'Da rivedere',
    waiting: (count) =>
      count === 1
        ? 'Una voce aspetta la tua conferma: finché non la confermi, non entra nei dati.'
        : `${COUNT[count - 2] ?? `${String(count)} voci aspettano`} la tua conferma: finché non confermi, non entrano nei dati.`,
    movementsInfo:
      'Robin ignora le categorie della banca («Affitti incassati», «Bonifici ricevuti») e usa solo la classificazione che confermi.',
    movementsWaiting: (count) =>
      count === 1
        ? 'Un movimento aspetta la tua conferma: finché non lo confermi, non entra nei dati.'
        : `${String(count)} movimenti aspettano la tua conferma: finché non li confermi, non entrano nei dati.`,
    tabWaiting: (word, count) => `${word}, ${String(count)} da rivedere`,
    nothing: 'Niente da rivedere',
    nothingHelp:
      'Le bollette nuove arrivano dalla cartella Da_smistare di ogni appartamento: Robin le legge quando si apre.',
    sure: 'letto con sicurezza',
    toCheck: 'da controllare',
    trusted: (r) => {
      const done =
        r.registered === 0
          ? 'Nessuna bolletta registrata'
          : r.registered === 1
            ? 'Registrata una bolletta'
            : `Registrate ${String(r.registered)} bollette`;
      const stayed =
        r.stayed === 0
          ? ''
          : r.stayed === 1
            ? '; una è rimasta da rivedere'
            : `; ${String(r.stayed)} sono rimaste da rivedere`;
      const left =
        r.notMoved === 0
          ? ''
          : r.notMoved === 1
            ? ' Il PDF di una è rimasto in Da_smistare.'
            : ` I PDF di ${String(r.notMoved)} sono rimasti in Da_smistare.`;
      return `${done}${stayed}.${left}`;
    },
    trustedSame: (n) =>
      `Attenzione: per ${n === 1 ? 'una' : String(n)} c’è già una bolletta dello stesso tipo e dello stesso periodo: controlla in Bollette.`,
    warnings: 'Avvisi',
    showFiles: 'Mostra i file',
    closeWarnings: 'Chiudi gli avvisi',
    warningsPointer: (n) =>
      n === 1 ? 'C’è 1 avviso in «Da rivedere».' : `Ci sono ${String(n)} avvisi in «Da rivedere».`,
    trustedLine: (n) =>
      n === 1
        ? '1 bolletta è di un fornitore fidato e letta senza dubbi'
        : `${String(n)} bollette sono di fornitori fidati e lette senza dubbi`,
    register: (n) => (n === 1 ? 'Registra' : `Registra le ${String(n)}`),
    registerFailed: 'Non è stato possibile registrarle. Riprova tra poco.',
    trustedInfo: 'Informazioni sulle bollette dei fornitori fidati',
    trustedAbout: [
      'Robin le avrebbe registrate da solo, ma erano già qui prima che il fornitore diventasse fidato. Le altre restano qui con il loro motivo.',
      'Ognuna si annulla da Cronologia.',
    ],
    moreActions: 'Altre azioni',
    notABill: 'Non è una bolletta',
    openPdf: 'Apri il PDF',
    dismissCheck: 'Non è stato possibile metterlo da parte: la cartella va controllata.',
    dismissed: 'Documento messo da parte: non è una bolletta.',
    dismissFailed: 'Non è stato possibile metterlo da parte. Riprova tra poco.',
    tari: 'Avviso TARI',
    document: 'Documento',
    billOf: (category) => `Bolletta ${category.toLowerCase()}`,
    position: (index, count) => `${String(index)}/${String(count)}`,
    previous: 'Precedente',
    next: 'Successivo',
    theDocument: 'Il documento',
    // Names `notABill`, the action of the «⋯» menu, by its label.
    notFound:
      'Non trovo più il PDF di questo documento in Da_smistare: forse è stato tolto o sostituito. Se la bolletta è arrivata di nuovo, la trovi qui sotto come documento a parte: questo toglilo con «Non è una bolletta».',
    unreadable:
      'Robin non riesce a leggere questo PDF. Riprova più tardi, oppure segnalo come «non è una bolletta».',
    pages: (n) => (n === 1 ? '1 pagina' : `${String(n)} pagine`),
    openWith: 'Apri con il lettore del computer',
    loading: 'Carico il documento…',
    pagesAndZoom: 'Pagine e zoom',
    previousPage: 'Pagina precedente',
    nextPage: 'Pagina successiva',
    zoomOut: 'Riduci',
    zoomIn: 'Ingrandisci',
    page: (page, pages) => `Pagina ${String(page)}/${String(pages)}`,
    noPreview: "L'anteprima non si può mostrare: i campi qui accanto restano da controllare.",
    beforeConfirming: 'Da controllare prima di confermare',
    why: 'Perché va confermata',
    tariFixed: 'I dati letti di un avviso TARI non si cambiano.',
    checkFirst: 'Da controllare',
    readSure: 'Letti con sicurezza',
    apartment: 'Appartamento',
    apartmentHelp: 'Quello della cartella Da_smistare in cui era il PDF.',
    utilities: 'Di chi è ogni utenza',
    utilitiesHelp:
      'Robin lo ricorda per i prossimi avvisi. La quota di un appartamento che non è in Robin non va ai tuoi inquilini.',
    utility: (label, amount) => `${label} · ${amount}`,
    choose: 'Scegli…',
    chooseApartment: "Scegli l'appartamento.",
    notInRobin: 'Non è in Robin',
    oneInRobin: "Almeno un'utenza deve essere di un appartamento in Robin.",
    apartmentTaken: "Questo appartamento è già scelto per un'altra utenza.",
    linksChanged: 'I dati sono cambiati nel frattempo: esci da «Da rivedere», riaprila e riprova.',
    required: '* Campo obbligatorio',
    confirm: 'Conferma',
    confirmTari: "Conferma l'avviso",
    confirmBill: 'Conferma la bolletta',
    saved: (tari, apartment, moved) => {
      const saved = tari ? 'Avviso TARI salvato' : 'Bolletta salvata';
      return moved
        ? `${saved} in ${apartment}.`
        : `${saved} in ${apartment}; il PDF è rimasto in Da_smistare.`;
    },
    already: (tari) =>
      tari ? 'Questo avviso TARI è già registrato.' : 'Questa bolletta è già registrata.',
    maybeAlready:
      'Forse questa bolletta è già registrata: controlla le bollette di questo appartamento.',
    saveCheck: 'Non è stato possibile salvare: la cartella va controllata.',
    saveFailed: 'Non è stato possibile salvare. Riprova tra poco.',
  },
  en: {
    rescan: 'Check Da_smistare',
    rescanEmpty: 'Da_smistare is empty',
    title: 'To review',
    waiting: (count) =>
      count === 1
        ? 'One item is waiting for your confirmation: until you confirm it, it does not go into the data.'
        : `${String(count)} items are waiting for your confirmation: until you confirm them, they do not go into the data.`,
    movementsInfo:
      'Robin ignores the bank’s categories («Affitti incassati», «Bonifici ricevuti») and uses only the classification you confirm.',
    movementsWaiting: (count) =>
      count === 1
        ? 'One transaction is waiting for your confirmation: until you confirm it, it does not go into the data.'
        : `${String(count)} transactions are waiting for your confirmation: until you confirm them, they do not go into the data.`,
    tabWaiting: (word, count) => `${word}, ${String(count)} to review`,
    nothing: 'Nothing to review',
    nothingHelp:
      'New bills come from the Da_smistare folder of each apartment: Robin reads them when it opens.',
    sure: 'read with certainty',
    toCheck: 'to check',
    trusted: (r) => {
      const done =
        r.registered === 0
          ? 'No bill recorded'
          : r.registered === 1
            ? 'One bill recorded'
            : `${String(r.registered)} bills recorded`;
      const stayed =
        r.stayed === 0
          ? ''
          : r.stayed === 1
            ? '; one is still to review'
            : `; ${String(r.stayed)} are still to review`;
      const left =
        r.notMoved === 0
          ? ''
          : r.notMoved === 1
            ? ' The PDF of one stayed in Da_smistare.'
            : ` The PDFs of ${String(r.notMoved)} stayed in Da_smistare.`;
      return `${done}${stayed}.${left}`;
    },
    trustedSame: (n) =>
      `Note: for ${n === 1 ? 'one' : String(n)} there is already a bill of the same type and the same period: check in Bills.`,
    warnings: 'Warnings',
    showFiles: 'Show the files',
    closeWarnings: 'Close the warnings',
    warningsPointer: (n) =>
      n === 1
        ? 'There is 1 warning in «To review».'
        : `There are ${String(n)} warnings in «To review».`,
    trustedLine: (n) =>
      n === 1
        ? '1 bill is from a trusted supplier and was read without doubts'
        : `${String(n)} bills are from trusted suppliers and were read without doubts`,
    register: (n) => (n === 1 ? 'Record' : `Record all ${String(n)}`),
    registerFailed: 'They could not be recorded. Try again in a moment.',
    trustedInfo: 'About the bills of trusted suppliers',
    trustedAbout: [
      'Robin would have recorded them by itself, but they were already here before the supplier became trusted. The others stay here with their reason.',
      'Each one can be undone from History.',
    ],
    moreActions: 'More actions',
    notABill: 'Not a bill',
    openPdf: 'Open the PDF',
    dismissCheck: 'It could not be set aside: the folder needs checking.',
    dismissed: 'Document set aside: it is not a bill.',
    dismissFailed: 'It could not be set aside. Try again in a moment.',
    tari: 'TARI notice',
    document: 'Document',
    billOf: (category) => `${category} bill`,
    position: (index, count) => `${String(index)}/${String(count)}`,
    previous: 'Previous',
    next: 'Next',
    theDocument: 'The document',
    notFound:
      'The PDF of this document is no longer in Da_smistare: it may have been removed or replaced. If the bill came again, you will find it below as a separate document: remove this one with «Not a bill».',
    unreadable: 'Robin cannot read this PDF. Try again later, or mark it as «Not a bill».',
    pages: (n) => (n === 1 ? '1 page' : `${String(n)} pages`),
    openWith: 'Open with the computer’s PDF reader',
    loading: 'Loading the document…',
    pagesAndZoom: 'Pages and zoom',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    page: (page, pages) => `Page ${String(page)}/${String(pages)}`,
    noPreview: 'The preview cannot be shown: the fields beside it still need checking.',
    beforeConfirming: 'To check before confirming',
    why: 'Why it needs confirming',
    tariFixed: 'The data read from a TARI notice cannot be changed.',
    checkFirst: 'To check',
    readSure: 'Read with certainty',
    apartment: 'Apartment',
    apartmentHelp: 'The one whose Da_smistare folder the PDF was in.',
    utilities: 'Which apartment each utility belongs to',
    utilitiesHelp:
      'Robin remembers it for the next notices. The share of an apartment that is not in Robin is not charged to your tenants.',
    utility: (label, amount) => `${label} · ${amount}`,
    choose: 'Choose…',
    chooseApartment: 'Choose the apartment.',
    notInRobin: 'Not in Robin',
    oneInRobin: 'At least one utility must belong to an apartment in Robin.',
    apartmentTaken: 'This apartment is already chosen for another utility.',
    linksChanged: 'The data changed in the meantime: leave «To review», open it again and retry.',
    required: '* Required field',
    confirm: 'Confirm',
    confirmTari: 'Confirm the notice',
    confirmBill: 'Confirm the bill',
    saved: (tari, apartment, moved) => {
      const saved = tari ? 'TARI notice saved' : 'Bill saved';
      return moved
        ? `${saved} in ${apartment}.`
        : `${saved} in ${apartment}; the PDF stayed in Da_smistare.`;
    },
    already: (tari) =>
      tari ? 'This TARI notice is already recorded.' : 'This bill is already recorded.',
    maybeAlready: 'This bill may already be recorded: check the bills of this apartment.',
    saveCheck: 'It could not be saved: the folder needs checking.',
    saveFailed: 'The change could not be saved. Try again in a moment.',
  },
});
