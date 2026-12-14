import { cents } from './money';
import type { Cents } from './money';

/** What goes into the deposit return statement. Amounts are positive when owed to the tenant. */
export interface CaparraReturnInput {
  /** The deposit paid by the tenant. */
  caparra: Cents;
  /** The legal interest on the deposit (see `legalInterest`). */
  interest: Cents;
  /** The tenant's utility settlement: positive is a debt to deduct, negative a credit to add. */
  conguaglio: Cents;
  /** Further charges to deduct (the mosquito screen, the registration tax share, ...). */
  extraCharges: readonly { label: string; amount: Cents }[];
}

/** One line of the statement: positive adds to what is returned, negative deducts from it. */
export interface CaparraLine {
  label: string;
  amount: Cents;
}

export interface CaparraReturn {
  /** The amount to transfer to the tenant: the sum of the line amounts. Negative if they owe. */
  total: Cents;
  /** Caparra, interessi, conguaglio, then each extra charge in input order. */
  lines: CaparraLine[];
}

/**
 * The deposit return statement: caparra, plus legal interest, minus the conguaglio, minus the
 * extra charges. The conguaglio is shown as a deduction (a credit of the tenant shows as an
 * addition). The three fixed lines are always present, even when their amount is zero, and the
 * labels are the Italian ones printed on the tenant's statement.
 * Throws a `RangeError` if an amount or the total is not a safe integer.
 */
export function caparraReturn(input: CaparraReturnInput): CaparraReturn {
  const lines: CaparraLine[] = [
    { label: 'Caparra', amount: input.caparra },
    { label: 'Interessi legali', amount: input.interest },
    { label: 'Conguaglio bollette', amount: cents(-input.conguaglio) },
    ...input.extraCharges.map(({ label, amount }) => ({ label, amount: cents(-amount) })),
  ];
  // Checking every partial sum keeps the total exact: each one stays a safe integer.
  const total = lines.reduce((sum, { amount }) => cents(sum + amount), cents(0));
  return { total, lines };
}

/**
 * #31 (E5, E8, D1 = A, D2 = A): the part of `owed` (positive a debt of the tenant, negative a
 * credit) that the return settles. A debt: what Robin keeps (`pool` less what was `transferred`)
 * pays it first, before any charge (E5). A credit: never more than was transferred, after the
 * deductions Robin computes itself (`others`; the ones typed in the statement are not stored).
 */
export function depositCovers(input: {
  pool: Cents;
  others: Cents;
  transferred: Cents;
  owed: Cents;
}): Cents {
  const { pool, others, transferred, owed } = input;
  return cents(
    owed > 0
      ? Math.min(owed, Math.max(0, pool - transferred))
      : Math.max(owed, Math.min(0, pool - others - transferred)),
  );
}
