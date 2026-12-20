import { texts } from './i18n';
import { voci } from './bills';

/** The texts of balances.ts, «Saldo tra conti». */
export const TEXT = texts<{
  paidFrom: (n: number, creditor: string) => string;
  between: (n: number) => string;
  last: (manual: boolean, amount: string, date: string) => string;
  noShared: string;
  cancelOut: string;
  owes: (debtor: string, creditor: string) => string;
  accounts: string;
  since: (date: string) => string;
  document: string;
  documentOf: (title: string) => string;
  from: string;
  fromHelp: string;
  to: string;
  toHelp: string;
  sameApartment: string;
  date: string;
  repay: string;
  repayIntro: string;
  repayAbout: string;
  title: string;
  about: readonly [string, string];
  loading: string;
  pending: (n: number) => string;
  needTwo: string;
}>({
  it: {
    paidFrom: (n, creditor) =>
      `${voci(n)} ${n === 1 ? 'pagata' : 'pagate'} dal conto di ${creditor}`,
    between: (n) => `${voci(n)} tra i due conti`,
    last: (manual, amount, date) =>
      `${manual ? 'ultima restituzione' : 'ultimo giroconto'} ${amount} il ${date}`,
    noShared: 'nessuna spesa in comune',
    cancelOut: 'le voci si compensano',
    owes: (debtor, creditor) => `${debtor} deve a ${creditor}`,
    accounts: 'Conti',
    since: (date) => `Voci dal pareggio del ${date}`,
    document: 'Documento',
    documentOf: (title) => `Documento: ${title}`,
    from: 'Dal conto',
    fromHelp: 'Il conto di chi restituisce.',
    to: 'Al conto',
    toHelp: 'Il conto che aveva pagato.',
    sameApartment: 'I due conti sono dello stesso appartamento: nessun saldo cambierebbe.',
    date: 'Data',
    repay: 'Registra restituzione',
    repayIntro:
      'Un giroconto letto da un estratto si conferma in Da rivedere: registrato anche qui conterebbe due volte.',
    repayAbout:
      'Per una restituzione che non passa da un estratto conto: dal conto di chi deve riduce subito il saldo. Va nel registro delle modifiche: si annulla da Cronologia.',
    title: 'Saldo tra conti',
    about: [
      'Quando un conto paga una spesa di un altro appartamento, qui vedi quanto deve tornare e da quali voci nasce.',
      'Il saldo conta le spese abbinate o riconosciute negli estratti conto, i giroconti registrati come restituzione (confermati in Da rivedere, o riconosciuti poi da Robin) e le restituzioni registrate qui.',
    ],
    loading: 'Caricamento dei dati…',
    pending: (n) => `${voci(n)} ancora da chiarire: il saldo può cambiare.`,
    needTwo: 'Servono almeno due appartamenti per avere un saldo tra conti.',
  },
  en: {
    paidFrom: (n, creditor) =>
      n === 1
        ? `1 item paid from the account of ${creditor}`
        : `${String(n)} items paid from the account of ${creditor}`,
    between: (n) =>
      n === 1 ? '1 item between the two accounts' : `${String(n)} items between the two accounts`,
    last: (manual, amount, date) =>
      `${manual ? 'last repayment' : 'last internal transfer'} ${amount} on ${date}`,
    noShared: 'no shared expenses',
    cancelOut: 'the items cancel each other out',
    owes: (debtor, creditor) => `${debtor} owes ${creditor}`,
    accounts: 'Accounts',
    since: (date) => `Items since nothing was owed, on ${date}`,
    document: 'Document',
    documentOf: (title) => `Document: ${title}`,
    from: 'From account',
    fromHelp: 'The account of the person paying back.',
    to: 'To account',
    toHelp: 'The account that had paid.',
    sameApartment: 'The two accounts belong to the same apartment: no balance would change.',
    date: 'Date',
    repay: 'Record repayment',
    repayIntro:
      'An internal transfer read from a bank statement is confirmed in To review: recorded here too, it would count twice.',
    repayAbout:
      'For a repayment that does not go through a bank statement: from the account of the person who owes, it lowers the balance at once. It goes in the change log: it can be undone from History.',
    title: 'Balance between accounts',
    about: [
      'When an account pays an expense of another apartment, here you see how much must go back and which items it comes from.',
      'The balance counts the expenses matched or recognised in the bank statements, the internal transfers recorded as repayments (confirmed in To review, or recognised later by Robin) and the repayments recorded here.',
    ],
    loading: 'Loading the data…',
    pending: (n) =>
      n === 1
        ? '1 item still to clarify: the balance may change.'
        : `${String(n)} items still to clarify: the balance may change.`,
    needTwo: 'At least two apartments are needed for a balance between accounts.',
  },
});
