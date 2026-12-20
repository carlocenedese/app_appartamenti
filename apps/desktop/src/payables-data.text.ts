import { formatEuro } from '@bollette/core';
import type { Cents } from '@bollette/core';
import { texts } from './i18n';
import { owing } from './taxes-data';
import type { Names } from './taxes-data';

/** The state of an IMU rate in the preview of a save (#56), as the core gives it. */
type RateStatus = 'attesa' | 'importo-mancante' | 'pagata' | 'da-riconciliare';
type RateSide = { expected?: Cents; status: RateStatus };

const RATE_WORDS = {
  attesa: 'in attesa',
  'importo-mancante': 'senza importo atteso',
  pagata: 'pagata',
  'da-riconciliare': 'da riconciliare',
} as const;
const RATE_WORDS_EN: Record<RateStatus, string> = {
  attesa: 'awaiting',
  'importo-mancante': 'without an expected amount',
  pagata: 'paid',
  'da-riconciliare': 'to reconcile',
};

/** Who owes whom for a pair, in English (`second` owes `first` when positive). */
const owingEn = (names: Names, first: string, second: string, signed: Cents): string => {
  const [a, b] = [names.get(first) ?? first, names.get(second) ?? second];
  return signed === 0
    ? `nothing owed between ${a} and ${b}`
    : signed > 0
      ? `${b} owes ${formatEuro(signed)} to ${a}`
      : `${a} owes ${formatEuro(-signed as Cents)} to ${b}`;
};

/** The texts of payables-data.ts: the answers of the writes of «Scadenze e pagamenti». */
export const TEXT = texts<{
  again: string;
  stale: string;
  refusals: Record<
    | 'inconsistent-store'
    | 'unknown-apartment'
    | 'bad-amount'
    | 'bad-year'
    | 'already-repeated'
    | 'already-paid',
    string
  >;
  exists: string;
  added: string;
  unchanged: string;
  saved: string;
  amountSaved: string;
  markedPaid: string;
  repeated: string;
  /** #56: a rate with its F24 that a save moves, in one sentence. */
  rateMoves: (rate: {
    rateIndex: number;
    year: string;
    paid: Cents;
    before: RateSide;
    after: RateSide;
  }) => string;
  /** #56: a pair of «Saldo tra conti» that a save moves. */
  balanceMoves: (
    names: Names,
    first: string,
    second: string,
    before: Cents,
    after: Cents,
  ) => string;
  /** `undoable`: Cronologia can undo it (#56, D5). */
  imuSaved: (year: string, apartment: string, undoable: boolean) => string;
  imuUnchanged: string;
  badRates: string;
  mixedTaxpayers: string;
  hasDependents: string;
  f24Assigned: string;
  f24Already: string;
  rateAlreadyPaid: string;
  used: string;
  ruleConflictDates: string;
}>({
  it: {
    again: 'Non è stato possibile salvare. Riprova tra poco.',
    stale: 'I dati sono cambiati: riapri «Scadenze e pagamenti» e riprova.',
    refusals: {
      'inconsistent-store': 'La cartella va controllata: per ora non si può scrivere.',
      'unknown-apartment': 'Questo appartamento non è più nel gruppo: scegline un altro.',
      'bad-amount': 'L’importo deve essere maggiore di zero.',
      'bad-year': 'L’anno non è valido.',
      'already-repeated': 'La voce dell’anno dopo c’è già.',
      'already-paid': 'Questa voce è già segnata pagata.',
    },
    exists: 'Questa voce c’è già.',
    added: 'Voce aggiunta.',
    unchanged: 'Niente da salvare: la voce è già così.',
    saved: 'Voce salvata.',
    amountSaved: 'Importo salvato.',
    markedPaid: 'Voce segnata pagata. Si annulla da Cronologia.',
    repeated: 'Voce ripetuta: la nuova è nell’elenco.',
    rateMoves: (r) => {
      const [b, a] = [r.before, r.after];
      const expected = (e: Cents | undefined) =>
        e === undefined ? 'senza importo' : formatEuro(e);
      const moved =
        b.expected === a.expected
          ? []
          : [`l’atteso passa da ${expected(b.expected)} a ${expected(a.expected)}`];
      const state =
        b.status === a.status
          ? `la rata resta «${RATE_WORDS[a.status]}»`
          : `la rata diventa «${RATE_WORDS[a.status]}» (prima «${RATE_WORDS[b.status]}»)`;
      return `La rata ${String(r.rateIndex)} del ${r.year} ha già il suo F24 (${formatEuro(r.paid)}): ${[...moved, state].join(' e ')}.`;
    },
    balanceMoves: (names, first, second, before, after) =>
      `Saldo tra conti: ${owing(names, first, second, after)} (prima ${owing(names, first, second, before)}).`,
    imuSaved: (year, apartment, undoable) =>
      `IMU del ${year} salvata per ${apartment}.${undoable ? ' Si annulla da Cronologia.' : ''}`,
    imuUnchanged: 'Niente da salvare: l’IMU è già così.',
    badRates: 'Gli importi devono essere maggiori di zero.',
    mixedTaxpayers:
      'Un F24 è di un solo contribuente: scegli un appartamento dello stesso locatore o un F24 a parte.',
    hasDependents:
      'Una rata di quest’anno ha già il suo F24: si cambiano importi e scadenze, non il numero di rate né con chi è pagata.',
    f24Assigned: 'F24 assegnato alla rata. Si annulla da Cronologia.',
    f24Already: 'Questo F24 è già assegnato a questa rata.',
    rateAlreadyPaid: 'Questa rata ha già il suo F24: riapri «Scadenze e pagamenti».',
    used: 'Questo movimento paga già un’altra voce.',
    ruleConflictDates:
      'Per questo conto è già ricordato un altro gruppo da una data uguale o successiva: togli la spunta «Ricorda» e assegna solo questo F24.',
  },
  en: {
    again: 'The change could not be saved. Try again in a moment.',
    stale: 'The data have changed: reopen «Due dates and payments» and try again.',
    refusals: {
      'inconsistent-store': 'The folder needs checking: nothing can be written for now.',
      'unknown-apartment': 'This apartment is no longer in the group: choose another one.',
      'bad-amount': 'The amount must be greater than zero.',
      'bad-year': 'The year is not valid.',
      'already-repeated': 'The item for the following year is already there.',
      'already-paid': 'This item is already marked as paid.',
    },
    exists: 'This item is already there.',
    added: 'Item added.',
    unchanged: 'Nothing to save: the item is already like this.',
    saved: 'Item saved.',
    amountSaved: 'Amount saved.',
    markedPaid: 'Item marked as paid. It can be undone from History.',
    repeated: 'Item repeated: the new one is in the list.',
    rateMoves: (r) => {
      const [b, a] = [r.before, r.after];
      const expected = (e: Cents | undefined) => (e === undefined ? 'no amount' : formatEuro(e));
      const moved =
        b.expected === a.expected
          ? []
          : [`the expected amount goes from ${expected(b.expected)} to ${expected(a.expected)}`];
      const state =
        b.status === a.status
          ? `the instalment stays «${RATE_WORDS_EN[a.status]}»`
          : `the instalment becomes «${RATE_WORDS_EN[a.status]}» (before «${RATE_WORDS_EN[b.status]}»)`;
      return `Instalment ${String(r.rateIndex)} of ${r.year} already has its F24 (${formatEuro(r.paid)}): ${[...moved, state].join(' and ')}.`;
    },
    balanceMoves: (names, first, second, before, after) =>
      `Balance between accounts: ${owingEn(names, first, second, after)} (before: ${owingEn(names, first, second, before)}).`,
    imuSaved: (year, apartment, undoable) =>
      `IMU for ${year} saved for ${apartment}.${undoable ? ' It can be undone from History.' : ''}`,
    imuUnchanged: 'Nothing to save: the IMU is already like this.',
    badRates: 'The amounts must be greater than zero.',
    mixedTaxpayers:
      'An F24 belongs to one taxpayer only: choose an apartment of the same landlord, or a separate F24.',
    hasDependents:
      'An instalment of this year already has its F24: amounts and due dates can change, not the number of instalments or the apartments that share the F24.',
    f24Assigned: 'F24 assigned to the instalment. It can be undone from History.',
    f24Already: 'This F24 is already assigned to this instalment.',
    rateAlreadyPaid: 'This instalment already has its F24: reopen «Due dates and payments».',
    used: 'This transaction already pays another item.',
    ruleConflictDates:
      'Another group is already remembered for this account from the same date or a later one: untick «Remember» and assign only this F24.',
  },
});
