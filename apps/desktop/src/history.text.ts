import { texts } from './i18n';

/** The states of a period in «Storico». */
type State =
  | 'settled'
  | 'supplementary'
  | 'sent'
  | 'closed'
  | 'toClose'
  | 'toCloseAgain'
  | 'provisional'
  | 'unknown';

/** The texts of history.ts, «Storico» of an apartment (Past periods). */
export const TEXT = texts<{
  states: Record<State, string>;
  reopenedOn: (date: string) => string;
  /** How many tenants have paid in full, after the day it was closed or sent. */
  closedOn: (date: string, settled: number, of: number) => string;
  sentOn: (date: string, settled: number, of: number) => string;
  bills: (n: number) => string;
  loadingBills: string;
  retry: string;
  billsUnread: string;
  noBills: string;
  billsOfPeriod: (label: string) => string;
  billsOfYear: (label: string) => string;
  /** The columns of the bills of a period. */
  date: string;
  bill: string;
  months: string;
  amount: string;
  type: string;
  finalAmount: string;
  notInFile: string;
  documentOf: (title: string) => string;
  link: string;
  linkOf: (title: string) => string;
  numbered: (supplier: string, number: string) => string;
  issuedOn: (date: string) => string;
  due: (date: string) => string;
  /** `from` and `to` already months in words. */
  fromTo: (from: string, to: string) => string;
  fromToImported: (from: string, to: string) => string;
  /** The columns of the periods. */
  period: string;
  status: string;
  tenants: string;
  received: string;
  costs: string;
  forfait: string;
  settlement: string;
  cedolare: string;
  periods: string;
  outsideNote: string;
  outsideTitle: string;
  /** The columns of the imported lease years. */
  year: string;
  billsColumn: string;
  forfaitPaid: string;
  settlementPaid: string;
  toPay: string;
  imported: string;
  importedInfo: string;
  /** «Confronta due annualità». */
  item: string;
  byTypeRobin: string;
  /** Why a kind of Robin is not the row of the Excel: behind the «i» of the comparison. */
  byTypeInfo: string;
  byTypeFile: string;
  provisional: string;
  counted: (n: number) => string;
  withoutAmount: (n: number) => string;
  byType: string;
  byRobin: string;
  fromFile: string;
  compareCaption: string;
  importedOption: (name: string) => string;
  side: (which: 'A' | 'B') => string;
  compare: string;
  compareInfo: (imported: boolean) => string;
  importPast: string;
  loading: string;
  missing: string;
  notComputable: string;
  noPeriod: string;
  tab: string;
  info: string;
}>({
  it: {
    states: {
      settled: 'Saldato da tutti',
      supplementary: 'Saldato, resta un conguaglio supplementare',
      sent: 'Inviato, saldi da ricevere o da rendere',
      closed: 'Chiuso, da inviare',
      toClose: 'Finito, da chiudere',
      toCloseAgain: 'Riaperto, da chiudere di nuovo',
      provisional: 'In corso, calcolo provvisorio',
      unknown: 'Non si può calcolare ora',
    },
    reopenedOn: (date) => `riaperto il ${date}`,
    closedOn: (date, settled, of) => `chiuso il ${date}, saldati ${String(settled)}/${String(of)}`,
    sentOn: (date, settled, of) => `inviato il ${date}, saldati ${String(settled)}/${String(of)}`,
    bills: (n) => `Bollette (${String(n)})`,
    loadingBills: 'Caricamento delle bollette…',
    retry: 'Riprova',
    billsUnread: 'Le bollette di questo periodo non si possono leggere ora.',
    noBills: 'Nessuna bolletta in questo periodo.',
    billsOfPeriod: (label) => `Bollette del periodo ${label}`,
    billsOfYear: (label) => `Bollette dell’annualità ${label}`,
    date: 'Data',
    bill: 'Bolletta',
    months: 'Mesi',
    amount: 'Importo',
    type: 'Tipo',
    finalAmount: 'Importo finale',
    notInFile: 'non nel file',
    documentOf: (title) => `Documento: ${title}`,
    link: 'Collega il PDF',
    linkOf: (title) => `Collega il PDF: ${title}`,
    numbered: (supplier, number) => `${supplier} · N. ${number}`,
    issuedOn: (date) => `Emessa il ${date}`,
    due: (date) => `Scadenza ${date}`,
    fromTo: (from, to) => `da ${from} a ${to}`,
    fromToImported: (from, to) => `da ${from} a ${to} · importata`,
    period: 'Periodo',
    status: 'Stato',
    tenants: 'Inquilini',
    received: 'Incassato',
    costs: 'Costi',
    forfait: 'Forfait',
    settlement: 'Conguaglio',
    cedolare: 'Cedolare ripartita',
    periods: 'Periodi di conguaglio',
    outsideNote:
      'Attenzione: queste bollette non cadono in nessun periodo di conguaglio, quindi non entrano in nessun conguaglio. Controlla le date o i contratti.',
    outsideTitle: 'Bollette fuori da ogni annualità registrata',
    year: 'Annualità',
    billsColumn: 'Bollette',
    forfaitPaid: 'Forfait versato',
    settlementPaid: 'Conguaglio versato',
    toPay: 'Da versare',
    imported: 'Annualità importate',
    importedInfo:
      'Importate dai vecchi Excel: chiuse e in sola lettura, non entrano in nessun conguaglio né calcolo. Le somme sono quelle delle colonne del file, solo delle righe che le hanno.',
    item: 'Voce',
    byTypeRobin: 'Per tipologia: a carico degli inquilini',
    byTypeInfo:
      'Per le annualità di Robin gli importi per tipologia sono la parte a carico degli inquilini. Gli importi del foglio Bollette dell’Excel per gli inquilini possono essere più alti: hanno anche le commissioni della banca e quello che resta alla proprietà, come i mesi senza inquilini.',
    byTypeFile: 'Per tipologia: Importo (dal file)',
    provisional: 'calcolo provvisorio',
    counted: (n) => (n === 1 ? '1 voce contata' : `${String(n)} voci contate`),
    withoutAmount: (n) => `${String(n)} senza Importo`,
    byType: 'Per tipologia',
    byRobin: 'Calcolati da Robin',
    fromFile: 'Dal file importato',
    compareCaption: 'Confronto di due annualità',
    importedOption: (name) => `${name} · importata`,
    side: (which) => `Annualità ${which}`,
    compare: 'Confronta due annualità',
    compareInfo: (imported) =>
      `Nessuna differenza calcolata: le due colonne si leggono una accanto all’altra.${
        imported
          ? ' Per le annualità importate le tipologie sono la somma della colonna Importo del file, solo delle righe che la hanno.'
          : ''
      }`,
    importPast: 'Importa annualità conclusa',
    loading: 'Caricamento dei dati…',
    missing: 'Questo appartamento non è nel gruppo.',
    notComputable: 'I conguagli non si possono calcolare: controlla contratti e inquilini.',
    noPeriod: 'Non c’è ancora un periodo di conguaglio cominciato.',
    tab: 'Storico',
    info: 'Gli importi sono quelli della scheda Conguaglio. La cedolare è ripartita: gli affitti incassati del periodo, senza forfait, per l’aliquota del contratto; solo a periodo finito.',
  },
  en: {
    states: {
      settled: 'Paid in full by everyone',
      supplementary: 'Paid in full, a supplementary settlement is left',
      sent: 'Sent, balances to receive or to refund',
      closed: 'Closed, to send',
      toClose: 'Finished, to close',
      toCloseAgain: 'Reopened, to close again',
      provisional: 'In progress, provisional calculation',
      unknown: 'Cannot be calculated now',
    },
    reopenedOn: (date) => `reopened on ${date}`,
    closedOn: (date, settled, of) =>
      `closed on ${date}, ${String(settled)}/${String(of)} paid in full`,
    sentOn: (date, settled, of) => `sent on ${date}, ${String(settled)}/${String(of)} paid in full`,
    bills: (n) => `Bills (${String(n)})`,
    loadingBills: 'Loading the bills…',
    retry: 'Try again',
    billsUnread: 'The bills of this period cannot be read now.',
    noBills: 'No bills in this period.',
    billsOfPeriod: (label) => `Bills of the period ${label}`,
    billsOfYear: (label) => `Bills of the lease year ${label}`,
    date: 'Date',
    bill: 'Bill',
    months: 'Months',
    amount: 'Amount',
    type: 'Type',
    finalAmount: 'Final amount',
    notInFile: 'not in the file',
    documentOf: (title) => `Document: ${title}`,
    link: 'Link the PDF',
    linkOf: (title) => `Link the PDF: ${title}`,
    numbered: (supplier, number) => `${supplier} · No. ${number}`,
    issuedOn: (date) => `Issued on ${date}`,
    due: (date) => `Due ${date}`,
    fromTo: (from, to) => `from ${from} to ${to}`,
    fromToImported: (from, to) => `from ${from} to ${to} · imported`,
    period: 'Period',
    status: 'Status',
    tenants: 'Tenants',
    received: 'Received',
    costs: 'Costs',
    forfait: 'Flat-rate contribution',
    settlement: 'Settlement',
    cedolare: 'Cedolare secca share',
    periods: 'Settlement periods',
    outsideNote:
      'Note: these bills fall outside every settlement period, so no settlement includes them. Check the dates or the contracts.',
    outsideTitle: 'Bills outside every recorded lease year',
    year: 'Lease year',
    billsColumn: 'Bills',
    forfaitPaid: 'Flat-rate contribution paid',
    settlementPaid: 'Settlement paid',
    toPay: 'To pay',
    imported: 'Imported lease years',
    importedInfo:
      'Imported from the old Excel files: closed and read only, they go into no settlement and no calculation. The sums are those of the columns of the file, only of the rows that have them.',
    item: 'Item',
    byTypeRobin: 'By type: charged to the tenants',
    byTypeInfo:
      'For the lease years of Robin, the amounts by type are the part charged to the tenants. The amounts of the Bollette sheet of the Excel for the tenants can be higher: they also hold the bank fees and what stays with the owners, such as the months without tenants.',
    byTypeFile: 'By type: Amount (from the file)',
    provisional: 'provisional calculation',
    counted: (n) => `${String(n)} ${n === 1 ? 'item' : 'items'} counted`,
    withoutAmount: (n) => `${String(n)} without an amount`,
    byType: 'By type',
    byRobin: 'Calculated by Robin',
    fromFile: 'From the imported file',
    compareCaption: 'Comparison of two lease years',
    importedOption: (name) => `${name} · imported`,
    side: (which) => `Lease year ${which}`,
    compare: 'Compare two lease years',
    compareInfo: (imported) =>
      `No difference is calculated: the two columns are read side by side.${
        imported
          ? ' For the imported lease years, the types are the sum of the Amount column of the file, only of the rows that have it.'
          : ''
      }`,
    importPast: 'Import a finished lease year',
    loading: 'Loading the data…',
    missing: 'This apartment is not in the group.',
    notComputable: 'The settlements cannot be calculated: check the contracts and the tenants.',
    noPeriod: 'No settlement period has started yet.',
    tab: 'Past periods',
    info: 'The amounts are those of the Settlement tab. The cedolare secca is shared out: the rents received in the period, without the flat-rate contribution, times the rate of the contract; only once the period is over.',
  },
});
