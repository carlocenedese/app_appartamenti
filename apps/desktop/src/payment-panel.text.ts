import { texts } from './i18n';

/** The texts of payment-panel.ts, the panels of the rents written by hand. */
export const TEXT = texts<{
  twice: string;
  tenant: string;
  chooseTenant: string;
  month: string;
  chooseMonth: string;
  /** The errors under the fields. */
  tenantMissing: string;
  monthMissing: string;
  reasonMissing: string;
  reason: string;
  reasonHelp: string;
  paymentDate: string;
  /** `month` already in words. */
  paymentOf: (month: string) => string;
  closedMonth: string;
  confirm: string;
  date: string;
  /** One row of several that was not recorded: `month` in words, absent for a deposit. */
  notRecorded: (name: string, month: string | undefined, why: string) => string;
  othersNotSaved: string;
  recorded: (n: number) => string;
  undoable: string;
  what: string;
  rent: string;
  deposit: string;
  note: string;
  addPayment: string;
  /** What the rows add up to, `amount` already in euro. */
  total: (amount: string) => string;
  /** The `n`th row, and its «×». */
  row: (n: number) => string;
  removeRow: (n: number) => string;
  /** The button: one payment, or `n` of them. */
  record: (n: number) => string;
  title: string;
  about: string;
  secondMonth: string;
  secondHelp: string;
  none: string;
  secondAmount: string;
  /** `amount` already in euro. */
  secondAmountHelp: (amount: string) => string;
  correct: string;
  /** `onMovement`: the payment came from a bank transfer. */
  correctIntro: (amount: string, date: string, onMovement: boolean) => string;
  saveCorrection: string;
  sameMonth: string;
  detach: string;
  remove: string;
  detachHelp: string;
}>({
  it: {
    twice:
      'Se il bonifico arriva con un estratto, confermalo in Da rivedere: registrarlo anche qui lo conterebbe due volte.',
    tenant: 'Inquilino',
    chooseTenant: 'Scegli l’inquilino',
    month: 'Mese',
    chooseMonth: 'Scegli il mese',
    tenantMissing: 'Scegli l’inquilino.',
    monthMissing: 'Scegli il mese.',
    reasonMissing: 'Scrivi il motivo.',
    reason: 'Motivo',
    reasonHelp: 'Resta nel registro, accanto alla correzione.',
    paymentDate: 'Data del pagamento',
    paymentOf: (month) => `Pagamento di ${month}`,
    closedMonth: 'In un mese di un conguaglio chiuso conta nel supplementare.',
    confirm: 'Conferma il pagamento',
    date: 'Data',
    notRecorded: (name, month, why) =>
      month === undefined ? `${name}: ${why}` : `${name}, ${month}: ${why}`,
    othersNotSaved: 'Gli altri non sono stati salvati: riprova tra poco.',
    recorded: (n) => (n === 1 ? '1 pagamento registrato.' : `${String(n)} pagamenti registrati.`),
    undoable: 'Si annulla da Cronologia.',
    what: 'Cosa',
    rent: 'Affitto',
    deposit: 'Caparra',
    note: 'Nota',
    addPayment: '+ Aggiungi un pagamento',
    total: (amount) => `${amount} in tutto`,
    row: (n) => `Pagamento ${String(n)}`,
    removeRow: (n) => `Togli il pagamento ${String(n)}`,
    record: (n) => (n === 1 ? 'Registra il pagamento' : `Registra i ${String(n)} pagamenti`),
    title: 'Registra un pagamento',
    about:
      'Un affitto o una caparra che gli estratti conto non mostrano. In un mese di un conguaglio chiuso conta nel supplementare.',
    secondMonth: 'Secondo mese',
    secondHelp: 'Solo se il pagamento copre due mesi.',
    none: 'Nessuno',
    secondAmount: 'Importo del secondo mese',
    secondAmountHelp: (amount) => `In euro. Il resto di ${amount} va al primo mese.`,
    correct: 'Correggi un pagamento',
    correctIntro: (amount, date, onMovement) =>
      `${amount} del ${date}. L’importo non cambia.${onMovement ? ' Chi paga, se Robin l’ha imparato da questo bonifico, resta lo stesso: controlla il prossimo.' : ''}`,
    saveCorrection: 'Salva la correzione',
    sameMonth: 'Scegli un mese diverso dal primo.',
    detach: 'Stacca dal movimento',
    remove: 'Togli il pagamento',
    detachHelp:
      '«Stacca dal movimento» toglie tutti i pagamenti dello stesso bonifico, anche di altri mesi o inquilini: il bonifico torna in Da rivedere. Non si può se paga anche una caparra o altro.',
  },
  en: {
    twice:
      'If the bank transfer comes with a bank statement, confirm it in To review: recording it here too would count it twice.',
    tenant: 'Tenant',
    chooseTenant: 'Choose the tenant',
    month: 'Month',
    chooseMonth: 'Choose the month',
    tenantMissing: 'Choose the tenant.',
    monthMissing: 'Choose the month.',
    reasonMissing: 'Write the reason.',
    reason: 'Reason',
    reasonHelp: 'It stays in the change log, beside the correction.',
    paymentDate: 'Date of the payment',
    paymentOf: (month) => `Payment for ${month}`,
    closedMonth: 'In a month of a closed settlement, it counts in the supplementary settlement.',
    confirm: 'Confirm the payment',
    date: 'Date',
    notRecorded: (name, month, why) =>
      month === undefined ? `${name}: ${why}` : `${name}, ${month}: ${why}`,
    othersNotSaved: 'The others were not saved: try again in a moment.',
    recorded: (n) => (n === 1 ? '1 payment recorded.' : `${String(n)} payments recorded.`),
    undoable: 'It can be undone from History.',
    what: 'What',
    rent: 'Rent',
    deposit: 'Deposit',
    note: 'Note',
    addPayment: '+ Add a payment',
    total: (amount) => `${amount} in total`,
    row: (n) => `Payment ${String(n)}`,
    removeRow: (n) => `Remove payment ${String(n)}`,
    record: (n) => (n === 1 ? 'Record the payment' : `Record the ${String(n)} payments`),
    title: 'Record a payment',
    about:
      'A rent or a deposit that the bank statements do not show. In a month of a closed settlement, it counts in the supplementary settlement.',
    secondMonth: 'Second month',
    secondHelp: 'Only if the payment covers two months.',
    none: 'None',
    secondAmount: 'Amount of the second month',
    secondAmountHelp: (amount) => `In euro. The rest of ${amount} goes to the first month.`,
    correct: 'Correct a payment',
    correctIntro: (amount, date, onMovement) =>
      `${amount} paid on ${date}. The amount does not change.${onMovement ? ' The payer, if Robin learnt it from this bank transfer, stays the same: check the next one.' : ''}`,
    saveCorrection: 'Save the correction',
    sameMonth: 'Choose a month other than the first.',
    detach: 'Detach from the transaction',
    remove: 'Remove the payment',
    detachHelp:
      '«Detach from the transaction» removes all the payments of the same bank transfer, also of other months or tenants: the bank transfer goes back to To review. It cannot be done if it also pays a deposit or something else.',
  },
});
