/**
 * The balance between accounts (plan 3c, task 9; section 24, R131): for each pair of apartments,
 * who owes whom and the items behind it. An item says that `forApartmentId` owes `amount` to
 * `payerApartmentId`:
 *
 * - `rata` / `bolletta` / `commissione`: a live confirmed match (never `assumed`) of a live
 *   instalment or bill of Y on a live movement of an account of X (the apartment of the account,
 *   else that of the movement; never `paidFromApartmentId`), with its share `m.amount`; the
 *   commission follows it (R7, question 10);
 * - `uscita` / `f24`: a class that passes `inBalance` on a movement of an account of X with an
 *   `apartmentId` Y ≠ X, for `-tx.amount` (a refund lowers the debt); an F24 of X itself is
 *   listed in `toSplit`, with no amount (decision 9, question 5), and with the reason of its IMU
 *   rate when it has one; with no rate it is listed only while it may still pay the IMU of
 *   others (R540, D4 B): X has IMU in the year of the F24 in a group with another live
 *   apartment, and the F24 is on no tax payment and pays no payable. Otherwise it is X's own;
 * - `imu`: an F24 of X assigned to a `pagata` IMU rate of a group with X (plan 3d, task 4):
 *   the share (`imuShares`) of each other apartment Y of the group, and no `toSplit`;
 * - `giroconto`: a live «saldo» transfer from an account of F to one of T, for `-amount` owed by F
 *   to T, dated on the record (the first leg), never computed again from the legs.
 *
 * Items with no statement and no debit («da verificare», B1) are listed in `unverified`, never
 * in the net (question 11); the income of the tenants never counts. Nothing depends on the input order.
 */
import { imuRateKey, imuRates, imuShares } from './imu';
import type { ImuRate } from './imu';
import type { MatchItemRef, MatchItemType } from './match';
import { writesBlocked } from './journal';
import { planMatch } from './match-store';
import {
  AccountSchema,
  BankTransactionSchema,
  BillMatchSchema,
  BillSchema,
  ImuYearSchema,
  InstalmentSchema,
  MovementClassSchema,
  PayableSchema,
  TaxPaymentSchema,
  TransferSchema,
} from './model';
import type {
  Account,
  BankTransaction,
  Bill,
  BillMatch,
  ImuYear,
  Instalment,
  MovementClass,
  Payable,
  TaxPayment,
  Transfer,
} from './model';
import { cents } from './money';
import type { Cents } from './money';
import type { ISODate } from './period';
import { loadAll } from './store/load';
import type { Store } from './store/store';
import { compareText } from './text';
import { loadSettings } from './settings-store';

export interface BalanceItem {
  date: ISODate;
  kind: 'rata' | 'bolletta' | 'commissione' | 'uscita' | 'f24' | 'giroconto' | 'imu';
  payerApartmentId: string;
  forApartmentId: string;
  /** Positive: what `forApartmentId` owes to `payerApartmentId`. */
  amount: Cents;
  /** The instalment, the bill, the movement or the transfer. */
  refId: string;
}

export interface BalancePair {
  creditorApartmentId: string;
  debtorApartmentId: string;
  /** Never negative; at 0 the creditor is the first by `compareText`. */
  amount: Cents;
  items: BalanceItem[];
}

export interface BalanceInput {
  accounts: Account[];
  bills: Bill[];
  instalments: Instalment[];
  matches: BillMatch[];
  /** The items to verify of the matching (B1). */
  unverified: MatchItemRef[];
  transactions: BankTransaction[];
  classes: MovementClass[];
  transfers: Transfer[];
  imuYears: ImuYear[];
  /** The other voci of a mixed F24 (plan 17, R307); absent: none. */
  taxPayments?: TaxPayment[];
  /** The payables: an F24 that paid one is no longer open to an IMU rate (R540); absent: none. */
  payables?: Pick<Payable, 'paid' | 'deleted'>[];
  /** The IMU tolerance of the workspace settings (I9); the default when absent. */
  imuToleranceBp?: number;
}

export type ImuSplitReason = 'imu-da-ripartire' | 'imu-importo-mancante' | 'imu-da-riconciliare';

export interface ToSplit {
  transactionId: string;
  apartmentId: string;
  date: ISODate;
  /** An F24 assigned to an IMU rate: the rate and why it is not split yet. */
  imu?: { f24Group: string; year: string; rateIndex: number; reason: ImuSplitReason };
}

export interface AccountBalances {
  pairs: BalancePair[];
  toSplit: ToSplit[];
  unverified: {
    itemType: MatchItemType;
    itemId: string;
    payerApartmentId: string;
    forApartmentId: string;
  }[];
  /**
   * The part of a mixed F24 that is no IMU (plan 17, R307) without the apartments it is of
   * (`TaxPayment.shares`, typed by user1): left out of the balance, to be checked.
   */
  mixedF24: { transactionId: string; apartmentId: string; amount: Cents }[];
}

/**
 * The one rule on which classes count (user1, 15 November 2026): every live class that is no
 * exclusion, the automatic ones (from a confirmed rule) too. «Only by hand» would add
 * `&& c.ruleId === undefined` here and nowhere else.
 */
export const inBalance = (c: MovementClass): boolean => c.deleted !== true && c.kind !== 'escluso';

const live = <T extends { deleted?: boolean }>(records: T[]): T[] =>
  records.filter((r) => r.deleted !== true);

export function accountBalances(input: BalanceInput): AccountBalances {
  // Deleted accounts too: the money did move.
  const apartmentOfAccount = new Map(input.accounts.map((a) => [a.id, a.apartmentId]));
  const instalments = new Map(live(input.instalments).map((i) => [i.id, i]));
  const bills = new Map(live(input.bills).map((b) => [b.id, b]));
  const transactions = new Map(live(input.transactions).map((t) => [t.id, t]));
  /** Who paid a movement: the apartment of its account, else its own (I4 of the final review). */
  const payerOf = (tx: BankTransaction): string =>
    (tx.accountId === undefined ? undefined : apartmentOfAccount.get(tx.accountId)) ??
    tx.apartmentId;
  const items: BalanceItem[] = [];
  const toSplit: ToSplit[] = [];
  const rates = new Map<string, ImuRate>(
    imuRates({
      years: input.imuYears,
      classes: input.classes,
      transactions: input.transactions,
      ...(input.taxPayments === undefined ? {} : { taxPayments: input.taxPayments }),
      ...(input.imuToleranceBp === undefined ? {} : { toleranceBp: input.imuToleranceBp }),
    }).map((r) => [imuRateKey(r), r]),
  );
  const otherVoci = new Map(
    live(input.taxPayments ?? []).map((p) => [
      p.transactionId,
      p.parts.reduce((sum, part) => sum + part.amount, 0),
    ]),
  );
  const sharesOf = new Map(live(input.taxPayments ?? []).map((p) => [p.transactionId, p.shares]));
  const mixedF24: AccountBalances['mixedF24'] = [];
  const paysPayable = new Set(
    live(input.payables ?? []).flatMap((p) => (p.paid?.transactionId ?? []) as string[]),
  );
  /** An F24 of X with no rate may still pay the IMU of a group of X with others (R540, D4 B). */
  const mayPayGroup = (tx: BankTransaction, payer: string): boolean => {
    if (otherVoci.has(tx.id) || paysPayable.has(tx.id)) return false;
    const year = tx.date.slice(0, 4);
    const mine = live(input.imuYears).find((y) => y.apartmentId === payer && y.year === year);
    return (
      mine !== undefined &&
      live(input.imuYears).some(
        (y) => y.year === year && y.f24Group === mine.f24Group && y.apartmentId !== payer,
      )
    );
  };
  /** A rate gone (its year undone) has no expected either. */
  const reasonOf = (rate: ImuRate | undefined): ImuSplitReason =>
    rate?.status === 'pagata'
      ? 'imu-da-ripartire'
      : rate?.status === 'da-riconciliare'
        ? 'imu-da-riconciliare'
        : 'imu-importo-mancante';

  // By match id first: two parts of one instalment on the same day then follow their movement.
  for (const m of live(input.matches).sort((a, b) => compareText(a.id, b.id))) {
    if (!m.confirmed || m.by === 'assumed') continue;
    const item = m.itemType === 'instalment' ? instalments.get(m.itemId) : bills.get(m.itemId);
    const tx = transactions.get(m.transactionId);
    if (item === undefined || tx === undefined) continue;
    const payer = payerOf(tx);
    if (payer === item.apartmentId) continue;
    items.push({
      date: m.transactionDate,
      kind: m.part === 'commission' ? 'commissione' : m.itemType === 'bill' ? 'bolletta' : 'rata',
      payerApartmentId: payer,
      forApartmentId: item.apartmentId,
      amount: m.amount,
      refId: item.id,
    });
  }

  for (const c of input.classes.filter(inBalance)) {
    const tx = transactions.get(c.transactionId);
    if (tx === undefined || c.apartmentId === undefined) continue;
    const payer = payerOf(tx);
    if (c.apartmentId === payer) {
      if (c.f24 !== true) continue;
      const rate = c.imu === undefined ? undefined : rates.get(imuRateKey(c.imu));
      // Only the F24 the rate counts (a second one on it is to reconcile, question 9), and not
      // while the payer is outside the group (`assignImuF24` refuses both).
      const own = rate !== undefined && rate.transactionId === tx.id;
      // Only the IMU part of a mixed F24 is shared by the rate (R307); the rest is of the
      // apartments typed by user1, and stays out until they are.
      const other = c.imu === undefined ? 0 : (otherVoci.get(tx.id) ?? 0);
      const shares =
        own && rate.apartmentIds.includes(payer)
          ? imuShares(rate, input.imuYears, cents(tx.amount + other))
          : undefined;
      const typed = other > 0 ? sharesOf.get(tx.id) : undefined;
      for (const share of (typed ?? []).filter((s) => s.apartmentId !== payer)) {
        items.push({
          date: tx.date,
          kind: 'f24',
          payerApartmentId: payer,
          forApartmentId: share.apartmentId,
          amount: share.amount,
          refId: tx.id,
        });
      }
      if (other > 0 && typed === undefined) {
        mixedF24.push({ transactionId: tx.id, apartmentId: payer, amount: cents(other) });
      }
      if (shares !== undefined) {
        for (const share of shares.filter((s) => s.apartmentId !== payer)) {
          items.push({
            date: tx.date,
            kind: 'imu',
            payerApartmentId: payer,
            forApartmentId: share.apartmentId,
            amount: share.amount,
            refId: tx.id,
          });
        }
        continue;
      }
      if (c.imu === undefined && !mayPayGroup(tx, payer)) continue;
      const reason: ImuSplitReason =
        rate !== undefined && !own ? 'imu-da-riconciliare' : reasonOf(rate);
      const imu = c.imu === undefined ? {} : { imu: { ...c.imu, reason } };
      toSplit.push({ transactionId: tx.id, apartmentId: payer, date: tx.date, ...imu });
      continue;
    }
    items.push({
      date: tx.date,
      kind: c.f24 === true ? 'f24' : 'uscita',
      payerApartmentId: payer,
      forApartmentId: c.apartmentId,
      amount: cents(-tx.amount),
      refId: tx.id,
    });
  }

  for (const t of live(input.transfers)) {
    const from = apartmentOfAccount.get(t.fromAccountId);
    const to = apartmentOfAccount.get(t.toAccountId);
    if (t.purpose !== 'saldo' || from === undefined || to === undefined || from === to) continue;
    items.push({
      date: t.date,
      kind: 'giroconto',
      payerApartmentId: to,
      forApartmentId: from,
      amount: cents(-t.amount),
      refId: t.id,
    });
  }

  items.sort(
    (a, b) =>
      compareText(a.date, b.date) ||
      compareText(a.kind, b.kind) ||
      compareText(a.refId, b.refId) ||
      compareText(a.payerApartmentId, b.payerApartmentId),
  );
  const byPair = new Map<string, { first: string; second: string; items: BalanceItem[] }>();
  for (const item of items) {
    const [first, second] = [item.payerApartmentId, item.forApartmentId].sort(compareText) as [
      string,
      string,
    ];
    const key = `${first}\u0000${second}`;
    const pair = byPair.get(key) ?? { first, second, items: [] };
    pair.items.push(item);
    byPair.set(key, pair);
  }
  const pairs = [...byPair.values()]
    .map(({ first, second, items: pairItems }): BalancePair => {
      // What `second` owes to `first`.
      const owed = pairItems.reduce(
        (sum, i) => sum + (i.payerApartmentId === first ? i.amount : -i.amount),
        0,
      );
      return owed >= 0
        ? {
            creditorApartmentId: first,
            debtorApartmentId: second,
            amount: cents(owed),
            items: pairItems,
          }
        : {
            creditorApartmentId: second,
            debtorApartmentId: first,
            amount: cents(-owed),
            items: pairItems,
          };
    })
    .sort(
      (a, b) =>
        compareText(a.creditorApartmentId, b.creditorApartmentId) ||
        compareText(a.debtorApartmentId, b.debtorApartmentId),
    );

  const unverified = input.unverified
    .flatMap(({ itemType, itemId }) => {
      const item = itemType === 'instalment' ? instalments.get(itemId) : undefined;
      const payer = item?.paidFromApartmentId;
      return item === undefined || payer === undefined || payer === item.apartmentId
        ? []
        : [{ itemType, itemId, payerApartmentId: payer, forApartmentId: item.apartmentId }];
    })
    .sort((a, b) => compareText(a.itemType, b.itemType) || compareText(a.itemId, b.itemId));

  toSplit.sort(
    (a, b) => compareText(a.date, b.date) || compareText(a.transactionId, b.transactionId),
  );
  return { pairs, toSplit, unverified, mixedF24 };
}

/**
 * #47 (R535): the last «pareggio» of a pair (D3 = A): the last day on which the running balance,
 * summed from the oldest item, is back to exactly 0, read at the end of that day (items of one
 * day are in no meaningful order). `carried` is what the items up to that day leave: 0 with this
 * rule, kept for the shape agreed. `undefined`: none, every item is listed.
 */
export function lastEven(pair: BalancePair): { on: ISODate; carried: Cents } | undefined {
  let sum = 0;
  let on: ISODate | undefined;
  pair.items.forEach((item, n) => {
    sum += item.payerApartmentId === pair.creditorApartmentId ? item.amount : -item.amount;
    if (sum === 0 && pair.items[n + 1]?.date !== item.date) on = item.date;
  });
  return on === undefined ? undefined : { on, carried: cents(0) };
}

/** One thing «Saldo tra conti» leaves out until a person settles it (R-G18), with its kind. */
export type WaitingItem =
  | ({ kind: 'to-split' } & ToSplit)
  | ({ kind: 'unverified' } & AccountBalances['unverified'][number])
  | ({ kind: 'mixed-f24' } & AccountBalances['mixedF24'][number]);

/**
 * What a person is waiting for, in one list (R-G18): the F24s to split, the instalments to verify
 * and the mixed F24s, in this order and each in the order of `accountBalances`.
 */
export function waitingItems(
  balances: Pick<AccountBalances, 'toSplit' | 'unverified' | 'mixedF24'>,
): WaitingItem[] {
  return [
    ...balances.toSplit.map((t) => ({ kind: 'to-split' as const, ...t })),
    ...balances.unverified.map((u) => ({ kind: 'unverified' as const, ...u })),
    ...balances.mixedF24.map((m) => ({ kind: 'mixed-f24' as const, ...m })),
  ];
}

export type LoadAccountBalancesResult =
  ({ status: 'computed' } & AccountBalances) | { status: 'refused'; reason: 'inconsistent-store' };

/**
 * The balance on the records of the store, with the items to verify of the matching computed
 * as `runMatch` with `dryRun` would (`planMatch`, the same calculation). Writes nothing. Refused
 * while `checkConsistency` reports a problem: a write left half done could count a movement twice.
 */
export async function loadAccountBalances(store: Store): Promise<LoadAccountBalancesResult> {
  if (await writesBlocked(store)) {
    return { status: 'refused', reason: 'inconsistent-store' };
  }
  return { status: 'computed', ...accountBalances(await loadBalanceInput(store)) };
}

/** The records `accountBalances` reads (deleted ones included, as the balance does). Read only. */
export async function loadBalanceInput(store: Store): Promise<BalanceInput> {
  const all = { includeDeleted: true };
  return {
    accounts: (await loadAll(store, 'account', AccountSchema, all)).records,
    bills: (await loadAll(store, 'bill', BillSchema, all)).records,
    instalments: (await loadAll(store, 'instalment', InstalmentSchema, all)).records,
    matches: (await loadAll(store, 'match', BillMatchSchema, all)).records,
    unverified: (await planMatch(store)).run.unverified,
    transactions: (await loadAll(store, 'transaction', BankTransactionSchema, all)).records,
    classes: (await loadAll(store, 'movementClass', MovementClassSchema, all)).records,
    transfers: (await loadAll(store, 'transfer', TransferSchema, all)).records,
    imuYears: (await loadAll(store, 'imuYear', ImuYearSchema, all)).records,
    taxPayments: (await loadAll(store, 'taxPayment', TaxPaymentSchema)).records,
    payables: (await loadAll(store, 'payable', PayableSchema)).records,
    imuToleranceBp: (await loadSettings(store)).imuToleranceBp.value,
  };
}

/** What `second` owes `first` (ids by compareText); negative when `first` owes. */
export interface PairChange {
  first: string;
  second: string;
  before: Cents;
  after: Cents;
}

/** #63: the pairs whose signed amount differs between two balances (absent: 0), sorted. */
export function balanceChanges(before: AccountBalances, after: AccountBalances): PairChange[] {
  const signed = (b: AccountBalances) =>
    new Map(
      b.pairs.map((p) => {
        const [first, second] = [p.creditorApartmentId, p.debtorApartmentId].sort(compareText) as [
          string,
          string,
        ];
        return [
          `${first}\u0000${second}`,
          { first, second, amount: p.creditorApartmentId === first ? p.amount : -p.amount },
        ] as const;
      }),
    );
  const [was, now] = [signed(before), signed(after)];
  return [...new Map([...was, ...now]).entries()]
    .flatMap(([key, { first, second }]) => {
      const [b, a] = [was.get(key)?.amount ?? 0, now.get(key)?.amount ?? 0];
      return b === a ? [] : [{ first, second, before: cents(b), after: cents(a) }];
    })
    .sort((x, y) => compareText(x.first, y.first) || compareText(x.second, y.second));
}
