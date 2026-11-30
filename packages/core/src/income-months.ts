/**
 * «Scegli i mesi» of a transfer that pays several months (plan 33, R4 as written, confirmed by
 * user1 on 30 November 2026). The months of a tenant's stays a payment could be for, each with
 * what is due (rent plus flat charge of the stay present that month) and what confirmed `canone`
 * payments already paid; and, for the months a person chose, the parts of the confirmation: the
 * amount goes to the months from the oldest, each up to what it still has to pay, the last one in
 * part. What the months cannot take is said (`leftover`), never moved anywhere by itself.
 */
import { isPresent } from './conguaglio';
import type { Payment, Tenancy } from './model';
import { cents } from './money';
import type { Cents } from './money';
import { addMonths, monthsInPeriod } from './period';
import type { ISODate, YearMonth } from './period';
import { ADVANCE_MONTHS } from './income';
import { compareText } from './text';

/** A month a payment could be for. */
export interface RentMonth {
  month: YearMonth;
  /** Rent plus flat charge of the stay present that month. */
  due: Cents;
  /**
   * Confirmed `canone` payments for the month (`forMonth`, else the month of their date), net,
   * and never below zero (a refund does not make a month owe more, as `paidKeys`).
   */
  paid: Cents;
}

/**
 * The months of the stays of `tenantId` in `apartmentId` from the first one up to 12 months after
 * the month of `date` (`ADVANCE_MONTHS`, as B5), oldest first, each with what is due and paid. A
 * month with no stay present is left out (nothing is due then). A month before the one of `date`
 * is there only when the statements cover it in full (`covered`, R112) or something was paid for
 * it, as B5 takes the earlier months; the month of `date` and the later ones (an advance) always.
 */
export function rentMonths(input: {
  tenancies: readonly Tenancy[];
  payments: readonly Payment[];
  apartmentId: string;
  tenantId: string;
  date: ISODate;
  /** `coveredMonths` of the apartment. */
  covered: ReadonlySet<YearMonth>;
}): RentMonth[] {
  const stays = input.tenancies
    .filter(
      (t) =>
        t.deleted !== true && t.apartmentId === input.apartmentId && t.tenantId === input.tenantId,
    )
    .sort((a, b) => compareText(a.from, b.from));
  const [first] = stays;
  const dateMonth = input.date.slice(0, 7) as YearMonth;
  const last = addMonths(dateMonth, ADVANCE_MONTHS);
  // No stay, or one that starts after the months a payment can be for: nothing to choose.
  if (first === undefined || first.from > last) return [];
  const paid = new Map<YearMonth, number>();
  for (const p of input.payments) {
    if (
      p.deleted === true ||
      !p.confirmed ||
      p.kind !== 'canone' ||
      p.apartmentId !== input.apartmentId ||
      p.tenantId !== input.tenantId
    ) {
      continue;
    }
    const month = (p.forMonth ?? p.date.slice(0, 7)) as YearMonth;
    paid.set(month, (paid.get(month) ?? 0) + p.amount);
  }
  const months: RentMonth[] = [];
  for (const month of monthsInPeriod(`${first.from}-01` as ISODate, `${last}-01` as ISODate)) {
    // The oldest stay present that month, as the stays are sorted (overlaps are refused elsewhere).
    const stay = stays.find((t) => isPresent(t, month));
    if (stay === undefined) continue;
    const net = Math.max(paid.get(month) ?? 0, 0);
    if (month < dateMonth && net === 0 && !input.covered.has(month)) continue;
    months.push({ month, due: cents(stay.monthlyRent + stay.monthlyForfait), paid: cents(net) });
  }
  return months;
}

export interface RentParts {
  /** One `canone` part per month that takes something, oldest first. */
  parts: { kind: 'canone'; forMonth: YearMonth; amount: Cents }[];
  /** What the chosen months cannot take: more months are needed (or it is an excess, B5). */
  leftover: Cents;
  /**
   * Chosen months that take nothing: nothing left to pay, not among `months`, or after the amount
   * was all taken by older ones.
   */
  ignored: YearMonth[];
}

/**
 * The parts of `amount` (a positive transfer) over the chosen months: from the oldest, each month
 * takes what it still has to pay (`due − paid`), up to what is left; the last one in part. Throws
 * for an amount that is not positive: the screen offers it only for incoming transfers.
 */
export function rentParts(
  months: readonly RentMonth[],
  chosen: readonly YearMonth[],
  amount: Cents,
): RentParts {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RangeError('The amount of a transfer to share over months is positive cents');
  }
  let left = amount as number;
  const parts: RentParts['parts'] = [];
  const ignored: YearMonth[] = [];
  for (const month of [...new Set(chosen)].sort(compareText)) {
    const known = months.find((m) => m.month === month);
    const open = known === undefined ? 0 : Math.max(known.due - known.paid, 0);
    if (open === 0 || left === 0) {
      ignored.push(month);
      continue;
    }
    const take = Math.min(open, left);
    parts.push({ kind: 'canone', forMonth: month, amount: cents(take) });
    left -= take;
  }
  return { parts, leftover: cents(left), ignored };
}

/**
 * The months Robin proposes for `amount`: the ones with something left to pay, oldest first,
 * until the amount is taken (the last one possibly in part).
 */
export function proposedRentMonths(months: readonly RentMonth[], amount: Cents): YearMonth[] {
  let left = amount as number;
  const out: YearMonth[] = [];
  for (const m of months) {
    if (left <= 0) break;
    const open = m.due - m.paid;
    if (open <= 0) continue;
    out.push(m.month);
    left -= open;
  }
  return out;
}
