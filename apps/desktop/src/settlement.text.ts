import { texts } from './i18n';
import { toWhom } from './settlement-data';
import type { TenantState } from './settlement-data';

type Nothing = 'missing' | 'no-period' | 'not-computable';
/** What a tenant has left to mark, as its option says it. */
type Left = 'refund' | 'due' | 'settlement';

/** The texts of settlement.ts, the tab «Conguaglio». */
export const TEXT = texts<{
  states: Record<TenantState, string>;
  failed: string;
  close: string;
  /** The name of a period without its choice in the list. */
  periodOf: (label: string) => string;
  closeTitle: (period: string) => string;
  closeText: string;
  closeWarning: string;
  cancel: string;
  closedNote: string;
  reopen: string;
  reopenTitle: (period: string) => string;
  reopenReason: string;
  reason: string;
  reopenHelp: string;
  /** `closedOn` in figures, absent when not known. */
  reopenText: (closedOn?: string) => string;
  provisional: (pending: number) => string;
  reopened: (on: string, pending: number) => string;
  steps: string;
  done: string;
  toSend: string;
  sentOn: (on: string) => string;
  markSent: string;
  closedOn: (on: string) => string;
  paidInFull: (settled: number, of: number) => string;
  summary: string;
  costs: (annual: boolean) => string;
  found: (items: number) => string;
  forfait: string;
  forfaitNote: string;
  difference: string;
  differenceNote: string;
  toReceive: string;
  nobody: string;
  /** `names` already joined. */
  from: (names: string) => string;
  toReturn: string;
  /** `names` already joined; `all`: every one of them gets it back with the deposit. */
  backTo: (names: string, all: boolean) => string;
  /** After the name of one who gets it back with the deposit, among others who do not. */
  withDeposit: string;
  tenants: string;
  presence: (tenants: number, months: number) => string;
  details: string;
  tenant: string;
  due: string;
  paid: string;
  remaining: string;
  status: string;
  detailsOf: (name: string) => string;
  months: (n: number) => string;
  costsShare: (amount: string) => string;
  forfaitOf: (amount: string) => string;
  seeBills: string;
  total: string;
  notices: (n: number) => string;
  rates: (n: number) => string;
  bills: (n: number) => string;
  byType: string;
  message: string;
  copy: string;
  saveTxt: string;
  settleTitle: (period: string) => string;
  closePanel: string;
  /** An option of «Inquilino»: `paid` and `marked` amounts when there are some. */
  option: (name: string, left: Left, amount: string, paid?: string, marked?: string) => string;
  leftToMark: (amount: string) => string;
  dateFormat: string;
  dateAfterToday: string;
  date: string;
  dateHelp: string;
  markSettled: string;
  amount: string;
  amountZero: string;
  notSaved: string;
  settleNote: (apartment: string) => string;
  loading: string;
  nothing: Record<Nothing, string>;
  period: string;
  ambiguous: (label: string) => string;
  notComputable: (label: string) => string;
  exportExcel: string;
  tab: string;
  info: string;
  settle: string;
  unassigned: (amount: string) => string;
  noTenant: (period: string) => string;
}>({
  it: {
    states: {
      saldato: 'Saldato',
      parziale: 'Parziale',
      'da-pagare': 'Da incassare',
      'versato-in-piu': 'Versato in più',
      'da-restituire': 'Da restituire',
      deposit: 'Si restituisce con la caparra',
    },
    failed: 'Non è stato possibile completare. Riprova tra poco.',
    close: 'Chiudi il conguaglio',
    periodOf: (label) => `conguaglio ${label}`,
    closeTitle: (period) => `Chiudere il conguaglio · ${period}?`,
    closeText:
      'Gli importi di questo conguaglio non cambieranno più. Presenze, contratti, bollette, rate e pagamenti del periodo non si potranno più modificare (la caparra sì); quello che arriva dopo va nel conguaglio supplementare.',
    closeWarning: 'Si annulla con «Riapri il conguaglio».',
    cancel: 'Annulla',
    closedNote: 'Periodo chiuso: per cambiarlo riaprilo con «Riapri il conguaglio».',
    reopen: 'Riapri il conguaglio',
    reopenTitle: (period) => `Riaprire il conguaglio · ${period}?`,
    reopenReason: 'Scrivi il motivo della riapertura.',
    reason: 'Motivo',
    reopenHelp: 'Va nel registro delle modifiche con la data di oggi.',
    reopenText: (closedOn) =>
      `Il calcolo torna provvisorio e i dati del periodo si possono di nuovo cambiare. ${closedOn === undefined ? 'La chiusura' : `La chiusura del ${closedOn}`} resta nello storico, con i segni di invio e di saldo; quando lo chiudi di nuovo, Robin fissa un calcolo nuovo.`,
    provisional: (pending) =>
      `Conguaglio provvisorio: il periodo non è ancora chiuso.${pending === 0 ? '' : pending === 1 ? ' 1 voce in attesa.' : ` ${String(pending)} voci in attesa.`}`,
    reopened: (on, pending) =>
      `Conguaglio riaperto il ${on}: il calcolo è di nuovo provvisorio.${pending === 0 ? '' : pending === 1 ? ' 1 voce in attesa.' : ` ${String(pending)} voci in attesa.`}`,
    steps: 'Stato del conguaglio',
    done: ' (fatto)',
    toSend: 'Da inviare',
    sentOn: (on) => `Inviato il ${on}`,
    markSent: 'Segna inviato',
    closedOn: (on) => `Chiuso il ${on}`,
    paidInFull: (settled, of) => `Saldato: ${String(settled)}/${String(of)}`,
    summary: 'Riepilogo',
    costs: (annual) => (annual ? "Costi dell'annualità" : 'Costi del periodo'),
    found: (items) =>
      `${String(items)} ${items === 1 ? 'voce trovata' : 'voci trovate'} nell'estratto conto`,
    forfait: 'Forfait incassato',
    forfaitNote: 'rate mensili degli inquilini',
    difference: 'Differenza',
    differenceNote: 'costi meno forfait incassato',
    toReceive: 'Da ricevere',
    nobody: 'nessuno',
    from: (names) => `da ${names}`,
    toReturn: 'Da restituire',
    backTo: (names, all) => (all ? `${toWhom(names)}, con la caparra` : toWhom(names)),
    withDeposit: '\u00a0(con\u00a0la\u00a0caparra)',
    tenants: 'Inquilini',
    presence: (tenants, months) =>
      `${String(tenants)} ${tenants === 1 ? 'inquilino' : 'inquilini'} · ${String(months)} ${months === 1 ? 'mese' : 'mesi'} di presenza`,
    details: 'Dettaglio',
    tenant: 'Inquilino',
    due: 'Dovuto',
    paid: 'Versato',
    remaining: 'Residuo',
    status: 'Stato',
    detailsOf: (name) => `Dettaglio di ${name}`,
    months: (n) => `${String(n)} ${n === 1 ? 'mese' : 'mesi'}`,
    costsShare: (amount) => `Quota costi ${amount}`,
    forfaitOf: (amount) => `Forfait incassato ${amount}`,
    seeBills: 'Vedi le bollette',
    total: 'Totale',
    notices: (n) => `${String(n)} ${n === 1 ? 'avviso' : 'avvisi'}`,
    rates: (n) => `${String(n)} ${n === 1 ? 'rata' : 'rate'}`,
    bills: (n) => `${String(n)} ${n === 1 ? 'bolletta' : 'bollette'}`,
    byType: 'Bollette incluse, per tipologia',
    message: 'Messaggio agli inquilini',
    copy: 'Copia il testo',
    saveTxt: 'Salva come .txt',
    settleTitle: (period) => `Segna un saldo · ${period}`,
    closePanel: 'Chiudi',
    option: (name, left, amount, paid, marked) =>
      `${name} · ${left === 'refund' ? 'da restituire' : left === 'due' ? 'da saldare' : 'conguaglio'} ${amount}${paid === undefined ? '' : `, già versati ${paid}`}${marked === undefined ? '' : `, segnati ${marked}`}`,
    leftToMark: (amount) => `Resta da segnare ${amount}`,
    dateFormat: 'Scrivi una data come 24/11/2026.',
    dateAfterToday: 'La data non può essere dopo oggi.',
    date: 'Data',
    dateHelp: 'Va nel registro delle modifiche: si può annullare.',
    markSettled: 'Segna saldato',
    amount: 'Importo *',
    amountZero: 'Scrivi un importo più di zero.',
    notSaved: 'Non è stato possibile salvare. Riprova tra poco.',
    settleNote: (apartment) =>
      `${apartment}. Robin non segna saldato da solo: lo fai tu quando ricevi o restituisci i soldi.`,
    loading: 'Caricamento dei dati…',
    nothing: {
      missing: 'Questo appartamento non è nel gruppo.',
      'no-period':
        'Questo appartamento non ha ancora un periodo di conguaglio: serve un contratto.',
      'not-computable':
        'Il conguaglio di questo periodo non si può calcolare: controlla contratti e inquilini.',
    },
    period: 'Periodo',
    ambiguous: (label) =>
      `Due contratti danno al periodo ${label} date diverse: controlla i contratti.`,
    notComputable: (label) =>
      `Il conguaglio del periodo ${label} non si può calcolare: controlla contratti, inquilini e rate.`,
    exportExcel: 'Esporta Excel',
    tab: 'Conguaglio',
    info: "Nel conguaglio entrano solo le voci trovate nell'estratto conto. «Saldato» lo segni tu.",
    settle: 'Segna un saldo',
    unassigned: (amount) => `${amount} dei mesi senza inquilini restano alla proprietà.`,
    noTenant: (period) => `Nessun inquilino nel periodo ${period}.`,
  },
  en: {
    states: {
      saldato: 'Paid in full',
      parziale: 'Partial',
      'da-pagare': 'To receive',
      'versato-in-piu': 'Overpaid',
      'da-restituire': 'To refund',
      deposit: 'To refund with the deposit',
    },
    failed: 'It could not be completed. Try again in a moment.',
    close: 'Close the settlement',
    periodOf: (label) => `settlement ${label}`,
    closeTitle: (period) => `Close the settlement · ${period}?`,
    closeText:
      'The amounts of this settlement will not change any more. Stays, contracts, bills, instalments and payments of the period can no longer be changed (the deposit can); what comes later goes into the supplementary settlement.',
    closeWarning: 'It can be undone with «Reopen the settlement».',
    cancel: 'Cancel',
    closedNote: 'Closed period: to change it, reopen it with «Reopen the settlement».',
    reopen: 'Reopen the settlement',
    reopenTitle: (period) => `Reopen the settlement · ${period}?`,
    reopenReason: 'Write the reason for reopening.',
    reason: 'Reason',
    reopenHelp: 'It goes into the change log with today’s date.',
    reopenText: (closedOn) =>
      `The calculation becomes provisional again and the data of the period can be changed again. ${closedOn === undefined ? 'The closing' : `The closing of ${closedOn}`} stays in Past periods, with the marks of sending and of payment; when you close it again, Robin fixes a new calculation.`,
    provisional: (pending) =>
      `Provisional settlement: the period is not closed yet.${pending === 0 ? '' : pending === 1 ? ' 1 item waiting.' : ` ${String(pending)} items waiting.`}`,
    reopened: (on, pending) =>
      `Settlement reopened on ${on}: the calculation is provisional again.${pending === 0 ? '' : pending === 1 ? ' 1 item waiting.' : ` ${String(pending)} items waiting.`}`,
    steps: 'Status of the settlement',
    done: ' (done)',
    toSend: 'To send',
    sentOn: (on) => `Sent on ${on}`,
    markSent: 'Mark as sent',
    closedOn: (on) => `Closed on ${on}`,
    paidInFull: (settled, of) => `Paid in full: ${String(settled)}/${String(of)}`,
    summary: 'Summary',
    costs: (annual) => (annual ? 'Costs of the lease year' : 'Costs of the period'),
    found: (items) =>
      `${String(items)} ${items === 1 ? 'item' : 'items'} found in the bank statement`,
    forfait: 'Flat-rate contribution received',
    forfaitNote: 'monthly payments of the tenants',
    difference: 'Difference',
    differenceNote: 'costs minus flat-rate contribution received',
    toReceive: 'To receive',
    nobody: 'nobody',
    from: (names) => `from ${names}`,
    toReturn: 'To refund',
    backTo: (names, all) => (all ? `to ${names}, with the deposit` : `to ${names}`),
    withDeposit: '\u00a0(with\u00a0the\u00a0deposit)',
    tenants: 'Tenants',
    presence: (tenants, months) =>
      `${String(tenants)} ${tenants === 1 ? 'tenant' : 'tenants'} · ${String(months)} ${months === 1 ? 'month' : 'months'} of stay`,
    details: 'Details',
    tenant: 'Tenant',
    due: 'Due',
    paid: 'Paid',
    remaining: 'Remaining',
    status: 'Status',
    detailsOf: (name) => `Details of ${name}`,
    months: (n) => `${String(n)} ${n === 1 ? 'month' : 'months'}`,
    costsShare: (amount) => `Share of costs ${amount}`,
    forfaitOf: (amount) => `Flat-rate contribution received ${amount}`,
    seeBills: 'See the bills',
    total: 'Total',
    notices: (n) => `${String(n)} ${n === 1 ? 'notice' : 'notices'}`,
    rates: (n) => `${String(n)} ${n === 1 ? 'instalment' : 'instalments'}`,
    bills: (n) => `${String(n)} ${n === 1 ? 'bill' : 'bills'}`,
    byType: 'Bills included, by type',
    message: 'Message to the tenants',
    copy: 'Copy the text',
    saveTxt: 'Save as .txt',
    settleTitle: (period) => `Record a balance payment · ${period}`,
    closePanel: 'Close',
    option: (name, left, amount, paid, marked) =>
      `${name} · ${left === 'refund' ? 'to refund' : left === 'due' ? 'to pay in full' : 'settlement'} ${amount}${paid === undefined ? '' : `, ${paid} already paid`}${marked === undefined ? '' : `, ${marked} recorded`}`,
    leftToMark: (amount) => `Left to record ${amount}`,
    dateFormat: 'Write a date, such as 24/11/2026.',
    dateAfterToday: 'The date cannot be after today.',
    date: 'Date',
    dateHelp: 'It goes into the change log: it can be undone.',
    markSettled: 'Mark as paid in full',
    amount: 'Amount *',
    amountZero: 'Write an amount greater than zero.',
    notSaved: 'The change could not be saved. Try again in a moment.',
    settleNote: (apartment) =>
      `${apartment}. Robin does not mark «Paid in full» by itself: you do it when you receive or refund the money.`,
    loading: 'Loading the data…',
    nothing: {
      missing: 'This apartment is not in the group.',
      'no-period': 'This apartment has no settlement period yet: it needs a contract.',
      'not-computable':
        'The settlement of this period cannot be calculated: check the contracts and the tenants.',
    },
    period: 'Period',
    ambiguous: (label) =>
      `Two contracts give the period ${label} different dates: check the contracts.`,
    notComputable: (label) =>
      `The settlement of the period ${label} cannot be calculated: check the contracts, the tenants and the instalments.`,
    exportExcel: 'Export Excel',
    tab: 'Settlement',
    info: 'Only the items found in the bank statement go into the settlement. You mark «Paid in full» yourself.',
    settle: 'Record a balance payment',
    unassigned: (amount) => `${amount} of the months without tenants stays with the owners.`,
    noTenant: (period) => `No tenant in the period ${period}.`,
  },
});
