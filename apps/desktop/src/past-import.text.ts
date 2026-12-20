import { texts } from './i18n';

/** The texts of past-import.ts, the review of «Importa annualità conclusa». */
export const TEXT = texts<{
  notInFile: string;
  notRead: string;
  leaveOut: string;
  row: string;
  leaveOutRow: (row: number) => string;
  monthsNotRead: string;
  feeNotRead: string;
  /** What was read in a sheet: `bills`, `settlements` (with how many) or nothing. */
  sheet: (name: string, used: 'register' | 'settlements' | 'ignored', n: number) => string;
  readFrom: (file: string) => string;
  writeName: string;
  name: string;
  nameHelp: string;
  fromMonth: string;
  toMonth: string;
  noMonths: string;
  proposedMonths: string;
  bills: string;
  billHeads: readonly string[];
  totalsBills: string;
  settlements: string;
  settlementHeads: readonly string[];
  totalsSettlements: string;
  title: string;
  about: string;
  submit: string;
  order: string;
}>({
  it: {
    notInFile: 'non nel file',
    notRead: 'non letto',
    leaveOut: 'Lascia fuori',
    row: 'Riga',
    leaveOutRow: (row) => `Lascia fuori la riga ${String(row)}`,
    monthsNotRead: 'mesi non letti',
    feeNotRead: 'non letto: commissione',
    sheet: (name, used, n) => {
      const count = (one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;
      const said =
        used === 'register'
          ? count('bolletta letta', 'bollette lette')
          : used === 'settlements'
            ? count('riga di conguaglio letta', 'righe di conguaglio lette')
            : 'non letto';
      return `${name}: ${said}`;
    },
    readFrom: (file) => `Letto da ${file}`,
    writeName: 'Scrivi il nome dell’annualità, per esempio 2023-24.',
    name: 'Annualità',
    nameHelp: 'Il nome con cui compare nello Storico.',
    fromMonth: 'Dal mese',
    toMonth: 'Al mese',
    noMonths: 'Robin non ha letto i mesi nel file: scrivili tu.',
    proposedMonths:
      'Robin propone i mesi dalla prima all’ultima bolletta letta: correggili se serve.',
    bills: 'Bollette',
    billHeads: ['Codice', 'Tipo', 'Importo', 'Importo finale', 'Emessa il', 'Scadenza', 'Periodo'],
    totalsBills:
      'Le righe senza tipo né codice sono spesso dei totali: sono lasciate fuori, togli la spunta per tenerle.',
    settlements: 'Conguagli',
    settlementHeads: [
      'Inquilino',
      'Camera',
      'Periodo',
      'Forfait versato',
      'Conguaglio versato',
      'Da versare',
    ],
    totalsSettlements:
      'Le righe senza inquilino sono spesso dei totali: sono lasciate fuori, togli la spunta per tenerle.',
    title: 'Importa annualità conclusa',
    about:
      'Robin la tiene chiusa e in sola lettura: non entra in nessun conguaglio né calcolo, solo nello Storico e nel confronto dei consumi. Si annulla da Cronologia.',
    submit: 'Importa',
    order: 'Il mese finale viene prima di quello iniziale.',
  },
  en: {
    notInFile: 'not in the file',
    notRead: 'not read',
    leaveOut: 'Leave out',
    row: 'Row',
    leaveOutRow: (row) => `Leave out row ${String(row)}`,
    monthsNotRead: 'months not read',
    feeNotRead: 'not read: bank fee',
    sheet: (name, used, n) =>
      `${name}: ${
        used === 'register'
          ? `${String(n)} ${n === 1 ? 'bill' : 'bills'} read`
          : used === 'settlements'
            ? `${String(n)} settlement ${n === 1 ? 'row' : 'rows'} read`
            : 'not read'
      }`,
    readFrom: (file) => `Read from ${file}`,
    writeName: 'Write the name of the lease year, for example 2023-24.',
    name: 'Lease year',
    nameHelp: 'The name it has in Past periods.',
    fromMonth: 'From month',
    toMonth: 'To month',
    noMonths: 'Robin did not read the months in the file: write them yourself.',
    proposedMonths:
      'Robin proposes the months from the first to the last bill read: correct them if needed.',
    bills: 'Bills',
    billHeads: ['Code', 'Type', 'Amount', 'Final amount', 'Issued on', 'Due date', 'Period'],
    totalsBills:
      'Rows with neither type nor code are often totals: they are left out, untick them to keep them.',
    settlements: 'Settlements',
    settlementHeads: [
      'Tenant',
      'Room',
      'Period',
      'Flat-rate contribution paid',
      'Settlement paid',
      'To pay',
    ],
    totalsSettlements:
      'Rows without a tenant are often totals: they are left out, untick them to keep them.',
    title: 'Import a finished lease year',
    about:
      'Robin keeps it closed and read-only: it goes into no settlement or calculation, only into Past periods and the comparison of consumption. It can be undone from History.',
    submit: 'Import',
    order: 'The last month comes before the first one.',
  },
});
