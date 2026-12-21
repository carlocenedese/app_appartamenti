/**
 * Bank commissions (section 42, R7): the "Commissioni e spese" row of the CSV is tied to its debit
 * by the disposition code and follows the item that debit pays, with the same split, at its real
 * amount. R515: with the direct-debit fee of the bank profile, a fee row the code ties to nothing
 * is tied by the day, a single debit of its bills plus the fee carries the fee itself, and a fee
 * goes only to bills.
 */
import type { MatchItemRef } from './match';
import type { BankTransaction, BillMatch, Instalment } from './model';
import type { Cents } from './money';
import { daysBetween } from './period';
import { splitSharedDebit } from './split';
import { compareText } from './text';

/** Days a commission row may be away from its debit. */
const COMMISSION_MAX_DAYS = 2;

/** The direct-debit fee of the bank profile of the account of a movement, when it has one. */
export type FeeOf = (transaction: BankTransaction) => Cents | undefined;

const codeKey = (t: BankTransaction): string => `${t.apartmentId}\u0000${t.dispCode ?? ''}`;
const dayKey = (t: BankTransaction): string => `${t.accountId ?? t.apartmentId}\u0000${t.date}`;

/** The confirmed `amount` parts of each movement, sorted: built once (review M6). */
type Paid = ReadonlyMap<string, BillMatch[]>;

function paidIndex(matches: BillMatch[]): Paid {
  const index = new Map<string, BillMatch[]>();
  for (const m of matches) {
    if (!m.confirmed || m.part !== 'amount' || m.amount === 0 || m.by === 'assumed') continue;
    index.set(m.transactionId, [...(index.get(m.transactionId) ?? []), m]);
  }
  for (const list of index.values()) {
    list.sort((a, b) => compareText(a.itemType, b.itemType) || compareText(a.itemId, b.itemId));
  }
  return index;
}

/** R515: a debit with confirmed parts, all of bills (a direct debit; never a rate or an F24). */
const paidByBills = (paid: Paid, debitId: string): boolean =>
  (paid.get(debitId) ?? []).length > 0 &&
  (paid.get(debitId) ?? []).every((m) => m.itemType === 'bill');

/**
 * Commission rows and the debit each belongs to. A row is a commission only if it is a debit and,
 * on the same account, exactly one other debit with the same disposition code is larger in
 * absolute value and at most two days away. Anything else is an ordinary movement: two unrelated
 * debits that share a code, a refund, a row on another day. R515: on an account whose profile has
 * a `fee` (its code may be read from free text), the row must have no counterparty too, and it
 * counts at its real amount; with the `matches`, also the rows `linkByDay` ties.
 */
export function commissionLinks(
  transactions: BankTransaction[],
  fee?: FeeOf,
  matches?: BillMatch[],
): Map<string, BankTransaction> {
  const debitsByCode = new Map<string, BankTransaction[]>();
  for (const t of transactions) {
    if (t.amount >= 0 || t.dispCode === undefined) continue;
    debitsByCode.set(codeKey(t), [...(debitsByCode.get(codeKey(t)) ?? []), t]);
  }
  const links = new Map<string, BankTransaction>();
  for (const debits of debitsByCode.values()) {
    for (const row of debits) {
      if (fee?.(row) !== undefined && row.counterparty !== undefined) continue;
      const owners = debits.filter(
        (other) =>
          other.id !== row.id &&
          Math.abs(other.amount) > Math.abs(row.amount) &&
          Math.abs(daysBetween(other.date, row.date)) <= COMMISSION_MAX_DAYS,
      );
      const [owner] = owners;
      if (owners.length === 1 && owner !== undefined) links.set(row.id, owner);
    }
  }
  if (fee !== undefined && matches !== undefined) {
    linkByDay(transactions, fee, paidIndex(matches), links);
  }
  return links;
}

/** R515: a row the fee of its profile recognises, a debit of exactly the fee without counterparty. */
export function isFeeRow(t: BankTransaction, fee: FeeOf): boolean {
  const amount = fee(t);
  return amount !== undefined && t.counterparty === undefined && t.amount === -amount;
}

/**
 * R515: a fee row the code tied to nothing goes with the other debit of its account and day, only
 * when that day has exactly one fee row and one other debit, and that debit pays confirmed bills:
 * never one fee for two debits, whatever is matched so far. A debit that has its fee already is
 * left out; one whose code is not the row's is no candidate.
 */
function linkByDay(
  transactions: BankTransaction[],
  fee: FeeOf,
  paid: Paid,
  links: Map<string, BankTransaction>,
): void {
  const withFee = new Set([...links.values()].map((t) => t.id));
  const day = dayKey;
  const rows = new Map<string, BankTransaction[]>();
  const debits = new Map<string, BankTransaction[]>();
  const add = (into: Map<string, BankTransaction[]>, t: BankTransaction) =>
    into.set(day(t), [...(into.get(day(t)) ?? []), t]);
  for (const t of transactions) {
    if (t.amount >= 0 || links.has(t.id) || withFee.has(t.id)) continue;
    if (isFeeRow(t, fee) && !paid.has(t.id)) add(rows, t);
    else add(debits, t);
  }
  for (const [key, found] of rows) {
    const owners = debits.get(key) ?? [];
    const [row] = found;
    const [debit] = owners;
    if (found.length !== 1 || owners.length !== 1 || row === undefined || debit === undefined) {
      continue;
    }
    if (!paidByBills(paid, debit.id)) continue;
    if (row.dispCode !== undefined && debit.dispCode !== undefined) continue; // the code decides
    links.set(row.id, debit);
  }
}

/**
 * R515 (review M1): the debits a fee row may belong to, tied by its code or on the day of a fee
 * row the code ties to nothing. The one-row «bill + fee» rule never applies to them: the fee row
 * wins, and the fee is never counted twice.
 */
export function debitsWithFeeRow(transactions: BankTransaction[], fee: FeeOf): Set<string> {
  const links = commissionLinks(transactions, fee);
  const owners = new Set([...links.values()].map((t) => t.id));
  const days = new Set(
    transactions.filter((t) => isFeeRow(t, fee) && !links.has(t.id)).map(dayKey),
  );
  for (const t of transactions) {
    if (t.amount < 0 && !links.has(t.id) && !isFeeRow(t, fee) && days.has(dayKey(t))) {
      owners.add(t.id);
    }
  }
  return owners;
}

export interface CommissionPart {
  item: MatchItemRef;
  row: BankTransaction;
  amount: Cents;
}

/**
 * The commission parts of the rows tied to a debit with confirmed `amount` matches. The row is
 * split like the debit: by `weight` over the instalments of one shared notice, otherwise in
 * proportion to the parts of the debit (all of it when the debit pays one item). With `fee`
 * (R515), also the rows tied by the day, and a debit whose confirmed parts leave exactly the fee:
 * the fee is its commission, split the same way. On an account whose profile has a fee, a
 * commission goes only to a debit of bills.
 */
export function commissionParts(
  matches: BillMatch[],
  transactions: BankTransaction[],
  sharedOf: (item: MatchItemRef) => NonNullable<Instalment['shared']> | undefined,
  fee?: FeeOf,
): CommissionPart[] {
  const links = commissionLinks(transactions, fee, matches);
  const paidOf = paidIndex(matches);
  const used = new Set(matches.map((m) => m.transactionId));
  const commissioned = new Set(
    matches.filter((m) => m.part === 'commission').map((m) => m.transactionId),
  );
  // Review M1: a debit with a fee row of its own never carries the fee inside it too.
  const withRow = new Set([...links.values()].map((t) => t.id));
  const parts: CommissionPart[] = [];
  for (const row of transactions) {
    const own =
      fee === undefined || withRow.has(row.id) || commissioned.has(row.id)
        ? undefined
        : ownFee(row, paidOf, fee);
    const debit = own === undefined ? links.get(row.id) : row;
    if (debit === undefined || (own === undefined && used.has(row.id))) continue;
    const paid = paidOf.get(debit.id) ?? [];
    if (paid.length === 0) continue;
    if (fee?.(row) !== undefined && !paidByBills(paidOf, debit.id)) continue;
    const groups = new Set(paid.map((m) => sharedOf(m)?.groupId));
    const oneNotice = groups.size === 1 && !groups.has(undefined);
    const weights = paid.map((m) => ({
      itemId: m.itemId,
      weight: oneNotice ? (sharedOf(m)?.weight as Cents) : (Math.abs(m.amount) as Cents),
    }));
    const outside = oneNotice ? sharedOf(paid[0] as BillMatch)?.outside : undefined;
    splitSharedDebit(own ?? row.amount, weights, outside).forEach(({ amount }, index) => {
      const item = paid[index] as BillMatch;
      parts.push({ item: { itemType: item.itemType, itemId: item.itemId }, row, amount });
    });
  }
  return parts;
}

/**
 * R515: the fee of a debit that pays its bills plus the fee of its profile (negative, as the
 * debit), when it has confirmed parts, all of bills, and they leave exactly the fee.
 */
function ownFee(row: BankTransaction, paid: Paid, fee: FeeOf): Cents | undefined {
  const amount = fee(row);
  if (amount === undefined || row.amount >= 0 || !paidByBills(paid, row.id)) return undefined;
  const left = -row.amount - (paid.get(row.id) ?? []).reduce((sum, m) => sum + m.amount, 0);
  return left === amount ? (-amount as Cents) : undefined;
}
