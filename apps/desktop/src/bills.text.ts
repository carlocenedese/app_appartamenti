import type { CostCategory } from '@bollette/core';
import { texts } from './i18n';
import { list } from './view-util';

type State = 'paid' | 'different' | 'waiting' | 'unchecked' | 'check' | 'excluded';

/** The texts of bills.ts, «Bollette» of an apartment. */
export const TEXT = texts<{
  /** The name of each kind of expense (the icon names stay in bills.ts). */
  categories: Record<CostCategory, string>;
  states: Record<State, string>;
  creditNote: string;
  /** «TARI · avviso 3/3 2026», «Condominio · rata 1/3 2026-27». */
  instalment: (tari: boolean, index: number, count: number, esercizio: string) => string;
  /** «Fornitore · N. 123». */
  numbered: (supplier: string, number: string) => string;
  paidByHand: (date: string) => string;
  /** The days of the debits, and the amount when it differs. */
  debit: (dates: readonly string[], amount?: string) => string;
  dueOn: (date: string) => string;
  items: (n: number) => string;
  summary: string;
  billsOf: (annual: boolean) => string;
  /** `month` already in words. */
  since: (n: number, month: string) => string;
  counted: string;
  countedNote: string;
  waiting: string;
  waitingNote: string;
  /** Choice 20 (R603): a figure and what it means, in the «i» of the tab. */
  figureInfo: (label: string, note: string) => string;
  /** Choice 4 (R603): the name of the «⋯» of the folders. */
  menuName: string;
  crossing: string;
  crossingIn: (amount: string) => string;
  select: (title: string) => string;
  document: (title: string) => string;
  linkPdf: (title: string) => string;
  link: string;
  markPaid: (title: string) => string;
  markHint: (state: string) => string;
  lockedMark: (bill: string, state: string) => string;
  /** R609: the «i» of a TARI notice and its detail; `shareOf` names the button. */
  share: string;
  notInRobin: string;
  shareOf: (title: string) => string;
  notice: string;
  issuedOn: (date: string) => string;
  noticeOf: (number: string, date: string) => string;
  months: string;
  debitLine: (amount: string, date: string, account: string) => string;
  apartment: string;
  inNotice: string;
  debitShare: string;
  /** An apartment and the months of its part, when the parts have different ones. */
  partOf: (apartment: string, months: string) => string;
  /** `fee`: the bank commission inside `amount`, when there is one. */
  owes: (debtor: string, amount: string, creditor: string, fee?: string) => string;
  bills: (n: number) => string;
  noneFiltered: string;
  type: string;
  allTypes: string;
  state: string;
  allStates: string;
  selectHead: string;
  bill: string;
  amount: string;
  debitHead: string;
  /** Plan 88: a closed period a bill just added counts in; then the link to it. */
  lateNote: (label: string) => string;
  lateLink: (label: string) => string;
  loading: string;
  add: string;
  importOther: string;
  openInbox: string;
  missing: string;
  noPeriod: string;
  notComputable: string;
  /** The chip of the period: a lease year or the whole contract, with its months. */
  chip: (annual: boolean, label: string) => string;
  period: string;
  leaseYear: (label: string) => string;
  title: string;
  order: (annual: boolean, choosing: boolean) => string;
  /** No bill: `year` for a lease year, `choosing` when the past ones are chosen in the period. */
  none: (year: boolean, label: string, choosing: boolean) => string;
}>({
  it: {
    categories: {
      elettricita: 'Luce',
      gas: 'Gas',
      acqua: 'Acqua',
      internet: 'Internet',
      altro: 'Altro',
      tari: 'TARI',
      condominio: 'Condominio',
    },
    states: {
      paid: 'Pagata',
      waiting: 'In attesa di pagamento',
      different: 'Importo diverso',
      unchecked: 'Da verificare',
      check: 'Da controllare',
      excluded: 'Fuori conguaglio',
    },
    creditNote: 'Nota di credito',
    instalment: (tari, index, count, esercizio) =>
      `${tari ? 'TARI · avviso' : 'Condominio · rata'} ${String(index)}/${String(count)} ${esercizio}`,
    numbered: (supplier, number) => `${supplier} · N. ${number}`,
    paidByHand: (date) => `Pagata a mano il ${date}`,
    debit: (dates, amount) =>
      amount === undefined
        ? `Addebito ${dates.join(' e ')}`
        : `Addebito ${dates.join(' e ')} di ${amount}`,
    dueOn: (date) => `Scade il ${date}`,
    items: (n) => `${String(n)} ${n === 1 ? 'voce' : 'voci'}`,
    summary: 'Riepilogo',
    billsOf: (annual) => (annual ? "Bollette dell'annualità" : 'Bollette del periodo'),
    since: (n, month) => `${String(n)} ${n === 1 ? 'voce' : 'voci'} da ${month}`,
    counted: 'Contano nel conguaglio',
    countedNote: "le bollette pagate, nell'estratto conto o segnate a mano",
    waiting: 'In attesa di pagamento',
    waitingNote: "fuori dal conguaglio finché non c'è l'addebito",
    figureInfo: (label, note) => `«${label}»: ${note}.`,
    menuName: 'cartelle delle bollette',
    crossing: 'A cavallo con un altro periodo',
    crossingIn: (amount) => `A cavallo: ${amount} in questo periodo`,
    select: (title) => `Seleziona: ${title}`,
    document: (title) => `Documento: ${title}`,
    linkPdf: (title) => `Collega il PDF: ${title}`,
    link: 'Collega il PDF',
    markPaid: (title) => `Segna pagata: ${title}`,
    markHint: (state) => `${state} · Segna pagata`,
    lockedMark: (bill, state) => `${bill}: ${state}`,
    share: 'Come è calcolata la quota',
    notInRobin: 'Non in Robin',
    shareOf: (title) => `Come è calcolata la quota: ${title}`,
    notice: 'Avviso',
    issuedOn: (date) => `emesso il ${date}`,
    noticeOf: (number, date) => `${number} del ${date}`,
    months: 'Mesi assegnati',
    debitLine: (amount, date, account) => `${amount} il ${date}, conto ${account}`,
    apartment: 'Appartamento',
    inNotice: "Nell'avviso",
    debitShare: "Quota dell'addebito",
    partOf: (apartment, months) => `${apartment}, ${months}`,
    owes: (debtor, amount, creditor, fee) =>
      `${debtor} deve ${amount} a ${creditor}${fee === undefined ? '' : ` (di cui ${fee} di commissione)`}.`,
    bills: (n) => `${String(n)} ${n === 1 ? 'bolletta' : 'bollette'}`,
    noneFiltered: 'Nessuna bolletta con questi filtri.',
    type: 'Tipologia',
    allTypes: 'Tipologia: tutte',
    state: 'Stato',
    allStates: 'Stato: tutti',
    selectHead: 'Seleziona',
    bill: 'Bolletta',
    amount: 'Importo',
    debitHead: 'Addebito',
    lateNote: (label) =>
      `Il conguaglio ${label} è chiuso: la bolletta aggiunta conta nel suo conguaglio supplementare. Per riaprirlo: `,
    lateLink: (label) => `Conguaglio ${label}`,
    loading: 'Caricamento dei dati…',
    add: 'Aggiungi bolletta',
    importOther: 'Importa da un’altra cartella',
    openInbox: 'Apri la cartella Da_smistare',
    missing: 'Questo appartamento non è nel gruppo.',
    noPeriod:
      'Nessun periodo di conguaglio in corso: le bollette si vedono quando un contratto copre oggi.',
    notComputable:
      'Il conguaglio di questo periodo non si può calcolare: controlla contratti e inquilini.',
    chip: (annual, label) => `${annual ? 'Annualità' : 'Contratto'} ${label}`,
    period: 'Periodo',
    leaseYear: (label) => `Annualità ${label}`,
    title: 'Bollette',
    order: (annual, choosing) =>
      !annual
        ? 'Ordinate dalla più recente.'
        : choosing
          ? 'Ordinate dalla più recente. Le annualità precedenti si scelgono nel periodo.'
          : 'Ordinate dalla più recente. Le annualità precedenti sono nello Storico.',
    none: (year, label, choosing) =>
      `Nessuna bolletta ${year ? 'nell’annualità' : 'nel periodo'} ${label}. Quelle dei periodi passati ${
        choosing ? 'si scelgono nel periodo' : 'sono nella scheda «Storico»'
      }.`,
  },
  en: {
    categories: {
      elettricita: 'Electricity',
      gas: 'Gas',
      acqua: 'Water',
      internet: 'Internet',
      altro: 'Other',
      tari: 'TARI',
      condominio: 'Building fees',
    },
    states: {
      paid: 'Paid',
      waiting: 'Awaiting payment',
      different: 'Different amount',
      unchecked: 'To verify',
      check: 'To check',
      excluded: 'Outside the settlement',
    },
    creditNote: 'Credit note',
    instalment: (tari, index, count, esercizio) =>
      `${tari ? 'TARI · notice' : 'Building fees · instalment'} ${String(index)}/${String(count)} ${esercizio}`,
    numbered: (supplier, number) => `${supplier} · No. ${number}`,
    paidByHand: (date) => `Paid by hand on ${date}`,
    debit: (dates, amount) =>
      amount === undefined ? `Debited ${list(dates)}` : `Debited ${list(dates)}, ${amount}`,
    dueOn: (date) => `Due on ${date}`,
    items: (n) => `${String(n)} ${n === 1 ? 'item' : 'items'}`,
    summary: 'Summary',
    billsOf: (annual) => (annual ? 'Bills of the lease year' : 'Bills of the period'),
    since: (n, month) => `${String(n)} ${n === 1 ? 'item' : 'items'} since ${month}`,
    counted: 'Count in the settlement',
    countedNote: 'the bills paid, in the bank statement or marked by hand',
    waiting: 'Awaiting payment',
    waitingNote: 'outside the settlement until it is debited',
    figureInfo: (label, note) => `«${label}»: ${note}.`,
    menuName: 'bill folders',
    crossing: 'Spans another period',
    crossingIn: (amount) => `Spans two periods: ${amount} in this one`,
    select: (title) => `Select: ${title}`,
    document: (title) => `Document: ${title}`,
    linkPdf: (title) => `Link the PDF: ${title}`,
    link: 'Link the PDF',
    markPaid: (title) => `Mark as paid: ${title}`,
    markHint: (state) => `${state} · Mark as paid`,
    lockedMark: (bill, state) => `${bill}: ${state}`,
    share: 'How the share is calculated',
    notInRobin: 'Not in Robin',
    shareOf: (title) => `How the share is calculated: ${title}`,
    notice: 'Notice',
    issuedOn: (date) => `issued on ${date}`,
    noticeOf: (number, date) => `${number}, issued on ${date}`,
    months: 'Months assigned',
    debitLine: (amount, date, account) => `${amount} on ${date}, account ${account}`,
    apartment: 'Apartment',
    inNotice: 'On the notice',
    debitShare: 'Share of the debit',
    partOf: (apartment, months) => `${apartment}, ${months}`,
    owes: (debtor, amount, creditor, fee) =>
      `${debtor} owes ${amount} to ${creditor}${fee === undefined ? '' : ` (of which ${fee} bank fee)`}.`,
    bills: (n) => `${String(n)} ${n === 1 ? 'bill' : 'bills'}`,
    noneFiltered: 'No bill with these filters.',
    type: 'Type',
    allTypes: 'Type: all',
    state: 'Status',
    allStates: 'Status: all',
    selectHead: 'Select',
    bill: 'Bill',
    amount: 'Amount',
    debitHead: 'Debit',
    lateNote: (label) =>
      `The settlement ${label} is closed: the bill just added counts in its supplementary settlement. To reopen it: `,
    lateLink: (label) => `Settlement ${label}`,
    loading: 'Loading the data…',
    add: 'Add bill',
    importOther: 'Import from another folder',
    openInbox: 'Open the Da_smistare folder',
    missing: 'This apartment is not in the group.',
    noPeriod: 'No settlement period in progress: the bills show when a contract covers today.',
    notComputable:
      'The settlement of this period cannot be calculated: check the contracts and the tenants.',
    chip: (annual, label) => `${annual ? 'Lease year' : 'Contract'} ${label}`,
    period: 'Period',
    leaseYear: (label) => `Lease year ${label}`,
    title: 'Bills',
    order: (annual, choosing) =>
      !annual
        ? 'Newest first.'
        : choosing
          ? 'Newest first. Earlier lease years are chosen in the period.'
          : 'Newest first. Earlier lease years are in Past periods.',
    none: (year, label, choosing) =>
      `No bill ${year ? 'in the lease year' : 'in the period'} ${label}. Those of past periods ${
        choosing ? 'are chosen in the period' : 'are in the «Past periods» tab'
      }.`,
  },
});
