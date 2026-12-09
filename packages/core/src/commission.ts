/**
 * Bank commissions (section 42, R7): the "Commissioni e spese" row of the CSV is tied to its debit
 * by the disposition code and follows the item that debit pays, with the same split. R515: with
 * the direct-debit fee of the bank profile, a fee row the code ties to nothing is tied by the day,
 * and a single debit of its items plus the fee carries the fee itself.
 */
import type { MatchItemRef } from './match';
import type { BankTransaction, BillMatch } from './model';
import type { Cents } from './money';
import { daysBetween } from './period';
import { splitSharedDebit } from './split';
import { compareText } from './text';

/** Days a commission row may be away from its debit. */
const COMMISSION_MAX_DAYS = 2;

/** The direct-debit fee of the bank profile of the account of a movement, when it has one. */
export type FeeOf = (transaction: BankTransaction) => Cents | undefined;

const codeKey = (t: BankTransaction): string => `${t.apartmentId}\u0000${t.dispCode ?? ''}`;

/**
 * Commission rows and the debit each belongs to. A row is a commission only if it is a debit and,
 * on the same account, exactly one other debit with the same disposition code is larger in
 * absolute value and at most two days away. Anything else is an ordinary movement: two unrelated
 * debits that share a code, a refund, a row on another day. R515: with the `fee` of a profile, a
 * row of its account is a commission only if it is exactly that fee (the code may be read from
 * free text); with the `matches` too, also the rows `linkByDay` ties.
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
      if (fee?.(row) !== undefined && !isFeeRow(row, fee)) continue;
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
  if (fee !== undefined && matches !== undefined) linkByDay(transactions, fee, matches, links);
  return links;
}

/** R515: a row the fee of its profile recognises, a debit of exactly the fee without counterparty. */
export function isFeeRow(t: BankTransaction, fee: FeeOf): boolean {
  const amount = fee(t);
  return amount !== undefined && t.counterparty === undefined && t.amount === -amount;
}

const isPaid = (m: BillMatch): boolean =>
  m.confirmed && m.part === 'amount' && m.amount !== 0 && m.by !== 'assumed';

const paidBy = (matches: BillMatch[], debitId: string): BillMatch[] =>
  matches
    .filter((m) => isPaid(m) && m.transactionId === debitId)
    .sort((a, b) => compareText(a.itemType, b.itemType) || compareText(a.itemId, b.itemId));

/** R515: a debit with confirmed parts, all of bills (a direct debit; never a condominium rate). */
const paidByBills = (matches: BillMatch[], debitId: string): boolean => {
  const paid = paidBy(matches, debitId);
  return paid.length > 0 && paid.every((m) => m.itemType === 'bill');
};

/**
 * R515: a fee row the code tied to nothing goes with the other debit of its account and day, only
 * when that day has exactly one fee row and one other debit, and that debit pays confirmed bills:
 * never one fee for two debits, whatever is matched so far. A debit that has its fee already is
 * left out; one whose code is not the row's is no candidate.
 */
function linkByDay(
  transactions: BankTransaction[],
  fee: FeeOf,
  matches: BillMatch[],
  links: Map<string, BankTransaction>,
): void {
  const paid = new Set(matches.filter(isPaid).map((m) => m.transactionId));
  const withFee = new Set([...links.values()].map((t) => t.id));
  const day = (t: BankTransaction) => `${t.accountId ?? t.apartmentId}\u0000${t.date}`;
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
    if (!paidByBills(matches, debit.id)) continue;
    if (row.dispCode !== undefined && debit.dispCode !== undefined) continue; // the code decides
    links.set(row.id, debit);
  }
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
 * the fee is its commission, split the same way.
 */
export function commissionParts(
  matches: BillMatch[],
  transactions: BankTransaction[],
  sharedOf: (item: MatchItemRef) => { groupId: string; weight: Cents } | undefined,
  fee?: FeeOf,
): CommissionPart[] {
  const links = commissionLinks(transactions, fee, matches);
  const used = new Set(matches.map((m) => m.transactionId));
  const parts: CommissionPart[] = [];
  for (const row of transactions) {
    const own = fee === undefined ? undefined : ownFee(row, matches, fee);
    const debit = own === undefined ? links.get(row.id) : row;
    if (debit === undefined || (own === undefined && used.has(row.id))) continue;
    const paid = paidBy(matches, debit.id);
    if (paid.length === 0) continue;
    const groups = new Set(paid.map((m) => sharedOf(m)?.groupId));
    const oneNotice = groups.size === 1 && !groups.has(undefined);
    const weights = paid.map((m) => ({
      itemId: m.itemId,
      weight: oneNotice ? (sharedOf(m)?.weight as Cents) : (Math.abs(m.amount) as Cents),
    }));
    splitSharedDebit(own ?? row.amount, weights).forEach(({ amount }, index) => {
      const item = paid[index] as BillMatch;
      parts.push({ item: { itemType: item.itemType, itemId: item.itemId }, row, amount });
    });
  }
  return parts;
}

/**
 * R515: the fee of a debit that pays its bills plus the fee of its profile (negative, as the
 * debit), when it has confirmed parts, all of bills, no commission of its own yet, and they leave
 * exactly the fee.
 */
function ownFee(row: BankTransaction, matches: BillMatch[], fee: FeeOf): Cents | undefined {
  const amount = fee(row);
  const paid = paidBy(matches, row.id);
  if (amount === undefined || row.amount >= 0 || !paidByBills(matches, row.id)) return undefined;
  if (matches.some((m) => m.transactionId === row.id && m.part === 'commission')) return undefined;
  const left = -row.amount - paid.reduce((sum, m) => sum + m.amount, 0);
  return left === amount ? (-amount as Cents) : undefined;
}
