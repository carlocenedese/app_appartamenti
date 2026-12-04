/**
 * What a person took back of the automatic reconciliation, one by one (plan 64), read from the
 * operations in force: the movements no phase writes by itself again, and the matches never made
 * again.
 */
import { undoTargetOf } from './journal';
import type { Operation } from './journal';
import { BillMatchSchema, TransferSchema } from './model';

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
    if (o.kind !== 'match.cancel-auto' && o.kind !== 'transfer.cancel-auto') continue;
    if (undoTargetOf(operations, o) === undefined) continue;
    for (const change of o.changes) {
      for (const id of legsTakenOff(change)) movements.add(id);
      const match = BillMatchSchema.safeParse(change.before);
      if (!match.success) continue;
      matchIds.add(match.data.id);
      movements.add(match.data.transactionId);
    }
  }
  return { matchIds, movements };
}
