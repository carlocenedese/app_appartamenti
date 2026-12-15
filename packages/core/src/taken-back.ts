/**
 * What a person took back of the automatic reconciliation, one by one (plan 64), read from the
 * operations in force: the movements no phase writes by itself again, and the matches never made
 * again (those set aside by `match.reject` too).
 */
import { undoTargetOf } from './journal';
import type { Operation } from './journal';
import { BillMatchSchema, PaymentSchema, TransferSchema } from './model';

const KINDS = ['match.cancel-auto', 'transfer.cancel-auto', 'payment.detach', 'match.reject'];

export interface TakenBack {
  matchIds: ReadonlySet<string>;
  movements: ReadonlySet<string>;
}

/** The legs the change of a `transfer.cancel-auto` took off. */
export function legsTakenOff(change: Operation['changes'][number]): string[] {
  const legs = (value: unknown): string[] => {
    const t = TransferSchema.safeParse(value);
    return !t.success || t.data.deleted === true
      ? []
      : [t.data.outTransactionId, t.data.inTransactionId].filter((id) => id !== undefined);
  };
  const kept = legs(change.after);
  return legs(change.before).filter((id) => !kept.includes(id));
}

export function takenBack(operations: readonly Operation[]): TakenBack {
  const matchIds = new Set<string>();
  const movements = new Set<string>();
  for (const o of operations) {
    if (!KINDS.includes(o.kind)) continue;
    if (undoTargetOf(operations, o) === undefined) continue;
    for (const change of o.changes) {
      // `match.reject` (#39) sets a pair aside only: the movement stays free, so no `movements`.
      if (o.kind === 'match.reject') {
        const rejected = BillMatchSchema.safeParse(change.after);
        if (rejected.success) matchIds.add(rejected.data.id);
        continue;
      }
      for (const id of legsTakenOff(change)) movements.add(id);
      const payment = PaymentSchema.safeParse(change.before);
      if (payment.success && payment.data.transactionId !== undefined) {
        movements.add(payment.data.transactionId);
      }
      const match = BillMatchSchema.safeParse(change.before);
      if (!match.success) continue;
      matchIds.add(match.data.id);
      movements.add(match.data.transactionId);
    }
  }
  return { matchIds, movements };
}
