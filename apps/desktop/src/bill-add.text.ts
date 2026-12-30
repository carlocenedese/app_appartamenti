import { texts } from './i18n';

/** «Data» of several bills marked paid together (R585). */
export type When = 'due' | 'today' | 'other';

/** The texts of bill-add.ts: the panels of «Aggiungi bolletta» and «Segna pagata». */
export const TEXT = texts<{
  unreadPdf: string;
  type: string;
  supplier: string;
  writeSupplier: string;
  number: string;
  start: string;
  end: string;
  issue: string;
  due: string;
  outside: string;
  notShared: string;
  creditNote: string;
  options: string;
  /** Choice 34 (R603): the heads of the groups of fields. */
  groupPeriod: string;
  groupAmount: string;
  groupDates: string;
  creditHelp: string;
  noPdf: string;
  choosePdf: string;
  pdf: string;
  pdfHelp: string;
  add: string;
  addAbout: string;
  notSaved: string;
  when: Record<When, string>;
  payDate: string;
  selected: (n: number) => string;
  markMany: (n: number) => string;
  markManyLabel: (n: number) => string;
  notAfterToday: string;
  /** One bill of several that could not be marked: its title and why. */
  notMarked: (title: string, why: string) => string;
  marked: (n: number) => string;
  markTitle: (title: string) => string;
  markAbout: string;
  mark: string;
}>({
  it: {
    unreadPdf: 'Robin non ha potuto leggere il PDF scelto: riprova, o scegline un altro.',
    type: 'Tipo',
    supplier: 'Fornitore',
    writeSupplier: 'Scrivi il fornitore.',
    number: 'Numero',
    start: 'Inizio del periodo',
    end: 'Fine del periodo',
    issue: 'Data di emissione',
    due: 'Scadenza',
    outside: 'Fuori conguaglio',
    notShared: 'Non condivisa con gli inquilini',
    creditNote: 'Nota di credito',
    options: 'Opzioni',
    groupPeriod: 'Periodo',
    groupAmount: 'Importo',
    groupDates: 'Date',
    creditHelp: 'Una nota di credito si scrive con l’importo positivo: Robin lo conta in meno.',
    noPdf: 'Nessun PDF scelto.',
    choosePdf: 'Scegli il PDF…',
    pdf: 'PDF',
    pdfHelp:
      'Robin ne mette una copia nella cartella Bollette dell’appartamento; il file scelto resta dov’è.',
    add: 'Aggiungi bolletta',
    addAbout:
      'Una bolletta scritta a mano, con o senza PDF: conta nel conguaglio come una bolletta letta da Robin.',
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    when: { due: 'alla scadenza', today: 'oggi', other: 'altra data…' },
    payDate: 'Data del pagamento',
    selected: (n) =>
      n === 0
        ? 'Nessuna bolletta selezionata'
        : n === 1
          ? '1 bolletta selezionata'
          : `${String(n)} bollette selezionate`,
    markMany: (n) => (n > 1 ? `Segna pagate le ${String(n)}` : 'Segna pagata'),
    markManyLabel: (n) =>
      n > 1
        ? `Segna pagate le ${String(n)} bollette selezionate`
        : 'Segna pagata la bolletta selezionata',
    notAfterToday: 'La data non può essere dopo oggi.',
    notMarked: (title, why) => `${title} non segnata: ${why}`,
    marked: (n) =>
      n === 1
        ? 'Bolletta segnata pagata a mano. Si annulla da Cronologia.'
        : `${String(n)} bollette segnate pagate a mano. Si annulla da Cronologia.`,
    markTitle: (title) => `Segna pagata · ${title}`,
    markAbout: 'Conta nel conguaglio finché non si abbina un addebito. Si annulla da Cronologia.',
    mark: 'Segna pagata',
  },
  en: {
    unreadPdf: 'Robin could not read the PDF you chose: try again, or choose another one.',
    type: 'Type',
    supplier: 'Supplier',
    writeSupplier: 'Write the supplier.',
    number: 'Number',
    start: 'Start of the period',
    end: 'End of the period',
    issue: 'Issue date',
    due: 'Due date',
    outside: 'Outside the settlement',
    notShared: 'Not shared with tenants',
    creditNote: 'Credit note',
    options: 'Options',
    groupPeriod: 'Period',
    groupAmount: 'Amount',
    groupDates: 'Dates',
    creditHelp: 'Write a credit note with a positive amount: Robin subtracts it.',
    noPdf: 'No PDF chosen.',
    choosePdf: 'Choose the PDF…',
    pdf: 'PDF',
    pdfHelp:
      'Robin puts a copy in the apartment’s Bollette folder; the file you chose stays where it is.',
    add: 'Add bill',
    addAbout:
      'A bill written by hand, with or without a PDF: it counts in the settlement like a bill read by Robin.',
    notSaved: 'The change could not be saved. Try again in a moment.',
    when: { due: 'on the due date', today: 'today', other: 'another date…' },
    payDate: 'Payment date',
    selected: (n) =>
      n === 0 ? 'No bill selected' : n === 1 ? '1 bill selected' : `${String(n)} bills selected`,
    markMany: (n) => (n > 1 ? `Mark all ${String(n)} as paid` : 'Mark as paid'),
    markManyLabel: (n) =>
      n > 1 ? `Mark the ${String(n)} selected bills as paid` : 'Mark the selected bill as paid',
    notAfterToday: 'The date cannot be after today.',
    notMarked: (title, why) => `${title} not marked: ${why}`,
    marked: (n) =>
      n === 1
        ? 'Bill marked as paid by hand. It can be undone from History.'
        : `${String(n)} bills marked as paid by hand. They can be undone from History.`,
    markTitle: (title) => `Mark as paid · ${title}`,
    markAbout:
      'It counts in the settlement until a debit is matched to it. It can be undone from History.',
    mark: 'Mark as paid',
  },
});
