import type { TaxReason, TaxRowState, TaxVoice } from '@bollette/core';
import { texts } from './i18n';
import { list } from './view-util';

type Source = 'typed' | 'copied' | 'mixed';
/** The label of the button of a debit: what the panel does. */
type DebitAction = 'change' | 'split' | 'assign';
/** A part of the panel «Assegna»: its voce, its year, its amount. */
type PartField = 'voce' | 'year' | 'amount';

/** The texts of taxes.ts, the page «Tasse e stime». */
export const TEXT = texts<{
  again: string;
  /** The names of the voci: IMU, TARI and cedolare secca stay Italian. */
  voci: Record<TaxVoice, string>;
  states: Record<TaxRowState, string>;
  reasons: Record<TaxReason, string>;
  annual: (difference: string) => string;
  note: (note: string) => string;
  /** `proposals` already «apartment amount». */
  proposed: (proposals: readonly string[]) => string;
  /** `amount` without sign: `more` than or less than. */
  moreOrLess: (amount: string, more: boolean) => string;
  /** The figures of a discrepancy, absent when not given. */
  figures: (estimate?: string, paid?: string, expected?: string) => string[];
  /** `figures` and `difference` (from `moreOrLess`) already said. */
  ofEstimate: (figures: readonly string[], difference: string) => string;
  ofAnnual: (difference: string) => string;
  unexpected: string;
  /** `said` already joined with «; ». */
  discrepancy: (voce: string, said: string) => string;
  notAvailable: string;
  emptyNone: string;
  emptyRemoves: string;
  proposal: (amount: string) => string;
  estimateTitle: (voce: string, year: string) => string;
  estimateAbout: string;
  save: string;
  noteLabel: string;
  noteHelp: string;
  /** `change`: «Cambia la nota» of a confirmed row; else «Conferma la differenza». */
  confirmTitle: (change: boolean, voce: string, year: string) => string;
  confirmIntro: string;
  confirmAbout: (change: boolean) => string;
  confirmSubmit: (change: boolean) => string;
  imuRate: string;
  otherPart: (what: string) => string;
  toAssign: string;
  noLongerValid: string;
  part: (n: string, field: PartField) => string;
  chooseVoce: string;
  yearHelp: string;
  addPart: string;
  removePart: string;
  parts: (n: number) => string;
  nonImuOf: (apartment: string) => string;
  sharesHelp: string;
  pays: string;
  taxOption: string;
  other: string;
  paysShort: string;
  paysHelp: string;
  assignTitle: (imu: boolean, date: string, amount: string) => string;
  assignIntro: (imu: boolean, amount: string) => string;
  imuFirst: (assigned: boolean) => string;
  replaces: string;
  counted: string;
  unassign: string;
  writePays: string;
  chooseVoceError: string;
  sharesSum: (amount: string) => string;
  apartment: string;
  chooseApartment: string;
  whatChanges: string;
  reassignTitle: (date: string, amount: string) => string;
  reassignIntro: string;
  reassignAbout: string;
  change: string;
  chooseApartmentError: string;
  debitsTitle: (year: string) => string;
  debitsNote: (toAssign: boolean) => string;
  debitsColumns: readonly [string, string, string, string];
  action: string;
  debit: string;
  cannotAssign: string;
  debitAction: Record<DebitAction, string>;
  /** The name of the button of a debit, then the figures that tell it from the others. */
  debitOf: (action: string, date: string) => string;
  changeApartment: string;
  changeApartmentOf: (date: string, amount: string, apartment: string) => string;
  source: (source: Source, year: string) => string;
  changeNote: string;
  changeNoteOf: (voce: string) => string;
  toEnter: string;
  noDifference: string;
  estimate: string;
  estimateOf: (voce: string) => string;
  noAmount: string;
  missing: (n: number) => string;
  caption: (taxpayer: string, year: string) => string;
  /** The columns, by key. */
  columns: Record<'voce' | 'estimate' | 'paid' | 'expected' | 'difference', string>;
  differenceInfo: string;
  status: string;
  total: string;
  title: string;
  info: string;
  loading: string;
  year: string;
  exportFile: string;
  noApartments: string;
  copy: (before: string) => string;
  copyIntro: (names: readonly string[], year: string, before: string) => string;
  copyReplace: string;
  noEstimates: (year: string, names: string) => string;
  fine: string;
  fineOf: (voce: string) => string;
  changeEstimate: string;
  changeEstimateOf: (voce: string) => string;
  changeImu: string;
  taxpayer: string;
}>({
  it: {
    again: 'Non è stato possibile: riprova.',
    voci: {
      cedolare: 'Cedolare secca',
      imu: 'IMU',
      registro: 'Imposta di registro e proroghe',
      tari: 'TARI',
      condominio: 'Condominio, quota proprietario',
    },
    states: {
      'in-linea': 'In linea',
      discrepanza: 'Discrepanza',
      confermata: 'Differenza confermata',
      'da-verificare': 'Da verificare',
    },
    reasons: {
      'missing-estimate': 'manca la stima di inizio anno di almeno un appartamento',
      'imu-mixed-taxpayers':
        'un gruppo di F24 dell’IMU comprende appartamenti di contribuenti diversi',
      'imu-expected-missing': 'manca l’importo atteso di una rata dell’IMU',
      'imu-to-check':
        'un F24 dell’IMU è da controllare: non ancora contabilizzato, diverso dall’atteso, o senza l’importo atteso della sua rata',
      'imu-year-open': 'l’IMU dell’anno si confronta quando ogni rata ha il suo F24',
      'assumed-payment': 'un pagamento è solo presunto: manca l’estratto che lo conferma',
      'stale-assignment': 'un pagamento assegnato a questa voce non è più valido',
      'unassigned-tax-movement': 'un’uscita «Tasse» dell’anno non è assegnata a una voce',
      'no-expected-source': 'nessuna scadenza con questo anno in Scadenze e pagamenti',
      'expected-amount-missing': 'una voce di Scadenze e pagamenti non ha l’importo',
      'payable-paid-outside': 'una scadenza risulta pagata con un movimento assegnato altrove',
      'payable-and-payment':
        'una scadenza e un pagamento assegnato alla stessa voce potrebbero essere lo stesso denaro',
      'owner-share-to-check': 'l’importo della quota del proprietario resta sempre da verificare',
    },
    annual: (difference) => `F24 dell’anno rispetto al totale annuo atteso: ${difference}`,
    note: (note) => `Nota: ${note}`,
    proposed: (proposals) => `stima proposta dai contratti, da confermare: ${proposals.join(', ')}`,
    moreOrLess: (amount, more) => `${amount} ${more ? 'più' : 'meno'}`,
    figures: (estimate, paid, expected) => [
      ...(estimate === undefined ? [] : [`stima ${estimate}`]),
      ...(paid === undefined ? [] : [`pagato ${paid}`]),
      ...(expected === undefined ? [] : [`ancora previsto ${expected}`]),
    ],
    ofEstimate: (figures, difference) =>
      `${figures.length === 0 ? '' : `${figures.join(', ')}: `}${difference} della stima`,
    ofAnnual: (difference) => `gli F24 dell’anno sono ${difference} del totale annuo atteso`,
    unexpected: 'diversa dall’atteso',
    discrepancy: (voce, said) => `${voce}: ${said}. Va bene così, o c’è da cambiare qualcosa?`,
    notAvailable: 'Importo non disponibile',
    emptyNone: 'Vuoto: nessuna stima per questo appartamento.',
    emptyRemoves: 'Vuoto: la stima si toglie. Zero è una stima.',
    proposal: (amount) => `I contratti propongono ${amount}: scrivilo tu, se ti torna.`,
    estimateTitle: (voce, year) => `Stima di inizio anno: ${voce}, ${year}`,
    estimateAbout:
      'Quanto pensi di pagare nell’anno per questa voce, appartamento per appartamento: Robin lo confronta con quanto hai pagato e quanto è ancora previsto. Per confrontare la voce serve la stima di ogni appartamento; zero è una stima. Va nel registro delle modifiche: si annulla da Cronologia.',
    save: 'Salva',
    noteLabel: 'Nota',
    noteHelp: 'Perché la differenza ti torna: resta nei dati con la conferma.',
    confirmTitle: (change, voce, year) =>
      `${change ? 'Cambia la nota' : 'Conferma la differenza'}: ${voce}, ${year}`,
    confirmIntro:
      'Dici che questa differenza la conosci: la riga diventa «Differenza confermata» e l’avviso sparisce.',
    confirmAbout: (change) =>
      change
        ? 'La nota resta con la conferma della differenza. Va nel registro delle modifiche: si annulla da Cronologia.'
        : 'Se la differenza cambia, Robin avvisa di nuovo. Va nel registro delle modifiche: si annulla da Cronologia.',
    confirmSubmit: (change) => (change ? 'Salva la nota' : 'Conferma la differenza'),
    imuRate: 'rata IMU',
    otherPart: (what) => `altro: ${what}`,
    toAssign: 'da assegnare',
    noLongerValid: ' (non più valida)',
    part: (n, field) =>
      field === 'voce'
        ? `Parte ${n}: voce`
        : field === 'year'
          ? `Parte ${n}: anno di riferimento`
          : `Parte ${n}: importo`,
    chooseVoce: 'Scegli la voce',
    yearHelp: 'L’anno della tassa, non del pagamento.',
    addPart: 'Aggiungi una parte',
    removePart: 'Togli l’ultima parte',
    parts: (n) => `Parti: ${String(n)}.`,
    nonImuOf: (apartment) => `Parte non IMU di ${apartment}`,
    sharesHelp:
      'Di quale appartamento sono le parti scritte sopra: insieme devono fare il loro totale. Finché non lo scrivi, la parte non IMU resta fuori dal saldo tra conti.',
    pays: 'Che cosa paga',
    taxOption: 'Cedolare secca o imposta di registro',
    other: 'Altro',
    paysShort: 'Che cosa paga, in breve',
    paysHelp: 'Come «bollo» o «diritti di segreteria». Non conta in nessuna voce.',
    assignTitle: (imu, date, amount) =>
      `${imu ? 'Dividi l’F24' : 'Assegna l’uscita'} del ${date}, ${amount}`,
    assignIntro: (imu, amount) =>
      imu
        ? `Questo F24 paga una rata dell’IMU. Se paga anche cedolare secca o imposta di registro, scrivi qui solo quelle parti: insieme devono fare meno di ${amount}. Il resto è la rata: Robin lo confronta di nuovo con il suo importo atteso, e la rata può cambiare stato in «Scadenze e pagamenti».`
        : `A quale tassa va questa uscita: cedolare secca o imposta di registro, e di quale anno. Se ne paga più di una, una parte per ciascuna: insieme devono fare ${amount}.`,
    imuFirst: (assigned) =>
      assigned
        ? 'Se questo F24 paga anche l’IMU, prima togli l’assegnazione: poi lo assegni alla sua rata in «Scadenze e pagamenti».'
        : 'Se questo F24 paga anche l’IMU, assegnalo prima alla sua rata in «Scadenze e pagamenti»: con le parti scritte qui non si può più.',
    replaces: '«Salva» mette la scelta al posto di quella di prima.',
    counted:
      'Robin conta ogni parte nel «Pagato finora» della sua voce e del suo anno. Va nel registro delle modifiche: si annulla da Cronologia.',
    unassign: 'Togli l’assegnazione',
    writePays: 'Scrivi che cosa paga.',
    chooseVoceError: 'Scegli la voce.',
    sharesSum: (amount) =>
      `Gli importi per appartamento devono fare insieme ${amount}, come le parti.`,
    apartment: 'Appartamento',
    chooseApartment: 'Scegli l’appartamento',
    whatChanges: 'Che cosa cambia',
    reassignTitle: (date, amount) => `Cambia appartamento all’F24 del ${date}, ${amount}`,
    reassignIntro:
      'L’F24 passa nelle tasse dell’altro appartamento e il saldo tra conti si ricalcola.',
    reassignAbout:
      'Robin lo dice qui sotto prima di scrivere. Va nel registro delle modifiche: si annulla da Cronologia.',
    change: 'Cambia',
    chooseApartmentError: 'Scegli l’appartamento.',
    debitsTitle: (year) => `Uscite «Tasse» del ${year}`,
    debitsNote: (toAssign) =>
      `Le uscite «Tasse» di questi appartamenti, e quelle con parti assegnate.${
        toAssign
          ? ' Finché una è «da assegnare», Robin non sa a quale voce va: cedolare secca, IMU e imposta di registro restano «da verificare».'
          : ''
      }`,
    debitsColumns: ['Giorno', 'Movimento', 'Importo', 'Assegnata a'],
    action: 'Azione',
    debit: 'Uscita',
    cannotAssign: 'non si può più assegnare',
    debitAction: { change: 'Cambia', split: 'Dividi', assign: 'Assegna' },
    debitOf: (action, date) => `${action}: uscita del ${date}`,
    changeApartment: 'Cambia appartamento',
    changeApartmentOf: (date, amount, apartment) =>
      `Cambia appartamento: F24 del ${date}, ${amount}, ${apartment}`,
    source: (source, year) =>
      source === 'typed'
        ? 'stima tua'
        : source === 'copied'
          ? `copiata dal ${year}`
          : `in parte copiata dal ${year}`,
    changeNote: 'Cambia la nota',
    changeNoteOf: (voce) => `Cambia la nota: ${voce}`,
    toEnter: 'da inserire',
    noDifference: 'Differenza non disponibile',
    estimate: 'Stima',
    estimateOf: (voce) => `Stima di inizio anno: ${voce}`,
    noAmount: 'Nessun importo',
    missing: (n) => (n === 1 ? 'manca 1 importo' : `mancano ${String(n)} importi`),
    caption: (taxpayer, year) => `Tasse e stime di ${taxpayer}, ${year}`,
    columns: {
      voce: 'Voce',
      estimate: 'Stima di inizio anno',
      paid: 'Pagato finora',
      expected: 'Ancora previsto',
      difference: 'Differenza',
    },
    differenceInfo:
      'Differenza = pagato + ancora previsto − stima. Il pagato viene dall’estratto conto e da quello che hai segnato come pagato a mano, l’ancora previsto da Scadenze e pagamenti.',
    status: 'Stato',
    total: 'Totale',
    title: 'Tasse e stime',
    info: 'La stima di inizio anno contro quanto hai pagato e quanto è ancora previsto, per contribuente.',
    loading: 'Caricamento dei dati…',
    year: 'Anno',
    exportFile: 'Esporta per il commercialista',
    noApartments: 'Nessun appartamento nel gruppo.',
    copy: (before) => `Copia le stime del ${before}`,
    copyIntro: (names, year, before) =>
      `${list(names)} ${names.length === 1 ? 'ha' : 'hanno'} già delle stime nel ${year}: le stime del ${before} prendono il loro posto. Una voce senza stima nel ${before} resta com’è. Si annulla da Cronologia.`,
    copyReplace: 'Copia e sostituisci',
    noEstimates: (year, names) =>
      `Per il ${year} non c’è ancora nessuna stima di inizio anno per ${names}: senza stime Robin non può confrontare.`,
    fine: 'Va bene così',
    fineOf: (voce) => `Va bene così: ${voce}`,
    changeEstimate: 'Cambia la stima',
    changeEstimateOf: (voce) => `Cambia la stima: ${voce}`,
    changeImu: 'Cambia l’IMU dell’anno',
    taxpayer: 'Contribuente',
  },
  en: {
    again: 'It could not be done: try again.',
    voci: {
      cedolare: 'Cedolare secca',
      imu: 'IMU',
      registro: 'Registration tax and renewals',
      tari: 'TARI',
      condominio: 'Building fees, owner’s share',
    },
    states: {
      'in-linea': 'On track',
      discrepanza: 'Discrepancy',
      confermata: 'Difference confirmed',
      'da-verificare': 'To verify',
    },
    reasons: {
      'missing-estimate': 'the start-of-year estimate of at least one apartment is missing',
      'imu-mixed-taxpayers': 'a group of IMU F24s covers apartments of different taxpayers',
      'imu-expected-missing': 'the expected amount of an IMU instalment is missing',
      'imu-to-check':
        'an IMU F24 needs checking: not booked yet, different from the expected amount, or without the expected amount of its instalment',
      'imu-year-open': 'the IMU of the year is compared when every instalment has its F24',
      'assumed-payment': 'a payment is only assumed: the statement that confirms it is missing',
      'stale-assignment': 'a payment assigned to this item is no longer valid',
      'unassigned-tax-movement': 'a «Taxes» outgoing of the year is not assigned to an item',
      'no-expected-source': 'no due date with this year in Due dates and payments',
      'expected-amount-missing': 'an item in Due dates and payments has no amount',
      'payable-paid-outside': 'a due date shows as paid with a transaction assigned elsewhere',
      'payable-and-payment':
        'a due date and a payment assigned to the same item could be the same money',
      'owner-share-to-check': 'the amount of the owner’s share always needs verifying',
    },
    annual: (difference) => `F24s of the year against the expected annual total: ${difference}`,
    note: (note) => `Note: ${note}`,
    proposed: (proposals) =>
      `estimate proposed by the contracts, to confirm: ${proposals.join(', ')}`,
    moreOrLess: (amount, more) => `${amount} ${more ? 'more' : 'less'}`,
    figures: (estimate, paid, expected) => [
      ...(estimate === undefined ? [] : [`estimate ${estimate}`]),
      ...(paid === undefined ? [] : [`paid ${paid}`]),
      ...(expected === undefined ? [] : [`still expected ${expected}`]),
    ],
    ofEstimate: (figures, difference) =>
      `${figures.length === 0 ? '' : `${figures.join(', ')}: `}${difference} than the estimate`,
    ofAnnual: (difference) =>
      `the F24s of the year are ${difference} than the expected annual total`,
    unexpected: 'different from the expected amount',
    discrepancy: (voce, said) =>
      `${voce}: ${said}. Is this right, or does something need changing?`,
    notAvailable: 'Amount not available',
    emptyNone: 'Empty: no estimate for this apartment.',
    emptyRemoves: 'Empty: the estimate is removed. Zero is an estimate.',
    proposal: (amount) => `The contracts propose ${amount}: write it yourself, if it is right.`,
    estimateTitle: (voce, year) => `Start-of-year estimate: ${voce}, ${year}`,
    estimateAbout:
      'How much you expect to pay in the year for this item, apartment by apartment: Robin compares it with what you have paid and what is still expected. To compare the item, every apartment needs an estimate; zero is an estimate. It goes into the change log: it can be undone from History.',
    save: 'Save',
    noteLabel: 'Note',
    noteHelp: 'Why the difference is right: it stays in the data with the confirmation.',
    confirmTitle: (change, voce, year) =>
      `${change ? 'Change the note' : 'Confirm the difference'}: ${voce}, ${year}`,
    confirmIntro:
      'You say you know about this difference: the row becomes «Difference confirmed» and the warning goes away.',
    confirmAbout: (change) =>
      change
        ? 'The note stays with the confirmation of the difference. It goes into the change log: it can be undone from History.'
        : 'If the difference changes, Robin warns you again. It goes into the change log: it can be undone from History.',
    confirmSubmit: (change) => (change ? 'Save the note' : 'Confirm the difference'),
    imuRate: 'IMU instalment',
    otherPart: (what) => `other: ${what}`,
    toAssign: 'to assign',
    noLongerValid: ' (no longer valid)',
    part: (n, field) =>
      field === 'voce'
        ? `Part ${n}: item`
        : field === 'year'
          ? `Part ${n}: year it refers to`
          : `Part ${n}: amount`,
    chooseVoce: 'Choose the item',
    yearHelp: 'The year of the tax, not of the payment.',
    addPart: 'Add a part',
    removePart: 'Remove the last part',
    parts: (n) => `${String(n)} ${n === 1 ? 'part' : 'parts'}.`,
    nonImuOf: (apartment) => `Non-IMU part of ${apartment}`,
    sharesHelp:
      'Which apartment the parts written above belong to: together they must make their total. Until you write it, the non-IMU part stays out of the balance between accounts.',
    pays: 'What it pays',
    taxOption: 'Cedolare secca or registration tax',
    other: 'Other',
    paysShort: 'What it pays, in short',
    paysHelp: 'Such as «bollo» or «diritti di segreteria». It counts in no item.',
    assignTitle: (imu, date, amount) =>
      `${imu ? 'Split the F24' : 'Assign the outgoing'} of ${date}, ${amount}`,
    assignIntro: (imu, amount) =>
      imu
        ? `This F24 pays an IMU instalment. If it also pays cedolare secca or registration tax, write only those parts here: together they must make less than ${amount}. The rest is the instalment: Robin compares it again with its expected amount, and the instalment can change status in «Due dates and payments».`
        : `Which tax this outgoing goes to: cedolare secca or registration tax, and of which year. If it pays more than one, one part for each: together they must make ${amount}.`,
    imuFirst: (assigned) =>
      assigned
        ? 'If this F24 also pays the IMU, first remove the assignment: then assign it to its instalment in «Due dates and payments».'
        : 'If this F24 also pays the IMU, first assign it to its instalment in «Due dates and payments»: once parts are written here, that is no longer possible.',
    replaces: '«Save» puts this choice in place of the previous one.',
    counted:
      'Robin counts each part in the «Paid so far» of its item and its year. It goes into the change log: it can be undone from History.',
    unassign: 'Remove the assignment',
    writePays: 'Write what it pays.',
    chooseVoceError: 'Choose the item.',
    sharesSum: (amount) => `The amounts per apartment must add up to ${amount}, like the parts.`,
    apartment: 'Apartment',
    chooseApartment: 'Choose the apartment',
    whatChanges: 'What changes',
    reassignTitle: (date, amount) => `Change the apartment of the F24 of ${date}, ${amount}`,
    reassignIntro:
      'The F24 moves to the taxes of the other apartment and the balance between accounts is recalculated.',
    reassignAbout:
      'Robin says it below before writing. It goes into the change log: it can be undone from History.',
    change: 'Change',
    chooseApartmentError: 'Choose the apartment.',
    debitsTitle: (year) => `«Taxes» outgoings of ${year}`,
    debitsNote: (toAssign) =>
      `The «Taxes» outgoings of these apartments, and those with parts assigned.${
        toAssign
          ? ' While one is «to assign», Robin does not know which item it goes to: cedolare secca, IMU and registration tax stay «to verify».'
          : ''
      }`,
    debitsColumns: ['Day', 'Transaction', 'Amount', 'Assigned to'],
    action: 'Action',
    debit: 'Outgoing',
    cannotAssign: 'can no longer be assigned',
    debitAction: { change: 'Change', split: 'Split', assign: 'Assign' },
    debitOf: (action, date) => `${action}: outgoing of ${date}`,
    changeApartment: 'Change apartment',
    changeApartmentOf: (date, amount, apartment) =>
      `Change apartment: F24 of ${date}, ${amount}, ${apartment}`,
    source: (source, year) =>
      source === 'typed'
        ? 'your estimate'
        : source === 'copied'
          ? `copied from ${year}`
          : `partly copied from ${year}`,
    changeNote: 'Change the note',
    changeNoteOf: (voce) => `Change the note: ${voce}`,
    toEnter: 'to enter',
    noDifference: 'Difference not available',
    estimate: 'Estimate',
    estimateOf: (voce) => `Start-of-year estimate: ${voce}`,
    noAmount: 'No amount',
    missing: (n) => (n === 1 ? '1 amount missing' : `${String(n)} amounts missing`),
    caption: (taxpayer, year) => `Taxes and estimates of ${taxpayer}, ${year}`,
    columns: {
      voce: 'Item',
      estimate: 'Start-of-year estimate',
      paid: 'Paid so far',
      expected: 'Still expected',
      difference: 'Difference',
    },
    differenceInfo:
      'Difference = paid + still expected − estimate. What is paid comes from the bank statement and from what you marked as paid by hand; what is still expected comes from Due dates and payments.',
    status: 'Status',
    total: 'Total',
    title: 'Taxes and estimates',
    info: 'The start-of-year estimate against what you have paid and what is still expected, by taxpayer.',
    loading: 'Loading the data…',
    year: 'Year',
    exportFile: 'Export for the accountant',
    noApartments: 'No apartments in the group.',
    copy: (before) => `Copy the estimates of ${before}`,
    copyIntro: (names, year, before) =>
      `${list(names)} already ${names.length === 1 ? 'has' : 'have'} estimates in ${year}: the estimates of ${before} take their place. An item without an estimate in ${before} stays as it is. It can be undone from History.`,
    copyReplace: 'Copy and replace',
    noEstimates: (year, names) =>
      `There is no start-of-year estimate for ${year} yet for ${names}: without estimates Robin cannot compare.`,
    fine: 'Looks right',
    fineOf: (voce) => `Looks right: ${voce}`,
    changeEstimate: 'Change the estimate',
    changeEstimateOf: (voce) => `Change the estimate: ${voce}`,
    changeImu: 'Change the IMU of the year',
    taxpayer: 'Taxpayer',
  },
});
