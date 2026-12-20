import { texts } from './i18n';

/** The texts of payment-panel.ts: recording and correcting a rent payment. */
export const TEXT = texts<{
  tenant: string;
  chooseTenantOption: string;
  month: string;
  chooseMonthOption: string;
  chooseTenant: string;
  chooseMonth: string;
  writeReason: string;
  reason: string;
  reasonHelp: string;
  date: string;
  paymentOf: (month: string) => string;
  twiceWarning: string;
  closedSettlement: string;
  confirm: string;
  what: string;
  rent: string;
  deposit: string;
  note: string;
  record: string;
  about: string;
  submit: string;
  secondMonth: string;
  secondMonthHelp: string;
  none: string;
  secondAmount: string;
  secondAmountHelp: (amount: string) => string;
  correct: string;
  correctIntro: (amount: string, date: string, onMovement: boolean) => string;
  saveCorrection: string;
  otherMonth: string;
  detach: string;
  remove: string;
  detachHelp: string;
}>({
  it: {
    tenant: 'Inquilino',
    chooseTenantOption: 'Scegli l’inquilino',
    month: 'Mese',
    chooseMonthOption: 'Scegli il mese',
    chooseTenant: 'Scegli l’inquilino.',
    chooseMonth: 'Scegli il mese.',
    writeReason: 'Scrivi il motivo.',
    reason: 'Motivo',
    reasonHelp: 'Resta nel registro, accanto alla correzione.',
    date: 'Data del pagamento',
    paymentOf: (month) => `Pagamento di ${month}`,
    twiceWarning:
      'Se il bonifico arriva con un estratto, confermalo in Da rivedere: registrarlo anche qui lo conterebbe due volte.',
    closedSettlement: 'In un mese di un conguaglio chiuso conta nel supplementare.',
    confirm: 'Conferma il pagamento',
    what: 'Cosa',
    rent: 'Affitto',
    deposit: 'Caparra',
    note: 'Nota',
    record: 'Registra un pagamento',
    about:
      'Un affitto o una caparra che gli estratti conto non mostrano. In un mese di un conguaglio chiuso conta nel supplementare.',
    submit: 'Registra il pagamento',
    secondMonth: 'Secondo mese',
    secondMonthHelp: 'Solo se il pagamento copre due mesi.',
    none: 'Nessuno',
    secondAmount: 'Importo del secondo mese',
    secondAmountHelp: (amount) => `In euro. Il resto di ${amount} va al primo mese.`,
    correct: 'Correggi un pagamento',
    correctIntro: (amount, date, onMovement) =>
      `${amount} del ${date}. L’importo non cambia.${onMovement ? ' Chi paga, se Robin l’ha imparato da questo bonifico, resta lo stesso: controlla il prossimo.' : ''}`,
    saveCorrection: 'Salva la correzione',
    otherMonth: 'Scegli un mese diverso dal primo.',
    detach: 'Stacca dal movimento',
    remove: 'Togli il pagamento',
    detachHelp:
      '«Stacca dal movimento» toglie tutti i pagamenti dello stesso bonifico, anche di altri mesi o inquilini: il bonifico torna in Da rivedere. Non si può se paga anche una caparra o altro.',
  },
  en: {
    tenant: 'Tenant',
    chooseTenantOption: 'Choose the tenant',
    month: 'Month',
    chooseMonthOption: 'Choose the month',
    chooseTenant: 'Choose the tenant.',
    chooseMonth: 'Choose the month.',
    writeReason: 'Write the reason.',
    reason: 'Reason',
    reasonHelp: 'It stays in the change log, beside the correction.',
    date: 'Payment date',
    paymentOf: (month) => `Payment for ${month}`,
    twiceWarning:
      'If the bank transfer comes with a bank statement, confirm it in To review: recording it here too would count it twice.',
    closedSettlement:
      'In a month of a closed settlement it counts in the supplementary settlement.',
    confirm: 'Confirm the payment',
    what: 'What',
    rent: 'Rent',
    deposit: 'Deposit',
    note: 'Note',
    record: 'Record a payment',
    about:
      'A rent or a deposit that the bank statements do not show. In a month of a closed settlement it counts in the supplementary settlement.',
    submit: 'Record the payment',
    secondMonth: 'Second month',
    secondMonthHelp: 'Only if the payment covers two months.',
    none: 'None',
    secondAmount: 'Amount of the second month',
    secondAmountHelp: (amount) => `In euros. The rest of ${amount} goes to the first month.`,
    correct: 'Correct a payment',
    correctIntro: (amount, date, onMovement) =>
      `${amount} of ${date}. The amount does not change.${onMovement ? ' If Robin learnt who pays from this bank transfer, that stays the same: check the next one.' : ''}`,
    saveCorrection: 'Save the correction',
    otherMonth: 'Choose a month other than the first.',
    detach: 'Detach from the transaction',
    remove: 'Remove the payment',
    detachHelp:
      '«Detach from the transaction» removes every payment of the same bank transfer, also of other months or tenants: the bank transfer goes back to To review. It is not possible if it also pays a deposit or something else.',
  },
});
