/**
 * Rent payments by hand (plan 66, spec §27 and R-G15): one the statements do not show, a payment
 * given to another tenant or month, a payment taken off its movement. Each is one operation that
 * `undoOperation` takes back; a correction carries its reason in the journal (`Operation.reason`).
 * Nothing is computed here: the amounts are the typed ones and a correction never changes the sum.
 */
import { commitChange, writesBlocked } from './journal';
import type { Operation } from './journal';
import {
  ApartmentSchema,
  BankTransactionSchema,
  PaymentSchema,
  PeriodCloseSchema,
  TenancySchema,
  TenantSchema,
} from './model';
import type { Payment } from './model';
import type { Cents } from './money';
import { parseOrThrow } from './parse';
import { firstPresenceDay } from './payers';
import type { ISODate, YearMonth } from './period';
import { loadAll } from './store/load';
import { recordPath } from './store/records';
import type { Store } from './store/store';
import { compareText } from './text';

type Refused<R extends string> = { status: 'refused'; reason: R };
const refuse = <R extends string>(reason: R): Refused<R> => ({ status: 'refused', reason });

const isAmount = (n: number): boolean => Number.isSafeInteger(n) && n > 0;

/** Why the rent of `tenantId` cannot be written in the apartment, when it cannot. */
async function tenantProblem(
  store: Store,
  apartmentId: string,
  tenantId: string,
): Promise<'unknown-apartment' | 'unknown-tenant' | 'no-presence' | undefined> {
  const has = (list: { id: string }[], id: string): boolean => list.some((r) => r.id === id);
  if (!has((await loadAll(store, 'apartment', ApartmentSchema)).records, apartmentId)) {
    return 'unknown-apartment';
  }
  if (!has((await loadAll(store, 'tenant', TenantSchema)).records, tenantId)) {
    return 'unknown-tenant';
  }
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
  return firstPresenceDay(tenancies, tenantId, apartmentId) === undefined
    ? 'no-presence'
    : undefined;
}

export type ManualPaymentResult =
  | { status: 'recorded'; operationId: string; paymentId: string }
  | Refused<
      | 'inconsistent-store'
      | 'unknown-apartment'
      | 'unknown-tenant'
      | 'no-presence'
      | 'invalid-amount'
      | 'future-date'
      | 'already-recorded'
      | 'deposit-recorded'
    >;

/**
 * Records a rent payment that no statement shows (`payment.manual`, `source: 'manual'`): confirmed,
 * of `forMonth`. The tenant must have a presence in the apartment, in any month. The same one
 * twice (tenant, day, amount, month) is `already-recorded`; a day after `today` is `future-date`.
 * R548: `kind` `caparra` records the deposit instead, of the month of its day (as a deposit
 * classified from a movement); a tenant with a confirmed deposit paid in the apartment is
 * `deposit-recorded`.
 */
export async function recordManualPayment(
  store: Store,
  input: {
    apartmentId: string;
    tenantId: string;
    date: ISODate;
    amount: Cents;
    /** Required for a rent; a deposit takes the month of `date`. */
    forMonth?: YearMonth;
    kind?: 'canone' | 'caparra';
    note?: string;
    today: ISODate;
  },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<ManualPaymentResult> {
  const deposit = input.kind === 'caparra';
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  if (!isAmount(input.amount)) return refuse('invalid-amount');
  if (input.date > input.today) return refuse('future-date');
  const problem = await tenantProblem(store, input.apartmentId, input.tenantId);
  if (problem !== undefined) return refuse(problem);
  const stored = (await loadAll(store, 'payment', PaymentSchema)).records;
  const paidDeposit = stored.some(
    (p) =>
      p.kind === 'caparra' &&
      p.confirmed &&
      p.amount > 0 &&
      p.apartmentId === input.apartmentId &&
      p.tenantId === input.tenantId,
  );
  if (deposit && paidDeposit) return refuse('deposit-recorded');
  const forMonth = deposit
    ? (input.date.slice(0, 7) as YearMonth)
    : (input.forMonth ?? (input.date.slice(0, 7) as YearMonth));
  const same = stored.some(
    (p) =>
      !deposit &&
      p.source === 'manual' &&
      p.kind === 'canone' &&
      p.transactionId === undefined &&
      p.apartmentId === input.apartmentId &&
      p.tenantId === input.tenantId &&
      p.date === input.date &&
      p.amount === input.amount &&
      p.forMonth === forMonth,
  );
  if (same) return refuse('already-recorded');
  const note = input.note?.trim() ?? '';
  const payment = parseOrThrow(
    PaymentSchema,
    {
      id: `pay-mano-${newId()}`,
      v: 1,
      rev: 1,
      apartmentId: input.apartmentId,
      tenantId: input.tenantId,
      date: input.date,
      amount: input.amount,
      confirmed: true,
      kind: deposit ? 'caparra' : 'canone',
      forMonth,
      source: 'manual',
      ...(note === '' ? {} : { note }),
    },
    'payment',
  );
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'payment.manual',
      apartmentId: input.apartmentId,
      summary: deposit ? 'Registrata una caparra a mano.' : 'Registrato un pagamento a mano.',
      changes: [{ path: recordPath('payment', payment.id), before: undefined, after: payment }],
    },
    clock,
    newId,
  );
  return { status: 'recorded', operationId: operation.id, paymentId: payment.id };
}

/** The rent a correction may touch: live, confirmed and received (a refund is not one). */
async function rentPayment(store: Store, id: string): Promise<Payment | undefined> {
  return (await loadAll(store, 'payment', PaymentSchema)).records.find(
    (p) => p.id === id && p.confirmed && p.kind === 'canone' && p.amount > 0,
  );
}

/** The tenant and the month the person saw. */
export interface SeenAs {
  tenantId: string;
  month: YearMonth;
}
const asSeen = (p: Payment, from: SeenAs): boolean =>
  p.tenantId === from.tenantId && monthOf(p) === from.month;

const monthOf = (p: Payment): YearMonth => p.forMonth ?? (p.date.slice(0, 7) as YearMonth);

/**
 * Whether a period closed now holds one of `months`: a rent moved into it, or out of it, would be
 * a credit or a flat charge collected late, which is not for a correction to choose (R391).
 */
async function inClosedPeriod(
  store: Store,
  apartmentId: string,
  months: readonly YearMonth[],
): Promise<boolean> {
  return (await loadAll(store, 'periodClose', PeriodCloseSchema)).records.some(
    (c) =>
      c.apartmentId === apartmentId &&
      c.reopened === undefined &&
      months.some((m) => c.from <= m && m <= c.to),
  );
}

/** Whether without `gone` the net of a month they are of would go below zero, by a refund (G4-I1). */
async function leavesRefund(
  store: Store,
  gone: readonly Payment[],
  added: readonly Payment[] = [],
): Promise<boolean> {
  const ids = new Set(gone.map((p) => p.id));
  const key = (p: Payment): string => `${p.apartmentId} ${p.tenantId} ${monthOf(p)}`;
  const net = new Map<string, number>();
  const left = (await loadAll(store, 'payment', PaymentSchema)).records.filter(
    (p) => !ids.has(p.id) && p.confirmed && p.kind === 'canone',
  );
  for (const p of [...left, ...added]) net.set(key(p), (net.get(key(p)) ?? 0) + p.amount);
  return gone.some((p) => (net.get(key(p)) ?? 0) < 0);
}

export type CorrectPaymentResult =
  | { status: 'corrected'; operationId: string; paymentIds: string[] }
  | Refused<
      | 'inconsistent-store'
      | 'unknown-payment'
      | 'empty-reason'
      | 'unknown-apartment'
      | 'unknown-tenant'
      | 'no-presence'
      | 'empty-parts'
      | 'duplicate-month'
      | 'sum-mismatch'
      | 'closed-period'
      | 'has-refund'
      | 'unchanged'
    >;

/**
 * Gives a rent payment to another tenant of its apartment, to another month or to several
 * (`payment.correct`): the parts must sum to its amount. The first part keeps the record, each
 * other one is a new record of the same day and movement.
 */
export async function correctPayment(
  store: Store,
  input: {
    paymentId: string;
    tenantId: string;
    parts: { forMonth: YearMonth; amount: Cents }[];
    reason: string;
    /** What the person saw: another tenant or month since is `unknown-payment`. */
    from: SeenAs;
  },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<CorrectPaymentResult> {
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const payment = await rentPayment(store, input.paymentId);
  if (payment === undefined || !asSeen(payment, input.from)) return refuse('unknown-payment');
  const reason = input.reason.trim();
  if (reason === '') return refuse('empty-reason');
  const [first, ...rest] = input.parts;
  if (first === undefined || input.parts.some((p) => !isAmount(p.amount))) {
    return refuse('empty-parts');
  }
  if (new Set(input.parts.map((p) => p.forMonth)).size !== input.parts.length) {
    return refuse('duplicate-month');
  }
  if (input.parts.reduce((sum, p) => sum + p.amount, 0) !== payment.amount) {
    return refuse('sum-mismatch');
  }
  const month = monthOf(payment);
  if (rest.length === 0 && input.tenantId === payment.tenantId && first.forMonth === month) {
    return refuse('unchanged');
  }
  if (
    await inClosedPeriod(store, payment.apartmentId, [month, ...input.parts.map((p) => p.forMonth)])
  ) {
    return refuse('closed-period');
  }
  const problem = await tenantProblem(store, payment.apartmentId, input.tenantId);
  if (problem !== undefined) return refuse(problem);
  const after = input.parts.map((part, i) =>
    parseOrThrow(
      PaymentSchema,
      {
        ...payment,
        ...(i === 0 ? {} : { id: `${payment.id}-${newId()}`, rev: 1 }),
        tenantId: input.tenantId,
        amount: part.amount,
        forMonth: part.forMonth,
      },
      'payment',
    ),
  );
  if (await leavesRefund(store, [payment], after)) return refuse('has-refund');
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'payment.correct',
      apartmentId: payment.apartmentId,
      summary: 'Corretto un pagamento.',
      reason,
      changes: after.map((p, i) => ({
        path: recordPath('payment', p.id),
        before: i === 0 ? payment : undefined,
        after: p,
      })),
    },
    clock,
    newId,
  );
  return { status: 'corrected', operationId: operation.id, paymentIds: after.map((p) => p.id) };
}

export type DetachPaymentResult =
  | { status: 'detached'; operationId: string; paymentIds: string[] }
  | Refused<
      | 'inconsistent-store'
      | 'unknown-payment'
      | 'empty-reason'
      | 'closed-period'
      | 'has-refund'
      | 'has-other-parts'
    >;

/**
 * Takes a rent payment off its movement with all the payments of that movement
 * (`payment.detach`), so that it goes back to review and is never automatic again (R118); one
 * without a movement is only taken away. A movement that also paid a deposit, a settlement or
 * something else stays: `has-other-parts`.
 */
export async function detachPayment(
  store: Store,
  input: { paymentId: string; reason: string; from: SeenAs },
  profileId: string,
  clock: () => string,
  newId: () => string,
): Promise<DetachPaymentResult> {
  if (await writesBlocked(store)) return refuse('inconsistent-store');
  const payment = await rentPayment(store, input.paymentId);
  if (payment === undefined || !asSeen(payment, input.from)) return refuse('unknown-payment');
  const reason = input.reason.trim();
  if (reason === '') return refuse('empty-reason');
  const { transactionId } = payment;
  const gone =
    transactionId === undefined
      ? [payment]
      : (await loadAll(store, 'payment', PaymentSchema)).records.filter(
          (p) => p.transactionId === transactionId,
        );
  if (gone.some((p) => p.kind !== 'canone')) return refuse('has-other-parts');
  if (await inClosedPeriod(store, payment.apartmentId, gone.map(monthOf))) {
    return refuse('closed-period');
  }
  if (await leavesRefund(store, gone)) return refuse('has-refund');
  const operation = await commitChange(
    store,
    {
      profileId,
      kind: 'payment.detach',
      apartmentId: payment.apartmentId,
      summary:
        transactionId === undefined
          ? 'Tolto un pagamento.'
          : 'Staccato un pagamento dal suo movimento.',
      reason,
      changes: gone.map((p) => ({
        path: recordPath('payment', p.id),
        before: p,
        after: undefined,
      })),
    },
    clock,
    newId,
  );
  return { status: 'detached', operationId: operation.id, paymentIds: gone.map((p) => p.id) };
}

export const PAYMENT_KINDS: readonly string[] = [
  'payment.manual',
  'payment.correct',
  'payment.detach',
];

/**
 * What stops the undo of a rent by hand: what a payment it brings back points at, no longer there;
 * its tenant with no stay left; for a correction or a detach, a month in a period closed since (the
 * payment would be new there); a refund left with no rent. Sorted ids.
 */
export async function paymentUndoBlockers(store: Store, operation: Operation): Promise<string[]> {
  const of = (record: unknown): Payment[] => {
    const p = PaymentSchema.safeParse(record);
    return p.success && p.data.deleted !== true ? [p.data] : [];
  };
  const back = operation.changes.flatMap((c) => of(c.before));
  const away = operation.changes.flatMap((c) => of(c.after));
  const has = new Set(
    [
      ...(await loadAll(store, 'apartment', ApartmentSchema)).records,
      ...(await loadAll(store, 'tenant', TenantSchema)).records,
      ...(await loadAll(store, 'transaction', BankTransactionSchema)).records,
    ].map((r) => r.id),
  );
  const tenancies = (await loadAll(store, 'tenancy', TenancySchema)).records;
  const blockers = back.flatMap((p) => [
    ...[
      p.apartmentId,
      p.tenantId,
      ...(p.transactionId === undefined ? [] : [p.transactionId]),
    ].filter((id) => !has.has(id)),
    ...(firstPresenceDay(tenancies, p.tenantId, p.apartmentId) === undefined ? [p.tenantId] : []),
  ]);
  if (operation.kind !== 'payment.manual') {
    for (const p of [...back, ...away]) {
      if (await inClosedPeriod(store, p.apartmentId, [monthOf(p)])) blockers.push(p.id);
    }
  }
  if (await leavesRefund(store, away, back)) blockers.push(...away.map((p) => p.id));
  return [...new Set(blockers)].sort(compareText);
}
