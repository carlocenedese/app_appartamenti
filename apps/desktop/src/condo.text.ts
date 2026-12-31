import { TRADES } from '@bollette/core';
import type { CondoCheckRow, CondoDocument } from '@bollette/core';
import { texts } from './i18n';
import type { Trade } from './condo-data';
import { list } from './view-util';

type Kind = CondoDocument['kind'];

/** «1st», «2nd», «3rd», «4th», «11th», «12th». */
const ordinal = (n: number): string => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
  return `${String(n)}${suffix}`;
};

/** The texts of condo.ts, the tab «Condominio» and its «Fornitori». */
export const TEXT = texts<{
  states: Record<CondoCheckRow['status'], string>;
  kinds: Record<Kind, string>;
  /** The trades, as the core's `TRADES` in Italian (the journal keeps the core's). */
  trades: Record<Trade, string>;
  summary: string;
  unknown: string;
  total: string;
  noDocument: string;
  /** Where the figures come from: the document and its year. */
  fromDocument: (kind: Kind, esercizio: string) => string;
  tenantsShare: string;
  toTenants: string;
  owner: string;
  notCharged: string;
  rate: string;
  dueDate: string;
  rateAmount: string;
  ofWhichOwner: string;
  settlement: string;
  expected: string;
  status: string;
  extraordinary: string;
  /** «2ª rata», «2nd instalment». */
  nth: (n: number) => string;
  /** «2ª», «2nd»: a choice of «Quale rata». */
  nthShort: (n: number) => string;
  /** `from` and `to` already in words. */
  months: (from: string, to: string) => string;
  sum: string;
  caption: string;
  lines: string;
  lineShare: (amount?: string) => string;
  manager: string;
  noManager: string;
  /** The label of the building fees icon. */
  condo: string;
  finalOf: (esercizio: string) => string;
  notArrived: string;
  /** `tenants`: the difference of the year goes to the tenants, else to the owner. */
  whenArrives: (tenants: boolean) => string;
  noBudget: string;
  /** Before the amount of the difference. */
  difference: string;
  shareDifference: string;
  rule: (tenants: boolean) => string;
  /** In the «i» of the card of the final accounts (audit L8). */
  readOnly: string;
  yearError: string;
  year: string;
  yearHelp: string;
  choose: string;
  document: string;
  chooseDocument: string;
  ifGiven: string;
  addDocument: string;
  documentAbout: string;
  signedError: string;
  count: string;
  chooseCount: string;
  which: string;
  chooseRate: string;
  beyond: string;
  kind: string;
  ordinary: string;
  extraordinaryOwner: string;
  chooseKind: string;
  rateHelp: string;
  ownerShare: string;
  ownerHelp: string;
  previous: string;
  previousHelp: string;
  addRate: string;
  rateAbout: string;
  autoInfo: string;
  utilities: string;
  unreadable: string;
  noBills: string;
  trusted: string;
  toConfirm: string;
  lastBill: (date: string) => string;
  auto: string;
  autoOf: (supplier: string) => string;
  trade: string;
  chooseTrade: string;
  name: string;
  writeName: string;
  phone: string;
  email: string;
  served: string;
  chooseApartment: string;
  notes: string;
  notesHelp: string;
  image: string;
  /** The title of the supplier's panel: new, or the one edited. */
  supplierTitle: (name?: string) => string;
  save: string;
  addSupplier: string;
  /** «Amministratore»: the button of its card, and the title of the panel of a new one. */
  addManager: string;
  managerTitle: string;
  suppliers: string;
  hired: string;
  noContacts: string;
  /** The other apartments a supplier serves. */
  also: (names: readonly string[]) => string;
  edit: string;
  remove: string;
  loading: string;
  missing: string;
  esercizio: (esercizio: string) => string;
  nothing: string;
  ratesInfo: string;
  noRates: string;
  recoveryAbove: string;
  noStart: string;
}>({
  it: {
    states: {
      pagata: 'Pagata',
      'importo-diverso': 'Importo diverso',
      'da-verificare': 'Da verificare',
      duplicato: 'Addebitata due volte',
      'senza-addebito': 'Scaduta senza addebito',
      'in-programma': 'In programma',
    },
    kinds: { preventivo: 'Preventivo', consuntivo: 'Consuntivo' },
    trades: TRADES,
    summary: 'Riepilogo',
    unknown: 'il documento non la dà',
    total: 'Totale dell’unità',
    noDocument: 'nessun documento per questo esercizio',
    fromDocument: (kind, esercizio) => `dal ${kind} ${esercizio}`,
    tenantsShare: 'Quota conduttore',
    toTenants: 'agli inquilini',
    owner: 'Proprietà',
    notCharged: 'non addebitata',
    rate: 'Rata',
    dueDate: 'Scadenza',
    rateAmount: 'Importo rata',
    ofWhichOwner: 'di cui proprietà',
    settlement: 'Conguaglio',
    expected: 'Addebito atteso',
    status: 'Stato',
    extraordinary: 'Straordinaria',
    nth: (n) => `${String(n)}ª rata`,
    nthShort: (n) => `${String(n)}ª`,
    months: (from, to) => `da ${from} a ${to}`,
    sum: 'Totale',
    caption: 'Rate dell’esercizio',
    lines: 'Dettagli voce per voce',
    lineShare: (amount) =>
      amount === undefined ? 'quota conduttore non indicata' : `quota conduttore ${amount}`,
    manager: 'Amministratore',
    noManager: 'Non è ancora nella rubrica.',
    condo: 'Condominio',
    finalOf: (esercizio) => `Consuntivo ${esercizio}`,
    notArrived: 'Non ancora arrivato',
    whenArrives: (tenants) =>
      `Quando arriva si vede la differenza col preventivo. Regola dell’appartamento per la differenza: ${tenants ? 'agli inquilini' : 'al proprietario'}.`,
    noBudget: 'Senza il preventivo non c’è una differenza da mostrare.',
    difference: 'Differenza col preventivo: ',
    shareDifference: 'Quota conduttore: ',
    rule: (tenants) =>
      `Regola dell’appartamento per la differenza: ${tenants ? 'agli inquilini' : 'al proprietario'}.`,
    readOnly: 'Qui non si scrive nulla.',
    yearError: 'Scrivi un esercizio come 2026-27 o 2026.',
    year: 'Esercizio',
    yearHelp: 'Come 2026-27, o 2026 per quello che comincia nel 2026.',
    choose: 'Scegli',
    document: 'Documento',
    chooseDocument: 'Scegli il documento.',
    ifGiven: 'Se il documento la dà.',
    addDocument: 'Aggiungi preventivo o consuntivo',
    documentAbout:
      'Gli importi di un preventivo o di un consuntivo, come li scrive l’amministratore.',
    signedError: 'Scrivi un importo come 48,00 o -48,00.',
    count: 'Rate nell’anno',
    chooseCount: 'Scegli il numero di rate.',
    which: 'Quale rata',
    chooseRate: 'Scegli la rata.',
    beyond: 'È oltre il numero di rate dell’anno.',
    kind: 'Genere',
    ordinary: 'Ordinaria',
    extraordinaryOwner: 'Straordinaria, tutta della proprietà',
    chooseKind: 'Scegli il genere.',
    rateHelp: 'In euro, senza il conguaglio dell’anno prima.',
    ownerShare: 'Quota della proprietà nell’anno',
    ownerHelp: 'Il totale dell’anno, uguale in ogni rata dell’esercizio. Anche 0,00.',
    previous: 'Conguaglio dell’anno prima',
    previousHelp: 'Con il meno se è un credito.',
    addRate: 'Aggiungi rata',
    rateAbout: 'Una rata alla volta, come nel piano dell’amministratore.',
    autoInfo:
      'Vale per questo fornitore in tutti gli appartamenti. Spento: Robin chiede sempre conferma.',
    utilities: 'Utenze (dalle bollette)',
    unreadable: 'Alcuni dati dei fornitori non si leggono: qui può mancare un fornitore.',
    noBills: 'Ancora nessuna bolletta per questo appartamento.',
    trusted: 'fidato',
    toConfirm: 'da confermare una volta',
    lastBill: (date) => `Ultima bolletta ${date}`,
    auto: 'Registra da solo',
    autoOf: (supplier) => `Registra da solo: ${supplier}`,
    trade: 'Mestiere',
    chooseTrade: 'Scegli il mestiere.',
    name: 'Nome',
    writeName: 'Scrivi il nome.',
    phone: 'Telefono',
    email: 'Email',
    served: 'Appartamenti serviti',
    chooseApartment: 'Scegli almeno un appartamento.',
    notes: 'Note',
    notesHelp: 'Riservate ai proprietari: interventi, costi, orari.',
    image: 'Immagine',
    supplierTitle: (name) => (name === undefined ? 'Aggiungi fornitore' : `Modifica · ${name}`),
    save: 'Salva',
    addSupplier: '+ Aggiungi fornitore',
    addManager: '+ Aggiungi amministratore',
    managerTitle: 'Aggiungi amministratore',
    suppliers: 'Fornitori',
    hired: 'Manutenzione e altri contatti',
    noContacts:
      'Nessun contatto. Aggiungi l’idraulico o l’elettricista di fiducia con «+ Aggiungi fornitore».',
    also: (names) => `anche ${list(names)}`,
    edit: 'Modifica',
    remove: 'Togli',
    loading: 'Caricamento dei dati…',
    missing: 'Questo appartamento non è nel gruppo.',
    esercizio: (esercizio) => `Esercizio ${esercizio}`,
    nothing: 'Non c’è ancora nessun documento e nessuna rata del condominio.',
    ratesInfo: 'Una rata entra nel conguaglio quando l’addebito è nell’estratto conto.',
    noRates: 'Nessuna rata per questo esercizio.',
    recoveryAbove: 'Un recupero dagli inquilini supera la spesa da cui viene: va corretto.',
    noStart:
      'Per aggiungere le rate serve il mese in cui comincia l’esercizio del condominio di questo appartamento.',
  },
  en: {
    states: {
      pagata: 'Paid',
      'importo-diverso': 'Different amount',
      'da-verificare': 'To verify',
      duplicato: 'Charged twice',
      'senza-addebito': 'Overdue, no debit found',
      'in-programma': 'Scheduled',
    },
    kinds: { preventivo: 'Budget', consuntivo: 'Final accounts' },
    trades: {
      idraulico: 'Plumber',
      elettricista: 'Electrician',
      fabbro: 'Locksmith',
      pulizie: 'Cleaning',
      altro: 'Other',
    },
    summary: 'Summary',
    unknown: 'the document does not give it',
    total: 'Total for the unit',
    noDocument: 'no document for this financial year',
    fromDocument: (kind, esercizio) =>
      `from the ${esercizio} ${kind === 'consuntivo' ? 'final accounts' : 'budget'}`,
    tenantsShare: 'Tenants’ share',
    toTenants: 'to the tenants',
    owner: 'Owner',
    notCharged: 'not charged',
    rate: 'Instalment',
    dueDate: 'Due date',
    rateAmount: 'Instalment amount',
    ofWhichOwner: 'of which owner',
    settlement: 'Settlement',
    expected: 'Expected debit',
    status: 'Status',
    extraordinary: 'Extraordinary',
    nth: (n) => `${ordinal(n)} instalment`,
    nthShort: ordinal,
    months: (from, to) => `from ${from} to ${to}`,
    sum: 'Total',
    caption: 'Instalments of the financial year',
    lines: 'Item-by-item details',
    lineShare: (amount) =>
      amount === undefined ? 'tenants’ share not given' : `tenants’ share ${amount}`,
    manager: 'Building manager',
    noManager: 'Not in the contacts yet.',
    condo: 'Building fees',
    finalOf: (esercizio) => `Final accounts ${esercizio}`,
    notArrived: 'Not arrived yet',
    whenArrives: (tenants) =>
      `When they arrive, the difference from the budget is shown. Rule of the apartment for the difference: ${tenants ? 'to the tenants' : 'to the owner'}.`,
    noBudget: 'Without the budget there is no difference to show.',
    difference: 'Difference from the budget: ',
    shareDifference: 'Tenants’ share: ',
    rule: (tenants) =>
      `Rule of the apartment for the difference: ${tenants ? 'to the tenants' : 'to the owner'}.`,
    readOnly: 'Nothing is written here.',
    yearError: 'Write a financial year such as 2026-27 or 2026.',
    year: 'Financial year',
    yearHelp: 'Such as 2026-27, or 2026 for one that starts in 2026.',
    choose: 'Choose',
    document: 'Document',
    chooseDocument: 'Choose the document.',
    ifGiven: 'If the document gives it.',
    addDocument: 'Add budget or final accounts',
    documentAbout:
      'The amounts of a budget or of final accounts, as the building manager writes them.',
    signedError: 'Write an amount such as 48,00 or -48,00.',
    count: 'Instalments in the year',
    chooseCount: 'Choose the number of instalments.',
    which: 'Which instalment',
    chooseRate: 'Choose the instalment.',
    beyond: 'It is beyond the number of instalments in the year.',
    kind: 'Kind',
    ordinary: 'Ordinary',
    extraordinaryOwner: 'Extraordinary, all paid by the owner',
    chooseKind: 'Choose the kind.',
    rateHelp: 'In euros, without the previous year’s settlement.',
    ownerShare: 'Owner’s share for the year',
    ownerHelp:
      'The total for the year, the same in every instalment of the financial year; 0,00 is allowed.',
    previous: 'Previous year’s settlement',
    previousHelp: 'With a minus if it is a credit.',
    addRate: 'Add instalment',
    rateAbout: 'One instalment at a time, as in the building manager’s plan.',
    autoInfo:
      'It applies to this supplier in every apartment. Off: Robin always asks for confirmation.',
    utilities: 'Utilities (from the bills)',
    unreadable: 'Some supplier data cannot be read: a supplier may be missing here.',
    noBills: 'No bills for this apartment yet.',
    trusted: 'trusted',
    toConfirm: 'to confirm once',
    lastBill: (date) => `Last bill ${date}`,
    auto: 'Record automatically',
    autoOf: (supplier) => `Record automatically: ${supplier}`,
    trade: 'Trade',
    chooseTrade: 'Choose the trade.',
    name: 'Name',
    writeName: 'Write the name.',
    phone: 'Phone',
    email: 'Email',
    served: 'Apartments served',
    chooseApartment: 'Choose at least one apartment.',
    notes: 'Notes',
    notesHelp: 'For the owners only: jobs, costs, hours.',
    image: 'Image',
    supplierTitle: (name) => (name === undefined ? 'Add supplier' : `Edit · ${name}`),
    save: 'Save',
    addSupplier: '+ Add supplier',
    addManager: '+ Add building manager',
    managerTitle: 'Add building manager',
    suppliers: 'Suppliers',
    hired: 'Maintenance and other contacts',
    noContacts: 'No contacts. Add your trusted plumber or electrician with «+ Add supplier».',
    also: (names) => `also ${list(names)}`,
    edit: 'Edit',
    remove: 'Remove',
    loading: 'Loading the data…',
    missing: 'This apartment is not in the group.',
    esercizio: (esercizio) => `Financial year ${esercizio}`,
    nothing: 'There is no building fees document or instalment yet.',
    ratesInfo: 'An instalment goes into the settlement when its debit is in the bank statement.',
    noRates: 'No instalments for this financial year.',
    recoveryAbove:
      'A recovery from the tenants is more than the expense it comes from: it needs correcting.',
    noStart:
      'To add instalments, this apartment needs the month in which the financial year of its building fees starts.',
  },
});
